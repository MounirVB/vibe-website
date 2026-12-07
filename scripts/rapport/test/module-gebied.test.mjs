/* ============================================================================
   HET GEBIEDSPROFIEL — TESTS DIE HET VERKEERDE BLAD AFKEUREN
   ----------------------------------------------------------------------------
   OVERWEGEND NEGATIEF, om dezelfde reden als in `licentiepoort.test.mjs`: een
   module die alleen op een goed geval wordt getoetst, bewijst niets. Wat hier
   bewezen moet worden is dat dit blad LIEVER NIETS afdrukt dan een getal
   waarvan de lezer de noemer niet kan zien.

   De vier die het meest kosten wanneer zij wegvallen:

     · een getal zonder dekking. Een som van 123.456 m² die over een onbekend
       aantal panden loopt, leest als een gebiedsmeting en is er geen.
     · een lege aggregatie die als nullen op papier komt. Nul panden, een
       geweigerde bbox en een onbereikbare bron zien er in een tabel identiek
       uit; alleen de reden onderscheidt ze.
     · een getal dat elders is gemeten en in de kolom van dit gebied belandt.
       Daarom staat op dit blad geen opbrengst in kWh: die vraagt een meting op
       een coördinaat.
     · het blad op het verkeerde rapport. Een gebiedstelling naast een
       pandrapportage leest als een uitspraak over dat pand.

   GEEN NETWERK. De aggregatie loopt via `_zetHaalVoorTests()` van
   `adapters/bag-aggregatie.mjs`, met vastgelegde antwoorden in de vorm die daar
   is gemeten: `resultType=hits` antwoordt in XML met `numberMatched`, de
   featureroute in GeoJSON. De module zelf is synchroon en raakt het netwerk
   nooit — dat is een eigenschap die hieronder ook wordt getoetst.
   ========================================================================== */
import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import { STATUS } from '../bronnen.mjs';
import { MODULESTATUS } from '../contracten.mjs';
import {
  _zetHaalVoorTests, METHODE,
} from '../adapters/bag-aggregatie.mjs';
import {
  gebiedModule, vulGebiedsaggregatie, dekking, FEITSLEUTEL, SLEUTEL, M2_PER_KWP,
} from '../module-gebied.mjs';

afterEach(() => _zetHaalVoorTests(null));

/* ------------------------------------------------------------- het harnas */

/** Een nagebootste WFS. Hits en features apart, en de bodies worden bewaard. */
function stubBag({ hits = null, features = null } = {}) {
  const aanroepen = [];
  let hitsTeller = 0;
  _zetHaalVoorTests(async (url, opties = {}) => {
    const body = opties.body || '';
    const isHits = /resultType="hits"/.test(body);
    aanroepen.push({ url, body, isHits });
    if (isHits) {
      hitsTeller += 1;
      return typeof hits === 'function' ? hits(body, hitsTeller) : hits;
    }
    return typeof features === 'function' ? features(body) : features;
  });
  return aanroepen;
}

const HITS = (n) => ({
  ok: true, status: 200, ct: 'text/xml; charset=UTF-8',
  body: '<?xml version="1.0"?><wfs:FeatureCollection xmlns:wfs="http://www.opengis.net/wfs/2.0" '
    + `timeStamp="2026-11-30T00:00:00" numberMatched="${n}" numberReturned="0"></wfs:FeatureCollection>`,
});

const FEATURES = (lijst) => ({
  ok: true, status: 200, ct: 'application/json',
  body: { type: 'FeatureCollection', name: 'pand', features: lijst },
});

const vierkant = (x, y, zijde) => ({
  type: 'Polygon',
  coordinates: [[[x, y], [x + zijde, y], [x + zijde, y + zijde], [x, y + zijde], [x, y]]],
});

/** Een pand van 10 bij 10 meter, dus 100 m² grondvlak. */
let teller = 0;
function pand(bouwjaar, { geometrie = true } = {}) {
  teller += 1;
  return {
    type: 'Feature',
    properties: { identificatie: `p${teller}`, bouwjaar, gebruiksdoel: 'woonfunctie' },
    geometry: geometrie ? vierkant(190000 + teller * 20, 442000, 10) : null,
  };
}

const GEBIED = vierkant(190000, 442000, 500);
const BBOX_RD = [190000, 442000, 190500, 442500];
const BBOX_GRADEN = [5.9, 51.98, 5.91, 51.99];
const CTX = { vastgoedtype: 'gebied', entiteit: 'gebied', collectief: true, rol: 'gemeente' };

/** De feitenstap, zoals de engine hem straks aanroept. */
async function feitenMet(opties) {
  return vulGebiedsaggregatie({ _aanvraag: { vastgoedtype: 'gebied' } }, opties);
}

