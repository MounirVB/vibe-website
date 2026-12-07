#!/usr/bin/env node
/* ============================================================================
   HET MONITORINGSPLAN VOOR ZICHTBAARHEID — CONTROLEREN EN UITGEVEN
   ----------------------------------------------------------------------------
   FC §25 regel 800: "Maak een reproduceerbaar monitoringsplan voor
   zichtbaarheid in relevante zoekmachines en AI-zoekomgevingen."

   Gemeten op 3 december 2026 bestond dat plan niet. Een grep op
   "monitoringsplan" over de hele repository trof alleen de opdracht zelf, het
   bewijsveld van GEO-01 dat zegt dat het niet bestaat, twee opleverkopieen en
   twee reviewpassages. Het dichtstbijzijnde artefact,
   uitvoer/eindoplevering/18-geo-implementatie/seo-meetplan-en-analytics.md,
   gaat over GTM, Clarity, de Meta-pixel en GSC-indexatie en noemt
   AI-zoekomgevingen in geen enkele regel.

   WAAROM DIT EEN SCRIPT IS EN GEEN DOCUMENT.
   "Reproduceerbaar" is geen eigenschap van een tekst. Drie dingen moeten
   machinaal vastliggen, anders is de tweede meting niet met de eerste te
   vergelijken:

     1 · DE VRAGEN. Zij staan in data/zichtbaarheid/monitoringsplan.json en
         zijn letterlijk de vragen die onze eigen pagina's als direct antwoord
         stellen. Dit script controleert dat elke vraag ook echt op haar
         pagina staat. Een vraag die nergens wordt beantwoord, meet de
         antwoordmachine en niet onze zichtbaarheid.
     2 · DE VELDEN. Twee metingen zijn alleen vergelijkbaar als zij dezelfde
         velden dragen. Het meetformulier hieronder schrijft ze voor.
     3 · DE AFDRUK. Een SHA-256 over het planbestand. Wijzigt er een vraag,
         dan wijzigt de afdruk, en dan is de reeks gebroken — zichtbaar, in
         plaats van stil.

   WAT DIT SCRIPT MET OPZET NIET DOET: het bevraagt geen enkele externe
   omgeving. Zie `_waarom_geen_automatische_uitvraag` in het plan. Er gaat hier
   dus geen enkel verzoek de deur uit; het script leest alleen bestanden.

   Draaien:
     node scripts/geo/monitoringsplan.mjs             controleer en vat samen
     node scripts/geo/monitoringsplan.mjs --formulier het blanco meetformulier
                                                      naar stdout (TSV)
   ========================================================================== */
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const PLANPAD = join(WORTEL, 'data', 'zichtbaarheid', 'monitoringsplan.json');

/** Het plan met zijn afdruk. De afdruk gaat over de RUWE BYTES en niet over
    het ontlede object: een herschreven sleutelorde met dezelfde inhoud is een
    ander bestand, en een plan dat iemand heeft aangeraakt hoort een andere
    afdruk te hebben. */
export function leesPlan(pad = PLANPAD) {
  const ruw = readFileSync(pad, 'utf8');
  return {
    plan: JSON.parse(ruw),
    afdruk: createHash('sha256').update(ruw).digest('hex').slice(0, 16),
  };
}

/** De bestandsnaam van een route, in de twee vormen die deze site kent. */
function bestandVan(route) {
  const kandidaten = [
    join(WORTEL, route === '' ? 'index.html' : `${route}.html`),
    join(WORTEL, String(route).replace(/^\/+|\/+$/g, ''), 'index.html'),
  ];
  return kandidaten.find((k) => existsSync(k)) || null;
}

/**
 * Controleer het plan tegen de werkelijkheid op schijf.
 *
 * Dit is de helft die een document niet kan: het plan BELOOFT dat elke vraag
 * op een gepubliceerde pagina wordt beantwoord, en hier wordt dat nagegaan.
 * Zonder deze stap verouderen de twaalf vragen stil zodra een pagina van
 * INDEX af gaat of een kop wordt herschreven, en dan meet de volgende ronde
 * iets anders dan de vorige zonder dat iemand het ziet.
 */
