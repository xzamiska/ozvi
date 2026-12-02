"use client";

import { RefreshCw } from "lucide-react";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useLocale, useTranslations } from "next-intl";
import { LOCALE_NAME, LOCALE_TAG, LOCALES, type Locale } from "@/i18n/locales";
import { changeSlug, rotateSecret, saveLanguages, saveMcpLockdown, saveSections, saveSettings, type AdminState } from "@/lib/admin-actions";
import { SECTIONS, type Section } from "@/lib/sections";
import { Field, hint, noFill, panel, Result, SecretBox } from "./settings";

function SwitchRow({ id, name, defaultChecked, title, text }: { id: string; name: string; defaultChecked: boolean; title: string; text: string }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="grid gap-0.5">
        <Label htmlFor={id} className="text-[14px] font-semibold">{title}</Label>
        <p className={hint} id={`${id}-hint`}>{text}</p>
      </div>
      <Switch id={id} name={name} defaultChecked={defaultChecked} aria-describedby={`${id}-hint`} className="mt-0.5" />
    </div>
  );
}

export function SettingsForm({ slug, name, loginUrl, origins, ideasPublic, emailLogin, moderateIdeas }: {
  slug: string; name: string; loginUrl: string; origins: string[]; ideasPublic: boolean; emailLogin: boolean; moderateIdeas: boolean;
}) {
  const t = useTranslations("admin.settings");
  const tm = useTranslations("moderation");
  const [state, action, pending] = useActionState((p: AdminState, f: FormData) => saveSettings(slug, p, f), {});
  return (
    <form action={action} className={panel}>
      <Field id="s-name" label={t("project.name")} hint={t("project.nameHint")}>
        <Input id="s-name" name="name" defaultValue={name} required minLength={2} maxLength={60} {...noFill} className="max-w-md" />
      </Field>
      <SwitchRow id="s-public" name="ideasPublic" defaultChecked={ideasPublic}
        title={t("project.publicTitle")} text={t("project.publicText")} />
      <SwitchRow id="s-moderate" name="moderateIdeas" defaultChecked={moderateIdeas}
        title={tm("settingTitle")} text={tm("settingText")} />
      <SwitchRow id="s-email" name="emailLogin" defaultChecked={emailLogin}
        title={t("project.emailTitle")} text={t("project.emailText")} />
      <Field id="s-login" label={t("project.loginUrl")} optional hint={t("project.loginUrlHint")}>
        <Input id="s-login" name="loginUrl" type="url" defaultValue={loginUrl} placeholder="https://app.billiwo.com/feedback-login" {...noFill} />
      </Field>
      <Field id="s-origins" label={t("project.origins")} hint={t("project.originsHint")}>
        <Textarea id="s-origins" name="origins" rows={3} defaultValue={origins.join("\n")} placeholder="https://app.billiwo.com" spellCheck={false} className="font-mono text-[13px]" />
      </Field>
      <div className="grid gap-3">
        <Result error={state.error} ok={state.ok} />
        <div><Button type="submit" disabled={pending} aria-busy={pending || undefined}>{pending ? t("saving") : t("project.save")}</Button></div>
      </div>
    </form>
  );
}

