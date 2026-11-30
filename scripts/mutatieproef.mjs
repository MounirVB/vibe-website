#!/usr/bin/env node
/* ============================================================================
   MUTATIEPROEF — vangen de toetsen de fouten die ertoe doen?
   ----------------------------------------------------------------------------
   node scripts/mutatieproef.mjs [--groep kritiek] [--toon-overlevers]

   EEN GROENE TOETSENSUITE BEWIJST NIETS over wat zij niet toetst. Deze proef
   draait het om: zij BREEKT de code met opzet en kijkt of de suite rood
   wordt. Blijft hij groen, dan is die regel code niet gedekt — hoeveel
   toetsen er ook omheen staan.

   DE MUTATIES ZIJN MET DE HAND GEKOZEN, niet automatisch gegenereerd. Een
   generator maakt duizenden mutaties waarvan de meeste niets betekenen (een
   logregel, een foutmelding) en de uitkomst is een percentage waar niemand
   iets mee kan. Hier staat per mutatie WAT er kapot gaat en WAAROM dat erg
   is. Dertig mutaties die elk een belofte van het product raken, zeggen meer
   dan drieduizend willekeurige.

   DE KRITIEKE GROEP MOET OP 100 % STAAN. Dat zijn de regels waarop het
   product zijn geloofwaardigheid bouwt: geen dak toerekenen dat niet van u
   is, geen bron zonder gebruiksrecht, geen link zonder handtekening, geen
   verbruiksgegeven vragen. Een overlever daar is geen statistiek maar een
   gat.

   HOE HET WERKT. Elke mutatie is een letterlijke tekstvervanging in een
   bronbestand. Het bestand wordt gewijzigd, de genoemde toetsen draaien, en
   het bestand wordt ALTIJD teruggezet — ook als de proef wordt afgebroken.
   ========================================================================== */
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { argv, exit } from 'node:process';

const HIER = dirname(fileURLToPath(import.meta.url));
const WORTEL = join(HIER, '..');

const vlag = (n, d) => {
  const i = argv.indexOf(`--${n}`);
  return i === -1 ? d : argv[i + 1];
};
const heeft = (n) => argv.includes(`--${n}`);

/* De toetsenbundels. Een mutatie draait alleen de bundel die hem hoort te
   vangen; de hele suite draaien kost dertig keer zoveel tijd en voegt niets
   toe — wat elders faalt, hoort daar een eigen mutatie te hebben. */
const BUNDELS = {
  rapport: 'scripts/rapport/test/rapport.test.mjs',
  uitgifte: 'scripts/rapport/test/uitgifte.test.mjs',
  licentiepoort: 'scripts/rapport/test/licentiepoort.test.mjs',
  keten: 'api/test/rapportketen.test.mjs',
  beheer: 'api/test/beheer.test.mjs',
  toerekening: 'scripts/rapport/test/toerekening.test.mjs',
  financieel: 'scripts/rapport/test/financieel.test.mjs',
  oplossingen: 'scripts/rapport/test/oplossingen.test.mjs',
  portefeuille: 'scripts/rapport/test/portefeuille.test.mjs',
  integratie: 'scripts/rapport/test/integratiebeheer.test.mjs',
};

/* ==========================================================================
   DE MUTATIES
   groep 'kritiek' = een belofte aan de klant of een wettelijke grens.
   groep 'belangrijk' = een regel die het product bruikbaar houdt.
   ========================================================================== */
