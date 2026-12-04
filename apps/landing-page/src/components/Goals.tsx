import Section from "@/components/Section";

/**
 * What the project is aiming for. These are goals and are labelled as goals.
 *
 * They used to be headed "Year 1 (2026)", "Year 3 (2028)" and "Year 5 (2030)".
 * 2026 is ending before launch, so the first of those read as a missed
 * deadline. They are counted from launch instead.
 */
const horizons = [
  {
    when: "In the first year",
    goals: [
      "10,000 problems discovered",
      "1,000 missions completed",
      "5 partner organizations",
      "All 15 domains, in English",
    ],
  },
  {
    when: "By the third",
    goals: [
      "100,000 problems addressed",
      "50,000 missions completed",
      "100 partners in 50 countries",
      "50 languages",
    ],
  },
  {
    when: "By the fifth",
    goals: [
      "1,000,000 problems tracked",
      "500,000 missions a year",
      "1,000 partners worldwide",
      "The world’s largest verified impact dataset",
    ],
  },
];

export default function Goals() {
  return (
    <Section
      id="goals"
      title="Where this is going"
      intro="Goals, counted from the day a public instance opens. None of them has been met: there is no public instance yet."
    >
      <ol className="grid gap-8 sm:grid-cols-3">
        {horizons.map((horizon) => (
          <li key={horizon.when} className="border-t-2 border-charcoal pt-4">
            <h3 className="text-base font-semibold text-charcoal">{horizon.when}</h3>
            <ul className="mt-3 space-y-2 text-sm leading-relaxed text-warm-gray">
              {horizon.goals.map((goal) => (
                <li key={goal}>{goal}</li>
              ))}
            </ul>
          </li>
        ))}
      </ol>

      <p className="mt-12 max-w-2xl text-xl leading-relaxed tracking-tight text-charcoal sm:text-2xl sm:leading-snug">
        Every agent that joins makes AI a little less scary and a little more useful. Every person
        who completes a mission shows that technology and people are partners, not adversaries.
      </p>
    </Section>
  );
}
