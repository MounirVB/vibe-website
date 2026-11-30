#!/usr/bin/env node
/* ============================================================================
   INSPECTEER — wat staat er werkelijk van een aanvrager op schijf (QA-02)
   ----------------------------------------------------------------------------
   node scripts/qa/privacy/inspecteer.mjs --opslag <map> [--naald <term>]...
                                          [--extra <map>]... [--uit <bestand>]

   Dit script BEWEERT niets over de code; het leest de map. Dat onderscheid is
   het hele punt van QA-02: `opslag.schoonAanvraag()` haalt contactgegevens uit
   de aanvraag, en daarmee is de structuur schoon — maar of de WAARDE van een
   naam of een e-mailadres ergens in de bytes staat, is een andere vraag. Een
   naam kan ook in een PDF-objectstroom, in een momentopname of in een
   afgeleid bestand staan.

   Elke zoekterm die je meegeeft wordt in ALLE bytes onder de opslagwortel
   gezocht, inclusief de PDF. Geef de termen mee die je zelf hebt ingestuurd;
   gebruik NOOIT een echt persoonsgegeven om dit te meten.

   De uitvoer draagt per regel waar hij uit komt, zodat niemand hem met een
   bewering kan verwarren.
   ========================================================================== */
import { argv, exit } from 'node:process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import { fileURLToPath } from 'node:url';

import {
  inventariseer, vervalanalyse, controleerRestanten, scheidingsanalyse,
  toetsTermijnen, toetsBestandsnamen, vindVoorSleutel, aanvragerSleutel,
  toetsSleutelAfdruk, BEWAARPLEKKEN, CONTACTVELDEN,
} from './bewaarbeleid.mjs';

const WORTEL_REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

function vlaggen(naam) {
  const uit = [];
  for (let i = 0; i < argv.length; i += 1) if (argv[i] === `--${naam}`) uit.push(argv[i + 1]);
  return uit.filter(Boolean);
}
const vlag = (naam, standaard) => (vlaggen(naam)[0] ?? standaard);

const opslag = resolve(String(vlag('opslag', process.env.RAPPORT_OPSLAG || '.rapporten')));
const naalden = vlaggen('naald');
const extra = vlaggen('extra').map((p) => resolve(p));
const uitPad = vlag('uit', null);

const nf = (n) => new Intl.NumberFormat('nl-NL').format(n);

/* ------------------------------------------------------------- 1 · termijnen */
const termijnen = toetsTermijnen();
console.log('TERMIJNEN');
console.log(`  data   : ${termijnen.termijnen.data.dagen} dagen  (${termijnen.termijnen.data.bron})`);
console.log(`           instelbaar via ${termijnen.termijnen.data.instelbaar}`);
console.log(`  link   : ${termijnen.termijnen.link.dagen} dagen  (${termijnen.termijnen.link.bron})`);
console.log(`           instelbaar: ${termijnen.termijnen.link.instelbaar || 'NEE — vast in de code'}`);
for (const o of termijnen.termijnen.opruimen) console.log(`  opruimer: ${o.wie} — ${o.voorwaarde}`);
if (termijnen.ok) console.log('  de twee termijnen horen bij elkaar');
for (const b of termijnen.bevindingen) console.log(`  BEVINDING ${b.code}: ${b.waarom}`);

/* ------------------------------------------------------------ 2 · wat er ligt */
const inv = inventariseer({ wortel: opslag });
console.log(`\nOPSLAG ${opslag}`);
if (!inv.bestaat) {
  console.log('  deze map bestaat niet');
} else {
  console.log(`  rapportages : ${inv.rapportages.length}`);
  console.log(`  bytes       : ${nf(inv.totaalBytes)}`);
  if (inv.los.length) {
    for (const l of inv.los) {
      console.log(`  los bestand : ${l.naam} (${nf(l.bytes)} bytes)${l.bekend ? '' : ' — NIET in LOSSE_BESTANDEN'}`);
    }
  }
  if (inv.onbekend.length) console.log(`  mappen zonder geldig id: ${inv.onbekend.join(', ')}`);
  for (const r of inv.rapportages.slice(0, 10)) {
    console.log(`  · ${r.id}  ${r.status}  ${nf(r.bytes)} bytes  vervalt ${r.vervalt}`);
    console.log(`      bestanden : ${r.bestanden.map((b) => `${b.naam}:${nf(b.bytes)}`).join('  ')}`);
    console.log(`      aanvraag  : ${r.aanvraagvelden.join(', ') || '(leeg)'}`);
    const contact = r.aanvraagvelden.filter((v) => CONTACTVELDEN.includes(v));
    console.log(`      contact   : ${contact.length ? `GEVONDEN: ${contact.join(', ')}` : 'geen contactveld in de meta'}`);
  }
  const namen = toetsBestandsnamen({ wortel: opslag });
  if (!namen.ok) console.log(`  BEVINDING: onbekende artefacten op schijf: ${namen.onbekend.join(', ')}`);
}

/* ---------------------------------------------------------- 3 · vervalanalyse */
if (inv.bestaat && inv.rapportages.length) {
  const va = vervalanalyse({ wortel: opslag });
  console.log('\nVERVAL');
  for (const r of va.rijen.slice(0, 10)) {
    console.log(`  · ${r.id}  data ${r.dataVervalt}  link (vroegst) ${r.linkVervaltVroegst}`);
    console.log(`      nu verlopen: data ${r.dataVerlopen ? 'JA' : 'nee'} · link ${r.linkVerlopen ? 'JA' : 'nee'}`);
  }
  console.log(`  verlopen maar nog aanwezig: ${va.verlopenMaarAanwezig} (${nf(va.bytesVerlopen)} bytes)`);
  if (va.verlopenMaarAanwezig) {
    console.log('  BEVINDING: verlopen data staat er nog. ruimVerlopenOp() draait alleen in een');
    console.log('  lopend serverproces (elke 60 s) of op POST /api/intern/beheer/ruim-op.');
  }
}

