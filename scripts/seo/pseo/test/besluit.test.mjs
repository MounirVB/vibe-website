/* ============================================================================
   TOETSEN — DE PUBLICATIEBESLISSING
   ----------------------------------------------------------------------------
   Deze toetsen gaan over wat er NIET mag gebeuren. Een poort die alleen is
   getoetst op een geval dat hij doorlaat, is niet getoetst.

   De vier gevallen die de opdracht met zoveel woorden vraagt, staan hier elk
   met hun eigen naam:
     · een kandidaat zonder eigen inhoud wordt geweigerd           → P2
     · een kandidaat waarvan de rapportage ONVOLDOENDE_DATA geeft  → P4
     · twee kandidaten die elkaar kannibaliseren → hoogstens één   → P3
     · de publicatiebeslissing draagt altijd een reden             → alle
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

import {
  STATUS, STATUSVOLGORDE, POORTEN, POORTSTATUS,
  beslis, beslisAlles, telling, isVrijgegeven, waaromNietVrijgegeven, publicatiebesluit,
  p1Vraagbewijs, p2EigenInhoud, p3Kannibalisatie, p4Rapportagedekking,
  p5Conversieweg, p6Uniciteit,
} from '../besluit.mjs';
import { ADVIES } from '../entiteiten.mjs';
/* DE VLAGGENSTAND KOMT UIT HET REGISTER EN NIET UIT EEN DATUM IN EEN
   TOETSNAAM — zie de toelichting bij de bedrijventerreintoets onderaan. */
import { vlaggen } from '../../conversie.mjs';
import { dekkingVoor } from '../dekking.mjs';
import { alleKandidaten } from '../kandidaten.mjs';
import {
  PILOTDREMPEL, WORTEL, mainVan, tekstVan, bestaandePaginas as BESTAANDE,
} from '../overlap.mjs';

/* ----------------------------------------------------------------- bouwstenen
   Een kandidaat die ALLE poorten haalt, zodat elke toets hieronder precies één
   eigenschap kan slopen en zien wat er gebeurt. De feiten zijn met opzet
   onzinwoorden met een hoge entropie: zij komen in geen van de 448 bestaande
   pagina's voor, en de tekst is lang genoeg voor de veertig shingles die poort
   P6 minimaal eist.
   -------------------------------------------------------------------------- */
function vulling(n, stam) {
  const uit = [];
  for (let i = 0; i < n; i++) {
    uit.push(`${stam} regel ${i} met zqx${i}f een eigen reeks woorden die nergens anders in dit `
      + `corpus voorkomt en lang genoeg is om vijfwoordreeksen op te leveren voor nummer ${i}`);
  }
  return uit;
}

function goedeKandidaat(over = {}) {
  const stam = over._stam || 'qvx';
  return {
    familie: 'transportvorm',
    entiteitsleutel: `${stam}-proef`,
    route: `transportvormen/${stam}-proef`,
    url: `/transportvormen/${stam}-proef`,
    bestand: `transportvormen--${stam}-proef.html`,
    titel: `${stam} proefvorm bij een gemeten netbeheerder | Vibe Energy`,
    h1: `${stam} proefvorm: wat er gemeten is en wat u aanlevert`,
    beschrijving: `Een ${stam}-vorm met eigen gemeten gegevens, geen sjabloon.`,
    intentie_primair: `${stam} proefvorm`,
    intentie_secundair: [],
    paginatype: 'kennis',
    product: ['aansluiting'],
    geografie: { niveau: 'land', naam: 'Nederland', plaats: null },
    vastgoedcontext: null,
    vastgoedcontext_entiteit: 'pand',
    rapportagetype: 'ems-verkenning',
    rapportagetype_waarom: 'toets',
    rapportagetype_entiteit: 'pand',
    doorverwijzing_naar: null,
    cta_secundair: null,
    indexeerbaar: false,
    robots: 'noindex, nofollow',
    subjectmodule: 'netbeheerder',
    registerrij: 'NIEUW: Netbeheerprocedure x netbeheerder (non-firm ATO, GTV, congestiemanagement, capaciteitsbeperkingscontract, verzwaring, traforuimte, bouwaansluiting)',
    advies: ADVIES.BOUWEN,
    feiten: vulling(8, stam),
    bronnen: [{ naam: 'toetsbron', url: 'https://example.invalid/toets', opgehaald: '2026-11-30', http_status: 200 }],
    waarschuwingen: [],
    blokken: [
      { sleutel: 'wat', kop: 'Wat hier staat', alineas: [`Een ${stam}-vorm met eigen gemeten gegevens.`] },
      { sleutel: 'feiten', kop: 'De gemeten feiten', lijst: vulling(8, stam) },
    ],
    ...over,
  };
}

