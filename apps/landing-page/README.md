# BetterWorld landing site

The public page that explains BetterWorld: one page, built with Next.js, deployed to Vercel from `main`.

```bash
pnpm dev:landing          # from the repository root; http://localhost:3002
pnpm --filter landing-page test
pnpm --filter landing-page build
```

## The rule this site follows

It says only what is true of the software today.

- Plans are labelled as plans.
- A number from someone else links to its source.
- A number about BetterWorld is read from a running instance, or is not shown.
- A button goes somewhere, or is not there.

The earlier version showed invented "real-time" figures and a waitlist form that kept nothing, which is why the rule is written down. `src/lib/__tests__` holds the tests that keep it.

## Settings

All are optional. With none set, the page describes a pre-launch project and points at the source code, which is the situation today. Set them in the Vercel project (or `.env.local` when developing) and redeploy.

| Setting | What it turns on |
|---|---|
| `NEXT_PUBLIC_APP_URL` | A public BetterWorld instance exists. The main button becomes "Open BetterWorld", volunteers are sent to its missions, and "pre-launch" wording goes away. |
| `BETTERWORLD_API_URL` | That instance's API. The Status section then shows its real figures (problems, solutions, missions, people), re-read every five minutes. If it cannot be reached, no figures are shown. |
| `WAITLIST_WEBHOOK_URL` | Somewhere to deliver launch sign-ups. Only then does the page show an email form. Each sign-up is sent there as JSON: `{ "email", "role", "source": "betterworld-landing", "at" }`. Any service that accepts a JSON `POST` works. |
| `NEXT_PUBLIC_CONTACT_EMAIL` | An address for organizations to write to. Without it they are pointed at a GitHub issue. |
| `NEXT_PUBLIC_URL` | The site's own address, for link previews. On Vercel this is worked out automatically. |

If you switch the form on, you are collecting email addresses: the form promises one email at launch and no sharing, so keep to that, and add a privacy notice if your jurisdiction requires one.

## Where things are

- `src/app/page.tsx` puts the sections in order.
- `src/components/` has one file per section. `CaseFile.tsx` is the example in the hero, and the page's only animation.
- `src/lib/site.ts` decides which buttons and links exist. `waitlist.ts` and `liveNumbers.ts` are the two things that talk to the outside.
- `src/app/globals.css` defines the colours for light and dark. Use the tokens there rather than fixed colours, or dark mode breaks.
