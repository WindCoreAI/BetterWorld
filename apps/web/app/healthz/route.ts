/**
 * Is the web server up? For container health checks and load balancers.
 *
 * Deliberately says nothing about the API. A health check that loaded a real
 * page made the web server fetch from the API every few seconds, and marked
 * the web app unhealthy whenever the API was slow, which is how a restart
 * policy turns one problem into two.
 */
export const dynamic = "force-static";

export function GET() {
  return new Response("ok\n", {
    status: 200,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });
}