/** Een handgemaakt omhulsel, voor de gevallen die de bron niet kan maken. */
function feitenUitWaarde(waarde, extra = {}) {
  return {
    _aanvraag: { vastgoedtype: 'gebied' },
    [FEITSLEUTEL]: {
      status: STATUS.GEMETEN, waarde, opgehaald: '2026-11-30',
      bron: 'PDOK BAG WFS (bag:pand)', ...extra,
    },
  };
}

/* ALLE TEKST die dit blad afdrukt, inclusief de bijlage. Een blad dat een
   verboden getal in zijn bijlage zet, is net zo fout als een blad dat het in
   een kerncijfer zet, dus de poorten hieronder kijken naar deze tekst. */
function tekstVan(m) {
  const uitBlok = (b) => [
    b.kop, b.tekst, b.voet,
    ...(b.kolommen || []),
    ...(b.rijen || []).flat(),
    ...(b.regels || []).flatMap((r) => [r.label, r.waarde, r.bron]),
    ...(b.kpis || []).flatMap((k) => [k.label, k.waarde, k.herkomst]),
    ...(b.stappen || []).flatMap((s) => [s.wie, s.wat, s.waarom]),
    ...(b.soort === 'grafiek' ? [b.svg] : []),
  ];
  return [
    m.naam, m.waarom,
    ...(m.blokken || []).flatMap(uitBlok),
    ...(m.bijlage?.blokken || []).flatMap(uitBlok),
  ].filter(Boolean).map(String).join(' · ');
}

/** De cellen en kerncijfers waarin een getal met een eenheid staat. */
function getalregels(m) {
  const uit = [];
  for (const b of [...(m.blokken || []), ...(m.bijlage?.blokken || [])]) {
    for (const k of b.kpis || []) uit.push({ waar: `kpi ${k.label}`, waarde: String(k.waarde), toelichting: k.herkomst });
    for (const r of b.rijen || []) uit.push({ waar: `rij ${r[0]}`, waarde: String(r[1]), toelichting: `${r[2] || ''} ${b.voet || ''}` });
  }
  return uit;
}

/* Het goede geval: acht panden, zeven met een contour van 100 m², zeven met
   een bouwjaar. Eén pand zonder bouwjaar EN zonder contour, want een gebied
   zonder gaten in de registratie bestaat niet en een module die daarop niet
   wordt getoetst, is niet getoetst. */
const ACHT_PANDEN = () => [
  pand(1930), pand(1960), pand(1960), pand(1980),
  pand(1998), pand(2010), pand(2020), pand(null, { geometrie: false }),
];

async function goedeFeiten() {
  stubBag({ hits: HITS(8), features: FEATURES(ACHT_PANDEN()) });
  return feitenMet({ polygoon: GEBIED, gebied: { soort: 'gemeente', naam: 'Arnhem', code: 'GM0202' }, peiljaar: 2026 });
}

/* ========================================================================== */
describe('gebiedModule — wanneer dit blad NIET bestaat', () => {
  test('bij een pandrapportage is de module LEEG met de reden', async () => {
    const feiten = await goedeFeiten();
    const m = gebiedModule(feiten, { vastgoedtype: 'bedrijfspand', entiteit: 'pand' });
    assert.equal(m.status, MODULESTATUS.LEEG);
    assert.equal(m.blokken.length, 0, 'een leeg blad heeft geen blokken');
    assert.equal(m.bronnen.length, 0, 'een leeg blad draagt geen bron in het colofon');
    assert.match(m.waarom, /één pand/);
    assert.match(m.waarom, /niet over een gebied/);
    /* De telling stond in de feiten en mag er NIET uit lekken: 8 panden over
       een gebied naast een rapport over één pand leest als een uitspraak over
       dat pand. */
    assert.ok(!/\d/.test(tekstVan(m)), `geen enkel getal mag hier staan: ${tekstVan(m)}`);
  });

  test('bij een portefeuillerapportage ook, met een andere reden', async () => {
    const feiten = await goedeFeiten();
    const m = gebiedModule(feiten, { vastgoedtype: 'portefeuille', entiteit: 'portefeuille' });
    assert.equal(m.status, MODULESTATUS.LEEG);
    assert.match(m.waarom, /portefeuille/);
  });

  test('zonder vastgoedtype wordt niet zomaar een gebiedsrapportage aangenomen', async () => {
    const feiten = await goedeFeiten();
    const m = gebiedModule(feiten, {});
    assert.equal(m.status, MODULESTATUS.LEEG);
    assert.match(m.waarom, /geen vastgoedtype/);
  });

  test('de sleutel en de naam staan vast, ook in de lege staat', () => {
    const m = gebiedModule({}, {});
    assert.equal(m.sleutel, SLEUTEL);
    assert.equal(m.sleutel, 'gebied');
    assert.ok(m.naam && typeof m.naam === 'string');
  });
});

