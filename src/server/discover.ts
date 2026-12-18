// Reads a project's website once to find its social accounts, and copies its
// icon into the database so members' browsers never load it from the site.
// The URLs come from a person or a page, so every hop is checked before it is fetched:
// http(s) only, default ports only, no private, loopback or link-local hosts.
// The check reads the hostname only: Workers can't resolve DNS first, so a
// public name that resolves to a private address isn't caught here.

import { parseSocials, type Discovered } from "./socialLinks";

const TIMEOUT_MS = 10_000;
const MAX_BYTES = 1_000_000;
const MAX_ICON_BYTES = 20_000;
const ICON_TYPES =
  /^image\/(png|jpeg|gif|webp|avif|svg\+xml|x-icon|vnd\.microsoft\.icon)$/;
const MAX_REDIRECTS = 3;
const USER_AGENT = "OpenAudience/1.0";

const NOTHING: Discovered = { handles: {}, iconUrl: null };

function privateIPv4(host: string): boolean {
  const parts = host.split(".").map(Number);
  if (
    parts.length !== 4 ||
    parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)
  ) {
    return false;
  }
  const [a, b] = parts as [number, number, number, number];
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

function blockedIPv6(host: string): boolean {
  const address = host.slice(1, -1).toLowerCase();
  if (address === "::" || address === "::1") return true;
  // ::ffff:127.0.0.1 is written ::ffff:7f00:1 once parsed.
  const mapped = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(address);
  if (mapped) {
    const high = parseInt(mapped[1]!, 16);
    const low = parseInt(mapped[2]!, 16);
    return privateIPv4(`${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`);
  }
  // Unique local fc00::/7, link-local fe80::/10, multicast ff00::/8, and other embeddings of IPv4.
  return (
    /^(f[cd]|fe[89ab]|ff)/.test(address) ||
    address.startsWith("::ffff:") ||
    address.startsWith("64:ff9b:")
  );
}

/** Whether the Worker may fetch this URL: a public http(s) host on its default port. */
export function isPublicUrl(url: URL): boolean {
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  if (url.port !== "" || url.username || url.password) return false;
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (host.startsWith("[")) return !blockedIPv6(host);
  if (/^[\d.]+$/.test(host)) return !privateIPv4(host);
  if (!host.includes(".")) return false;
  return !/(^|\.)(localhost|local|internal|localdomain|home|lan|arpa)$/.test(
    host,
  );
}

/** The first `limit` bytes of a body, and whether there was more. */
async function readBytes(
  response: Response,
  signal: AbortSignal,
  limit: number,
): Promise<{ bytes: Uint8Array; whole: boolean }> {
  const reader = response.body?.getReader();
  if (!reader) return { bytes: new Uint8Array(), whole: true };
  const chunks: Uint8Array[] = [];
  let size = 0;
  let whole = false;
  while (size <= limit && !signal.aborted) {
    const { done, value } = await reader.read();
    if (done) {
      whole = true;
      break;
    }
    chunks.push(value);
    size += value.byteLength;
  }
  await reader.cancel().catch(() => {});
  const bytes = new Uint8Array(Math.min(size, limit));
  let offset = 0;
  for (const chunk of chunks) {
    const part = chunk.subarray(0, bytes.length - offset);
    bytes.set(part, offset);
    offset += part.byteLength;
  }
  return { bytes, whole: whole && size <= limit };
}

/**
 * A successful answer from a public URL, following at most 3 redirects and
 * checking every hop, or null. The body of anything not returned is cancelled.
 */
async function fetchPublic(
  start: URL,
  accept: string,
  signal: AbortSignal,
  fetcher: typeof fetch,
): Promise<{ response: Response; url: URL } | null> {
  let url = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isPublicUrl(url)) return null;
    const response = await fetcher(url.href, {
      redirect: "manual",
      signal,
      headers: { "user-agent": USER_AGENT, accept },
    });
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      await response.body?.cancel().catch(() => {});
      url = new URL(location, url);
      continue;
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      return null;
    }
    return { response, url };
  }
  return null;
}

function base64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/** The icon as a data: URL, or null when it isn't a small image. */
async function inlineIcon(
  iconUrl: string,
  signal: AbortSignal,
  fetcher: typeof fetch,
): Promise<string | null> {
  const found = await fetchPublic(new URL(iconUrl), "image/*", signal, fetcher);
  if (!found) return null;
  const type = (found.response.headers.get("content-type") ?? "")
    .split(";")[0]!
    .trim()
    .toLowerCase();
  if (!ICON_TYPES.test(type)) {
    await found.response.body?.cancel().catch(() => {});
    return null;
  }
  const { bytes, whole } = await readBytes(
    found.response,
    signal,
    MAX_ICON_BYTES,
  );
  if (!whole || bytes.length === 0) return null;
  return `data:${type};base64,${base64(bytes)}`;
}

/**
 * The website's accounts and its icon as a data: URL, or nothing when it can't be read. Never
 * throws: a site that fails just leaves the Add account fields empty.
 */
export async function discoverSocials(
  website: string,
  fetcher: typeof fetch = fetch,
): Promise<Discovered> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  try {
    const found = await fetchPublic(
      new URL(website),
      "text/html,application/xhtml+xml",
      signal,
      fetcher,
    );
    if (!found) return NOTHING;
    if (!/html/i.test(found.response.headers.get("content-type") ?? "")) {
      await found.response.body?.cancel().catch(() => {});
      return NOTHING;
    }
    const { bytes } = await readBytes(found.response, signal, MAX_BYTES);
    const page = parseSocials(new TextDecoder().decode(bytes), found.url.href);
    const iconUrl = page.iconUrl
      ? await inlineIcon(page.iconUrl, signal, fetcher).catch(() => null)
      : null;
    return { handles: page.handles, iconUrl };
  } catch {
    return NOTHING;
  }
}
