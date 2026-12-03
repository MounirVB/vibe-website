#!/usr/bin/env node
/* ============================================================================
   DE SAMENVOEGING — PER LANDINGSPAGINA DE HELE KETEN, MET PER GETAL DE BRON
   ----------------------------------------------------------------------------
     node scripts/seo/analytics/samenvoeging.mjs --opslag <pad> \
          [--export <export.csv> ...] [--totaal <n>] [--json]

   Dit is waar §54 om vraagt: "van organisch bezoek tot gewonnen opdracht" op
   één regel per landingspagina. De regel draagt:

     vertoningen · klikken   uit een prestatie-export   — of ONTBREEKT
     aanvragen               uit de rapportopslag
     leads                   uit de rapportopslag
     dossiers niveau 2 / 3   uit de rapportopslag, GEREKEND met stand()
     offerte-overdrachten    NIET MEETBAAR — zie hieronder

   TWEE SOORTEN GETALLEN, EN ZE WORDEN NOOIT GEMENGD

   Een VERKEERSgetal komt uit een export en bestaat niet zonder die export. Een
   OPSLAGtelling komt uit de rapportopslag en is volledig voor die opslag. Dat
   verschil bepaalt wat een nul betekent:

     · aanvragen = 0 is een MEETWAARDE. De opslag is volledig; er is geen
       aanvraag van die pagina gekomen.
     · vertoningen = 0 is GEEN meetwaarde. `intelligence/docs/R2-GSC-TOEGANG.md`
       §6 stelt vast dat een GSC-export alleen rijen met ≥ 1 vertoning bevat.
       Een pagina die niet in de export staat, draagt daarom ONTBREEKT met de
       reden erbij, en nooit 0.

   `verzinselpoort.mjs` maakt daar een toets van: hij wordt ROOD zodra een
   verkeersgetal zonder bronbestand in de tabel staat, zodra een ONTBREEKT geen
   reden draagt, en zodra een nul op een verkeersmaat niet aantoonbaar gemeten
   is.

   DE OFFERTE-OVERDRACHT IS NIET MEETBAAR, EN DAT IS GEEN VOETNOOT

   GEMETEN (zie de kop van `keten.mjs`): `POST /niveaus/:id/offerte` bouwt de
   overdracht en bewaart hem niet. Deze kolom draagt daarom ONTBREEKT met die
   reden. Wat er WEL staat, is een kolom `offertevoorbereiding`: hoe vaak het
   gesprek op `OFFERTE_IN_VOORBEREIDING` is gezet volgens `dossier.historie`.
   Dat is een ander feit en het staat daarom in een andere kolom.

   DE KOPPELSLEUTEL IS DE GENORMALISEERDE URL

   Een export draagt `https://www.vibeenergy.nl/netcongestie`; een aanvraag
   draagt `/netcongestie` (de aanvraagroute aanvaardt alleen een pad —
   `api/rapport/aanvraag.js:147-148`). `normaliseerUrl()` uit
   `../gsc-import.mjs` maakt van beide dezelfde sleutel; die functie wordt
   geleend en niet nagebouwd, want een tweede normalisatie loopt op een dag uit
   elkaar met de eerste en dan koppelt de helft niet meer.
   ============================================================================ */
import { pathToFileURL } from 'node:url';
import { resolve, join } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';

import { normaliseerUrl, geheelGetal } from '../gsc-import.mjs';
import { leesPrestatieExport, voegExportsSamen } from './prestatie-export.mjs';
import { meetKeten, PROJECTWORTEL } from './keten.mjs';
import {
  ONTBREEKT, VERKEERSMATEN, keurVerkeersgetallen,
} from './verzinselpoort.mjs';

export { ONTBREEKT };

/* ============================================================================
   HET ROUTEREGISTER — OM EEN LANDINGSPAGINA TE KUNNEN PLAATSEN
   ----------------------------------------------------------------------------
   `data/seo/routes.json` is het bestaande register van wat er op de site
   staat; GEMETEN: 4.701 routes, elk met een `route` (een pad ZONDER
   beginstreep; de wortel is de lege string), een `soort`, een `staat` uit
   INDEX, NOINDEX of PENDING, en een `reden`.

   WAAROM DIT ERBIJ HOORT. Een landingspagina met verkeer en aanvragen zegt pas
   iets als je weet WAT voor pagina het is. Twee gevallen die zonder dit
   register niet opvallen:

     · een `herkomst_url` die in dit register NIET bestaat. Dan verwijst een
       formulier naar een pad dat de site niet (meer) heeft, en de attributie
       wijst naar een pagina die er niet is.
     · een pagina op NOINDEX die wel aanvragen oplevert. Dat is commercieel
       interessant en tegelijk een tegenstrijdigheid in het publicatiebeleid.

   DIT IS GEEN VERKEERSGEGEVEN, en daarom raakt het de verzinselpoort niet: het
   is een uitspraak over de SITE, uit een bestand in deze repository, en geen
   uitspraak over bezoek. Ontbreekt het bestand, dan staat de routestaat op
   ONTBREEKT met die reden — en niet op 'onbekende pagina', want dat zou een
   uitspraak zijn die niemand heeft gedaan.
   ========================================================================== */
