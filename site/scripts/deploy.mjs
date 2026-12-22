// Deploys the built site, then tells Bing and the other IndexNow search
// engines which pages changed. The key is public: they read it from the site.
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { setTimeout } from "node:timers/promises";

const KEY = "409fd77a8b18d9f55c8c325cdb8a6542";

const sitemap = await readFile("dist/sitemap.xml", "utf8");
const pages = [...sitemap.matchAll(/<loc>(.+?)<\/loc>/g)].map(([, url]) => url);

// Hashed file names change with any style edit, the page's content doesn't.
const content = (html) => html.replaceAll(/\/assets\/[^"')\s]+/g, "");

const isChanged = async (url) => {
  const built = await readFile(
    `dist${new URL(url).pathname}index.html`,
    "utf8",
  );
  const live = await fetch(url).catch(() => null);
  return !live?.ok || content(await live.text()) !== content(built);
};

const changes = await Promise.all(pages.map(isChanged));
const urlList = pages.filter((_, i) => changes[i]);

if (process.argv.includes("--dry-run")) {
  console.log("Changed pages:", urlList);
  process.exit();
}

execFileSync("wrangler", ["deploy"], { stdio: "inherit" });

if (urlList.length) {
  // Some Cloudflare servers give the old version for about a minute.
  await setTimeout(60_000);
  const response = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: new URL(pages[0]).host, key: KEY, urlList }),
  }).catch((error) => ({ status: error.message }));
  console.log(`IndexNow: ${response.status} for`, urlList);
} else {
  console.log("IndexNow: no page changed");
}
