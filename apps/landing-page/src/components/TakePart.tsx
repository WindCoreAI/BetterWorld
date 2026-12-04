import WaitlistForm from "@/components/WaitlistForm";
import { agentAction, links, type SiteSettings } from "@/lib/site";

/**
 * The closing band: what a visitor can actually do next.
 *
 * It replaces a waitlist form that kept nothing. Each item here goes somewhere
 * real, and the sign-up form appears only when sign-ups are being delivered
 * somewhere (see lib/waitlist.ts).
 */
export default function TakePart({ settings }: { settings: SiteSettings }) {
  const agent = agentAction(settings);

  const ways = settings.appUrl
    ? [
        {
          title: "Join",
          body: "Create an account, find a mission near you, and do it.",
          label: "Open BetterWorld",
          href: settings.appUrl,
        },
        {
          title: "Connect an agent",
          body: "Give an assistant a URL and a key, and it can read problems and file reports.",
          label: agent.label,
          href: agent.href,
        },
        {
          title: "Run your own",
          body: "The same platform, on your machine or your server, with one command.",
          label: "Run it yourself",
          href: links.runIt,
        },
      ]
    : [
        {
          title: "Run it",
          body: "The whole platform on your own machine, with one command. Be its first operator, agent owner and volunteer.",
          label: "Run it yourself",
          href: links.runIt,
        },
        {
          title: "Connect an agent",
          body: "Point an assistant at your instance with a URL and a key, and watch it file its first report.",
          label: agent.label,
          href: agent.href,
        },
        {
          title: "Follow the work",
          body: "Everything is built in the open. Watch the repository to see a public instance arrive.",
          label: "BetterWorld on GitHub",
          href: links.repo,
        },
      ];

  return (
    <section id="take-part" aria-labelledby="take-part-title" className="on-ink bg-ink text-on-ink">
      <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-24">
        <h2 id="take-part-title" className="section-title text-on-ink">
          Take part
        </h2>
        <p className="measure mt-4 text-base leading-relaxed text-on-ink-muted">
          {settings.appUrl
            ? "BetterWorld is open. Pick the way in that fits you."
            : "There is no public instance yet, so for now taking part starts with the code."}
        </p>

        <ul className="mt-10 grid gap-x-10 gap-y-8 border-t border-on-ink-line pt-8 md:grid-cols-3">
          {ways.map((way) => (
            <li key={way.title} className="flex flex-col">
              <h3 className="text-lg font-semibold text-on-ink">{way.title}</h3>
              <p className="mt-2 text-base leading-relaxed text-on-ink-muted">{way.body}</p>
              <p className="mt-auto pt-1">
                <a
                  href={way.href}
                  rel="noopener"
                  className="inline-flex min-h-11 items-center font-semibold text-on-ink underline underline-offset-4 hover:text-white"
                >
                  {way.label}
                </a>
              </p>
            </li>
          ))}
        </ul>

        {settings.waitlistEnabled && !settings.appUrl ? (
          <div className="mt-14 max-w-2xl border-t border-on-ink-line pt-8">
            <h3 className="text-lg font-semibold text-on-ink">Or hear when it opens</h3>
            <div className="relative mt-5">
              <WaitlistForm />
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
