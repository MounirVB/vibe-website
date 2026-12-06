/* ============================================================================
   TOETSEN · DE API-WEG VAN DE SEARCH CONSOLE-IMPORTER (G-2ba3e154)
   ----------------------------------------------------------------------------
   HET GAT. *"Historische GSC-exports ontbreken: `gsc_inventaris` in
   data/seo/historische-urls.json staat op NOT_AVAILABLE met 0 URL's, waardoor
   de prioritering op commerciële zoekintentie niet op zoekdata kan rusten."*

   DE OUDE GROND WAS DAT ER GEEN TOEGANG WAS. Die is weerlegd:
   `data/infrastructuur/railway-productie.json` draagt onder `google_toegang`
   de meting van 5 december 2026 (token 200, sites 200, property
   `sc-domain:vibeenergy.nl` op siteFullUser), en op 6 december 2026 is die weg
   gebruikt — 414 rijen, 392 unieke URL's.

   WAT HIER WORDT GETOETST. Niet de API: die heeft een sleutel nodig en een
   toets hoort geen sleutel te hebben. Wat hier wordt getoetst is de LAAG die
   het antwoord van de API in het datacontract legt, met een `fetchImpl` die
   deze toets zelf meegeeft. Vier eigenschappen:

     1. NUL NETWERK. `fetchImpl` en `omgeving` komen van buiten; zonder dat is
        deze laag niet te toetsen en dus niet te vertrouwen.
     2. DE VORM VAN DE GELEENDE CLIENT WORDT WERKELIJK GELEZEN. Twee velden
        hebben in deze ronde een ronde gekost: `vraagToken()` geeft geen `ok`
        maar `heeft_token`, en `periode()` geeft `startDate`/`endDate` en niet
        `start`/`eind`. Beide staan hieronder als eigen toets, want beide
        faalden eerst STIL in de ene richting (HTTP 200 die als weigering las)
        en met een duidelijke fout in de andere ("startDate field is required").
     3. DE PROPERTY WORDT GEMETEN EN NIET AANGENOMEN. Meer dan één property en
        geen keuze: weigeren. Een property die niet in de lijst staat: weigeren
        MET de lijst erbij.
     4. ER KOMT GEEN SLEUTELWAARDE IN DE UITKOMST. §18.

   GEEN AANTAL GEPIND. De rijen in deze toets worden hier gebouwd; het echte
   aantal (392) staat in het datacontract en niet in een assertie.
   ========================================================================== */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateKeyPairSync } from 'node:crypto';

import { haalViaApi, API_DAGEN_STANDAARD, GEEN_REDEN } from '../gsc-import.mjs';

/* ============================================================================
   DE SLEUTEL WORDT HIER GEMAAKT EN NERGENS GELEZEN
   ----------------------------------------------------------------------------
   DIT IS GEEN SECRET EN HET MAG DAT OOK NIET ZIJN. `vraagToken()` ONDERTEKENT
   het JWT vóór het verzoek — dat is de hele reden dat de ondertekening in die
   client staat — dus een tekenreeks die geen sleutel is, laat deze toets hard
   falen met `ERR_OSSL_UNSUPPORTED` in plaats van de laag te meten. Dat is in
   deze ronde gemeten: met `private_key: 'GEEN-SLEUTEL-IN-EEN-TOETS'` faalden
   acht toetsen op de ondertekening en geen enkele op het gedrag.

   Een WEGWERPpaar, elke run opnieuw gegenereerd, hoort bij geen enkel account
   en opent niets. Een echte dienstaccountsleutel in een toetsbestand zou §18
   schenden; dit is er juist de tegenhanger van. */
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });

const SLEUTEL = {
  client_email: 'toets@voorbeeld-project.iam.gserviceaccount.com',
  project_id: 'voorbeeld-project',
  private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
};

const omgevingMet = (over = {}) => ({
  INTEL_GCS_SLEUTEL: JSON.stringify(SLEUTEL),
  ...over,
});

/**
 * Een `fetch` die de drie aanroepen van deze laag onderschept.
 *
 * Hij LOGT wat er gevraagd is, zodat de toetsen de verzoeken kunnen nalezen in
 * plaats van de uitkomst te moeten vertrouwen.
 */