/* ========================================================================== */
describe('gebiedModule — een lege aggregatie levert geen nullen', () => {
  test('nul panden is een lege staat met reden, geen tabel met nullen', async () => {
    stubBag({ hits: HITS(0) });
    const feiten = await feitenMet({ polygoon: GEBIED });
    assert.equal(feiten[FEITSLEUTEL].status, STATUS.ONBEKEND);

    const m = gebiedModule(feiten, CTX);
    assert.equal(m.status, MODULESTATUS.LEEG);
    assert.equal(m.blokken.length, 0);
    assert.ok(m.waarom.length > 40, 'de reden moet een reden zijn en geen woord');
    assert.ok(!/\b0\b|\bnul panden\b/.test(tekstVan(m)), `geen nullen op papier: ${tekstVan(m)}`);
    assert.match(m.waarom, /geen panden/);
    assert.match(m.waarom, /geen nul/, 'het verschil tussen "nul" en "niet geteld" moet erin staan');
  });

  test('een geweigerde bbox in graden levert geen leeg gebied maar een reden', async () => {
    const aanroepen = stubBag({ hits: HITS(0) });
    const feiten = await feitenMet({ bbox: BBOX_GRADEN });
    assert.equal(aanroepen.length, 0, 'de bron hoort hiervoor niet te worden aangeroepen');

    const m = gebiedModule(feiten, CTX);
    assert.equal(m.status, MODULESTATUS.LEEG);
    assert.equal(m.blokken.length, 0);
    assert.match(m.waarom, /Rijksdriehoek|graden/);
  });

  test('een storing met HTTP 200 wordt geen gebied zonder panden', async () => {
    /* Een onderhoudspagina met status 200. De adapter maakt hier FOUT van; het
       blad moet dat als storing doorgeven en niet als uitkomst. */
    stubBag({ hits: { ok: true, status: 200, ct: 'text/html', body: '<html>onderhoud</html>' } });
    const feiten = await feitenMet({ polygoon: GEBIED });
    assert.equal(feiten[FEITSLEUTEL].status, STATUS.FOUT);

    const m = gebiedModule(feiten, CTX);
    assert.equal(m.status, MODULESTATUS.LEEG);
    assert.equal(m.blokken.length, 0);
    assert.ok(!/\b0\b/.test(tekstVan(m)));
    assert.match(m.waarom, /telling/);
  });

  test('zonder aggregatie in de feiten zegt het blad dát, en niet "geen panden"', () => {
    const m = gebiedModule({ _aanvraag: { vastgoedtype: 'gebied' } }, CTX);
    assert.equal(m.status, MODULESTATUS.LEEG);
    assert.equal(m.blokken.length, 0);
    assert.match(m.waarom, /geen BAG-telling uitgevoerd/);
    assert.ok(!/geen panden/.test(m.waarom), 'niet gemeten is iets anders dan niets gevonden');
  });

  test('een blokkade in de feiten telt zwaarder dan een aggregatie', async () => {
    const feiten = await goedeFeiten();
    feiten._blokkade = 'er is geen gemeente vastgesteld en geen gemeente opgegeven';
    const m = gebiedModule(feiten, CTX);
    assert.equal(m.status, MODULESTATUS.LEEG);
    assert.match(m.waarom, /geen gebied vastgesteld/);
  });

  test('een telling zonder methode is geen telling', () => {
    const feiten = feitenUitWaarde({
      gebied: { methode: 'IETS_NIEUWS' }, panden_totaal: 1200,
      peildatum: '2026-11-30', peiljaar: 2026,
      bouwjaar: { methode: METHODE.UIT_FEATURES, klassen: [{ sleutel: 'x', label: 'tot 1945', panden: 1200 }], na_peiljaar: 0, onbekend: 0 },
    });
    const m = gebiedModule(feiten, CTX);
    assert.equal(m.status, MODULESTATUS.LEEG);
    assert.equal(m.blokken.length, 0);
    assert.match(m.waarom, /methode/);
    assert.ok(!/1\.200/.test(tekstVan(m)), 'het getal mag niet meereizen zonder zijn methode');
  });
});

