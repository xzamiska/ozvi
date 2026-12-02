import { stripInvisible } from "./agent-safe";

/**
 * Display names on the board.
 *
 * Where a name comes from (users.name / users.nameFromApp):
 * - The host app (SSO token `name`, OIDC `name`/`preferred_username`) and, for team accounts, the Ozvi console
 *   account are authoritative while they send a name: every sign-in overwrites the stored name and marks it
 *   `nameFromApp`, and "My data" shows it read-only ("change it in the app").
 * - A sign-in without a name keeps a name the person set on the board; a name the app sent earlier is dropped
 *   (the app has stopped vouching for it), after which the person may set their own.
 * - Otherwise the person sets it in "My data" → "Uložiť meno" (saveBoardName), checked by checkBoardName.
 *
 * Showing people: never another person's e-mail to customers. Without a name, customers see "Používateľ" /
 * "Člen tímu", the person themself sees "You", the team sees the e-mail (it has it anyway).
 * A stored name that looks like an e-mail address (imports, older SSO data) counts as no name for customers.
 */

/** Longest board name, in characters (code points). */
export const NAME_MAX = 60;

const EMAILISH = /[^\s@]+@[^\s@]+\.[^\s@]+/;

/** Contains something shaped like an e-mail address. */
export function looksLikeEmail(s: string): boolean {
  return EMAILISH.test(s);
}

/** One line, no hidden or direction-changing characters, single spaces. */
function tidy(raw: string): string {
  return stripInvisible(raw.normalize("NFC")).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ").replace(/\s+/g, " ").trim();
}

export type NameCheck = { ok: true; name: string | null } | { ok: false; error: "chars" | "long" | "email" };

/**
 * A name typed on the board (untrusted). Problems are said, not silently fixed, so the saved name is what
 * was typed; only invisible characters and extra spaces go. Empty = no name.
 */
export function checkBoardName(raw: unknown): NameCheck {
  const name = tidy(typeof raw === "string" ? raw : "");
  if (!name) return { ok: true, name: null };
  if (/[<>]/.test(name)) return { ok: false, error: "chars" };
  if ([...name].length > NAME_MAX) return { ok: false, error: "long" };
  // A name is public: an address in it would show to every visitor.
  if (looksLikeEmail(name)) return { ok: false, error: "email" };
  return { ok: true, name };
}

/** A name the host app sends (SSO/OIDC/console): tidied and capped; an e-mail address is no name. */
export function appName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = [...tidy(raw)].slice(0, NAME_MAX).join("").trim();
  return name && !looksLikeEmail(name) ? name : null;
}

/** A stored name as customers may see it. */
export function publicName(name: string | null | undefined): string | null {
  const n = name?.trim();
  return n && !looksLikeEmail(n) ? n : null;
}

/**
 * The label a viewer sees for a person, or null for the generic fallback ("Používateľ" / "Člen tímu").
 * The team sees the e-mail when there is no name; the person sees `you`; nobody else ever sees an address.
 */
export function shownName(person: { id: string | null; name: string | null; email: string | null },
  viewer: { id?: string | null; team: boolean }, you: string): string | null {
  if (viewer.team) return person.name?.trim() || person.email || null;
  return publicName(person.name) ?? (person.id && person.id === viewer.id ? you : null);
}

/** What the initials avatar may be drawn from for this viewer (never an e-mail for customers). */
export function avatarSeed(person: { name: string | null; email: string | null }, team: boolean): string | null {
  return team ? person.name ?? person.email : publicName(person.name);
}
