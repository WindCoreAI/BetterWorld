/**
 * Where live updates (WebSocket) are found.
 *
 * The API serves them on its own address, so unless told otherwise this is the
 * API's address with the scheme changed: http → ws, https → wss. Set
 * NEXT_PUBLIC_WS_URL only when they are served somewhere else.
 *
 * (The default used to be port 3001 of this machine, which is right only for
 * local development: every other deployment had to know to set it, and to
 * expose a second port.)
 */
export function wsBaseFor(apiUrl: string | undefined, wsUrl: string | undefined): string {
  const explicit = wsUrl?.trim();
  if (explicit) return explicit.replace(/\/$/, "");
  return (apiUrl?.trim() || "http://localhost:4000")
    .replace(/\/$/, "")
    .replace(/^http(s?)(?=:)/i, (_scheme, secure: string) => (secure ? "wss" : "ws"));
}

export const WS_BASE = wsBaseFor(process.env.NEXT_PUBLIC_API_URL, process.env.NEXT_PUBLIC_WS_URL);
