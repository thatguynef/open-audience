import { describe, expect, it } from "vitest";
import { discoverSocials, isPublicUrl } from "./discover";

const HTML = `<link rel="apple-touch-icon" href="/touch.png"><a href="https://x.com/brand">x</a>`;
const page = (body = HTML, type = "text/html; charset=utf-8") =>
  new Response(body, { status: 200, headers: { "content-type": type } });
const PNG = new Uint8Array([137, 80, 78, 71]);
const ICON = "data:image/png;base64,iVBORw==";
const image = (body: BodyInit = PNG, type = "image/png") =>
  new Response(body, { status: 200, headers: { "content-type": type } });
const site = (url: string) => (url.endsWith(".png") ? image() : page());
const redirect = (location: string) =>
  new Response(null, { status: 301, headers: { location } });

function recording(answer: (url: string) => Response) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetcher = (async (input: string, init: RequestInit) => {
    calls.push({ url: input, init });
    return answer(input);
  }) as typeof fetch;
  return { fetcher, calls };
}

describe("isPublicUrl", () => {
  it.each([
    "http://localhost/",
    "http://app.localhost/",
    "http://127.0.0.1/",
    "http://2130706433/",
    "http://0x7f.1/",
    "http://10.0.0.5/",
    "http://172.20.1.1/",
    "http://192.168.1.1/",
    "http://169.254.169.254/latest/meta-data/",
    "http://100.64.0.1/",
    "http://0.0.0.0/",
    "http://[::1]/",
    "http://[::ffff:127.0.0.1]/",
    "http://[fd00::1]/",
    "http://[fe80::1]/",
    "http://printer.local/",
    "http://metadata.google.internal/",
    "http://intranet/",
    "https://example.com:8443/",
    "https://user:pass@example.com/",
    "ftp://example.com/",
    "file:///etc/passwd",
  ])("refuses %s", (url) => {
    expect(isPublicUrl(new URL(url))).toBe(false);
  });

  it.each([
    "https://example.org/",
    "http://example.com/path",
    "https://93.184.216.34/",
    "https://[2606:4700::1111]/",
  ])("allows %s", (url) => {
    expect(isPublicUrl(new URL(url))).toBe(true);
  });
});

describe("discoverSocials", () => {
  it("reads the page, then copies its icon into a data: URL, with no automatic redirects", async () => {
    const { fetcher, calls } = recording(site);
    expect(await discoverSocials("https://example.com/", fetcher)).toEqual({
      handles: { x: "brand" },
      iconUrl: ICON,
    });
    expect(calls.map((call) => call.url)).toEqual([
      "https://example.com/",
      "https://example.com/touch.png",
    ]);
    for (const call of calls) {
      expect(call.init.redirect).toBe("manual");
      expect(new Headers(call.init.headers).get("user-agent")).toBe(
        "OpenAudience/1.0",
      );
    }
  });

  it("follows up to 3 redirects and resolves against the last URL", async () => {
    const { fetcher, calls } = recording((url) =>
      url === "https://example.com/"
        ? redirect("https://www.example.com/")
        : url === "https://www.example.com/"
          ? redirect("/en")
          : url === "https://www.example.com/en"
            ? redirect("/en/")
            : site(url),
    );
    const found = await discoverSocials("https://example.com/", fetcher);
    expect(calls.map((call) => call.url)).toEqual([
      "https://example.com/",
      "https://www.example.com/",
      "https://www.example.com/en",
      "https://www.example.com/en/",
      "https://www.example.com/touch.png",
    ]);
    expect(found.iconUrl).toBe(ICON);
  });

  it("gives up after a 4th redirect", async () => {
    let hop = 0;
    const { fetcher, calls } = recording(() =>
      redirect(`https://example.com/${++hop}`),
    );
    expect(await discoverSocials("https://example.com/", fetcher)).toEqual({
      handles: {},
      iconUrl: null,
    });
    expect(calls).toHaveLength(4);
  });

  it("never follows a redirect to a private host", async () => {
    const { fetcher, calls } = recording(() =>
      redirect("http://169.254.169.254/latest/meta-data/"),
    );
    expect(await discoverSocials("https://example.com/", fetcher)).toEqual({
      handles: {},
      iconUrl: null,
    });
    expect(calls.map((call) => call.url)).toEqual(["https://example.com/"]);
  });

  it("never fetches a private start URL", async () => {
    const { fetcher, calls } = recording(() => page());
    expect(await discoverSocials("http://127.0.0.1/", fetcher)).toEqual({
      handles: {},
      iconUrl: null,
    });
    expect(calls).toHaveLength(0);
  });

  it("returns nothing for errors, non-HTML and a failing fetch", async () => {
    const empty = { handles: {}, iconUrl: null };
    expect(
      await discoverSocials(
        "https://example.com/",
        recording(
          () =>
            new Response("no", {
              status: 500,
              headers: { "content-type": "text/html" },
            }),
        ).fetcher,
      ),
    ).toEqual(empty);
    expect(
      await discoverSocials(
        "https://example.com/",
        recording(() => page("{}", "application/json")).fetcher,
      ),
    ).toEqual(empty);
    expect(
      await discoverSocials("https://example.com/", (async () => {
        throw new TypeError("network");
      }) as typeof fetch),
    ).toEqual(empty);
    expect(
      await discoverSocials("not a url", recording(() => page()).fetcher),
    ).toEqual(empty);
  });

  it("never fetches an icon on a private host", async () => {
    const { fetcher, calls } = recording((url) =>
      url.endsWith(".png")
        ? image()
        : page(`<link rel="icon" href="http://192.168.1.1/router.png">`),
    );
    expect(
      (await discoverSocials("https://example.com/", fetcher)).iconUrl,
    ).toBeNull();
    expect(calls).toHaveLength(1);
  });

  it("never follows an icon redirect to a private host", async () => {
    const { fetcher, calls } = recording((url) =>
      url.endsWith(".png")
        ? redirect("http://169.254.169.254/icon.png")
        : page(),
    );
    expect(
      (await discoverSocials("https://example.com/", fetcher)).iconUrl,
    ).toBeNull();
    expect(calls).toHaveLength(2);
  });

  it("keeps the accounts but no icon when the icon isn't a small image", async () => {
    const tooBig = new Uint8Array(100_001);
    const found = (body: () => Response) =>
      discoverSocials(
        "https://example.com/",
        recording((url) => (url.endsWith(".png") ? body() : page())).fetcher,
      );
    expect(await found(() => image(tooBig))).toEqual({
      handles: { x: "brand" },
      iconUrl: null,
    });
    expect(
      (await found(() => image("<html></html>", "text/html"))).iconUrl,
    ).toBeNull();
    expect(
      (await found(() => new Response("missing", { status: 404 }))).iconUrl,
    ).toBeNull();
    expect(
      (await found(() => image("<svg/>", "image/svg+xml; charset=utf-8")))
        .iconUrl,
    ).toBe("data:image/svg+xml;base64,PHN2Zy8+");
  });

  it("reads at most about 1 MB of the page", async () => {
    const late = `${"<p>filler</p>".repeat(100_000)}<a href="https://x.com/late">x</a>`;
    const { fetcher } = recording(() =>
      page(`<a href="https://instagram.com/early">i</a>${late}`),
    );
    const found = await discoverSocials("https://example.com/", fetcher);
    expect(found.handles).toEqual({ instagram: "early" });
  });
});
