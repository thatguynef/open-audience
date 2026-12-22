import type { Platform } from "@/lib/platforms";

/** One comparison page: src/compare/<slug>.json, shown at /compare/<slug>/. */
export interface Comparison {
  /** The other tool's name, as it writes it. */
  name: string;
  /** The day its prices and features were read, YYYY-MM-DD. */
  checked: string;
  /** The page's <title>, 60 characters at most. */
  title: string;
  /** The search result's text, 155 characters at most. */
  description: string;
  /** The heading, "<name> alternative" in it. */
  heading: string;
  /** The difference in two short sentences, 30 words at most. */
  summary: string;
  /** Dollars a month for the same 20 accounts, the cheapest first. */
  prices: { label: string; note: string; usd: number }[];
  /** What the prices leave out. */
  pricesNote: string;
  /** The networks of ours where the other tool tracks competitors. */
  networks: { them: Platform[]; note: string };
  /** Pick the other tool when… */
  pickThem: string[];
  /** Pick OpenAudience when… */
  pickUs: string[];
  /** The table's rows. */
  rows: { label: string; us: string; them: string }[];
  questions: { question: string; answer: string }[];
  /** The other tool's own pages the facts come from. */
  sources: { label: string; url: string }[];
}