const MUTATIES = [
  /* ---- A1.7 · het dak is niet van iedereen -------------------------- */
  {
    id: 'K01', groep: 'kritiek', bundels: ['rapport', 'toerekening'],
    waarom: 'de engine volgt de toerekening niet: het dak van een complex gaat naar een appartement',
    bestand: 'scripts/rapport/engine.mjs',
    van: '  return !toerekening.dak.magToerekenen;',
    naar: '  return false;',
  },
  {
    id: 'K01b', groep: 'kritiek', bundels: ['rapport'],
    waarom: 'een ontbrekende toerekening wordt gelezen als toestemming',
    bestand: 'scripts/rapport/engine.mjs',
    van: '  if (!toerekening || !toerekening.dak) return true;',
    naar: '  if (!toerekening || !toerekening.dak) return false;',
  },
  {
    id: 'K02', groep: 'kritiek', bundels: ['toerekening'],
    waarom: 'een onbekende rol telt als iemand die over het dak beschikt',
    bestand: 'scripts/rapport/toerekening.mjs',
    van: "const beschiktOverDak = !!rolInfo?.beslist_over?.includes('dak');",
    naar: 'const beschiktOverDak = true;',
  },

  /* ---- A1.1 · wij vragen geen verbruiksgegevens ---------------------- */
  {
    id: 'K03', groep: 'kritiek', bundels: ['keten'],
    waarom: 'de aanvraagroute accepteert jaarverbruik, kwartierdata en EAN',
    bestand: 'scripts/rapport/contracten.mjs',
    van: "  'jaarverbruik', 'aansluitwaarde', 'kwartierdata', 'ean', 'verbruik',",
    naar: "  'nooit_voorkomend_veld_xyz',",
  },
  {
    id: 'K04', groep: 'kritiek', bundels: ['keten', 'rapport'],
    waarom: 'een aanvraag mag een willekeurig bestand van de server laten lezen',
    bestand: 'scripts/rapport/contracten.mjs',
    van: "  'portefeuille_bestand', 'bestandspad', 'pad', 'bestand',",
    naar: "  'nooit_voorkomend_veld_abc',",
  },
  {
    id: 'K05', groep: 'kritiek', bundels: ['rapport'],
    waarom: 'de engine leest alsnog een bestand op aanwijzing van een aanvraag',
    bestand: 'scripts/rapport/engine.mjs',
    van: "    const csv = typeof aanvraag.portefeuille_csv === 'string' ? aanvraag.portefeuille_csv : null;",
    naar: "    const csv = typeof aanvraag.portefeuille_csv === 'string' ? aanvraag.portefeuille_csv : (aanvraag.portefeuille_bestand ? readFileSync(aanvraag.portefeuille_bestand, 'utf8') : null);",
  },

  /* ---- A1.9 · de uitgifte -------------------------------------------- */
  {
    id: 'K06', groep: 'kritiek', bundels: ['keten', 'uitgifte'],
    waarom: 'een geknoeide handtekening wordt geaccepteerd',
    bestand: 'scripts/rapport/uitgifte.mjs',
    van: '  if (a.length !== b.length || !timingSafeEqual(a, b)) {',
    naar: '  if (false) {',
  },
  {
    id: 'K07', groep: 'kritiek', bundels: ['keten', 'uitgifte'],
    waarom: 'een verlopen verwijzing blijft werken',
    bestand: 'scripts/rapport/uitgifte.mjs',
    van: '  if (Math.floor(nu / 1000) > vervalt) return { ok: false, reden: REDEN.VERLOPEN };',
    naar: '  if (false) return { ok: false, reden: REDEN.VERLOPEN };',
  },

  /* ---- de honeypot en de tempogrens ---------------------------------- */
  {
    id: 'K08', groep: 'kritiek', bundels: ['keten'],
    waarom: 'een bot die het verborgen veld invult, krijgt een echte rapportage',
    bestand: 'api/rapport/aanvraag.js',
    van: "  if (typeof body.website === 'string' && body.website.trim() !== '') {",
    naar: '  if (false) {',
  },
  {
    id: 'K09', groep: 'kritiek', bundels: ['keten'],
    waarom: 'een onleesbare tempogrens in de omgeving zet de begrenzer uit',
    bestand: 'api/rapport/aanvraag.js',
    van: '  return Number.isFinite(n) && n > 0 ? Math.floor(n) : standaard;',
    naar: '  return Number.isFinite(n) ? Math.floor(n) : standaard;',
  },

  /* ---- de identiteit van een rapportage ------------------------------ */
  {
    id: 'K10', groep: 'kritiek', bundels: ['rapport'],
    waarom: 'twee rapportages met verschillende inhoud krijgen dezelfde dataversie',
    bestand: 'scripts/rapport/engine.mjs',
    van: "    extern: ['adres', 'verblijfsobject', 'pand', 'dak', 'opbrengst', 'netbeheerder', 'projecten', 'vestigingen', 'bedrijfstakken']",
    naar: "    extern: ['adres']",
  },
  {
    id: 'K11', groep: 'kritiek', bundels: ['rapport'],
    waarom: 'een onbekend vastgoedtype wordt stil een bedrijfspand',
    bestand: 'scripts/rapport/engine.mjs',
    van: '  return VASTGOEDTYPEN[sleutel] ? sleutel : null;',
    naar: "  return VASTGOEDTYPEN[sleutel] ? sleutel : 'bedrijfspand';",
  },
  {
    id: 'K12', groep: 'kritiek', bundels: ['rapport'],
    waarom: 'een rapportage zonder minimumset wordt toch uitgebracht',
    bestand: 'scripts/rapport/engine.mjs',
    van: '  if (ontbreekt.length) {',
    naar: '  if (false) {',
  },

  /* ---- de licentiepoort ---------------------------------------------- */
  {
    id: 'K13', groep: 'kritiek', bundels: ['rapport', 'licentiepoort'],
    waarom: 'een bron zonder vastgelegd gebruiksrecht komt in een klantdocument',
    bestand: 'scripts/rapport/licentiepoort.mjs',
    van: '    if (!sleutel) {',
    naar: '    if (false) {',
  },
  {
    id: 'K14', groep: 'kritiek', bundels: ['rapport', 'licentiepoort'],
    waarom: 'een bron op klantrapport:false komt alsnog in een klantdocument',
    bestand: 'scripts/rapport/licentiepoort.mjs',
    van: '    if (!r.klantrapport) {',
    naar: '    if (false) {',
  },
  {
    id: 'K15', groep: 'kritiek', bundels: ['rapport', 'licentiepoort'],
    waarom: 'een verplichte creditregel mag uit het document verdwijnen',
    bestand: 'scripts/rapport/licentiepoort.mjs',
    van: '      if (!tekst.includes(kern)) {',
    naar: '      if (false) {',
  },

  /* ---- de prijzen ----------------------------------------------------- */
  {
    id: 'K16', groep: 'kritiek', bundels: ['financieel'],
    waarom: 'een prijs buiten zijn geldigheidsvenster wordt toch gebruikt',
    bestand: 'scripts/rapport/financieel.mjs',
    van: '  if (post.geldig_tot && op > post.geldig_tot) {',
    naar: '  if (false) {',
  },
  {
    id: 'K22', groep: 'kritiek', bundels: ['financieel'],
    waarom: 'een post die GOEDGEKEURD heet zonder goedkeurder gaat toch live',
    bestand: 'scripts/rapport/financieel.mjs',
    van: '  if (post.status === PRIJSSTATUS.GOEDGEKEURD\n      && (typeof post.goedgekeurd_door !== \'string\' || !post.goedgekeurd_door.trim())) {',
    naar: '  if (false) {',
  },
  {
    id: 'K23', groep: 'kritiek', bundels: ['financieel'],
    waarom: 'een INTERNE prijs komt in een publieke uitkomst terecht',
    bestand: 'scripts/rapport/financieel.mjs',
    van: 'export function controleerLek(object, {',
    naar: 'export function controleerLek_uit(object, {',
    overslaan: true,
  },

  /* ---- de beheerpoort -------------------------------------------------- */
  {
    id: 'K17', groep: 'kritiek', bundels: ['beheer'],
    waarom: 'het beheerscherm staat open zonder sleutel',
    bestand: 'api/rapport/beheer.js',
    van: '    if (!sleutel) {',
    naar: '    if (false) {',
  },
  {
    id: 'K18', groep: 'kritiek', bundels: ['beheer'],
    waarom: 'een te korte beheersleutel wordt geaccepteerd',
    bestand: 'api/rapport/beheer.js',
    van: "  if (typeof s !== 'string' || s.length < MINIMALE_SLEUTEL) return null;",
    naar: "  if (typeof s !== 'string') return null;",
  },
  {
    id: 'K19', groep: 'kritiek', bundels: ['beheer'],
    waarom: 'sleutels worden in niet-constante tijd vergeleken',
    bestand: 'api/rapport/beheer.js',
    van: '  return timingSafeEqual(a, b);',
    naar: '  return gegeven === verwacht;',
  },

  /* ---- de opslag en de bewaartermijn ----------------------------------- */
  {
    id: 'K20', groep: 'kritiek', bundels: ['keten'],
    waarom: 'een rapportage-identificatie kan een pad worden',
    bestand: 'api/rapport/opslag.js',
    van: '/^[A-Za-z0-9_-]{16,64}$/',
    naar: '/.*/',
  },
  {
    id: 'K21', groep: 'kritiek', bundels: ['keten'],
    waarom: 'contactgegevens blijven in de opslag staan',
    bestand: 'api/rapport/opslag.js',
    van: '  const uit = {};\n  for (const k of toegestaan) if (a[k] !== undefined && a[k] !== null && a[k] !== \'\') uit[k] = a[k];\n  return uit;',
    naar: '  return { ...a };',
  },

  /* ---- de taalpoorten --------------------------------------------------- */
  {
    id: 'B01', groep: 'belangrijk', bundels: ['rapport'],
    waarom: 'een verboden gevolgtrekking komt in een klantdocument',
    bestand: 'scripts/rapport/taalpoorten.mjs',
    van: 'export function toets(',
    naar: 'export function toets_uit(',
    herstelNodig: 'export function toets(',
    overslaan: true,  // breekt de import en meet dus niets zinnigs
  },

  /* ---- de wachtrij ------------------------------------------------------ */
  {
    id: 'B02', groep: 'belangrijk', bundels: ['keten'],
    waarom: 'de wachtrij accepteert onbeperkt werk',
    bestand: 'api/rapport/wachtrij.js',
    van: '    if (this.rij.length >= this.grenzen.rijlengte) {',
    naar: '    if (false) {',
  },
  {
    id: 'B03', groep: 'belangrijk', bundels: ['keten'],
    waarom: 'de wachtrij draait onbeperkt veel taken tegelijk',
    bestand: 'api/rapport/wachtrij.js',
    van: '    while (this.bezig < this.grenzen.gelijktijdig && this.rij.length) {',
    naar: '    while (this.rij.length) {',
  },

  /* ---- de leadregel ------------------------------------------------------ */
  {
    id: 'B04', groep: 'belangrijk', bundels: ['keten'],
    waarom: 'een HTTP 200 zonder leadId telt als een vastgelegde lead',
    bestand: 'api/adapters/crm.js',
    van: '  if (!body.leadId)',
    naar: '  if (false)',
  },
  {
    id: 'B05', groep: 'belangrijk', bundels: ['keten'],
    waarom: 'een antwoord met ok:false telt als geslaagd',
    bestand: 'api/adapters/crm.js',
    van: '  if (body.ok !== true)',
    naar: '  if (false)',
  },

  /* ---- de adresbevestiging ------------------------------------------------ */
  {
    id: 'B06', groep: 'belangrijk', bundels: ['keten'],
    waarom: 'de server kiest zelf een adres bij meerdere treffers',
    bestand: 'api/rapport/adres.js',
    van: '  if (bezwaren.length)',
    naar: '  if (false)',
  },

  /* ---- de bladvulling ----------------------------------------------------- */
  {
    id: 'B07', groep: 'belangrijk', bundels: ['rapport'],
    waarom: 'een blad loopt over en de PDF krijgt een pagina zonder voetregel',
    bestand: 'scripts/rapport/render.mjs',
    van: '      if (gebruikt + deelH + bh > BUDGET_MM) {',
    naar: '      if (false) {',
  },
  {
    id: 'B08', groep: 'belangrijk', bundels: ['rapport'],
    waarom: 'een lijstblok wordt nooit gesplitst en loopt dus over',
    bestand: 'scripts/rapport/render.mjs',
    van: '  if (vast + (itemH[0] || 0) > ruimteMm) return [{ blok, hoogte: gemetenH }];',
    naar: '  return [{ blok, hoogte: gemetenH }];',
  },

  /* ---- de integratiestaat --------------------------------------------------- */
  {
    id: 'B09', groep: 'belangrijk', bundels: ['beheer'],
    waarom: 'een bron zonder adapter en zonder bestand heet toch actief',
    bestand: 'scripts/rapport/integratiebeheer.mjs',
    van: '  if (!b.adapter && !b.levert_uit_bestand) return INTEGRATIESTATUS.NIET_GECONFIGUREERD;',
    naar: '  if (false) return INTEGRATIESTATUS.NIET_GECONFIGUREERD;',
  },
  {
    id: 'B10', groep: 'belangrijk', bundels: ['portefeuille'],
    waarom: 'een totaal over een kwart van de panden leest als een totaal over het geheel',
    bestand: 'scripts/rapport/portefeuille.mjs',
    van: '  if (dekking < DEKKINGSDREMPEL) {',
    naar: '  if (false) {',
  },
];

