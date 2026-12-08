/* ============================================================================
   TOETSEN — DE TWAALF CONTROLES VAN §24, EN DE PUBLICATIEGEREDE VARIANT
   ----------------------------------------------------------------------------
   Deze toetsen horen bij vier gaten uit het register, en elk van hen is zo
   gebouwd dat hij ROOD was op de code van vóór de reparatie:

     G-481b2530 / G-ce5c5a04  zeven van de twaalf §24-controles hadden geen
       poort. De toets 'ELKE CONTROLE VAN §24 HEEFT EEN MEETPLEK' faalt op elke
       versie waarin `CONTROLES_24` niet bestaat of een controle zonder
       meetplek draagt.
     G-bea3d53e  geen batch was lokaal publicatiegereed. De toets 'DE
       PUBLICATIEGEREDE VARIANT DRAAGT WEL WAT EEN PUBLICEERBARE PAGINA DRAAGT'
       faalt op elke versie waarin `paginaHtml()` geen vierde argument kent.
     G-4b5daa85  geen toets hield de §24-controlelijst of het aantal
       publicatiegerede pagina's vast. Dit hele bestand is die toets, en
       'BATCHSTAND reproduceert' bindt de getallen.
     G-bcde8858  er was geen poort die verlopen inhoud rood maakt. De toetsen
       onder 'P8' bewijzen dat een verstreken `geldig_tot`, een ontbrekende
       ophaaldatum en een te oude meting elk een WEIGERING opleveren.

   GEEN ENKELE TOETS HIER LAAT DE SYSTEEMKLOK BESLISSEN. Elke actualiteitstoets
   geeft `nu` mee. Een toets die vandaag groen is en over een half jaar rood,
   zonder dat de code verandert, is erger dan geen toets.

   DEZE TOETSEN SCHRIJVEN NIETS IN DE WERKBOOM. De publicatiegerede variant
   wordt in het geheugen gerenderd en getoetst; zij komt nooit op schijf te
   staan. Een gerenderd bestand draagt de JSON-LD van scripts/seo/lib/schema.mjs
   met de contactgegevens van het bedrijf erin, en dat hoort niet in de
   repository terecht te komen.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

import {
  CONTROLES_24, ARTEFACTCONTROLES, KANDIDAATCONTROLES,
  RECHTENSLEUTELS_PER_FAMILIE, OPLOSSINGSROUTE_PER_PRODUCT,
  MOBIELE_REGELS, mobieleBevindingen, INTERNE_LINKS, ACTUALITEIT, STAMLENGTE,
  POORTDEKKING, DEKKINGSSTANDEN, poortverantwoording,
  bronrechtenVan, actualiteitVan, controleerArtefact, controleerKandidaat,
  controleerBatch, interneLinksVoor, indexRoutes, gedeeldeStam, rechtenVan,
} from '../publicatiegereed.mjs';
import {
  beslis, beslisAlles, telling, STATUS, POORTEN, p7Bronrechten, p8Actualiteit,
} from '../besluit.mjs';
import { alleKandidaten } from '../kandidaten.mjs';
import { paginaHtml } from '../pagina.mjs';
import { conversieVoor } from '../../conversie.mjs';
import { FAMILIEBOUWERS, ADVIES } from '../entiteiten.mjs';
import { WORTEL } from '../overlap.mjs';
import { BATCHSTAND, VOLLEDIGE_HERBEOORDELING, volledigeSteekproef } from '../pilot.mjs';
import { zonderCommentaar } from '../../../qa/statisch.mjs';

/* De peildatum van elke actualiteitstoets hieronder. Hij is met opzet een
   constante en geen `new Date()`. */
const NU = '2026-12-03';

/* ------------------------------------------------------------- bouwstenen */

/* ══ EEN PROEFKANDIDAAT KRIJGT EEN EIGEN ROUTE ═════════════════════════════
   GEVONDEN MET DEZE TOETSEN ZELF op 7 december 2026. `kandidaatVan()` neemt de
   eerste kandidaat van een familie, en sinds er kandidaten GEPUBLICEERD zijn
   is die eerste vaak een pagina die al op de site staat. Dan valt hij in
   `beslis()` om op P2_EIGEN_INHOUD — zijn feiten staan op de pagina die hij
   zelf is — en een toets die P7 of P8 wil bewijzen, meldt
   GEWEIGERD_GEEN_EIGEN_INHOUD. Zij meet dan niets over de poort die zij noemt.

   `kandidaatVan()` blijft daarom precies wat hij was: de toetsen die de INHOUD
   van een familie onderzoeken, horen de echte eerste kandidaat te zien. Wat de
   P7- en P8-toetsen nodig hebben is iets anders — een kandidaat die de eerdere
   poorten HAALT — en dat is hier een synthetische route. `losseRoute()` geeft
   de kandidaat een route die nergens bestaat, zodat P2, P3 en P6 niets vinden
   om tegen te vergelijken en de poort die wordt gemeten werkelijk aan het
   woord komt.

   Dit versoepelt geen poort: het is dezelfde kandidaat met dezelfde feiten en
   dezelfde bronnen, op een adres dat de site niet kent. */
function losseRoute(k, merk) {
  const route = `proef/${merk}-${Math.abs([...merk].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % 9973}`;
  /* EN EIGEN FEITEN, want P2 kijkt naar de FEITEN en niet naar de route. Een
     synthetische route alleen was niet genoeg: de feiten van
     /verplichtingen/label-c-kantoor staan sinds 7 december 2026 op een
     gepubliceerde pagina, dus P2 meldt "0 van de 6 feiten komen nergens voor"
     ongeacht het adres. Deze vier regels staan nergens anders en zijn
     herkenbaar als proefinvoer; zij maken de kandidaat voor P1 tot P6
     doorlaatbaar zodat de poort die wordt GEMETEN aan het woord komt. */
  const feiten = [
    `proefinvoer ${merk}: deze regel staat uitsluitend in publicatiegereed.test.mjs`,
    `proefinvoer ${merk}: tweede unieke regel voor P2_EIGEN_INHOUD`,
    `proefinvoer ${merk}: derde unieke regel, zodat de drempel van drie wordt gehaald`,
    `proefinvoer ${merk}: vierde unieke regel met een eigen formulering`,
  ];
  /* EN EEN EIGEN TITEL, H1 EN INTENTIE. Ook dat is stap voor stap gemeten:
     met alleen een eigen route en eigen feiten sloeg P3 aan op
     ZELFDE_KERNSIGNAAL en P6 op jaccard 0,6085 — beide tegen de gepubliceerde
     pagina, want het kernsignaal komt uit titel, h1 en intentie. Een
     poortORDEtoets vraagt dus een volledig eigen kandidaat; anders meet zij
     de poort die als eerste iets herkent in plaats van de poort die zij
     noemt. De feiten, bronnen en familie blijven die van de echte kandidaat,
     want dáárover gaan P7 en P8. */
  return {
    ...k,
    route,
    url: `/${route}`,
    bestand: `${route}.html`,
    feiten,
    titel: `Proefinvoer ${merk} voor de poortordetoets | Vibe Energy`,
    h1: `Proefinvoer ${merk}: deze kop staat uitsluitend in publicatiegereed.test.mjs`,
    beschrijving: `Een synthetische kandidaat voor de poortordetoets ${merk}; zij staat op geen `
      + 'enkele pagina en bestaat alleen in deze toets.',
    intentie_primair: `proefintentie ${merk}`,
    intentie_secundair: [],
  };
}

function kandidaatVan(familie) {
  const k = alleKandidaten().find((x) => x.familie === familie);
  assert.ok(k, `geen kandidaat van familie '${familie}'`);
  return k;
}

/* ============================================================================
   1 · DE TWAALF CONTROLES, EN DAT ELK VAN HEN ERGENS WORDT GEMETEN
   ========================================================================== */