/* ------------------------------------------------------------- 1 · de ladder */

/* HET AANTAL STANDEN IS VAN TIEN NAAR TWAALF GEGAAN, EN DAT HOORT HIER TE
   STAAN. §24 somt twaalf controles op; zes poorten dekten er vijf van. P7
   (bronrechten) en P8 (actualiteit) zijn erbij gekomen, elk met een eigen
   weigerstand. De REGEL die deze twee toetsen bewaken is onveranderd: de ladder
   draagt elke stand één keer, en elke poort hoort bij precies één stand. Alleen
   de getallen 10 en 6 zijn met de uitbreiding meegegaan. */
test('de ladder heeft precies twaalf standen, van alleen-database tot gepubliceerd', () => {
  assert.equal(STATUSVOLGORDE.length, 12);
  assert.equal(STATUSVOLGORDE[0], STATUS.ALLEEN_DATABASE);
  assert.equal(STATUSVOLGORDE[11], STATUS.GEPUBLICEERD);
  assert.equal(new Set(STATUSVOLGORDE).size, 12, 'een stand komt twee keer voor');
});

test('elke poort heeft precies één stand, en elke weigerstand precies één poort', () => {
  assert.equal(POORTEN.length, 8);
  const standen = POORTEN.map(([naam]) => POORTSTATUS[naam]);
  assert.equal(new Set(standen).size, 8, 'twee poorten delen een stand');
  for (const s of standen) assert.ok(STATUSVOLGORDE.includes(s), `${s} staat niet op de ladder`);
  /* De omgekeerde kant: geen weigerstand zonder poort. Zonder deze regel kon er
     een stand op de ladder staan die niemand ooit zet. */
  const weiger = STATUSVOLGORDE.filter((s) => s.startsWith('GEWEIGERD_'));
  assert.equal(weiger.length, 8, `${weiger.length} weigerstanden tegenover 8 poorten`);
  for (const s of weiger) {
    assert.ok(standen.includes(s), `${s} is een weigerstand zonder poort die hem zet`);
  }
});

/* ---------------------------------------- 2 · de vier gevallen uit de opdracht */

test('EEN KANDIDAAT ZONDER EIGEN INHOUD WORDT GEWEIGERD', () => {
  const k = goedeKandidaat({ _stam: 'zin', feiten: [], blokken: [] });
  const b = beslis(k);
  assert.equal(b.status, STATUS.GEWEIGERD_GEEN_EIGEN_INHOUD);
  assert.equal(b.geweigerd_door, 'P2_EIGEN_INHOUD');
  assert.match(b.reden, /0 van de 0 feiten/);
});

test('twee eigen feiten is niet genoeg; de drempel van drie wordt afgedwongen', () => {
  const k = goedeKandidaat({ _stam: 'dri', feiten: vulling(2, 'dri') });
  const uit = p2EigenInhoud(k);
  assert.equal(uit.ok, false);
  assert.equal(uit.meting.eigen_feiten, 2);
  assert.equal(uit.meting.drempel, PILOTDREMPEL.min_eigen_feiten);

  const k3 = goedeKandidaat({ _stam: 'dri', feiten: vulling(3, 'dri') });
  assert.equal(p2EigenInhoud(k3).ok, true);
});

/* ============================================================================
   DE KOPPEN KOMEN UIT HET CORPUS EN STAAN HIER NIET OPGESCHREVEN
   ----------------------------------------------------------------------------
   HIER STONDEN DRIE LETTERLIJKE KOPPEN: 'Energie-infrastructuur voor bedrijven
   in Arnhem', 'in Ede' en 'in Nijmegen'. Dat waren GEPINDE VINDPLAATSEN, en op
   6 december 2026 hebben zij de reparatie tegengehouden die zij moesten
   bewaken: G-482f7456 gaf elke gemeentepagina een eigen H1 op een gemeten
   lokaal feit, waar die ene kop eerst op 343 pagina's hetzelfde was. Daarna
   stonden deze drie teksten nergens meer in het corpus, en de toets werd rood
   op een corpus dat RIJKER was geworden.

   WAT ER TE BEWAKEN IS, is de eigenschap: een kandidaat wiens "eigen feiten"
   alle drie al ergens op een bestaande pagina staan, haalt P2 niet. De koppen
   worden daarom bij het toetsen UIT HET CORPUS gelezen. De toets wordt nog
   steeds rood zodra P2 ophoudt het corpus te vergelijken — dan komen drie
   gelezen koppen er wél door.
   ========================================================================== */
