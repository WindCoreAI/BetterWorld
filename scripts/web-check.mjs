#!/usr/bin/env node
/**
 * Web app check: does a running web app actually serve the platform's data?
 *
 *   node scripts/web-check.mjs
 *
 * The loop check (scripts/loop-check.mjs) proves the API works. This proves
 * the web app in front of it does, for the things only a running web server
 * can get wrong: pages rendered on the server with data fetched from the API,
 * files read from disk, and the headers that decide whether the browser is
 * allowed to talk to the API at all. Run it after the loop check, so there is
 * something to show.
 *
 * Settings (environment):
 *   WEB_URL   where the web app is            (default http://localhost:3000)
 *   API_URL   where the browser finds the API (default http://localhost:4000)
 *
 * No dependencies; needs Node 22+.
 */

const WEB_URL = (process.env.WEB_URL ?? "http://localhost:3000").replace(/\/$/, "");
const API_URL = (process.env.API_URL ?? "http://localhost:4000").replace(/\/$/, "");

/** Longest wait this script accepts when the API asks it to slow down. */
const MAX_RATE_LIMIT_WAIT_S = 70;

let failures = 0;

async function step(name, run) {
  try {
    const detail = await run();
    console.log(`  ok   ${name}${detail ? `  — ${detail}` : ""}`);
  } catch (err) {
    failures++;
    console.log(`  FAIL ${name}  — ${err instanceof Error ? err.message : String(err)}`);
  }
}

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * A request to the API that waits when told to. This script usually runs right
 * after the loop check, from the same address, and requests made without
 * signing in share one allowance per address per minute.
 */
async function api(path, init) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${API_URL}/api/v1${path}`, init);
    const retryAfter = Number(res.headers.get("retry-after") ?? NaN);
    if (res.status !== 429 || attempt >= 2 || !(retryAfter > 0) || retryAfter > MAX_RATE_LIMIT_WAIT_S) return res;
    console.log(`       (rate limited; waiting ${retryAfter}s as asked)`);
    await res.arrayBuffer().catch(() => undefined);
    await sleep(retryAfter * 1000 + 500);
  }
}

/** The `data` of an API answer, or an error that says what the API said instead. */
async function apiData(path) {
  const res = await api(path);
  const body = await res.json().catch(() => null);
  expect(res.ok && body?.ok, `GET ${path} answered ${res.status}${body?.error?.code ? ` (${body.error.code})` : ""}`);
  return body.data;
}

async function page(path) {
  const res = await fetch(`${WEB_URL}${path}`, { redirect: "manual" });
  return { res, html: await res.text() };
}

/**
 * The figure shown for a label in the home page's counters, which are a
 * description list: <dt>label</dt><dd>figure</dd>.
 */
function counter(html, label) {
  const match = new RegExp(`<dt[^>]*>${label}</dt>\\s*<dd[^>]*>(?:<!-- -->)?([^<]*)</dd>`).exec(html);
  return match ? match[1].trim() : null;
}

console.log(`\nWeb app check against ${WEB_URL} (API at ${API_URL})\n`);

let person = null;

await step("The home page shows the platform's real numbers", async () => {
  const { res, html } = await page("/");
  expect(res.status === 200, `GET / answered ${res.status}`);

  const shown = {};
  for (const label of ["Problems Identified", "Solutions Proposed", "Missions Completed"]) {
    const value = counter(html, label);
    expect(value !== null, `no "${label}" counter on the page`);
    expect(/^[\d,]+$/.test(value), `"${label}" shows "${value}", not a number: the web server could not reach the API`);
    shown[label] = Number(value.replace(/,/g, ""));
  }

  // The page reuses the API's answer for five minutes, so it may be behind the
  // API but never ahead of it. A number proves the web server reached the API;
  // when it cannot, the page shows a dash, which is caught above.
  const totals = (await apiData("/impact/dashboard")).totals ?? {};
  const now = {
    "Problems Identified": totals.problemsReported,
    "Solutions Proposed": totals.solutionsProposed,
    "Missions Completed": totals.missionsCompleted,
  };
  for (const [label, value] of Object.entries(shown)) {
    expect(value <= now[label], `page shows ${value} for "${label}", more than the API's ${now[label]}`);
  }

  const summary = `${shown["Problems Identified"]} problems, ${shown["Solutions Proposed"]} solutions, ${shown["Missions Completed"]} missions completed`;
  const behind = Object.entries(shown).some(([label, value]) => value < now[label]);
  return behind ? `${summary} (up to five minutes behind the API, as designed)` : summary;
});