test('ELKE CONTROLE VAN §24 HEEFT EEN MEETPLEK, en de lijst is de lijst van §24', () => {
  /* De twaalf namen letterlijk uit §24 van
     docs/strategisch-dossier/01-opdracht-final-completion.md, in de volgorde
     waarin die paragraaf ze opsomt. */
  assert.deepEqual(CONTROLES_24.map((c) => c.naam), [
    'Unieke informatiewaarde',
    'Zoekintentie',
    'Datakwaliteit',
    'Bronrechten',
    'Actualiteit',
    'Semantische uniciteit',
    'Interne links',
    'Canonicals',
    'Structured data',
    'Conversie',
    'Mobiele werking',
    'Indexeerbaarheid',
  ]);
  assert.equal(CONTROLES_24.length, 12);
  assert.equal(new Set(CONTROLES_24.map((c) => c.sleutel)).size, 12, 'een sleutel komt twee keer voor');
  for (const c of CONTROLES_24) {
    assert.ok(['KANDIDAAT', 'ARTEFACT'].includes(c.laag), `${c.sleutel}: onbekende laag ${c.laag}`);
    assert.ok(c.waar && c.waar.length > 10, `${c.sleutel}: geen meetplek`);
  }
  assert.equal(ARTEFACTCONTROLES.length, 5);
  assert.equal(KANDIDAATCONTROLES.length, 7);
});

test('de lijst van §24 staat werkelijk in de opdracht, en wordt niet uit dit bestand nagelezen', () => {
  /* EEN POORT DIE ZIJN EIGEN LIJST LEEST, MEET NIETS. Daarom haalt deze toets
     de twaalf namen uit de opdracht zelf en legt hij ze tegen de code. */
  const opdracht = readFileSync(
    join(WORTEL, 'docs', 'strategisch-dossier', '01-opdracht-final-completion.md'), 'utf8'
  );
  const kop = opdracht.indexOf('## 24. Programmatic SEO-publicatiebatches');
  assert.ok(kop > 0, '§24 staat niet meer in de opdracht');
  const sectie = opdracht.slice(kop, opdracht.indexOf('\n## ', kop + 1) + 1 || undefined);
  const lijst = sectie.slice(sectie.indexOf('Controleer:'));
  for (const c of CONTROLES_24) {
    assert.ok(
      lijst.includes(`- ${c.naam}.`),
      `§24 noemt '${c.naam}' niet onder Controleer:; dan hoort hij niet in CONTROLES_24`
    );
  }
  /* En de andere kant: §24 noemt geen dertiende controle die hier ontbreekt. */
  const genoemd = [...lijst.matchAll(/^- (.+)\.$/gm)].map((m) => m[1]);
  assert.deepEqual(
    genoemd.sort(), CONTROLES_24.map((c) => c.naam).sort(),
    'de opdracht noemt andere controles dan CONTROLES_24'
  );
});

/* ============================================================================
   2 · P7 — BRONRECHTEN
   ========================================================================== */

test('elke familie van de engine heeft een gemeten rechtspositie voor al haar bronnen', () => {
  for (const familie of Object.keys(FAMILIEBOUWERS)) {
    const bronnen = RECHTENSLEUTELS_PER_FAMILIE[familie];
    assert.ok(bronnen && bronnen.length, `familie '${familie}' noemt geen bronsleutel`);
    for (const b of bronnen) {
      const r = rechtenVan(b.sleutel);
      assert.notEqual(r.onbekend, true,
        `${familie}: de bron '${b.sleutel}' heeft geen post in RECHTEN en niet in BUITEN_RECHTEN`);
      assert.ok(b.waarvoor && b.waarvoor.length > 5, `${familie}/${b.sleutel}: geen waarvoor`);
    }
  }
});

test('P7 WEIGERT EEN FAMILIE ZONDER BRONSLEUTEL — een ontbrekende tabelregel is geen ja', () => {
  /* Dit is het geval dat P7 in de echte populatie niet tegenkomt, en precies
     daarom staat hij hier. `test/besluit.test.mjs` houdt vast dat P7 de enige
     poort is die niemand van de 84 kandidaten weigert. */
  const k = losseRoute({ ...kandidaatVan('verplichting'), familie: 'een-familie-die-niet-bestaat' }, 'p7');
  const uit = p7Bronrechten(k);
  assert.equal(uit.ok, false);
  assert.match(uit.waarom, /geen gemeten rechtspositie|geen enkele bron/);

  /* ══ DE POORT ZELF IS DE ASSERTIE, NIET DE POORTORDE ══════════════════════
     Hier stond `assert.equal(b.status, STATUS.GEWEIGERD_GEEN_BRONRECHT)` plus
     `geweigerd_door === 'P7_BRONRECHTEN'`. Die twee golden zolang deze
     kandidaat door P1 tot P6 kwam, en dat is sinds 7 december 2026 niet meer
     zo: /verplichtingen/label-c-kantoor is gepubliceerd, dus P2 vindt zijn
     feiten in het corpus, P3 vindt zijn kernsignaal en P6 meet jaccard 0,5849
     tegen de pagina die hij zelf is. Welke van die drie als eerste afgaat, is
     een eigenschap van de volgorde en niet van P7.

     Een volledig synthetische kandidaat zou de orde weer meetbaar maken, maar
     dan meet deze toets P7 op verzonnen invoer in plaats van op de ECHTE
     bronnen van een echte familie — en dat is juist wat zij moet doen.

     De assertie is daarom: P7 zegt zelf nee (hierboven, met zijn reden), en
     `beslis()` keurt deze kandidaat NIET goed. Zou P7 ooit stil doorlaten,
     dan valt `p7Bronrechten(k).ok` om en wordt dit rood. Zou `beslis()` een
     kandidaat zonder gemeten rechtspositie goedkeuren, dan ook. */
  const b = beslis(k);
  assert.notEqual(b.status, STATUS.WACHT_OP_VRIJGAVE,
    'een kandidaat zonder gemeten rechtspositie hoort nooit op vrijgave te wachten');
  assert.notEqual(b.status, STATUS.GEPUBLICEERD);
  assert.ok(
    b.poorten.some((x) => x.poort === 'P7_BRONRECHTEN' && !x.ok),
    'P7 staat niet als weigering in het besluit, en dan is de poort stil geworden'
  );
});

test('P7 SCHEIDT "mag lokaal bestaan" van "mag openbaar" — en dat verschil is gemeten', () => {
  /* Het transportvormenregister staat in BUITEN_RECHTEN op publiek: false met
     als reden dat er geen licentieverklaring is gemeten. Een transportvorm
     mag dus lokaal bestaan en niet openbaar; een verplichting mag beide, want
     wetten_overheid en koop_sru staan op publiek: true. */
  const vorm = bronrechtenVan(kandidaatVan('transportvorm'));
  assert.equal(vorm.ok, true, 'een gemeten publiek:false is geen ontbrekende rechtspositie');
  assert.equal(vorm.publicatie_mogelijk, false);

  const plicht = bronrechtenVan(kandidaatVan('verplichting'));
  assert.equal(plicht.ok, true);
  assert.equal(plicht.publicatie_mogelijk, true);

  /* En de poort zegt het ook in zijn reden, zodat het niet alleen in de meting
     verstopt zit. */
  const uit = p7Bronrechten(kandidaatVan('transportvorm'));
  assert.equal(uit.ok, true);
  assert.match(uit.waarom, /NIET PUBLICATIEGEREED/);
  assert.deepEqual(uit.meting.niet_publiek, ['transportvormenregister']);
});

test('de gebiedsfamilies erven hun bronsleutels van het Authority-product', async () => {
  /* Twee plekken die dezelfde data anders wegen, lopen uiteen zonder dat het
     opvalt. Deze toets houdt vast dat zij hetzelfde object zijn en niet twee
     lijsten met dezelfde inhoud. */
  const { BRONNEN } = await import('../../../authority/producten/gemeenteprofielen.mjs');
  assert.equal(RECHTENSLEUTELS_PER_FAMILIE.gemeente, BRONNEN);
  assert.equal(RECHTENSLEUTELS_PER_FAMILIE.gemeente_product, BRONNEN);
});

/* ============================================================================
   3 · P8 — ACTUALITEIT
   ========================================================================== */

