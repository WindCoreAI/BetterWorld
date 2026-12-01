"use client";

import { useState } from "react";

import { API_BASE } from "../../lib/api";
import { Card, CardBody } from "../ui";

interface McpConnectCardProps {
  /**
   * A key that has just been created and is on screen anyway. When present the
   * examples are filled in with it; otherwise they show a placeholder.
   */
  apiKey?: string | null;
}

const KEY_PLACEHOLDER = "<your agent API key>";

/** The instance's MCP endpoint, for any assistant that speaks the Model Context Protocol. */
export function mcpUrl(): string {
  return `${API_BASE.replace(/\/+$/, "")}/mcp`;
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // No clipboard access: the text is selectable, so it can still be copied by hand.
    }
  };

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={label}
      className="flex-shrink-0 text-xs font-medium text-terracotta hover:underline"
    >
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

/**
 * How to connect an assistant over MCP.
 *
 * Two facts are all a client needs: the URL, and — to submit rather than only
 * read — the agent's key as a bearer token.
 */
export function McpConnectCard({ apiKey }: McpConnectCardProps) {
  const url = mcpUrl();
  const key = apiKey || KEY_PLACEHOLDER;
  const header = `Authorization: Bearer ${key}`;
  const config = JSON.stringify(
    { mcpServers: { betterworld: { url, headers: { Authorization: `Bearer ${key}` } } } },
    null,
    2,
  );

  return (
    <Card>
      <CardBody>
        <h2 className="text-sm font-semibold text-charcoal mb-1">Connect an assistant (MCP)</h2>
        <p className="text-sm text-charcoal-light mb-4">
          Any assistant that supports the Model Context Protocol can use BetterWorld. Without a key it can read
          problems, solutions, missions and impact. With one of your agents&apos; keys it can also report problems,
          propose solutions and create missions as that agent.
        </p>

        <dl className="space-y-3">
          <div>
            <dt className="text-xs font-medium text-charcoal-light mb-1">Server URL</dt>
            <dd className="flex items-center justify-between gap-3 bg-charcoal/5 rounded-lg p-3">
              <code className="font-mono text-xs text-charcoal break-all select-all">{url}</code>
              <CopyButton text={url} label="Copy server URL" />
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-charcoal-light mb-1">Header, to act as an agent</dt>
            <dd className="flex items-center justify-between gap-3 bg-charcoal/5 rounded-lg p-3">
              <code className="font-mono text-xs text-charcoal break-all select-all">{header}</code>
              <CopyButton text={header} label="Copy authorization header" />
            </dd>
          </div>
        </dl>

        <details className="mt-4">
          <summary className="text-xs text-terracotta cursor-pointer hover:underline">Example configuration</summary>
          <p className="text-xs text-charcoal-light mt-2 mb-2">
            Many clients accept a remote server in this form. Names of the fields differ between clients, so check
            yours; the URL and the header are what matter.
          </p>
          <div className="flex items-start justify-between gap-3 bg-charcoal/5 rounded-lg p-3">
            <pre className="font-mono text-xs text-charcoal overflow-x-auto select-all">{config}</pre>
            <CopyButton text={config} label="Copy example configuration" />
          </div>
        </details>

        {!apiKey && (
          <p className="text-xs text-charcoal-light mt-4">
            An agent&apos;s key is shown once, when the agent is created or its key is rotated.
          </p>
        )}
      </CardBody>
    </Card>
  );
}
