#!/usr/bin/env node
/* ============================================================================
   ROTATIEPOORT — is het runbook van V7 nog compleet?
   ----------------------------------------------------------------------------
     node scripts/release/rotatie.mjs [--json]

   §43 vraagt: "Bereid de daadwerkelijke productiesleutelrotatie volledig
   voor." Dat was niet gedaan: `docs/RELEASE-VOORWAARDEN.md` V7 markeerde de
   intrekking als blokkerende voorwaarde en noemde twee wegen met één
   controlecommando, maar geen runbook — welke sleutel, waar hij is gezet,
   welke diensten na rotatie moeten worden bijgewerkt, en hoe na rotatie wordt
   geverifieerd dat de oude waarde nergens meer geldig is.

   HET RUNBOOK STAAT ER NU. Deze poort bestaat omdat zo'n runbook de stilste
   soort veroudering heeft: er komt een nieuwe lezer van de sleutel bij, het
   runbook noemt die niet, en na een rotatie draait één dienst door met een
   waarde die niemand meer kent. Niets wordt daar rood van.

   WAT DEZE POORT MEET. Zij leidt de LEZERS van de sleutel af uit de CODE —
   niet uit het runbook — en eist dat elke lezer in het runbook staat. En
   omgekeerd: elk pad dat het runbook noemt, moet bestaan en de sleutel
   werkelijk lezen. Een tabel met een pad dat niets leest, is dode vracht die
   een lezer bij een rotatie op een dwaalspoor zet.

   WAT ZIJ NIET MEET EN NIET DOET. Zij roteert niets, zij verbindt met niets,
   en zij zegt niets over de omgeving van de hostingpartij — die is van buiten
   deze repository. Zij leest uitsluitend bestanden.

   DRIE DINGEN DIE MET OPZET BUITEN DE LEZERSLIJST VALLEN, elk met hun reden:
   toetsbestanden (zij zetten een eigen synthetische waarde), de poorten die
   de sleutelNAAM als patroon dragen (`secretaudit.mjs`, `geheimenscan.mjs`,
   `bewaarbeleid.mjs`, en dit bestand), en het dossier dat de bevinding
   beschrijft. Zonder die uitzonderingen zou deze poort zijn eigen bron als
   lezer melden — de val die dit project negen keer heeft gezet.
   ========================================================================== */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const DIT_BESTAND = fileURLToPath(import.meta.url);
export const WORTEL = resolve(dirname(DIT_BESTAND), '..', '..');
export const RUNBOOKPAD = join(WORTEL, 'docs', 'RELEASE-VOORWAARDEN.md');

/** De sleutel waar V7 over gaat. */
export const SLEUTELNAAM = 'RAPPORT_BEHEER_SLEUTEL';

/* Wat buiten de lezerslijst valt, met per regel de reden. Een
   uitzonderingslijst zonder redenen is een plek om een gat in te verbergen. */