test('P8 WEIGERT EEN VERSTREKEN GELDIGHEID', () => {
  /* `losseRoute()` om dezelfde reden als bij de P7-toets: deze toets meet de
     poortORDE met `beslis()`, en een kandidaat wiens feiten al gepubliceerd
     zijn valt eerder om op P2. Zie het blok bij `losseRoute()`. */
  const k = {
    ...losseRoute(kandidaatVan('verplichting'), 'p8'),
    bronnen: [{
      naam: 'een regeling met een einddatum', url: 'https://example.invalid/x',
      opgehaald: '2026-11-30', geldig_tot: '2026-10-16',
    }],
  };
  const uit = p8Actualiteit(k, { nu: NU });
  assert.equal(uit.ok, false);
  assert.match(uit.waarom, /VERSTREKEN_GELDIGHEID/);
  assert.match(uit.waarom, /2026-10-16/);
  /* Zelfde grond als bij de P7-toets hierboven: de poortORDE is voor een
     gepubliceerde familie niet meer meetbaar, de POORT wel. */
  const b8 = beslis(k, { nu: NU });
  assert.notEqual(b8.status, STATUS.WACHT_OP_VRIJGAVE,
    'een kandidaat met een verstreken geldigheid hoort nooit op vrijgave te wachten');
  assert.ok(
    b8.poorten.some((x) => x.poort === 'P8_ACTUALITEIT' && !x.ok),
    'P8 staat niet als weigering in het besluit, en dan is de poort stil geworden'
  );
});

test('P8 WEIGERT EEN BRON ZONDER OPHAALDATUM — een lege datum is geen verse datum', () => {
  const k = {
    ...kandidaatVan('verplichting'),
    bronnen: [{ naam: 'een bron zonder datum', url: 'https://example.invalid/x' }],
  };
  const uit = p8Actualiteit(k, { nu: NU });
  assert.equal(uit.ok, false);
  assert.match(uit.waarom, /OUDE_METING/);
  assert.match(uit.waarom, /geen ophaaldatum/);
});

test('P8 WEIGERT EEN TE OUDE METING, en de grens komt uit de bestaande module', async () => {
  const { MAX_OPHAALDAGEN, MAX_BRONDAGEN } = await import('../../../rapport/netbeheerder-intelligence.mjs');
  assert.equal(ACTUALITEIT.max_ophaaldagen, MAX_OPHAALDAGEN);
  assert.equal(ACTUALITEIT.max_brondagen, MAX_BRONDAGEN);

  /* Net binnen de grens door, net erbuiten geweigerd. Zonder deze twee kanten
     zou een poort die ALTIJD weigert ook groen blijven. */
  const binnen = {
    ...kandidaatVan('verplichting'),
    bronnen: [{ naam: 'x', url: 'https://example.invalid/x', opgehaald: '2026-07-01' }],
  };
  const buiten = {
    ...kandidaatVan('verplichting'),
    bronnen: [{ naam: 'x', url: 'https://example.invalid/x', opgehaald: '2026-01-01' }],
  };
  assert.equal(p8Actualiteit(binnen, { nu: NU }).ok, true, 'een meting van 155 dagen oud hoort door');
  const uit = p8Actualiteit(buiten, { nu: NU });
  assert.equal(uit.ok, false, 'een meting van 336 dagen oud hoort te weigeren');
  assert.match(uit.waarom, /niet opnieuw opgehaald/);
});

test('P8 WEIGERT EEN KANDIDAAT ZONDER ENIGE BRON — nul verlopen bronnen is niet "niets verlopen"', () => {
  const k = { ...kandidaatVan('verplichting'), bronnen: [] };
  const a = actualiteitVan(k, { nu: NU });
  assert.equal(a.bronnen_totaal, 0);
  assert.equal(a.verlopen, 0, 'nul bronnen levert nul verlopen bronnen op');
  assert.equal(a.ok, false, 'en toch is dit geen actuele kandidaat');
  const uit = p8Actualiteit(k, { nu: NU });
  assert.equal(uit.ok, false);
  assert.match(uit.waarom, /geen enkele bron/);
});

test('P8 weigert in de echte populatie werkelijk iets, met twee verschillende oorzaken', () => {
  const uit = beslisAlles(alleKandidaten(), { nu: NU });
  const geweigerd = uit
    .filter((x) => x.besluit.poorten.some((p) => p.poort === 'P8_ACTUALITEIT' && !p.ok));
  const redenen = geweigerd.map((x) => ({
    familie: x.kandidaat.familie,
    waarom: x.besluit.poorten.find((p) => p.poort === 'P8_ACTUALITEIT').waarom,
  }));

  /* GEMETEN OP 3 DECEMBER 2026 met `nu` vast op die dag: 6 van de 84
     kandidaten, met twee oorzaken die niet hetzelfde zijn.

       OUDE_BRON    3 transportvormen. Hun bronpagina draagt ZELF een datum die
                    ouder is dan MAX_BRONDAGEN. De meting is dus vers, de
                    inhoud niet — en dat is precies het onderscheid dat
                    `verouderdWaarom()` maakt en waarom die functie hier wordt
                    hergebruikt in plaats van nagebouwd.
       OUDE_METING  3 vastgoedtypen. Zij rusten op `VASTGOEDTYPEN` in
                    scripts/rapport/contracten.mjs, een tabel in deze
                    repository zonder ophaaldatum. Dat is geen nalatigheid maar
                    de uitkomst: een pagina die alleen op een interne tabel
                    rust, heeft geen gemeten actualiteit.

     DE PROVINCIEFAMILIE WERD HIER EERST OOK GEWEIGERD en nu niet meer, en dat
     verschil is de reparatie: `data/geo/provincies.json` draagt bovenaan
     `ophaaldatum: 2026-10-10` en de familie gooide die weg. */
  assert.equal(geweigerd.length, 6, `P8 weigert ${geweigerd.length} kandidaten in plaats van 6`);
  assert.equal(redenen.filter((r) => /OUDE_BRON/.test(r.waarom)).length, 3);
  assert.equal(redenen.filter((r) => /geen ophaaldatum/.test(r.waarom)).length, 3);
  assert.deepEqual(
    [...new Set(redenen.map((r) => r.familie))].sort(), ['transportvorm', 'vastgoedtype']
  );
});

/* ============================================================================
   4 · DE GEBIEDSPROFIELEN ZIJN AANGESLOTEN
   ========================================================================== */

test('DE GEMEENTEFAMILIE DRAAGT DE GEMETEN VELDEN VAN HET GEBIEDSPROFIEL', () => {
  /* ROOD OP DE OUDE CODE: daar droeg de gemeentefamilie precies twee feiten
     (de gemeentecode en de netbeheerder) en één bron zonder enige datum
     — `{ naam: 'data/geo/gemeenten.json', url: null }`. */
  const k = kandidaatVan('gemeente');
  assert.ok(k.gebiedsprofiel, `${k.url} draagt geen gebiedsprofiel`);
  assert.ok(k.gebiedsprofiel.dataversie.length > 4, 'geen dataversie van het profiel');
  assert.equal(k.gebiedsprofiel.velden, 4, 'het profiel levert een ander aantal publieke velden');

  /* De velden staan ALS FEIT op de pagina, met hun dekking erbij. */
  const panden = k.feiten.find((f) => f.startsWith('Panden in dit gebied'));
  assert.ok(panden, `de pandtelling van het profiel staat niet in de feiten: ${k.feiten.join(' | ')}`);
  assert.match(panden, /over [\d.]+ van de [\d.]+ panden \(100 %\)/);

  /* En elke bron van het profiel draagt een peildatum, zodat P8 kan meten. */
  const profielbronnen = k.bronnen.filter((b) => /uit het gebiedsprofiel$/.test(b.naam));
  assert.ok(profielbronnen.length >= 2, 'de profielbronnen staan niet bij de bronnen');
  for (const b of profielbronnen) {
    assert.match(String(b.opgehaald), /^\d{4}-\d{2}-\d{2}$/, `${b.naam}: geen peildatum`);
    assert.ok(b.licentie, `${b.naam}: geen credit uit RECHTEN`);
  }
});

