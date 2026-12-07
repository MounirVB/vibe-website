/* ============================================================================
   TOETSEN · DE NAAD NAAR DE ENGINE, EN WAT ZIJ WERKELIJK KOST
   ----------------------------------------------------------------------------
   NAAD 2 in index.mjs beschreef een inhaakpunt met de belofte "NUL externe
   verzoeken per rapportage". Een controleur rekende dat na en vond twee
   gaten, en beide zijn echt:

     1. HET INHAAKPUNT LAG TE LAAG. De naad wees naar de regel waar
        `vulGebiedsaggregatie()` wordt aangeroepen (engine.mjs), maar de regel
        daarvóór haalt de gemeentegrens op bij CBS Gebiedsindelingen. Wie het
        profiel daar leest, slaat de telling over en de grens niet.
     2. ER WAS GEEN ENTITEIT. De naad schreef `lees(gebiedsentiteit)` terwijl
        er op die plek alleen een gemeentecode in scope is; en `padVan()` eist
        soort, identificatie ÉN jaargang, want de profielen heten
        `GM0202@2026.json`.

   Deze toetsen houden de GECORRIGEERDE naad vast: zij draaien hem letterlijk na
   (entiteit bouwen, bewaren, lezen, projecteren) en zij meten wat de grensstap
   kost, zodat het getal in de naadtekst niet uit de lucht kan komen.

   Geen netwerk: de adapter heeft een eigen injectiepunt en dat wordt hier
   gebruikt om de VERZOEKEN TE TELLEN zonder er één te doen.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { gebied as cbsGebied, _zetHaalVoorTests as _zetCbsHaal } from '../../adapters/cbs-gebiedsindelingen.mjs';
import { maakGebied } from '../../gebieden/entiteiten.mjs';
import { naarStatcode } from '../../gebieden/stelsels.mjs';
import { maakGebiedsprofiel, voorRapportage } from '../profiel.mjs';
import { bewaar, lees } from '../opslag.mjs';
import { STATUS } from '../../bronnen.mjs';

const LAAG = join(dirname(fileURLToPath(import.meta.url)), '..');

/* ───────────────────────── 1 · DE NAAD IS UITVOERBAAR ───────────────────── */
test('de naad draait na: code → entiteit → profiel → feit', () => {
  /* Dit is precies wat de engine op die plek in de hand heeft: de gemeentecode
     zoals de PDOK Locatieserver hem levert, vier cijfers. */
  const gemeentecode = '0202';
  const jaar = 2026;

  const vertaald = naarStatcode(gemeentecode, { soort: 'gemeente' });
  assert.equal(vertaald.ok, true, vertaald.waarom);
  assert.equal(vertaald.statcode, 'GM0202');

  const ent = maakGebied({
    soort: 'gemeente', identificatie: vertaald.statcode, naam: 'Arnhem', jaargang: jaar,
  });
  assert.equal(ent.ok, true, ent.waarom);

  const wortel = mkdtempSync(join(tmpdir(), 'vibe-naad-'));
  const gebouwd = maakGebiedsprofiel({
    gebied: ent.gebied,
    metingen: { panden_totaal: { waarde: 93276, route: 'bag_wfs_telling', methode: 'hits' } },
    peildatum: '2026-11-30',
  });
  assert.equal(gebouwd.ok, true);
  const bewaard = bewaar(gebouwd.profiel, { wortel, nu: '2026-11-30T00:00:00.000Z' });
  assert.equal(bewaard.ok, true);
  /* DE JAARGANG ZIT IN DE BESTANDSNAAM. Zonder jaargang in de entiteit wijst
     `lees()` naar `GM0202.json` en dat bestand bestaat niet — de naad zou dan
     stil 'geen profiel' melden en alsnog de bron bevragen. */
  assert.equal(bewaard.pad, join(wortel, 'gemeente', 'GM0202@2026.json'));

  const uit = lees(ent.gebied, { wortel });
  assert.equal(uit.ok, true, uit.waarom);
  const feit = voorRapportage(uit.profiel);
  assert.equal(feit.status, STATUS.GEMETEN);
  assert.equal(feit.waarde.panden_totaal, 93276);
  assert.equal(feit.waarde.gebied.uit_profiel, true);
});

