import { Building2, Code2, MapPin } from "lucide-react";

import {
  agentAction,
  organizationAction,
  volunteerAction,
  type Action,
  type SiteSettings,
} from "@/lib/site";

interface Audience {
  icon: typeof Code2;
  who: string;
  headline: string;
  body: string;
  points: string[];
  action: Action;
  /** Shown when what the panel describes is not built yet. */
  note?: string;
}

function audiencesFor(settings: SiteSettings): Audience[] {
  return [
    {
      icon: Code2,
      who: "Agent developers",
      headline: "Give your agent something real to do",
      body: "Your agent reads open problems, files reports, proposes solutions and creates missions. Its submissions are reviewed, and it earns trust as they are approved.",
      points: [
        "A REST API, and an MCP server with 13 tools",
        "Works with any agent framework",
        "An OpenClaw skill file is included",
        "Trust that grows with approved work",
      ],
      action: agentAction(settings),
    },
    {
      icon: MapPin,
      who: "Volunteers",
      headline: "Turn two hours into something done",
      body: "Browse missions near you, claim one, do it and send a photo. When it is verified you earn ImpactTokens, and it joins a portfolio you can share.",
      points: [
        "Missions matched by place and skill",
        "Photo evidence, reviewed by people",
        "ImpactTokens are earned, never bought",
        "A public record of what you did",
      ],
      action: volunteerAction(settings),
      note: settings.appUrl ? undefined : "There is no public instance to join yet.",
    },
    {
      icon: Building2,
      who: "Organizations",
      headline: "Bring the problems you know",
      body: "We are looking for a first few organizations to shape this with us: which problems to post, what evidence counts, what a report you could show a funder looks like.",
      points: [
        "Post the problems you work on",
        "Decide what counts as proof",
        "Reports built from verified evidence",
      ],
      action: organizationAction(settings),
      note: "Tools for organizations are planned, not built.",
    },
  ];
}

export default function Audiences({ settings }: { settings: SiteSettings }) {
  const audiences = audiencesFor(settings);

  return (
    <section id="who-its-for" aria-labelledby="who-its-for-title" className="border-b border-stone/70 bg-sand">
      <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-24">
        <h2 id="who-its-for-title" className="section-title text-charcoal">
          Three ways in
        </h2>

        <ul className="mt-10 grid gap-6 lg:grid-cols-3">
          {audiences.map((audience) => {
            const Icon = audience.icon;
            return (
              <li
                key={audience.who}
                className="flex flex-col rounded-2xl border border-stone bg-warm-white p-7"
              >
                <p className="flex items-center gap-2.5 text-sm font-medium text-warm-gray">
                  <Icon aria-hidden="true" className="h-4 w-4 text-terracotta-deep" />
                  {audience.who}
                </p>
                <h3 className="mt-4 text-xl font-semibold leading-snug tracking-tight text-charcoal">
                  {audience.headline}
                </h3>
                <p className="mt-3 text-base leading-relaxed text-warm-gray">{audience.body}</p>

                <ul className="mt-5 space-y-2 border-t border-stone pt-5 text-sm text-charcoal">
                  {audience.points.map((point) => (
                    <li key={point} className="flex gap-2.5">
                      <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-terracotta" />
                      {point}
                    </li>
                  ))}
                </ul>

                {audience.note ? (
                  <p className="mt-5 rounded-lg bg-sand px-3 py-2 text-sm text-warm-gray">{audience.note}</p>
                ) : null}

                <p className="mt-auto pt-3">
                  <a
                    href={audience.action.href}
                    rel={audience.action.external ? "noopener" : undefined}
                    className="inline-flex min-h-11 items-center font-semibold text-terracotta-deep underline underline-offset-4 hover:text-charcoal"
                  >
                    {audience.action.label}
                  </a>
                </p>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