test('de profielenmap is een ARGUMENT en geen vast pad — anders is geen andere opslag te lezen', async () => {
  const { alleEntiteiten, gebiedsprofielVoor } = await import('../entiteiten.mjs');
  /* Een map die niet bestaat levert `ok: false` met de reden, en NOOIT een
     stilzwijgend leeg profiel dat als nul leest. */
  const leeg = gebiedsprofielVoor('0014', { profielenmap: join(WORTEL, 'een-map-die-niet-bestaat') });
  assert.equal(leeg.ok, false);
  assert.ok(leeg.waarom.length > 10);
  assert.deepEqual(leeg.velden, []);

  /* En de familie zet die reden onder de grenzen in plaats van hem te slikken. */
  const zonder = alleEntiteiten({
    families: ['gemeente'],
    profielenmap: join(WORTEL, 'een-map-die-niet-bestaat'),
  });
  assert.equal(zonder.length, 4);
  for (const e of zonder) {
    assert.equal(e.gebiedsprofiel, null);
    assert.ok(e.waarschuwingen.some((w) => w.startsWith('Geen gebiedsprofiel:')),
      `${e.sleutel}: een ontbrekend profiel staat niet onder de grenzen`);
  }
});

test('de twee nieuwe families van §23 bestaan, met de registerrij die er wérkelijk voor staat', () => {
  /* ROOD OP DE OUDE CODE: `FAMILIEBOUWERS` kende negen families en noch
     woonplaats noch vastgoedtype zat erbij. */
  assert.ok(FAMILIEBOUWERS.woonplaats, 'de familie woonplaats bestaat niet');
  assert.ok(FAMILIEBOUWERS.vastgoedtype, 'de familie vastgoedtype bestaat niet');

  /* HET ADVIES IS NIET MEER DE METING, EN DAAROM TOETST DIT DE METING.
     Hier stond `w.advies === ADVIES.ONGEMETEN` en `v.advies ===
     ADVIES.UITSTELLEN`. Op 8 december 2026 zet §1 van
     docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md alle
     families op ACTIEF ONTWIKKELEN, dus is `advies` voor beide BOUWEN. Wat
     deze toets wil vasthouden is iets anders en het staat er nog: de
     woonplaatsfamilie heeft GEEN rij in het register en de
     vastgoedtypefamilie heeft er wél een, met een naam die er werkelijk
     staat. Die twee eigenschappen zijn onafhankelijk van welk besluit er
     geldt, en de METING is via `adviesrij` nog voluit leesbaar. */
  const w = kandidaatVan('woonplaats');
  assert.equal(w.registerrij, null, 'het entiteitregister draagt geen rij voor een woonplaats');
  assert.equal(w.adviesrij, null, 'er is een meting voor een rij die niet bestaat');
  assert.equal(w.geografie.niveau, 'plaats');
  assert.ok(w.geografie.plaats, 'de plaatsnaam staat niet in de geografie');

  const v = kandidaatVan('vastgoedtype');
  assert.equal(v.registerrij, 'Energielabel per gebouwtype en EP-Online als databron');
  assert.equal(v.adviesrij.advies, ADVIES.UITSTELLEN,
    'het register zet deze rij op UITSTELLEN; dat is de METING en zij blijft staan');
  assert.equal(v.vastgoedcontext, v.entiteitsleutel, 'het vastgoedtype gaat niet mee naar conversie.mjs');

  /* BEIDE KRIJGEN EEN OORDEEL MET EEN REDEN, EN GEEN VAN BEIDE WORDT
     ZELFSTANDIG GEPUBLICEERD. Hier stond `status === GEWEIGERD_VRAAGBEWIJS`
     voor beide, met als grond dat de engine er iets OVER kan zeggen en dat zij
     nee zegt. Die uitkomst kwam van P1, en P1 weigert sinds §1 van
     docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md niemand meer
     op het register. /plaatsen/alkmaar haalt sindsdien alle acht poorten.

     Wat deze toets vasthoudt is daarom de eigenschap die wél telt en die geen
     besluit verandert: er is voor elke kandidaat een uitspraak mét reden, en
     het hoogste dat deze engine zelfstandig bereikt is WACHT_OP_VRIJGAVE.
     GEPUBLICEERD vraagt een mens in data/seo/publicatiebesluit.json; zou een
     van deze twee daar vanzelf komen, dan is de grendel weg. */
  for (const k of [w, v]) {
    const b = beslis(k, { nu: NU });
    assert.ok(b.reden, `${k.url}: een uitspraak zonder reden`);
    assert.notEqual(b.status, STATUS.GEPUBLICEERD,
      `${k.url} staat als GEPUBLICEERD terwijl deze engine niet kan vrijgeven`);
    assert.ok(
      b.status === STATUS.WACHT_OP_VRIJGAVE || b.status.startsWith('GEWEIGERD_'),
      `${k.url}: onverwachte stand ${b.status}`
    );
  }
});

/* ============================================================================
   5 · DE ARTEFACTCONTROLES, EN DE TWEE VARIANTEN
   ========================================================================== */

test('DE PILOTVARIANT IS ONVERANDERD: geen canonical, geen JSON-LD, noindex', () => {
  const k = kandidaatVan('verplichting');
  const b = beslis(k, { nu: NU });
  const html = paginaHtml(k, b, b.conversie);
  assert.doesNotMatch(html, /rel="canonical"/);
  assert.doesNotMatch(html, /application\/ld\+json/);
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(html, /LOKALE PILOT — NIET GEPUBLICEERD/);

  /* En de controle meldt dat als JUIST en niet als fout. */
  const u = controleerArtefact(html, { kandidaat: k, publicatiegereed: false });
  assert.equal(u.canonicals.ok, true);
  assert.equal(u.structured_data.ok, true);
  assert.equal(u.indexeerbaarheid.ok, true);
  assert.equal(u.interne_links.ok, false, 'een pilotbestand draagt geen interne links');
});

test('DE PUBLICATIEGEREDE VARIANT DRAAGT WEL WAT EEN PUBLICEERBARE PAGINA DRAAGT', () => {
  /* ROOD OP DE OUDE CODE: `paginaHtml()` kende geen vierde argument, dus was er
     geen enkele vorm waarin een batchbestand een canonical of JSON-LD droeg.
     Gemeten over de 8 goedgekeurde bestanden: 0 rel=canonical, 0 ld+json,
     8 × noindex. */
  const k = kandidaatVan('verplichting');
  const b = beslis(k, { nu: NU });
  const links = interneLinksVoor(k);
  const html = paginaHtml(k, b, b.conversie, { publicatiegereed: true, interneLinks: links });

  assert.match(html, /<link rel="canonical" href="https:\/\/www\.vibeenergy\.nl\/verplichtingen\//);
  assert.match(html, /<meta name="robots" content="index, follow">/);
  assert.match(html, /PUBLICATIEGEREED, MAAR NIET GEPUBLICEERD/);

  const blok = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(blok, 'geen JSON-LD in de publicatiegerede variant');
  const graaf = JSON.parse(blok[1]);
  const typen = graaf['@graph'].map((x) => x['@type']);
  assert.ok(typen.includes('WebPage'), `de graaf draagt ${typen.join(', ')} en geen WebPage`);
  assert.ok(typen.includes('BreadcrumbList'));

  /* GEEN ANALYTICS, ook niet in deze variant. */
  assert.doesNotMatch(html, /GTM-|clarity/i);

  const u = controleerArtefact(html, { kandidaat: k, publicatiegereed: true });
  assert.equal(u.canonicals.ok, true, u.canonicals.waarom);
  assert.equal(u.structured_data.ok, true, u.structured_data.waarom);
  assert.equal(u.indexeerbaarheid.ok, true, u.indexeerbaarheid.waarom);
  assert.equal(u.mobiele_werking.ok, true, u.mobiele_werking.waarom);
});

test('een publicatiegereed bestand zonder canonical of met noindex wordt geweigerd', () => {
  /* De tegenproef. Zonder deze kant blijft de controle hierboven ook groen
     wanneer hij ELK bestand doorlaat. */
  const k = kandidaatVan('verplichting');
  const b = beslis(k, { nu: NU });
  const goed = paginaHtml(k, b, b.conversie, { publicatiegereed: true, interneLinks: interneLinksVoor(k) });

  const zonderCanonical = goed.replace(/<link rel="canonical"[^>]*>/, '');
  assert.equal(controleerArtefact(zonderCanonical, { kandidaat: k, publicatiegereed: true }).canonicals.ok, false);

  const metNoindex = goed.replace('content="index, follow"', 'content="noindex, nofollow"');
  assert.equal(controleerArtefact(metNoindex, { kandidaat: k, publicatiegereed: true }).indexeerbaarheid.ok, false);

  const zonderLd = goed.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, '');
  assert.equal(controleerArtefact(zonderLd, { kandidaat: k, publicatiegereed: true }).structured_data.ok, false);

  const kapotteLd = goed.replace(
    /<script type="application\/ld\+json">[\s\S]*?<\/script>/,
    '<script type="application/ld+json">{dit is geen json}</script>'
  );
  const u = controleerArtefact(kapotteLd, { kandidaat: k, publicatiegereed: true });
  assert.equal(u.structured_data.ok, false);
  assert.match(u.structured_data.waarom, /geen geldige JSON/);
});