/* ========================================================================== */
const GROEP = vlag('groep', null);
const teDraaien = MUTATIES.filter((m) => !m.overslaan && (!GROEP || m.groep === GROEP));

function draaiBundels(namen) {
  const paden = namen.map((n) => BUNDELS[n]).filter(Boolean);
  const uit = spawnSync(process.execPath, ['--test', ...paden], {
    cwd: WORTEL, encoding: 'utf8', timeout: 600000,
  });
  return uit.status === 0;
}

console.log(`MUTATIEPROEF — ${teDraaien.length} mutaties${GROEP ? ` (groep ${GROEP})` : ''}\n`);

/* Eerst: is de suite groen ZONDER mutatie? Zonder die controle meet de hele
   proef niets — elke mutatie lijkt dan gevangen. */
const bundelsInGebruik = [...new Set(teDraaien.flatMap((m) => m.bundels))];
process.stdout.write('vooraf: de toetsen zonder mutatie … ');
if (!draaiBundels(bundelsInGebruik)) {
  console.log('ROOD');
  console.log('\nDe suite is al rood voordat er iets gemuteerd is. Een mutatieproef op een');
  console.log('rode suite meet niets: elke mutatie lijkt gevangen. Eerst de suite groen.');
  exit(2);
}
console.log('groen\n');

