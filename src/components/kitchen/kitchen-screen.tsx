"use client";

import { RecipeCard } from "@/components/home/recipe-card";
import { KitchenSuggestionsPanel } from "@/components/kitchen/kitchen-suggestions-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Toast } from "@/components/ui/toast";
import {
  createIngredientId,
  defaultIngredientImage,
  expiryLabel,
  expiryStatus,
  filterPantry,
  kitchenCategories,
  kitchenMealSuggestions,
  pantryExploreQuery,
  seedPantryWithoutDates,
  type KitchenCategory,
  type PantryIngredient,
} from "@/data/mock-kitchen";
import { loadPantry, savePantry } from "@/lib/kitchen-storage";
import { cn } from "@/lib/cn";
import { loadProfilePrefs } from "@/lib/profile-storage";
import { recipeDetailHref } from "@/lib/recipe-routes";
import {
  applyRecipeSuggestionResult,
  checkSuggestionInput,
  fetchRecipeSuggestions,
  pantrySuggestionInput,
  parseSuggestionInput,
  type RecipeSuggestionStatus,
} from "@/lib/recipe-suggestion-client";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";

type EditorMode = "add" | "edit" | null;

export function KitchenScreen() {
  const router = useRouter();
  const [items, setItems] = useState<PantryIngredient[]>(seedPantryWithoutDates);
  const [hydrated, setHydrated] = useState(false);
  const [todayMs, setTodayMs] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<KitchenCategory | "All">("All");
  const [toast, setToast] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorMode>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formName, setFormName] = useState("");
  const [formQty, setFormQty] = useState("");
  const [formCategory, setFormCategory] =
    useState<KitchenCategory>("Vegetables");
  const [formExpires, setFormExpires] = useState("");
  const [dietaryPreferences, setDietaryPreferences] = useState<string[]>([]);
  /** `null` until the user edits it: the field then follows the pantry. */
  const [suggestInput, setSuggestInput] = useState<string | null>(null);
  const [suggestStatus, setSuggestStatus] = useState<RecipeSuggestionStatus>({
    kind: "idle",
  });
  const suggestAbort = useRef<AbortController | null>(null);

  const dismissToast = useCallback(() => setToast(null), []);

  const openRecipe = useCallback(
    (id: string) => {
      const href = recipeDetailHref(id);
      if (href) router.push(href);
    },
    [router],
  );

  useEffect(() => {
    setTodayMs(Date.now());
    const loaded = loadPantry();
    setItems(loaded);
    setDietaryPreferences(loadProfilePrefs().dietaryPreferences);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    savePantry(items);
  }, [items, hydrated]);

  const filtered = useMemo(
    () => filterPantry(items, query, category),
    [items, query, category],
  );

  const grouped = useMemo(() => {
    const map = new Map<KitchenCategory, PantryIngredient[]>();
    for (const cat of kitchenCategories) map.set(cat, []);
    for (const item of filtered) {
      map.get(item.category)?.push(item);
    }
    return kitchenCategories
      .map((cat) => ({ category: cat, items: map.get(cat) ?? [] }))
      .filter((g) => g.items.length > 0);
  }, [filtered]);

  const reminders = useMemo(() => {
    if (todayMs === null) return [];
    return items
      .filter((i) => {
        const s = expiryStatus(i.expiresOn, todayMs);
        return s === "soon" || s === "today" || s === "expired";
      })
      .sort((a, b) => {
        const da = a.expiresOn ?? "9999";
        const db = b.expiresOn ?? "9999";
        return da.localeCompare(db);
      })
      .slice(0, 5);
  }, [items, todayMs]);

  const mealSuggestions = useMemo(
    () => kitchenMealSuggestions(items, 6, { dietaryPreferences }),
    [items, dietaryPreferences],
  );
  const strongSuggestions = mealSuggestions.strong;
  const partialSuggestions = mealSuggestions.partial;

  const exploreHref = useMemo(() => {
    const q = pantryExploreQuery(items);
    return q
      ? `/explore?q=${encodeURIComponent(q)}&from=kitchen`
      : "/explore?from=kitchen";
  }, [items]);

  const suggestInputValue = useMemo(
    () => suggestInput ?? (hydrated ? pantrySuggestionInput(items) : ""),
    [suggestInput, hydrated, items],
  );

  useEffect(() => () => suggestAbort.current?.abort(), []);

  const requestSuggestions = useCallback(async () => {
    const ingredients = parseSuggestionInput(suggestInputValue);
    const check = checkSuggestionInput(ingredients);
    if (!check.ok) {
      suggestAbort.current?.abort();
      setSuggestStatus({ kind: "invalid", message: check.error });
      return;
    }
    suggestAbort.current?.abort();
    const controller = new AbortController();
    suggestAbort.current = controller;
    setSuggestStatus({ kind: "loading" });
    const result = await fetchRecipeSuggestions(ingredients, {
      signal: controller.signal,
    });
    if (controller.signal.aborted) return;
    setSuggestStatus((prev) => applyRecipeSuggestionResult(prev, result));
  }, [suggestInputValue]);

  const countsByCategory = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const cat of kitchenCategories) counts[cat] = 0;
    for (const item of items) {
      counts[item.category] = (counts[item.category] ?? 0) + 1;
    }
    return counts;
  }, [items]);

  function openAdd() {
    setEditor("add");
    setEditingId(null);
    setFormName("");
    setFormQty("1");
    setFormCategory(category === "All" ? "Vegetables" : category);
    setFormExpires("");
  }

  function openEdit(item: PantryIngredient) {
    setEditor("edit");
    setEditingId(item.id);
    setFormName(item.name);
    setFormQty(item.quantity);
    setFormCategory(item.category);
    setFormExpires(item.expiresOn ?? "");
  }

  function closeEditor() {
    setEditor(null);
    setEditingId(null);
  }

  function handleSaveIngredient(e: FormEvent) {
    e.preventDefault();
    const name = formName.trim();
    const quantity = formQty.trim() || "1";
    if (!name) {
      setToast("Give the ingredient a name.");
      return;
    }

    if (editor === "edit" && editingId) {
      setItems((prev) =>
        prev.map((item) =>
          item.id === editingId
            ? {
                ...item,
                name,
                quantity,
                category: formCategory,
                expiresOn: formExpires || undefined,
              }
            : item,
        ),
      );
      setToast(`Updated “${name}”.`);
    } else {
      const next: PantryIngredient = {
        id: createIngredientId(name),
        name,
        quantity,
        category: formCategory,
        image: defaultIngredientImage,
        imageAlt: name,
        expiresOn: formExpires || undefined,
      };
      setItems((prev) => [next, ...prev]);
      setToast(`Added “${name}” to My Kitchen.`);
    }
    closeEditor();
  }

  function removeIngredient(id: string) {
    const target = items.find((i) => i.id === id);
    setItems((prev) => prev.filter((i) => i.id !== id));
    setToast(target ? `Removed “${target.name}”.` : "Ingredient removed.");
    if (editingId === id) closeEditor();
  }

  function bumpQuantity(id: string, delta: number) {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const n = Number.parseFloat(item.quantity);
        if (!Number.isFinite(n)) return item;
        const next = Math.max(0, Math.round((n + delta) * 10) / 10);
        return { ...item, quantity: String(next) };
      }),
    );
  }

  return (
    <div className="flex flex-col gap-8 pb-2">
      {/* 1. Header */}
      <section className="animate-rise space-y-2">
        <p className="text-sm font-medium uppercase tracking-[0.16em] text-accent">
          Pantry
        </p>
        <h1 className="font-display text-balance text-3xl font-extrabold leading-[1.08] tracking-tight text-fg sm:text-4xl">
          My Kitchen
        </h1>
        <p className="max-w-md text-base leading-relaxed text-fg-muted">
          Track what you have, nudge what&apos;s about to expire, and cook from
          your shelves. Ingredients are saved on this device only — not in a
          cloud account.
        </p>
      </section>

      {/* 2. Overview + cook CTA */}
      <section className="animate-rise-delay space-y-3">
        <Card glow className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-fg-subtle">
                Saved ingredients
              </p>
              <p className="mt-1 font-display text-3xl font-extrabold tracking-tight text-accent">
                {items.length}
              </p>
              <p className="mt-1 text-sm text-fg-muted">
                Across {kitchenCategories.filter((c) => countsByCategory[c] > 0).length}{" "}
                categories
              </p>
            </div>
            <Button onClick={openAdd} className="shrink-0">
              + Add
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {kitchenCategories.map((cat) => (
              <Badge
                key={cat}
                tone={countsByCategory[cat] ? "neutral" : "muted"}
              >
                {cat.split(" ")[0]} · {countsByCategory[cat] ?? 0}
              </Badge>
            ))}
          </div>
          <Link
            href={exploreHref}
            className={cn(
              "inline-flex h-12 w-full items-center justify-center gap-2 rounded-full px-5 text-base font-semibold tracking-tight",
              "bg-accent text-ink shadow-glow-sm transition-[color,background-color,transform] duration-200",
              "hover:bg-accent-bright active:scale-[0.98]",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-offset-2 focus-visible:ring-offset-bg",
            )}
          >
            Cook with what you have
          </Link>
        </Card>
      </section>

      {/* 7. Expiry reminders (optional mock) */}
      {reminders.length > 0 ? (
        <section className="space-y-3" id="expiry">
          <div>
            <h2 className="font-display text-xl font-bold tracking-tight">
              Expiry reminders
            </h2>
            <p className="mt-1 text-sm text-fg-muted">
              Mock dates — use these first
            </p>
          </div>
          <ul className="flex flex-col gap-2">
            {reminders.map((item) => {
              const status = expiryStatus(item.expiresOn, todayMs ?? 0);
              const label = expiryLabel(item.expiresOn, todayMs ?? 0);
              return (
                <li key={item.id}>
                  <Card className="flex items-center gap-3 py-3">
                    <Thumb image={item.image} alt={item.imageAlt} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold tracking-tight">
                        {item.name}
                      </p>
                      <p className="text-xs text-fg-subtle">{item.quantity}</p>
                    </div>
                    <Badge
                      tone={
                        status === "expired" || status === "today"
                          ? "accent"
                          : "neutral"
                      }
                    >
                      {label}
                    </Badge>
                  </Card>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* 6. Search + filter */}
      <section className="space-y-3" id="search">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const q = query.trim();
            if (!q && category === "All") {
              setToast("Search by name or pick a category.");
              return;
            }
            setToast(
              filtered.length
                ? `Showing ${filtered.length} ingredient${filtered.length === 1 ? "" : "s"}.`
                : "No ingredients match — try another filter.",
            );
          }}
          className="space-y-3"
        >
          <label htmlFor="kitchen-search" className="sr-only">
            Search ingredients
          </label>
          <div className="relative">
            <span
              aria-hidden
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-fg-subtle"
            >
              <SearchIcon />
            </span>
            <input
              id="kitchen-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search ingredients…"
              autoComplete="off"
              className={cn(
                "h-14 w-full rounded-2xl border border-border bg-surface pl-12 pr-4",
                "text-base text-fg placeholder:text-fg-subtle",
                "shadow-card transition-[border-color,box-shadow] duration-200",
                "focus:border-accent/50 focus:shadow-glow-sm focus:outline-none",
              )}
            />
          </div>
          <div className="flex gap-2 overflow-x-auto scrollbar-none pb-1">
            <FilterChip
              label="All"
              active={category === "All"}
              onClick={() => setCategory("All")}
            />
            {kitchenCategories.map((cat) => (
              <FilterChip
                key={cat}
                label={cat}
                active={category === cat}
                onClick={() => setCategory(cat)}
              />
            ))}
          </div>
        </form>
      </section>

      {/* 3–5. Categories + ingredient cards + add */}
      <section className="space-y-6" id="ingredients">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold tracking-tight">
              Ingredients
            </h2>
            <p className="mt-1 text-sm text-fg-muted">
              {filtered.length} shown
              {query.trim() || category !== "All" ? " · filtered" : ""}
            </p>
          </div>
          <Button variant="secondary" onClick={openAdd}>
            Add ingredient
          </Button>
        </div>

        {grouped.length === 0 ? (
          <Card className="space-y-3 text-center">
            <p className="font-display text-lg font-bold tracking-tight">
              Nothing here yet
            </p>
            <p className="text-sm text-fg-muted">
              Clear filters or add something from your shelves.
            </p>
            <Button onClick={openAdd}>Add ingredient</Button>
          </Card>
        ) : (
          grouped.map((group) => (
            <div key={group.category} className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold tracking-tight">
                  {group.category}
                </h3>
                <span className="text-xs text-fg-subtle">
                  {group.items.length}
                </span>
              </div>
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {group.items.map((item) => {
                  const label =
                    todayMs === null
                      ? null
                      : expiryLabel(item.expiresOn, todayMs);
                  const status =
                    todayMs === null
                      ? "ok"
                      : expiryStatus(item.expiresOn, todayMs);
                  return (
                    <li key={item.id}>
                      <Card className="flex items-center gap-3 py-3 transition-colors hover:border-accent/25">
                        <Thumb image={item.image} alt={item.imageAlt} />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="truncate font-semibold tracking-tight">
                            {item.name}
                          </p>
                          <p className="text-xs text-fg-muted">
                            {item.quantity}
                            {label ? (
                              <span
                                className={cn(
                                  "ml-2",
                                  status === "expired" || status === "today"
                                    ? "text-accent"
                                    : "text-fg-subtle",
                                )}
                              >
                                · {label}
                              </span>
                            ) : null}
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <div className="flex items-center gap-1">
                            <IconButton
                              label={`Decrease ${item.name}`}
                              onClick={() => bumpQuantity(item.id, -1)}
                            >
                              −
                            </IconButton>
                            <IconButton
                              label={`Increase ${item.name}`}
                              onClick={() => bumpQuantity(item.id, 1)}
                            >
                              +
                            </IconButton>
                          </div>
                          <div className="flex gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(item)}
                              className="text-[11px] font-medium text-accent hover:text-accent-bright"
                            >
                              Edit
                            </button>
                            <span className="text-fg-subtle" aria-hidden>
                              ·
                            </span>
                            <button
                              type="button"
                              onClick={() => removeIngredient(item.id)}
                              className="text-[11px] font-medium text-fg-muted hover:text-fg"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </Card>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}
      </section>

      {/* 9. Meal suggestions from saved ingredients */}
      <section className="space-y-3" id="suggestions">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold tracking-tight">
              Meal suggestions
            </h2>
            <p className="mt-1 text-sm text-fg-muted">
              {mealSuggestions.emptyPantry
                ? "Add ingredients to see meals you can cook"
                : strongSuggestions.length > 0
                  ? dietaryPreferences.length
                    ? "Pantry first, then soft dietary ranking from Profile"
                    : "Ranked by what\u2019s already in your kitchen"
                  : partialSuggestions.length > 0
                    ? "No near-complete matches yet — closest overlaps below still need key ingredients"
                    : "No recipes in the catalogue share these ingredients yet"}
            </p>
          </div>
          <Link
            href={exploreHref}
            className="text-sm font-medium text-accent hover:text-accent-bright"
          >
            Explore →
          </Link>
        </div>
        {mealSuggestions.emptyPantry ? (
          <Card>
            <p className="text-sm text-fg-muted">
              Add ingredients to see meals you can cook. Browse Explore anytime
              for new ideas.
            </p>
          </Card>
        ) : strongSuggestions.length > 0 ? (
          <ul className="flex flex-col gap-3">
            {strongSuggestions.map(({ recipe, matchLabel, pantryMatch }, index) => (
              <li key={recipe.id}>
                <RecipeCard
                  recipe={{ ...recipe, matchLabel }}
                  pantryMatch={pantryMatch}
                  glow={index === 0}
                  onSelect={() => openRecipe(recipe.id)}
                />
              </li>
            ))}
          </ul>
        ) : partialSuggestions.length > 0 ? (
          <div className="space-y-3">
            <Card>
              <p className="text-sm text-fg-muted">
                These share some ingredients with your kitchen but still need
                key items before you can cook them — check “Still need” on each
                card.
              </p>
            </Card>
            <ul className="flex flex-col gap-3">
              {partialSuggestions.map(
                ({ recipe, matchLabel, pantryMatch }, index) => (
                  <li key={recipe.id}>
                    <RecipeCard
                      recipe={{ ...recipe, matchLabel }}
                      pantryMatch={pantryMatch}
                      glow={index === 0}
                      onSelect={() => openRecipe(recipe.id)}
                    />
                  </li>
                ),
              )}
            </ul>
          </div>
        ) : (
          <Card>
            <p className="text-sm text-fg-muted">
              No recipes share these ingredients yet. Try Explore to discover
              meals and see what to add next.
            </p>
          </Card>
        )}
      </section>

      <KitchenSuggestionsPanel
        status={suggestStatus}
        input={suggestInputValue}
        onInputChange={setSuggestInput}
        onSubmit={requestSuggestions}
        onUsePantry={() => setSuggestInput(null)}
        onRetry={requestSuggestions}
      />

      {/* Add / edit modal */}
      {editor ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-bg/70 p-4 backdrop-blur-sm sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="kitchen-editor-title"
          onClick={closeEditor}
        >
          <Card
            className="w-full max-w-md animate-rise space-y-4 shadow-glow-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              id="kitchen-editor-title"
              className="font-display text-xl font-bold tracking-tight"
            >
              {editor === "add" ? "Add ingredient" : "Edit ingredient"}
            </h2>
            <form onSubmit={handleSaveIngredient} className="space-y-3">
              <Field label="Name" htmlFor="ing-name">
                <input
                  id="ing-name"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Ginger"
                  className={fieldClass}
                  autoFocus
                />
              </Field>
              <Field label="Quantity" htmlFor="ing-qty">
                <input
                  id="ing-qty"
                  value={formQty}
                  onChange={(e) => setFormQty(e.target.value)}
                  placeholder="e.g. 2 tbsp"
                  className={fieldClass}
                />
              </Field>
              <Field label="Category" htmlFor="ing-cat">
                <select
                  id="ing-cat"
                  value={formCategory}
                  onChange={(e) =>
                    setFormCategory(e.target.value as KitchenCategory)
                  }
                  className={fieldClass}
                >
                  {kitchenCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Expires (optional)" htmlFor="ing-exp">
                <input
                  id="ing-exp"
                  type="date"
                  value={formExpires}
                  onChange={(e) => setFormExpires(e.target.value)}
                  className={fieldClass}
                />
              </Field>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button type="submit" className="flex-1">
                  {editor === "add" ? "Save ingredient" : "Save changes"}
                </Button>
                <Button type="button" variant="ghost" onClick={closeEditor}>
                  Cancel
                </Button>
              </div>
            </form>
          </Card>
        </div>
      ) : null}

      <Toast message={toast} onDismiss={dismissToast} />
    </div>
  );
}

const fieldClass = cn(
  "h-11 w-full rounded-xl border border-border bg-surface-raised px-3",
  "text-sm text-fg placeholder:text-fg-subtle",
  "focus:border-accent/50 focus:outline-none focus:ring-1 focus:ring-accent/40",
);

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={htmlFor}
        className="text-xs font-semibold uppercase tracking-wide text-fg-subtle"
      >
        {label}
      </label>
      {children}
    </div>
  );
}

function Thumb({ image, alt }: { image: string; alt: string }) {
  return (
    <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full border border-border bg-surface-raised shadow-glow-sm">
      <Image src={image} alt={alt} fill sizes="48px" className="object-cover" />
    </div>
  );
}

function FilterChip({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
        active
          ? "border-accent/40 bg-accent/15 text-accent"
          : "border-border bg-surface text-fg-muted hover:border-accent/30 hover:text-fg",
      )}
    >
      {label}
    </button>
  );
}

function IconButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex h-7 w-7 items-center justify-center rounded-full border border-border bg-surface-raised text-sm font-semibold text-fg-muted transition-colors hover:border-accent/40 hover:text-accent"
    >
      {children}
    </button>
  );
}

function SearchIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle
        cx="11"
        cy="11"
        r="6.5"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <path
        d="m16 16 3.5 3.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}