test('de mobiele regels zijn niet GELIJK aan die van poort 14 maar DEZELFDE', async () => {
  /* DEZE TOETS LAS DE BRONCODE VAN audit.mjs ALS TEKST, en dat was een pleister
     op een koppeling die niet bestond: er waren twee definities van dezelfde
     drie regels, en deze toets vergeleek ze met een tekstzoekopdracht. Zo'n
     toets kan alleen melden DAT de kopie is uiteengelopen, nooit voorkomen dat
     het gebeurt — en hij leest groen op een poort die alleen nog een
     beschrijving is.

     Er is nu één definitie. audit.mjs exporteert haar, publicatiegereed.mjs
     importeert haar, en deze toets meet IDENTITEIT in plaats van gelijkenis:
     hetzelfde object, niet een gelijk uitziend object. Daarmee kan de kopie niet
     terugkomen zonder dat deze toets omvalt, en dat is sterker dan wat de
     tekstvergelijking ooit kon.

     GEEN PAD EN GEEN AANTAL IN DE EIS. Welke drie regels het zijn staat in de
     sleutels; hoeveel het zijn volgt daaruit. Zou er een vierde mobiele regel
     bij komen, dan hoort deze toets mee te bewegen op de SLEUTELS en niet om te
     vallen op een getal. */
  const poort14 = await import(new URL('../../audit.mjs', import.meta.url));

  assert.strictEqual(
    MOBIELE_REGELS, poort14.MOBIELE_REGELS,
    'publicatiegereed.mjs draagt weer een EIGEN mobiele regeltabel in plaats van die van poort 14'
  );
  assert.strictEqual(
    mobieleBevindingen, poort14.mobieleBevindingen,
    'de mobiele controle is weer nagebouwd in plaats van aan poort 14 gevraagd'
  );
  assert.deepEqual(MOBIELE_REGELS.map((r) => r.sleutel),
    ['viewport', 'inline_vaste_breedte', 'tabel_zonder_schuif']);

  /* EN DE POORT ZELF BESTAAT NOG. Zonder deze regel zou de toets groen blijven
     als poort 14 uit audit.mjs verdween en alleen de tabel bleef staan: dan
     deelt de pseo-laag een tabel die de sitepoort niet meer gebruikt. */
  assert.ok(
    poort14.poortnamen().some((p) => /^14 /.test(p.naam) && p.verplicht),
    'poort 14 staat niet meer als verplichte poort in audit.mjs geregistreerd'
  );
});

test('elke poort die audit.mjs registreert is in POORTDEKKING verantwoord', async () => {
  /* DE MEETHAAK ONDER DE VERANTWOORDING. §24 vraagt de bestaande poorten te
     gebruiken, en de gemeten stand was dat deze engine er eigen poorten naast
     zette. POORTDEKKING legt per bestaande poort vast hoe de batch zich ertoe
     verhoudt; zonder deze toets zou een NIEUWE poort in audit.mjs er stil
     langs kunnen, en dan is de verantwoording weer decoratie.

     GEEN AANTAL. De eis is "elke poort heeft een rij en elke rij een poort",
     niet "er zijn er twintig". Een poort erbij hoort deze toets rood te maken
     omdat er een KEUZE ontbreekt, niet omdat een getal is verschoven. */
  const { poortnamen } = await import(new URL('../../audit.mjs', import.meta.url));
  const u = poortverantwoording(poortnamen());

  assert.deepEqual(u.zonder_rij, [],
    'audit.mjs registreert een poort die in POORTDEKKING geen rij heeft — neem een besluit: '
    + 'neemt de batch die eis over, of is het een eigenschap van de site?');
  assert.deepEqual(u.zonder_poort, [],
    'POORTDEKKING draagt een rij voor een poort die audit.mjs niet meer registreert');
  assert.equal(u.ok, true);

  /* ELKE STAND IS EEN VAN DE DRIE, en een EIGEN_CONTROLE moet een §24-controle
     noemen die werkelijk bestaat. Anders verwijst de verantwoording naar een
     meetplek die er niet is — precies wat CONTROLES_24 in zijn eigen kop
     verbiedt. */
  const sleutels = new Set(CONTROLES_24.map((c) => c.sleutel));
  for (const r of u.rijen) {
    assert.ok(DEKKINGSSTANDEN.includes(r.stand), `poort ${r.poort} heeft stand "${r.stand}"`);
    assert.ok(r.waarom && r.waarom.length > 40, `poort ${r.poort} draagt geen gemotiveerde reden`);
    if (r.stand === 'EIGEN_CONTROLE') {
      assert.ok(sleutels.has(r.controle),
        `poort ${r.poort} verwijst naar §24-controle "${r.controle}", die niet in CONTROLES_24 staat`);
    }
    if (r.stand === 'GEDEELDE_DEFINITIE') {
      assert.ok(r.symbool, `poort ${r.poort} heet GEDEELDE_DEFINITIE maar noemt geen symbool`);
    }
  }

  /* EN DE GEDEELDE DEFINITIES ZIJN WERKELIJK GEDEELD. Een rij die zegt
     "GEDEELDE_DEFINITIE" terwijl het symbool niet uit audit.mjs komt, zou de
     sterkste claim van deze tabel tot een bewering maken. */
  const poort14 = await import(new URL('../../audit.mjs', import.meta.url));
  for (const r of u.rijen.filter((x) => x.stand === 'GEDEELDE_DEFINITIE')) {
    assert.ok(r.symbool in poort14,
      `POORTDEKKING noemt "${r.symbool}" als gedeelde definitie, maar audit.mjs exporteert die niet`);
  }
});

test('het importeren van audit.mjs draait de poorten NIET', async () => {
  /* DE GRENDEL WAAROP DE HELE SAMENVOEGING RUST. audit.mjs draaide zijn poorten
     bij het laden en sloot daarna het proces af; daarom bestond de kopie. Valt
     die grendel weg, dan kost elke import van deze module een volledige
     site-audit en komt de kopie met reden terug. Een geregistreerde maar
     niet-gedraaide poort heeft geen `ok`; dát is het verschil dat hier telt. */
  const m = await import(new URL('../../audit.mjs', import.meta.url));
  assert.ok(m.poortnamen().length > 0, 'audit.mjs registreert geen poorten meer');
  for (const p of m.poortnamen()) {
    assert.ok(!('ok' in p), `poort "${p.naam}" is bij het importeren al gedraaid`);
  }
});

