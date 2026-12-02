"use client";

import { Trash2 } from "lucide-react";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useTranslations } from "next-intl";
import { deleteWholeProject, eraseMyData, saveBoardName, type NameState, type PrivacyState } from "@/lib/privacy-actions";
import { NAME_MAX } from "@/lib/display-name";
import { Result } from "./settings";

export function EraseMeForm({ slug }: { slug: string }) {
  const [state, action, pending] = useActionState<PrivacyState, FormData>((p, f) => eraseMyData(slug, p, f), {});
  const tf = useTranslations("forms");
  const t = useTranslations("forms.privacy");
  return (
    <Dialog>
      <DialogTrigger asChild><Button type="button" variant="destructive" className="justify-self-start"><Trash2 />{t("eraseOpen")}</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("eraseTitle")}</DialogTitle>
          <DialogDescription>{t("eraseText")}</DialogDescription>
        </DialogHeader>
        <form action={action} className="grid gap-4">
          <input type="hidden" name="confirm" value="on" />
          <Result error={state.error} />
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline">{tf("keep")}</Button></DialogClose>
            <Button type="submit" variant="destructive" disabled={pending} aria-busy={pending || undefined}>{pending ? t("deleting") : t("erase")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteProjectForm({ slug }: { slug: string }) {
  const [state, action, pending] = useActionState<PrivacyState, FormData>((p, f) => deleteWholeProject(slug, p, f), {});
  const [typed, setTyped] = useState("");
  const tf = useTranslations("forms");
  const t = useTranslations("forms.privacy");
  return (
    <Dialog onOpenChange={(o) => { if (!o) setTyped(""); }}>
      <DialogTrigger asChild><Button type="button" variant="destructive" className="justify-self-start"><Trash2 />{t("deleteOpen")}</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("deleteTitle", { slug })}</DialogTitle>
          <DialogDescription>{t("deleteText")}</DialogDescription>
        </DialogHeader>
        <form action={action} className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="del-confirm" className="text-[14px]">{t("typeToConfirm")} <code className="font-mono font-semibold">{slug}</code></Label>
            <Input id="del-confirm" name="confirm" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" data-1p-ignore spellCheck={false} />
          </div>
          <Result error={state.error} />
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline">{tf("keep")}</Button></DialogClose>
            <Button type="submit" variant="destructive" disabled={pending || typed.trim() !== slug} aria-busy={pending || undefined}>
              {pending ? t("deleting") : t("delete")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** "My data" → the name others see on the board ("Uložiť meno"). Empty clears it. */
export function BoardNameForm({ slug, name }: { slug: string; name: string }) {
  const [state, action, pending] = useActionState<NameState, FormData>((p, f) => saveBoardName(slug, p, f), {});
  const t = useTranslations("board.me");
  // Controlled and reset to the saved name when it arrives (the server tidies spaces), without a remount
  // that would drop the "saved" message.
  const [value, setValue] = useState(name);
  const [saved, setSaved] = useState(name);
  if (saved !== name) { setSaved(name); setValue(name); }
  return (
    <form action={action} className="grid gap-3">
      <div className="grid gap-1.5">
        <Label htmlFor="board-name" className="text-[14px] font-medium">{t("nameLabel")}</Label>
        <Input id="board-name" name="name" value={value} onChange={(e) => setValue(e.target.value)} maxLength={NAME_MAX}
          autoComplete="name" placeholder={t("namePlaceholder")} aria-describedby="board-name-hint" className="h-10 bg-surface sm:max-w-sm" />
        <p id="board-name-hint" className="text-[13px] text-muted-foreground">{t("nameHint", { max: NAME_MAX })}</p>
      </div>
      <Result error={state.error} ok={state.ok} />
      <div><Button type="submit" disabled={pending} aria-busy={pending || undefined}>{pending ? t("nameSaving") : t("nameSave")}</Button></div>
    </form>
  );
}
