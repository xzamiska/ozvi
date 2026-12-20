"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { bulkMailCount, bulkUpdate } from "@/lib/actions";
import { routeText, type Kind } from "@/lib/route";
import { stagesOf } from "@/lib/statuses";
import { TAGS_PER_ITEM, type Tag } from "@/lib/tag-rules";

/** The "no change" option: Radix Select items can't have an empty value, so it maps back to "". */
const KEEP = "__keep";

/**
 * Bulk changes on a team list: every row's checkbox belongs to the form "bulk" (ItemRow selectable); this bar
 * appears at the bottom once something is ticked. Status (e-mails optional, off by default: bulk moves are
 * usually housekeeping), assignee and/or adding or removing one tag. Phones: count, clear and the action on
 * one line, the three choices side by side under it; the e-mail switch only shows once a status is chosen.
 */
export function BulkBar({ slug, kind, team, me, tags = [] }: {
  slug: string; kind: Kind; team: { id: string; label: string; former?: boolean }[]; me?: string; tags?: Tag[];
}) {
  const t = useTranslations("board.bulk");
  const tr = useTranslations("route");
  const tg = useTranslations("tags");
  const [count, setCount] = useState(0);
  const [status, setStatus] = useState("");
  const [assignee, setAssignee] = useState("");
  const [tag, setTag] = useState("");
  const [pending, start] = useTransition();
  useEffect(() => {
    const boxes = () => [...document.querySelectorAll<HTMLInputElement>('input[type=checkbox][form="bulk"]')];
    const sync = () => setCount(boxes().filter((b) => b.checked).length);
    document.addEventListener("change", sync);
    sync();
    return () => document.removeEventListener("change", sync);
  }, []);
  const clear = () => {
    document.querySelectorAll<HTMLInputElement>('input[type=checkbox][form="bulk"]').forEach((b) => { b.checked = false; });
    setCount(0);
    setStatus(""); setAssignee(""); setTag("");
    // Setting `checked` fires no event: tell the "select all" box (ListTools) the rows are clear now.
    document.dispatchEvent(new Event("change"));
  };
  const submit = (form: FormData) => start(async () => {
    const r = await bulkUpdate(slug, form);
    if (r.error) { toast.error(r.error); return; }
    const x = r.tagged;
    // Only a tag chosen: the toast says what happened to the tag; with other changes, the general count.
    if (x && !status && !assignee) toast.success(t(x.on ? "tagAdded" : "tagRemoved", { n: x.n, name: x.name }));
    else toast.success(t("done", { n: r.changed ?? 0 }));
    if (x?.full) toast.warning(t("tagFull", { n: x.full, max: TAGS_PER_ITEM }));
    clear();
  });
  // The button names the action: a tag alone is "Pridať štítok" / "Odobrať štítok", anything else "Zmeniť vybrané".
  const verb = tag && !status && !assignee ? (tag.startsWith("add:") ? t("applyAdd") : t("applyRemove")) : t("apply");
  const nothing = !status && !assignee && !tag;
  const pick = (set: (v: string) => void) => (v: string) => set(v === KEEP ? "" : v);
  const trigger = "h-9 w-full min-w-0 bg-surface text-[13.5px] font-medium sm:w-auto sm:max-w-[240px]";
  // Phones show only the field name until something is chosen; wider screens "Stav: Bez zmeny".
  const placeholder = (label: string) => <><span className="sm:hidden">{label}</span><span className="max-sm:hidden">{t("keep")}</span></>;
  const prefix = (label: string) => <span className="shrink-0 text-muted-foreground max-sm:hidden">{label}:</span>;
  return (
    <>
      <form id="bulk" action={submit} hidden={count === 0}
        className="fixed inset-x-0 bottom-0 z-30 border-t bg-surface px-4 py-2 pb-[max(.5rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_-12px_rgba(0,0,0,.25)] sm:py-3">
        <input type="hidden" name="status" value={status} />
        <input type="hidden" name="assignee" value={assignee} />
        <input type="hidden" name="tag" value={tag} />
        <div className="oz-frame flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="mr-auto text-[14px] font-semibold sm:mr-0" role="status">{t("selected", { n: count })}</p>
          <div className="order-1 grid w-full grid-cols-3 gap-2 sm:order-none sm:flex sm:w-auto sm:flex-wrap sm:items-center">
            <Select value={status} onValueChange={pick(setStatus)}>
              <SelectTrigger aria-label={t("status")} className={trigger}>{prefix(t("status"))}<SelectValue placeholder={placeholder(t("status"))} /></SelectTrigger>
              <SelectContent>
                <SelectItem value={KEEP}>{t("keep")}</SelectItem>
                {stagesOf(kind).map((s) => <SelectItem key={s} value={s}>{routeText(tr, "label", s)}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={assignee} onValueChange={pick(setAssignee)}>
              <SelectTrigger aria-label={t("assignee")} className={trigger}>{prefix(t("assignee"))}<SelectValue placeholder={placeholder(t("assignee"))} /></SelectTrigger>
              <SelectContent>
                <SelectItem value={KEEP}>{t("keep")}</SelectItem>
                <SelectItem value="none">{t("nobody")}</SelectItem>
                {team.filter((x) => !x.former).map((x) => <SelectItem key={x.id} value={x.id}>{x.id === me ? t("you", { who: x.label }) : x.label}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={tag} onValueChange={pick(setTag)} disabled={tags.length === 0}>
              <SelectTrigger aria-label={t("tag")} className={trigger}>{prefix(t("tag"))}<SelectValue placeholder={placeholder(t("tag"))} /></SelectTrigger>
              <SelectContent>
                <SelectItem value={KEEP}>{t("keep")}</SelectItem>
                {tags.map((x) => <SelectItem key={`add:${x.id}`} value={`add:${x.id}`}>{t("addTag", { name: x.public ? x.name : `${x.name} · ${tg("teamOnly")}` })}</SelectItem>)}
                {tags.length > 0 && <SelectSeparator />}
                {tags.map((x) => <SelectItem key={`remove:${x.id}`} value={`remove:${x.id}`}>{t("removeTag", { name: x.public ? x.name : `${x.name} · ${tg("teamOnly")}` })}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {status && (
            <label className="order-2 flex items-center gap-2 text-[13.5px] sm:order-none animate-in fade-in-0">
              <input type="checkbox" name="notify" className="size-4 accent-[var(--oz-accent)]" />{t("notify")}
            </label>
          )}
          <MailCount slug={slug} status={status} />
          <div className="flex items-center gap-1 sm:ml-auto sm:gap-2">
            <Button type="button" variant="ghost" onClick={clear} aria-label={t("clear")} className="max-sm:size-9 max-sm:px-0">
              <X className="sm:hidden" aria-hidden /><span className="max-sm:hidden">{t("clear")}</span>
            </Button>
            <Button type="submit" disabled={pending || nothing} aria-busy={pending || undefined}>{pending ? t("applying") : verb}</Button>
          </div>
        </div>
      </form>
      {/* Room under the list so the bar never covers the last rows' checkboxes. */}
      <div aria-hidden hidden={count === 0} className="h-28 sm:h-20" />
    </>
  );
}

/**
 * How many status e-mails the bulk change sends, said before "apply" (only while e-mails are on and a status
 * is picked). Reads the bulk form itself, so it follows the ticks and the e-mail box; the status is a hidden
 * input set from React state (no change event), so it is a dependency too.
 */
function MailCount({ slug, status }: { slug: string; status: string }) {
  const t = useTranslations("board.bulk");
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    let seq = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sync = () => {
      const form = document.getElementById("bulk") as HTMLFormElement | null;
      const data = form ? new FormData(form) : null;
      const ids = data ? data.getAll("sel").map(String) : [];
      const status = String(data?.get("status") ?? "");
      const run = ++seq;
      clearTimeout(timer);
      if (!data || data.get("notify") !== "on" || !status || ids.length === 0) { setN(null); return; }
      timer = setTimeout(() => {
        bulkMailCount(slug, ids, status).then((c) => { if (run === seq) setN(c); }, () => { if (run === seq) setN(null); });
      }, 200);
    };
    document.addEventListener("change", sync);
    sync();
    return () => { document.removeEventListener("change", sync); clearTimeout(timer); };
  }, [slug, status]);
  if (n === null) return null;
  return <p className="order-3 w-full text-[12.5px] sm:order-none sm:w-auto text-muted-foreground" data-testid="bulk-mail-count" aria-live="polite">{t("mailCount", { n })}</p>;
}
