#!/usr/bin/env node
/* ============================================================================
   BELASTINGPROEF — wat doet de keten onder gelijktijdige aanvragen
   ----------------------------------------------------------------------------
   node scripts/belastingproef.mjs --basis http://127.0.0.1:4000 [--aantal 40]
                                   [--gelijktijdig 10] [--sleutel <beheer>]

   WAT DIT WEL MEET: de lokale keten op deze machine — de wachtrij, de
   doorlooptijd per rapportage, het aantal weigeringen bij een volle rij, en
   het geheugen van het serverproces.

   WAT DIT NIET MEET, en dat hoort er met evenveel nadruk bij: productie.
   De adapters praten met PDOK, de 3DBAG en PVGIS, en die hebben hun eigen
   snelheidsgrenzen die wij niet kennen. Een uitkomst van veertig rapportages
   in een minuut zegt dus NIETS over veertig echte klanten in een minuut. Zie
   de uitvoer: elke meting draagt haar eigen grens.

   HET IS EEN PROEF OP EEN ONTWIKKELSERVER met mail en CRM in testmodus. Er
   gaat niets naar buiten en er wordt geen lead aangemaakt.
   ========================================================================== */
import { argv, exit } from 'node:process';

const vlag = (n, d) => {
  const i = argv.indexOf(`--${n}`);
  return i === -1 ? d : argv[i + 1];
};

const BASIS = String(vlag('basis', 'http://127.0.0.1:4000')).replace(/\/$/, '');
const AANTAL = Number(vlag('aantal', 40));
const GELIJKTIJDIG = Number(vlag('gelijktijdig', 10));
const SLEUTEL = vlag('sleutel', process.env.RAPPORT_BEHEER_SLEUTEL || '');
const GEDULD_MS = Number(vlag('geduld', 180000));

/* EEN MERK PER PROEF. Zonder dit mat de proef zichzelf kapot: de tweede keer
   dat hij draaide, waren alle aanvragen IDEMPOTENT gelijk aan de eerste keer
   en kregen zij het bestaande rapport terug. Gemeten uitkomst: doorlooptijd
   14 tot 28 ms, wachtrij nul, 'doorzet 109.000 rapportages per minuut'. Dat
   getal was echt en zei niets over de keten — het was de snelheid van de
   idempotentiegrendel.

   Dat die grendel werkt, is goed nieuws en het staat nu apart in de uitvoer.
   Maar een belastingproef hoort NIEUW werk te meten. */
const MERK = vlag('merk', `p${Date.now().toString(36)}`);

/* De adressen waarop wij meten. Alle vier gemeten in de BAG; door ze af te
   wisselen voorkomen wij dat wij per ongeluk een cache meten in plaats van de
   keten. */
const ADRESSEN = [
  { straat: 'Utrechtseweg', huisnummer: 310, plaats: 'Arnhem', vastgoedtype: 'kantoorpand', rol: 'eigenaar' },
  { straat: 'Westblaak', huisnummer: 180, plaats: 'Rotterdam', vastgoedtype: 'kantoorpand', rol: 'beheerder' },
  { straat: 'Kerkstraat', huisnummer: 1, plaats: 'Cuijk', vastgoedtype: 'bedrijfspand', rol: 'ondernemer' },
  { gemeente: 'Arnhem', vastgoedtype: 'gebied', rol: 'parkmanager' },
];

const nf = (n, d = 0) => new Intl.NumberFormat('nl-NL', {
  minimumFractionDigits: d, maximumFractionDigits: d,
}).format(n);

const wacht = (ms) => new Promise((k) => { setTimeout(k, ms); });

function kwantielen(waarden) {
  if (!waarden.length) return null;
  const s = [...waarden].sort((a, b) => a - b);
  const q = (p) => s[Math.min(s.length - 1, Math.floor(s.length * p))];
  return { n: s.length, laagste: s[0], p50: q(0.5), p90: q(0.9), p99: q(0.99), hoogste: s[s.length - 1] };
}