export const ROUTES_PAD = join(PROJECTWORTEL, 'data', 'seo', 'routes.json');

export function leesRouteregister(pad = ROUTES_PAD) {
  if (!existsSync(pad)) {
    return { ok: false, waarom: `het routeregister ontbreekt: ${pad}`, perPad: new Map() };
  }
  let doc;
  try { doc = JSON.parse(readFileSync(pad, 'utf8')); } catch (e) {
    return { ok: false, waarom: `het routeregister is niet te lezen: ${e.message}`, perPad: new Map() };
  }
  const routes = Array.isArray(doc?.routes) ? doc.routes : null;
  if (!routes) {
    return { ok: false, waarom: 'het routeregister draagt geen array `routes`', perPad: new Map() };
  }
  /* De sleutel is het PAD MET beginstreep, want dat is de vorm die
     `normaliseerUrl()` oplevert en die `herkomst_url` draagt. Het register
     schrijft hem zonder streep (gemeten: 0 van de 4.701 routes begint met /),
     dus de streep wordt hier toegevoegd en niet daar weggehaald. */
  const perPad = new Map();
  for (const r of routes) {
    const pad2 = `/${String(r.route ?? '')}`.replace(/\/+$/, '') || '/';
    if (!perPad.has(pad2)) perPad.set(pad2, r);
  }
  return { ok: true, aantal: routes.length, perPad, bestand: pad };
}

/* De reden die bij een ONTBREKENDE verkeersmaat hoort. Eén tekst, hier
   vastgelegd, zodat elke kolom dezelfde reden draagt en de lezer hem niet in
   twee varianten tegenkomt. */
export const REDEN_GEEN_EXPORT =
  'deze pagina staat in geen van de meegegeven exports. Een GSC-export bevat alleen rijen met '
  + 'minstens één vertoning (intelligence/docs/R2-GSC-TOEGANG.md §6), dus ontbreken betekent NIET '
  + 'nul vertoningen — het betekent dat er niets over deze pagina is gemeten.';

export const REDEN_GEEN_ENKELE_EXPORT =
  'er is geen enkele prestatie-export meegegeven. Zonder export bestaat er geen verkeersgetal; '
  + 'een getal verzinnen is precies wat het acceptatiecriterium van INT-05 verbiedt.';

/* DE DERDE REDEN, en die is er omdat de tweede hem verkeerd beschreef. GEMETEN
   op de eigen fixtures: /laadplein staat WEL in de GA4-export en kreeg toch
   bij `vertoningen` de reden "deze pagina staat in geen van de meegegeven
   exports". Dat is onwaar — de pagina staat er wel, maar een GA4-export heeft
   geen vertoningenkolom. Een onware reden is erger dan geen reden: hij stuurt
   de lezer naar de verkeerde handeling (opnieuw exporteren in plaats van het
   andere tabblad exporteren). */
export const REDEN_KOLOM_ONTBREEKT =
  'deze pagina staat wel in een meegegeven export, maar geen van de meegegeven exports draagt een '
  + 'kolom voor deze maat. Een Search Console-export draagt klikken en vertoningen; een GA4-export '
  + 'draagt sessies, gebruikers en gebeurtenissen. Exporteer het tabblad dat deze maat wél draagt.';

export const REDEN_OVERDRACHT_NIET_BEWAARD =
  'de route POST /api/intern/beheer/niveaus/:id/offerte bouwt de overdracht en bewaart hem niet '
  + '(gemeten: na HTTP 200 met offerteregels droeg het dossier geen offerte- of overdrachtsleutel). '
  + 'Er is dus geen veld in de opslag dat zegt dat er een overdracht is gebouwd. De kolom '
  + 'offertevoorbereiding meet iets anders: dat iemand het gesprek heeft verzet.';