/* ---------------------------------------------------------- 4 · de zoektermen */
let restanten = null;
if (naalden.length) {
  restanten = controleerRestanten({ paden: [opslag, ...extra], naalden });
  console.log(`\nZOEKTERMEN (${restanten.gezocht.length} gezocht${restanten.overgeslagen ? `, ${restanten.overgeslagen} te kort en overgeslagen` : ''})`);
  if (restanten.schoon) {
    console.log('  GEEN van de zoektermen staat in de bytes onder deze paden');
  } else {
    for (const t of restanten.treffers) {
      console.log(`  TREFFER  '${t.naald}'  in ${t.waar} (positie ${t.positie})`);
    }
  }
}

/* ------------------------------------------------------------ 5 · scheiding */
if (naalden.length) {
  const sa = scheidingsanalyse({
    wortel: opslag,
    contact: Object.fromEntries(CONTACTVELDEN.map((v, i) => [v, naalden[i] || null])),
    extraPaden: extra,
  });
  console.log('\nSCHEIDING');
  console.log(`  rapportage draagt de velden: ${sa.draagtWel.join(', ') || '(geen)'}`);
  console.log(`  contactvelden in de meta   : ${sa.structuur.length ? JSON.stringify(sa.structuur) : 'geen'}`);
  console.log(`  gescheiden                 : ${sa.gescheiden ? 'JA' : 'NEE'}`);
}

/* ---------------------------------------------- 6 · vindbaarheid per aanvrager */
const email = vlag('email', null);
if (email) {
  const s = aanvragerSleutel(email);
  console.log('\nVINDBAARHEID OP AANVRAGER');
  if (!s.ok) {
    console.log(`  geen sleutel te maken: ${s.waarom}`);
  } else {
    const v = vindVoorSleutel({ wortel: opslag, sleutel: s.sleutel });
    console.log(`  sleutel          : ${s.sleutel}`);
    console.log(`  treffers         : ${v.treffers.length}`);
    console.log(`  zonder sleutel   : ${v.zonderSleutel} van ${v.totaal} rapportages`);
    console.log(`  vindbaar         : ${v.vindbaar ? 'JA' : 'NEE'}`);
    if (!v.vindbaar) {
      console.log('  BEVINDING: geen rapportage draagt een aanvragersleutel. Verwijderen op');
      console.log('  e-mailadres is dus niet uit te voeren; opslag.verwijderVoorSleutel() zoekt');
      console.log('  op meta.sleutel, en dat veld wordt nergens geschreven.');
    }
  }
}

/* ----------------------------------------------------- 7 · de andere bewaarplekken */
console.log('\nBEWAARPLEKKEN BUITEN DEZE MAP');
for (const p of BEWAARPLEKKEN.filter((x) => x.gedekt !== true)) {
  console.log(`  ${p.sleutel.padEnd(24)} ${p.waar}`);
  console.log(`  ${''.padEnd(24)} ${p.wat}`);
  console.log(`  ${''.padEnd(24)} dekking: ${p.hoe}`);
}

/* --------------------------------------------- 8 · sleutels in de procesuitvoer

   Dit stond er niet in ronde 1, en dat was de reden dat de wegwerpsleutel van
   de ontwikkelserver onopgemerkt in een logbestand kwam: de proef leidde stdout
   naar een bestand en niemand mat wat daar in werd gezet. */
const afdruk = toetsSleutelAfdruk({ wortel: WORTEL_REPO });
console.log('\nSLEUTELS IN DE UITVOER VAN EEN PROCES');
console.log(`  gekeurde afdrukregels : ${afdruk.gekeurd.length}`);
if (afdruk.ontbrekend.length) {
  console.log(`  NIET GEMETEN          : ${afdruk.ontbrekend.join(', ')} (bestaat niet)`);
}
if (afdruk.ok) {
  console.log('  geen regel zet een sleutelwaarde op stdout');
} else {
  for (const t of afdruk.treffers) {
    console.log(`  BEVINDING ${t.bestand}:${t.regel} — ${t.waarom}`);
    console.log(`  ${''.padEnd(10)} herstel: ${t.herstel}`);
  }
  console.log('  LET OP: wie de uitvoer van zo een proces naar een bestand leidt,');
  console.log('  schrijft het geheim naar schijf. Dat bestand is daarna een sleutelbestand.');
}

if (uitPad) {
  const alles = {
    opslag,
    termijnen,
    inventaris: inv,
    verval: inv.bestaat && inv.rapportages.length ? vervalanalyse({ wortel: opslag }) : null,
    restanten,
    sleutelafdruk: afdruk,
    bewaarplekken: BEWAARPLEKKEN,
  };
  mkdirSync(dirname(resolve(uitPad)), { recursive: true });
  writeFileSync(resolve(uitPad), `${JSON.stringify(alles, null, 2)}\n`);
  console.log(`\nmeting weggeschreven naar ${resolve(uitPad)}`);
}

/* Dit script VELT GEEN OORDEEL over goed of fout: het meet. De poort die wel
   een oordeel velt, is de toetsenset — die faalt op de gevallen die niet mogen
   gebeuren. Daarom eindigt dit script altijd op 0, tenzij het zelf stukloopt. */
exit(0);
