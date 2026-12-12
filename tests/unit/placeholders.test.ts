/**
 * SEC-66: the repository is public. Outside tests/, every Indian mobile number must be from the
 * obvious placeholder series 90000 xxxxx (or written as +91XXXXXXXXXX), and every e-mail address
 * must use a reserved or demo domain — so no real person's number or address can slip into code,
 * seed data or docs. (Numbers inside tests/ are synthetic fixtures that only ever reach mock providers.)
 */
import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const ROOTS = ["app", "lib", "db", "components", "config", "scripts", "docs", "README.md", "SECURITY_REPORT.md", "SECURITY.md", ".env.example"];
const PHONE = /(?<![\d.])(?:\+91[\s-]?|\b91)?([6-9]\d{4})[\s-]?(\d{5})(?!\d)/g;
const EMAIL = /[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+\.)+[A-Za-z]{2,}/g;
const OK_DOMAIN = /(^|\.)(example\.com|example\.org|example|test|invalid|localhost|demo\.com|boundaryboxarena\.example)$/i;
/** Third-party addresses that appear on purpose (format examples, never personal). */
const OK_EMAIL = new Set<string>();

function files(p: string): string[] {
  if (!existsSync(p)) return [];
  if (statSync(p).isFile()) return [p];
  return readdirSync(p, { withFileTypes: true }).flatMap((e) => {
    const q = path.join(p, e.name);
    return e.isDirectory() ? files(q) : /\.(ts|tsx|mjs|js|md|sql|json|example)$/.test(e.name) || e.name === ".env.example" ? [q] : [];
  });
}

describe("SEC-66 no real-looking phone numbers or e-mail addresses outside tests", () => {
  const all = ROOTS.flatMap(files);

  it("scans a meaningful set of files, and the patterns catch the values this check removed", () => {
    expect(all.length).toBeGreaterThan(50);
    const phones = (s: string) => [...s.matchAll(PHONE)].map((m) => m[1] + m[2]);
    expect(phones(`"9848012345"]`)).toEqual(["9848012345"]);
    expect(phones("--phone +919812345678")).toEqual(["9812345678"]);
    expect(phones("+91 98123 45678")).toEqual(["9812345678"]);
    expect(phones("+919000000010 and +91XXXXXXXXXX")).toEqual(["9000000010"]);
    expect(OK_DOMAIN.test("venue.in")).toBe(false);
    expect(OK_DOMAIN.test("example.com")).toBe(true);
  });

  it("every mobile number is from the 90000 placeholder series", () => {
    const bad: string[] = [];
    for (const f of all) {
      const src = readFileSync(f, "utf8");
      for (const m of src.matchAll(PHONE)) {
        const digits = m[1] + m[2];
        if (!digits.startsWith("90000")) bad.push(`${f.replace(/\\/g, "/")}: ${m[0].trim()}`);
      }
    }
    expect(bad, "Use the 90000xxxxx placeholder series or +91XXXXXXXXXX").toEqual([]);
  });

  it("every e-mail address uses a reserved or demo domain", () => {
    const bad: string[] = [];
    for (const f of all) {
      for (const m of readFileSync(f, "utf8").matchAll(EMAIL)) {
        const domain = m[0].split("@")[1];
        if (!OK_DOMAIN.test(domain) && !OK_EMAIL.has(m[0].toLowerCase())) bad.push(`${f.replace(/\\/g, "/")}: ${m[0]}`);
      }
    }
    expect(bad, "Use example.com / .example / .test addresses").toEqual([]);
  });
});
