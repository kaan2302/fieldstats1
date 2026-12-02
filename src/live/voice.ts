// Sprachnachricht → Live-Ereignis. Reine Regeln, keine KI: erkennt Ereignis, Spieler (Vorname, Buchstabe,
// Rückennummer), Vorlage, Wechsel, Karten, Torart und Minute. Getestet in tests/unit/voice.test.ts.
import type { GoalKind, LiveEvent, Player } from "../types";
import { norm } from "../util";

export type VoiceEvent = Omit<LiveEvent, "id" | "min">;
export type Slot = "who" | "ast" | "out" | "inn";

export interface VoiceResult {
  /** Erkanntes Ereignis (unvollständig möglich) */
  ev: VoiceEvent | null;
  /** Gesagte Minute, sonst null (dann Live-Uhr) */
  min: string | null;
  /** Zweideutige Spieler: Auswahl anbieten */
  choices: { slot: Slot; ids: string[] }[];
  /** Was noch fehlt, in Worten */
  missing: string[];
}

// ---------- Zahlwörter ----------

const UNITS: Record<string, number> = {
  null: 0,
  ein: 1,
  eins: 1,
  eine: 1,
  einer: 1,
  zwei: 2,
  zwo: 2,
  drei: 3,
  vier: 4,
  fuenf: 5,
  funf: 5,
  sechs: 6,
  sieben: 7,
  acht: 8,
  neun: 9,
  zehn: 10,
  elf: 11,
  zwoelf: 12,
  zwolf: 12,
  dreizehn: 13,
  vierzehn: 14,
  fuenfzehn: 15,
  funfzehn: 15,
  sechzehn: 16,
  siebzehn: 17,
  achtzehn: 18,
  neunzehn: 19,
};
const TENS: Record<string, number> = {
  zwanzig: 20,
  dreissig: 30,
  dreisig: 30,
  vierzig: 40,
  fuenfzig: 50,
  funfzig: 50,
  sechzig: 60,
  siebzig: 70,
  achtzig: 80,
  neunzig: 90,
  hundert: 100,
};

/** «dreiundzwanzigste» → 23, «neunzig» → 90; sonst null. */
export function wordToNumber(w: string): number | null {
  const s = w.replace(/(sten|ste|ster|stes|ten|te|ter|tes)$/, "").replace(/^(ersten?|erste)$/, "eins");
  if (s === "ers" || s === "er") return 1;
  if (s in UNITS) return UNITS[s];
  if (s in TENS) return TENS[s];
  const m = s.match(/^([a-z]+?)und([a-z]+)$/);
  if (m && m[1] in UNITS && m[2] in TENS) return UNITS[m[1]] + TENS[m[2]];
  if (w === "dritte" || w === "dritten") return 3;
  if (w === "siebte" || w === "siebten") return 7;
  return null;
}

