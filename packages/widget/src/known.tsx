import { useEffect, useRef, useState } from "preact/hooks";
import type { KnownCtx } from "./index";
import { getJson, shared } from "./shared";

/**
 * widget-known.js (ADR-0015 phase 3), loaded with the bug form only when the board has open known issues
 * (config `known`). While the person types the title it shows known issues with a similar public title;
 * "Mám ten istý problém" keeps the form as it is (screenshot, context and all) and adds `joinKnown`, so the
 * report is filed already merged into the known issue and its author hears when it is fixed.
 * Reporters only ever see the title and note the team wrote. Rendered with the widget's Preact.
 */

type S = { h: string; sub: string; same: string; joined: string; joinedSub: string; undo: string };
const T: Record<string, S> = {
  sk: {
    h: "Túto chybu už možno riešime", sub: "Ak je medzi nimi vaša, pripojte sa k nej. Po oprave vám príde e-mail.", same: "Mám ten istý problém",
    joined: "Pripojíte sa k známej chybe", joinedSub: "Vaše hlásenie aj so screenshotom a technickými údajmi dostane tím k tejto chybe. Keď ju opravíme, dáme vám vedieť.", undo: "Nie je to ono",
  },
  cs: {
    h: "Tuto chybu už možná řešíme", sub: "Pokud je mezi nimi ta vaše, připojte se k ní. Po opravě vám přijde e-mail.", same: "Mám stejný problém",
    joined: "Připojíte se ke známé chybě", joinedSub: "Vaše hlášení i se snímkem obrazovky a technickými údaji dostane tým k této chybě. Až ji opravíme, dáme vám vědět.", undo: "Není to ono",
  },
  en: {
    h: "We may already be working on this", sub: "If yours is among them, join it. You'll get an e-mail once it's fixed.", same: "I have the same problem",
    joined: "You're joining a known issue", joinedSub: "The team gets your report, screenshot and technical details with this issue. We'll let you know once it's fixed.", undo: "That's not it",
  },
  pl: {
    h: "Być może już nad tym pracujemy", sub: "Jeśli jest wśród nich Twój błąd, dołącz do niego. Po naprawie dostaniesz e-mail.", same: "Mam ten sam problem",
    joined: "Dołączasz do znanego błędu", joinedSub: "Zespół otrzyma Twoje zgłoszenie wraz ze zrzutem ekranu i danymi technicznymi przy tym błędzie. Damy znać, gdy go naprawimy.", undo: "To nie to",
  },
  hu: {
    h: "Lehet, hogy ezen már dolgozunk", sub: "Ha az Öné is köztük van, csatlakozzon hozzá. A javítás után e-mailt küldünk.", same: "Nekem is ez a hibám",
    joined: "Csatlakozik egy ismert hibához", joinedSub: "A csapat ennél a hibánál kapja meg a bejelentését a képernyőképpel és a technikai adatokkal együtt. Szólunk, ha kijavítottuk.", undo: "Nem ez az",
  },
  de: {
    h: "Daran arbeiten wir vielleicht schon", sub: "Wenn Ihr Fehler dabei ist, schließen Sie sich an. Nach der Behebung erhalten Sie eine E-Mail.", same: "Ich habe dasselbe Problem",
    joined: "Sie schließen sich einem bekannten Fehler an", joinedSub: "Das Team erhält Ihre Meldung samt Screenshot und technischen Details bei diesem Fehler. Wir melden uns, sobald er behoben ist.", undo: "Das ist es nicht",
  },
};

interface K { number: number; title: string; body: string }

const CSS = `.ok{margin-top:10px;padding:10px;border-radius:var(--oz-radius,8px);background:color-mix(in srgb,var(--oz-accent,#5A3FE6) 6%,var(--oz-surface,#fff))}
.ok h3{margin:0;font-size:13px;font-weight:700}.ok h3:focus{outline:none}.ok p{margin:2px 0 0;font-size:12px;opacity:.8}
.ok ul{list-style:none;margin:8px 0 0;padding:0;display:grid;gap:6px}
.ok li{display:grid;gap:4px;justify-items:start;padding:8px;border:1px solid var(--oz-border,#ddd);border-radius:calc(var(--oz-radius,8px) - 2px);background:var(--oz-surface,#fff)}
.ok b{font-size:13.5px;font-weight:600;line-height:1.3;overflow-wrap:anywhere}
.ok span{font-size:12px;opacity:.8;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.ok button{all:unset;cursor:pointer;font-size:12.5px;font-weight:600;color:var(--oz-accent,#5A3FE6);padding:3px 0;border-radius:4px}
.ok button:hover{text-decoration:underline}.ok button:focus-visible{outline:2px solid var(--oz-accent,#5A3FE6);outline-offset:2px}`;

function Known({ ctx }: { ctx: KnownCtx }) {
  const t = T[ctx.lang] ?? T.en!;
  const [q, setQ] = useState(ctx.input.current?.value ?? "");
  const [list, setList] = useState<K[]>([]);
  const [join, setJoin] = useState<K | null>(null);
  const head = useRef<HTMLHeadingElement>(null);

  // The title field belongs to widget.js; follow what is typed into it.
  useEffect(() => {
    const i = ctx.input.current;
    if (!i) return;
    const f = () => setQ(i.value);
    i.addEventListener("input", f);
    // Typed between the first render and this effect: that input event was missed.
    f();
    return () => i.removeEventListener("input", f);
  }, []);

  useEffect(() => {
    const s = q.trim();
    if (s.length < 3 || join) return void (s.length < 3 && setList([]));
    let live = true;
    const h = setTimeout(async () => {
      try {
        // Quiet: suggestions never ask for an e-mail; without a token there are simply none.
        const tok = await ctx.token(true);
        const r = await getJson<{ known: K[] }>(`${ctx.host}/${ctx.project}/api/widget/known?q=${encodeURIComponent(s)}&lang=${ctx.lang}`, { headers: { authorization: `Bearer ${tok}` } });
        if (live) setList(r.known);
      } catch {
        if (live) setList([]);
      }
    }, 300);
    return () => { live = false; clearTimeout(h); };
  }, [q, join]);

  useEffect(() => { if (join) head.current?.focus(); }, [join]);

  const style = <style nonce={shared().nonce}>{CSS}</style>;
  if (join) {
    return (
      <div class="ok" role="group" aria-labelledby="ok-j">
        {style}
        <input type="hidden" name="joinKnown" value={join.number} />
        <h3 id="ok-j" ref={head} tabIndex={-1}>{t.joined}</h3>
        <ul><li><b>{join.title}</b>{join.body && <span>{join.body}</span>}</li></ul>
        <p>{t.joinedSub}</p>
        <button type="button" onClick={() => { setJoin(null); ctx.input.current?.focus(); }}>{t.undo}</button>
      </div>
    );
  }
  if (!list.length) return null;
  return (
    <section class="ok" aria-labelledby="ok-h">
      {style}
      <h3 id="ok-h">{t.h}</h3>
      <p>{t.sub}</p>
      <ul>
        {list.map((k) => (
          <li key={k.number}>
            <b>{k.title}</b>
            {k.body && <span>{k.body}</span>}
            <button type="button" onClick={() => setJoin(k)} aria-label={`${t.same}: ${k.title}`}>{t.same}</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

(window as unknown as { __ozviKnown: typeof Known }).__ozviKnown = Known;
