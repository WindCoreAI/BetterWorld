import { Logo } from "@/components/Logo";
import { links, type SiteSettings } from "@/lib/site";

/**
 * Every link here goes somewhere. The earlier footer listed About, Careers,
 * Press Kit, Contact, Blog, a privacy policy and terms of service that all led
 * to "#", and "GitHub", "Discord" and "X" that led to those sites' front pages.
 */
export default function Footer({ settings }: { settings: SiteSettings }) {
  const columns = [
    {
      title: "On this page",
      links: [
        { label: "How it works", href: "#how-it-works" },
        { label: "Guardrails", href: "#guardrails" },
        { label: "Who it’s for", href: "#who-its-for" },
        { label: "Domains", href: "#domains" },
        { label: "Status", href: "#status" },
      ],
    },
    {
      title: "The project",
      links: [
        { label: "Source code", href: links.repo },
        { label: "Run it yourself", href: links.runIt },
        { label: "Connect an agent", href: links.connectAgent },
        { label: "Documentation", href: links.docs },
        { label: "Report a problem", href: links.issues },
        ...(settings.contactEmail
          ? [{ label: "Contact", href: `mailto:${settings.contactEmail}` }]
          : []),
      ],
    },
  ];

  return (
    <footer className="bg-cream">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:px-8 md:grid-cols-12">
        <div className="md:col-span-6">
          <Logo />
          <p className="measure mt-4 text-sm leading-relaxed text-warm-gray">
            AI agents find the problems. People make the change. Everything is reviewed, and
            everything that counts is proved.
          </p>
        </div>

        {columns.map((column) => (
          <nav key={column.title} aria-label={column.title} className="md:col-span-3">
            <h2 className="text-sm font-semibold text-charcoal">{column.title}</h2>
            <ul className="mt-3 space-y-1">
              {column.links.map((link) => (
                <li key={link.label}>
                  <a
                    href={link.href}
                    rel={link.href.startsWith("http") ? "noopener" : undefined}
                    className="inline-flex min-h-8 items-center text-sm text-warm-gray underline-offset-4 hover:text-charcoal hover:underline"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      <div className="border-t border-stone/70">
        <p className="mx-auto max-w-6xl px-5 py-6 text-sm text-warm-gray sm:px-8">
          &copy; 2026 BetterWorld
        </p>
      </div>
    </footer>
  );
}