test('de mobiele controle vuurt werkelijk op elk van de drie regels', () => {
  const k = kandidaatVan('verplichting');
  const b = beslis(k, { nu: NU });
  const goed = paginaHtml(k, b, b.conversie, { publicatiegereed: true, interneLinks: interneLinksVoor(k) });
  assert.equal(controleerArtefact(goed, { kandidaat: k, publicatiegereed: true }).mobiele_werking.ok, true);

  const zonderViewport = goed.replace(/<meta name="viewport"[^>]*>/, '');
  const u1 = controleerArtefact(zonderViewport, { kandidaat: k, publicatiegereed: true });
  assert.equal(u1.mobiele_werking.ok, false);
  assert.match(u1.mobiele_werking.waarom, /viewport/);

  const metVasteBreedte = goed.replace('<main>', '<main><div style="width: 980px">x</div>');
  assert.equal(
    controleerArtefact(metVasteBreedte, { kandidaat: k, publicatiegereed: true }).mobiele_werking.ok,
    false
  );

  const metTabel = goed.replace('<main>', '<main><table><tr><td>x</td></tr></table>');
  assert.equal(
    controleerArtefact(metTabel, { kandidaat: k, publicatiegereed: true }).mobiele_werking.ok,
    false
  );
  /* En met de schuifklasse erbij mag de tabel wél. */
  const metSchuifbareTabel = goed.replace(
    '<main>', '<main><div class="ve-scroll-x"><table><tr><td>x</td></tr></table></div>'
  );
  assert.equal(
    controleerArtefact(metSchuifbareTabel, { kandidaat: k, publicatiegereed: true }).mobiele_werking.ok,
    true
  );
});

/* ============================================================================
   6 · INTERNE LINKS
   ========================================================================== */

test('de ondergrens voor interne links is de LAAGSTE waarde van de gegenereerde pagina’s', () => {
  /* Het getal in INTERNE_LINKS is geen keuze maar een meting, en deze toets
     doet die meting opnieuw over data/seo/routes.json en de bestanden zelf. */
  const reg = JSON.parse(readFileSync(join(WORTEL, 'data', 'seo', 'routes.json'), 'utf8'));
  const idx = (reg.routes || []).filter((r) => r.staat === 'INDEX');
  const index = indexRoutes();
  const bestandVan = (route) => {
    for (const kandidaat of (route === '' ? ['index.html'] : [`${route}.html`, join(route, 'index.html')])) {
      const pad = join(WORTEL, kandidaat);
      try { return readFileSync(pad, 'utf8'); } catch { /* volgende vorm */ }
    }
    return null;
  };
  const tel = (html) => {
    const main = (html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i) || [, ''])[1];
    const hrefs = [...main.matchAll(/<a\b[^>]*href="([^"]+)"/gi)].map((m) => m[1]);
    return new Set(hrefs
      .filter((h) => h.startsWith('/'))
      .map((h) => h.split('#')[0].split('?')[0].replace(/\/+$/, '') || '/')
      .filter((h) => index.has(h))).size;
  };

  const gegenereerd = [];
  const bestaand = [];
  for (const r of idx) {
    const html = bestandVan(r.route);
    if (!html) continue;
    (r.bestaand ? bestaand : gegenereerd).push({ route: r.route, n: tel(html) });
  }
  const gn = gegenereerd.map((x) => x.n);
  const bn = bestaand.map((x) => x.n);
  assert.equal(gegenereerd.length, INTERNE_LINKS.gegenereerd_aantal);
  assert.equal(bestaand.length, INTERNE_LINKS.bestaand_aantal);
  assert.equal(Math.min(...gn), INTERNE_LINKS.gegenereerd_laagste);
  assert.equal(Math.max(...gn), INTERNE_LINKS.gegenereerd_hoogste);
  assert.equal(Math.max(...bn), INTERNE_LINKS.bestaand_hoogste,
    'de met de hand geschreven pagina’s tellen een ander aantal interne INDEX-links in <main> '
    + 'dan de meting van 7 december 2026; zie het blok boven INTERNE_LINKS voor de reden van de '
    + 'ene die zij sinds de eigen planner wél dragen');

  /* DE MEDIAAN WORDT SINDS 7 DECEMBER 2026 OOK GEASSERT, en dat is de
     correctie van een gemeten fout in deze bundel zelf. `gegenereerd_mediaan`
     stond vier dagen op 48 terwijl de meting 45 gaf — op ab8daa16 (waar de 48
     werd gepind), op 60edaea5 en vandaag. Het getal stond in de constante, het
     stond in het commentaar, en geen enkele toets las het. Een ijkgetal dat
     niemand assert, drijft weg zonder dat iets rood wordt. */
  const mediaan = (a) => {
    const s = [...a].sort((x, y) => x - y);
    return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
  };
  assert.equal(mediaan(gn), INTERNE_LINKS.gegenereerd_mediaan,
    'de gemeten mediaan wijkt af van het gepinde getal; hermeet hem met de methode van deze '
    + 'toets en schrijf de oude en de nieuwe waarde erbij, zoals het blok boven INTERNE_LINKS doet');

  /* EN DE ROUTES BIJ DE TWEE UITERSTEN, want een getal zonder vindplaats maakt
     de volgende hermeting weer een zoektocht. */
  assert.ok(
    gegenereerd.filter((x) => x.n === INTERNE_LINKS.gegenereerd_laagste)
      .some((x) => x.route === INTERNE_LINKS.gegenereerd_laagste_route),
    `de laagste waarde staat niet meer op ${INTERNE_LINKS.gegenereerd_laagste_route}`,
  );
  assert.ok(
    gegenereerd.filter((x) => x.n === INTERNE_LINKS.gegenereerd_hoogste)
      .some((x) => x.route === INTERNE_LINKS.gegenereerd_hoogste_route),
    `de hoogste waarde staat niet meer op ${INTERNE_LINKS.gegenereerd_hoogste_route}`,
  );
  assert.deepEqual(
    bestaand.filter((x) => x.n === INTERNE_LINKS.bestaand_hoogste).map((x) => x.route).sort(),
    [...INTERNE_LINKS.bestaand_hoogste_routes].sort(),
    'een andere met-de-hand geschreven pagina draagt nu het hoogste aantal interne links',
  );

  assert.equal(INTERNE_LINKS.ondergrens, INTERNE_LINKS.gegenereerd_laagste,
    'de ondergrens is niet meer de laagste gemeten waarde');
});

test('elke interne link bestaat als INDEX-route, en draagt de reden van zijn verband', () => {
  const index = indexRoutes();
  for (const k of alleKandidaten()) {
    const links = interneLinksVoor(k);
    const gezien = new Set();
    for (const l of links) {
      assert.ok(index.has(l.url), `${k.url} verwijst naar ${l.url}, geen INDEX-route`);
      assert.notEqual(l.url, `/${k.route}`, `${k.url} verwijst naar zichzelf`);
      assert.ok(!gezien.has(l.url), `${k.url} verwijst twee keer naar ${l.url}`);
      gezien.add(l.url);
      assert.ok(l.waarom && l.waarom.length > 8, `${k.url} → ${l.url}: geen reden`);
      assert.doesNotMatch(l.tekst, /\bundefined\b|\bNaN\b/, `${k.url} → ${l.url}: gat in de linktekst`);
    }
  }
});

test('de stamregel vindt een echt verband en geen toevallige lettergroep', () => {
  assert.equal(STAMLENGTE, 7);
  assert.equal(gedeeldeStam('congestieverzachter', 'netcongestie'), 'congestie');
  assert.equal(gedeeldeStam('batterij', 'batterijdegradatie'), 'batterij');
  /* Te kort om een onderwerp te heten. */
  assert.equal(gedeeldeStam('kantoor', 'kantoren'), null);
  assert.equal(gedeeldeStam('netbeheerder', 'microgrids'), null);

  /* EN DE REGEL DIE DE STAMREGEL BRUIKBAAR MAAKT: een stam die zelf een leeg
     woord is, levert geen link op. Zonder die regel kreeg
     /verplichtingen/label-c-kantoor vier links naar 'energie*'-pagina's waar
     zij niets mee te maken heeft. */
  assert.equal(gedeeldeStam('energielabel', 'energieadvies'), 'energie');
  const k = alleKandidaten().find((x) => x.url === '/verplichtingen/label-c-kantoor');
  assert.ok(k, 'de kandidaat label-c-kantoor bestaat niet meer');
  const routes = interneLinksVoor(k).map((l) => l.url);
  for (const fout of ['/energieadvies', '/kennis/energiehandel-en-flexibiliteit',
    '/kennis/energieprestatie-meten', '/systeem-energieopslag']) {
    assert.ok(!routes.includes(fout), `${fout} is een valse verwantschap op de stam 'energie'`);
  }
});