/* De werkboom MOET schoon zijn voordat er gemuteerd wordt. Draait de proef
   bovenop ongecommitte wijzigingen, dan is achteraf niet meer vast te stellen
   wat van de proef kwam en wat van de ontwikkelaar. */
const vuil = spawnSync('git', ['status', '--porcelain'], { cwd: WORTEL, encoding: 'utf8' });
if (vuil.status === 0 && vuil.stdout.trim()) {
  console.log('LET OP: de werkboom draagt ongecommitte wijzigingen.');
  console.log('De proef zet elk gemuteerd bestand terug naar de staat van VOOR de mutatie,');
  console.log('niet naar HEAD — uw werk blijft dus staan. Maar bij een harde afbreking is');
  console.log('dat onderscheid niet meer te maken. Overweeg eerst te committen.\n');
}

const overlevers = [];
const gevangen = [];

/* ALLES WAT NU GEMUTEERD IS, met zijn oorspronkelijke inhoud.
   `try/finally` is niet genoeg. Een SIGTERM of SIGINT onderbreekt het proces
   vóór de finally; GEMETEN: na een afgebroken run stond
   `if (typeof body.website === 'string' ...)` nog als `if (false)` in
   api/rapport/aanvraag.js, en de hele toetsensuite was rood zonder dat
   zichtbaar was waarom. Een proef die de repository kan slopen, moet dat
   onder ELKE afbreking niet doen. */
