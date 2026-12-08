/* ============================================================================
   DE GRADATIEPOORT — de claim "technisch lokaal gereed" tegen het register
   ----------------------------------------------------------------------------
   Gat G-88b54e9d, uit de dekkingsanalyses van 3 december: *"eindrapport.md zet
   de SEO- en GEO-laag in fase A op 'technisch lokaal gereed'."* De terugmelding
   van ronde 3 zei erover: de documenten zijn van mij, maar de claim weerleggen
   vraagt een eigen meting van de hele laag — en die is toen niet gedaan.

   DAT WAS DE VERKEERDE VRAAG. De claim hoeft niet te worden weerlegd; zij hoort
   een MEETLAT te hebben. Gradatie A betekent in het releaseplan "draait op deze
   machine, met toetsen". Dat is exact wat de centrale requirementsmatrix per
   requirement vastlegt met LOKAAL_OPERATIONEEL. Een laag in gradatie A mag dus
   geen requirement dragen dat daaronder staat — en staat er wel zo'n
   requirement, dan hoort de claim die UITZONDERING BIJ NAAM te noemen.

   Deze poort meet precies dat, in drie stappen:

     1. welke lagen staat het eindrapport in gradatie A?
     2. welke requirements horen bij die lagen, en wat is hun status?
     3. noemt het eindrapport elke uitzondering bij naam?

   ───────────────────────── WAT ZIJ NIET DOET ────────────────────────────────
   Zij verlaagt de gradatie niet en zij verhoogt geen status. Een gradatie is
   een uitspraak van het dossier; deze poort zegt alleen of die uitspraak op het
   register rust of erboven hangt. Gemeten op 5 december 2026 hing zij erboven:
   drie van de drie lagen in gradatie A dragen een requirement onder
   LOKAAL_OPERATIONEEL, en geen van die vijf requirements werd bij de claim
   genoemd.

   Draaien: node docs/strategisch-dossier/gradatiepoort.mjs [--json]
   ========================================================================== */

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REQUIREMENTS, STATUS } from './requirements.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const EINDRAPPORT = resolve(HIER, 'eindrapport.md');

/** De statussen die "draait op deze machine, met toetsen" waarmaken. */
export const GRADATIE_A_WAARDIG = Object.freeze([
  STATUS.LOKAAL_OPERATIONEEL,
  STATUS.VOLLEDIG_OPERATIONEEL,
]);

/**
 * De lagen die het eindrapport in gradatie A zet, met de requirements die hen
 * dekken. De toewijzing komt uit het `herkomst`-veld van de matrix — de
 * paragraaf van de opdracht — en niet uit een eigen lezing van de laagnaam.
 */
export const GRADATIE_A = Object.freeze([
  {
    laag: 'de scheduler, de wachtrij en de monitoring',
    noemt: /de scheduler, de wachtrij, de monitoring/,
    families: ['AUT'],
    waarom: 'FC §34 tot §38 zijn de scheduler, de dependency graph, de operationele betrouwbaarheid en het '
      + 'kostenmodel; dat is de laag die het eindrapport hier benoemt',
  },
  {
    laag: 'de SEO- en GEO-laag',
    noemt: /de SEO- en GEO-laag/,
    families: ['SEO', 'GEO'],
    waarom: 'FC §21 tot §25',
  },
  {
    laag: 'de Authority-producten',
    noemt: /de Authority-producten/,
    families: ['AUTH'],
    waarom: 'FC §26 tot §28',
  },
]);