export function controleer({ plan }, register) {
  const fouten = [];
  const indexRoutes = new Set(register.routes.filter((r) => r.staat === 'INDEX').map((r) => r.route));

  if (!Array.isArray(plan.vragen) || !plan.vragen.length) fouten.push('het plan draagt geen vragen');
  if (!Array.isArray(plan.omgevingen) || !plan.omgevingen.length) fouten.push('het plan draagt geen omgevingen');
  if (!Array.isArray(plan.vastleggen) || !plan.vastleggen.length) fouten.push('het plan zegt niet wat er wordt vastgelegd');
  if (!Array.isArray(plan.niet_concluderen) || !plan.niet_concluderen.length) {
    fouten.push('het plan zegt niet wat er NIET uit valt te concluderen; dat is de rubriek die paragraaf 25 regel 798 afdwingt');
  }

  const idsGezien = new Set();
  for (const v of plan.vragen || []) {
    const waar = `vraag ${v.id || '(zonder id)'}`;
    if (!v.id) fouten.push(`${waar}: geen id`);
    else if (idsGezien.has(v.id)) fouten.push(`${waar}: het id komt meer dan een keer voor`);
    idsGezien.add(v.id);

    if (typeof v.route !== 'string') { fouten.push(`${waar}: geen route`); continue; }
    if (!indexRoutes.has(v.route)) { fouten.push(`${waar}: route '${v.route}' staat niet op INDEX in het routeregister`); continue; }

    const pad = bestandVan(v.route);
    if (!pad) { fouten.push(`${waar}: route '${v.route}' heeft geen bestand op schijf`); continue; }
    if (!v.anker) { fouten.push(`${waar}: geen anker, dus niets om tegen de pagina te leggen`); continue; }

    const html = readFileSync(pad, 'utf8');
    /* De vergelijking gaat over de tekst MET entiteiten omgezet en met de
       witruimte tot enkele spaties genormaliseerd, want een kop staat in de
       HTML met een regeleinde en met &rsquo;. */
    const vlak = html
      .replace(/&rsquo;|&#8217;/g, '’')
      .replace(/&amp;/g, '&')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ');
    if (!vlak.includes(v.anker.replace(/\s+/g, ' '))) {
      fouten.push(`${waar}: het anker staat niet op /${v.route} — "${String(v.anker).slice(0, 60)}"`);
    }
  }

  const omgevingIds = new Set();
  for (const o of plan.omgevingen || []) {
    if (!o.id) fouten.push('een omgeving zonder id');
    else if (omgevingIds.has(o.id)) fouten.push(`omgeving ${o.id}: het id komt meer dan een keer voor`);
    omgevingIds.add(o.id);
    if (!['eigen koppeling', 'handmatig'].includes(o.waarneming)) {
      fouten.push(`omgeving ${o.id}: 'waarneming' is '${o.waarneming}' en niet 'eigen koppeling' of 'handmatig'`);
    }
  }

  return fouten;
}

/** Het blanco meetformulier: één rij per vraag per omgeving, met de kop die
    `vastleggen` voorschrijft. TSV omdat een veld een komma mag bevatten. */
export function formulier({ plan, afdruk }) {
  const kop = (plan.vastleggen || []).map((v) => v.veld);
  const regels = [
    `# monitoringsplan zichtbaarheid · versie ${plan.versie} · afdruk ${afdruk}`,
    `# vastgesteld ${plan.vastgesteld_op} · herhaalinterval ${plan.herhaalinterval_dagen} dagen`,
    '# Twee metingen zijn alleen vergelijkbaar bij dezelfde afdruk.',
    kop.join('\t'),
  ];
  for (const v of plan.vragen || []) {
    for (const o of plan.omgevingen || []) {
      const rij = kop.map((veld) => {
        if (veld === 'omgeving') return o.id;
        if (veld === 'vraag') return v.id;
        if (veld === 'vraag_letterlijk') return v.anker;
        return '';
      });
      regels.push(rij.join('\t'));
    }
  }
  return regels.join('\n');
}

/* ------------------------------------------------------------- uitvoerbaar */
if (import.meta.url === `file://${process.argv[1]}`) {
  const gelezen = leesPlan();
  const register = JSON.parse(readFileSync(join(WORTEL, 'data', 'seo', 'routes.json'), 'utf8'));
  const fouten = controleer(gelezen, register);

  if (process.argv.includes('--formulier')) {
    if (fouten.length) {
      console.error('Het plan is niet in orde; een formulier eruit geven zou een onvergelijkbare meting opleveren:');
      for (const f of fouten) console.error(`  - ${f}`);
      process.exit(1);
    }
    console.log(formulier(gelezen));
    process.exit(0);
  }

  const { plan, afdruk } = gelezen;
  console.log('MONITORINGSPLAN ZICHTBAARHEID — FC paragraaf 25 regel 800');
  console.log('='.repeat(78));
  console.log(`versie            ${plan.versie}`);
  console.log(`vastgesteld       ${plan.vastgesteld_op}`);
  console.log(`herhaalinterval   ${plan.herhaalinterval_dagen} dagen`);
  console.log(`afdruk            ${afdruk}`);
  console.log(`vragen            ${(plan.vragen || []).length}`);
  console.log(`omgevingen        ${(plan.omgevingen || []).length}  (${(plan.omgevingen || []).filter((o) => o.soort === 'antwoordmachine').length} antwoordmachines)`);
  console.log(`waarnemingen      ${(plan.vragen || []).length * (plan.omgevingen || []).length} per ronde`);
  console.log(`vast te leggen    ${(plan.vastleggen || []).length} velden per waarneming`);
  console.log(`niet te concluderen ${(plan.niet_concluderen || []).length} uitspraken, expliciet uitgesloten`);
  console.log('');
  if (fouten.length) {
    console.log(`CONTROLE = FAIL — ${fouten.length} bevinding(en)`);
    for (const f of fouten) console.log(`  - ${f}`);
    process.exit(1);
  }
  console.log('CONTROLE = PASS — elke vraag wordt op haar eigen gepubliceerde pagina gesteld en beantwoord.');
  console.log('');
  console.log('Het blanco meetformulier: node scripts/geo/monitoringsplan.mjs --formulier');
}
