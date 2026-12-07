/* ============================================================================
   TOETS — EEN ONTBREKENDE POSITIE IS GEEN POSITIE 0 (GSC-IMPORTROUTE)
   ----------------------------------------------------------------------------
     node --test --import ./test/netwerk-uit.ts \
          test/eenheid/gsc-ontbrekende-positie.test.ts

   WAAROM DEZE BUNDEL BESTAAT. Bevinding 10 uit de onafhankelijke review van
   ronde 3 (softwarekwaliteit) stelde vast dat `intelligence/src/analytics/
   gsc.ts` een ontbrekende `position` als `0` opsloeg: "Dat is exact de
   nul-waar-niets-is-gemeten die scripts/seo/analytics/verzinselpoort.mjs
   elders verbiedt; die poort dekt de GSC-importroute niet."

   NUL IS IN EEN RANGORDE GEEN LEGE WAARDE MAAR DE BESTE UITSLAG. Twee
   gevolgen, en beide worden hier gemeten:

     1 het impressiegewogen gemiddelde van een sleutel wordt naar beneden
       getrokken door een rij die nooit een positie had;
     2 de nul-gebaseerde teller `(positie - 1) × impressies` wordt NEGATIEF,
       en die som telt in `intel.zoekvraag_per_vraag` mee over de hele groep.

   GEEN DATABASE NODIG. De drie functies die hier worden gemeten zijn puur:
   `rijenUitRespons` (de omzetting van de API-respons), `voegSamen` (de
   samenvoeging per databasesleutel) en `positieSomVan` (de teller). De
   HTTP-functies eromheen blijven buiten deze bundel.

   DE TWEE NIEUWE EXPORTS WORDEN DYNAMISCH GELEZEN, zodat een bundel die op
   de OUDE code draait per toets rood gaat met de reden erbij in plaats van
   in één keer op een ontbrekende export te stuklopen.
   ========================================================================== */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { voegSamen, meetConventie } from "../../src/analytics/gsc.ts";

const MODULE = "../../src/analytics/gsc.ts";

/* Een volledige rij; per toets wordt alleen afgeweken wat de toets meet. */
function rij(over: Record<string, unknown> = {}) {
  return {
    datum: "2026-11-02",
    zoekvraag: "netcongestie oplossen",
    paginaHost: "www.vibeenergy.nl",
    paginaPad: "/netcongestie-oplossen.html",
    land: "nld",
    apparaat: "DESKTOP",
    impressies: 10,
    kliks: 1,
    positie: 4,
    ...over,
  } as Parameters<typeof voegSamen>[0][number];
}

/* ========================================================================== */
describe("de omzetting van de API-respons laat een ontbrekende positie leeg", () => {
  test("een rij ZONDER position krijgt null en niet 0", async () => {
    const mod = (await import(MODULE)) as Record<string, unknown>;
    const rijenUitRespons = mod.rijenUitRespons as
      | ((r: readonly Record<string, unknown>[]) => { positie: number | null }[])
      | undefined;
    assert.ok(
      typeof rijenUitRespons === "function",
      "rijenUitRespons() bestaat niet: de omzetting van de API-respons zit nog in de "
        + "HTTP-functie en is daarmee niet te meten zonder netwerk",
    );
    const uit = rijenUitRespons([
      {
        keys: ["2026-11-02", "netcongestie", "https://www.vibeenergy.nl/a.html", "nld", "DESKTOP"],
        clicks: 1,
        impressions: 10,
        /* GEEN `position` — precies wat Google weglaat als hij er geen levert. */
      },
    ]);
    assert.equal(uit.length, 1, "de rij hoort gewoon mee te komen; alleen de positie mist");
    assert.equal(
      uit[0]!.positie,
      null,
      "een ontbrekende positie werd 0, en 0 leest in een rangorde als beter dan plek 1",
    );
  });

  test("een rij MET position houdt zijn waarde, ook als die 0 is", async () => {
    const mod = (await import(MODULE)) as Record<string, unknown>;
    const rijenUitRespons = mod.rijenUitRespons as
      | ((r: readonly Record<string, unknown>[]) => { positie: number | null }[])
      | undefined;
    assert.ok(typeof rijenUitRespons === "function", "rijenUitRespons() bestaat niet");
    const uit = rijenUitRespons([
      {
        keys: ["2026-11-02", "netcongestie", "https://www.vibeenergy.nl/a.html", "nld", "DESKTOP"],
        clicks: 1,
        impressions: 10,
        position: 0,
      },
    ]);
    /* EEN GELEVERDE 0 IS EEN METING. Dat is het signaal waaraan
       meetConventie() een nul-gebaseerde bron herkent, en dat signaal mag
       deze reparatie niet wegpoetsen. */
    assert.equal(uit[0]!.positie, 0, "een door Google GELEVERDE 0 is een waarneming");
  });
});

