#!/usr/bin/env node
/* ============================================================================
   AUTHORITY ENGINE — DE AANROEP
   ----------------------------------------------------------------------------
   Draait de keten: oogst → filter → vertaal → toets → schrijf. Schrijft naar
   `uitvoer/authority/` op deze machine en doet verder niets: geen publicatie,
   geen verzending, geen externe aanroep buiten de twee KOOP-hosts.

   TWEE STANDEN, en OFFLINE is de standaard:

     --offline   (standaard) leest de besluitteksten uit
                 `test/fixtures/besluittekst-*.html`. Dat zijn letterlijke
                 kopieën van de html-manifestaties die op 30 november 2026 van
                 repository.overheid.nl zijn opgehaald. Deze stand doet NUL
                 netwerkverzoeken.
     --online    haalt de metadata bij KOOP SRU en de teksten bij het
                 FRBR-repository. Dat zijn 2 SRU-verzoeken (één per bronhouder)
                 plus één verzoek per publicatie die de voorselectie haalt.
                 Gemeten over september tot november 2026 is dat 2 + 3 = 5.

   WAAROM OFFLINE DE STANDAARD IS. Deze keten wordt in een toets en in een
   poort aangeroepen. Een standaard die het netwerk opzoekt, belast een
   overheidsbron bij elke proefrun en maakt de uitkomst afhankelijk van de dag.

   `--online` ZEGT NIETS OVER PUBLICEREN. Het betekent alleen dat de teksten van
   de bron komen in plaats van uit een fixture. Er is in dit bestand geen vlag
   die iets uitgeeft, verstuurt of plaatst, en die komt er ook niet.
   ========================================================================== */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STATUS } from '../rapport/bronnen.mjs';
import { oogst, naarPlatteTekst } from './oogst.mjs';
import { registerKlaar, laadRegister, REGISTERPAD } from './register.mjs';
import { bouwUitgifte, schrijfBulletin, UITVOERMAP } from './bulletin.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const FIXTUREMAP = join(HIER, 'test', 'fixtures');

/**
 * De besluitteksten uit de fixtures, per sleutel.
 *
 * LEEST ALLEEN WAT ER STAAT. Een sleutel in het register waarvoor geen fixture
 * bestaat, komt niet in de uitkomst; `bouwVertalingen()` zet hem dan in
 * `zonder_tekst` met de reden erbij. Dat is beter dan hier een lege string
 * terug te geven, want een lege tekst zou poort B5 onbeslisbaar maken in plaats
 * van de post zichtbaar over te slaan.
 */
export function tekstenUitFixtures(map = FIXTUREMAP) {
  const uit = {};
  for (const naam of readdirSync(map)) {
    const m = naam.match(/^besluittekst-(.+)\.html$/);
    if (!m) continue;
    uit[m[1]] = naarPlatteTekst(readFileSync(join(map, naam), 'utf8'));
  }
  return uit;
}

/**
 * De besluitteksten van de bron, per sleutel.
 *
 * EEN MISLUKTE OOGST GEEFT GEEN LEGE TEKSTENLIJST TERUG. Dan zou het bulletin
 * "deze periode: niets" schrijven terwijl de bron niet heeft geantwoord. De
 * oogststatus reist mee zodat de aanroeper dat onderscheid houdt.
 */
export async function tekstenUitOogst({ vanaf, tot }) {
  const u = await oogst({ vanaf, tot });
  if (u.status === STATUS.FOUT || u.status === STATUS.GEWEIGERD) {
    return { status: u.status, waarom: u.waarom, teksten: null, oogst: u };
  }
  if (u.status === STATUS.ONBEKEND) {
    return { status: STATUS.ONBEKEND, waarom: u.waarom, teksten: {}, oogst: u };
  }
  const teksten = {};
  for (const it of u.waarde.items) {
    if (it._bron_ophaal?.tekst) teksten[it.publicatie_id] = it._bron_ophaal.tekst;
  }
  return { status: STATUS.GEMETEN, waarom: null, teksten, oogst: u };
}

/**
 * De hele keten.
 *
 * @param {object} opties { offline, peildatum, pad, map, schrijf }
 */
