"use client";

import { Check, Lock, Plus, Settings2, Tag as TagIcon } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { createTagFromPicker, setTagsOnItem } from "@/lib/tag-actions";
import { cleanTagName, TAG_CHIP, TAG_NAME_MAX, TAGS_PER_ITEM, type Tag } from "@/lib/tag-rules";
import { cn } from "@/lib/utils";

/**
 * Team: assign tags to one report. Each click saves at once (optimistic), the list refreshes from the
 * server, and the popover stays open for the next pick (Escape or a click outside closes it). A name that
 * doesn't exist yet can be created right here (team-only until an admin makes it public).
 * `compact` is the dashed chip in list rows (ItemRow shows it on hover/focus); otherwise an outline button.
 */
export function TagPicker({ slug, itemId, all, selected, admin, compact = false }: {
  slug: string; itemId: string; all: Tag[]; selected: string[]; admin: boolean; compact?: boolean;
}) {
  const t = useTranslations("tags");
  const [open, setOpen] = useState(false);
  const [ids, setIds] = useState<string[]>(selected);
  const [q, setQ] = useState("");
  // Created here before the server-rendered list catches up.
  const [made, setMade] = useState<Tag[]>([]);
  const [pending, start] = useTransition();
  const tags = useMemo(() => [...all, ...made.filter((m) => !all.some((x) => x.id === m.id))], [all, made]);
  const name = cleanTagName(q);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? tags.filter((x) => x.name.toLowerCase().includes(s)) : tags;
  }, [tags, q]);
  const canCreate = !!name && !tags.some((x) => x.name.toLowerCase() === name.toLowerCase());

  const create = () => {
    if (!name || !canCreate || pending) return;
    if (ids.length >= TAGS_PER_ITEM) { toast.error(t("tooMany", { n: TAGS_PER_ITEM })); return; }
    start(async () => {
      const r = await createTagFromPicker(slug, itemId, name);
      if (r.error || !r.tag) { toast.error(r.error ?? t("noMatch")); return; }
      setMade((m) => [...m, r.tag!]);
      setIds(r.tags?.map((x) => x.id) ?? [...ids, r.tag.id]);
      setQ("");
      toast.success(t("created", { name: r.tag.name }));
    });
  };

  const toggle = (id: string) => {
    const before = ids;
    const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
    if (next.length > TAGS_PER_ITEM) { toast.error(t("tooMany", { n: TAGS_PER_ITEM })); return; }
    setIds(next);
    start(async () => {
      const r = await setTagsOnItem(slug, itemId, next);
      if (r.error) { setIds(before); toast.error(r.error); }
    });
  };

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (o) { setIds(selected); setQ(""); } }}>
      <PopoverTrigger asChild>
        {compact ? (
          <button type="button" title={selected.length ? t("edit") : t("add")}
            className="relative z-10 inline-grid h-[22px] min-w-[22px] place-items-center rounded-sm border border-dashed border-line-strong px-1 text-muted-foreground transition-colors hover:border-brand hover:text-brand-text focus-visible:border-brand data-[state=open]:border-brand data-[state=open]:text-brand-text">
            <span className="inline-flex items-center gap-1 px-0.5 text-[12px] font-semibold"><TagIcon className="size-3" />{t("add")}</span>
          </button>
        ) : (
          <Button variant="outline" size="sm" className="justify-self-start"><TagIcon />{selected.length ? t("edit") : t("add")}</Button>
        )}
      </PopoverTrigger>
      {/* Short lists open without focusing the field (no phone keyboard just to tick a box); typing still searches or creates. */}
      <PopoverContent align="start" className="w-64 p-0" onOpenAutoFocus={(e) => { if (tags.length > 0 && tags.length <= 7) e.preventDefault(); }}>
        <div className="border-b p-2">
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search")} aria-label={t("search")} className="h-8" autoComplete="off" data-1p-ignore
            maxLength={TAG_NAME_MAX} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (canCreate) create(); else if (shown.length === 1) toggle(shown[0]!.id); } }} />
        </div>
        {tags.length === 0 && !canCreate ? (
          <p className="px-3 py-3 text-[13px] text-muted-foreground">{admin ? t("noneAdmin") : t("noneTeam")}</p>
        ) : shown.length === 0 ? (
          !canCreate && <p className="px-3 py-3 text-[13px] text-muted-foreground">{t("noMatch")}</p>
        ) : (
          <ul role="listbox" aria-multiselectable aria-label={t("title")} aria-busy={pending || undefined} className="max-h-72 overflow-y-auto p-1">
            {shown.map((tag) => {
              const on = ids.includes(tag.id);
              return (
                <li key={tag.id} role="option" aria-selected={on}>
                  <button type="button" onClick={() => toggle(tag.id)}
                    className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[13.5px] transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none">
                    <span aria-hidden className={cn("grid size-4 shrink-0 place-items-center rounded-[4px] border", on ? "border-brand bg-brand text-primary-foreground" : "border-line-strong")}>
                      {on && <Check className="size-3" strokeWidth={3} />}
                    </span>
                    <span aria-hidden className={cn("size-2 shrink-0 rounded-full", TAG_CHIP[tag.color].dot)} />
                    <span className="min-w-0 flex-1 truncate font-medium">{tag.name}</span>
                    {!tag.public && <Lock className="size-3 shrink-0 text-muted-foreground" aria-label={t("teamOnly")} />}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {canCreate && (
          <div className="border-t p-1">
            <button type="button" onClick={create} disabled={pending}
              className="flex min-h-8 w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-[13.5px] transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none disabled:opacity-60">
              <Plus className="mt-0.5 size-3.5 shrink-0 text-brand-text" aria-hidden />
              <span className="grid min-w-0 gap-0.5">
                <span className="truncate font-semibold">{t("create", { name })}</span>
                <span className="text-[12px] text-muted-foreground">{t("createHint")}</span>
              </span>
            </button>
          </div>
        )}
        {admin && (
          <div className="border-t p-1">
            <Link href={`/${slug}/admin#tags`} className="flex h-8 items-center gap-2 rounded-md px-2 text-[13px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
              <Settings2 className="size-3.5" />{t("manage")}
            </Link>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
