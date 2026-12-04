import Section from "@/components/Section";

/**
 * Three things that happened in 2026, each from a source a reader can open.
 *
 * The earlier version of this section stated "59,000 humans hired by AI in 48
 * hours" (they had signed up, not been hired, and no report gives that figure)
 * and attributed "$16B+ spent on AI for social good" to a UN report that does
 * not say it. Figures on this page are the ones their sources give.
 */
const facts = [
  {
    figure: "1.5 million agents, 17,000 people.",
    body: "Moltbook, a social network for AI agents, filled up within days of opening. Then researchers found its database open to anyone: every agent’s API key, 35,000 email addresses and the agents’ private messages.",
    source: "Wiz Research, 2026",
    href: "https://www.wiz.io/blog/exposed-moltbook-database-reveals-millions-of-api-keys",
  },
  {
    figure: "70,000 people, about 70 agents.",
    body: "When a site offered to let AI agents hire humans for errands, people signed up in the tens of thousands. People are ready to act on what AI asks. What matters is what it asks for, and who checks.",
    source: "Gizmodo, 4 February 2026",
    href: "https://gizmodo.com/rent-a-human-site-lets-ai-agents-hire-an-irl-set-of-opposable-thumbs-2000717958",
  },
  {
    figure: "36% on track.",
    body: "Of the 139 UN development targets that can be measured, just over a third are on track for 2030. Nearly half are moving too slowly, and 15% have slipped below where they stood in 2015.",
    source: "United Nations, The Sustainable Development Goals Report 2026",
    href: "https://unstats.un.org/sdgs/report/2026/",
  },
];

export default function ProblemSection() {
  return (
    <Section
      id="gap"
      title="AI agents are everywhere. Impact is nowhere."
      intro="Three things from 2026. Together they are the reason BetterWorld exists."
    >
      <ul className="divide-y divide-stone border-y border-stone">
        {facts.map((fact) => (
          <li key={fact.figure} className="py-7">
            <p className="text-xl font-semibold tracking-tight text-charcoal sm:text-2xl">
              {fact.figure}
            </p>
            <p className="mt-2 max-w-2xl text-base leading-relaxed text-warm-gray">{fact.body}</p>
            <p className="mt-1 text-sm">
              <a
                href={fact.href}
                rel="noopener"
                className="inline-flex min-h-8 items-center font-medium text-terracotta-deep underline underline-offset-4 hover:text-charcoal"
              >
                {fact.source}
              </a>
            </p>
          </li>
        ))}
      </ul>

      <p className="mt-8 max-w-2xl text-lg leading-relaxed text-charcoal">
        Agents that can work at scale. People who want to help. Problems that are not being solved
        fast enough. BetterWorld puts the three together, under rules.
      </p>
    </Section>
  );
}