function bestaandeKoppen(aantal) {
  const uit = [];
  for (const p of BESTAANDE()) {
    let html;
    try {
      html = readFileSync(join(WORTEL, p.bestand ?? p.pad ?? ''), 'utf8');
    } catch {
      continue;
    }
    const m = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    if (!m) continue;
    const kop = tekstVan(m[1]).trim();
    /* Minstens vijf woorden: korter levert geen shingle en kan dus per
       definitie niet "elders" staan. */
    if (kop.split(/\s+/).filter(Boolean).length < 5) continue;
    if (!uit.includes(kop)) uit.push(kop);
    if (uit.length === aantal) break;
  }
  return uit;
}

test('feiten die wel ergens staan tellen niet mee als eigen inhoud', () => {
  const koppen = bestaandeKoppen(3);
  assert.equal(koppen.length, 3,
    'er zijn minder dan drie bestaande koppen van vijf woorden; dan is deze eigenschap niet gemeten');
  const k = goedeKandidaat({ _stam: 'kop', feiten: koppen });
  const uit = p2EigenInhoud(k);
  assert.equal(uit.ok, false,
    `drie koppen van bestaande pagina’s zijn geen eigen inhoud (gelezen: ${koppen.join(' | ')})`);
});

test('een bron zonder url of zonder ophaaldatum is geen bron', () => {
  const zonderUrl = p2EigenInhoud(goedeKandidaat({ _stam: 'bru', bronnen: [{ naam: 'x' }] }));
  assert.equal(zonderUrl.ok, false);
  assert.match(zonderUrl.waarom, /url/);
  const zonderDatum = p2EigenInhoud(goedeKandidaat({
    _stam: 'brv', bronnen: [{ naam: 'x', url: 'https://example.invalid/x' }],
  }));
  assert.equal(zonderDatum.ok, false);
});

test('EEN KANDIDAAT WAARVAN DE RAPPORTAGE ONVOLDOENDE_DATA GEEFT WORDT GEWEIGERD', () => {
  /* De gemeten dekking voor entiteit `portefeuille` is ONVOLDOENDE_DATA: zonder
     objectlijst is er geen portefeuille om over te rapporteren. Zie
     scripts/seo/pseo/data/dekking.json. */
  const gemeten = dekkingVoor('portefeuille');
  assert.ok(gemeten, 'de dekkingsmeting voor portefeuille ontbreekt');
  assert.equal(gemeten.status, 'ONVOLDOENDE_DATA');

  const k = goedeKandidaat({
    _stam: 'prt', rapportagetype_entiteit: 'portefeuille', subjectmodule: 'portefeuille',
  });
  const uit = p4Rapportagedekking(k);
  assert.equal(uit.ok, false);
  assert.match(uit.waarom, /ONVOLDOENDE_DATA/);

  const b = beslis(k);
  assert.equal(b.status, STATUS.GEWEIGERD_GEEN_RAPPORTAGE);
  assert.equal(b.geweigerd_door, 'P4_RAPPORTAGEDEKKING');
});

test('een entiteit waarvoor NIETS is gemeten wordt ook geweigerd — geen standaardwaarde', () => {
  const k = goedeKandidaat({ _stam: 'nie', rapportagetype_entiteit: 'verblijfsobject' });
  assert.equal(dekkingVoor('verblijfsobject'), null);
  const uit = p4Rapportagedekking(k);
  assert.equal(uit.ok, false);
  assert.match(uit.waarom, /Niet gemeten is geen dekking/);
});

test('een rapportage die GEREED is maar niet over het ONDERWERP gaat, wordt geweigerd', () => {
  const k = goedeKandidaat({ _stam: 'ond', subjectmodule: 'portefeuille' });
  const gemeten = dekkingVoor('pand');
  assert.equal(gemeten.status, 'GEREED');
  assert.equal(gemeten.gereed.includes('portefeuille'), false);
  const uit = p4Rapportagedekking(k);
  assert.equal(uit.ok, false);
  assert.match(uit.waarom, /het ONDERWERP van/);
});