function nepFetch({
  tokenStatus = 200, heeftToken = true, sitesStatus = 200,
  properties = [{ siteUrl: 'sc-domain:voorbeeld.nl', permissionLevel: 'siteFullUser' }],
  paginas = [[]], queryStatus = 200, queryFout = null,
} = {}) {
  const gezien = [];
  let vraag = 0;
  const impl = async (url, opties = {}) => {
    gezien.push({ url: String(url), lijf: opties.body ? String(opties.body) : null, koppen: opties.headers || {} });
    if (String(url).includes('oauth2.googleapis.com/token')) {
      return {
        status: tokenStatus,
        json: async () => (heeftToken
          ? { access_token: 'TOKEN-UIT-DE-NEPFETCH', expires_in: 3600 }
          : { error: 'invalid_grant', error_description: 'de toets zet dit zo' }),
      };
    }
    if (String(url).endsWith('/sites')) {
      return {
        status: sitesStatus,
        json: async () => (sitesStatus === 200
          ? { siteEntry: properties }
          : { error: { message: 'geen recht' } }),
      };
    }
    if (String(url).includes('searchAnalytics/query')) {
      const rijen = paginas[Math.min(vraag, paginas.length - 1)] || [];
      vraag += 1;
      return {
        status: queryStatus,
        json: async () => (queryStatus === 200
          ? { rows: rijen, responseAggregationType: 'byPage' }
          : { error: { message: queryFout || 'weigering' } }),
      };
    }
    throw new Error(`de toets verwachtte deze URL niet: ${url}`);
  };
  impl.gezien = gezien;
  return impl;
}

const rij = (pagina, over = {}) => ({
  keys: [pagina], clicks: 0, impressions: 4, ctr: 0, position: 8.75, ...over,
});

describe('de API-weg levert dezelfde rijvorm als een CSV', () => {
  test('een geslaagde opvraging geeft genormaliseerde URL\'s met hun zoekprestatie', async () => {
    const fetchImpl = nepFetch({
      paginas: [[rij('https://www.vibeenergy.nl/netcongestie.html', { clicks: 3, impressions: 120, ctr: 0.025, position: 4.5 })]],
    });
    const uit = await haalViaApi({ omgeving: omgevingMet({ INTEL_GSC_SITE_URL: 'sc-domain:voorbeeld.nl' }), fetchImpl });
    assert.equal(uit.ok, true, uit.weigering);
    assert.equal(uit.api, true);
    assert.equal(uit.profiel, 'api-prestaties');
    assert.equal(uit.urls.length, 1);
    const [r] = uit.urls;
    assert.equal(r.klikken, 3);
    assert.equal(r.vertoningen, 120);
    assert.equal(r.positie, 4.5);
    /* GEEN VERZONNEN INDEXERINGSREDEN. */
    assert.equal(r.reden, GEEN_REDEN);
    assert.equal(r.staat, 'ONBEKEND');
    assert.equal(r.laatst_gecrawld, 'ONBEKEND');
    assert.equal(r.bronprofiel, 'api-prestaties');
    /* ALLE VELDEN DIE EEN CSV-RIJ OOK HEEFT. Zonder deze gelijkheid lopen de
       twee ingangen uiteen zodra iemand één van de twee uitbreidt. */
    for (const veld of [
      'url', 'ruwe_url', 'pad', 'query', 'buiten_hoofdhost', 'had_afsluitende_streep',
      'had_html_extensie', 'reden', 'staat', 'laatst_gecrawld', 'klikken', 'vertoningen',
      'ctr', 'positie', 'bronbestand', 'bronprofiel',
    ]) {
      assert.ok(Object.hasOwn(r, veld), `de API-rij mist het veld ${veld}`);
    }
  });

  test('dubbele URL\'s na normalisatie worden geteld en niet twee keer opgenomen', async () => {
    const fetchImpl = nepFetch({
      paginas: [[
        rij('https://www.vibeenergy.nl/netcongestie.html'),
        rij('https://vibeenergy.nl/netcongestie.html'),
      ]],
    });
    const uit = await haalViaApi({ omgeving: omgevingMet(), fetchImpl });
    assert.equal(uit.ok, true, uit.weigering);
    assert.equal(uit.rijen_in_bestand, 2);
    assert.equal(uit.urls.length + uit.dubbel + uit.geweigerd.length, 2);
  });

  test('een onleesbare sleutel in een rij wordt geweigerd en niet geraden', async () => {
    const fetchImpl = nepFetch({ paginas: [[{ keys: ['geen-url'], clicks: 0, impressions: 1, ctr: 0, position: 1 }]] });
    const uit = await haalViaApi({ omgeving: omgevingMet(), fetchImpl });
    /* GEEN LEESBARE URL IS GEEN UITKOMST: de laag hoort te weigeren in plaats
       van een lege inventaris te leveren. Dat is dezelfde regel als het derde
       slot in `leesExport()`. */
    assert.equal(uit.urls.length, 0);
    assert.equal(uit.geweigerd.length, 1);
  });
});

