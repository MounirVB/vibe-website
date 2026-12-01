#!/usr/bin/env node
/* ============================================================================
   GEBIEDSPROFIELEN BOUWEN — naar data/gebiedsprofielen/
   ----------------------------------------------------------------------------
   Gebruik:
     node scripts/rapport/gebiedsprofielen/cli.mjs --gemeenten GM0202,GM0293
     node scripts/rapport/gebiedsprofielen/cli.mjs --provincie Gelderland
     node scripts/rapport/gebiedsprofielen/cli.mjs --alles [--vanaf N] [--aantal N]
     node scripts/rapport/gebiedsprofielen/cli.mjs --lijst        wat staat er al
     node scripts/rapport/gebiedsprofielen/cli.mjs ... --droog     niets schrijven

   WAAROM DIT BESTAAT, en waarom het niet `meet.mjs` is.

   `meet.mjs` is het MEETHARNAS van §24: het legt de oude en de nieuwe weg naast
   elkaar, meet verzoeken en tijd, en schrijft met opzet NIETS in `data/`. Het
   bewijst dat de aanpak werkt. Het levert geen voorraad.

   Gemeten op 30 november 2026: de hele laag `gebiedsprofielen/` werd door GEEN
   enkel bestand buiten zijn eigen map geïmporteerd, en `data/gebiedsprofielen/`
   bestond niet. Negen modules en 136 toetsen zonder één afnemer en zonder één
   profiel. Dit bestand is de ontbrekende helft: het bouwt de voorraad die
   `scripts/rapport/engine.mjs` leest.

   WAT EEN PROFIEL KOST, en waarom dat de hele reden is dat het vooraf gebeurt.
   Gemeten met het harnas van deze laag:

     Arnhem (93.277 panden)          8 verzoeken, 89,2 s
     Westervoort (11.997 panden)     8 verzoeken,  6,4 s
     Reusel-De Mierden (12.467)      8 verzoeken,  6,7 s

   Die 89 seconden mag een bezoeker die een rapportage aanvraagt niet betalen.
   Eén keer per uitgave van de bron wél.

   DE GRENZEN KOSTEN ÉÉN VERZOEK VOOR ALLE 342 GEMEENTEN (1.736.233 B gemeten),
   en de zonbulk één voor alle 361 (964.609 B). Die twee worden dus één keer
   gehaald, ongeacht hoeveel gemeenten er volgen.
   ========================================================================== */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { naarStatcode } from '../gebieden/stelsels.mjs';
import { maakGebied } from '../gebieden/entiteiten.mjs';
import { gebiedsaggregatie } from '../adapters/bag-aggregatie.mjs';
import { haalZonbulk, zonUitBulk, nieuweTeller } from './bouw.mjs';
import { maakGebiedsprofiel } from './profiel.mjs';
import { bewaar, bouwIndex, bewaarIndex, WORTEL, INDEXBESTAND } from './opslag.mjs';
import { MOMENT } from './bronmeting.mjs';

const argv = process.argv.slice(2);
const vlag = (n) => { const i = argv.indexOf(`--${n}`); return i === -1 ? null : argv[i + 1]; };
const heeft = (n) => argv.includes(`--${n}`);

const DROOG = heeft('droog');
const JAAR = Number(vlag('jaar') || new Date().getFullYear());

/* De grenzenbron. Dezelfde aanroep die meet.mjs doet, met dezelfde parameters,
   zodat de uitkomst vergelijkbaar blijft met het meetverslag. */
const GRENZEN_URL = 'https://api.pdok.nl/cbs/gebiedsindelingen/ogc/v1/collections/'
  + 'gemeente_gegeneraliseerd/items'
  + `?jaarcode=${JAAR}&limit=400&f=json&crs=http%3A%2F%2Fwww.opengis.net%2Fdef%2Fcrs%2FEPSG%2F0%2F28992`;

async function haalGrenzen() {
  const pad = vlag('grenzen');
  if (pad) {
    return { bron: `bestand ${pad}', verzoeken: 0`, verzoeken: 0, geo: JSON.parse(readFileSync(pad, 'utf8')) };
  }
  const r = await fetch(GRENZEN_URL, { headers: { accept: 'application/geo+json' } });
  if (!r.ok) throw new Error(`grenzen: HTTP ${r.status}`);
  const tekst = await r.text();
  return { bron: GRENZEN_URL, verzoeken: 1, bytes: tekst.length, geo: JSON.parse(tekst) };
}

