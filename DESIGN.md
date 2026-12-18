# Design

OpenAudience sits in an EveryApp Gateway next to other apps, so it shares their
shell: a sidebar and one raised panel, and shadcn `base-nova` components on
Base UI.

## Tokens (`src/client/styles/app.css`)

- Surfaces: `background` (sidebar), `panel` (the raised page), `card`.
- `primary` is ink in light and blue in dark. `brand` green is only the "Yours"
  pill; nothing else is green except the `up` delta.
- `chart-1…5` are entity colours. On Competition, competitors take them in the
  order they were added; your brand is `foreground`.
- `platform-*` give each platform one fixed colour.
- `up` and `down`: green up, amber down. `destructive` only for 0 posts and
  destructive actions.
- Text: `foreground`, `muted-foreground`, `faint` (still AA on a card). No
  opacity on text.

## Type

Instrument Sans for text, Geist Mono for labels, figures and axis ticks.
Numbers use `figure` (tabular).

## Rules

- Colour follows the entity, never its rank. Text never wears a series colour.
- One axis per chart. Growth is absolute: followers gained in the period.
- One period switch (7, 30, 90 days) drives every number on a page. A delta
  says what it measured; a period the readings don't cover is labelled with
  the days they do cover.
- No coloured left borders. No taglines or helper text.
- Every list and chart has an empty state (`EmptyState`): what will appear, why
  when it isn't obvious, one action when one helps.
- Phone: the sidebar folds into the top bar, cards stack, wide tables scroll
  sideways.