/* ========================================================================== */
describe('gebiedModule — elk getal draagt zijn dekking', () => {
  test('het goede geval: kerncijfers, verdeling, oppervlak en bijlage', async () => {
    const m = gebiedModule(await goedeFeiten(), CTX);
    assert.equal(m.status, MODULESTATUS.GEREED);
    assert.ok(m.blokken.length >= 5, 'dit blad hoort uit meer dan een tabel te bestaan');
    assert.deepEqual(m.bronnen.filter((b) => /BAG/.test(b)).length > 0, true);

    const t = tekstVan(m);
    assert.match(t, /Panden in dit gebied/);
    assert.match(t, /\b8\b/, 'de telling zelf moet erin staan');
    /* Zeven contouren van 100 m². De som en de dekking horen bij elkaar in
       dezelfde regel te staan. */
    assert.match(t, /700 m²/);
    assert.match(t, /over 7 van de 8 panden \(88 %\)/);
    assert.match(t, new RegExp(`${700 / M2_PER_KWP} kWp`));
    assert.ok(m.bijlage?.blokken?.length, 'de technische verantwoording hoort in de bijlage');
  });

  test('ELK kerncijfer draagt een herkomstregel', async () => {
    const m = gebiedModule(await goedeFeiten(), CTX);
    const kpis = m.blokken.filter((b) => b.soort === 'kpi').flatMap((b) => b.kpis);
    assert.ok(kpis.length >= 2);
    for (const k of kpis) {
      assert.ok(k.label, 'een getal zonder label zegt niets');
      assert.ok(k.herkomst && k.herkomst.length > 15, `kerncijfer '${k.label}' draagt geen herkomst`);
    }
  });

  test('ELKE tabel met getallen draagt een voet', async () => {
    const m = gebiedModule(await goedeFeiten(), CTX);
    for (const b of [...m.blokken, ...m.bijlage.blokken]) {
      if (b.soort !== 'tabel') continue;
      const metGetal = (b.rijen || []).some((r) => r.some((c) => /\d/.test(String(c))));
      if (!metGetal) continue;
      assert.ok(b.voet && b.voet.length > 40, `de tabel '${b.kop}' draagt geen voet`);
    }
  });

  test('een som ZONDER dekking komt niet in een blok — ook niet in de bijlage', () => {
    /* De duurste val van dit blad. De aggregatie levert hier wél een som, maar
       niet over hoeveel panden zij loopt. Zo'n som leest als een gebiedsmeting
       en is er geen. */
    const feiten = feitenUitWaarde({
      gebied: { methode: METHODE.POLYGOON, bbox_rd: BBOX_RD },
      laag: 'bag:pand', peildatum: '2026-11-30', peiljaar: 2026,
      panden_totaal: 1200,
      bouwjaar: {
        methode: METHODE.UIT_FEATURES,
        klassen_bron: 'eigen indeling van Vibe Energy',
        klassen: [
          { sleutel: 'tot_1945', label: 'tot 1945', panden: 400 },
          { sleutel: 'van_1945_1974', label: '1945–1974', panden: 800 },
        ],
        na_peiljaar: 0, onbekend: 0,
      },
      grondvlak: { som_m2: 123456, panden_gemeten: null, volledig: false },
      dakoppervlak: { som_m2: null, waarom: 'de BAG draagt geen dakoppervlak' },
    });

    const m = gebiedModule(feiten, CTX);
    assert.equal(m.status, MODULESTATUS.GEREED, 'de rest van het blad blijft wel staan');
    const t = tekstVan(m);
    assert.ok(!/123\.456|123456/.test(t), `de som zonder noemer mag nergens staan: ${t}`);
    assert.match(t, /noemer|hoeveel panden/, 'en de reden moet erbij staan');

    /* En het zonpotentieel valt mee weg: het rust op dezelfde som. */
    assert.ok(!/kWp/.test(t), 'een bovengrens op een som zonder dekking is ook een getal zonder dekking');
    assert.ok(!m.bronnen.some((b) => /aanname/.test(b)),
      'de aannamebron hoort niet in het colofon als de aanname niet is gebruikt');
  });

  test('nul gemeten panden is geen dekking van nul procent', () => {
    const feiten = feitenUitWaarde({
      gebied: { methode: METHODE.POLYGOON }, panden_totaal: 8,
      peildatum: '2026-11-30', peiljaar: 2026,
      bouwjaar: { methode: METHODE.UIT_FEATURES, klassen: [{ sleutel: 'x', label: 'tot 1945', panden: 8 }], na_peiljaar: 0, onbekend: 0 },
      grondvlak: { som_m2: 0, panden_gemeten: 0, methode: 'som van de pandcontouren', volledig: false },
    });
    const m = gebiedModule(feiten, CTX);
    const t = tekstVan(m);
    assert.ok(!/0 m²/.test(t), 'een som van nul over nul panden is geen oppervlak');
    assert.ok(!/\(0 %\)/.test(t));
  });

  test('een verdeling over een deel van de panden zegt dat in haar voet', () => {
    const feiten = feitenUitWaarde({
      gebied: { methode: METHODE.POLYGOON }, panden_totaal: 1200,
      peildatum: '2026-11-30', peiljaar: 2026,
      bouwjaar: {
        methode: METHODE.HITS_PER_KLASSE,
        klassen: [
          { sleutel: 'tot_1945', label: 'tot 1945', panden: 140 },
          { sleutel: 'van_1945_1974', label: '1945–1974', panden: 200 },
        ],
        na_peiljaar: 0, onbekend: 860,
      },
      grondvlak: { som_m2: null, waarom: 'dit gebied heeft 1200 panden en het budget staat op 2000' },
    });
    const m = gebiedModule(feiten, CTX);
    /* DE TABEL STAAT IN DE BIJLAGE sinds de compactie van §49: de kerncijfers
       dragen het totaal en de grafiek de verdeling, dus de tabel was de derde
       weergave van hetzelfde en de enige die een blad kostte. Wat deze toets
       bewaakt is onveranderd — de voet moet zeggen over hoeveel panden de
       verdeling loopt — en die eis geldt in de bijlage net zo hard. */
    const alleBlokken = [...(m.blokken || []), ...((m.bijlage && m.bijlage.blokken) || [])];
    const tabel = alleBlokken.find((b) => b.soort === 'tabel' && /bouwjaar/i.test(b.kop));
    assert.ok(tabel, 'de verdeling hoort als tabel in het document te staan (kern of bijlage)');
    assert.match(tabel.voet, /LET OP/);
    assert.match(tabel.voet, /over 340 van de 1\.200 panden \(28 %\)/);
    assert.match(tabel.voet, /verdeling over dit gebied/);
    assert.match(tabel.kop, /over een deel van de panden/);
    /* De restpost staat als eigen rij in de tabel, anders tellen de rijen niet
       op tot de telling en lijkt de verdeling het gebied te dekken. */
    assert.ok(tabel.rijen.some((r) => /niet in de BAG/.test(r[0]) && r[1] === '860'));
  });

  test('zonder enig bouwjaar komt er geen tabel met zes nullen', () => {
    const feiten = feitenUitWaarde({
      gebied: { methode: METHODE.POLYGOON }, panden_totaal: 40,
      peildatum: '2026-11-30', peiljaar: 2026,
      bouwjaar: {
        methode: METHODE.UIT_FEATURES,
        klassen: [
          { sleutel: 'tot_1945', label: 'tot 1945', panden: 0 },
          { sleutel: 'van_1945_1974', label: '1945–1974', panden: 0 },
        ],
        na_peiljaar: 0, onbekend: 40,
      },
    });
    const m = gebiedModule(feiten, CTX);
    /* OOK DE BIJLAGE, en zonder die toevoeging was deze toets LEEG geworden.
       De bouwjaartabel is bij de compactie van §49 naar de bijlage verhuisd;
       een assertie die alleen `m.blokken` bekijkt, zou daarna altijd slagen en
       de tabel met zes nullen ongemerkt doorlaten. Dat is precies de soort
       stille versoepeling waar deze suite tegen beschermt. */
    const alleBlokken = [...(m.blokken || []), ...((m.bijlage && m.bijlage.blokken) || [])];
    assert.ok(!alleBlokken.some((b) => b.soort === 'tabel' && /bouwjaar/i.test(b.kop || '')),
      'een tabel met alleen nullen hoort nergens te staan, ook niet in de bijlage');
    const uitleg = m.blokken.find((b) => b.soort === 'voorbehoud' && /bouwjaren/i.test(b.kop));
    assert.ok(uitleg, 'in plaats daarvan een lege staat met de reden');
    assert.match(uitleg.tekst, /bouwjaren niet kennen/);
    assert.ok(!m.blokken.some((b) => b.soort === 'grafiek'), 'en geen grafiek van nullen');
  });
});

