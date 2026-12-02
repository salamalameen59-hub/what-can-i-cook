/**
 * Server-only external recipe discovery.
 * Credentials (when a live provider is added) stay on the server.
 */

import { getExternalRecipeProvider } from "@/lib/external-providers";
import {
  checkInMemoryRateLimit,
  MAX_RESULTS,
  validateIngredientsInput,
} from "@/lib/external-discovery-validate";
import type { ExternalRecipeRef } from "@/lib/external-recipe-types";
import { isExternalRecipeId } from "@/lib/external-recipe-types";

type SuccessBody = {
  ok: true;
  provider: string;
  recipes: ExternalRecipeRef[];
};

type ErrorBody = {
  ok: false;
  error: string;
};

function json(body: SuccessBody | ErrorBody, status: number, headers?: HeadersInit) {
  return Response.json(body, { status, headers });
}

function clientKey(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "local"
  );
}

function parseLimit(raw: string | null): number {
  if (raw == null || raw === "") return MAX_RESULTS;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 1) return MAX_RESULTS;
  return Math.min(n, MAX_RESULTS);
}

async function readIngredients(request: Request): Promise<unknown> {
  if (request.method === "GET") {
    const url = new URL(request.url);
    const q =
      url.searchParams.get("ingredients") ??
      url.searchParams.get("q") ??
      "";
    if (!q.trim()) return null;
    // Comma-separated or free text
    return q;
  }

  if (request.method === "POST") {
    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.includes("application/json")) {
      throw Object.assign(new Error("Content-Type must be application/json."), {
        status: 415,
      });
    }
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw Object.assign(new Error("Malformed JSON body."), { status: 400 });
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw Object.assign(new Error("Body must be a JSON object."), {
        status: 400,
      });
    }
    const record = body as Record<string, unknown>;
    return record.ingredients ?? record.q ?? null;
  }

  throw Object.assign(new Error("Method not allowed."), { status: 405 });
}

async function handle(request: Request): Promise<Response> {
  if (request.method !== "GET" && request.method !== "POST") {
    return json({ ok: false, error: "Method not allowed." }, 405, {
      Allow: "GET, POST",
    });
  }

  const rate = checkInMemoryRateLimit(clientKey(request));
  if (!rate.allowed) {
    return json(
      { ok: false, error: "Too many requests. Try again shortly." },
      429,
      rate.retryAfterSec
        ? { "Retry-After": String(rate.retryAfterSec) }
        : undefined,
    );
  }

  let rawIngredients: unknown;
  try {
    rawIngredients = await readIngredients(request);
  } catch (err) {
    const status =
      err && typeof err === "object" && "status" in err
        ? Number((err as { status: number }).status)
        : 400;
    const message =
      err instanceof Error ? err.message : "Invalid request.";
    return json({ ok: false, error: message }, status);
  }

  const validated = validateIngredientsInput(rawIngredients);
  if (!validated.ok) {
    return json({ ok: false, error: validated.error }, validated.status);
  }

  const url = new URL(request.url);
  const limit = parseLimit(url.searchParams.get("limit"));

  try {
    const provider = getExternalRecipeProvider();
    const recipes = await provider.search(validated.ingredients, { limit });
    // Guard: never leak non-external ids into the response
    const safe = recipes.filter((r) => isExternalRecipeId(r.id)).slice(0, limit);
    return json({ ok: true, provider: provider.id, recipes: safe }, 200);
  } catch {
    // No internal details or credentials
    return json(
      { ok: false, error: "External discovery is temporarily unavailable." },
      502,
    );
  }
}

export async function GET(request: Request): Promise<Response> {
  return handle(request);
}

export async function POST(request: Request): Promise<Response> {
  return handle(request);
}