test('TWEE KANDIDATEN DIE ELKAAR KANNIBALISEREN LEVEREN ER HOOGSTENS ÉÉN OP', () => {
  const een = goedeKandidaat({ _stam: 'tw1' });
  /* Dezelfde kop en beschrijving, een andere url: dat is twee pagina's voor één
     zoekvraag. */
  const twee = goedeKandidaat({
    _stam: 'tw1',
    entiteitsleutel: 'tw1-tweede',
    route: 'transportvormen/tw1-tweede',
    url: '/transportvormen/tw1-tweede',
    bestand: 'transportvormen--tw1-tweede.html',
  });
  const uit = beslisAlles([een, twee]);
  const door = uit.filter((x) => x.besluit.status === STATUS.WACHT_OP_VRIJGAVE);
  assert.equal(door.length, 1, 'er kwamen er twee door');
  assert.equal(door[0].kandidaat.url, '/transportvormen/tw1-proef', 'de eerste hoort de plek te pakken');
  const tweedeBesluit = uit[1].besluit;
  assert.ok(
    [STATUS.GEWEIGERD_KANNIBALISEERT, STATUS.GEWEIGERD_TE_VEEL_OVERLAP].includes(tweedeBesluit.status),
    `de tweede kreeg ${tweedeBesluit.status}`
  );
  assert.match(tweedeBesluit.reden, /transportvormen\/tw1-proef/, 'de weigering noemt de eerste niet');
});

test('DE PUBLICATIEBESLISSING DRAAGT ALTIJD EEN REDEN, bij elke stand en elke poort', () => {
  const gevallen = [
    goedeKandidaat({ _stam: 'r01' }),
    goedeKandidaat({ _stam: 'r02', feiten: [], blokken: [] }),
    goedeKandidaat({ _stam: 'r03', registerrij: null, advies: ADVIES.ONGEMETEN }),
    goedeKandidaat({ _stam: 'r04', advies: ADVIES.AFWIJZEN }),
    goedeKandidaat({ _stam: 'r05', rapportagetype: 'netcongestieanalyse' }),
    goedeKandidaat({ _stam: 'r06', rapportagetype_entiteit: 'portefeuille' }),
    goedeKandidaat({ _stam: 'r07', url: '/regios/gelderland/arnhem' }),
  ];
  for (const k of gevallen) {
    const b = beslis(k);
    assert.ok(typeof b.reden === 'string' && b.reden.length > 20, `${k.url}: reden te kort`);
    assert.equal(b.poorten.length, POORTEN.length, `${k.url}: niet alle poorten gedraaid`);
    /* LENGTE IS GEEN LEESBAARHEID. Deze toets slaagde op 2026-11-30 terwijl de
       meest gebruikte weigering letterlijk '(p05 undefined)' afdrukte: een
       ontbrekende sleutel op een bevroren constante is 150 tekens lang en toch
       geen reden. De brede versie van deze grendel staat in
       test/naspeurbaarheid.test.mjs, over alle werkelijke kandidaten. */
    assert.doesNotMatch(b.reden, /\bundefined\b|\bNaN\b/, `${k.url}: reden met een gat erin`);
    for (const p of b.poorten) {
      assert.ok(typeof p.waarom === 'string' && p.waarom.length > 10,
        `${k.url} · ${p.poort}: geen leesbare reden`);
      assert.doesNotMatch(p.waarom, /\bundefined\b|\bNaN\b/,
        `${k.url} · ${p.poort}: de reden bevat undefined of NaN`);
      assert.equal(typeof p.ok, 'boolean');
    }
  }
});

/* ------------------------------------------------- 3 · de overige weigeringen */