/* ========================================================================== */
describe('gebiedModule — geen getal dat elders is gemeten', () => {
  test('geen enkel blok noemt een landelijke of gemiddelde waarde', async () => {
    const m = gebiedModule(await goedeFeiten(), CTX);
    const t = tekstVan(m);
    /* Deze drie woorden horen op dit blad niet te staan, en de poort mag zijn
       eigen patroon niet dragen: wie hier een zin als "wij gebruiken geen
       landelijk gemiddelde" neerzet, maakt de poort rood terwijl het blad goed
       is — en haalt hem daarna weg. Dus: de woorden komen er niet in. */
    for (const woord of [/landelijk/i, /nederland/i, /gemiddeld/i, /schatting van het gebied/i]) {
      assert.ok(!woord.test(t), `'${woord}' staat op dit blad: ${t.match(woord)}`);
    }
  });

  test('er staat geen opbrengst in kWh, en de reden staat erbij', async () => {
    const m = gebiedModule(await goedeFeiten(), CTX);
    const t = tekstVan(m);
    assert.ok(!/\d[\d.,]*\s?kWh/.test(t), 'een opbrengst vraagt een meting op een coördinaat');
    assert.match(t, /Opbrengst per jaar/);
    assert.match(t, /niet berekend/);
  });

  test('het zonpotentieel heet een bovengrens en noemt zijn aanname als eigen regel', async () => {
    const m = gebiedModule(await goedeFeiten(), CTX);
    const zon = m.blokken.find((b) => b.soort === 'tabel' && /zonpotentieel/i.test(b.kop || ''));
    assert.ok(zon, 'het zonpotentieel hoort een eigen tabel te zijn');
    assert.ok(zon.rijen.some((r) => /Paneelvlak per kWp/.test(r[0]) && /aanname/i.test(r[2])),
      'de aanname moet als eigen regel te zien zijn, niet in een factor verstopt');
    assert.ok(zon.rijen.some((r) => /bruikbaar/i.test(r[0]) && r[1] === '—'),
      'wat bruikbaar is, weten wij niet en dat moet er staan');
    assert.match(zon.voet, /GEEN prognose/);
    assert.match(zon.voet, /bovengrens op het GRONDVLAK/);
    assert.ok(m.bronnen.some((b) => /aanname van Vibe Energy/.test(b)),
      'de aannamebron hoort in het colofon zodra de aanname is gebruikt');
  });

  test('het dakoppervlak blijft leeg, want de BAG heeft het niet', async () => {
    const m = gebiedModule(await goedeFeiten(), CTX);
    /* IN BEIDE DOCUMENTEN GEZOCHT, sinds §8 van 5 december 2026. Draagt deze
       tabel geen gemeten som, dan staat zij in de technische bijlage: zij is
       dan een technische detailtabel met uitsluitend de reden waarom er niets
       staat, en §8 noemt die soort inhoud bij naam. Wat deze toets meet — de
       streep, de reden, geen backtick, en de voet die zich niet herhaalt —
       verandert daar niet door, en met beide lijsten erin blijft zij groen
       welke van de twee takken de module ook neemt. */
    const opp = [...(m.blokken || []), ...(m.bijlage?.blokken || [])]
      .find((b) => b.soort === 'tabel' && /Oppervlak/i.test(b.kop || ''));
    assert.ok(opp, 'de oppervlaktabel ontbreekt in zowel de kern als de bijlage');
    const dak = opp.rijen.find((r) => r[0] === 'Dakoppervlak');
    assert.equal(dak[1], '—');
    /* DE REDEN KOMT NU UIT DE LAAG DIE HET WEET, en niet uit een vaste zin in
       de module. Hier stond /BAG draagt dit gegeven niet/ — een tekst die
       `oppervlakBlok()` onvoorwaardelijk zelf schreef. Sinds NAAD 1 is gelegd
       is die push voorwaardelijk, en bij een lege meting draagt de rij de
       reden die de adapter meegeeft. Die is specifieker: hij noemt het veld
       (bag:pand), wat het wél levert (de pandcontour) en waar het dakvlak
       staat (de 3DBAG).

       De assertie meet daarom de SUBSTANTIE en niet één formulering: de BAG
       heeft het niet, en de 3DBAG wel. */
    assert.match(dak[2], /BAG draagt geen dakoppervlak/);
    assert.match(dak[2], /3DBAG/);
    /* En er staan geen accenten in: een backtick is een codemarkering en
       leest op papier als een typefout. */
    assert.ok(!dak[2].includes('`'), `de verantwoording draagt een backtick: "${dak[2]}"`);
    /* OVER DE HELE TABEL GETELD EN NIET ALLEEN OVER DE VOET, en dat is een
       strengere eis dan hier stond. De voet opende met dezelfde `reden` die
       ook al in een regel stond; gemeten op de gebiedsrapportage Arnhem van
       5 december 2026 stond de zin over de 3DBAG daardoor woordelijk twee keer
       in één tabel, twee regels uit elkaar. Een toets die alleen in de voet
       telt, ziet die herhaling niet — zij telde één keer in de voet en één
       keer in de rij en was over beide tevreden.

       De eis is: de lezer krijgt deze uitspraak ergens in deze tabel, en
       precies één keer. Of zij in een regel staat of in de voet, is opmaak. */
    const heleTabel = `${(opp.rijen || []).map((r) => r.join(' ')).join('\n')}\n${opp.voet || ''}`;
    assert.match(heleTabel, /ondergrens van het dakvlak/i);
    assert.equal((heleTabel.match(/ondergrens van het dakvlak/gi) || []).length, 1,
      'de uitspraak over de ondergrens staat meer dan één keer in dezelfde tabel');
    assert.ok(!/dakhellingsfactor.{0,40}×|maal 1[,.]/.test(heleTabel), 'er wordt niet opgehoogd');
    assert.match(opp.voet, /Eén pand droeg geen bruikbare contour/);
    /* EN GEEN ENKELE REGEL WORDT DOOR DE VOET HERHAALD. Dit is de bevinding
       zelf, als eigen assertie: zonder deze regel zou een volgende ronde de
       `reden` weer onvoorwaardelijk in de voet kunnen zetten. */
    for (const r of opp.rijen || []) {
      const cel = String(r[2] || '').trim();
      if (cel.length < 40) continue;
      assert.ok(!String(opp.voet || '').includes(cel),
        `de voet herhaalt de verantwoording van regel '${r[0]}' woordelijk`);
    }
  });

  test('naar gebruiksfunctie wordt niets getoond zolang het niet is geteld', async () => {
    const m = gebiedModule(await goedeFeiten(), CTX);
    const g = m.blokken.find((b) => /gebruiksfunctie/i.test(b.kop || ''));
    assert.ok(g);
    assert.equal(g.soort, 'voorbehoud', 'geen tabel zonder telling');
    assert.match(g.tekst, /gebruiksdoel/);
    assert.match(g.tekst, /extrapolatie/);
    /* En de verdeling wordt niet uit de opgehaalde panden geraden: alle acht
       droegen 'woonfunctie' in de stub, en dat mag hier niet opduiken. */
    assert.ok(!/woonfunctie/.test(tekstVan(m)));
  });

  test('zodra de aggregatie gebruiksdoel levert, rendert het blad de verdeling mét dekking', () => {
    const feiten = feitenUitWaarde({
      gebied: { methode: METHODE.POLYGOON }, panden_totaal: 100,
      peildatum: '2026-11-30', peiljaar: 2026,
      bouwjaar: { methode: METHODE.UIT_FEATURES, klassen: [{ sleutel: 'x', label: 'tot 1945', panden: 100 }], na_peiljaar: 0, onbekend: 0 },
      gebruiksdoel: {
        methode: METHODE.UIT_FEATURES,
        posten: [{ label: 'woonfunctie', panden: 70 }, { label: 'industriefunctie', panden: 25 }],
        onbekend: 5,
      },
    });
    const m = gebiedModule(feiten, CTX);
    const g = m.blokken.find((b) => b.soort === 'tabel' && /gebruiksfunctie/i.test(b.kop || ''));
    assert.ok(g, 'nu hoort het een tabel te zijn');
    assert.deepEqual(g.rijen[0], ['woonfunctie', '70', '70 %']);
    assert.match(g.voet, /over 95 van de 100 panden \(95 %\)/);
    assert.match(g.voet, /tellen op tot de telling/);
  });

  test('een verdeling die panden dubbel telt, wordt niet als geheel gepresenteerd', () => {
    const feiten = feitenUitWaarde({
      gebied: { methode: METHODE.POLYGOON }, panden_totaal: 100,
      peildatum: '2026-11-30', peiljaar: 2026,
      bouwjaar: { methode: METHODE.UIT_FEATURES, klassen: [{ sleutel: 'x', label: 'tot 1945', panden: 100 }], na_peiljaar: 0, onbekend: 0 },
      gebruiksdoel: {
        methode: METHODE.UIT_FEATURES,
        posten: [{ label: 'woonfunctie', panden: 80 }, { label: 'kantoorfunctie', panden: 40 }],
        onbekend: 0,
      },
    });
    const m = gebiedModule(feiten, CTX);
    const g = m.blokken.find((b) => b.soort === 'tabel' && /gebruiksfunctie/i.test(b.kop || ''));
    assert.match(g.voet, /LET OP/);
    assert.match(g.voet, /120 tegen 100/);
    assert.match(g.voet, /twee gebruiksdoelen/);
  });
});

