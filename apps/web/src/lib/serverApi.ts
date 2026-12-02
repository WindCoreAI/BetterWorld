/**
 * The API's address as seen from the web server itself.
 *
 * A page rendered on the server calls the API from wherever the web server
 * runs. In a container network that is not the address a browser uses
 * (NEXT_PUBLIC_API_URL): "localhost" there is the web container, so the home
 * page's counters and the portfolio previews silently showed nothing.
 * API_INTERNAL_URL names the API on the internal network. Without it the
 * public address is used, which is right whenever both reach the API the same
 * way (local development, a hosted web app talking to a public API).
 *
 * Read when called rather than when the module loads, so that a value present
 * only when the server runs (and not when it was built) is seen.
 */
export function serverApiBase(): string {
  return (
    process.env.API_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:4000"
  );
}
