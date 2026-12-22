import type { Comparison } from "./types";

const files = import.meta.glob<Comparison>("./*.json", {
  eager: true,
  import: "default",
});

export const comparisons = Object.entries(files).map(([file, page]) => ({
  ...page,
  path: `/compare/${file.slice(2, -5)}/`,
}));