/* ========================================================================== */
describe('gebiedModule — de bbox-route liegt niet over haar noemer', () => {
  test('bij een bbox heet de telling naar de omhullende rechthoek en draagt zij TE HOOG', async () => {
    stubBag({ hits: HITS(8), features: FEATURES(ACHT_PANDEN()) });
    const feiten = await feitenMet({ bbox: BBOX_RD, peiljaar: 2026 });
    assert.equal(feiten[FEITSLEUTEL].waarde.panden_totaal, undefined);

    const m = gebiedModule(feiten, CTX);
    assert.equal(m.status, MODULESTATUS.GEREED);
    const t = tekstVan(m);
    assert.match(t, /Panden in de omhullende rechthoek/);
    assert.match(t, /TE HOOG/);
    const vb = m.blokken.find((b) => b.soort === 'voorbehoud' && /Waar dit blad op rust/.test(b.kop));
    assert.match(vb.tekst, /omhullende rechthoek/);
    assert.match(vb.tekst, /weten wij niet/, 'hoeveel te hoog is onbekend en dat hoort erbij');
  });

  test('bij een polygoon staat dat voorbehoud er NIET', async () => {
    const m = gebiedModule(await goedeFeiten(), CTX);
    const vb = m.blokken.find((b) => b.soort === 'voorbehoud' && /Waar dit blad op rust/.test(b.kop));
    assert.ok(!/TE HOOG/.test(vb.tekst));
    assert.ok(!/omhullende rechthoek om het gebied en bevat/.test(vb.tekst));
  });
});

