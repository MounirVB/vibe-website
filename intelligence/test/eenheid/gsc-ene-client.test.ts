/* ============================================================
   EENHEID — DEZE LAAG LEEST UIT DE ENE GSC-CLIENT (G-bb39b86f)
   ------------------------------------------------------------
   DE ANDERE HELFT VAN DEZELFDE EIGENSCHAP. `scripts/seo/analytics/test/
   int05-gsc-monitoring.test.mjs` meet dat de mjs-laag uit
   `src/analytics/gsc-client.ts` leest. Deze toets meet hetzelfde voor DEZE
   laag, en hij staat hier en niet daar om één gemeten reden:
   `src/analytics/gsc.ts` importeert `../kern/db.ts`, dat `pg` op
   RUNTIME binnenhaalt. Een toets in `scripts/` zou daarmee
   `intelligence/node_modules` nodig hebben en rood worden op een
   ontbrekende installatie in plaats van op een echte naad.

   WAT HIER WORDT GEMETEN, en het is telkens de EIGENSCHAP en nooit een
   vindplaats of een aantal:

     1 DE URL'S DIE DEZE LAAG WERKELIJK AANROEPT komen uit de client.
       Niet "het bestand importeert iets" — dat is met een ongebruikte
       import te halen — maar: het verzoek dat eruit gaat, is precies de
       URL die `sitesUrl()` en `queryUrl()` opleveren.
     2 HET JWT IS BYTE VOOR BYTE DAT VAN `maakJwt()`. Twee ondertekenaars
       met een andere koporde of een andere `aud` lopen hier uiteen.
     3 HET LICHAAM VAN DE TWEE VRAGEN IS ONVERANDERD. Vijf velden met
       `dataState: "final"` voor de detailoogst, drie zonder dimensies
       voor het propertytotaal. Zou de client het lichaam gaan bouwen,
       dan zou de eenmaking stil de vraag van deze uitgerolde dienst
       veranderen — en dat is wat zij niet mag.
     4 DE HOST VAN DEZE LAAG IS ONVERANDERD searchconsole.googleapis.com,
       en omzetten kan alleen met een variabele.

   GEEN NETWERK. `globalThis.fetch` wordt per toets vervangen en in een
   `finally` teruggezet; de client neemt `fetch` als standaard en niet als
   een op importmoment vastgelegde verwijzing, dus werkt dat.
   ============================================================ */

import { strict as assert } from "node:assert";
import { generateKeyPairSync } from "node:crypto";
import { describe, test } from "node:test";

import {
  GSC_BEREIK,
  gscHost,
  gscToken,
  haalPropertyTotaal,
  haalZoekvragen,
  ontdekProperties,
} from "../../src/analytics/gsc.ts";
import {
  GSC_HOSTEN,
  GSC_PROFIELEN,
  GSC_TOKEN_URL,
  maakJwt,
  queryUrl,
  sitesUrl,
} from "../../src/analytics/gsc-client.ts";

/** Een wegwerpsleutel, hier gemaakt en nergens bewaard. */
const PEM = generateKeyPairSync("rsa", { modulusLength: 2048 })
  .privateKey.export({ type: "pkcs8", format: "pem" })
  .toString();

type Gezien = { url: string; method: string; body: string; auth: string };

/**
 * Vervangt `fetch` voor de duur van één aanroep en geeft terug WAT eruit ging.
 *
 * GEEN GLOBALE VERVANGING DIE BLIJFT STAAN: `finally` zet hem terug, ook als
 * de aanroep gooit. Een testbestand dat `fetch` kapot achterlaat, maakt elk
 * volgend bestand in dezelfde runner onbetrouwbaar.
 */
async function metGestubteFetch<T>(
  antwoord: { status: number; lijf: unknown },
  doe: () => Promise<T>,
): Promise<{ uit: T | null; fout: unknown; gezien: Gezien[] }> {
  const gezien: Gezien[] = [];
  const echt = globalThis.fetch;
  globalThis.fetch = (async (url: unknown, opties: unknown) => {
    const o = (opties ?? {}) as {
      method?: string;
      body?: unknown;
      headers?: Record<string, string>;
    };
    gezien.push({
      url: String(url),
      method: o.method ?? "GET",
      body: o.body === undefined ? "" : String(o.body),
      auth: o.headers?.["authorization"] ?? "",
    });
    const tekst = JSON.stringify(antwoord.lijf);
    return {
      status: antwoord.status,
      ok: antwoord.status >= 200 && antwoord.status < 300,
      text: async () => tekst,
      json: async () => antwoord.lijf,
    };
  }) as unknown as typeof fetch;
  try {
    return { uit: await doe(), fout: null, gezien };
  } catch (e) {
    return { uit: null, fout: e, gezien };
  } finally {
    globalThis.fetch = echt;
  }
}

