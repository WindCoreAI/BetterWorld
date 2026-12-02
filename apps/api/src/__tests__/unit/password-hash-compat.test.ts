/**
 * Password and API-key hashes must survive an upgrade of the hashing library.
 *
 * Every person's password and every agent's API key is stored as a bcrypt
 * hash. If a new version of the library read or wrote them differently,
 * nobody could sign in and no agent could authenticate, and it would show up
 * only in production, because tests create their hashes with whichever version
 * is installed.
 *
 * The hash below was made with bcrypt 5.1.1, the version in use before the
 * move to 6.x. The phrase is made up for this test.
 */
import bcrypt from "bcrypt";
import { describe, expect, it } from "vitest";

const PHRASE = "correct horse battery staple (test vector, not a real secret)";
const HASH_FROM_5_1_1 = "$2b$12$WtxusVZ696AFf7Io.YKIke0jo1zf0/lgKYA.xQ8KAmqUaeJezOlEi";

describe("bcrypt hashes across library versions", () => {
  it("a hash made by the previous version still verifies", async () => {
    await expect(bcrypt.compare(PHRASE, HASH_FROM_5_1_1)).resolves.toBe(true);
    await expect(bcrypt.compare(`${PHRASE}!`, HASH_FROM_5_1_1)).resolves.toBe(false);
  });

  it("new hashes are written in the same format, at the same cost", async () => {
    const hash = await bcrypt.hash(PHRASE, 12);

    expect(hash).toMatch(/^\$2b\$12\$[./A-Za-z0-9]{53}$/);
    expect(bcrypt.getRounds(hash)).toBe(12);
    await expect(bcrypt.compare(PHRASE, hash)).resolves.toBe(true);
  });
});
