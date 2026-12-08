#!/usr/bin/env node
/* ============================================================================
   KANSENVERGELIJKING — de nulmeting en de nieuwe meting naast elkaar
   ----------------------------------------------------------------------------
   node scripts/kansenvergelijking.mjs [--json]

   §9 van de opdracht: "Gebruik de bestaande 144 opportunity-beoordelingen als
   nulmeting. Herhaal deze beoordeling na implementatie."

   WAT DIT WEL VERGELIJKT: dezelfde veertien voorbeeldaanvragen, door de oude
   beoordeling (`oplossingen.mjs`, vijf klassen op één as) en door de nieuwe
   (`kansen/`, zes klassen uit acht assen). Dezelfde feiten, dezelfde
   adressen, hetzelfde moment.

   WAT DIT NIET MEET: of de nieuwe oordelen BETER zijn. Een vergelijking van
   tellingen zegt alleen dat er iets is verschoven. Of die verschuiving klopt,
   is een inhoudelijke vraag en die beantwoordt §9 met een onafhankelijke
   reviewer, niet met dit script. Het doel is nadrukkelijk NIET een hoger
   aantal aanbevelingen — dat is met één regel te bereiken en waardeloos.

   DE TWEE MODELLEN ZIJN NIET EEN-OP-EEN TE VERTALEN, en dit script doet dat
   dus ook niet. Het zet ze naast elkaar met een expliciete kaart van welke
   oude klasse ongeveer welke nieuwe dekt, en noemt waar die kaart wringt.
   ========================================================================== */
import { argv, exit } from 'node:process';
import { VOORBEELDEN } from './rapport/cli.mjs';
import { verzamelFeiten, stelSamen, normaliseerType, VASTGOEDTYPEN } from './rapport/engine.mjs';
import { bepaalToerekening } from './rapport/toerekening.mjs';
import { beoordeelOplossingen } from './rapport/oplossingen.mjs';
import { RELEVANTIE, RELEVANTIELABEL } from './rapport/contracten.mjs';
import { kansenmatrix } from './rapport/kansen/matrix.mjs';
import { KLASSE, KLASSELABEL, KLASSEVOLGORDE } from './rapport/kansen/assen.mjs';

const alsJson = argv.includes('--json');

/* De oude volgorde, voor een leesbare tabel. */
const OUDE_VOLGORDE = ['AANTOONBAAR', 'POTENTIEEL', 'ONDERZOEKEN', 'ONVOLDOENDE', 'NIET'];

/**
 * De benaderende vertaling tussen beide modellen. Zij is NIET exact en dat
 * staat in de uitvoer: 'ONDERZOEKEN' uit het oude model valt in het nieuwe
 * uiteen in KANSRIJK (er is een uitlegbare reden) en AFHANKELIJK (wij weten
 * welk gegeven de doorslag geeft). Precies die splitsing was het doel.
 */
const BENADERING = {
  AANTOONBAAR: ['CONCREET'],
  POTENTIEEL: ['KANSRIJK'],
  ONDERZOEKEN: ['KANSRIJK', 'AFHANKELIJK'],
  ONVOLDOENDE: ['ONVOLDOENDE', 'AFHANKELIJK'],
  NIET: ['NIET_RELEVANT'],
};

const nf = (n) => new Intl.NumberFormat('nl-NL').format(n);
const pct = (n, t) => (t === 0 ? '—' : `${Math.round((n / t) * 100)} %`);