/* ============================================================================
   DE SAMENVOEGING
   ========================================================================== */
/**
 * @param {object} opties
 * @param {string} opties.wortel              de rapportopslag
 * @param {string[]} [opties.exportbestanden] prestatie-exports (CSV)
 * @param {number|null} [opties.totaal]       gezaghebbend totaal per export
 */
export async function voegSamen({
  wortel, exportbestanden = [], totaal = null, nu = Date.now(), routespad = ROUTES_PAD,
} = {}) {
  if (!wortel) throw new Error('voegSamen() vraagt een opslagwortel; zonder opslag is er geen aanvraag om aan te koppelen');

  const register = leesRouteregister(routespad);

  const uitkomsten = exportbestanden.map((b) => leesPrestatieExport(resolve(b), { totaal }));
  const exportSamen = voegExportsSamen(uitkomsten);
  const geweigerd = uitkomsten.filter((u) => !u.ok);
  const bruikbaar = uitkomsten.filter((u) => u.ok);

  const keten = await meetKeten({ wortel, nu });

  /* De pagina's van de EXPORTkant, op genormaliseerde URL. */
  const exportPerUrl = new Map(exportSamen.paginas.map((p) => [p.url, p]));

  /* De pagina's van de OPSLAGkant: elke herkomst_url die werkelijk in een
     opgeslagen aanvraag staat. */
  const opslagPerUrl = new Map();
  const nietToerekenbaar = [];
  for (const r of keten.rapportages) {
    if (!r.herkomst_url) { nietToerekenbaar.push(r); continue; }
    const groep = opslagPerUrl.get(r.herkomst_url) || {
      url: r.herkomst_url, pad: r.herkomst_pad, rapportages: [],
    };
    groep.rapportages.push(r);
    opslagPerUrl.set(r.herkomst_url, groep);
  }

  const alleUrls = [...new Set([...exportPerUrl.keys(), ...opslagPerUrl.keys()])].sort();

  const landingspaginas = alleUrls.map((url) => {
    const e = exportPerUrl.get(url) || null;
    const o = opslagPerUrl.get(url) || null;
    const rapportages = o?.rapportages || [];

    /* --- de VERKEERSkant. Zonder export: ONTBREEKT met de reden. --- */
    const bron = {};
    const waarom_ontbreekt = {};
    const verkeer = {};
    for (const maat of VERKEERSMATEN) {
      if (e && e[maat] !== null && e[maat] !== undefined) {
        verkeer[maat] = e[maat];
        bron[maat] = {
          bestand: e.bronbestanden.join(' + '),
          systeem: e.bronnen.join(' + '),
          label: exportSamen.telling_label,
          /* DE RIJ VAN DEZE PAGINA STOND WERKELIJK IN EEN EXPORT — dat is wat
             een nul in deze rij tot een meting maakt. Deze tak loopt alleen
             als `e` bestaat, dus als de pagina in minstens één export voorkomt.
             De verzinselpoort test op precies dit veld; zie de toelichting bij
             code V05 daar voor waarom het niet op de waarde nul test. */
          rij_bestaat_in_export: true,
        };
      } else {
        verkeer[maat] = ONTBREEKT;
        /* DRIE REDENEN, EN ZE ZIJN NIET UITWISSELBAAR. Elk stuurt de lezer
           naar een andere handeling: geen export meegeven (exporteer iets),
           pagina niet in de export (deze pagina heeft geen vertoningen in de
           periode, of de export is afgekapt), of de kolom bestaat niet in dit
           soort export (exporteer het andere tabblad). */
        if (!bruikbaar.length) waarom_ontbreekt[maat] = REDEN_GEEN_ENKELE_EXPORT;
        else if (!e) waarom_ontbreekt[maat] = REDEN_GEEN_EXPORT;
        else waarom_ontbreekt[maat] = REDEN_KOLOM_ONTBREEKT;
      }
    }

    /* --- de OPSLAGkant. Hier mag een nul staan: de opslag is volledig. --- */
    const opslagbron = { opslag: keten.opslag_wortel };
    const aanvragen = rapportages.length;
    /* EEN LEAD BESTAAT PER RAPPORTAGE. `api/rapport/leadmapping.js` bouwt er
       één per rapportage; de keten telt daarom de rapportages waarvoor de lead
       de herkomst werkelijk draagt. Dat is niet hetzelfde als `aanvragen`:
       een lead zonder herkomst_url zou aan deze pagina niet toerekenbaar zijn,
       en die zit per definitie niet in deze groep. */
    const leads = rapportages.filter((r) => r.lead_herkomst_url).length;
    const niveau2 = rapportages.filter((r) => r.niveau === 2).length;
    const niveau3 = rapportages.filter((r) => r.niveau === 3).length;
    const offertevoorbereiding = rapportages.filter((r) => r.offertevoorbereiding).length;
    const afgerondeGesprekken = rapportages.filter((r) => r.afgerond).length;

    /* DE ROUTESTAAT. Geen verkeersgegeven: een uitspraak over de site, uit
       data/seo/routes.json. Drie uitkomsten, en de derde is met opzet geen van
       de twee andere: ONTBREEKT zodra het register zelf niet te lezen is, want
       dan is er geen grond om een pagina onbekend te noemen. */
    const padVoorRegister = (o?.pad || e?.pad || '/').replace(/\/+$/, '') || '/';
    const route = register.ok ? (register.perPad.get(padVoorRegister) || null) : null;

    return {
      landingspagina: url,
      pad: o?.pad || e?.pad || null,
      in_export: Boolean(e),
      in_opslag: Boolean(o),
      routestaat: register.ok ? (route?.staat ?? 'NIET IN HET ROUTEREGISTER') : ONTBREEKT,
      routesoort: register.ok ? (route?.soort ?? null) : null,

      ...verkeer,

      aanvragen,
      leads,
      dossiers_niveau_2: niveau2,
      dossiers_niveau_3: niveau3,

      /* DE KOLOM DIE NIET MEETBAAR IS, met de reden ernaast. Zij draagt
         ONTBREEKT en niet 0, precies zoals een pagina zonder export dat doet —
         want ook hier is de vraag niet 'nul' maar 'niet te weten'. */
      offerte_overdrachten: ONTBREEKT,

      /* Wat er in plaats daarvan WEL navraagbaar is. Een ander feit, dus een
         andere kolom. */
      offertevoorbereiding,
      afgeronde_gesprekken: afgerondeGesprekken,

      campagnes: [...new Set(rapportages.map((r) => r.campagne).filter(Boolean))],
      intenties: [...new Set(rapportages.map((r) => r.intentie).filter(Boolean))],
      rapport_ids: rapportages.map((r) => r.rapport_id),

      bron: {
        ...bron,
        aanvragen: opslagbron,
        leads: opslagbron,
        dossiers_niveau_2: { ...opslagbron, gerekend_met: 'scripts/rapport/niveaus.mjs stand().hoogste_niveau' },
        dossiers_niveau_3: { ...opslagbron, gerekend_met: 'scripts/rapport/niveaus.mjs stand().hoogste_niveau' },
        offertevoorbereiding: { ...opslagbron, gerekend_met: 'dossier.historie[].naar === OFFERTE_IN_VOORBEREIDING' },
        afgeronde_gesprekken: { ...opslagbron, gerekend_met: 'dossier.historie[].naar === AFGEROND' },
      },
      waarom_ontbreekt: {
        ...waarom_ontbreekt,
        offerte_overdrachten: REDEN_OVERDRACHT_NIET_BEWAARD,
        ...(register.ok ? {} : { routestaat: register.waarom }),
      },
    };
  });

  const uit = {
    gemeten_op: new Date(nu).toISOString(),
    opslag: keten.opslag_wortel,
    exports: exportSamen.exports.map((e, i) => ({ ...e, bron: uitkomsten[i]?.bron ?? null, afkapgrens: uitkomsten[i]?.afkapgrens ?? null })),
    aantal_exports: exportbestanden.length,
    aantal_bruikbare_exports: bruikbaar.length,
    geweigerde_exports: geweigerd.map((u) => ({ bestand: u.bestand, weigering: u.weigering, kopregel: u.kopregel ?? null })),
    afgekapt: exportSamen.afgekapt,
    telling_label: bruikbaar.length ? exportSamen.telling_label : 'ONDERGRENS',
    routeregister: register.ok
      ? { bestand: register.bestand, routes: register.aantal }
      : { bestand: routespad, routes: null, waarom: register.waarom },
    aantal_landingspaginas: landingspaginas.length,
    landingspaginas,
    /* DE LANDINGSPAGINA'S DIE DE SITE NIET (MEER) HEEFT. Apart, want dit is
       geen verkeersbevinding maar een defect: een formulier dat een pad
       meestuurt dat niet in het routeregister staat, rekent aanvragen toe aan
       een pagina die er niet is. */
    onbekende_routes: register.ok
      ? landingspaginas
        .filter((r) => r.routestaat === 'NIET IN HET ROUTEREGISTER')
        .map((r) => ({ landingspagina: r.landingspagina, pad: r.pad, aanvragen: r.aanvragen }))
      : [],
    /* DE AANVRAGEN DIE AAN GEEN ENKELE PAGINA TOEREKENBAAR ZIJN. Zij staan
       APART en worden niet over de pagina's verdeeld: een aanvraag zonder
       herkomst_url toerekenen zou precies het verzinsel zijn dat dit hele
       bestand moet voorkomen. */
    niet_toerekenbaar: {
      aantal: nietToerekenbaar.length,
      waarom:
        'deze rapportages dragen geen herkomst_url. `api/rapport/aanvraag.js:147-148` neemt dat veld '
        + 'alleen over als het wordt meegestuurd, dus een aanvraagformulier dat het niet meestuurt, '
        + 'levert een niet-toerekenbare aanvraag.',
      rapport_ids: nietToerekenbaar.map((r) => r.rapport_id),
    },
    ketenbreuken: keten.breuken,
    schakels: keten.schakels.map((s) => ({ nr: s.nr, van: s.van, naar: s.naar, veld: s.veld, stand: s.stand })),
  };

  uit.poort = keurVerkeersgetallen(uit);
  return uit;
}

