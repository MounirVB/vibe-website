#!/usr/bin/env node
/* ============================================================================
   PSEO-02 — DE LOKALE PILOT
   ----------------------------------------------------------------------------
   node scripts/seo/pseo/pilot.mjs --map <doelmap>

   Bouwt alle kandidaten, laat `besluit.mjs` over elk van hen beslissen, en
   schrijft ALLEEN de goedgekeurde kandidaten als HTML-bestand weg. Van elke
   kandidaat — ook de geweigerde — komt het volledige besluit met alle zes
   poorten in `besluiten.json`.

   PUBLICEERT NIETS. Raakt geen bestaande .html, geen sitemap, geen
   data/seo/routes.json en geen data/seo/publicatiebesluit.json.

   `--map` IS VERPLICHT, EN DE DOELMAP MAG NIET IN DE REPOSITORY LIGGEN
   tenzij je dat met `--in-repo` bevestigt. Dat is geen voorzichtigheid maar een
   gemeten reden, en de meting staat hieronder mét het commando.

   POORT 1 EN POORT 5 VAN `scripts/seo/audit.mjs` LOPEN OVER ELK .html-BESTAND IN
   DE WERKBOOM, ook onder `scripts/`. Poort 1 faalt op elk bestand zonder regel in
   data/seo/routes.json; poort 5 faalt op elk bestand zonder canonical, en
   `pagina.mjs` zet er met opzet geen canonical in omdat een pilotbestand geen
   publieke URL heeft. Eén pilotbestand in de werkboom zet er dus TWEE
   bevindingen bij, één per poort.

   GEMETEN op 2026-11-30 met `node scripts/seo/audit.mjs`, zonder enig
   pilotbestand in de werkboom: 456 bestanden, poort 1 FAIL met 8 bevindingen
   'bestand zonder registerregel' en poort 5 FAIL met precies diezelfde 8
   bestanden. Vier ervan staan onder `scripts/authority/test/fixtures/` — dát is
   het bewijs dat beide poorten de map `scripts/` werkelijk inlopen.

   DAT GETAL ACHT IS GEEN BASISLIJN EN HOORT NIET ALS ZODANIG GELEZEN TE WORDEN.
   Het hangt af van wat andere sessies in deze gedeelde werkboom hebben
   neergezet; een eerdere meting van dezelfde poort gaf zes. Wat NIET verschuift
   is het mechanisme: per pilotbestand één bevinding per poort. Daarom staat hier
   het mechanisme en is het getal gedateerd.

   DE TWEEDE VAL UIT DE EERSTE RONDE IS WEG, EN DAT STAAT HIER OMDAT EEN ONWARE
   REDEN WORDT NAGESCHREVEN. Er stond: "`scripts/seo/classificeer.mjs` sluit de
   map scripts/ NIET uit, dus een .html daar wordt als publieke pagina geteld".
   Dat is onwaar geworden: `classificeer.mjs` sluit `scripts` WEL uit, met als
   gemeten reden vier HTML-fixtures in `scripts/authority/test/fixtures/` die de
   classificatiepoort rood maakten. `test/pilot.test.mjs` leest
   `UITGESLOTEN_MAPPEN` uit die module en wordt rood zodra die regel weer
   verdwijnt — dan moet deze alinea terug.

   WAT 'MINSTENS DERTIG' IN PSEO-02 BETEKENT: EEN OPEN KEUZE, NIET AAN DEZE
   MODULE. De backlogregel heet 'Lokale pilot met minstens dertig
   kandidaatpaginas' (docs/autonoom/backlog.mjs, status TODO). Gemeten uitkomst
   van dit script op 2026-11-30: 78 kandidaten beoordeeld, 9 door alle zes
   poorten. Onder de lezing 'dertig KANDIDATEN' is dat gehaald — 78 ≥ 30, en
   `test/besluit.test.mjs` houdt die ondergrens vast. Onder de lezing 'dertig
   PAGINA'S die door alle poorten komen' niet: 9 < 30. Dit script kiest niet
   tussen die twee lezingen en verlaagt geen drempel om aan een getal te komen —
   dat zou precies de engine opleveren die pagina's maakt omdat het kan. Beide
   getallen staan in de uitvoer, zodat de keuze zichtbaar bij een mens ligt.
   ========================================================================== */
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join, resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { alleKandidaten } from './kandidaten.mjs';
import { beslisAlles, telling, STATUS, STATUSVOLGORDE, POORTEN } from './besluit.mjs';
import { paginaHtml } from './pagina.mjs';
import { PILOTDREMPEL, KERNSIGNAAL_DREMPEL, POORT11 } from './overlap.mjs';
import { esc } from '../lib/sjabloon.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..', '..');

