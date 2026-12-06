/**
 * Mock recipe suggestions (POST only). Local fixtures, no AI provider.
 * Every candidate's tier and ingredient buckets come from the server
 * classifier, never from the candidate's own claims.
 */

import {
  checkInMemoryRateLimit,
  MAX_RESULTS,
  validateIngredientsInput,
} from "@/lib/external-discovery-validate";
import { suggestMockRecipes } from "@/lib/recipe-suggestion-mock-provider";
import {
  SUGGESTION_NOTICE,
  type SuggestRecipesSuccessBody,
} from "@/lib/recipe-suggestion-types";

type ErrorBody = {
  ok: false;
  error: string;
};

function json(
  body: SuggestRecipesSuccessBody | ErrorBody,
  status: number,
  headers?: HeadersInit,
) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store", ...headers },
  });
}

function error(message: string, status: number, headers?: HeadersInit) {
  return json({ ok: false, error: message }, status, headers);
}

function clientKey(request: Request): string {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "local";
  return `suggest:${ip}`;
}

export async function POST(request: Request): Promise<Response> {
  const rate = checkInMemoryRateLimit(clientKey(request));
  if (!rate.allowed) {
    return error(
      "Too many requests. Try again shortly.",
      429,
      rate.retryAfterSec
        ? { "Retry-After": String(rate.retryAfterSec) }
        : undefined,
    );
  }

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    return error("Content-Type must be application/json.", 415);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error("Malformed JSON body.", 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return error("Body must be a JSON object.", 400);
  }

  const validated = validateIngredientsInput(
    (body as Record<string, unknown>).ingredients ?? null,
  );
  if (!validated.ok) {
    return error(validated.error, validated.status);
  }

  const suggestions = suggestMockRecipes(validated.ingredients, MAX_RESULTS);

  return json(
    {
      ok: true,
      provider: "mock",
      mock: true,
      temporary: true,
      curated: false,
      persisted: false,
      notice: SUGGESTION_NOTICE,
      ingredients: validated.ingredients,
      suggestions,
    },
    200,
  );
}