describe('de vorm van de geleende client wordt werkelijk gelezen', () => {
  test('een token-uitgifte ZONDER token weigert, en een MET token gaat door', async () => {
    const zonder = await haalViaApi({ omgeving: omgevingMet(), fetchImpl: nepFetch({ heeftToken: false }) });
    assert.equal(zonder.ok, false);
    assert.match(zonder.weigering, /geen token/);

    const met = await haalViaApi({ omgeving: omgevingMet(), fetchImpl: nepFetch({}) });
    assert.equal(met.ok, true, met.weigering);
  });

  test('een geslaagde uitgifte (HTTP 200) mag NIET als weigering lezen', async () => {
    /* DE GEMETEN VAL. `vraagToken()` geeft `{status, token, heeft_token, fout}`
       en geen `ok`; de eerste versie van deze laag las `tk.ok` en meldde
       "de token-uitgifte weigerde: HTTP 200". Deze toets is daar het anker
       voor: een 200 mét token moet door. */
    const uit = await haalViaApi({
      omgeving: omgevingMet(), fetchImpl: nepFetch({ tokenStatus: 200, heeftToken: true }),
    });
    assert.equal(uit.ok, true, uit.weigering);
  });

  test('de periode gaat als startDate en endDate naar de API', async () => {
    const fetchImpl = nepFetch({});
    const uit = await haalViaApi({ omgeving: omgevingMet(), fetchImpl, dagen: 30 });
    assert.equal(uit.ok, true, uit.weigering);
    const vraag = fetchImpl.gezien.find((g) => g.url.includes('searchAnalytics/query'));
    const lijf = JSON.parse(vraag.lijf);
    /* DE TWEEDE GEMETEN VAL: `periode()` geeft startDate/endDate. Met
       start/eind gaf de API "startDate field is required." */
    assert.match(lijf.startDate, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(lijf.endDate, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(lijf.startDate < lijf.endDate);
    assert.deepEqual(lijf.dimensions, ['page']);
    assert.equal(uit.api_herkomst.periode.dagen, 30);
    assert.equal(uit.api_herkomst.periode.start, lijf.startDate);
    assert.equal(uit.api_herkomst.periode.eind, lijf.endDate);
  });

  test('de standaardperiode is ruim, want een korte periode levert een kleinere inventaris', async () => {
    assert.ok(API_DAGEN_STANDAARD >= 400,
      'Search Console bewaart ongeveer 16 maanden; een kortere standaard krimpt de inventaris');
  });
});

describe('de property wordt gemeten en niet aangenomen', () => {
  test('één property en geen keuze: die ene', async () => {
    const uit = await haalViaApi({ omgeving: omgevingMet(), fetchImpl: nepFetch({}) });
    assert.equal(uit.ok, true, uit.weigering);
    assert.equal(uit.api_herkomst.property, 'sc-domain:voorbeeld.nl');
  });

  test('meer dan één property en geen keuze: weigeren MET de lijst erbij', async () => {
    const uit = await haalViaApi({
      omgeving: omgevingMet(),
      fetchImpl: nepFetch({
        properties: [
          { siteUrl: 'sc-domain:een.nl', permissionLevel: 'siteFullUser' },
          { siteUrl: 'sc-domain:twee.nl', permissionLevel: 'siteOwner' },
        ],
      }),
    });
    assert.equal(uit.ok, false);
    assert.match(uit.weigering, /sc-domain:een\.nl/);
    assert.match(uit.weigering, /sc-domain:twee\.nl/);
  });

  test('een gevraagde property die er niet is: weigeren en niet terugvallen', async () => {
    const uit = await haalViaApi({
      omgeving: omgevingMet({ INTEL_GSC_SITE_URL: 'sc-domain:bestaat-niet.nl' }),
      fetchImpl: nepFetch({}),
    });
    assert.equal(uit.ok, false);
    assert.match(uit.weigering, /bestaat-niet\.nl/);
    assert.match(uit.weigering, /sc-domain:voorbeeld\.nl/);
  });

  test('zonder sleutel in de omgeving wordt er niets opgehaald', async () => {
    const fetchImpl = nepFetch({});
    const uit = await haalViaApi({ omgeving: {}, fetchImpl });
    assert.equal(uit.ok, false);
    assert.match(uit.weigering, /INTEL_GCS_SLEUTEL/);
    assert.equal(fetchImpl.gezien.length, 0, 'er is een verzoek gedaan zonder sleutel');
  });
});

describe('er komt geen sleutelwaarde in de uitkomst', () => {
  test('de uitkomst draagt het project en het domein, en nergens de sleutel', async () => {
    const uit = await haalViaApi({ omgeving: omgevingMet(), fetchImpl: nepFetch({}) });
    assert.equal(uit.ok, true, uit.weigering);
    const plat = JSON.stringify(uit);
    assert.equal(plat.includes(SLEUTEL.private_key), false, 'de sleutelwaarde staat in de uitkomst');
    assert.equal(plat.includes('TOKEN-UIT-DE-NEPFETCH'), false, 'het token staat in de uitkomst');
    assert.ok(uit.api_herkomst.dienstaccount_domein, 'het dienstaccountdomein hoort er wel in');
  });
});

describe('het datacontract draagt de uitkomst van de echte opvraging', () => {
  test('gsc_inventaris staat niet meer op NOT_AVAILABLE en noemt zijn bron', () => {
    const d = JSON.parse(readFileSync(new URL('../../../data/seo/historische-urls.json', import.meta.url), 'utf8'));
    const inv = d.gsc_inventaris;
    assert.notEqual(inv._status, 'NOT_AVAILABLE');
    assert.ok(inv.aantal_urls > 0, 'de inventaris is leeg');
    assert.ok(Array.isArray(inv.urls) && inv.urls.length === inv.aantal_urls);
    /* DE HERKOMST MOET ERBIJ STAAN. Een inventaris zonder herkomst is niet te
       weerspreken, en dat is precies wat deze ronde heeft gerepareerd. */
    assert.ok(inv.bron, 'de inventaris noemt zijn bron niet');
    if (String(inv.bron).includes('API')) {
      assert.ok(inv.api_herkomst?.property, 'de API-herkomst noemt geen property');
      assert.ok(inv.wat_dit_niet_is, 'er staat niet bij WAT deze inventaris niet is');
      assert.match(inv.wat_dit_niet_is, /dekkingsrapportage/);
    }
    /* EN DE OUDE GROND MAG NIET BLIJVEN STAAN. Zij zei dat er geen toegang en
       geen client was; beide bestaan. */
    assert.notEqual(d.dekking.gsc_api, 'NOT_AVAILABLE');
    console.log(`      ${inv.aantal_urls} URL's · bron ${inv.bron} · afgekapt ${inv.afgekapt} `
      + `· label ${inv.telling_label}`);
  });

  test('elke URL in de inventaris draagt een genormaliseerd pad', () => {
    const d = JSON.parse(readFileSync(new URL('../../../data/seo/historische-urls.json', import.meta.url), 'utf8'));
    const fout = (d.gsc_inventaris.urls || []).filter((r) => typeof r.pad !== 'string' || !r.pad.startsWith('/'));
    assert.deepEqual(fout.map((r) => r.url), []);
  });
});