test('zonder rij in het entiteitregister weigert P1 — de zoekvraag is niet gemeten', () => {
  const uit = p1Vraagbewijs(goedeKandidaat({ _stam: 'p1a', registerrij: null, advies: ADVIES.ONGEMETEN }));
  assert.equal(uit.ok, false);
  assert.match(uit.waarom, /349 pagina's, 29 klikken/);
});

test('AFWIJZEN en UITSTELLEN komen er niet door, BOUWEN wel', () => {
  assert.equal(p1Vraagbewijs(goedeKandidaat({ _stam: 'p1b', advies: ADVIES.AFWIJZEN })).ok, false);
  assert.equal(p1Vraagbewijs(goedeKandidaat({ _stam: 'p1c', advies: ADVIES.UITSTELLEN })).ok, false);
  assert.equal(p1Vraagbewijs(goedeKandidaat({ _stam: 'p1d', advies: ADVIES.BOUWEN })).ok, true);
});

test('een onbekend advies is geen toestemming', () => {
  const uit = p1Vraagbewijs(goedeKandidaat({ _stam: 'p1e', advies: 'MISSCHIEN' }));
  assert.equal(uit.ok, false);
});

test('PROEF levert precies één pagina per soort op; de tweede wordt geweigerd', () => {
  const rij = 'Energielabel C voor kantoren';
  const een = goedeKandidaat({ _stam: 'pf1', registerrij: rij, advies: ADVIES.PROEF });
  const twee = goedeKandidaat({
    _stam: 'pf2', registerrij: rij, advies: ADVIES.PROEF,
    url: '/transportvormen/pf2-proef', route: 'transportvormen/pf2-proef',
  });
  const uit = beslisAlles([een, twee]);
  assert.equal(uit[0].besluit.status, STATUS.WACHT_OP_VRIJGAVE);
  assert.equal(uit[1].besluit.status, STATUS.GEWEIGERD_VRAAGBEWIJS);
  assert.match(uit[1].besluit.reden, /bezet door \/transportvormen\/pf1-proef/);
});

test('een rapportagetype met een UITGEZETTE vlag komt er niet door', () => {
  /* HET VOORBEELD IS VERHUISD, de regel niet.

     Hier stond `netcongestieanalyse` met als grond "de naam belooft een
     uitspraak over netcongestie en dat is precies wat het document weigert".
     Dat weigert het document niet meer: gemeten voor Westblaak 100 Rotterdam
     draagt de netbeheerdermodule vier rijen met kleur, gebiedsnaam en
     meetdatum, en de vlag staat sinds 30 november 2026 aan.

     `portefeuillescan` draagt de blokkade nu, en op een eigen grond: de
     aanvraagreis verzamelt `portefeuille_csv` en `portefeuille_naam` niet, dus
     G3_REIS faalt. De REGEL die deze toets bewaakt is onveranderd — een
     uitgezette vlag komt niet door de pilotpoort. */
  const k = goedeKandidaat({ _stam: 'vlu', rapportagetype: 'portefeuillescan' });
  const uit = p5Conversieweg(k);
  assert.equal(uit.ok, false);
  assert.match(uit.waarom, /staat UIT/);
  assert.equal(beslis(k).status, STATUS.GEWEIGERD_GEEN_CONVERSIEWEG);
});

test('en een rapportagetype met een AANGEZETTE vlag komt er wél door de conversiepoort', () => {
  /* De tegenproef. Zonder deze kant zou P5 ook groen blijven wanneer hij ELKE
     kandidaat weigert, en dan is de poort hierboven geen poort maar een muur. */
  const k = goedeKandidaat({ _stam: 'vla', rapportagetype: 'netcongestieanalyse' });
  const uit = p5Conversieweg(k);
  assert.equal(uit.ok, true, `netcongestieanalyse hoort door P5 te komen: ${uit.waarom}`);
});

test('bedrijventerreinrapportage volgt zijn eigen vlag en niet een vastgelegde stand', () => {
  /* ══ DEZE TOETS PINDE EEN TOESTAND EN NIET DE REGEL ═══════════════════════
     Zij heette "komt er niet door — er is geen veld voor een terreinnaam" en
     eiste `/staat UIT/`. Twee dingen daarin zijn achterhaald. Het VELD bestaat
     sinds 6 december 2026 (`bedrijventerrein` in AANVRAAGVELDEN, en de reis
     verzamelt het), en de VLAG staat sinds 8 december 2026 aan: de
     terreinmodule levert een eigen hoofdstuk, dus belooft de naam niet langer
     een afbakening die er niet is.

     De REGEL die P5 bewaakt is onveranderd: een kandidaat komt door als zijn
     vlag aan staat en wordt geweigerd als zij uit staat. Die regel is hier nu
     tegen de vlag zelf gelegd in plaats van tegen een datum. Gaat de vlag ooit
     weer uit, dan verschuift deze toets mee in plaats van rood te worden —
     en de twee toetsen hierboven dekken beide uitkomsten al met een vlag die
     met opzet uit staat (portefeuillescan) en een die aan staat
     (netcongestieanalyse). */
  const k = goedeKandidaat({
    _stam: 'bdt', rapportagetype: 'bedrijventerreinrapportage', rapportagetype_entiteit: 'gebied',
    subjectmodule: 'gebied',
  });
  const uit = p5Conversieweg(k);
  const aan = vlaggen().vlaggen.bedrijventerreinrapportage?.aan === true;
  assert.equal(uit.ok, aan,
    `de vlag staat ${aan ? 'AAN' : 'UIT'} en P5 zegt ${uit.ok ? 'door' : 'geweigerd'}: ${uit.waarom}`);
  if (!aan) assert.match(uit.waarom, /staat UIT/);
});

test('een rapportagetype van de VERKEERDE entiteit komt er niet door', () => {
  const k = goedeKandidaat({ _stam: 'ent', rapportagetype: 'gebiedsrapportage' });
  const uit = p5Conversieweg(k);
  assert.equal(uit.ok, false);
  assert.match(uit.waarom, /hoort bij entiteit 'gebied'/);
});

test('P5 meldt het wanneer de knop MINDER belooft dan het onderwerp van de pagina', () => {
  const k = goedeKandidaat({ _stam: 'zwk', subjectmodule: 'wetgeving', rapportagetype: 'vastgoedenergieanalyse' });
  const uit = p5Conversieweg(k);
  assert.equal(uit.ok, true, 'minder beloven is toegestaan, zoals de terugval in conversie.mjs');
  assert.equal(uit.meting.belofte_zwakker_dan_onderwerp, true);
  assert.match(uit.waarom, /belooft minder/);
});

test('een pagina die te kort is om te meten wordt geweigerd en niet stil doorgelaten', () => {
  const k = goedeKandidaat({
    _stam: 'krt',
    blokken: [{ sleutel: 'wat', kop: 'Kort', alineas: ['Te kort.'] }],
  });
  const uit = p6Uniciteit(k);
  assert.equal(uit.ok, false);
  assert.match(uit.waarom, /onder de 40/);
});

test('een kandidaat die de tekst van een bestaande pagina overneemt, wordt geweigerd', () => {
  const tekst = tekstVan(mainVan(readFileSync(join(WORTEL, 'kennis', 'peak-shaving.html'), 'utf8')));
  const k = goedeKandidaat({
    _stam: 'kop',
    blokken: [{ sleutel: 'wat', kop: 'Overgenomen', alineas: [tekst] }],
  });
  const uit = p6Uniciteit(k);
  assert.equal(uit.ok, false);
  assert.ok(uit.meting.jaccard > PILOTDREMPEL.jaccard || uit.meting.dekking > PILOTDREMPEL.dekking);
});

/* --------------------------------------------- 4 · stand 10 is onbereikbaar */

test('GEPUBLICEERD is onbereikbaar zonder een regel van een mens in publicatiebesluit.json', () => {
  const k = goedeKandidaat({ _stam: 'pub' });
  const b = beslis(k);
  assert.equal(b.status, STATUS.WACHT_OP_VRIJGAVE);
  assert.match(b.reden, /wacht op een mens/);
  assert.equal(isVrijgegeven(k.route), false);
});

/* ============================================================================
   DEZE TOETS IS OMGEDRAAID TOEN DE CENTRALE VLAG LANDDE — 5 december 2026
   ----------------------------------------------------------------------------
   Hij heette "vrijgave vraagt TWEE dingen" en pinde `isVrijgegeven('nieuws')
   === true` met de omgeving van het moment. Sinds `scripts/vlaggen.mjs` bestaat
   zijn het DRIE dingen: een regel van een mens, de stand INDEX, en de centrale
   vlag `seo_publicatiebatches` — die publiek werkt en daarom standaard UIT
   staat (PROD-02: "onbedoelde publieke activering is niet mogelijk").

   DE OUDE VORM HIELD DE REPARATIE TEGEN. Hij pinde zijn OMGEVING in plaats van
   de KOPPELING, en werd daarmee rood door precies de verbetering die hij hoorde
   te meten. Deze vorm meet de koppeling: zonder vlag X, met vlag Y, met het
   besluitbestand als constante ertussen.
   ========================================================================== */
test('vrijgave vraagt DRIE dingen: een regel van een mens, een INDEX-route EN de centrale vlag', () => {
  const besluit = publicatiebesluit();
  /* `nieuws` staat wél in `vrijgegeven` en is wél INDEX. */
  assert.ok(besluit.vrijgegeven.nieuws, 'de vrijgaveregel voor nieuws is verdwenen');

  const oud = process.env.VLAG_SEO_PUBLICATIEBATCHES;
  try {
    /* MET de vlag: de twee oude voorwaarden gelden onverkort. */
    process.env.VLAG_SEO_PUBLICATIEBATCHES = 'aan';
    assert.equal(isVrijgegeven('nieuws'), true,
      'met de vlag aan hoort een vrijgegeven INDEX-route vrij te zijn');
    /* Een route die niemand heeft vrijgegeven, is niet vrijgegeven — ook niet
       als hij toevallig bestaat en ook niet met de vlag aan. */
    assert.equal(isVrijgegeven('contact'), false);
    assert.match(waaromNietVrijgegeven('contact'), /publicatiebesluit\.json/);

    /* ZONDER de vlag: niets is vrij, ook niet wat een mens heeft vrijgegeven. */
    process.env.VLAG_SEO_PUBLICATIEBATCHES = 'uit';
    assert.equal(isVrijgegeven('nieuws'), false,
      'met de vlag uit hoort GEEN enkele route vrij te zijn');
    assert.match(waaromNietVrijgegeven('nieuws'), /VLAG_SEO_PUBLICATIEBATCHES/,
      'de reden hoort de variabele te noemen die hem opent');

    /* EN HET BESLUIT IS NIET GEWIST. Een vlag die het bestand zou leegmaken,
       snijdt de weg terug af. */
    assert.ok(publicatiebesluit().vrijgegeven.nieuws,
      'de vlag hoort het besluit van een mens niet weg te halen');

    /* DE STANDAARD IS UIT, en dat is de acceptatie van PROD-02 en geen
       toevalligheid van deze werkboom. */
    delete process.env.VLAG_SEO_PUBLICATIEBATCHES;
    assert.equal(isVrijgegeven('nieuws'), false,
      'zonder omgevingsvariabele hoort deze publiek werkende vlag UIT te staan');

    /* EN EEN ONLEESBARE WAARDE ZET HEM NIET AAN. `misschien` is geen `aan`. */
    process.env.VLAG_SEO_PUBLICATIEBATCHES = 'misschien';
    assert.equal(isVrijgegeven('nieuws'), false,
      'een onleesbare waarde hoort nooit als aan te lezen');
  } finally {
    if (oud === undefined) delete process.env.VLAG_SEO_PUBLICATIEBATCHES;
    else process.env.VLAG_SEO_PUBLICATIEBATCHES = oud;
  }
});

test('geen enkele kandidaat van de pilot bereikt GEPUBLICEERD', () => {
  const uit = beslisAlles(alleKandidaten());
  assert.equal(uit.filter((x) => x.besluit.status === STATUS.GEPUBLICEERD).length, 0);
});

/* --------------------------------------------------------- 5 · de telling */

test('de telling sluit: door plus geweigerd is het aantal kandidaten', () => {
  const uit = beslisAlles(alleKandidaten());
  const t = telling(uit);
  assert.equal(t.door + t.geweigerd, t.kandidaten);
  assert.equal(
    Object.values(t.per_status).reduce((a, b) => a + b, 0), t.kandidaten,
    'de standen tellen niet op tot het aantal kandidaten'
  );
  assert.equal(
    Object.values(t.per_poort_eerste).reduce((a, b) => a + b, 0), t.geweigerd,
    'de eerste weigeringen tellen niet op tot het aantal geweigerde kandidaten'
  );
});

test('de pilot keurt niet alles goed — dan zouden er geen poorten zijn', () => {
  const t = telling(beslisAlles(alleKandidaten()));
  assert.ok(t.kandidaten >= 30, `maar ${t.kandidaten} kandidaten; de opdracht vraagt er minstens 30`);
  assert.ok(t.door > 0, 'geen enkele kandidaat komt door — dan meet de engine niets');
  assert.ok(t.door < t.kandidaten, 'alles goedgekeurd: de poorten doen niets');
  /* ══ MEER DAN ÉÉN FAMILIE, GETELD OVER ALLES WAT DE ENGINE OOIT GOEDKEURDE
     Hier stond deze assertie op de HUIDIGE doorgelatenen, en dat werkte zolang
     de engine niets publiceerde. Sinds 8 december 2026 staan acht van zijn
     winnaars live, en een gepubliceerde kandidaat wijst zichzelf af: zijn
     feiten zitten dan in het corpus waartegen P2 hem meet. Wat er overblijft
     zijn de kandidaten uit families die nog NIET aan de beurt waren — gemeten
     drie, alle drie transportvormen — en dan meldt deze toets "alles komt uit
     één familie" terwijl de engine juist drie families heeft goedgekeurd.

     De eigenschap die telt is: de engine keurt niet maar één soort goed. Die
     wordt nu gemeten over de huidige winnaars PLUS het publicatieverslag in
     data/seo/kandidaatselectie.json, want dat register bewaart per
     gepubliceerde kandidaat zijn familie en zijn volledige poortoordeel van
     vóór publicatie. Zou de engine ooit werkelijk op één familie vastlopen,
     dan telt dit nog steeds één en wordt het rood. */
  const families = new Set(
    Object.entries(t.per_familie).filter(([, v]) => v.door > 0).map(([f]) => f)
  );
  const selectiepad = join(WORTEL, 'data', 'seo', 'kandidaatselectie.json');
  if (existsSync(selectiepad)) {
    const sel = JSON.parse(readFileSync(selectiepad, 'utf8'));
    for (const k of sel.kandidaten || []) {
      if (k.staat === 'INDEX' && k.familie) families.add(k.familie);
    }
  }
  assert.ok(
    families.size >= 2,
    `alles komt uit één familie (${[...families].join(', ') || 'geen'}). Geteld over de huidige `
    + 'doorgelatenen plus het publicatieverslag; een engine die maar één soort goedkeurt, meet niets.'
  );
});

/* WELKE POORTEN IN DE ECHTE POPULATIE NIEMAND WEIGEREN — EEN LIJST EN GEEN
   UITZONDERING.
   Een poort die nooit vuurt, meet niets; dat is de regel die deze toets
   bewaakt. P7_BRONRECHTEN weigert op 3 december 2026 geen van de 84
   kandidaten, en dat is de JUISTE uitkomst: hij weigert alleen wanneer een bron
   geen gemeten rechtspositie heeft, en voor elke bron die de elf families lezen
   bestaat er een post in RECHTEN of in BUITEN_RECHTEN. Hij blijft een grendel
   voor een NIEUWE familie of een nieuwe bron, en dat hij werkelijk kan weigeren
   is aangetoond in test/publicatiegereed.test.mjs op een familie zonder
   bronsleutel.

   P1_VRAAGBEWIJS STAAT ER SINDS 8 DECEMBER 2026 BIJ, en de reden is een
   BESLUIT en geen verzwakking. §1 van
   docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md zet alle
   entiteitstypen en paginafamilies op ACTIEF ONTWIKKELEN en zegt: "Een
   ontbrekende registerrij is geen reden om een relevante categorie niet te
   onderzoeken of ontwikkelen." Daarmee is zoekvraag een PRIORITERINGSGEGEVEN
   geworden en geen blokkade; P1 rapporteert de meting nog voluit — met het
   besluit ernaast — maar weigert er niemand meer op.

   DAT HIJ WERKELIJK KAN WEIGEREN, BLIJFT AANGETOOND. In
   test/directiebesluiten.test.mjs krijgt `adviesVoor()` een besluitenbestand
   ZONDER dat overkoepelende besluit mee, en dan levert elke rij weer haar
   eigen advies en een onbekende rij ONGEMETEN. Trekt de directie het besluit
   in, dan grendelt deze poort weer. Zonder die tegenproef zou 'P1 weigert
   niemand' niet te onderscheiden zijn van 'P1 is uitgezet'.

   DEZE LIJST IS EEN VERZAMELING EN GEEN ONDERGRENS. Komt er een poort bij die
   niemand weigert, dan is deze toets rood tot iemand hem hier opschrijft mét de
   reden — precies zoals het hoort. Gaat een poort uit de lijst wél weigeren,
   dan is de toets óók rood, want dan is de reden hierboven niet meer waar. */
/* P5_CONVERSIEWEG IS OP 8 DECEMBER 2026 STIL GEWORDEN, en de lijst hierboven
   zegt zelf wat er dan hoort te gebeuren: opschrijven mét de reden.

   DE REDEN. P5 weigerde in de pilot precies één soort kandidaat: de
   bedrijventerreinfamilie, omdat de vlag `bedrijventerreinrapportage` UIT
   stond. Die vlag staat sinds 8 december 2026 AAN — de terreinmodule levert
   een eigen hoofdstuk, dus belooft de naam niet langer een afbakening die er
   niet is — en daarmee heeft de poort in deze kandidatenlijst niets meer te
   weigeren. Gemeten dezelfde dag: P2 19, P3 29, P4 3, P6 41, P8 6, en
   P1/P5/P7 nul.

   DAT HIJ WERKELIJK KAN WEIGEREN, BLIJFT AANGETOOND, en met twee toetsen
   hierboven in dit bestand: `portefeuillescan` (vlag uit) wordt geweigerd met
   /staat UIT/, `netcongestieanalyse` (vlag aan) komt door, en een
   rapportagetype van de verkeerde entiteit wordt ook geweigerd. Zonder die
   tegenproeven zou 'P5 weigert niemand' niet te onderscheiden zijn van 'P5 is
   uitgezet'. Gaat er een vlag weer uit en weigert P5 weer, dan wordt deze
   toets rood — en dan hoort deze regel er weer af. */
const POORTEN_ZONDER_WEIGERING = ['P1_VRAAGBEWIJS', 'P5_CONVERSIEWEG', 'P7_BRONRECHTEN'];

test('elke poort weigert in de pilot minstens één kandidaat, op een benoemde lijst na', () => {
  const t = telling(beslisAlles(alleKandidaten()));
  const stil = [];
  for (const [naam] of POORTEN) {
    if (t.per_poort_alle[naam] === 0) stil.push(naam);
  }
  assert.deepEqual(
    stil.sort(), [...POORTEN_ZONDER_WEIGERING].sort(),
    `de poorten die niemand weigeren zijn ${stil.join(', ') || '(geen)'}; verwacht `
    + `${POORTEN_ZONDER_WEIGERING.join(', ')}. Een poort die niemand weigert, is niet aangetoond`
  );
});