export const BUITEN_DE_LIJST = [
  { patroon: /(?:^|\/)test(?:\/|$)|\.test\.(mjs|js|ts)$/, reden: 'een toets zet zijn eigen synthetische waarde' },
  { patroon: /^scripts\/release\/secretaudit\.mjs$/, reden: 'de secretaudit draagt de sleutelnaam als patroon' },
  { patroon: /^scripts\/release\/rotatie\.mjs$/, reden: 'deze poort zelf; zij draagt de sleutelnaam als zoekterm' },
  { patroon: /^intelligence\/ops\/geheimenscan\.mjs$/, reden: 'de brede scanner draagt de sleutelnaam als patroon' },
  { patroon: /^scripts\/qa\/privacy\/bewaarbeleid\.mjs$/, reden: 'de privacycontrole draagt de sleutelnaam als patroon' },
  { patroon: /^scripts\/aanvalsproef\.mjs$/, reden: 'de aanvalsproef zoekt de sleutelnaam in antwoorden' },
  { patroon: /^docs\//, reden: 'documentatie beschrijft de sleutel in plaats van hem te lezen' },
  { patroon: /^uitvoer\//, reden: 'opleveruitvoer, geen code' },
  { patroon: /^beheer\//, reden: 'het beheerscherm leest de sleutel niet uit de omgeving; een beheerder voert hem met de hand in' },
];

const buiten = (pad) => BUITEN_DE_LIJST.find((u) => u.patroon.test(pad)) || null;

/**
 * Elke plek in de CODE die de sleutel uit de omgeving leest.
 *
 * `process.env.<naam>` of `env.<naam>` of `env['<naam>']` — dat laatste staat
 * erbij omdat een indexvorm anders stil buiten de meting valt.
 */
export function lezersUitCode({ wortel = WORTEL, sleutel = SLEUTELNAAM } = {}) {
  const bestanden = execFileSync('git', ['ls-files'], {
    cwd: wortel, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
  }).trim().split('\n').filter(Boolean);

  const vorm = new RegExp(
    String.raw`(?:process\.)?env\s*(?:\.${sleutel}\b|\[\s*['"\`]${sleutel}['"\`]\s*\])`,
  );

  const lezers = [];
  const uitgezonderd = [];
  for (const pad of bestanden) {
    if (!/\.(mjs|js|cjs|ts|sh)$/.test(pad)) continue;
    let tekst;
    try { tekst = readFileSync(join(wortel, pad), 'utf8'); } catch { continue; }
    if (!tekst.includes(sleutel)) continue;
    const regels = tekst.split('\n');
    const treffers = [];
    regels.forEach((r, i) => { if (vorm.test(r)) treffers.push(i + 1); });
    if (!treffers.length) continue;
    const u = buiten(pad);
    if (u) uitgezonderd.push({ pad, regels: treffers, reden: u.reden });
    else lezers.push({ pad, regels: treffers });
  }
  return { lezers, uitgezonderd };
}

/* De koppen waaraan het runbook te herkennen is, en de stappen die §43 eist.
   De NUMMERS staan er niet in: een stap die wordt omgenummerd is geen
   ontbrekende stap, en een poort die op een nummer valt, meet de opmaak. */
export const VEREISTE_ONDERDELEN = [
  { naam: 'welke sleutel', patroon: /\*\*WELKE SLEUTEL\.\*\*/ },
  { naam: 'wat hij opent', patroon: /\*\*WAT HIJ OPENT\.\*\*/ },
  { naam: 'de blootstelling vaststellen', patroon: /STAP 1 ·/ },
  { naam: 'een nieuwe waarde maken', patroon: /STAP 2 ·/ },
  { naam: 'de waarde bij de hostingpartij zetten', patroon: /STAP 3 ·/ },
  { naam: 'elke lezer bijwerken', patroon: /STAP 4 ·/ },
  { naam: 'controleren dat de NIEUWE waarde werkt', patroon: /STAP 5 ·/ },
  { naam: 'controleren dat de OUDE waarde niet meer geldig is', patroon: /STAP 6 ·/ },
  { naam: 'de uitkomst vastleggen', patroon: /STAP 7 ·/ },
];

/** Het runbook lezen: welke paden noemt de lezerstabel? */
export function runbookPaden({ pad = RUNBOOKPAD } = {}) {
  if (!existsSync(pad)) return { ok: false, waarom: 'het runbookdocument bestaat niet', paden: [], tekst: '' };
  const tekst = readFileSync(pad, 'utf8');
  const kop = tekst.indexOf('### ROTATIE-RUNBOOK');
  if (kop === -1) {
    return { ok: false, waarom: 'er staat geen ROTATIE-RUNBOOK in het document', paden: [], tekst };
  }
  /* Alleen het runbook, tot de volgende tweede-niveaukop. Anders zou een pad
     elders in het document als runbookregel lezen. */
  const naKop = tekst.slice(kop);
  const einde = naKop.indexOf('\n## ');
  const blok = einde === -1 ? naKop : naKop.slice(0, einde);
  /* De paden staan in de tabel als `pad` in accenten.

     EEN PAD MOET EEN SCHUINE STREEP DRAGEN, en dat is geen opmaakregel maar
     een correctie op mijn eigen eerste versie. Die nam ook een losse
     BESTANDSNAAM in de prozatekst mee — `dev-server.mjs` in een zin over dat
     script — en meldde die als "pad in het runbook dat niets leest". De poort
     keurde daarmee een juiste tekst af. Een verwijzing in het runbook is een
     REPOSITORYPAD; een losse naam is proza. */
  const paden = [...new Set(
    [...blok.matchAll(/`([a-z0-9][a-zA-Z0-9_.-]*(?:\/[a-zA-Z0-9_.-]+)+\.(?:mjs|js|cjs|ts|sh|html|json))`/g)]
      .map((m) => m[1]),
  )];
  return { ok: true, blok, paden, tekst };
}

/* ========================================================================== */
export function meet({ wortel = WORTEL, pad = RUNBOOKPAD, sleutel = SLEUTELNAAM } = {}) {
  const code = lezersUitCode({ wortel, sleutel });
  const boek = runbookPaden({ pad });
  if (!boek.ok) {
    return {
      ok: false, waarom: boek.waarom, lezers: code.lezers, ontbreken: [], overbodig: [],
      onderdelen: [], uitgezonderd: code.uitgezonderd,
    };
  }

  /* ELKE LEZER MOET IN HET RUNBOOK STAAN. Dit is de kant die na een rotatie
     een dienst stuk laat staan. */
  const ontbreken = code.lezers.filter((l) => !boek.paden.includes(l.pad)).map((l) => l.pad);

  /* EN ELK PAD IN HET RUNBOOK MOET BESTAAN EN DE SLEUTEL LEZEN. Een pad dat
     niets leest, zet een lezer bij een rotatie op een dwaalspoor. Het
     beheerscherm is de ene uitzondering met een reden: daar wordt de sleutel
     met de hand ingevoerd, en het runbook zegt dat ook. */
  const bekend = new Set([
    ...code.lezers.map((l) => l.pad),
    ...code.uitgezonderd.map((u) => u.pad),
  ]);
  const overbodig = boek.paden.filter((p) => {
    if (bekend.has(p)) return false;
    if (!existsSync(join(wortel, p))) return true;
    /* Een bestand dat de sleutelNAAM noemt zonder hem uit de omgeving te
       lezen — zoals het beheerscherm dat hem uitlegt — is geen dode vracht. */
    try { return !readFileSync(join(wortel, p), 'utf8').includes(sleutel); } catch { return true; }
  });

  const onderdelen = VEREISTE_ONDERDELEN.map((o) => ({
    naam: o.naam, aanwezig: o.patroon.test(boek.blok),
  }));
  const missendeOnderdelen = onderdelen.filter((o) => !o.aanwezig).map((o) => o.naam);

  return {
    ok: ontbreken.length === 0 && overbodig.length === 0 && missendeOnderdelen.length === 0
      && code.lezers.length > 0,
    sleutel,
    lezers: code.lezers,
    uitgezonderd: code.uitgezonderd,
    runbook_paden: boek.paden,
    ontbreken,
    overbodig,
    onderdelen,
    missende_onderdelen: missendeOnderdelen,
  };
}

/* ---------------------------------------------------------------------- CLI */
const IS_HOOFDMODULE = Boolean(process.argv[1])
  && resolve(process.argv[1]) === resolve(DIT_BESTAND);

if (IS_HOOFDMODULE) {
  const r = meet();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(r, null, 2));
    process.exit(r.ok ? 0 : 1);
  }
  console.log('');
  console.log(`ROTATIEPOORT — het runbook van V7 tegen de code (${r.sleutel})`);
  console.log('='.repeat(92));
  console.log('');
  if (r.waarom) {
    console.log(`  NIET GEMETEN: ${r.waarom}`);
    process.exit(1);
  }
  console.log(`  lezers in de code        ${r.lezers.length}`);
  for (const l of r.lezers) console.log(`      ${l.pad}:${l.regels.join(',')}`);
  console.log(`  buiten de lijst          ${r.uitgezonderd.length}`);
  for (const u of r.uitgezonderd) console.log(`      ${u.pad} — ${u.reden}`);
  console.log(`  paden in het runbook     ${r.runbook_paden.length}`);
  console.log('');
  for (const o of r.onderdelen) {
    console.log(`  ${o.aanwezig ? 'AANWEZIG ' : 'ONTBREEKT'} ${o.naam}`);
  }
  console.log('');
  if (r.ontbreken.length) {
    console.log(`  LEZER NIET IN HET RUNBOOK  ${r.ontbreken.length} — na een rotatie blijft deze draaien met de oude waarde:`);
    for (const p of r.ontbreken) console.log(`      ${p}`);
  }
  if (r.overbodig.length) {
    console.log(`  PAD IN HET RUNBOOK DAT NIETS LEEST  ${r.overbodig.length}:`);
    for (const p of r.overbodig) console.log(`      ${p}`);
  }
  console.log('');
  console.log('='.repeat(92));
  console.log(r.ok
    ? 'UITSLAG = RUNBOOK COMPLEET — elke lezer van de sleutel staat erin, en elke stap van §43'
    : 'UITSLAG = RUNBOOK ONVOLLEDIG — zie hierboven');
  console.log('');
  process.exit(r.ok ? 0 : 1);
}