/* ========================================================================== */
describe('gebiedModule — de grote route levert minder, en zegt dat', () => {
  test('boven het budget staat er geen grondvlak maar de reden', async () => {
    /* 5.000 panden: de adapter gaat dan naar de telroute en haalt geen panden
       op. Zeven hits-aanroepen: één totaal, zes klassen, één na het peiljaar. */
    const perKlasse = [700, 1200, 900, 800, 600, 700];
    let i = 0;
    stubBag({
      hits: (body, n) => {
        if (n === 1) return HITS(5000);
        if (/PropertyIsGreaterThan/.test(body) && !/PropertyIsBetween/.test(body)) return HITS(0);
        const v = perKlasse[i] ?? 0;
        i += 1;
        return HITS(v);
      },
      features: FEATURES([]),
    });
    const feiten = await feitenMet({ polygoon: GEBIED, peiljaar: 2026 });
    assert.equal(feiten[FEITSLEUTEL].status, STATUS.GEMETEN);

    const m = gebiedModule(feiten, CTX);
    const t = tekstVan(m);
    assert.ok(!/\d[\d.,]*\s?m²/.test(t), 'zonder ophaling is er geen oppervlak');
    assert.ok(!/kWp/.test(t), 'en dus ook geen bovengrens');
    assert.match(t, /budget/, 'de reden moet het budget noemen');
    assert.match(t, /één telling per klasse/, 'en de telmethode moet zichtbaar zijn');
    const zon = m.blokken.find((b) => /zonpotentieel/i.test(b.kop || ''));
    assert.equal(zon.soort, 'voorbehoud');
  });
});