describe("deze laag leest uit de ene GSC-client", () => {
  test("1 · het JWT van gscToken() is byte voor byte dat van maakJwt()", async () => {
    const NU = 1_765_000_000;
    const toegang = {
      soort: "sleutel" as const,
      clientEmail: "dienst@voorbeeld.iam.gserviceaccount.com",
      privateKey: PEM,
      voorkeur: null,
      herkomst: "INTEL_GSC_PRIVATE_KEY" as const,
      toJSON: () => ({}),
    };
    const { uit, fout, gezien } = await metGestubteFetch(
      { status: 200, lijf: { access_token: "een-test-token" } },
      () => gscToken(toegang, NU),
    );
    assert.equal(fout, null, `gscToken() gooide: ${String(fout)}`);
    assert.equal(uit, "een-test-token");
    assert.equal(gezien.length, 1);
    assert.equal(gezien[0]?.url, GSC_TOKEN_URL, "deze laag draagt een eigen token-URL");

    const verwacht = maakJwt(
      { clientEmail: toegang.clientEmail, privateKey: PEM },
      { scope: GSC_BEREIK, nuSeconden: NU },
    );
    assert.equal(
      new URLSearchParams(gezien[0]?.body ?? "").get("assertion"),
      verwacht,
      "het verstuurde JWT wijkt af van dat van de ene client; dan ondertekent deze laag nog zelf",
    );
  });

  test("2 · sites.list gaat naar precies de URL die sitesUrl() oplevert", async () => {
    const { uit, gezien } = await metGestubteFetch(
      { status: 200, lijf: { siteEntry: [{ siteUrl: "sc-domain:vibeenergy.nl", permissionLevel: "siteOwner" }] } },
      () => ontdekProperties("test-token"),
    );
    assert.equal(uit?.soort, "ok");
    assert.equal(gezien[0]?.url, sitesUrl(GSC_HOSTEN.SEARCHCONSOLE));
    assert.equal(gezien[0]?.auth, "Bearer test-token");
  });

  test("3 · searchAnalytics gaat naar queryUrl() en het lichaam is ONVERANDERD", async () => {
    const { uit, gezien } = await metGestubteFetch(
      { status: 200, lijf: { rows: [] } },
      () => haalZoekvragen("test-token", "sc-domain:vibeenergy.nl", "2026-11-01", "2026-11-28"),
    );
    assert.equal(uit?.afgekapt, false);
    assert.equal(gezien[0]?.url, queryUrl(GSC_HOSTEN.SEARCHCONSOLE, "sc-domain:vibeenergy.nl"));
    assert.equal(gezien[0]?.method, "POST");
    /* DE VIJF VELDEN IN DEZELFDE ORDE. Dit is een BYTE-vergelijking en geen
       veldvergelijking, want juist de volgorde en de aan-/afwezigheid van
       `dataState` zijn wat de uitgerolde dienst vandaag verstuurt. */
    assert.equal(
      gezien[0]?.body,
      JSON.stringify({
        startDate: "2026-11-01",
        endDate: "2026-11-28",
        dimensions: ["date", "query", "page", "country", "device"],
        rowLimit: 25_000,
        dataState: "final",
      }),
    );
  });

  test("4 · het propertytotaal vraagt nog steeds GEEN dimensies", async () => {
    const { uit, gezien } = await metGestubteFetch(
      { status: 200, lijf: { rows: [{ clicks: 7, impressions: 99, ctr: 0.07, position: 12.5 }] } },
      () => haalPropertyTotaal("test-token", "sc-domain:vibeenergy.nl", "2026-11-01", "2026-11-28"),
    );
    assert.equal(uit?.kliks, 7);
    assert.equal(
      gezien[0]?.body,
      JSON.stringify({ startDate: "2026-11-01", endDate: "2026-11-28", dataState: "final" }),
    );
    assert.doesNotMatch(gezien[0]?.body ?? "", /dimensions/,
      "er gaat een dimensie mee in het propertytotaal; dan is dit geen propertytotaal meer");
  });

  test("5 · de host van DEZE laag is onveranderd, en omzetten vraagt een variabele", () => {
    assert.equal(gscHost({}).basis, GSC_HOSTEN.SEARCHCONSOLE);
    assert.equal(gscHost({}).herkomst, "PROFIEL_STANDAARD");
    /* DE ANDERE LAAG HOUDT EEN ANDERE HOST, en dat is de eis en geen restant:
       de twee horen bij twee standen van een externe configuratie. */
    assert.notEqual(GSC_PROFIELEN.intelligence.basis, GSC_PROFIELEN.scripts.basis);
    /* De eigen sleutel van de ANDERE laag mag deze laag niet verzetten. */
    assert.equal(
      gscHost({ [GSC_PROFIELEN.scripts.sleutel]: "https://elders.example/v3" }).basis,
      GSC_HOSTEN.SEARCHCONSOLE,
    );
    /* En met de eigen sleutel kan het wél — anders is "configureerbaar" een
       bewering in plaats van een eigenschap. */
    const om = gscHost({ [GSC_PROFIELEN.intelligence.sleutel]: "https://elders.example/v3" });
    assert.equal(om.basis, "https://elders.example/v3");
    assert.equal(om.herkomst, "EIGEN_VARIABELE");
  });

  test("6 · een omgezette host gaat ook werkelijk de deur uit", async () => {
    process.env[GSC_PROFIELEN.intelligence.sleutel] = "https://elders.example/v3";
    try {
      const { gezien } = await metGestubteFetch(
        { status: 200, lijf: { siteEntry: [] } },
        () => ontdekProperties("test-token"),
      );
      assert.equal(gezien[0]?.url, sitesUrl("https://elders.example/v3"),
        "de variabele staat gezet en het verzoek ging naar de oude host; dan wordt de "
        + "hostkeuze op importmoment vastgelegd in plaats van bij de aanroep");
    } finally {
      delete process.env[GSC_PROFIELEN.intelligence.sleutel];
    }
  });
});
