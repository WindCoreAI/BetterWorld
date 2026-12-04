import type { ReactNode } from "react";

/**
 * A page section: the heading on the left, what it introduces on the right.
 * On a narrow screen the heading simply comes first.
 *
 * The heading stays in view while a long list scrolls past it, so the reader
 * always knows what the list is a list of.
 */
export default function Section({
  id,
  title,
  intro,
  children,
  quiet = false,
}: {
  id: string;
  title: ReactNode;
  intro?: ReactNode;
  children: ReactNode;
  /** A slightly darker band, to separate neighbouring sections. */
  quiet?: boolean;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={`border-b border-stone/70 ${quiet ? "bg-sand" : ""}`}
    >
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 sm:px-8 lg:grid-cols-12 lg:gap-12 lg:py-24">
        <header className="min-w-0 lg:sticky lg:top-24 lg:col-span-4 lg:self-start">
          <h2 id={`${id}-title`} className="section-title text-charcoal">
            {title}
          </h2>
          {intro ? (
            <p className="measure mt-4 text-base leading-relaxed text-warm-gray">{intro}</p>
          ) : null}
        </header>
        {/* min-w-0: a wide child (a code block) must scroll inside itself, not widen the page. */}
        <div className="min-w-0 lg:col-span-8">{children}</div>
      </div>
    </section>
  );
}