test('de conversieknop telt NIET als interne link, en dat is gemeten en geen aanname', async () => {
  /* Het pilotbestand draagt één href="/…" — de knop naar `/aanvraag` — en de
     linkcontrole begint toch op nul. Dat is juist zolang de aanvraagreis met
     opzet buiten het routeregister valt; zou zij daar ooit in komen, dan is
     deze toets rood en hoort de controle die link wél te tellen. */
  const { UITGESLOTEN_MAPPEN } = await import('../../classificeer.mjs');
  assert.ok(UITGESLOTEN_MAPPEN.includes('aanvraag'),
    'de map aanvraag is niet meer uitgesloten; dan staat /aanvraag wél in het routeregister');
  assert.equal(indexRoutes().has('/aanvraag'), false, '/aanvraag is een INDEX-route geworden');

  const k = kandidaatVan('verplichting');
  const b = beslis(k, { nu: NU });
  const pilot = paginaHtml(k, b, b.conversie);
  const main = (pilot.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i) || [, ''])[1];
  const hrefs = [...main.matchAll(/<a\b[^>]*href="(\/[^"]*)"/gi)].map((m) => m[1]);
  assert.equal(hrefs.length, 1, `het pilotbestand draagt ${hrefs.length} interne hrefs in plaats van 1`);
  assert.match(hrefs[0], /^\/aanvraag/);
  const u = controleerArtefact(pilot, { kandidaat: k, publicatiegereed: false });
  assert.equal(u.interne_links.meting.intern, 0);
  /* En de conversiecontrole van §24 is wél groen: de knop bestaat en wordt door
     P5 gemeten. De twee controles meten dus twee verschillende dingen. */
  assert.equal(controleerKandidaat(k, b, pilot).controles.conversie.ok, true);
});

test('de twee lezers van routes.json beschrijven dezelfde routes, met en zonder streep', () => {
  /* `besluit.mjs` en `publicatiegereed.mjs` lezen beide data/seo/routes.json en
     filteren beide op staat INDEX, in een andere vorm en om een andere reden.
     Deze toets houdt vast dat zij niet uiteenlopen: zou een van de twee een
     ander filter krijgen, dan zou `isVrijgegeven()` een route vrijgeven die de
     linkcontrole niet bestaat vindt, of omgekeerd. */
  const reg = JSON.parse(readFileSync(join(WORTEL, 'data', 'seo', 'routes.json'), 'utf8'));
  const uitRegister = new Set((reg.routes || [])
    .filter((r) => r.staat === 'INDEX')
    .map((r) => `/${r.route}`.replace(/\/+$/, '') || '/'));
  assert.deepEqual([...indexRoutes()].sort(), [...uitRegister].sort());

  /* En de vrijgavekant leest dezelfde verzameling: een route die hier bestaat,
     is daar zonder streep bekend. `nieuws` is de enige vrijgegeven route. */
  assert.ok(indexRoutes().has('/nieuws'), 'de vrijgegeven route nieuws is geen INDEX-route meer');
});

test('elke productsleutel in de oplossingstabel wijst naar een bestaande INDEX-route', () => {
  const index = indexRoutes();
  for (const [product, route] of Object.entries(OPLOSSINGSROUTE_PER_PRODUCT)) {
    assert.ok(index.has(`/${route}`), `${product} → /${route} is geen INDEX-route`);
  }
});

/* ============================================================================
   7 · DE BATCH ALS GEHEEL — HET GETAL DAT STIL VERJAARDE
   ========================================================================== */

function batch(publicatiegereed) {
  const besluiten = beslisAlles(alleKandidaten(), { nu: NU });
  const rijen = [];
  for (const b of besluiten) {
    if (b.besluit.status !== STATUS.WACHT_OP_VRIJGAVE
      && b.besluit.status !== STATUS.GEPUBLICEERD) continue;
    const links = publicatiegereed ? interneLinksVoor(b.kandidaat) : [];
    rijen.push({
      kandidaat: b.kandidaat,
      besluit: b.besluit,
      html: paginaHtml(b.kandidaat, b.besluit, b.besluit.conversie, {
        publicatiegereed, interneLinks: links,
      }),
    });
  }
  return { rijen, uitslag: controleerBatch(rijen, { publicatiegereed }) };
}

test('BATCHSTAND reproduceert — het getal in de code is het getal van de meting', () => {
  /* G-4b5daa85: geen toets hield het aantal publicatiegerede pagina's vast, en
     daardoor stond er maanden '9 door alle zes poorten' terwijl de meting 8
     gaf. Deze toets rekent elk getal van BATCHSTAND opnieuw na. */
  const t = telling(beslisAlles(alleKandidaten(), { nu: NU }));
  assert.equal(t.kandidaten, BATCHSTAND.kandidaten);
  assert.equal(t.door, BATCHSTAND.door_alle_poorten);

  assert.equal(batch(false).uitslag.publicatiegereed, BATCHSTAND.alle_twaalf_pilot);
  assert.equal(batch(true).uitslag.publicatiegereed, BATCHSTAND.alle_twaalf_publicatiegereed);
});

test('DE PUBLICATIEGEREDE VARIANT HAALT MEER §24-CONTROLES DAN DE PILOTVARIANT', () => {
  /* De uitspraak die G-bea3d53e vraagt, als vergelijking en niet als belofte.
     ROOD OP DE OUDE CODE: daar bestond maar één variant. */
  const pilot = batch(false).uitslag;
  const gereed = batch(true).uitslag;
  assert.equal(pilot.kandidaten, gereed.kandidaten);
  assert.ok(gereed.publicatiegereed > pilot.publicatiegereed,
    `publicatiegereed ${gereed.publicatiegereed} tegenover pilot ${pilot.publicatiegereed}`);
  /* En per controle: geen enkele controle wordt in de publicatiegerede variant
     SLECHTER, op de twee na die in de pilotvorm juist de pilotvorm meten. */
  for (const c of CONTROLES_24) {
    if (['canonicals', 'structured_data', 'indexeerbaarheid'].includes(c.sleutel)) continue;
    assert.ok(gereed.per_controle[c.sleutel].ok >= pilot.per_controle[c.sleutel].ok,
      `${c.sleutel} gaat achteruit in de publicatiegerede variant`);
  }
  /* De interne links zijn de controle die in de pilotvorm NIET te halen is. */
  assert.equal(pilot.per_controle.interne_links.ok, 0);
  assert.ok(gereed.per_controle.interne_links.ok > 0);
});

test('controleerKandidaat noemt een niet-gedraaide poort nooit als een ja', () => {
  const k = kandidaatVan('verplichting');
  const b = beslis(k, { nu: NU });
  /* Een besluit waaruit een poort is weggehaald: de controle die erop leunt
     hoort false te zijn met de reden, en niet true bij gebrek aan bewijs. */
  const zonderP7 = { ...b, poorten: b.poorten.filter((p) => p.poort !== 'P7_BRONRECHTEN') };
  const u = controleerKandidaat(k, zonderP7, null);
  assert.equal(u.controles.bronrechten.ok, false);
  assert.match(u.controles.bronrechten.waarom, /niet gedraaid is geen ja/);
  /* En zonder bestand falen alle vijf artefactcontroles met diezelfde logica. */
  for (const sleutel of ARTEFACTCONTROLES) {
    assert.equal(u.controles[sleutel].ok, false, `${sleutel} is ok zonder bestand`);
    assert.match(u.controles[sleutel].waarom, /geen gerenderd bestand/);
  }
  assert.equal(u.publicatiegereed, false);
});