/** Eén gemeente: de telling, de zon, en het profiel. */
async function bouwGemeente(feature, bulkZon) {
  const p = feature.properties;
  const s = naarStatcode(p.statcode, { soort: 'gemeente' });
  if (!s.ok) return { ok: false, code: p.statcode, waarom: s.waarom };

  const ent = maakGebied({
    soort: 'gemeente', identificatie: s.statcode, naam: p.statnaam, jaargang: p.jaarcode,
  });
  if (!ent.ok) return { ok: false, code: s.statcode, waarom: ent.waarom };

  const t0 = Date.now();
  const agg = await gebiedsaggregatie({
    gebied: { soort: 'gemeente', naam: p.statnaam, code: s.statcode },
    polygoon: feature.geometry,
    /* max_panden 0: de TELROUTE en niet de pandroute. De volledige pandroute
       kost voor heel Nederland 95 verzoeken en 59.603.364 B per gemeente-orde
       en levert het grondvlak; die staat op MOMENT.PROFIELBOUW en is een eigen
       keuze met `--diep`. */
    max_panden: heeft('diep') ? 500000 : 0,
  });
  const ms = Date.now() - t0;

  const metingen = {};
  if (agg.status === 'GEMETEN' && agg.waarde) {
    metingen.panden_totaal = {
      waarde: agg.waarde.panden_totaal ?? null,
      route: heeft('diep') ? 'bag_wfs_panden' : 'bag_wfs_telling',
      methode: 'fes:Intersects op bag:pand, geteld met resultType=hits',
      peildatum: agg.waarde.peildatum,
    };
    metingen.bouwjaar = {
      klassen: (agg.waarde.bouwjaar?.klassen || [])
        .map((k) => ({ sleutel: k.sleutel, label: k.label, panden: k.panden })),
      na_peiljaar: agg.waarde.bouwjaar?.na_peiljaar,
      onbekend: agg.waarde.bouwjaar?.onbekend,
      peiljaar: agg.waarde.peiljaar,
      route: heeft('diep') ? 'bag_wfs_panden' : 'bag_wfs_telling',
      methode: agg.waarde.bouwjaar?.methode === 'UIT_FEATURES'
        ? 'pand voor pand geteld uit de opgehaalde panden'
        : 'één telling per klasse bij de bron',
    };
    metingen.grondvlak = agg.waarde.grondvlak?.som_m2 != null
      ? {
        som_m2: agg.waarde.grondvlak.som_m2,
        panden_gemeten: agg.waarde.grondvlak.panden_gemeten,
        route: 'bag_wfs_panden',
        methode: agg.waarde.grondvlak.methode,
      }
      : { som_m2: null, waarom: agg.waarde.grondvlak?.waarom };
  }

  if (bulkZon) {
    const z = zonUitBulk(bulkZon, s.statcode);
    metingen.zon = z.ok
      ? { totaal_kwp: z.totaal_kwp, veld_kwp: z.veld_kwp, installaties: z.installaties, periode: z.periode }
      : { waarom: z.waarom };
  }

  const uit = maakGebiedsprofiel({ gebied: ent.gebied, metingen });
  return {
    ok: uit.ok, code: s.statcode, naam: p.statnaam, ms,
    panden: agg.waarde?.panden_totaal ?? null,
    profiel: uit.ok ? uit.profiel : null,
    waarom: uit.ok ? null : uit.waarom,
    agg_status: agg.status, agg_waarom: agg.waarom || null,
  };
}

/* ============================================================== opdrachtregel */
if (heeft('lijst')) {
  const pad = join(WORTEL, INDEXBESTAND);
  if (!existsSync(pad)) {
    console.log(`geen voorraad: ${join(WORTEL, INDEXBESTAND)} bestaat niet`);
    process.exit(0);
  }
  const idx = JSON.parse(readFileSync(pad, 'utf8'));
  const rijen = idx.gebieden || idx.profielen || [];
  console.log(`VOORRAAD  ${rijen.length} profiel(en) in ${WORTEL}`);
  for (const r of rijen.slice(0, 20)) {
    console.log(`  ${String(r.identificatie || r.id).padEnd(12)} ${String(r.naam || '').padEnd(28)} velden ${r.velden_gevuld ?? '?'}`);
  }
  process.exit(0);
}