export function meet({ bron = null } = {}) {
  const tekst = bron ?? readFileSync(EINDRAPPORT, 'utf8');

  /* De regel van de tabel die gradatie A draagt. Zonder die regel is er geen
     claim om te meten, en dan is dit NIET GEMETEN en geen PASS. */
  const regels = tekst.split('\n');
  const nr = regels.findIndex((r) => /gradatie\s*\|/i.test(r) === false
    && /A\s*·\s*technisch lokaal gereed/.test(r));
  const regel = nr === -1 ? undefined : regels[nr];

  /* ─────────── HET VENSTER WAARIN EEN UITZONDERING MAG STAAN ──────────────
     De naam van een uitzondering moet BIJ DE CLAIM staan, niet ergens anders
     in een rapport van duizend regels. Zou de controle het hele bestand
     aflezen, dan zou een toevallige vermelding dertig paragrafen verderop de
     claim dekken — en dat is precies de soort stille dekking die dit dossier
     al een keer heeft laten passeren. Het venster loopt daarom van de
     claimregel tot het einde van de tabel en de alinea's eronder, en stopt bij
     de eerstvolgende horizontale lijn of kop van hetzelfde niveau. */
  const venster = nr === -1 ? '' : (() => {
    const rest = regels.slice(nr);
    const eind = rest.findIndex((r, i) => i > 0 && /^(---\s*$|## )/.test(r));
    return (eind === -1 ? rest : rest.slice(0, eind)).join('\n');
  })();

  const lagen = [];
  for (const def of GRADATIE_A) {
    const geclaimd = regel ? def.noemt.test(regel) : null;
    const reqs = REQUIREMENTS.filter((r) => def.families.includes(r.id.split('-')[0]));
    const uitzonderingen = reqs.filter((r) => !GRADATIE_A_WAARDIG.includes(r.status));
    const benoemd = uitzonderingen.filter((r) => new RegExp(`\\b${r.id}\\b`).test(venster));
    lagen.push({
      laag: def.laag,
      waarom: def.waarom,
      geclaimd_in_gradatie_a: geclaimd,
      requirements: reqs.map((r) => `${r.id}:${r.status}`),
      uitzonderingen: uitzonderingen.map((r) => ({ id: r.id, status: r.status })),
      uitzonderingen_benoemd: benoemd.map((r) => r.id),
      uitzonderingen_stil: uitzonderingen.filter((r) => !benoemd.includes(r)).map((r) => r.id),
    });
  }

  const stil = lagen.flatMap((l) => (l.geclaimd_in_gradatie_a ? l.uitzonderingen_stil : []));
  const zonderClaimregel = regel === undefined;

  return {
    regel_gevonden: !zonderClaimregel,
    claimregel: regel ?? null,
    venster_regels: venster ? venster.split('\n').length : 0,
    lagen,
    uitzonderingen: lagen.reduce((a, l) => a + l.uitzonderingen.length, 0),
    stille_uitzonderingen: stil,
    oordeel: zonderClaimregel ? 'NIET GEMETEN' : (stil.length ? 'CLAIM BOVEN HET REGISTER' : 'PASS'),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const u = meet();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(u, null, 2));
  } else {
    console.log('GRADATIEPOORT — gradatie A ("technisch lokaal gereed") tegen de centrale matrix\n');
    if (!u.regel_gevonden) {
      console.log('  DE CLAIMREGEL IS NIET GEVONDEN in eindrapport.md. Dat is NIET GEMETEN en geen PASS.');
    }
    for (const l of u.lagen) {
      const merk = l.geclaimd_in_gradatie_a === null ? '??' : (l.geclaimd_in_gradatie_a ? 'IN A' : 'niet');
      console.log(`  ${merk}  ${l.laag}`);
      console.log(`        ${l.requirements.join('  ')}`);
      if (!l.uitzonderingen.length) {
        console.log('        geen uitzondering: elk requirement staat op LOKAAL_OPERATIONEEL of hoger');
      } else {
        for (const x of l.uitzonderingen) {
          const bij = l.uitzonderingen_benoemd.includes(x.id) ? 'BENOEMD bij de claim' : 'NIET BENOEMD';
          console.log(`        uitzondering ${x.id} op ${x.status} — ${bij}`);
        }
      }
    }
    console.log(`\n  ${u.uitzonderingen} uitzonderingen, ${u.stille_uitzonderingen.length} daarvan STIL`);
    console.log(`\nEINDOORDEEL GRADATIEPOORT = ${u.oordeel}`);
  }
  if (u.oordeel !== 'PASS') process.exitCode = 1;
}
