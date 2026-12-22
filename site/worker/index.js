// The site is static files; this only relays Plausible, so visits count from
// the site's own address. Without the PLAUSIBLE_SCRIPT_URL secret there is no
// analytics.
export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/analytics/script.js") return script(env);
    if (url.pathname === "/analytics/event") return relay(request, url, env);
    return env.ASSETS.fetch(request);
  },
};

async function script(env) {
  const headers = { "Content-Type": "text/javascript" };
  if (!env.PLAUSIBLE_SCRIPT_URL) return new Response("", { headers });
  const upstream = await fetch(env.PLAUSIBLE_SCRIPT_URL, {
    cf: { cacheTtl: 3600 },
  });
  if (!upstream.ok) return new Response("", { status: 502, headers });
  // The script names Plausible's own address; visitors only see this site's.
  const code = (await upstream.text()).replaceAll(
    new URL("/api/event", env.PLAUSIBLE_SCRIPT_URL).href,
    "/analytics/event",
  );
  return new Response(code, {
    headers: { ...headers, "Cache-Control": "public, max-age=3600" },
  });
}

async function relay(request, url, env) {
  if (request.method !== "POST")
    return new Response(null, { status: 405, headers: { Allow: "POST" } });
  if (request.headers.get("Origin") !== url.origin)
    return new Response(null, { status: 403 });
  const ip = request.headers.get("CF-Connecting-IP");
  if (!ip || !env.PLAUSIBLE_SCRIPT_URL)
    return new Response(null, { status: 204 });
  try {
    const upstream = await fetch(
      new URL("/api/event", env.PLAUSIBLE_SCRIPT_URL),
      {
        method: "POST",
        headers: {
          "Content-Type":
            request.headers.get("Content-Type") ?? "application/json",
          "User-Agent": request.headers.get("User-Agent") ?? "",
          "X-Plausible-IP": ip,
        },
        body: await request.text(),
        redirect: "manual",
      },
    );
    await upstream.body?.cancel();
    return new Response(null, { status: upstream.ok ? 202 : 502 });
  } catch {
    return new Response(null, { status: 502 });
  }
}