test('zonder jaargang wijst de naad naar een bestand dat er niet is', () => {
  const wortel = mkdtempSync(join(tmpdir(), 'vibe-naad-'));
  const met = maakGebied({ soort: 'gemeente', identificatie: 'GM0202', naam: 'Arnhem', jaargang: 2026 }).gebied;
  const zonder = maakGebied({ soort: 'gemeente', identificatie: 'GM0202', naam: 'Arnhem' }).gebied;
  bewaar(maakGebiedsprofiel({
    gebied: met,
    metingen: { panden_totaal: { waarde: 93276, route: 'bag_wfs_telling', methode: 'hits' } },
  }).profiel, { wortel });
  assert.equal(lees(met, { wortel }).ok, true);
  const mis = lees(zonder, { wortel });
  assert.equal(mis.ok, false);
  assert.equal(mis.ontbreekt, true, 'een verkeerde jaargang leest als "nog niet gebouwd"');
});

/* ──────────────── 2 · WAT DE GRENSSTAP KOST, GETELD EN NIET GESCHAT ─────── */
function tellendeHaak(urls) {
  return async (url) => {
    urls.push(url);
    if (/\/collections\?f=json/.test(url)) {
      return {
        ok: true, status: 200, ct: 'application/json',
        body: {
          links: [{ rel: 'license', title: 'CC BY 4.0', href: 'https://creativecommons.org/licenses/by/4.0/deed.nl' }],
          collections: [{ id: 'gemeente_gegeneraliseerd' }],
        },
      };
    }
    return {
      ok: true, status: 200, ct: 'application/json',
      body: {
        features: [{
          id: 1,
          properties: {
            statcode: 'GM0202', jrstatcode: '2026GM0202', statnaam: 'Arnhem',
            jaarcode: 2026, einddatum: '2026-12-31T23:59:59Z',
          },
          geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] },
        }],
      },
    };
  };
}

test('de grensstap kost twee verzoeken, en daarna één per proces', async (t) => {
  t.after(() => _zetCbsHaal(null));
  const urls = [];
  _zetCbsHaal(tellendeHaak(urls));

  const een = await cbsGebied({ rubriek: 'gemeente', statcode: 'GM0202', jaarcode: 2026, metGeometrie: true });
  assert.equal(een.status, STATUS.GEMETEN);
  assert.ok(een.waarde.geometrie, 'de grens komt met geometrie terug');
  assert.equal(urls.length, 2, 'eerst de collectiewortel voor de licentie, dan de items');
  assert.match(urls[0], /\/collections\?f=json$/);
  assert.match(urls[1], /\/collections\/gemeente_gegeneraliseerd\/items\?/);

  const voor = urls.length;
  await cbsGebied({ rubriek: 'gemeente', statcode: 'GM0202', jaarcode: 2026, metGeometrie: true });
  assert.equal(urls.length - voor, 1, 'de licentie wordt per proces één keer opgehaald');

  /* EN DAT IS EEN CACHE IN HET GEHEUGEN EN NIET OP SCHIJF. Zou iemand hem op
     schijf zetten, dan verandert het getal in NAAD 2 en moet die tekst mee. */
  const bron = readFileSync(join(LAAG, '..', 'adapters', 'cbs-gebiedsindelingen.mjs'), 'utf8');
  assert.match(bron, /let licentieCache = null;/);
  assert.doesNotMatch(bron, /licentieCache[\s\S]{0,200}writeFileSync/);
});

/* ─────────── 3 · WAAROM 'NUL VERZOEKEN' NOG NIET WAAR IS ───────────────────
   De gebiedsmodule zet de grens in haar bronnenlijst via
   `feiten.gebiedsgrens?.bron` (module-gebied.mjs). Die bron komt vandaag uit de
   grensstap. Een profiel draagt hem NIET, en daarom kan een naad die de
   grensstap overslaat de CC BY-naamsvermelding niet leveren. Deze toets legt
   dat gat vast; valt hij om, dan is het gat gedicht en moet NAAD 2 worden
   bijgewerkt in plaats van de toets. */
test('een profiel draagt de gebiedsgrens niet, en dat is het gat onder NAAD 2', () => {
  const ent = maakGebied({ soort: 'gemeente', identificatie: 'GM0202', naam: 'Arnhem', jaargang: 2026 }).gebied;
  const p = maakGebiedsprofiel({
    gebied: ent,
    metingen: { panden_totaal: { waarde: 93276, route: 'bag_wfs_telling', methode: 'hits' } },
  }).profiel;

  assert.equal('grens' in p, false, 'draagt het profiel nu wél een grens? Werk NAAD 2 bij.');
  const alsTekst = JSON.stringify(p);
  assert.equal(
    /Gebiedsindelingen/.test(alsTekst), false,
    'draagt het profiel nu wél de grensbron? Werk NAAD 2 bij.'
  );
  const feit = voorRapportage(p);
  assert.equal(feit.bron, 'PDOK BAG WFS (bag:pand)');
  assert.equal(/Gebiedsindelingen/.test(JSON.stringify(feit)), false);
});
