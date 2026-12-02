/**
 * Working out which client a request came from.
 *
 * Every per-address limit (requests per minute, sign-in attempts, sign-ups)
 * depends on this, and it is easy to get wrong in two opposite ways:
 *
 * - Believe a header the client can set (X-Real-IP, X-Forwarded-For) and
 *   anyone can pick a fresh address for every request, so no limit applies to
 *   them. This is what happened whenever the API was reachable directly.
 * - Believe only the connection, and behind a reverse proxy every visitor
 *   appears to be the proxy: one shared allowance for the whole site.
 *
 * The rule here: the address of the connection is the client, unless the
 * connection comes from a proxy. Only a proxy's word about who it is
 * forwarding for is taken.
 *
 * Which addresses are proxies is set by TRUSTED_PROXIES:
 *
 *   unset                    any address that cannot be an Internet client:
 *                            this machine and the private network ranges.
 *                            Right for containers, a proxy on the same host,
 *                            and hosting platforms, with nothing to configure.
 *   10.0.0.5,172.18.0.0/16   exactly these addresses and ranges.
 *   none                     no proxies: forwarding headers are never used.
 */
import net from "node:net";

export interface ProxyTrust {
  /** How the list was arrived at, for messages. */
  mode: "private-networks" | "listed" | "none";
  /** True when a connection from `ip` is a proxy whose headers are believed. */
  isProxy(ip: string): boolean;
  /** Entries of TRUSTED_PROXIES that could not be understood. */
  invalid: string[];
}

/** Addresses that are never an Internet client's: this machine and private networks. */
const PRIVATE_NETWORKS: Array<[string, number, "ipv4" | "ipv6"]> = [
  ["127.0.0.0", 8, "ipv4"], // this machine
  ["10.0.0.0", 8, "ipv4"],
  ["172.16.0.0", 12, "ipv4"], // includes Docker's default networks
  ["192.168.0.0", 16, "ipv4"],
  ["169.254.0.0", 16, "ipv4"], // link-local
  ["100.64.0.0", 10, "ipv4"], // carrier-grade NAT space, used inside clusters and overlays
  ["::1", 128, "ipv6"],
  ["fc00::", 7, "ipv6"], // unique local
  ["fe80::", 10, "ipv6"], // link-local
];

const family = (ip: string) => (net.isIP(ip) === 6 ? "ipv6" : "ipv4");

/**
 * A bare, valid IP address, or "" if `value` is not one. Accepts the forms
 * that show up in practice: IPv4 written as IPv6 ("::ffff:203.0.113.9"), an
 * address with a port ("203.0.113.9:4431", "[2001:db8::1]:4431") and
 * surrounding spaces.
 */
export function normalizeIp(value: string | undefined | null): string {
  let ip = (value ?? "").trim();
  if (!ip) return "";

  const bracketed = /^\[([^\]]+)\](?::\d+)?$/.exec(ip);
  if (bracketed) ip = bracketed[1] as string;
  else if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(ip)) ip = ip.slice(0, ip.lastIndexOf(":"));

  if (ip.toLowerCase().startsWith("::ffff:") && net.isIPv4(ip.slice(7))) ip = ip.slice(7);

  return net.isIP(ip) ? ip : "";
}

function blockList(entries: Array<[string, number | null, "ipv4" | "ipv6"]>): net.BlockList {
  const list = new net.BlockList();
  for (const [address, prefix, kind] of entries) {
    if (prefix === null) list.addAddress(address, kind);
    else list.addSubnet(address, prefix, kind);
  }
  return list;
}

const privateNetworks = blockList(PRIVATE_NETWORKS);

/** Read a TRUSTED_PROXIES value. */
export function parseTrustedProxies(setting: string | undefined): ProxyTrust {
  const entries = (setting ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

  if (entries.length === 0) {
    return {
      mode: "private-networks",
      isProxy: (ip) => !!ip && privateNetworks.check(ip, family(ip)),
      invalid: [],
    };
  }

  if (entries.length === 1 && entries[0]?.toLowerCase() === "none") {
    return { mode: "none", isProxy: () => false, invalid: [] };
  }

  const listed = new net.BlockList();
  const invalid: string[] = [];
  for (const entry of entries) {
    const parsed = parseEntry(entry);
    if (!parsed) invalid.push(entry);
    else if (parsed.prefix === null) listed.addAddress(parsed.address, family(parsed.address));
    else listed.addSubnet(parsed.address, parsed.prefix, family(parsed.address));
  }

  return {
    mode: "listed",
    isProxy: (ip) => !!ip && listed.check(ip, family(ip)),
    invalid,
  };
}

/** One TRUSTED_PROXIES entry: an address ("10.0.0.5") or a range ("10.0.0.0/8"). Null if it is neither. */
function parseEntry(entry: string): { address: string; prefix: number | null } | null {
  const parts = entry.split("/");
  if (parts.length > 2) return null;

  const address = normalizeIp(parts[0]);
  if (!address) return null;
  if (parts.length === 1) return { address, prefix: null };

  const rawPrefix = parts[1] ?? "";
  const prefix = Number(rawPrefix);
  const widest = net.isIP(address) === 6 ? 128 : 32;
  if (!/^\d+$/.test(rawPrefix) || prefix > widest) return null;
  return { address, prefix };
}

export interface ConnectionInfo {
  /** Address the connection came from, as the server sees it. */
  peer: string | undefined;
  /** X-Forwarded-For header, if any. */
  forwardedFor?: string | undefined;
  /** X-Real-IP header, if any. */
  realIp?: string | undefined;
}

export interface ClientIpResult {
  /** The client's address, or "unknown" when there is no connection to look at. */
  ip: string;
  /**
   * Set when the connection came from a private address that is not a listed
   * proxy, yet carried forwarding headers: almost certainly a proxy that
   * TRUSTED_PROXIES does not mention, whose visitors are all being counted as
   * one client.
   */
  unlistedProxy?: string;
}

/**
 * The client a request came from.
 *
 * From a proxy, that is the last address in X-Forwarded-For which is not
 * itself a proxy: each proxy appends the address it received the request
 * from, so the end of the list is what the nearest proxy saw, and anything
 * the original client wrote sits at the start where it is never reached. If
 * every entry is a proxy address the last one is used. X-Real-IP is the
 * fallback for a proxy that sets only that.
 */
export function resolveClientIp(connection: ConnectionInfo, trust: ProxyTrust): ClientIpResult {
  const peer = normalizeIp(connection.peer);
  // Nothing to go on. Headers alone prove nothing, so they are not used.
  if (!peer) return { ip: "unknown" };

  if (!trust.isProxy(peer)) {
    const forwards = !!(connection.forwardedFor?.trim() || connection.realIp?.trim());
    const looksLikeProxy = trust.mode === "listed" && forwards && privateNetworks.check(peer, family(peer));
    return looksLikeProxy ? { ip: peer, unlistedProxy: peer } : { ip: peer };
  }

  const chain = (connection.forwardedFor ?? "").split(",").map(normalizeIp).filter(Boolean);
  for (let i = chain.length - 1; i >= 0; i--) {
    const hop = chain[i] as string;
    if (!trust.isProxy(hop)) return { ip: hop };
  }
  const last = chain[chain.length - 1];
  if (last) return { ip: last };

  const realIp = normalizeIp(connection.realIp);
  if (realIp) return { ip: realIp };

  return { ip: peer };
}
