"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { typedMatches } from "@/lib/confirm-text";

/**
 * The one dialog for deleting a whole project or workspace: the person types its name (shown in bold) and only
 * then can press the destructive button. Same layout and wording pattern for both (lib/confirm-text.ts says why
 * the name). `action` is the form action; the server checks the typed text again.
 */
export function TypeToConfirmDialog({ trigger, title, text, typeLabel, expected, keep, confirm, confirming, action, pending, error, disabled, inputId }: {
  trigger: string; title: string; text: string; typeLabel: string; expected: string; keep: string; confirm: string; confirming: string;
  action: (form: FormData) => void; pending: boolean; error?: React.ReactNode; disabled?: boolean; inputId: string;
}) {
  const [typed, setTyped] = useState("");
  const match = typedMatches(typed, expected);
  return (
    <Dialog onOpenChange={(o) => { if (!o) setTyped(""); }}>
      <DialogTrigger asChild>
        <Button type="button" variant="destructive" className="justify-self-start" disabled={disabled}><Trash2 />{trigger}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{text}</DialogDescription>
        </DialogHeader>
        <form action={action} className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor={inputId} className="block text-[14px] leading-snug">
              {typeLabel} <strong className="font-semibold break-all text-foreground">{expected}</strong>
            </Label>
            <Input id={inputId} name="confirm" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" data-1p-ignore spellCheck={false} />
          </div>
          {error}
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline">{keep}</Button></DialogClose>
            <Button type="submit" variant="destructive" disabled={pending || !match} aria-busy={pending || undefined}>
              {pending ? confirming : confirm}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
