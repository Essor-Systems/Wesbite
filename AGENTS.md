# Formatting and linting

- Run `bun run fmt` and `bun run lint` after code changes. Keep `bun run fmt:check` passing.
- The pre-commit hook formats staged files with Oxfmt and runs Oxlint. Keep `bun run check` passing for Astro template and type diagnostics.

# Styling

- Use StyleX for all styling, including resets, typography, themes, responsive rules, interaction states, and reduced-motion behavior.
- Define styles in `src/styles/*.stylex.ts` modules and apply them with `stylex.attrs`. Apply the shared `base` styles to new elements.
- Never add `<style>` blocks, inline `style` attributes, handwritten CSS rules, or another styling system.
- `src/styles/global.css` is only the empty entry point for the build plugin to emit generated StyleX CSS. Keep it free of authored CSS rules.
- Preserve keyboard focus indicators and reduced-motion behavior. Verify the production build when changing styles.

# Icons

- Use Lucide icons from `@lucide/astro` for every UI icon.
- Import the required icon components directly from the package.
- Never use custom SVG icons, including handwritten SVG markup, copied SVG path data, or custom SVG icon assets.