export async function draai({
  offline = true, peildatum = null, pad = REGISTERPAD, map = UITVOERMAP, schrijf = false,
} = {}) {
  const reg = laadRegister(pad);
  const periode = reg.periode;

  let bron;
  if (offline) {
    bron = { status: STATUS.GEMETEN, teksten: tekstenUitFixtures(), waarom: null, oogst: null };
  } else {
    bron = await tekstenUitOogst(periode);
  }

  if (bron.status === STATUS.FOUT || bron.status === STATUS.GEWEIGERD) {
    /* GEEN BULLETIN BIJ EEN NIET-ANTWOORDENDE BRON. Dit is de tak die het
       verschil tussen leeg en kapot vasthoudt tot bovenaan. */
    return {
      ok: false, fase: 'oogst', status: bron.status, waarom: bron.waarom,
      periode, geschreven: false,
    };
  }

  const klaar = registerKlaar(bron.teksten, { pad, peildatum });
  const uitgifte = bouwUitgifte(klaar, { peildatum });

  const uit = {
    ok: uitgifte.ok,
    fase: uitgifte.ok ? 'uitgifte' : 'poort',
    status: bron.status,
    periode,
    offline,
    oogst_waarom: bron.waarom,
    vertalingen: klaar.vertalingen.length,
    zonder_tekst: klaar.zonder_tekst,
    vormfouten: klaar.vormfouten,
    poortbevindingen: uitgifte.ok ? [] : (uitgifte.bevindingen || uitgifte.redenen || []),
    model: uitgifte.ok ? uitgifte.model : null,
    markdown: uitgifte.ok ? uitgifte.markdown : null,
    html: uitgifte.ok ? uitgifte.html : null,
  };

  if (schrijf) {
    const w = schrijfBulletin(uitgifte, { map });
    uit.geschreven = w.geschreven;
    uit.paden = w.paden || null;
    uit.schrijf_waarom = w.waarom || null;
  } else {
    uit.geschreven = false;
  }
  return uit;
}

/* ------------------------------------------------------------------- CLI */

function leesVlaggen(argv) {
  return {
    offline: !argv.includes('--online'),
    schrijf: argv.includes('--schrijf'),
    peildatum: (argv.find((a) => a.startsWith('--peildatum=')) || '').split('=')[1] || null,
  };
}

async function main() {
  const v = leesVlaggen(process.argv.slice(2));
  const u = await draai({ ...v, schrijf: v.schrijf });

  console.log(`AUTHORITY BULLETIN — ${u.periode.vanaf} t/m ${u.periode.tot}`);
  console.log(`STAND        = ${u.offline ? 'OFFLINE (fixtures, 0 netwerkverzoeken)' : 'ONLINE (KOOP SRU + FRBR)'}`);
  console.log(`OOGST        = ${u.status}${u.oogst_waarom ? ` — ${u.oogst_waarom}` : ''}`);
  console.log(`VERTALINGEN  = ${u.vertalingen}`);
  if (u.zonder_tekst?.length) {
    for (const z of u.zonder_tekst) console.log(`  ZONDER TEKST ${z.sleutel}: ${z.waarom}`);
  }
  if (u.vormfouten?.length) {
    for (const f of u.vormfouten) console.log(`  VORMFOUT     ${f.sleutel}: ${f.waarom}`);
  }
  if (!u.ok) {
    console.log(`POORT        = ROOD (fase ${u.fase})`);
    for (const b of u.poortbevindingen) {
      console.log(`  ${typeof b === 'string' ? b : `${b.code}: ${b.waarom}`}`);
    }
    console.log('GESCHREVEN   = NEE');
    console.log('EINDOORDEEL  = FAIL');
    process.exitCode = 1;
    return;
  }
  console.log('POORT        = GROEN (A1–A4, W1–W6, B1–B5, P1–P4)');
  console.log(`ITEMS        = ${u.model.items.length}`);
  for (const it of u.model.items) {
    console.log(`  ${it.rechtskracht.padEnd(13)} ${it.sleutel}  ${it.ingangsdatum || 'geen ingangsdatum'}`);
  }
  console.log(`GESCHREVEN   = ${u.geschreven ? `JA — ${u.paden.markdown}, ${u.paden.html}` : 'NEE (geef --schrijf mee)'}`);
  console.log('GEPUBLICEERD = NEE    VERZONDEN = NEE');
  console.log('EINDOORDEEL  = PASS');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => { console.error(`FOUT: ${e.message}`); process.exitCode = 1; });
}