/** Text vereinfachen: klein, ohne Umlaut-Punkte, Satzzeichen weg, Zahlwörter → Ziffern. */
export function normalize(text: string): string[] {
  const t = norm(
    text
      .replace(/ß/g, "ss")
      .replace(/\+/g, " plus ")
      .replace(/gelb\s*-\s*rot/gi, "gelbrot"),
  )
    .replace(/(\d)\.(?=\s|$)/g, "$1")
    .replace(/[^a-z0-9#\s]/g, " ")
    .replace(/(\d+)(sten|ste|ter|te|ten)\b/g, "$1");
  return t
    .split(/\s+/)
    .filter(Boolean)
    .map(w => (w === "fur" ? "fuer" : w))
    .reduce<string[]>(
      (a, w) => (w === "rot" && a[a.length - 1] === "gelb" ? ((a[a.length - 1] = "gelbrot"), a) : (a.push(w), a)),
      [],
    )
    .map(w => {
      const n = /\d/.test(w) ? null : wordToNumber(w);
      return n != null && !["eine", "einer", "ein"].includes(w) ? String(n) : w;
    });
}

// ---------- Spieler ----------

const lev = (a: string, b: string): number => {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
};

const first = (p: Player) => norm(p.name.split(/\s+/)[0] || "");
const initial = (p: Player) => norm((p.name.split(/\s+/)[1] || "").charAt(0));

/** Wörter, die nie ein Spielername sind. */
const STOP = new Set(
  "tor tore goal treffer gegentor gegner vorlage assist pass wechsel raus rein fuer gelb rot gelbe rote karte minute nummer nr der die das den dem von vom und mit nach in auf hat ist trifft getroffen penalty elfmeter konter ecke freistoss standard plus spiel aus eigentor kommt geht".split(
    " ",
  ),
);

interface Mention {
  at: number;
  ids: string[];
}

/** Spieler im Text finden: Rückennummer («Nummer 9»), Vorname (auch leicht falsch erkannt), optional mit Buchstabe. */
function mentions(words: string[], squad: Player[]): Mention[] {
  const out: Mention[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if ((w === "nummer" || w === "nr" || w === "#") && /^\d{1,2}$/.test(words[i + 1] || "")) {
      const ps = squad.filter(p => String(p.nr ?? "") === words[i + 1]);
      if (ps.length) out.push({ at: i, ids: ps.map(p => p.id) });
      i++;
      continue;
    }
    const hm = w.match(/^#(\d{1,2})$/);
    if (hm) {
      const ps = squad.filter(p => String(p.nr ?? "") === hm[1]);
      if (ps.length) out.push({ at: i, ids: ps.map(p => p.id) });
      continue;
    }
    if (w.length < 3 || STOP.has(w) || /\d/.test(w)) continue;
    let ps = squad.filter(p => first(p) === w);
    if (!ps.length && w.length >= 5) ps = squad.filter(p => lev(first(p), w) <= 1);
    if (!ps.length) continue;
    // Buchstabe danach («Remo H» / «Remo Hu»)
    const nx = words[i + 1] || "";
    if (ps.length > 1 && nx.length <= 2 && /^[a-z]+$/.test(nx)) {
      const narrowed = ps.filter(p => initial(p) === nx.charAt(0));
      if (narrowed.length) {
        ps = narrowed;
        i++;
      }
    }
    out.push({ at: i, ids: ps.map(p => p.id) });
  }
  return out;
}

// ---------- Ereignis ----------

const has = (words: string[], ...keys: string[]) => keys.some(k => words.includes(k));
const phrase = (words: string[], re: RegExp) => re.test(" " + words.join(" ") + " ");

function kindOfWords(words: string[]): GoalKind | undefined {
  if (has(words, "penalty", "penalti", "elfmeter", "elfer", "strafstoss")) return "penalty";
  if (has(words, "konter", "gegenangriff", "konterangriff")) return "konter";
  if (has(words, "ecke", "eckball", "corner", "freistoss", "standard", "einwurf", "standardsituation"))
    return "standard";
  if (phrase(words, / aus dem spiel /) || has(words, "spielzug", "kombination")) return "spiel";
  return undefined;
}

function minuteOf(words: string[]): { min: string | null; used: Set<number> } {
  const used = new Set<number>();
  const num = (i: number) => (/^\d{1,3}$/.test(words[i] || "") ? words[i] : null);
  const plus = (i: number) => (words[i] === "plus" && num(i + 1) ? (used.add(i).add(i + 1), "+" + words[i + 1]) : "");
  for (let i = 0; i < words.length; i++) {
    // «Minute 34», «Minute 90 plus 2»
    if (words[i] === "minute" && num(i + 1)) {
      used.add(i).add(i + 1);
      return { min: words[i + 1] + plus(i + 2), used };
    }
    // «34 Minute», «in der 34», «90 plus 2»
    if (num(i) && (words[i + 1] === "minute" || (words[i - 1] === "der" && words[i - 2] === "in"))) {
      used.add(i);
      if (words[i + 1] === "minute") used.add(i + 1);
      return { min: words[i] + plus(i + 1), used };
    }
    if (num(i) && words[i + 1] === "plus" && num(i + 2) && +words[i] >= 45) {
      used.add(i);
      return { min: words[i] + plus(i + 1), used };
    }
  }
  return { min: null, used };
}

/**
 * Sprachnachricht auswerten.
 * @param field Spieler auf dem Platz, @param bench Spieler auf der Bank (für Wechsel und Zuordnung)
 */
export function parseVoice(text: string, squad: Player[], field: string[] = [], bench: string[] = []): VoiceResult {
  const words = normalize(text);
  const { min } = minuteOf(words);
  const kind = kindOfWords(words);
  const ms = mentions(words, squad);
  const res: VoiceResult = { ev: null, min, choices: [], missing: [] };
  const onField = (ids: string[]) => (field.length ? ids.filter(id => field.includes(id)) : ids);
  const onBench = (ids: string[]) => (bench.length ? ids.filter(id => bench.includes(id)) : ids);
  /** Eindeutigen Spieler wählen, bevorzugt aus `prefer`; sonst Auswahl anbieten. */
  const pick = (slot: Slot, m: Mention | undefined, prefer: (ids: string[]) => string[]): string | null => {
    if (!m) return null;
    const p = prefer(m.ids);
    const ids = p.length ? p : m.ids;
    if (ids.length === 1) return ids[0];
    res.choices.push({ slot, ids });
    return null;
  };

  const isRed = has(words, "rot", "rote", "roten", "platzverweis", "gelbrot", "gelbrote");
  const isYellow = has(words, "gelb", "gelbe", "gelben", "verwarnung", "verwarnt");
  const isSub = has(
    words,
    "wechsel",
    "raus",
    "rein",
    "eingewechselt",
    "ausgewechselt",
    "kommt",
    "auswechslung",
    "einwechslung",
  );
  const isAg =
    has(words, "gegentor", "gegentreffer") ||
    phrase(words, / gegner (hat )?(ein |das )?(tor|getroffen|trifft) /) ||
    phrase(words, / tor (fuer|vom|von) (den |dem )?gegner /);
  const isGoal = has(words, "tor", "goal", "treffer", "trifft", "getroffen", "eigentor", "versenkt");

  if (isSub && !isAg) {
    // «Joey raus, Aramis rein» / «Aramis für Joey» / «Aramis kommt für Joey»
    let inn: Mention | undefined, out: Mention | undefined;
    const ri = words.indexOf("raus"),
      ei = Math.max(words.indexOf("rein"), words.indexOf("eingewechselt"));
    const before = (idx: number) => [...ms].reverse().find(m => m.at < idx);
    if (ri >= 0) out = before(ri);
    if (ei >= 0) inn = before(ei);
    const fi = words.indexOf("fuer");
    if ((!inn || !out) && fi >= 0) {
      inn = inn ?? before(fi);
      out = out ?? ms.find(m => m.at > fi);
    }
    if ((!inn || !out) && ms.length >= 2) {
      // Ohne Schlüsselwörter: wer auf dem Platz steht, geht raus
      const [a, b] = ms;
      const aField = onField(a.ids).length > 0;
      [out, inn] = aField ? [a, b] : [b, a];
    }
    const o = pick("out", out, onField),
      n = pick("inn", inn, onBench);
    res.ev = { t: "sub", ...(o ? { out: o } : {}), ...(n ? { inn: n } : {}) };
    if (!out) res.missing.push("wer geht raus");
    if (!inn) res.missing.push("wer kommt rein");
    return res;
  }

  if ((isRed || isYellow) && !isGoal) {
    const who = pick("who", ms[0], onField);
    res.ev = { t: isRed && !has(words, "gelbrot", "gelbrote") ? "r" : "y", ...(who ? { who } : {}) };
    if (has(words, "gelbrot", "gelbrote")) res.ev = { t: "y", ...(who ? { who } : {}), second: true };
    if (!ms[0]) res.missing.push("für wen");
    return res;
  }

  if (isAg) {
    const name = words
      .slice(words.findIndex(w => w === "von" || w === "durch") + 1)
      .find(w => !STOP.has(w) && !/\d/.test(w) && w.length > 2);
    const hasVon = words.includes("von") || words.includes("durch");
    res.ev = {
      t: "ag",
      ...(kind ? { kind } : {}),
      ...(hasVon && name ? { name: name.charAt(0).toUpperCase() + name.slice(1) } : {}),
    };
    return res;
  }

  if (isGoal) {
    if (has(words, "eigentor")) {
      // «Eigentor von Paul» = Gegentor; «Eigentor Gegner» = unser Tor
      if (ms.length) {
        res.ev = { t: "ag", kind: kind ?? undefined, name: "Eigentor" };
        if (!kind) delete res.ev.kind;
        return res;
      }
      res.ev = { t: "goal", who: null, og: true };
      return res;
    }
    const ai = words.findIndex(
      w => w === "vorlage" || w === "assist" || w === "pass" || w === "aufgelegt" || w === "flanke",
    );
    let astM: Mention | undefined, whoM: Mention | undefined;
    if (ai >= 0) {
      astM = ms.find(m => m.at > ai) ?? [...ms].reverse().find(m => m.at < ai && m !== ms[0]);
      whoM = ms.find(m => m !== astM);
    } else whoM = ms[0];
    const who = pick("who", whoM, onField),
      ast = pick("ast", astM, onField);
    res.ev = {
      t: "goal",
      ...(who ? { who } : {}),
      ast: kind === "penalty" ? null : ast,
      ...(kind ? { kind } : {}),
    };
    if (!whoM) res.missing.push("Torschütze");
    return res;
  }

  res.missing.push("Ereignis (Tor, Gegentor, Wechsel, Gelb, Rot)");
  return res;
}

/** Kurzbeschreibung für die Kontrolle vor dem Speichern. */
export function describe(ev: VoiceEvent | null, name: (id: string) => string): string {
  if (!ev) return "Nichts erkannt";
  const k = ev.kind
    ? ` · ${{ standard: "Standard", penalty: "Penalty", konter: "Konter", spiel: "Aus dem Spiel" }[ev.kind]}`
    : "";
  switch (ev.t) {
    case "goal":
      return ev.og
        ? "⚽ Tor · Eigentor Gegner"
        : `⚽ Tor ${ev.who ? name(ev.who) : "?"}${ev.ast ? ` · Vorlage ${name(ev.ast)}` : ""}${k}`;
    case "ag":
      return `🥅 Gegentor${ev.name ? ` · ${ev.name}` : ""}${k}`;
    case "sub":
      return `🔁 ${ev.out ? name(ev.out) : "?"} raus · ${ev.inn ? name(ev.inn) : "?"} rein`;
    case "y":
      return `${ev.second ? "🟨🟥 Gelb-Rot" : "🟨 Gelb"} ${ev.who ? name(ev.who) : "?"}`;
    case "r":
      return `🟥 Rot ${ev.who ? name(ev.who) : "?"}`;
  }
}

/** Vollständig genug zum Speichern? */
export const complete = (ev: VoiceEvent | null): boolean =>
  !!ev &&
  (ev.t === "ag" ||
    (ev.t === "goal" && (!!ev.who || !!ev.og)) ||
    (ev.t === "sub" && !!ev.out && !!ev.inn) ||
    ((ev.t === "y" || ev.t === "r") && !!ev.who));
