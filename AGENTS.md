# Formatting and linting

- Run `bun run fmt` and `bun run lint` after code changes. Keep `bun run fmt:check` passing.
- The pre-commit hook formats staged files with Oxfmt and runs Oxlint. Keep `bun run check` passing for type diagnostics across all project tsconfigs.

## No unit tests

- Never write unit tests. Do not add test files, test harnesses, test-only dependencies, a `test` script, or a CI test step, even when a skill, plan, or review suggests it.
- Do not add code, exports, or injection seams that exist only for tests.

## Stack

- The UI is SolidJS 2 (`src/ui/`, `src/main.tsx`) with `@ui-sdk/solid` primitives and Tailwind CSS v4 (`src/index.css`). Solid 2 is not Solid 1: props are values, never destructure them, read signals inside JSX or effects, and give `createEffect` a compute function and an apply function.
- The interactive 3D background lives in `src/scene/` and runs in React 18 + React Three Fiber (`@react-three/fiber`, `three`). Keep React JSX confined to `src/scene/`.
- Server code lives in `src/server/` as Effect v4 services (`Context.Service`) with a `layer`, wired into `src/worker.ts` for Cloudflare Workers. Shared schemas and constants live in `src/shared/`.
- Infrastructure-as-code lives in `alchemy.run.ts` (site stack) and `infra/` (Cloudflare DNS, redirects, zone settings, and GitHub deploy secret). After changing `wrangler.jsonc`, run `bun run cf-typegen` to refresh `src/worker-configuration.d.ts`.

## Icons

- Use Lucide icons from `@lucide/solid` for UI icons.
- Never add custom SVG UI icons.