/* ========================================================================== */
describe('gebiedModule — de vorm die de renderer kent', () => {
  test('alle blokken dragen een bloksoort die de renderer kent', async () => {
    const m = gebiedModule(await goedeFeiten(), CTX);
    const bekend = new Set(['tabel', 'kenmerken', 'voorbehoud', 'stappen', 'kpi', 'grafiek']);
    for (const b of [...m.blokken, ...m.bijlage.blokken]) {
      assert.ok(bekend.has(b.soort), `'${b.soort}' is geen bloksoort die de renderer kent`);
      if (b.soort === 'tabel') {
        assert.ok(Array.isArray(b.kolommen) && b.kolommen.length);
        for (const r of b.rijen) {
          assert.equal(r.length, b.kolommen.length, `de rij '${r[0]}' heeft niet evenveel cellen als kolommen`);
          for (const c of r) assert.equal(typeof c, 'string', `een cel moet tekst zijn, niet ${typeof c}`);
        }
      }
    }
  });

  test('de grafiek is een SVG in millimeter met de hoogte erbij', async () => {
    const m = gebiedModule(await goedeFeiten(), CTX);
    const g = m.blokken.find((b) => b.soort === 'grafiek');
    assert.ok(g, 'de bouwjaarverdeling hoort ook als grafiek op het blad');
    assert.match(g.svg, /^<svg[^>]+width="[0-9.]+mm" height="[0-9.]+mm"/);
    assert.equal(typeof g.hoogteMm, 'number');
    assert.ok(g.hoogteMm > 0 && g.hoogteMm <= 230, 'een grafiek moet op een blad passen');
    assert.match(g.voet, /over 7 van de 8 panden/, 'ook een grafiek draagt zijn dekking');
  });

  test('de module is synchroon en raakt het netwerk niet', async () => {
    const feiten = await goedeFeiten();
    /* Elke aanroep op dit punt is een fout: na de feitenstap hoort er geen
       bron meer te worden geraakt. Zou de module toch iets ophalen, dan gooit
       deze vervanger. */
    _zetHaalVoorTests(async () => { throw new Error('de module raakte het netwerk'); });
    const m = gebiedModule(feiten, CTX);
    assert.equal(m.status, MODULESTATUS.GEREED);
    assert.ok(!(m instanceof Promise));
  });

  test('elk getalveld in een kerncijfer of een rij is tekst en geen getal', async () => {
    const m = gebiedModule(await goedeFeiten(), CTX);
    for (const r of getalregels(m)) {
      assert.equal(typeof r.waarde, 'string', `${r.waar} draagt geen tekst`);
      if (/^\d/.test(r.waarde)) {
        assert.ok(r.toelichting && r.toelichting.length > 20, `${r.waar} draagt geen toelichting`);
      }
    }
  });
});

/* ========================================================================== */
describe('dekking — de regel zelf', () => {
  test('een dekking zonder noemer bestaat niet', () => {
    assert.equal(dekking(5, null), null);
    assert.equal(dekking(5, 0), null);
    assert.equal(dekking(null, 10), null);
    assert.equal(dekking(NaN, 10), null);
    assert.equal(dekking(-1, 10), null);
  });

  test('een dekking noemt teller, noemer en aandeel', () => {
    assert.equal(dekking(340, 1200), 'over 340 van de 1.200 panden (28 %)');
    assert.equal(dekking(8, 8), 'over 8 van de 8 panden (100 %)');
    /* Onder één procent mag niet op nul worden afgerond: dan leest een dekking
       van 3 op 1.200 als geen dekking, en dat is iets anders. */
    assert.equal(dekking(3, 1200), 'over 3 van de 1.200 panden (0,3 %)');
  });
});