const g = await haalGrenzen();
const alle = (g.geo.features || []).filter((f) => f.properties?.statcode);
console.log(`GRENZEN   ${alle.length} gemeenten, ${g.verzoeken} verzoek(en)`);

const teller = nieuweTeller();
let bulkZon = null;
try {
  const b = await haalZonbulk({ teller, moment: MOMENT.PER_UITGAVE });
  bulkZon = b.ok ? b : null;
  console.log(`ZONBULK   ${bulkZon ? `${bulkZon.rijen?.length ?? '?'} rijen` : `niet gehaald: ${b.waarom}`}`);
} catch (e) {
  console.log(`ZONBULK   niet gehaald: ${e.message}`);
}

/* Welke gemeenten. Geen van de drie vlaggen = niets doen, met de uitleg. */
let doel = [];
if (vlag('gemeenten')) {
  const codes = new Set(vlag('gemeenten').split(',').map((s) => s.trim()).filter(Boolean));
  doel = alle.filter((f) => codes.has(f.properties.statcode)
    || codes.has(naarStatcode(f.properties.statcode, { soort: 'gemeente' }).statcode));
} else if (vlag('provincie')) {
  console.error('--provincie is NIET gebouwd: de grenzencollectie draagt geen provincienaam per '
    + 'gemeente. Gebruik --gemeenten met de codes, of --alles.');
  process.exit(1);
} else if (heeft('alles')) {
  const vanaf = Number(vlag('vanaf') || 0);
  const aantal = Number(vlag('aantal') || alle.length);
  doel = alle.slice(vanaf, vanaf + aantal);
} else {
  console.error('geef --gemeenten <codes>, --alles, of --lijst. Zonder keuze bouwt dit script niets.');
  process.exit(1);
}

console.log(`DOEL      ${doel.length} gemeente(n)${DROOG ? ' — DROOG, er wordt niets geschreven' : ''}`);

const uitkomsten = [];
for (const [i, f] of doel.entries()) {
  const r = await bouwGemeente(f, bulkZon);
  uitkomsten.push(r);
  const velden = r.profiel?.dekking?.velden_gevuld ?? 0;
  let bewaard = '(droog)';
  if (!DROOG && r.ok && r.profiel) {
    const b = bewaar(r.profiel);
    bewaard = b.ok ? 'bewaard' : `NIET bewaard: ${b.waarom}`;
  } else if (!r.ok) {
    bewaard = `overgeslagen: ${r.waarom || r.agg_waarom}`;
  }
  console.log(`  ${String(i + 1).padStart(4)}/${doel.length}  ${r.code} ${String(r.naam || '').padEnd(26)} `
    + `panden ${String(r.panden ?? '—').padStart(7)}  velden ${velden}/9  ${String(r.ms).padStart(6)} ms  ${bewaard}`);
}

if (!DROOG) {
  const idx = bouwIndex();
  const bi = bewaarIndex(idx);
  console.log(`INDEX     ${bi.ok ? bi.pad : `niet geschreven: ${bi.waarom}`}`);
}

const geslaagd = uitkomsten.filter((r) => r.ok).length;
const ms = uitkomsten.reduce((a, r) => a + (r.ms || 0), 0);
console.log('');
console.log(`GEBOUWD   ${geslaagd} van ${doel.length}`);
console.log(`VERZOEKEN bouwlaag ${teller.verzoeken} (grenzen ${g.verzoeken} apart geteld)`);
console.log(`TIJD      ${Math.round(ms / 100) / 10} s aan tellingen`);
if (geslaagd < doel.length) {
  console.log('NIET GEBOUWD:');
  for (const r of uitkomsten.filter((x) => !x.ok)) {
    console.log(`  ${r.code} — ${r.waarom || r.agg_waarom || 'geen reden gegeven'}`);
  }
}
