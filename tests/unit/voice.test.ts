import { describe, expect, it } from "vitest";
import { complete, describe as say, normalize, parseVoice, wordToNumber } from "../../src/live/voice";
import type { Player } from "../../src/types";

const squad: Player[] = [
  { id: "remo", name: "Remo H.", nr: 9, pos: "ST" },
  { id: "lorenzo", name: "Lorenzo S.", nr: 10, pos: "ZOM" },
  { id: "joey", name: "Joey C.", nr: 8, pos: "ZM" },
  { id: "aramis", name: "Aramis R.", nr: 17, pos: "RF" },
  { id: "benw", name: "Benjamin W.", nr: 5, pos: "IV" },
  { id: "benk", name: "Benjamin K.", nr: 11, pos: "LF" },
  { id: "paul", name: "Paul D.", nr: 3, pos: "LV" },
];
const field = ["remo", "lorenzo", "joey", "benw", "benk", "paul"];
const bench = ["aramis"];
const P = (t: string) => parseVoice(t, squad, field, bench);

describe("Sprachnachricht: Zahlen", () => {
  it("Zahlwörter und Ordnungszahlen", () => {
    expect(wordToNumber("dreiundzwanzigste")).toBe(23);
    expect(wordToNumber("neunzig")).toBe(90);
    expect(wordToNumber("fuenfundvierzigsten")).toBe(45);
    expect(normalize("In der 34. Minute, Tor für Remo!")).toEqual(["in", "der", "34", "minute", "tor", "fuer", "remo"]);
  });
});

describe("Sprachnachricht: Ereignisse", () => {
  it("Tor mit Vorlage und Torart", () => {
    const r = P("Tor Remo, Vorlage Lorenzo, Konter");
    expect(r.ev).toEqual({ t: "goal", who: "remo", ast: "lorenzo", kind: "konter" });
    expect(r.min).toBeNull();
    expect(complete(r.ev)).toBe(true);
  });
  it("Tor mit Minute in Worten und Nachspielzeit", () => {
    expect(P("Remo trifft in der dreiundzwanzigsten Minute").min).toBe("23");
    expect(P("Tor von Lorenzo Minute 90 plus 2").min).toBe("90+2");
    expect(P("Tor Joey 90+3").min).toBe("90+3");
  });
  it("Vorlage zuerst genannt", () => {
    expect(P("Vorlage von Joey, Tor durch Remo").ev).toMatchObject({ t: "goal", who: "remo", ast: "joey" });
  });
  it("Penalty hat keine Vorlage", () => {
    expect(P("Penalty verwandelt, Tor Remo").ev).toEqual({ t: "goal", who: "remo", ast: null, kind: "penalty" });
  });
  it("Rückennummer", () => {
    expect(P("Tor Nummer 10").ev).toMatchObject({ who: "lorenzo" });
    expect(P("Gelb für die Nummer 5").ev).toEqual({ t: "y", who: "benw" });
  });
  it("gleicher Vorname: Buchstabe oder Auswahl", () => {
    expect(P("Tor Benjamin K").ev).toMatchObject({ who: "benk" });
    const r = P("Tor Benjamin");
    expect(r.choices).toEqual([{ slot: "who", ids: ["benw", "benk"] }]);
    expect(complete(r.ev)).toBe(false);
  });
  it("leicht falsch erkannter Name", () => {
    expect(P("Tor Lorenso").ev).toMatchObject({ who: "lorenzo" });
  });
  it("Gegentor mit Torart und Minute", () => {
    const r = P("Gegentor nach Ecke, Minute 34");
    expect(r.ev).toEqual({ t: "ag", kind: "standard" });
    expect(r.min).toBe("34");
    expect(P("Der Gegner hat ein Tor geschossen, Freistoss").ev).toMatchObject({ t: "ag", kind: "standard" });
  });
  it("Wechsel in verschiedenen Formen", () => {
    expect(P("Wechsel: Joey raus, Aramis rein").ev).toEqual({ t: "sub", out: "joey", inn: "aramis" });
    expect(P("Aramis kommt für Joey").ev).toEqual({ t: "sub", out: "joey", inn: "aramis" });
    expect(P("Wechsel Aramis Joey").ev).toEqual({ t: "sub", out: "joey", inn: "aramis" });
  });
  it("Karten", () => {
    expect(P("Gelbe Karte Paul").ev).toEqual({ t: "y", who: "paul" });
    expect(P("Rot für Joey in der 80. Minute").ev).toEqual({ t: "r", who: "joey" });
    expect(P("Gelb-Rot Paul").ev).toEqual({ t: "y", who: "paul", second: true });
  });
  it("Eigentor", () => {
    expect(P("Eigentor vom Gegner").ev).toEqual({ t: "goal", who: null, og: true });
  });
  it("Nichts erkannt", () => {
    const r = P("schönes Wetter heute");
    expect(r.ev).toBeNull();
    expect(r.missing.length).toBe(1);
  });
  it("Beschreibung zur Kontrolle", () => {
    const name = (id: string) => squad.find(p => p.id === id)!.name;
    expect(say(P("Tor Remo, Vorlage Lorenzo, Konter").ev, name)).toBe("⚽ Tor Remo H. · Vorlage Lorenzo S. · Konter");
  });
});