const openstaand = new Map();

function zetTerug() {
  for (const [pad, inhoud] of openstaand) {
    try { writeFileSync(pad, inhoud); } catch { /* beter proberen dan niets */ }
  }
  openstaand.clear();
}

for (const signaal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signaal, () => {
    zetTerug();
    console.log(`\n${signaal} ontvangen — alle gemuteerde bestanden zijn teruggezet.`);
    process.exit(130);
  });
}
process.on('uncaughtException', (e) => {
  zetTerug();
  console.error('\nonverwachte fout — alle gemuteerde bestanden zijn teruggezet:', e.message);
  process.exit(1);
});
process.on('exit', zetTerug);
const overgeslagen = MUTATIES.filter((m) => m.overslaan);

for (const m of teDraaien) {
  const pad = join(WORTEL, m.bestand);
  let origineel;
  try {
    origineel = readFileSync(pad, 'utf8');
  } catch {
    /* Een mutatie die naar een bestand wijst dat niet bestaat, is zelf stuk.
       Dat telt als overlever: hij meet niets, en dat moet opvallen in plaats
       van de hele proef te laten omvallen. */
    console.log(`  ?     ${m.id}  ${m.bestand}: dit bestand bestaat niet`);
    overlevers.push({ ...m, reden: 'het te muteren bestand bestaat niet' });
    continue;
  }
  const voorkomens = origineel.split(m.van).length - 1;

  if (voorkomens === 0) {
    console.log(`  ?     ${m.id}  ${m.bestand}: de te muteren tekst staat er niet meer`);
    overlevers.push({ ...m, reden: 'de mutatie paste niet meer op de code' });
    continue;
  }
  if (voorkomens > 1 && !m.alleenEerste) {
    console.log(`  ?     ${m.id}  ${m.bestand}: de tekst komt ${voorkomens}x voor; mutatie te vaag`);
    overlevers.push({ ...m, reden: `de mutatie past op ${voorkomens} plekken` });
    continue;
  }

  const gemuteerd = m.alleenEerste
    ? origineel.replace(m.van, m.naar)
    : origineel.split(m.van).join(m.naar);

  try {
    openstaand.set(pad, origineel);
    writeFileSync(pad, gemuteerd);
    const groen = draaiBundels(m.bundels);
    if (groen) {
      overlevers.push({ ...m, reden: 'de toetsen bleven groen' });
      console.log(`  LEEFT ${m.id}  ${m.waarom}`);
    } else {
      gevangen.push(m);
      console.log(`  dood  ${m.id}  ${m.waarom}`);
    }
  } finally {
    writeFileSync(pad, origineel);
    openstaand.delete(pad);
  }
}