/** The board's address. Changing it breaks every place the old one was pasted, so it asks for a tick first. */
export function SlugForm({ slug, base }: { slug: string; base: string }) {
  const t = useTranslations("admin.settings.slug");
  const ts = useTranslations("admin.settings");
  const [state, action, pending] = useActionState((p: AdminState, f: FormData) => changeSlug(slug, p, f), {});
  const [value, setValue] = useState(slug);
  const [sure, setSure] = useState(false);
  const changed = value.trim().toLowerCase() !== slug;
  return (
    <form action={action} className={panel}>
      <Field id="s-slug" label={t("label")} hint={t("hint", { url: `${base}/${slug}` })}>
        <div className="flex max-w-md items-center gap-2">
          <span className="shrink-0 font-mono text-[13px] text-muted-foreground">{base.replace(/^https?:\/\//, "")}/</span>
          <Input id="s-slug" name="slug" value={value} onChange={(e) => setValue(e.target.value)} required minLength={2} maxLength={41}
            pattern="[a-z0-9][a-z0-9\-]{1,40}" spellCheck={false} {...noFill} className="font-mono text-[13px]" />
        </div>
      </Field>
      {changed && (
        <div className="grid gap-3">
          <p className={hint}>{t("warn")}</p>
          <label className="flex items-start gap-2 text-[14px] font-medium">
            <Checkbox checked={sure} onCheckedChange={(v) => setSure(v === true)} className="mt-0.5" />{t("confirm")}
          </label>
        </div>
      )}
      <div className="grid gap-3">
        <Result error={state.error} ok={state.ok} />
        <div><Button type="submit" variant="outline" disabled={pending || !changed || !sure} aria-busy={pending || undefined}>{pending ? ts("saving") : t("save")}</Button></div>
      </div>
    </form>
  );
}

/** Board sections: switch parts of the board off (hidden everywhere, data kept) and pick where it opens. */
export function SectionsForm({ slug, sections, home }: { slug: string; sections: Section[]; home: Section }) {
  const t = useTranslations("admin.sections");
  const [state, action, pending] = useActionState((p: AdminState, f: FormData) => saveSections(slug, p, f), {});
  const [on, setOn] = useState<Section[]>(sections);
  const [start, setStart] = useState<Section>(home);
  // Reset to what was saved when the revalidated page brings it, without remounting (that would drop the message).
  const savedKey = `${sections.join()}:${home}`;
  const [saved, setSaved] = useState(savedKey);
  if (saved !== savedKey) { setSaved(savedKey); setOn(sections); setStart(home); }
  // The roadmap is made of ideas; without ideas it goes off too.
  const effective = SECTIONS.filter((s) => on.includes(s) && (s !== "roadmap" || on.includes("ideas")));
  const opening = effective.includes(start) ? start : effective[0];
  const toggle = (s: Section, v: boolean) => setOn((xs) => (v ? [...xs, s] : xs.filter((x) => x !== s)));
  return (
    <form action={action} className={panel}>
      <div className="grid gap-4">
        {SECTIONS.map((s) => {
          const blocked = s === "roadmap" && !on.includes("ideas");
          return (
            <div key={s} className="flex items-start justify-between gap-4">
              <div className="grid gap-0.5">
                <Label htmlFor={`sec-${s}`} className="text-[14px] font-semibold">{t(`${s}.title`)}</Label>
                <p className={hint} id={`sec-${s}-hint`}>{blocked ? t("roadmapNeedsIdeas") : t(`${s}.text`)}</p>
              </div>
              <Switch id={`sec-${s}`} checked={effective.includes(s)} disabled={blocked} onCheckedChange={(v) => toggle(s, v)}
                aria-describedby={`sec-${s}-hint`} className="mt-0.5" />
              {/* The switch as set (a roadmap kept on while ideas are off returns with them). */}
              {on.includes(s) && <input type="hidden" name="sections" value={s} />}
            </div>
          );
        })}
      </div>
      {effective.length > 1 && (
        <div role="group" aria-labelledby="home-h" className="grid gap-2.5 border-t pt-4">
          <div className="grid gap-0.5">
            <p id="home-h" className="text-[14px] font-semibold">{t("home")}</p>
            <p className={hint}>{t("homeText")}</p>
          </div>
          <RadioGroup name="home" aria-labelledby="home-h" value={opening} onValueChange={(v) => setStart(v as Section)} className="flex flex-wrap gap-x-5 gap-y-2">
            {effective.map((s) => (
              <div key={s} className="flex items-center gap-2">
                <RadioGroupItem id={`home-${s}`} value={s} />
                <Label htmlFor={`home-${s}`} className="text-[14px] font-normal">{t(`${s}.title`)}</Label>
              </div>
            ))}
          </RadioGroup>
        </div>
      )}
      {effective.length <= 1 && <input type="hidden" name="home" value={opening} />}
      {effective.length === 0 && <p role="alert" className="text-[13.5px] text-destructive">{t("needOne")}</p>}
      <div className="grid gap-3">
        <Result error={state.error} ok={state.ok} />
        <div><Button type="submit" disabled={pending || effective.length === 0} aria-busy={pending || undefined}>{pending ? t("saving") : t("save")}</Button></div>
      </div>
    </form>
  );
}

export function LockdownForm({ slug, on }: { slug: string; on: boolean }) {
  const t = useTranslations("admin.integrations");
  const [state, action, pending] = useActionState((p: AdminState, f: FormData) => saveMcpLockdown(slug, p, f), {});
  return (
    <form action={action} className={panel}>
      <SwitchRow id="s-lockdown" name="mcpLockdown" defaultChecked={on} title={t("lockdownTitle")} text={t("lockdownText")} />
      <div className="grid gap-3">
        <Result error={state.error} ok={state.ok} />
        <div><Button type="submit" variant="outline" disabled={pending} aria-busy={pending || undefined}>{t("lockdownSave")}</Button></div>
      </div>
    </form>
  );
}

export function SecretForm({ slug, hasSecret }: { slug: string; hasSecret: boolean }) {
  const t = useTranslations("admin.settings.sso");
  const s = useTranslations("admin.settings");
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(async (p: AdminState, f: FormData) => {
    const r = await rotateSecret(slug, p, f);
    setOpen(false);
    return r;
  }, {});
  return (
    <div className="grid gap-4">
      {/* "Shown only now" is said once, in the box with the fresh secret; the status line would repeat it. */}
      {state.secret ? (
        <SecretBox title={state.replaced ? t("newActive") : t("on")} secret={state.secret}>
          {t("setA")} <code className="font-mono">OZVI_SSO_SECRET</code>.{state.replaced ? t("oldGone") : null}
        </SecretBox>
      ) : (
        <p className="text-[14px]">
          {hasSecret
            ? <><span className="font-semibold text-success">{t("on")}</span> <span className="text-muted-foreground">{t("onText")}</span></>
            : <span className="text-muted-foreground">{t("off")}</span>}
        </p>
      )}
      {!state.secret && <Result error={state.error} />}
      {hasSecret ? (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button type="button" variant="outline" className="justify-self-start"><RefreshCw />{t("rotate")}</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("rotateTitle")}</DialogTitle>
              <DialogDescription>{t("rotateText")}</DialogDescription>
            </DialogHeader>
            <form action={action}>
              <input type="hidden" name="confirm" value="on" />
              <DialogFooter>
                <DialogClose asChild><Button type="button" variant="outline">{s("keep")}</Button></DialogClose>
                <Button type="submit" variant="destructive" disabled={pending}>{pending ? t("rotating") : t("rotateConfirm")}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      ) : (
        <form action={action}>
          <Button type="submit" disabled={pending} aria-busy={pending || undefined}>{pending ? t("enabling") : t("enable")}</Button>
        </form>
      )}
    </div>
  );
}

/** Board languages: one default (always offered) and the set visitors may get or pick. */
export function LanguagesForm({ slug, defaultLocale, locales, translationMode = "off", aiReady = false, allowance = null }: {
  slug: string; defaultLocale: string; locales: string[];
  /** Post translation (lib/translate.ts): off | on_demand | auto; needs a plan with translations (or OZVI_AI_PROVIDER). */
  translationMode?: string; aiReady?: boolean;
  /** New translations this month across the workspace and the plan's allowance (null = unlimited). */
  allowance?: { used: number; limit: number } | null;
}) {
  const all = useTranslations("admin");
  const t = useTranslations("admin.languages");
  const uiLocale = useLocale();
  const [def, setDef] = useState(defaultLocale);
  const [state, action, pending] = useActionState((p: AdminState, f: FormData) => saveLanguages(slug, p, f), {});
  return (
    <form action={action} className={panel}>
      <fieldset className="grid gap-2.5">
        <legend className="mb-1 text-[14px] font-semibold">{t("default")}</legend>
        <p className={hint} id="lang-default-hint">{t("defaultHint")}</p>
        <RadioGroup name="defaultLocale" value={def} onValueChange={setDef} aria-describedby="lang-default-hint" className="flex flex-wrap gap-x-6 gap-y-2.5">
          {LOCALES.map((l) => (
            <div key={l} className="flex items-center gap-2">
              <RadioGroupItem id={`lang-def-${l}`} value={l} />
              <Label htmlFor={`lang-def-${l}`} className="cursor-pointer text-[14px] font-normal" lang={l}>{LOCALE_NAME[l]}</Label>
            </div>
          ))}
        </RadioGroup>
      </fieldset>
      <fieldset className="grid gap-2.5">
        <legend className="mb-1 text-[14px] font-semibold">{t("enabled")}</legend>
        <p className={hint} id="lang-enabled-hint">{t("enabledHint")}</p>
        <div className="flex flex-wrap gap-x-6 gap-y-2.5">
          {LOCALES.map((l) => (
            <div key={l} className="flex items-center gap-2">
              {/* The default is always offered: checked and locked, and sent along so the action sees it. */}
              <Checkbox id={`lang-on-${l}`} name="locales" value={l} key={`${l}-${def === l}`}
                defaultChecked={def === l || locales.includes(l)} disabled={def === l} />
              {def === l && <input type="hidden" name="locales" value={l} />}
              <Label htmlFor={`lang-on-${l}`} className="cursor-pointer text-[14px] font-normal" lang={l}>{LOCALE_NAME[l]}</Label>
            </div>
          ))}
        </div>
      </fieldset>
      <fieldset className="grid gap-2.5" disabled={!aiReady}>
        <legend className="mb-1 text-[14px] font-semibold">{t("translation")}</legend>
        <p className={hint} id="lang-translation-hint">{aiReady ? t("translationHint") : t("translationNoAi")}</p>
        {aiReady && allowance && <p className={hint}>{t("allowance", { used: allowance.used.toLocaleString(LOCALE_TAG[uiLocale as Locale] ?? "sk-SK"), limit: allowance.limit.toLocaleString(LOCALE_TAG[uiLocale as Locale] ?? "sk-SK") })}</p>}
        <RadioGroup name="translationMode" defaultValue={aiReady ? translationMode : "off"} disabled={!aiReady} aria-describedby="lang-translation-hint" className="grid gap-3">
          {(["off", "on_demand", "auto"] as const).map((m) => (
            <div key={m} className="flex items-start gap-2.5">
              <RadioGroupItem id={`lang-tr-${m}`} value={m} className="mt-0.5" aria-describedby={`lang-tr-${m}-hint`} />
              <Label htmlFor={`lang-tr-${m}`} className="grid cursor-pointer gap-0.5 text-[14px] font-normal">
                <span className="font-medium">{t(`mode.${m}`)}</span>
                <span id={`lang-tr-${m}-hint`} className="text-[13px] text-muted-foreground">{t(`mode.${m}Hint`)}</span>
              </Label>
            </div>
          ))}
        </RadioGroup>
      </fieldset>
      <div className="grid gap-3">
        <Result error={state.error} ok={state.ok} />
        <div><Button type="submit" disabled={pending} aria-busy={pending || undefined}>{pending ? all("settings.saving") : t("save")}</Button></div>
      </div>
    </form>
  );
}