/* ================================================================== CLI === */
function main() {
  const argv = process.argv.slice(2);
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(`DE SAMENVOEGING — per landingspagina de hele keten

  node scripts/seo/analytics/samenvoeging.mjs --opslag <pad> [--export <csv> ...] [--totaal <n>] [--json]

  --opslag <pad>   de rapportopslag (standaard: RAPPORT_OPSLAG)
  --export <csv>   een prestatie-export; mag meerdere keren
  --totaal <n>     gezaghebbend totaal per export
  --json           de volledige uitkomst als JSON

ZONDER --export staan alle verkeerskolommen op ONTBREEKT met de reden erbij.
Dat is de bedoeling: §54 verbiedt fictieve actuele verkeersgegevens, dus zonder
export is er geen cijfer.`);
    process.exit(0);
  }

  const vlag = (n, d = null) => { const i = argv.indexOf(`--${n}`); return i === -1 ? d : argv[i + 1]; };
  const wortel = vlag('opslag', process.env.RAPPORT_OPSLAG);
  const alsJson = argv.includes('--json');
  const totaal = argv.includes('--totaal') ? geheelGetal(vlag('totaal')) : null;
  const exportbestanden = [];
  for (let i = 0; i < argv.length; i += 1) if (argv[i] === '--export') exportbestanden.push(argv[++i]);

  if (!wortel) {
    console.error('FATAAL — geen opslagwortel. Geef --opslag <pad> mee of zet RAPPORT_OPSLAG.');
    process.exit(2);
  }

  voegSamen({ wortel, exportbestanden, totaal }).then((s) => {
    if (alsJson) { console.log(JSON.stringify(s, null, 2)); process.exit(s.poort.rood ? 1 : 0); }

    const nf = (v) => (v === ONTBREEKT ? 'ONTBREEKT' : String(v));

    console.log('='.repeat(110));
    console.log('VAN ORGANISCH BEZOEK TOT GEWONNEN OPDRACHT — PER LANDINGSPAGINA, MET PER GETAL DE BRON');
    console.log('='.repeat(110));
    console.log(`opslag             ${s.opslag}`);
    console.log(`exports            ${s.aantal_exports} meegegeven · ${s.aantal_bruikbare_exports} bruikbaar · ${s.geweigerde_exports.length} geweigerd`);
    console.log(`label              ${s.telling_label}${s.afgekapt ? ' (afgekapt)' : ''}`);
    console.log(`routeregister      ${s.routeregister.routes === null ? `ONTBREEKT — ${s.routeregister.waarom}` : `${s.routeregister.routes} routes uit ${s.routeregister.bestand}`}`);
    console.log(`landingspagina's   ${s.aantal_landingspaginas}`);
    if (s.onbekende_routes.length) {
      console.log(`LET OP             ${s.onbekende_routes.length} landingspagina('s) staan NIET in het routeregister:`);
      for (const r of s.onbekende_routes) console.log(`                   ${r.pad}  (${r.aanvragen} aanvraag/aanvragen)`);
    }

    for (const g of s.geweigerde_exports) {
      console.log(`\nGEWEIGERD  ${g.bestand}`);
      console.log(`  ${g.weigering}`);
      if (g.kopregel) console.log(`  gevonden kopregel: ${g.kopregel}`);
    }

    console.log(`\n${'-'.repeat(110)}`);
    console.log(
      `${'landingspagina'.padEnd(34)}${'route'.padStart(9)}${'vertoning.'.padStart(11)}${'klikken'.padStart(10)}`
      + `${'aanvr.'.padStart(8)}${'leads'.padStart(7)}${'niv2'.padStart(6)}${'niv3'.padStart(6)}`
      + `${'offerte'.padStart(11)}${'off.voorb.'.padStart(11)}`,
    );
    console.log('-'.repeat(110));
    for (const r of s.landingspaginas) {
      console.log(
        `${(r.landingspagina.replace('https://www.vibeenergy.nl', '') || '/').slice(0, 33).padEnd(34)}`
        + `${String(r.routestaat).slice(0, 8).padStart(9)}`
        + `${nf(r.vertoningen).slice(0, 10).padStart(11)}${nf(r.klikken).slice(0, 9).padStart(10)}`
        + `${String(r.aanvragen).padStart(8)}${String(r.leads).padStart(7)}`
        + `${String(r.dossiers_niveau_2).padStart(6)}${String(r.dossiers_niveau_3).padStart(6)}`
        + `${nf(r.offerte_overdrachten).slice(0, 10).padStart(11)}${String(r.offertevoorbereiding).padStart(11)}`,
      );
    }

    console.log(`\n${'-'.repeat(110)}`);
    console.log('PER GETAL DE BRON');
    console.log('-'.repeat(110));
    for (const r of s.landingspaginas) {
      console.log(`\n  ${r.landingspagina}`);
      for (const [maat, b] of Object.entries(r.bron)) {
        const waarde = r[maat];
        if (waarde === undefined) continue;
        console.log(`    ${maat.padEnd(22)} ${String(waarde).padStart(10)}   <- ${b.bestand || b.opslag}${b.gerekend_met ? ` (${b.gerekend_met})` : ''}${b.label ? ` [${b.label}]` : ''}`);
      }
      for (const [maat, waarom] of Object.entries(r.waarom_ontbreekt)) {
        console.log(`    ${maat.padEnd(22)} ${'ONTBREEKT'.padStart(10)}   omdat: ${waarom}`);
      }
      if (r.campagnes.length) console.log(`    campagnes              ${r.campagnes.join(', ')}`);
    }

    console.log(`\n${'-'.repeat(110)}`);
    console.log('NIET TOEREKENBAAR');
    console.log('-'.repeat(110));
    console.log(`  ${s.niet_toerekenbaar.aantal} rapportage(s) dragen geen herkomst_url`);
    console.log(`  ${s.niet_toerekenbaar.waarom}`);
    if (s.niet_toerekenbaar.rapport_ids.length) console.log(`  ${s.niet_toerekenbaar.rapport_ids.join(', ')}`);

    console.log(`\n${'-'.repeat(110)}`);
    console.log('DE KETENBREUKEN DIE DEZE TABEL ONVOLLEDIG MAKEN');
    console.log('-'.repeat(110));
    for (const b of s.ketenbreuken) {
      console.log(`\n  schakel ${b.schakel}: ${b.naam}`);
      console.log(`    gevolg   ${b.gevolg}`);
      console.log(`    bewijs   ${b.bewijs}`);
    }

    console.log(`\n${'-'.repeat(110)}`);
    console.log(`DE VERZINSELPOORT — ${s.poort.rood ? 'ROOD' : 'GROEN'} (${s.poort.gekeurd} pagina's gekeurd)`);
    console.log('-'.repeat(110));
    if (!s.poort.rood) {
      console.log('  Elk verkeersgetal in deze tabel komt uit een genoemd exportbestand, en elke');
      console.log('  ontbrekende meting draagt ONTBREEKT met de reden. Geen enkel getal komt uit een aanname.');
    } else {
      for (const b of s.poort.bevindingen) {
        console.log(`  ${b.code}  ${b.waar}`);
        console.log(`        ${b.waarom}`);
        console.log(`        doen: ${b.doen}`);
      }
    }
    process.exit(s.poort.rood ? 1 : 0);
  }).catch((e) => {
    console.error(`FATAAL — ${e.message}`);
    process.exit(2);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
