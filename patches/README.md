# Dependency patches

Changes this project makes to a dependency's published code. pnpm applies them on
every install (`pnpm.patchedDependencies` in the root `package.json`) and refuses
to install if one cannot be applied, so an upgrade cannot drop one silently.

## drizzle-orm

**What it changes.** When a query fails, drizzle-orm throws an error whose message
is the SQL text followed by every parameter value. The patch makes the error name
each parameter's type (`<string>`, `<number>`, `<Date>`, …) instead.

**Why.** Parameters are user data: email addresses at sign-in, password hashes at
registration, session tokens, message text, coordinates. An error message is
written to the logs, sent to the error tracker, stored in Redis with a failed job,
and returned in the HTTP response in development. None of those should hold that
data.

**What guards it.** `apps/api/src/__tests__/unit/query-error-redaction.test.ts`
and `apps/api/tests/integration/query-error-redaction.test.ts` fail if a failed
query's error carries a value again.

**When upgrading drizzle-orm.** Check whether the new version still puts parameter
values in `DrizzleQueryError` (`errors.js` and `errors.cjs`). If it does, re-create
the patch for the new version:

```bash
pnpm patch drizzle-orm@<new version>      # prints a folder to edit
# make the same edit to errors.js and errors.cjs in that folder
pnpm patch-commit <that folder>
```

and remove the old entry. If the library has stopped doing it, or offers a setting
to turn it off, delete the patch and keep the tests.