async function meet() {
  const oud = {};
  const nieuw = {};
  const perVoorbeeld = [];
  let oudTotaal = 0;
  let nieuwTotaal = 0;

  for (const v of VOORBEELDEN) {
    const aanvraag = { ...v.aanvraag };
    const feiten = await verzamelFeiten(aanvraag);
    const type = normaliseerType(aanvraag.vastgoedtype);

    /* Een weigering draagt geen beoordelingen — in GEEN van beide modellen.
       Die voorbeelden tellen dus in geen van beide noemers mee. */
    if (feiten._blokkade) {
      perVoorbeeld.push({ bestand: v.bestand, geweigerd: true, reden: feiten._blokkade });
      continue;
    }

    feiten.toerekening = bepaalToerekening({
      pand: feiten.pand, verblijfsobject: feiten.verblijfsobject, adres: feiten.adres,
      vastgoedtype: type, rol: aanvraag.rol,
    });
    const ctx = {
      vastgoedtype: type,
      entiteit: VASTGOEDTYPEN[type]?.entiteit ?? null,
      collectief: VASTGOEDTYPEN[type]?.collectief ?? null,
      rol: aanvraag.rol || null,
      toerekening: feiten.toerekening,
    };

    const oudeOordelen = beoordeelOplossingen(feiten, ctx);
    const nieuweMatrix = kansenmatrix(feiten, ctx);

    const o = {};
    for (const b of oudeOordelen) { o[b.relevantie] = (o[b.relevantie] || 0) + 1; oud[b.relevantie] = (oud[b.relevantie] || 0) + 1; }
    const n = {};
    for (const k of nieuweMatrix.kansen) { n[k.klasse] = (n[k.klasse] || 0) + 1; nieuw[k.klasse] = (nieuw[k.klasse] || 0) + 1; }

    oudTotaal += oudeOordelen.length;
    nieuwTotaal += nieuweMatrix.kansen.length;

    perVoorbeeld.push({
      bestand: v.bestand, type, rol: aanvraag.rol || null,
      oud: o, nieuw: n,
      /* Per oplossing: waar hij heen is verschoven. Dit is het enige deel
         waarmee een reviewer kan controleren of een verschuiving klopt. */
      verschuivingen: nieuweMatrix.kansen.map((k) => {
        const was = oudeOordelen.find((b) => b.sleutel === k.sleutel);
        return {
          oplossing: k.naam,
          van: was ? was.relevantie : null,
          naar: k.klasse,
          verwacht: was ? (BENADERING[was.relevantie] || []).includes(k.klasse) : null,
          waarom: k.waarom,
          bewijs: k.bewijs,
        };
      }),
    });
  }

  return { oud, nieuw, oudTotaal, nieuwTotaal, perVoorbeeld };
}

/* ------------------------------------------------------------------ uitvoer */
const m = await meet();

if (alsJson) {
  console.log(JSON.stringify(m, null, 2));
  exit(0);
}

console.log('KANSENVERGELIJKING — de oude beoordeling naast de nieuwe\n');
console.log(`Dezelfde ${m.perVoorbeeld.filter((v) => !v.geweigerd).length} voorbeeldaanvragen, dezelfde feiten, hetzelfde moment.`);
console.log(`${m.perVoorbeeld.filter((v) => v.geweigerd).length} weigering(en) tellen in geen van beide noemers mee.\n`);

console.log('HET OUDE MODEL — vijf klassen op één as');
for (const k of OUDE_VOLGORDE) {
  const n = m.oud[k] || 0;
  console.log(`  ${String(n).padStart(4)}  ${pct(n, m.oudTotaal).padStart(5)}  ${RELEVANTIELABEL[k]}`);
}
console.log(`  ${String(m.oudTotaal).padStart(4)}          totaal\n`);

console.log('HET NIEUWE MODEL — zes klassen uit acht assen');
for (const k of KLASSEVOLGORDE) {
  const n = m.nieuw[k] || 0;
  console.log(`  ${String(n).padStart(4)}  ${pct(n, m.nieuwTotaal).padStart(5)}  ${KLASSELABEL[k]}`);
}
console.log(`  ${String(m.nieuwTotaal).padStart(4)}          totaal\n`);

/* De kern van §9: wat is er inhoudelijk verschoven? */
const alle = m.perVoorbeeld.filter((v) => !v.geweigerd).flatMap((v) => v.verschuivingen);
const onverwacht = alle.filter((x) => x.verwacht === false);

console.log('WAT ER IS VERSCHOVEN');
const uitOnderzoeken = alle.filter((x) => x.van === RELEVANTIE.ONDERZOEKEN);
const naarAfhankelijk = uitOnderzoeken.filter((x) => x.naar === KLASSE.AFHANKELIJK);
const naarKansrijk = uitOnderzoeken.filter((x) => x.naar === KLASSE.KANSRIJK);
console.log(`  'nader te onderzoeken' (${uitOnderzoeken.length}) valt uiteen in:`);
console.log(`     ${naarKansrijk.length} × kansrijk om te onderzoeken — er is een uitlegbare reden`);
console.log(`     ${naarAfhankelijk.length} × afhankelijk van een gegeven — wij weten WELK gegeven`);
console.log(`     ${uitOnderzoeken.length - naarKansrijk.length - naarAfhankelijk.length} × elders\n`);