async function dienIn(i) {
  const a = ADRESSEN[i % ADRESSEN.length];
  const begin = Date.now();
  let r;
  try {
    r = await fetch(`${BASIS}/api/public/site/rapport`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        ...a, synthetisch: true,
        naam: `Belastingproef ${MERK} ${i}`,
        email: `belastingproef+${MERK}-${i}@vibeenergy.nl`,
        /* De honeypot MOET leeg blijven: een gevulde honeypot levert een
           nep-succes op en dan meten wij de weigering in plaats van de keten. */
        metadata: {},
      }),
    });
  } catch (e) {
    return { i, fase: 'indienen', ok: false, waarom: String(e.message), ms: Date.now() - begin };
  }
  const body = await r.json().catch(() => null);
  if (r.status === 503) return { i, fase: 'indienen', ok: false, geweigerd: true, waarom: body?.waarom || 'druk', ms: Date.now() - begin };
  /* 429 IS GEEN MISLUKKING MAAR DE BEGRENZER DIE WERKT. Hij telt apart: een
     proef die hierop rood wordt, meet de begrenzer in plaats van de keten. */
  if (r.status === 429) return { i, fase: 'indienen', ok: false, afgeremd: true, waarom: 'tempogrens', ms: Date.now() - begin };
  if (!r.ok || !body?.rapport_id) {
    return { i, fase: 'indienen', ok: false, waarom: `HTTP ${r.status}: ${body?.waarom || body?.fout || 'geen rapport_id'}`, ms: Date.now() - begin };
  }
  return { i, fase: 'ingediend', ok: true, rapport_id: body.rapport_id, ingediendMs: Date.now() - begin, begin };
}

async function volg(taak) {
  const tot = Date.now() + GEDULD_MS;
  while (Date.now() < tot) {
    const r = await fetch(`${BASIS}/api/public/site/rapport/${taak.rapport_id}`);
    const body = await r.json().catch(() => null);
    const status = body?.status;
    if (status && status !== 'IN_BEHANDELING' && status !== 'BEZIG') {
      return { ...taak, status, totaalMs: Date.now() - taak.begin, waarom: body?.waarom || null };
    }
    await wacht(400);
  }
  return { ...taak, status: 'TIJD_OP', totaalMs: Date.now() - taak.begin };
}

