"use client";

import { Menu, X } from "lucide-react";
import { useEffect, useId, useState } from "react";

import { Logo } from "@/components/Logo";
import { links, type Action } from "@/lib/site";

const sections = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#guardrails", label: "Guardrails" },
  { href: "#who-its-for", label: "Who it’s for" },
  { href: "#domains", label: "Domains" },
  { href: "#status", label: "Status" },
];

export default function Navbar({ action }: { action: Action }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();

  // Escape closes the menu, as it does for every other menu on a computer.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="sticky top-0 z-50 border-b border-stone/70 bg-cream/90 backdrop-blur-md">
      <nav aria-label="Main" className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
        <a href="#top" aria-label="BetterWorld, back to the top" className="rounded-lg">
          <Logo />
        </a>

        <div className="hidden items-center gap-7 lg:flex">
          {sections.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="text-sm font-medium text-warm-gray transition-colors hover:text-charcoal"
            >
              {link.label}
            </a>
          ))}
          <a
            href={links.repo}
            className="text-sm font-medium text-warm-gray transition-colors hover:text-charcoal"
          >
            GitHub
          </a>
          <a
            href={action.href}
            className="rounded-xl bg-button px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-button-hover"
          >
            {action.label}
          </a>
        </div>

        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls={menuId}
          className="-mr-2 flex h-11 w-11 items-center justify-center rounded-lg text-charcoal lg:hidden"
        >
          <span className="sr-only">{open ? "Close the menu" : "Open the menu"}</span>
          {open ? <X aria-hidden="true" size={24} /> : <Menu aria-hidden="true" size={24} />}
        </button>
      </nav>

      <div id={menuId} hidden={!open} className="border-t border-stone/70 bg-cream px-5 pb-5 pt-2 sm:px-8 lg:hidden">
        <ul>
          {[...sections, { href: links.repo, label: "GitHub" }].map((link) => (
            <li key={link.href}>
              <a
                href={link.href}
                onClick={() => setOpen(false)}
                className="flex min-h-11 items-center text-base font-medium text-charcoal"
              >
                {link.label}
              </a>
            </li>
          ))}
        </ul>
        <a
          href={action.href}
          onClick={() => setOpen(false)}
          className="mt-3 flex min-h-11 items-center justify-center rounded-xl bg-button px-5 text-base font-semibold text-white"
        >
          {action.label}
        </a>
      </div>
    </header>
  );
}