await step("The browser is allowed to reach the API", async () => {
  const { res } = await page("/problems");
  expect(res.status === 200, `GET /problems answered ${res.status}`);

  const csp = res.headers.get("content-security-policy") ?? "";
  const connect = (/connect-src ([^;]+)/.exec(csp)?.[1] ?? "").split(" ");
  const images = (/img-src ([^;]+)/.exec(csp)?.[1] ?? "").split(" ");
  const apiOrigin = new URL(API_URL).origin;
  expect(connect.includes(apiOrigin), `the page's policy does not let it call ${apiOrigin} (connect-src: ${connect.join(" ")})`);
  expect(
    images.includes(apiOrigin) || (images.includes("https:") && apiOrigin.startsWith("https:")),
    `the page's policy does not let it show photos from ${apiOrigin} (img-src: ${images.join(" ")})`,
  );

  // And the API accepts requests from this web app's address.
  const origin = new URL(WEB_URL).origin;
  const answer = await api("/problems?limit=1", { headers: { Origin: origin } });
  expect(answer.status !== 429, "still rate limited after waiting");
  expect(
    answer.headers.get("access-control-allow-origin") === origin,
    `the API does not accept requests from ${origin} (check CORS_ORIGINS)`,
  );

  return `policy allows ${apiOrigin}; API accepts ${origin}`;
});

await step("Live updates are reachable at the API's address", async () => {
  // Without a token the endpoint opens the connection and closes it with a
  // policy code. Getting that far proves the three things a deployment gets
  // wrong: the WebSocket upgrade reaches the API through whatever is in front
  // of it, on the API's own address; and the API accepts this web app's origin.
  const origin = new URL(WEB_URL).origin;
  const url = `${API_URL.replace(/^http(s?)(?=:)/i, (_scheme, secure) => (secure ? "wss" : "ws"))}/ws/human`;
  const outcome = await new Promise((resolve) => {
    let opened = false;
    const socket = new WebSocket(url, { headers: { Origin: origin } });
    const timer = setTimeout(() => resolve({ opened, timedOut: true }), 8000);
    socket.addEventListener("open", () => (opened = true));
    socket.addEventListener("close", (event) => {
      clearTimeout(timer);
      resolve({ opened, code: event.code, reason: event.reason });
    });
    socket.addEventListener("error", () => undefined);
  });

  expect(outcome.opened, `could not open ${url} from ${origin}: the upgrade did not reach the API, or it refused this origin`);
  expect(outcome.code === 1008, `expected the API to close the unauthenticated connection with code 1008, got ${outcome.code}`);
  return `${url} answers (closed without a token, as it should)`;
});

await step("A person's public page is rendered with their data", async () => {
  const board = await apiData("/leaderboards/reputation?limit=5");
  const entries = Array.isArray(board) ? board : board?.entries ?? [];
  expect(entries.length > 0, "nobody on the leaderboard to look at (run the loop check first)");
  person = entries[0];

  const name = (await apiData(`/portfolios/${person.humanId}`)).displayName;

  const { res, html } = await page(`/portfolio/${person.humanId}`);
  expect(res.status === 200, `GET /portfolio/… answered ${res.status}`);
  const title = /<title>([^<]*)<\/title>/.exec(html)?.[1] ?? "";
  expect(title.includes(name), `page title is "${title}", without the person's name: the web server could not reach the API`);

  return `title: "${title}"`;
});

await step("Their share preview image is drawn", async () => {
  expect(person, "no person from the previous step");
  const res = await fetch(`${WEB_URL}/portfolio/${person.humanId}/opengraph-image`);
  expect(res.status === 200, `the preview image answered ${res.status}`);
  expect((res.headers.get("content-type") ?? "").startsWith("image/png"), `it is ${res.headers.get("content-type")}, not a PNG`);
  const bytes = (await res.arrayBuffer()).byteLength;
  expect(bytes > 5000, `it is only ${bytes} bytes`);
  return `${Math.round(bytes / 1024)} kB PNG`;
});

await step("Pages read from files are there", async () => {
  const { res, html } = await page("/blog");
  expect(res.status === 200, `GET /blog answered ${res.status}`);
  const slug = /href="\/blog\/([a-z0-9-]+)"/.exec(html)?.[1];
  expect(slug, "no blog post linked from /blog");
  const post = await page(`/blog/${slug}`);
  expect(post.res.status === 200, `GET /blog/${slug} answered ${post.res.status}`);
  expect(post.html.length > 5000, "the post is nearly empty");
  return `/blog/${slug}`;
});

console.log(failures === 0 ? "\nWeb app check passed.\n" : `\nWeb app check: ${failures} step(s) failed.\n`);
process.exit(failures === 0 ? 0 : 1);
