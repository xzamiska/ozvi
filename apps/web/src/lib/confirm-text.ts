/**
 * Typed confirmation before deleting a project or a workspace: the person types its **name** as shown in bold.
 * The name, not the identifier: a workspace's slug is random and shown nowhere, so typing the name is the only
 * thing both dialogs can ask the same way, and it is what people see everywhere in the console. Extra spaces and
 * the Unicode form of letters with diacritics (macOS vs. Windows keyboards, pasted text) never decide; case does.
 */
export function typedMatches(typed: string, expected: string): boolean {
  const norm = (s: string) => s.normalize("NFC").replace(/\s+/g, " ").trim();
  return norm(expected) !== "" && norm(typed) === norm(expected);
}
