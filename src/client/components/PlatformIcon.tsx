import type { ReactNode } from "react";
import { platformColor, type Platform } from "@/lib/platforms";

// Platform glyphs on a 24-unit grid. Lucide's brand icons are deprecated, so
// the app keeps its own.
const GLYPHS: Record<Platform, (color: string) => ReactNode> = {
  x: (color) => (
    <path
      d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z"
      fill={color}
    />
  ),
  instagram: (color) => (
    <path
      d="M8 3h8a5 5 0 0 1 5 5v8a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5V8a5 5 0 0 1 5-5ZM12 7.8a4.2 4.2 0 1 0 0 8.4a4.2 4.2 0 1 0 0-8.4M17.2 6.7h.1"
      fill="none"
      stroke={color}
      strokeWidth="2.2"
      strokeLinecap="round"
    />
  ),
  tiktok: (color) => (
    <path
      d="M13.5 3v11.5a3.75 3.75 0 1 1-3.75-3.75M13.5 3c.4 3.1 2.6 5.2 6 5.4"
      fill="none"
      stroke={color}
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  youtube: (color) => (
    <>
      <path
        d="M5 6h14a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3Z"
        fill="none"
        stroke={color}
        strokeWidth="2.2"
      />
      <path d="M10 9.2v5.6l5-2.8Z" fill={color} />
    </>
  ),
  facebook: (color) => (
    <path
      d="M14 22v-8.2h2.9l.45-3.4H14V8.2c0-1 .3-1.7 1.75-1.7h1.8V3.5a24 24 0 0 0-2.6-.13c-2.6 0-4.4 1.6-4.4 4.5v2.5H7.6v3.4h2.95V22Z"
      fill={color}
    />
  ),
  linkedin: (color) => (
    <path
      d="M3.8 9h3.6v11.5H3.8ZM5.6 3.2a2.05 2.05 0 1 1 0 4.1a2.05 2.05 0 0 1 0-4.1ZM9.9 9h3.45v1.6c.5-.9 1.7-1.85 3.5-1.85 3.7 0 4.4 2.4 4.4 5.6v6.15h-3.6v-5.5c0-1.3 0-3-1.85-3s-2.15 1.45-2.15 2.9v5.6H9.9Z"
      fill={color}
    />
  ),
};

/** The platform's glyph in a disc of its colour. */
export function PlatformBadge({
  platform,
  size = 22,
}: {
  platform: Platform;
  size?: number;
}) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 32 32"
      width={size}
      height={size}
      className="shrink-0"
    >
      <circle cx="16" cy="16" r="16" fill={platformColor(platform)} />
      <g transform="translate(8.2 8.2) scale(.65)">
        {GLYPHS[platform]("var(--platform-on)")}
      </g>
    </svg>
  );
}

/** X's glyph fills its whole box, so it is drawn this much smaller to look the same size as the others. */
const GLYPH_INSET: Partial<Record<Platform, number>> = { x: 2 };

/** The bare glyph in the current text colour, for filters and column heads. */
export function PlatformGlyph({
  platform,
  size = 14,
}: {
  platform: Platform;
  size?: number;
}) {
  const drawn = size - (GLYPH_INSET[platform] ?? 0);
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      width={drawn}
      height={drawn}
      className="shrink-0"
    >
      {GLYPHS[platform]("currentColor")}
    </svg>
  );
}
