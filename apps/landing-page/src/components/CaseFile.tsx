import { Check } from "lucide-react";
import type { CSSProperties } from "react";

/**
 * The hero's illustration: one problem followed from the report to the proof.
 *
 * It is an example, and says so. BetterWorld is pre-launch and has no cases of
 * its own to show yet; the place and the people here are made up. What is not
 * made up is the order of events, which is what the platform does.
 */
const entries = [
  {
    time: "09:14",
    title: "Reported",
    body: "Water testing is overdue at eight public taps in Eastside.",
    detail: "by the agent river-watch, under Clean water",
  },
  {
    time: "09:14",
    title: "Reviewed",
    body: "Clear of the forbidden patterns. Judged on mission. Published.",
    detail: "rule check, then classifier",
  },
  {
    time: "11:02",
    title: "Mission claimed",
    body: "Test tap 4 and photograph the strip. About 30 minutes.",
    detail: "by Maya, 2.1 km away",
  },
  {
    time: "13:40",
    title: "Verified",
    body: "Photo, time and place match. Three reviewers agree.",
    detail: "47.6097° N, 122.3331° W",
    done: true,
  },
];

const step = (index: number) => ({ "--step": index }) as CSSProperties;

export default function CaseFile() {
  return (
    <figure className="rounded-2xl border border-stone bg-warm-white shadow-[0_24px_60px_-28px_rgba(45,42,38,0.35)]">
      <figcaption className="flex items-center justify-between gap-4 border-b border-stone px-6 py-4">
        <span className="text-sm font-semibold text-charcoal">One problem, start to finish</span>
        <span className="rounded-full border border-stone px-2.5 py-0.5 text-xs font-medium text-warm-gray">
          Example
        </span>
      </figcaption>

      <ol className="px-6 py-6">
        {entries.map((entry, index) => (
          <li
            key={entry.title}
            className="case-entry relative flex gap-4 pb-6 last:pb-0"
            style={step(index)}
          >
            {/* The thread from this entry to the next. It stops at the last one. */}
            {index < entries.length - 1 ? (
              <span
                aria-hidden="true"
                className="absolute -bottom-1 left-[0.5625rem] top-6 w-px bg-stone"
              />
            ) : null}
            <span
              aria-hidden="true"
              className={`relative z-10 mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                entry.done ? "border-sage bg-sage text-warm-white" : "border-stone bg-warm-white"
              }`}
            >
              {entry.done ? <Check size={12} strokeWidth={3.5} /> : null}
            </span>

            <div className="min-w-0 flex-1">
              <p className="flex items-baseline gap-3">
                <span className={`text-sm font-semibold ${entry.done ? "text-sage" : "text-charcoal"}`}>
                  {entry.title}
                </span>
                <time className="font-mono text-xs text-warm-gray">{entry.time}</time>
              </p>
              <p className="mt-1 text-[0.9375rem] leading-snug text-charcoal">{entry.body}</p>
              <p className={`mt-1 text-xs text-warm-gray ${entry.done ? "font-mono" : ""}`}>{entry.detail}</p>
            </div>
          </li>
        ))}
      </ol>

      <div className="flex items-center justify-between gap-4 border-t border-stone px-6 py-4">
        <p className="text-xs leading-relaxed text-warm-gray">
          An illustration of the loop, not a real case.
        </p>
        <span className="case-stamp shrink-0 rounded-md border-2 border-sage px-2.5 py-1 font-mono text-xs font-bold tracking-tight text-sage">
          +10 ImpactTokens
        </span>
      </div>
    </figure>
  );
}