/* ------------------------------------------------------------------ uitslag */
const perGroep = {};
for (const m of teDraaien) {
  perGroep[m.groep] = perGroep[m.groep] || { n: 0, dood: 0 };
  perGroep[m.groep].n += 1;
  if (gevangen.includes(m)) perGroep[m.groep].dood += 1;
}

console.log('\nUITSLAG');
for (const [groep, t] of Object.entries(perGroep)) {
  const pct = ((t.dood / t.n) * 100).toFixed(0);
  console.log(`  ${groep.padEnd(12)} ${t.dood}/${t.n}  ${pct} %`);
}
const totaal = ((gevangen.length / teDraaien.length) * 100).toFixed(0);
console.log(`  ${'TOTAAL'.padEnd(12)} ${gevangen.length}/${teDraaien.length}  ${totaal} %`);
if (overgeslagen.length) {
  console.log(`\n  ${overgeslagen.length} mutatie(s) overgeslagen:`);
  for (const m of overgeslagen) console.log(`    ${m.id} — ${m.waarom}`);
}

if (overlevers.length && (heeft('toon-overlevers') || true)) {
  console.log('\nOVERLEVERS — hier is geen toets die dit vangt');
  for (const m of overlevers) {
    console.log(`  ${m.id} [${m.groep}] ${m.bestand}`);
    console.log(`     gevolg : ${m.waarom}`);
    console.log(`     reden  : ${m.reden}`);
  }
}

const kritiek = perGroep.kritiek;
const kritiekVolledig = !kritiek || kritiek.dood === kritiek.n;
console.log(`\nEIS: de groep 'kritiek' staat op 100 % — ${kritiekVolledig ? 'PASS' : 'FAIL'}`);
console.log(`EINDOORDEEL = ${kritiekVolledig ? 'PASS' : 'FAIL'}`);
exit(kritiekVolledig ? 0 : 1);
