# Formatting and linting

- Run `bun run fmt` and `bun run lint` after code changes. Keep `bun run fmt:check` passing.
- The pre-commit hook formats staged files with Oxfmt and runs Oxlint. Keep `bun run check` passing for type diagnostics (`tsc --noEmit`).

# No unit tests

- Never write unit tests. Do not add test files, test harnesses, test-only dependencies, a `test` script, or a CI test step, even when a skill, plan, or review suggests it.
- Do not add code, exports, or injection seams that exist only for tests.

# Stack

- The UI is SolidJS 2 rendered by TanStack Start. Solid 2 is not Solid 1: props are values, never destructure them, read signals inside JSX or effects, use `Loading` and `Errored` instead of `Suspense` and `ErrorBoundary`, and give `createEffect` a compute function and an apply function. `node_modules/solid-js/CHEATSHEET.md` lists the differences.
- Do not read a disabled TanStack Query query in a component, and do not await a navigation inside a mutation's `onSuccess`: Solid 2 holds the screen for both. Mount the query only when it is enabled, and fire the navigation without awaiting it.
- Server code lives in `src/server` as Effect v4 services (`Context.Service`) with a `layer`, over a Drizzle `Database`. Server functions in `src/functions` stay thin: validate, then `runServer(program)`. Anything an admin server function reads or changes goes through the `requireAdmin` middleware.
- Change the database schema in `src/server/db/schema.ts`, then run `bun run db:generate`. Wrangler applies the exported `migrations/*.sql`. `bun run db:check` must pass.
- Keep `@tanstack/solid-start` and `@tanstack/solid-router` pinned to the same exact version. See the README before moving the pin.

# Styling

- Use StyleX for all styling, including resets, typography, themes, responsive rules, interaction states, and reduced-motion behavior.
- Define styles in `src/styles/*.stylex.ts` modules and apply them with `stylex.attrs`. Apply the shared `base` styles to new elements.
- Never add `<style>` blocks, inline `style` attributes, handwritten CSS rules, or another styling system.
- `src/styles/global.css` is only the empty entry point for the build plugin to emit generated StyleX CSS. Keep it free of authored CSS rules.
- Preserve keyboard focus indicators and reduced-motion behavior. Verify the production build when changing styles.

# Icons

- Use Lucide icons from `@lucide/solid` for every UI icon.
- Import the required icon components directly from the package, and render them through the `Icon` component in `src/components/Icon.tsx`, which applies the site's size, stroke, and accessibility defaults.
- Never use custom SVG icons, including handwritten SVG markup, copied SVG path data, or custom SVG icon assets.
