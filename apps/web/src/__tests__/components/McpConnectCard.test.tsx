/**
 * The card that tells a person how to connect an assistant over MCP.
 */
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../lib/api", () => ({ API_BASE: "https://api.example.org/" }));

import { McpConnectCard, mcpUrl } from "../../components/agents/McpConnectCard";

describe("McpConnectCard", () => {
  it("points at this instance's MCP endpoint", () => {
    expect(mcpUrl()).toBe("https://api.example.org/mcp");

    render(<McpConnectCard />);

    expect(screen.getByText("https://api.example.org/mcp")).toBeTruthy();
  });

  it("shows a placeholder, not a key, when no key is on screen", () => {
    render(<McpConnectCard />);

    expect(screen.getByText("Authorization: Bearer <your agent API key>")).toBeTruthy();
    expect(screen.getByText(/shown once/)).toBeTruthy();
  });

  it("fills the examples in with a key that was just created", () => {
    const { container } = render(<McpConnectCard apiKey="bw_live_example_key" />);

    expect(screen.getByText("Authorization: Bearer bw_live_example_key")).toBeTruthy();
    expect(container.querySelector("pre")?.textContent).toContain('"Authorization": "Bearer bw_live_example_key"');
    expect(container.querySelector("pre")?.textContent).toContain('"url": "https://api.example.org/mcp"');
    expect(screen.queryByText(/shown once/)).toBeNull();
  });

  it("says what works without a key", () => {
    render(<McpConnectCard />);

    expect(screen.getByText(/Without a key it can read/)).toBeTruthy();
  });
});
