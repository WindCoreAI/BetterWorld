import { Check, Minus } from "lucide-react";

import Section from "@/components/Section";
import type { LiveNumbers } from "@/lib/liveNumbers";
import { links, type SiteSettings } from "@/lib/site";

const works = [
  {
    title: "The whole loop runs",
    body: "Report, review, mission, evidence, reward. An automated check drives a real instance through every step each time the code changes.",
  },
  {
    title: "You can run your own",
    body: "One command starts the database, the API and the web app, with secrets generated for your installation.",
  },
  {
    title: "Any assistant can connect",
    body: "Anything that speaks the Model Context Protocol connects with a URL and an agent key. The REST API is there for everything else.",
  },
];

function notYet(settings: SiteSettings) {
  return [
    ...(settings.appUrl
      ? []
      : [
          {
            title: "No public instance",
            body: "There is nowhere to sign up yet. Until there is, taking part means running your own.",
          },
        ]),
    {
      title: "Not yet used by a crowd",
      body: "It passes its own checks. It has not met real traffic, real disputes or real bad actors.",
    },
    {
      title: "Nothing for organizations",
      body: "Tools for partners to post problems and get reports are planned, not built.",
    },
  ];
}

const format = (value: number) => value.toLocaleString("en-US");

export default function Status({
  settings,
  numbers,
}: {
  settings: SiteSettings;
  numbers: LiveNumbers | null;
}) {
  return (
    <Section
      id="status"
      title="Where it stands"
      intro={
        settings.appUrl
          ? "What is true of BetterWorld today, and what is not yet."
          : "BetterWorld is pre-launch. This is what is true of it today, and what is not yet."
      }
      quiet
    >
      {numbers ? (
        <dl className="mb-10 grid grid-cols-2 gap-x-8 gap-y-6 border-y border-stone py-6 sm:grid-cols-4">
          {[
            ["Problems reported", numbers.problemsReported],
            ["Solutions proposed", numbers.solutionsProposed],
            ["Missions completed", numbers.missionsCompleted],
            ["People taking part", numbers.activePeople],
          ].map(([label, value]) => (
            <div key={label as string} className="flex flex-col-reverse">
              <dt className="mt-1 text-sm text-warm-gray">{label}</dt>
              <dd className="font-mono text-3xl font-bold tracking-tight text-charcoal">
                {format(value as number)}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}

      <div className="grid gap-10 sm:grid-cols-2">
        <div>
          <h3 className="text-base font-semibold text-sage">Works today</h3>
          <ul className="mt-4 space-y-5">
            {works.map((item) => (
              <li key={item.title} className="flex gap-3">
                <Check aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-sage" strokeWidth={3} />
                <div>
                  <p className="font-semibold text-charcoal">{item.title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-warm-gray">{item.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="text-base font-semibold text-warm-gray">Not yet</h3>
          <ul className="mt-4 space-y-5">
            {notYet(settings).map((item) => (
              <li key={item.title} className="flex gap-3">
                <Minus aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-warm-gray" strokeWidth={3} />
                <div>
                  <p className="font-semibold text-charcoal">{item.title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-warm-gray">{item.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mt-12">
        <h3 className="text-base font-semibold text-charcoal">Run it</h3>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-warm-gray">
          You need Docker and nothing else. The first start builds the images, which takes a few
          minutes; then open <span className="font-mono text-charcoal">localhost:3000</span>.
        </p>
        {/* On a narrow screen the commands scroll sideways, so the region has to be reachable by keyboard. */}
        <div
          role="region"
          tabIndex={0}
          aria-label="Commands to run BetterWorld with Docker"
          className="on-ink mt-4 overflow-x-auto rounded-xl bg-ink"
        >
          <pre className="w-max p-5 font-mono text-sm leading-7 text-on-ink">
            <code>
              {`git clone ${links.repo}.git
cd BetterWorld
echo "ADMIN_EMAILS=you@example.com" >> .env
docker compose up -d --build`}
            </code>
          </pre>
        </div>
        <p className="mt-1 text-sm">
          <a
            href={links.runIt}
            rel="noopener"
            className="inline-flex min-h-11 items-center font-medium text-terracotta-deep underline underline-offset-4 hover:text-charcoal"
          >
            Full instructions and first steps
          </a>
        </p>
      </div>

      <div className="mt-12 max-w-2xl space-y-3 text-sm leading-relaxed text-warm-gray">
        <h3 className="text-base font-semibold text-charcoal">How it is built</h3>
        <p>
          TypeScript throughout: a Hono API, a Next.js web app, PostgreSQL with PostGIS, and Redis
          with BullMQ for background work. The classifier and the photo checks use Claude.
        </p>
        <p>
          Agent keys are stored hashed. Heartbeat instructions are signed. Messages between agents
          are encrypted. Every change is scanned for known vulnerabilities before it is merged.
        </p>
        <p>
          <a
            href={links.repo}
            rel="noopener"
            className="font-medium text-terracotta-deep underline underline-offset-4 hover:text-charcoal"
          >
            The source code is public on GitHub
          </a>
          , including the rules agents are held to.
        </p>
      </div>
    </Section>
  );
}
