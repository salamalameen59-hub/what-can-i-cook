# What Can I Cook?

Mobile-first meal discovery / cooking companion.

**Stack:** Next.js (App Router) · TypeScript · Tailwind CSS v4

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

```bash
npm run build
npm start
```

## What's included

- Design tokens (charcoal + neon-lime) in `src/app/globals.css`
- Layout shell: header + 5-item bottom nav (`src/components/layout/`)
- UI primitives: Button, Card, Badge, Toast (`src/components/ui/`)
- Full Home, Explore, My Kitchen, and Recipe Details screens
- Cooking Mode at `/cook/[id]` — step-by-step instructions, tips, localStorage session, ingredients checklist, **step timers that persist across refresh** (wall-clock `endsAt`)
- Cooking Completion at `/cook/[id]/complete` — celebration, rating, feedback, session photo, favourites, share, cook again / explore
- Profile at `/profile` — identity, real history/favourites stats, achievements, editable prefs, local settings
- Planner at `/planner` — weekly calendar, B/L/D slots, shopping list vs My Kitchen, pantry suggestions, localStorage plans
- Cook hub at `/cook` — resume unfinished session(s), recent history, favourites, quick actions, real activity stats
- Hardened `localStorage` loaders (no silent reseed wipes) + per-recipe cook session isolation
- Profile prefs wired into Home / Explore / Kitchen ranking + Cooking Mode tips / completion celebration / wake-lock hint
- Completion integrity: history only after legitimate final-step Finish (no invent on direct `/complete`)
- Home rails use live My Kitchen pantry match % (available / missing / honest labels — no static invent)
- Planner shopping purchase ticks are week-scoped (legacy global map migrates safely)
- Light PWA stubs: `public/manifest.webmanifest` + theme meta
- Recipes without hand-written detail are flagged `status: "incomplete"` and hidden from discovery, the Planner and Cooking Mode; direct links show a "not available yet" state

No database, auth, or paid APIs. Mock recipes + Unsplash food photography. Cook stats and meal plans come only from `localStorage`.

```bash
# Storage recovery / multi-session isolation (in-memory localStorage mock)
npm run test:storage

# Profile preference wiring (persist, rank, dietary honesty, tip tone)
npm run test:prefs

# Completion integrity (Finish-gated history; not a browser UI test)
npm run test:completion

# Home ↔ pantry ingredient match (empty/full/partial, qty, refresh)
npm run test:pantry

# Week-scoped shopping purchase ticks + legacy migration
npm run test:shopping

# Incomplete recipes hidden from discovery / Planner / Cooking Mode; stored data intact
npm run test:hidden

# All automated suites
npm test
```