const uitOnvoldoende = alle.filter((x) => x.van === RELEVANTIE.ONVOLDOENDE);
const onvoldoendeNaarAfh = uitOnvoldoende.filter((x) => x.naar === KLASSE.AFHANKELIJK);
console.log(`  'onvoldoende informatie' (${uitOnvoldoende.length}) wordt ${onvoldoendeNaarAfh.length} × 'afhankelijk van een gegeven'.`);
console.log('  Dat is de belangrijkste winst: van "wij weten het niet" naar "wij weten wat wij missen".\n');

console.log(`  concrete kansen: ${m.nieuw.CONCREET || 0} (was aantoonbaar relevant: ${m.oud.AANTOONBAAR || 0})`);
console.log(`  collectieve kansen: ${m.nieuw.COLLECTIEF || 0} — bestond in het oude model niet als eigen klasse\n`);

/* DE DALING VAN 'AANTOONBAAR' NAAR 'CONCREET' MOET VERKLAARD WORDEN.
   Zij ziet eruit als een achteruitgang en is er geen; maar dat moet blijken
   uit de cijfers en niet uit een geruststelling. */
if ((m.nieuw.CONCREET || 0) < (m.oud.AANTOONBAAR || 0)) {
  const was = alle.filter((x) => x.van === RELEVANTIE.AANTOONBAAR);
  const naar = {};
  for (const x of was) naar[x.naar] = (naar[x.naar] || 0) + 1;
  console.log('WAAROM ER MINDER CONCRETE KANSEN ZIJN DAN AANTOONBARE');
  console.log(`  De ${was.length} oude 'aantoonbaar relevante' oordelen zijn nu:`);
  for (const [k, n] of Object.entries(naar).sort((a, b) => b[1] - a[1])) {
    console.log(`     ${String(n).padStart(3)} × ${KLASSELABEL[k] || k}`);
  }
  console.log('');
  console.log('  Twee oorzaken, allebei met opzet:');
  console.log('  1. COLLECTIEF. Een aanvrager die niet over het object beslist — een huurder in');
  console.log('     een verzamelgebouw, een beheerder van een winkelcentrum — kreeg eerder');
  console.log('     "aantoonbaar relevant" voor een dak waarover hij niet gaat.');
  console.log('  2. DE COMMERCIELE ONDERGRENS. Een gemeten dak onder de drempel heet nu');
  console.log('     "kansrijk" met het werkelijke getal erbij, niet "aantoonbaar relevant".');
  console.log('');
  console.log('  Een CONCRETE KANS vraagt nu twee dingen tegelijk: een gemeten gegeven, EN een');
  console.log('  aanvrager die erover kan besluiten. Dat is strenger en daarom bruikbaarder:');
  console.log('  elk van deze kansen is te bellen.\n');
}

if (onverwacht.length) {
  console.log(`BUITEN DE BENADERING — ${onverwacht.length} verschuivingen die de vertaalkaart niet dekt`);
  console.log('Deze verdienen een inhoudelijke controle; de kaart is een benadering en geen regel.\n');
  for (const x of onverwacht.slice(0, 12)) {
    console.log(`  ${x.oplossing.padEnd(34)} ${String(x.van).padEnd(13)} → ${x.naar}`);
    console.log(`     ${x.waarom.slice(0, 96)}`);
  }
  if (onverwacht.length > 12) console.log(`  … en nog ${onverwacht.length - 12}`);
  console.log('');
}

console.log('WAT DEZE VERGELIJKING NIET ZEGT');
console.log('  Zij zegt dat er iets is verschoven, niet dat het beter is. Of een verschuiving');
console.log('  klopt, blijkt uit de kolom `waarom` per oplossing — zie --json. Een hoger aantal');
console.log('  aanbevelingen is met één regel te bereiken en zou niets waard zijn.');
