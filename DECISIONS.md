# Decisions

A running log of project choices and why they were made. Newest at the bottom.

## 2026-11-27 — Project setup

- **Vue 3 + Vite + TypeScript**, scaffolded with `create-vue` (Vitest, ESLint + Oxlint, Prettier).
  No router or Pinia yet; add them when there is more than one page or shared state outgrows `App.vue`.
- **Layering:** `src/lib/` holds all calculation and ranking code as plain TypeScript with no Vue or
  DOM dependencies, so it can be unit-tested in isolation and reused (e.g. a CLI or precompute script).
  UI lives in `src/App.vue` and `src/components/`. ESLint (`app/lib-boundary` in `eslint.config.ts`)
  fails if `src/lib` imports Vue or UI code. UI imports lib through `@/lib` (the `index.ts` barrel).
- **Metrics are data-driven:** each metric declares its id, description, direction
  (`higherIsBetter`) and extra params in `src/lib/metrics.ts`. The UI renders pickers and param
  controls from this registry, so adding a metric shouldn't need UI changes.
- **Ranking:** competition ranking ("1, 2, 2, 4"); ties sorted by state name. Each metric is ranked
  on its own — no cross-metric averaging (per README).
- **Stubbed algorithms:** `computeMetric` currently returns seeded random scores. The seed is derived
  from metric + projection + params so the list is stable while you click around but changes when
  inputs change. Replace with real geometry later; `src/lib/random.ts` can then go.
- **Scope:** the 50 states only (no DC or territories) for now.
- **Editor settings:** `.vscode/settings.json` stays gitignored (personal). The shared baseline is
  committed as `.vscode/settings.example.json` for people to copy.
- **License:** MIT, copyright "Square States contributors".