const argv = process.argv.slice(2);
const vlag = (n, d = null) => {
  const i = argv.indexOf(`--${n}`);
  return i === -1 ? d : (argv[i + 1]?.startsWith('--') ? true : argv[i + 1] ?? true);
};
const heeft = (n) => argv.includes(`--${n}`);

/* ----------------------------------------------------------------- overzicht */

function indexHtml(besluiten, t, map) {
  const rij = (b) => {
    const k = b.kandidaat;
    const s = b.besluit;
    const door = s.status === STATUS.WACHT_OP_VRIJGAVE || s.status === STATUS.GEPUBLICEERD;
    return `      <tr>
        <td>${esc(k.familie)}</td>
        <td><code>${esc(k.url)}</code></td>
        <td class="${door ? 'ja' : 'nee'}">${esc(s.status)}</td>
        <td>${door ? `<a href="paginas/${esc(k.bestand)}">bekijk</a>` : '—'}</td>
        <td>${esc(s.reden)}</td>
      </tr>`;
  };

  const perStatus = STATUSVOLGORDE
    .map((s) => `      <li><b>${esc(s)}</b>: ${t.per_status[s] || 0}</li>`).join('\n');
  const perPoort = POORTEN.map(([naam]) => `      <li><b>${esc(naam)}</b>: eerste weigering `
    + `${t.per_poort_eerste[naam]}, weigert in totaal ${t.per_poort_alle[naam]}</li>`).join('\n');
  const perFamilie = Object.entries(t.per_familie)
    .map(([f, v]) => `      <li><b>${esc(f)}</b>: ${v.door} van ${v.kandidaten}</li>`).join('\n');

  return `<!DOCTYPE html>
<html lang="nl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>PSEO-02 — lokale pilot, ${t.kandidaten} kandidaten, ${t.door} door de poorten</title>
<meta name="robots" content="noindex, nofollow">
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; font: 15px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  main { max-width: 74rem; margin: 0 auto; padding: 0 1.25rem 4rem; }
  .vlag { background: #7a1b1b; color: #fff; padding: .75rem 1.25rem; font-weight: 700; }
  table { border-collapse: collapse; width: 100%; font-size: .85rem; }
  th, td { border-bottom: 1px solid rgba(128,128,128,.4); text-align: left; padding: .4rem .5rem; vertical-align: top; }
  td:nth-child(5) { font-size: .8rem; }
  .ja { color: #1b6b2a; font-weight: 700; } .nee { color: #9b1c1c; }
  code { font-size: .85em; }
  @media (prefers-color-scheme: dark) { body { background:#111; color:#eee; } .ja{color:#7ddc96;} .nee{color:#ff9c9c;} }
</style>
</head>
<body>
<div class="vlag">LOKALE PILOT — NIETS HIERVAN IS GEPUBLICEERD. Geen sitemap, geen routeregister, geen bestaande pagina aangeraakt.</div>
<main>
  <h1>PSEO-02 · ${t.kandidaten} kandidaten, ${t.door} door alle zes poorten</h1>

  <p>Van <b>${t.kandidaten}</b> kandidaten wachten <b>${t.door}</b> op een
  menselijke vrijgave en zijn er <b>${t.geweigerd}</b> geweigerd. Geen enkele
  kandidaat is gepubliceerd: dat kan deze engine niet, want stand
  <code>GEPUBLICEERD</code> vraagt een regel in
  <code>data/seo/publicatiebesluit.json</code> én een INDEX-regel in
  <code>data/seo/routes.json</code>, en dit script schrijft geen van beide.</p>

  <h2>PSEO-02 vraagt &ldquo;minstens dertig&rdquo; — twee lezingen, beide gemeten</h2>
  <ul>
    <li>dertig <b>kandidaten</b> beoordeeld: <b>${t.kandidaten}</b> —
      ${t.kandidaten >= 30 ? 'gehaald' : 'niet gehaald'}</li>
    <li>dertig <b>pagina&rsquo;s</b> die door alle zes poorten komen: <b>${t.door}</b> —
      ${t.door >= 30 ? 'gehaald' : 'niet gehaald'}</li>
  </ul>
  <p>Welke van die twee lezingen geldt, is een besluit van een mens. Dit script
  verlaagt geen drempel om aan een getal te komen: een engine die pagina&rsquo;s
  maakt omdat het kan, is in deze repository al één keer gemeten en leverde 29
  klikken op 349 pagina&rsquo;s.</p>

  <h2>Per stand op de ladder</h2>
  <ul>
${perStatus}
  </ul>

  <h2>Per poort</h2>
  <ul>
${perPoort}
  </ul>

  <h2>Per familie</h2>
  <ul>
${perFamilie}
  </ul>

  <h2>De drempels, en waar zij vandaan komen</h2>
  <ul>
    <li>inhoudsoverlap jaccard <b>${PILOTDREMPEL.jaccard}</b> — het midden van de lege band
      tussen de pagina's met een eigen onderwerp (hoogste ${PILOTDREMPEL.eigen_onderwerp_max_jaccard})
      en de enige sjabloonfamilie van deze site (laagste ${PILOTDREMPEL.sjabloonfamilie_min_jaccard}).
      De weerlegde geografische as begint bij ${PILOTDREMPEL.weerlegde_as_min_jaccard}.</li>
    <li>inhoudsoverlap dekking <b>${PILOTDREMPEL.dekking}</b> — zelfde constructie
      (${PILOTDREMPEL.eigen_onderwerp_max_dekking} … ${PILOTDREMPEL.sjabloonfamilie_min_dekking}).</li>
    <li>kernsignaal jaccard <b>${KERNSIGNAAL_DREMPEL}</b> over driewoordreeksen van titel, h1,
      beschrijving en intentie.</li>
    <li>poort 11 van <code>scripts/seo/audit.mjs</code> houdt voor BESTAANDE pagina's
      ${POORT11.jaccard} aan en meet daar ${POORT11.gemeten_hoogste_jaccard} als hoogste waarde.</li>
    <li>minstens <b>${PILOTDREMPEL.min_eigen_feiten}</b> feiten die letterlijk nergens in de 448
      bestaande pagina's voorkomen.</li>
  </ul>

  <h2>Alle besluiten</h2>
  <table>
    <thead><tr><th>familie</th><th>voorgenomen route</th><th>stand</th><th>pagina</th><th>reden</th></tr></thead>
    <tbody>
${besluiten.map(rij).join('\n')}
    </tbody>
  </table>

  <p style="margin-top:2rem"><code>besluiten.json</code> in deze map draagt per kandidaat
  alle zes poorten met hun meting.</p>
</main>
</body>
</html>
`;
}

