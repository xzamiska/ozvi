"use client";

import { Trash2 } from "lucide-react";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useTranslations } from "next-intl";
import { TypeToConfirmDialog } from "./ozvi/TypeToConfirmDialog";
import { deleteWholeProject, eraseMyData, type PrivacyState } from "@/lib/privacy-actions";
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

export function DeleteProjectForm({ slug, name }: { slug: string; name: string }) {
  const [state, action, pending] = useActionState<PrivacyState, FormData>((p, f) => deleteWholeProject(slug, p, f), {});
  const tf = useTranslations("forms");
  const t = useTranslations("forms.privacy");
  return (
    <TypeToConfirmDialog inputId="del-confirm" trigger={t("deleteOpen")} title={t("deleteTitle", { name })} text={t("deleteText")}
      typeLabel={t("typeToConfirm")} expected={name} keep={tf("keep")} confirm={t("delete")} confirming={t("deleting")}
      action={action} pending={pending} error={<Result error={state.error} />} />
  );
}
