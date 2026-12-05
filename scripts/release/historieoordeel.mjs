#!/usr/bin/env node
/* ============================================================================
   HET OORDEEL OVER EEN CREDENTIALVORM DIE IN DE HISTORIE STAAT
   ----------------------------------------------------------------------------
     node scripts/release/historieoordeel.mjs
     node scripts/release/historieoordeel.mjs --json

   WAAROM DIT BESTAND BESTAAT. `secretaudit.mjs` sectie 3 vindt credentialvormen
   ÍN gevolgde bestanden in de historie, en eindigt — letterlijk, in zijn eigen
   uitvoer van 5 december 2026:

     2 OPEN treffer(s): niet uitgezonderd en niet vrijgegeven
     ELK VAN HEN VRAAGT EEN OORDEEL, en de audit kan dat niet geven

   Dat is juist: of een waarde ooit ECHT is geweest, kan een patroon niet zien.
   Maar een openstaand oordeel dat nergens staat, bestaat in de praktijk niet —
   en §43 hangt er een harde gevolgtrekking aan: *"Wanneer een bestaande
   productiesleutel aantoonbaar is blootgesteld, markeer intrekking als
   onmiddellijke productievoorwaarde."* Zonder oordeel is dat niet te bepalen.

   WAAROM DE BESTAANDE VRIJGAVEMARKERING HIER NIET WERKT, en dat is het hele
   punt. `secretaudit.mjs` en `intelligence/ops/geheimenscan.mjs` lezen een
   markering IN de regel (`geheimenscan: ok — <reden>`). Die vorm is goed voor
   de HUIDIGE boom, want daar kun je de regel aanpassen. In de HISTORIE kun je
   dat niet: de blob is onveranderlijk. Een oordeel over een historische blob
   moet dus buiten die blob staan, en dit is die plek.

   DRIE EISEN AAN DIT REGISTER, en elk is een poort:

   1 · ELKE OPEN TREFFER HEEFT EEN OORDEEL. Anders is het register een
       selectie en niet een register.
   2 · ELK OORDEEL WIJST NAAR EEN BLOB DIE ER NOG IS, EN DIE HET PATROON NOG
       DRAAGT. Een bewijsveld kan verouderen; deze week bleken twee
       requirements al gerepareerd terwijl hun bewijsveld het tegendeel zei.
       Een oordeel over een blob die niet meer bestaat, is dode vracht; een
       oordeel over een blob die het patroon niet meer draagt, dekt iets
       anders dan het beweert.
   3 · EEN OORDEEL `ECHT_OPEN` MAAKT ROTATIE EEN PRODUCTIEVOORWAARDE. Dat is
       de enige uitslag die iets afdwingt, en zij is er met opzet: zonder haar
       zou het register alleen kunnen vrijpleiten.

   WAT DIT REGISTER NIET IS: geen uitzonderingslijst op PAD. Een pad vrijgeven
   zou een echt geheim dat er later in belandt stil doorlaten. Elk oordeel
   hangt aan de combinatie commit + pad + soort, en dus aan precies één blob.
   ========================================================================== */
import { spawnSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { historieInhoud, trefferRegels, PATRONEN } from './secretaudit.mjs';
import {
  OORDEEL, REGISTER, hoortBij, oordeelBij,
} from './historieregister.mjs';

export { OORDEEL, REGISTER, hoortBij, oordeelBij };

const DIT = fileURLToPath(import.meta.url);
export const WORTEL = resolve(dirname(DIT), '..', '..');

/* ----------------------------------------------------------------------------
   DE METING
-------------------------------------------------------------------------- */
function git(args) {
  const r = spawnSync('git', args, {
    cwd: WORTEL, encoding: 'buffer', maxBuffer: 64 * 1024 * 1024,
  });
  return { ok: r.status === 0, buf: r.stdout, fout: String(r.stderr || '') };
}

/**
 * Toetst elk registerblok tegen de historie.
 *
 * DRIE UITSLAGEN PER BLOK, en de derde is de reden dat dit bestaat:
 *   GELDIG       — de blob bestaat en draagt het patroon nog
 *   BLOB_WEG     — de blob bestaat niet meer in die commit: dode vracht
 *   GEEN_TREFFER — de blob bestaat, maar draagt het patroon niet meer: dit
 *                  oordeel dekt iets anders dan het beweert
 */
export function toetsRegister({ register = REGISTER, patronen = PATRONEN } = {}) {
  return register.map((r) => {
    const blob = git(['cat-file', 'blob', `${r.commit}:${r.pad}`]);
    if (!blob.ok) {
      return { ...r, stand: 'BLOB_WEG', waarom: `git kent ${r.commit}:${r.pad} niet` };
    }
    const p = patronen.find((x) => x.naam === r.soort);
    if (!p) {
      return { ...r, stand: 'GEEN_TREFFER', waarom: `'${r.soort}' is geen bekend patroon` };
    }
    const plekken = trefferRegels(blob.buf.toString('utf8'), p.patroon);
    if (!plekken.length) {
      return {
        ...r, stand: 'GEEN_TREFFER',
        waarom: `de blob draagt '${r.soort}' niet meer; dit oordeel dekt iets anders dan het beweert`,
      };
    }
    return { ...r, stand: 'GELDIG', plekken: plekken.length };
  });
}

export function meet({ wortel = WORTEL } = {}) {
  const hi = historieInhoud({ wortel });
  if (!hi.ok) {
    return {
      ok: false,
      waarom: `de inhoudsscan over de historie is NIET GEDRAAID: ${hi.waarom}`,
    };
  }
  const open = hi.treffers.filter((t) => !t.uitgezonderd && !t.vrijgegeven);
  const beoordeeld = open.map((t) => ({
    commit: t.commit, pad: t.pad, soort: t.soort,
    regels: t.regels, oordeel: oordeelBij(t),
  }));
  const geblokt = toetsRegister();

  const zonderOordeel = beoordeeld.filter((b) => b.oordeel === OORDEEL.NIET_BEOORDEELD);
  const echtOpen = beoordeeld.filter((b) => b.oordeel === OORDEEL.ECHT_OPEN);
  const dodeVracht = geblokt.filter((g) => g.stand !== 'GELDIG');

  const controles = [
    {
      naam: 'elke OPEN treffer in de historie heeft een oordeel',
      goed: zonderOordeel.length === 0,
      meting: `${open.length} open treffer(s), ${zonderOordeel.length} zonder oordeel`,
      details: zonderOordeel.map((b) => `${b.commit.slice(0, 12)}:${b.pad} — ${b.soort}`),
    },
    {
      naam: 'elk oordeel wijst naar een blob die bestaat EN het patroon nog draagt',
      goed: dodeVracht.length === 0,
      meting: `${geblokt.length} oordeel/oordelen, ${dodeVracht.length} niet meer geldig`,
      details: dodeVracht.map((g) => `${g.commit}:${g.pad} — ${g.stand}: ${g.waarom}`),
    },
    {
      naam: 'geen enkel oordeel staat op ECHT_OPEN',
      goed: echtOpen.length === 0,
      meting: echtOpen.length === 0
        ? 'nul blootgestelde echte waarden'
        : `${echtOpen.length} ECHT_OPEN — rotatie is een ONMIDDELLIJKE productievoorwaarde`,
      details: echtOpen.map((b) => `${b.commit.slice(0, 12)}:${b.pad}`),
    },
    {
      naam: 'elk oordeel draagt een grond EN hoe het is gemeten',
      goed: REGISTER.every((r) => r.grond && r.hoe_gemeten && r.datum && r.door),
      meting: `${REGISTER.length} oordeel/oordelen`,
      details: REGISTER
        .filter((r) => !(r.grond && r.hoe_gemeten && r.datum && r.door))
        .map((r) => `${r.commit}:${r.pad}`),
    },
  ];

  return {
    ok: true,
    open_treffers: open.length,
    beoordeeld,
    register: geblokt.map(({ grond, hoe_gemeten, ...rest }) => ({
      ...rest,
      /* GROND EN METING AFGEKAPT IN DE JSON-UITVOER, voluit in het register
         zelf. Een verslag dat vier alinea's grond per treffer afdrukt, wordt
         niet gelezen. */
      grond: `${String(grond).slice(0, 160)}…`,
      hoe_gemeten: `${String(hoe_gemeten).slice(0, 160)}…`,
    })),
    controles,
    eindoordeel: controles.every((c) => c.goed)
      ? 'ELKE HISTORIETREFFER IS BEOORDEELD — geen rotatie nodig'
      : 'HET OORDEELSREGISTER IS NIET VOLLEDIG',
  };
}

/* ----------------------------------------------------------------------------
   CLI
-------------------------------------------------------------------------- */
const DIRECT = process.argv[1] && resolve(process.argv[1]) === resolve(DIT);
if (DIRECT) {
  const uit = meet();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(uit, null, 2));
  } else if (!uit.ok) {
    console.log(`HISTORIEOORDEEL = NIET GEMETEN — ${uit.waarom}`);
  } else {
    const streep = '='.repeat(92);
    console.log(`\n${streep}`);
    console.log('HISTORIEOORDEEL — het menselijke oordeel dat secretaudit sectie 3 niet kan geven');
    console.log(streep);
    console.log('');
    console.log(`  open treffers in de historie   ${uit.open_treffers}`);
    console.log(`  oordelen in het register       ${REGISTER.length}`);
    console.log('');
    for (const b of uit.beoordeeld) {
      console.log(`  ${b.oordeel.padEnd(16)} ${b.soort}`);
      console.log(`    pad      ${b.pad}`);
      console.log(`    commit   ${b.commit.slice(0, 12)}`);
      const r = REGISTER.find((x) => hoortBij(x, b));
      if (r) {
        console.log(`    gevolg   ${r.gevolg}`);
        console.log(`    gemeten  ${r.datum} door ${r.door}`);
      }
    }
    console.log('');
    for (const c of uit.controles) {
      console.log(`  ${c.goed ? 'GOED' : 'FOUT'}  ${c.naam}`);
      console.log(`        ${c.meting}`);
      for (const d of c.details) console.log(`        · ${d}`);
    }
    console.log('');
    console.log(`EINDOORDEEL HISTORIEOORDEEL = ${uit.eindoordeel}`);
    console.log(`${streep}\n`);
  }
  if (!uit.ok || !uit.controles?.every((c) => c.goed)) process.exitCode = 1;
}

export default meet;