/* --------------------------------------------------------------------- hoofd */

function hoofd() {
  const mapRuw = vlag('map');
  if (!mapRuw || mapRuw === true) {
    console.error('node scripts/seo/pseo/pilot.mjs --map <doelmap> [--in-repo] [--schoon]');
    console.error('');
    console.error('--map is verplicht en heeft met opzet geen standaardwaarde. Een doelmap BINNEN');
    console.error('deze werkboom vraagt bovendien --in-repo, en dat is een gemeten reden:');
    console.error('poort 1 van scripts/seo/audit.mjs loopt over elk .html-bestand in de werkboom,');
    console.error('ook onder scripts/, en faalt op elk bestand zonder regel in');
    console.error('data/seo/routes.json; poort 5 faalt op hetzelfde bestand omdat een');
    console.error('pilotpagina met opzet geen canonical draagt. Elk pilotbestand in de werkboom');
    console.error('zet dus twee bevindingen bij. Gemeten 2026-11-30 met node scripts/seo/audit.mjs:');
    console.error('poort 1 en poort 5 beide FAIL op dezelfde 8 bestanden, waarvan 4 onder');
    console.error('scripts/authority/test/fixtures/ — dat getal 8 drift met wat andere sessies');
    console.error('neerzetten en is geen basislijn.');
    console.error('');
    console.error('Wat hier EERDER stond en onwaar is geworden: classificeer.mjs sluit de map');
    console.error('scripts WEL uit (UITGESLOTEN_MAPPEN), dus een .html daar wordt NIET als');
    console.error('publieke pagina geteld. De grendel blijft staan op de twee auditpoorten.');
    return 2;
  }
  const map = resolve(String(mapRuw));
  const binnen = !relative(WORTEL, map).startsWith('..');
  if (binnen && !heeft('in-repo')) {
    console.error(`${map} ligt binnen de werkboom. Geef --in-repo mee als dat de bedoeling is,`);
    console.error('en weet dan dat poort 1 EN poort 5 van scripts/seo/audit.mjs er elk een');
    console.error('bevinding per bestand bij krijgen. Zonder die vlag schrijft dit script niets.');
    return 2;
  }

  const paginamap = join(map, 'paginas');
  if (heeft('schoon') && existsSync(paginamap)) rmSync(paginamap, { recursive: true, force: true });
  mkdirSync(paginamap, { recursive: true });

  const kandidaten = alleKandidaten();
  const besluiten = beslisAlles(kandidaten);
  const t = telling(besluiten);

  let geschreven = 0;
  for (const b of besluiten) {
    const door = b.besluit.status === STATUS.WACHT_OP_VRIJGAVE
      || b.besluit.status === STATUS.GEPUBLICEERD;
    if (!door) continue;
    writeFileSync(
      join(paginamap, b.kandidaat.bestand),
      paginaHtml(b.kandidaat, b.besluit, b.besluit.conversie)
    );
    geschreven += 1;
  }

  /* Het besluitenbestand. `tekstShingles` gaat er NIET in: dat is een Set van
     honderden woordreeksen per kandidaat en maakt het bestand onleesbaar
     zonder er iets aan toe te voegen. */
  writeFileSync(
    join(map, 'besluiten.json'),
    `${JSON.stringify({
      _toelichting: 'Per kandidaatpagina het publicatiebesluit met alle zes poorten en hun meting. '
        + 'Niets hiervan is gepubliceerd.',
      _gemaakt_met: 'node scripts/seo/pseo/pilot.mjs',
      _drempels: { PILOTDREMPEL, KERNSIGNAAL_DREMPEL, poort11: POORT11 },
      telling: t,
      besluiten: besluiten.map((b) => ({
        familie: b.kandidaat.familie,
        entiteit: b.kandidaat.entiteitsleutel,
        voorgenomen_route: b.kandidaat.url,
        titel: b.kandidaat.titel,
        h1: b.kandidaat.h1,
        beschrijving: b.kandidaat.beschrijving,
        rapportagetype: b.kandidaat.rapportagetype,
        rapportagetype_waarom: b.kandidaat.rapportagetype_waarom,
        rapport_entiteit: b.kandidaat.rapportagetype_entiteit,
        onderwerpmodule: b.kandidaat.subjectmodule,
        registerrij: b.kandidaat.registerrij,
        advies: b.kandidaat.advies,
        status: b.besluit.status,
        reden: b.besluit.reden,
        geweigerd_door: b.besluit.geweigerd_door,
        bestand: b.besluit.status === STATUS.WACHT_OP_VRIJGAVE
          ? `paginas/${b.kandidaat.bestand}` : null,
        poorten: b.besluit.poorten,
      })),
    }, null, 2)}\n`
  );

  writeFileSync(join(map, 'index.html'), indexHtml(besluiten, t, map));

  /* ------------------------------------------------------------- de uitslag */
  console.log('PSEO-02 — LOKALE PILOT');
  console.log('='.repeat(96));
  for (const b of besluiten) {
    console.log(`${b.kandidaat.familie.slice(0, 20).padEnd(21)}`
      + `${b.kandidaat.url.slice(0, 48).padEnd(49)}${b.besluit.status}`);
  }
  console.log('-'.repeat(96));
  console.log(`VAN ${t.kandidaten} KANDIDATEN → ${t.door} WACHTEN OP VRIJGAVE, ${t.geweigerd} GEWEIGERD`);
  console.log('');
  console.log(`PSEO-02 VRAAGT 'MINSTENS DERTIG'. Twee lezingen, beide gemeten:`);
  console.log(`  dertig KANDIDATEN beoordeeld                 ${t.kandidaten} ${t.kandidaten >= 30 ? '≥ 30  GEHAALD' : '< 30  NIET GEHAALD'}`);
  console.log(`  dertig PAGINA'S door alle zes poorten        ${t.door} ${t.door >= 30 ? '≥ 30  GEHAALD' : '< 30  NIET GEHAALD'}`);
  console.log('  Welke lezing geldt, is een besluit van een mens. Dit script verlaagt geen');
  console.log('  drempel om aan een getal te komen; zie de kop van pilot.mjs.');
  console.log('');
  console.log('per stand:');
  for (const s of STATUSVOLGORDE) console.log(`  ${s.padEnd(30)} ${t.per_status[s] || 0}`);
  console.log('');
  console.log('per poort (eerste weigering / weigert in totaal):');
  for (const [naam] of POORTEN) {
    console.log(`  ${naam.padEnd(24)} ${String(t.per_poort_eerste[naam]).padStart(3)} / ${String(t.per_poort_alle[naam]).padStart(3)}`);
  }
  console.log('');
  console.log('per familie (door / kandidaten):');
  for (const [f, v] of Object.entries(t.per_familie)) {
    console.log(`  ${f.padEnd(24)} ${String(v.door).padStart(3)} / ${String(v.kandidaten).padStart(3)}`);
  }
  console.log('');
  console.log(`${geschreven} pagina('s) geschreven in ${paginamap}`);
  console.log(`besluiten: ${join(map, 'besluiten.json')}`);
  console.log(`overzicht: ${join(map, 'index.html')}`);
  console.log('');
  console.log('GEPUBLICEERD = 0. Deze engine kan die stand niet bereiken: zij vraagt een regel in');
  console.log('data/seo/publicatiebesluit.json en een INDEX-regel in data/seo/routes.json, en dit');
  console.log('script schrijft geen van beide.');
  return 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exit(hoofd());
}