async function beheerstand() {
  if (!SLEUTEL) return null;
  try {
    const r = await fetch(`${BASIS}/api/intern/beheer/overzicht`, {
      headers: { authorization: `Bearer ${SLEUTEL}` },
    });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
}

/* ------------------------------------------------------------------- draaien */
console.log(`BELASTINGPROEF — ${AANTAL} aanvragen, ${GELIJKTIJDIG} tegelijk, tegen ${BASIS}`);
console.log(`merk ${MERK} — elke aanvraag is nieuw; herhaal met --merk <zelfde> om de idempotentiegrendel te meten\n`);

const voor = await beheerstand();
const beginAlles = Date.now();

/* DE PIEKDIEPTE VAN DE WACHTRIJ, tijdens de proef gemeten.
   De eindstand is altijd nul — de rij is dan leeg. Zonder deze meting leest
   'geweigerd: 0' als 'de rij beschermt niets', terwijl hij misschien nooit
   vol raakte. Dat verschil is precies wat een capaciteitsvraag is. */
let piekDiepte = 0;
let piekActief = 0;
let meten = Boolean(SLEUTEL);
(async function bemonster() {
  while (meten) {
    const st = await beheerstand();
    const w = st?.wachtrij;
    if (w) {
      piekDiepte = Math.max(piekDiepte, w.diepte || 0);
      piekActief = Math.max(piekActief, w.actief || 0);
    }
    await wacht(120);
  }
}());

const ingediend = [];
let volgende = 0;
async function werker() {
  while (volgende < AANTAL) {
    const i = volgende; volgende += 1;
    ingediend.push(await dienIn(i));
  }
}
await Promise.all(Array.from({ length: GELIJKTIJDIG }, werker));
const indienKlaar = Date.now();

const geaccepteerd = ingediend.filter((x) => x.ok);
const geweigerd = ingediend.filter((x) => x.geweigerd);
const afgeremd = ingediend.filter((x) => x.afgeremd);
const stuk = ingediend.filter((x) => !x.ok && !x.geweigerd && !x.afgeremd);

console.log(`INDIENEN — ${nf(indienKlaar - beginAlles)} ms`);
console.log(`  geaccepteerd : ${geaccepteerd.length}`);
console.log(`  geweigerd    : ${geweigerd.length}  (wachtrij vol — GEWENST gedrag, geen fout)`);
console.log(`  afgeremd     : ${afgeremd.length}  (tempogrens per IP of e-mail — GEWENST gedrag)`);
console.log(`  mislukt      : ${stuk.length}`);
for (const s of stuk.slice(0, 5)) console.log(`     · ${s.waarom}`);

const uitkomsten = await Promise.all(geaccepteerd.map(volg));
const klaarAlles = Date.now();

const perStatus = {};
for (const u of uitkomsten) perStatus[u.status] = (perStatus[u.status] || 0) + 1;

const gereed = uitkomsten.filter((u) => u.status === 'GEREED');
const k = kwantielen(gereed.map((u) => u.totaalMs));

console.log(`\nVERWERKEN — ${nf(klaarAlles - beginAlles)} ms totaal`);
console.log(`  per status   : ${JSON.stringify(perStatus)}`);
if (k) {
  console.log(`  doorlooptijd : laagste ${nf(k.laagste)} · p50 ${nf(k.p50)} · p90 ${nf(k.p90)} · p99 ${nf(k.p99)} · hoogste ${nf(k.hoogste)} ms`);
  console.log(`  doorzet      : ${nf((gereed.length / ((klaarAlles - beginAlles) / 1000)) * 60, 1)} rapportages per minuut`);
}
console.log(`  LET OP: deze doorzet is die van DEZE MACHINE tegen de huidige`);
console.log(`  externe bronnen. PDOK, 3DBAG en PVGIS hebben eigen snelheidsgrenzen`);
console.log(`  die niet gemeten zijn. Dit getal zegt niets over productie.`);

meten = false;
const na = await beheerstand();
if (na) {
  const w = na.wachtrij || {};
  console.log('\nWACHTRIJ NA AFLOOP');
  console.log(`  diepte ${w.diepte} · actief ${w.actief} · aangeboden ${w.aangeboden} · geslaagd ${w.geslaagd} · mislukt ${w.mislukt} · afgewezen ${w.afgewezen}`);
  console.log(`  grenzen: ${JSON.stringify(w.grenzen)}`);
  console.log(`  PIEK tijdens de proef: diepte ${piekDiepte} van ${w.grenzen?.rijlengte} · gelijktijdig ${piekActief} van ${w.grenzen?.gelijktijdig}`);
  if (piekDiepte < (w.grenzen?.rijlengte || Infinity)) {
    console.log('  De rij is NIET vol geraakt; de weigeringsroute is in deze proef');
    console.log('  dus niet geraakt. Hij is wel los getoetst — zie api/test/rapportketen.test.mjs.');
  }
  if (voor) {
    const vr = voor.rapportages?.totaal ?? 0;
    console.log(`  rapportages in opslag: ${vr} → ${na.rapportages?.totaal ?? 0}`);
  }
  const aandacht = na.bronnen?.aandacht || [];
  const gefaald = aandacht.filter((b) => b.status === 'FOUT' || b.status === 'TIJDELIJK_ONBEREIKBAAR');
  console.log(`  bronnen met een STORING na de proef: ${gefaald.length}`);
  for (const b of gefaald) console.log(`     · ${b.naam}: ${b.laatste_fout?.waarom || '—'}`);
} else {
  console.log('\n(geen beheersleutel meegegeven: de wachtrijstand is niet uitgelezen)');
}

/* ------------------------------------------------------------------- oordeel */
const eisen = [
  ['geen enkele aanvraag mislukte op een andere reden dan drukte of de tempogrens', stuk.length === 0],
  ['er is werkelijk iets verwerkt', geaccepteerd.length > 0],
  ['elke geaccepteerde aanvraag kwam tot een eindstatus', uitkomsten.every((u) => u.status !== 'TIJD_OP')],
  ['er is geen rapportage MISLUKT', !perStatus.MISLUKT],
  /* Een proef waarin de wachtrij nul werk zag, heeft de keten niet belast.
     Die moet FAIL geven en niet stilletjes PASS: anders leest een lege proef
     als een geslaagde. */
  ['de wachtrij heeft werkelijk werk gezien', !SLEUTEL || piekActief > 0 || (na?.wachtrij?.aangeboden || 0) > (voor?.wachtrij?.aangeboden || 0)],
];
console.log('\nEISEN');
let alles = true;
for (const [tekst, gehaald] of eisen) {
  console.log(`  ${gehaald ? 'PASS' : 'FAIL'}  ${tekst}`);
  if (!gehaald) alles = false;
}
console.log(`\nEINDOORDEEL = ${alles ? 'PASS' : 'FAIL'}`);
exit(alles ? 0 : 1);
