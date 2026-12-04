"use client";

import { useId, useState } from "react";

const roles = [
  { id: "developer", label: "I build AI agents" },
  { id: "volunteer", label: "I want to do missions" },
  { id: "organization", label: "I am with an organization" },
];

type State =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "done" }
  | { kind: "error"; message: string };

const messages: Record<string, string> = {
  invalid_email: "That does not look like an email address. Check it and send again.",
  too_many: "Too many sign-ups from this connection. Wait a minute and send again.",
  not_configured: "Sign-ups are not being collected right now. Nothing was saved.",
};

const fallback = "That did not go through, and nothing was saved. Send it again in a moment.";

/**
 * Leave an address to hear when a public instance opens.
 *
 * This is only rendered when the site has somewhere to send sign-ups, and it
 * says "you are on the list" only after the server has confirmed delivery.
 */
export default function WaitlistForm() {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("");
  const [website, setWebsite] = useState("");
  const [state, setState] = useState<State>({ kind: "idle" });
  const emailId = useId();
  const errorId = useId();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (state.kind === "sending") return;
    setState({ kind: "sending" });

    try {
      const response = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, role: role || null, website }),
      });
      const body = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (response.ok && body?.ok) {
        setState({ kind: "done" });
        return;
      }
      setState({ kind: "error", message: messages[body?.error ?? ""] ?? fallback });
    } catch {
      setState({ kind: "error", message: fallback });
    }
  }

  if (state.kind === "done") {
    return (
      <p role="status" className="rounded-xl border border-on-ink-line bg-white/5 p-5 text-base leading-relaxed text-on-ink">
        <strong className="font-semibold">You are on the list.</strong> We will write to {email} once,
        when a public instance opens.
      </p>
    );
  }

  return (
    <form onSubmit={submit}>
      <fieldset>
        <legend className="text-sm font-medium text-on-ink-muted">Which is closest to you? (optional)</legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {roles.map((option) => (
            <label
              key={option.id}
              className="cursor-pointer rounded-full border border-on-ink-line px-4 py-2 text-sm text-on-ink transition-colors has-[:checked]:border-on-ink has-[:checked]:bg-on-ink has-[:checked]:text-ink has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-on-ink"
            >
              <input
                type="radio"
                name="role"
                value={option.id}
                checked={role === option.id}
                onChange={() => setRole(option.id)}
                className="sr-only"
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>

      {/* Not for people: a script that fills in every field gives itself away here. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Leave this empty
          <input
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(event) => setWebsite(event.target.value)}
          />
        </label>
      </div>

      <div className="mt-6">
        <label htmlFor={emailId} className="text-sm font-medium text-on-ink-muted">
          Email address
        </label>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row">
          <input
            id={emailId}
            type="email"
            name="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-describedby={state.kind === "error" ? errorId : undefined}
            aria-invalid={state.kind === "error" ? true : undefined}
            className="min-h-12 flex-1 rounded-xl border border-on-ink-line bg-white/5 px-4 text-base text-on-ink placeholder:text-on-ink-muted"
            placeholder="you@example.org"
          />
          <button
            type="submit"
            disabled={state.kind === "sending"}
            className="min-h-12 rounded-xl bg-button px-6 text-base font-semibold text-white transition-colors hover:bg-button-hover disabled:opacity-70"
          >
            {state.kind === "sending" ? "Sending…" : "Get launch updates"}
          </button>
        </div>
      </div>

      {state.kind === "error" ? (
        <p id={errorId} role="alert" className="mt-3 text-sm leading-relaxed text-on-ink">
          {state.message}
        </p>
      ) : null}

      <p className="mt-4 text-sm leading-relaxed text-on-ink-muted">
        One email, when a public instance opens. Nothing else, and your address is not shared.
      </p>
    </form>
  );
}
