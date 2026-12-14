/* ============================================================================
   TOETSEN · DE EIGEN KOP VAN EEN GEMEENTEPAGINA (§23, G-482f7456)
   ----------------------------------------------------------------------------
   HET GAT. *"§23 'Geen plaatsnaamvervanging in generieke teksten' blijft op
   titel- en H1-niveau als afwijking vastgehouden: 339 van 431 titels delen één
   skelet en 343 één H1-skelet."*

   WAT HIER WORDT BEWAAKT, EN WAT MET OPZET NIET.

   NIET: een aantal. Er staat hieronder geen `=== 54` en geen `=== 12`. Die
   getallen horen in `data/seo/sjabloonuniciteit.json`, waar de ratel ze leest
   en waar poort 18 op blokkeert zodra zij veranderen. Een tweede plek met
   dezelfde getallen zou precies de val zijn die dit register heeft opgeheven,
   en een toets op een vast getal houdt de volgende verbetering tegen.

   WEL, als EIGENSCHAP:

     1. ELKE GEMEENTE KRIJGT EEN KOP. De terugval is onvoorwaardelijk; een
        gemeente zonder enig gemeten feit mag niet zonder titel of H1 vallen.
     2. GEEN KOP RUST OP EEN NIET-GEMETEN FEIT. Een tak onder de sterkgrens
        komt er niet in, en een netbeheerder die niet EENDUIDIG is ook niet —
        anders zou de kop één netbeheerder noemen waar er twee zijn.
     3. DE KOPPEN ZIJN WERKELIJK VERSCHILLEND NA NORMALISATIE. De skeletmaat
        van poort 18 wordt hier over de ECHTE registers gedraaid, en de uitkomst
        wordt AFGEDRUKT met de erkende stand ernaast. De assertie is dat de
        gemeten stand niet GROTER is dan de erkende — dezelfde richting als de
        ratel, zodat deze toets een verbetering nooit tegenhoudt.
     4. HET MERKACHTERVOEGSEL WIJKT VOOR DE LENGTEGRENS en niet omgekeerd.
     5. DE REGISTERS ZIJN COMPLEET: elke tak die Vibe bedient heeft een
        titelwoord, en elke vorm noemt het feit waarop zij rust.

   NUL NETWERKVERZOEKEN: alles komt uit de gecommitte bewijsbestanden.
   ========================================================================== */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  TAKWOORD, TITELVORMEN, H1VORMEN, MERKACHTERVOEGSEL, TITELGRENS,
  feitenVanGemeente, kopVoorGemeente, keurVormen, keurTakwoorden,
} from '../lib/gemeentekop.mjs';
import { stuurTakken, TAK_NAAR_SECTOR, LQ_STERK } from '../lib/regio-inhoud.mjs';