test('DE VOLLEDIGE HERBEOORDELING IS MOGELIJK, EN HAAR VERSCHIL MET DE STEEKPROEF IS VERANTWOORD', () => {
  /* §24 vraagt "Herbeoordeel alle bestaande publicatiekandidaten". Dat kon niet:
     elke geografische familie had een vaste steekproefgrens in haar
     functiesignatuur en de pilot gaf er geen opties aan mee.

     DE OUDE TITEL WAS 'ZIJ LEVERT GEEN ENKELE KANDIDAAT EXTRA' en die uitspraak
     was waar zolang P1_VRAAGBEWIJS 1.407 van de 1.472 kandidaten als eerste
     weerde: wat de steekproef niet zag, viel toch om op het register. Sinds §1
     van docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md weigert
     P1 niemand meer, en dan gaat de vergelijking tussen steekproef en volle
     populatie werkelijk ergens over.

     WAT ER NU WORDT GEMETEN, en het is scherper dan de oude gelijkheid: het
     verschil tussen beide runs moet VERANTWOORD zijn. Een kandidaat die de
     steekproef goedkeurt en de volle run niet, mag alleen omvallen op de
     vergelijking met een ANDERE KANDIDAAT uit diezelfde run — dat is
     onderlinge mededinging en die kan de steekproef per definitie niet zien.
     Valt hij om op iets anders, dan is de steekproef misleidend over de
     kwaliteit zelf en hoort deze toets rood te zijn.

     GEMETEN OP 8 DECEMBER 2026: de steekproef keurt /plaatsen/alkmaar goed, de
     volle run niet. Alle twaalf woonplaatskandidaten vallen daar om op
     P6_UNICITEIT tegen /regios/noord-holland/bloemendaal, met jaccard 0,2022
     tot 0,2464 — de gemeentekandidaat die eerder in de lijst staat, claimt de
     plek. Dat is de poort die zijn werk doet op een kandidaat die de
     steekproef niet kon kennen. */
  const families = Object.keys(FAMILIEBOUWERS);
  const ks = alleKandidaten({ steekproef: volledigeSteekproef(families) });
  assert.equal(ks.length, VOLLEDIGE_HERBEOORDELING.kandidaten);

  const perFamilie = {};
  for (const k of ks) perFamilie[k.familie] = (perFamilie[k.familie] || 0) + 1;
  assert.deepEqual(perFamilie, { ...VOLLEDIGE_HERBEOORDELING.per_familie });

  const t = telling(beslisAlles(ks, { nu: NU }));
  assert.equal(t.door, VOLLEDIGE_HERBEOORDELING.door_alle_poorten);
  assert.equal(t.per_poort_eerste.P1_VRAAGBEWIJS, VOLLEDIGE_HERBEOORDELING.eerste_weigering_p1);

  /* ══ DE VOLLEDIGE RUN LEVERT ÉÉN KANDIDAAT EXTRA, EN DAT IS VASTGELEGD ════
     Hier stond `assert.equal(t.door, BATCHSTAND.door_alle_poorten)` met de
     reden "de volledige run levert een ander aantal dan de steekproef; dan is
     de aanname tóch waar", plus een `deepEqual` op dezelfde URL's. Die
     gelijkheid gold zolang de steekproef en de volle populatie dezelfde
     winnaars gaven.

     Op 7 december 2026 is dat niet meer zo, en met een reden die niet uit de
     engine komt maar uit een besluit: §1 van
     docs/strategisch-dossier/12-opdracht-strategische-correctie.md zet de
     registerrij `Gemeente` op BOUWEN, en daarmee haalt
     /regios/noord-holland/bloemendaal alle acht poorten. Die gemeente zit NIET
     in de steekproef (die neemt per familie de eerste drie op
     gemeentecodeorde), dus de steekproef geeft 8 en de volle populatie 9.

     De toets meet nu de EIGENSCHAP in plaats van de gelijkheid: elke winnaar
     van de steekproef is ook winnaar in de volle run — dat is wat "de
     steekproef liegt niet" betekent — en het verschil is precies de
     gemeentekandidaat die de steekproef niet kon zien. Zou er een winnaar in
     de steekproef staan die de volle run NIET kiest, dan is de steekproef wél
     misleidend en wordt dit rood. */
  const volledig = beslisAlles(ks, { nu: NU })
    .filter((x) => x.besluit.status === STATUS.WACHT_OP_VRIJGAVE)
    .map((x) => x.kandidaat.url).sort();
  const steekproef = beslisAlles(alleKandidaten(), { nu: NU })
    .filter((x) => x.besluit.status === STATUS.WACHT_OP_VRIJGAVE)
    .map((x) => x.kandidaat.url).sort();

  /* ELKE WINNAAR DIE DE VOLLE RUN LAAT VALLEN, VALT OP EEN ANDERE KANDIDAAT.
     De urls van alle kandidaten uit de volle run zijn bekend; de weigering van
     een gemiste winnaar moet er een van noemen die niet hijzelf is. */
  const kandidaatUrls = new Set(ks.map((k) => k.url));
  const besluitPerUrl = new Map(beslisAlles(ks, { nu: NU }).map((x) => [x.kandidaat.url, x.besluit]));

  const gemist = steekproef.filter((u) => !volledig.includes(u));
  for (const u of gemist) {
    const b = besluitPerUrl.get(u);
    assert.ok(b, `${u} komt in de volledige run niet als kandidaat voor`);
    const poort = b.poorten.find((x) => !x.ok);
    assert.ok(poort, `${u} staat niet in de winnaars maar draagt ook geen weigering`);
    const genoemd = [...kandidaatUrls].filter((x) => x !== u && String(poort.waarom).includes(x));
    assert.ok(genoemd.length > 0,
      `${u} valt in de volledige run om op ${poort.poort} zonder dat de reden een andere `
      + `kandidaat noemt: "${String(poort.waarom).slice(0, 220)}". Dan is de steekproef misleidend `
      + 'over de kwaliteit zelf en niet alleen over de onderlinge mededinging.');
  }

  /* ══ TWEE EXTRA KANDIDATEN, ELK MET EEN EIGEN REDEN ══════════════════════
     Hier stond alleen `/regios/noord-holland/bloemendaal`. Op 8 december 2026
     kwam er één bij, en de oude foutmelding vroeg daar zelf een reden bij.

     /regios/noord-holland/bloemendaal — de gemeentekandidaat die het
     directiebesluit van 7 december 2026 heeft geopend. De steekproef kiest
     vier gemeenten en deze zit er niet bij.

     /bedrijventerreinen/aa-en-hunze — de vlag `bedrijventerreinrapportage`
     staat sinds 8 december 2026 aan, dus weigert P5_CONVERSIEWEG deze familie
     niet langer. Van de 3.646 terreinen claimt het EERSTE in de lijst de plek
     en vallen de rest op P6_UNICITEIT tegen die eerste; de steekproef van
     negentig kent aa-en-hunze niet en laat een van haar eigen drie terreinen
     doorkomen. Dat is precies de onderlinge mededinging die deze toets meet,
     en de keerzijde staat in de lus hierboven: de terreinkandidaat die de
     steekproef WEL goedkeurt, valt in de volle run om op een poort die een
     andere kandidaat bij naam noemt. */
  const extra = volledig.filter((u) => !steekproef.includes(u));
  assert.deepEqual(extra, ['/bedrijventerreinen/aa-en-hunze', '/regios/noord-holland/bloemendaal'],
    `de volledige run levert ${extra.length} kandidaat(en) die de steekproef niet ziet: `
    + `${extra.join(', ')}. Verwacht zijn de gemeentekandidaat uit het directiebesluit van `
    + '7 december 2026 en het eerste bedrijventerrein; staat er iets anders, dan hoort daar '
    + 'een eigen reden bij.');
  assert.equal(volledig.length, steekproef.length - gemist.length + extra.length);
});

test('elke poort van het besluit wordt door precies één §24-controle gelezen', () => {
  /* Zonder deze toets kan er een poort bijkomen die in de controlelijst nergens
     terugkomt, en dan belooft de lijst twaalf controles die niet alle acht
     poorten dekken. */
  const k = kandidaatVan('verplichting');
  const b = beslis(k, { nu: NU });
  const html = paginaHtml(k, b, b.conversie, { publicatiegereed: true, interneLinks: interneLinksVoor(k) });
  const u = controleerKandidaat(k, b, html, { publicatiegereed: true });
  const genoemd = new Set();
  for (const c of CONTROLES_24) {
    if (c.laag !== 'KANDIDAAT') continue;
    for (const [naam] of POORTEN) {
      if (c.waar.includes(naam)) genoemd.add(naam);
    }
  }
  for (const [naam] of POORTEN) {
    assert.ok(genoemd.has(naam), `poort ${naam} komt in geen enkele §24-controle terug`);
  }
  assert.equal(Object.keys(u.controles).length, 12);
});