/* ========================================================================== */
describe("de samenvoeging weegt alleen gemeten posities", () => {
  test("een rij zonder positie trekt het gemiddelde van de sleutel niet naar beneden", () => {
    const uit = voegSamen([
      rij({ positie: null, impressies: 10, kliks: 1 }),
      rij({ positie: 4, impressies: 10, kliks: 1 }),
    ]);
    assert.equal(uit.length, 1, "beide rijen landen op dezelfde databasesleutel");
    assert.equal(
      uit[0]!.impressies,
      20,
      "de impressies van de positieloze rij zijn WEL gemeten en tellen gewoon op",
    );
    assert.equal(uit[0]!.kliks, 2, "en de kliks ook");
    assert.equal(
      uit[0]!.positie,
      4,
      "de positieloze rij mag niet als plek 0 meewegen; met de oude vorm kwam hier 2 uit",
    );
  });

  test("landen twee positieloze rijen op één sleutel, dan blijft de positie leeg", () => {
    const uit = voegSamen([
      rij({ positie: null, impressies: 10, kliks: 1 }),
      rij({ positie: null, impressies: 5, kliks: 0 }),
    ]);
    assert.equal(uit.length, 1);
    assert.equal(uit[0]!.impressies, 15);
    assert.equal(
      uit[0]!.positie,
      null,
      "er is niets gemeten, dus er is geen positie; met de oude vorm kwam hier 0 uit",
    );
  });

  test("een enkele rij zonder positie komt ongeschonden door", () => {
    const uit = voegSamen([rij({ positie: null })]);
    assert.equal(uit.length, 1);
    assert.equal(uit[0]!.positie, null);
    assert.equal(uit[0]!.impressies, 10);
  });

  test("de weging blijft orde-onafhankelijk met een positieloze rij erbij", () => {
    const a = [
      rij({ positie: null, impressies: 7, kliks: 0 }),
      rij({ positie: 2, impressies: 10, kliks: 1 }),
      rij({ positie: 12, impressies: 90, kliks: 3 }),
    ];
    const heen = voegSamen(a);
    const terug = voegSamen([...a].reverse());
    assert.equal(heen.length, 1);
    assert.equal(terug.length, 1);
    assert.equal(heen[0]!.impressies, terug[0]!.impressies);
    assert.equal(heen[0]!.kliks, terug[0]!.kliks);
    assert.equal(
      heen[0]!.positie,
      terug[0]!.positie,
      "dezelfde oogst in een andere volgorde hoort dezelfde rij te geven",
    );
    /* (2×10 + 12×90) / (10 + 90) = 1100/100 = 11. De zeven impressies zonder
       positie horen NIET in de noemer. */
    assert.equal(heen[0]!.positie, 11);
  });

  test("twee gemeten rijen wegen nog steeds impressiegewogen — de oude eigenschap blijft", () => {
    const uit = voegSamen([
      rij({ positie: 3, impressies: 100, kliks: 5 }),
      rij({ positie: 90, impressies: 1, kliks: 0 }),
    ]);
    assert.equal(uit.length, 1);
    assert.ok(
      Math.abs(uit[0]!.positie! - 3.861386) < 1e-5,
      `impressiegewogen hoort 3,8614 te zijn en niet 46,5; gemeten ${uit[0]!.positie}`,
    );
  });
});

/* ========================================================================== */
describe("de nul-gebaseerde teller wordt niet negatief van een leeg veld", () => {
  test("positieSomVan() geeft null zonder gemeten positie", async () => {
    const mod = (await import(MODULE)) as Record<string, unknown>;
    const positieSomVan = mod.positieSomVan as
      | ((p: number | null, i: number) => number | null)
      | undefined;
    assert.ok(
      typeof positieSomVan === "function",
      "positieSomVan() bestaat niet: de teller wordt nog inline als `(positie - 1) × "
        + "impressies` gerekend, en dat geeft bij een ontbrekende positie -1 × impressies",
    );
    assert.equal(
      positieSomVan(null, 100),
      null,
      "zonder positie is er geen teller; -100 zou het gemiddelde van de hele groep verschuiven",
    );
  });

  test("positieSomVan() rekent een gemeten positie om zoals de view hem terugleest", async () => {
    const mod = (await import(MODULE)) as Record<string, unknown>;
    const positieSomVan = mod.positieSomVan as
      | ((p: number | null, i: number) => number | null)
      | undefined;
    assert.ok(typeof positieSomVan === "function", "positieSomVan() bestaat niet");
    /* De view rekent sum(positie_som)/sum(impressies) + 1. Bij positie 3,0 en
       100 impressies: 200/100 + 1 = 3. */
    assert.equal(positieSomVan(3, 100), 200);
    /* EN EEN GELEVERDE 0 BLIJFT EEN METING, ook als de teller dan negatief is:
       dat is wat een nul-gebaseerde bron werkelijk zegt. */
    assert.equal(positieSomVan(0, 10), -10);
    assert.equal(positieSomVan(Number.NaN, 10), null, "NaN is geen meting");
  });
});

/* ========================================================================== */
describe("de conventiemeting verandert niet van karakter", () => {
  test("null en 0 meten beide geen conventie; een echte positie wel", () => {
    assert.equal(meetConventie([]), "onbekend", "zonder rijen is er niets gemeten");
    assert.equal(
      meetConventie([rij({ positie: null }) as never]),
      "onbekend",
      "een rij zonder positie zegt niets over de conventie van de bron",
    );
    assert.equal(meetConventie([rij({ positie: 0 }) as never]), "onbekend");
    assert.equal(meetConventie([rij({ positie: 3.4 }) as never]), "een_gebaseerd");
    assert.equal(
      meetConventie([rij({ positie: 3.4 }) as never, rij({ positie: 0.8 }) as never]),
      "nul_gebaseerd",
    );
    /* EN EEN POSITIELOZE RIJ MAG DE METING NIET BLOKKEREN. */
    assert.equal(
      meetConventie([rij({ positie: null }) as never, rij({ positie: 3.4 }) as never]),
      "een_gebaseerd",
    );
  });
});