const lees = (p) => JSON.parse(readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8'));
const geo = lees('data/geo/gemeenten.json');
const GEMEENTEN = geo.gemeenten || geo;
const PROVINCIES = lees('data/geo/provincies.json').provincies || [];
const TAKKEN = lees('data/bewijs/bedrijfstakken.json').per_gemeente || {};
const NETBEHEER = lees('data/bewijs/netbeheerders.json').per_gemeente || {};
const TERREINEN = lees('data/bewijs/bedrijventerreinen.json').per_gemeente || {};
const PROJECTEN = lees('data/bewijs/projecten-geo.json').per_gemeente || {};
const ERKEND = lees('data/seo/sjabloonuniciteit.json').erkende_afwijking;

/* ============================================================================
   DE SKELETMAAT VAN POORT 18, HIER OVERGENOMEN
   ----------------------------------------------------------------------------
   DEZE TOETS LEEST DE POORT NIET IN. `scripts/seo/audit.mjs` is een
   opdrachtregelscript dat zijn poorten over de UITGELEVERDE pagina's draait;
   hem hier importeren zou een volledige ketenrun uitlokken. Wat hier wordt
   overgenomen is uitsluitend de NORMALISATIE, en zij staat erbij zodat het
   verschil zichtbaar is als de poort haar ooit verandert: plaatsnamen van vier
   tekens of langer worden «plaats», getallen worden «getal», en een rij van
   alleen plaatsnamen klapt samen.
   ========================================================================== */
const PLAATSEN = new Set();
for (const g of GEMEENTEN) PLAATSEN.add(String(g.naam).toLowerCase());
for (const p of PROVINCIES) PLAATSEN.add(String(p.naam).toLowerCase());

function skelet(t) {
  let x = String(t || '').toLowerCase().replace(/\s+/g, ' ').trim();
  for (const n of [...PLAATSEN].sort((a, b) => b.length - a.length)) {
    if (n.length < 4) continue;
    x = x.split(n).join('«plaats»');
  }
  return x
    .replace(/\d[\d.,]*/g, '«getal»')
    .replace(/«plaats»(\s*[-–—,|]\s*«plaats»)+/g, '«plaats»')
    .replace(/\s+/g, ' ')
    .trim();
}

/** De feiten van één gemeente, uit dezelfde registers die de generator leest. */
function feitenVoor(g, naam = g.naam) {
  const takken = stuurTakken(TAKKEN[g.gemeentecode]);
  const leidend = takken[0] || null;
  return feitenVanGemeente({
    naam,
    leidendeTak: leidend,
    leidendeTakIsSterk: Boolean(leidend) && leidend.lq >= LQ_STERK,
    netbeheerder: NETBEHEER[g.gemeentecode] || null,
    terreinen: TERREINEN[g.gemeentecode] || [],
    heeftWerk: Boolean(PROJECTEN[g.gemeentecode]),
  });
}

describe('de registers zijn compleet en leesbaar', () => {
  test('elke vorm noemt een feit en de laatste is een onvoorwaardelijke terugval', () => {
    const uit = keurVormen();
    assert.deepEqual(uit.bevindingen, []);
    console.log(`      ${TITELVORMEN.length} titelvormen, ${H1VORMEN.length} H1-vormen`);
  });

  test('elke bedrijfstak die Vibe bedient, heeft een titelwoord', () => {
    const uit = keurTakwoorden(TAK_NAAR_SECTOR);
    assert.deepEqual(uit.bevindingen, []);
    assert.equal(Object.keys(TAKWOORD).length, uit.gedekt);
  });

  test('geen titelwoord is langer dan de langste CBS-naam die het vervangt', () => {
    /* Het hele nut van TAKWOORD is dat het KORTER is. Een woord dat langer is
       dan de CBS-naam zou de lengtegrens juist dichterbij brengen. */
    const telang = [];
    for (const [sbi, woord] of Object.entries(TAKWOORD)) {
      const naam = Object.values(TAKKEN)
        .flatMap((r) => r.takken || [])
        .find((t) => String(t.sbi) === sbi)?.naam || null;
      if (naam && woord.length > naam.length) telang.push(`${sbi}: '${woord}' ≥ '${naam}'`);
    }
    assert.deepEqual(telang, []);
  });
});

describe('elke gemeente krijgt een kop, en geen kop rust op een niet-gemeten feit', () => {
  test('alle gemeenten leveren een niet-lege titel en H1', () => {
    const leeg = [];
    for (const g of GEMEENTEN) {
      const k = kopVoorGemeente(feitenVoor(g));
      if (!k.titel?.trim()) leeg.push(`${g.gemeentecode} titel`);
      if (!k.h1?.trim()) leeg.push(`${g.gemeentecode} h1`);
    }
    assert.deepEqual(leeg, []);
  });

  test('een tak ONDER de sterkgrens komt niet in de titel', () => {
    const zwak = { sbi: 307500, naam: 'industrie', lq: LQ_STERK - 0.01 };
    const f = feitenVanGemeente({ naam: 'X', leidendeTak: zwak, leidendeTakIsSterk: false });
    assert.equal(f.takwoord, null);
    assert.equal(kopVoorGemeente(f).titelvorm !== 'leidende_tak', true);
  });

  test('een netbeheerder die niet EENDUIDIG is, komt niet in de kop', () => {
    for (const zekerheid of ['OVERWEGEND', 'VERDEELD', undefined, null]) {
      const f = feitenVanGemeente({
        naam: 'X',
        netbeheerder: { zekerheid, netbeheerder: 'Liander', netbeheerder_naam: 'Liander N.V' },
      });
      assert.equal(f.netbeheerder_kort, null, `zekerheid ${zekerheid} hoort geen naam te geven`);
    }
    const eenduidig = feitenVanGemeente({
      naam: 'X',
      netbeheerder: { zekerheid: 'EENDUIDIG', netbeheerder: 'Liander', netbeheerder_naam: 'Liander N.V' },
    });
    /* DE KORTE NAAM, niet de statutaire: 'Liander N.V' is vier tekens langer en
       'Enexis Netbeheer B.V.' vijftien. */
    assert.equal(eenduidig.netbeheerder_kort, 'Liander');
  });

  test('het grootste terrein gaat op NETTO oppervlak, met bruto als terugval', () => {
    const f = feitenVanGemeente({
      naam: 'X',
      terreinen: [
        { naam: 'Groot bruto', ha_bruto: 90, ha_netto: 10 },
        { naam: 'Groot netto', ha_bruto: 50, ha_netto: 40 },
      ],
    });
    assert.equal(f.grootste_terrein, 'Groot netto');
    /* IBIS schrijft een onbekend netto oppervlak als 0; dan is bruto het enige
       getal dat er is. Met `??` in plaats van `||` zou 0 blijven staan. */
    const nul = feitenVanGemeente({
      naam: 'X',
      terreinen: [{ naam: 'Alleen bruto', ha_bruto: 80, ha_netto: 0 }, { naam: 'Klein', ha_bruto: 5, ha_netto: 4 }],
    });
    assert.equal(nul.grootste_terrein, 'Alleen bruto');
  });

  test('zonder enig feit valt de kop terug op de vorm van vóór deze ronde', () => {
    const f = feitenVanGemeente({ naam: 'Nergenshuizen' });
    const k = kopVoorGemeente(f);
    assert.equal(k.titelvorm, 'terugval');
    assert.equal(k.h1vorm, 'terugval');
    assert.equal(k.titel, `Zakelijke energie in Nergenshuizen${MERKACHTERVOEGSEL}`);
    assert.equal(k.h1, 'Batterijopslag en laadpalen voor bedrijven in Nergenshuizen');
  });
});

describe('het merkachtervoegsel wijkt voor de lengtegrens', () => {
  test('een korte titel houdt het merk, een lange raakt het kwijt', () => {
    const kort = kopVoorGemeente(feitenVanGemeente({ naam: 'Ede' }));
    assert.equal(kort.titel_merk, true);
    assert.ok(kort.titel.endsWith(MERKACHTERVOEGSEL));

    const lang = kopVoorGemeente(feitenVanGemeente({ naam: 'A'.repeat(60) }));
    assert.equal(lang.titel_merk, false);
    assert.equal(lang.titel.endsWith(MERKACHTERVOEGSEL), false);
    /* EN DE KERN BLIJFT HEEL. Het merk wijkt; het feit nooit. */
    assert.equal(lang.titel, lang.titelkern);
  });

  test('geen titel komt onnodig boven de grens', () => {
    const boven = [];
    for (const g of GEMEENTEN) {
      const k = kopVoorGemeente(feitenVoor(g));
      if (k.titel.length > TITELGRENS) boven.push({ naam: g.naam, lengte: k.titel.length });
    }
    /* EEN HARDE NUL KAN HIER NIET: 'Nuenen, Gerwen en Nederwetten' is alleen al
       29 tekens, en de naam korten zou de pagina onvindbaar maken. Wat hier
       wordt getoetst is dat de overschrijding niet aan het MERK ligt — elke
       titel boven de grens draagt het merk niet meer. */
    for (const b of boven) {
      const k = kopVoorGemeente(feitenVoor(GEMEENTEN.find((g) => g.naam === b.naam)));
      assert.equal(k.titel_merk, false, `${b.naam}: boven de grens MET merkachtervoegsel`);
    }
    console.log(`      ${boven.length} van ${GEMEENTEN.length} titels boven ${TITELGRENS} tekens`
      + `${boven.length ? `: ${boven.map((b) => `${b.naam} (${b.lengte})`).join(', ')}` : ''}`);
  });
});

describe('de koppen zijn na normalisatie werkelijk verschillend', () => {
  test('de grootste skeletgroep is niet groter dan de erkende stand', () => {
    const perTitel = new Map();
    const perH1 = new Map();
    for (const g of GEMEENTEN) {
      const k = kopVoorGemeente(feitenVoor(g));
      const t = skelet(k.titel);
      const h = skelet(k.h1);
      perTitel.set(t, (perTitel.get(t) || 0) + 1);
      perH1.set(h, (perH1.get(h) || 0) + 1);
    }
    const grootsteT = Math.max(...perTitel.values());
    const grootsteH = Math.max(...perH1.values());

    /* DE RICHTING IS DIE VAN DE RATEL. Kleiner mag altijd; groter niet. Daarom
       `<=` en geen `===`: een volgende verbetering wordt hier niet rood. Dat
       GROTER worden ook moet worden vastgelegd, doet poort 18 — die blokkeert
       in BEIDE richtingen en is de plek waar dat hoort. */
    assert.ok(grootsteT <= ERKEND.titel.grootste_groep,
      `de grootste titelgroep is ${grootsteT} en de erkende stand is `
      + `${ERKEND.titel.grootste_groep}; zet de nieuwe stand in `
      + 'data/seo/sjabloonuniciteit.json');
    assert.ok(grootsteH <= ERKEND.h1.grootste_groep,
      `de grootste H1-groep is ${grootsteH} en de erkende stand is ${ERKEND.h1.grootste_groep}`);

    console.log(`      ${perTitel.size} titelskeletten (grootste groep ${grootsteT}, erkend `
      + `${ERKEND.titel.grootste_groep}) · ${perH1.size} H1-skeletten (grootste groep `
      + `${grootsteH}, erkend ${ERKEND.h1.grootste_groep}) over ${GEMEENTEN.length} gemeenten`);
  });

  test('de H1 is per gemeente vrijwel uniek, want hij draagt een terreinNAAM', () => {
    const perH1 = new Map();
    for (const g of GEMEENTEN) {
      const h = skelet(kopVoorGemeente(feitenVoor(g)).h1);
      perH1.set(h, (perH1.get(h) || 0) + 1);
    }
    /* DE EIGENSCHAP, GEEN AANTAL: er zijn MEER H1-skeletten dan titelskeletten,
       omdat de H1 een naam draagt die per gemeente verschilt en de titel een
       takwoord dat 101 gemeenten delen. Zakt dat om, dan is de terreinnaam uit
       de H1 verdwenen. */
    const perTitel = new Set();
    for (const g of GEMEENTEN) perTitel.add(skelet(kopVoorGemeente(feitenVoor(g)).titel));
    assert.ok(perH1.size > perTitel.size,
      `H1-skeletten ${perH1.size} tegen titelskeletten ${perTitel.size}`);
  });

  test('het oude plaatsnaam-sjabloon is er niet meer', () => {
    /* HET SKELET DAT HET GAT BENOEMDE, letterlijk uit de oude stand van
       data/seo/sjabloonuniciteit.json: 'zakelijke energie in «plaats» | vibe
       energy'. Hij mag nog voorkomen — hij is de TERUGVAL — maar niet meer als
       de grootste groep. */
    const oud = 'zakelijke energie in «plaats» | vibe energy';
    const perTitel = new Map();
    for (const g of GEMEENTEN) {
      const t = skelet(kopVoorGemeente(feitenVoor(g)).titel);
      perTitel.set(t, (perTitel.get(t) || 0) + 1);
    }
    const nOud = perTitel.get(oud) || 0;
    const grootste = Math.max(...perTitel.values());
    assert.ok(nOud < grootste || nOud === 0,
      `het oude sjabloon draagt nog ${nOud} pagina's en dat is de grootste groep`);
    console.log(`      het oude sjabloon '${oud}' draagt nu ${nOud} van ${GEMEENTEN.length}`);
  });
});
