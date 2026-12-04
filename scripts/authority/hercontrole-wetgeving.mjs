#!/usr/bin/env node
/* ============================================================================
   HERCONTROLE OP HET VERPLICHTINGENREGISTER — IS ER EEN NIEUWERE TOESTAND?
   ----------------------------------------------------------------------------
   DIT BESTAAT OMDAT EEN TOESTANDSDATUM VEROUDERT EN NIETS DAT MERKT.
   `data/wetgeving/verplichtingen.json` legt per verplichting de BWB-toestand
   vast waaruit het artikel is gelezen: Bal 2026-11-20, Bbl 2026-09-24.
   `integratiebeheer.mjs` zet dit register op GEEN_KLOK, er hangt geen
   schedulertaak aan, en de validatie keek uitsluitend naar de VORM van de
   datum. §20 regel 653 eist actualiteitscontrole; die controle bestond niet.

   TWEE HELFTEN, EN DIT IS DE TWEEDE. De eerste is `actualiteitVan()` in
   scripts/rapport/wetgeving.mjs: die weegt hoe oud ONZE meting is en laat het
   blad en de monitor dat zeggen. Dat werkt zonder netwerk en elke rapportage
   draagt het. Deze helft kijkt bij de BRON of er sinds die meting een nieuwere
   toestand is vastgesteld — en dat kan alleen met een verzoek.

   HOE DE BRON HET ZEGT — GEMETEN OP 4 DECEMBER 2026, en niet uit een
   handleiding overgenomen:

     https://zoekservice.overheid.nl/sru/Search?x-connection=BWB
       &operation=searchRetrieve&version=1.2
       &query=dcterms.identifier=BWBR0041330&maximumRecords=100

     HTTP 200, 87.081 bytes, `<numberOfRecords>28</numberOfRecords>`. Elk
     record draagt `overheidbwb:geldigheidsperiode_startdatum`,
     `…_einddatum`, `overheidbwb:toestand` en in `enrichedData` een
     `overheidbwb:locatie_toestand` met het XML-bestand. Van de 28 records
     draagt er PRECIES ÉÉN de einddatum `9999-12-31`, en dat is de toestand
     2026-11-20 — dezelfde die het register vastlegt. De hercontrole op de dag
     van invoering gaf dus GELIJK, en dat is de uitkomst die hij hoort te
     geven.

   DIT SCRIPT IS READ-ONLY EN SCHRIJFT NIETS. Het past het register niet aan.
   Een nieuwere toestand is geen storing maar een signaal: iemand moet het
   artikel in die nieuwe toestand teruglezen, want een artikelnummer kan van
   inhoud veranderen zonder van nummer te veranderen. Dat is mensenwerk en
   gebeurt niet automatisch.

   ZONDER `--online` GAAT ER GEEN VERZOEK UIT. Dan drukt het script af WELKE
   vragen het zou stellen, en elke regel heet NIET GEMETEN. Dat is met opzet:
   een script dat standaard het netwerk opzoekt, draait een keer in een toets.

   GEBRUIK
     node scripts/authority/hercontrole-wetgeving.mjs            (droog)
     node scripts/authority/hercontrole-wetgeving.mjs --online
     node scripts/authority/hercontrole-wetgeving.mjs --online --peildatum=2026-12-04
   ========================================================================== */
import { fileURLToPath } from 'node:url';
import { laadVerplichtingen } from '../rapport/wetgeving.mjs';

export const BWB_SRU = 'https://zoekservice.overheid.nl/sru/Search';
const UA = 'vibe-report-engine/0.1 (hercontrole verplichtingenregister; read-only)';
const TIMEOUT_MS = Number(process.env.RAPPORT_TIMEOUT_MS || 30000);

/** De einddatum waarmee de bron 'deze toestand geldt nog' aanduidt. */
export const OPEN_EINDDATUM = '9999-12-31';

/** De vier uitkomsten van een hercontrole. Vier en niet twee. */
export const HERCONTROLE = Object.freeze({
  GELIJK: 'GELIJK',
  NIEUWERE_TOESTAND: 'NIEUWERE_TOESTAND',
  AFWIJKEND: 'AFWIJKEND',
  NIET_GEMETEN: 'NIET_GEMETEN',
});

/** De vraag aan de BWB-zoekdienst voor één regeling. */
export function vraagVoor(bwbId, maximum = 100) {
  return `${BWB_SRU}?x-connection=BWB&operation=searchRetrieve&version=1.2`
    + `&query=${encodeURIComponent(`dcterms.identifier=${bwbId}`)}`
    + `&maximumRecords=${maximum}`;
}

/**
 * De toestanden uit een SRU-antwoord van de BWB-zoekdienst.
 *
 * MET EEN REGEX EN NIET MET EEN XML-ONTLEDER, om dezelfde reden als in
 * `adapters/koop-sru.mjs`: er komt geen ontlederafhankelijkheid bij voor een
 * antwoord waarvan wij vier velden nodig hebben. De recordsplitsing is wél
 * hard: elk record wordt apart gelezen, zodat een startdatum nooit bij de
 * einddatum van zijn buur kan belanden.
 */
export function ontleedToestanden(xml) {
  const tekst = String(xml || '');
  const totaal = Number((tekst.match(/<numberOfRecords>\s*(\d+)\s*</) || [])[1] ?? NaN);
  const stukken = tekst.split('<record>').slice(1);
  const toestanden = [];
  for (const ruw of stukken) {
    const r = ruw.split('</record>')[0];
    const veld = (naam) => {
      const m = r.match(new RegExp(`${naam}>\\s*([^<\\s][^<]*?)\\s*<`));
      return m ? m[1] : null;
    };
    toestanden.push({
      startdatum: veld('overheidbwb:geldigheidsperiode_startdatum'),
      einddatum: veld('overheidbwb:geldigheidsperiode_einddatum'),
      toestand_url: veld('overheidbwb:toestand'),
      locatie_toestand: veld('overheidbwb:locatie_toestand'),
    });
  }
  return { totaal: Number.isFinite(totaal) ? totaal : null, teruggegeven: toestanden.length, toestanden };
}

/**
 * De toestand die volgens de bron nog geldt.
 *
 * GEEN 'DE LAATSTE IN DE LIJST' EN GEEN 'DE HOOGSTE STARTDATUM'. De bron zegt
 * zelf welke toestand open staat, met einddatum 9999-12-31. Staan er nul of
 * meer dan één open, dan is dat geen keuze die dit script mag maken: dan is er
 * iets aan de bron veranderd en hoort een mens te kijken.
 */
export function kiesOpenToestand(toestanden) {
  const open = (toestanden || []).filter((t) => t.einddatum === OPEN_EINDDATUM);
  if (open.length === 1) return { ok: true, toestand: open[0], aantal_open: 1 };
  return {
    ok: false,
    toestand: null,
    aantal_open: open.length,
    waarom: open.length === 0
      ? `geen enkele toestand draagt de einddatum ${OPEN_EINDDATUM}; de bron geeft dus niet aan welke toestand geldt`
      : `${open.length} toestanden dragen de einddatum ${OPEN_EINDDATUM}; welke geldt is dan niet uit de bron te lezen`,
  };
}

/** De unieke BWB-id's uit het register, met de regelingen die eraan hangen. */
export function regelingenUit(reg) {
  const per = new Map();
  for (const v of reg.verplichtingen || []) {
    const g = v.grondslag || {};
    const sleutel = g.bwb_id || `ZONDER_BWB_ID:${g.regeling || v.sleutel}`;
    if (!per.has(sleutel)) {
      per.set(sleutel, {
        bwb_id: g.bwb_id || null,
        regeling: g.regeling || null,
        afkorting: g.afkorting || null,
        vastgelegde_toestand: g.toestand || null,
        opgehaald: g.opgehaald || null,
        verplichtingen: [],
      });
    }
    per.get(sleutel).verplichtingen.push(v.sleutel);
  }
  return [...per.values()];
}

async function haalOnline(url) {
  const r = await fetch(url, {
    headers: { 'user-agent': UA, accept: 'application/xml' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const body = await r.text();
  return { http_status: r.status, bytes: body.length, body };
}

/**
 * Hercontroleert elke regeling in het register.
 *
 * @param {object}   opties
 * @param {object}   [opties.register]  anders wordt het echte register geladen
 * @param {boolean}  [opties.online]    zonder dit gaat er geen verzoek uit
 * @param {function} [opties.haal]      (url) => {http_status, bytes, body} — voor toetsen
 */
export async function hercontroleer({ register = null, online = false, haal = haalOnline } = {}) {
  const reg = register || laadVerplichtingen();
  const uit = [];
  for (const r of regelingenUit(reg)) {
    const basis = {
      ...r,
      vraag: r.bwb_id ? vraagVoor(r.bwb_id) : null,
      http_status: null,
      bytes: null,
      toestanden_in_bron: null,
      bron_toestand: null,
      locatie_toestand: null,
    };
    if (!r.bwb_id) {
      /* GEEN BWB-ID IS GEEN FOUT EN GEEN NUL. De herziene EED is een
         EU-richtlijn; die staat bij CELLAR en niet in de BWB. Dat hoort hier
         als eigen uitkomst te staan en niet als mislukte meting. */
      uit.push({
        ...basis,
        stand: HERCONTROLE.NIET_GEMETEN,
        waarom:
          `${r.regeling || 'deze grondslag'} draagt geen BWB-id; de BWB-zoekdienst kan hem dus niet `
          + 'kennen. De grondslag staat bij een andere bronhouder — zie `meting.opgehaald` in het register.',
      });
      continue;
    }
    if (!online) {
      uit.push({
        ...basis,
        stand: HERCONTROLE.NIET_GEMETEN,
        waarom: 'zonder --online gaat er geen verzoek uit; dit is de vraag die gesteld zou worden.',
      });
      continue;
    }
    let antwoord;
    try {
      antwoord = await haal(basis.vraag);
    } catch (e) {
      uit.push({ ...basis, stand: HERCONTROLE.NIET_GEMETEN, waarom: `het verzoek mislukte: ${e.message}` });
      continue;
    }
    if (antwoord.http_status !== 200) {
      uit.push({
        ...basis,
        http_status: antwoord.http_status,
        bytes: antwoord.bytes ?? null,
        stand: HERCONTROLE.NIET_GEMETEN,
        waarom: `de bron gaf HTTP ${antwoord.http_status}; er is niets vergeleken.`,
      });
      continue;
    }
    const ontleed = ontleedToestanden(antwoord.body);
    const keuze = kiesOpenToestand(ontleed.toestanden);
    const gemeten = {
      ...basis,
      http_status: antwoord.http_status,
      bytes: antwoord.bytes ?? null,
      toestanden_in_bron: ontleed.totaal,
    };
    if (!keuze.ok) {
      uit.push({ ...gemeten, stand: HERCONTROLE.AFWIJKEND, waarom: keuze.waarom });
      continue;
    }
    const bron = keuze.toestand.startdatum;
    gemeten.bron_toestand = bron;
    gemeten.locatie_toestand = keuze.toestand.locatie_toestand;
    if (!r.vastgelegde_toestand) {
      uit.push({
        ...gemeten,
        stand: HERCONTROLE.AFWIJKEND,
        waarom: `het register legt voor ${r.regeling} geen toestandsdatum vast, dus er is niets te vergelijken met ${bron}.`,
      });
      continue;
    }
    if (bron === r.vastgelegde_toestand) {
      uit.push({
        ...gemeten,
        stand: HERCONTROLE.GELIJK,
        waarom: `de bron geeft toestand ${bron} als geldend, en dat is de toestand die het register vastlegt.`,
      });
      continue;
    }
    if (bron > r.vastgelegde_toestand) {
      uit.push({
        ...gemeten,
        stand: HERCONTROLE.NIEUWERE_TOESTAND,
        waarom:
          `de bron geeft toestand ${bron} als geldend; het register rust op ${r.vastgelegde_toestand}. `
          + `Lees ${r.verplichtingen.length} verplichting(en) terug in de nieuwe toestand: `
          + `${r.verplichtingen.join(', ')}. Een artikelnummer kan van inhoud veranderen zonder van `
          + 'nummer te veranderen, dus dit is mensenwerk.',
      });
      continue;
    }
    uit.push({
      ...gemeten,
      stand: HERCONTROLE.AFWIJKEND,
      waarom:
        `de bron geeft toestand ${bron} als geldend, maar het register rust op de LATERE toestand `
        + `${r.vastgelegde_toestand}. Dat kan niet uit een gewone wijziging volgen; kijk ernaar.`,
    });
  }
  return {
    peildatum_register: reg.opgesteld || null,
    versie: reg.versie || null,
    online,
    regelingen: uit,
    aantallen: Object.fromEntries(
      Object.values(HERCONTROLE).map((s) => [s, uit.filter((x) => x.stand === s).length]),
    ),
  };
}

/* ------------------------------------------------------------------- CLI */

function main() {
  const argv = process.argv.slice(2);
  const online = argv.includes('--online');
  return hercontroleer({ online }).then((u) => {
    console.log(`HERCONTROLE VERPLICHTINGENREGISTER — ${u.versie}, opgesteld ${u.peildatum_register}`);
    console.log(`STAND        = ${online ? 'ONLINE (read-only, één verzoek per regeling)' : 'DROOG (0 verzoeken)'}`);
    for (const r of u.regelingen) {
      console.log(`  ${r.stand.padEnd(18)} ${(r.afkorting || r.regeling || '?').padEnd(6)} ${r.bwb_id || '(geen BWB-id)'}`);
      console.log(`      vastgelegd ${r.vastgelegde_toestand || 'niet vastgelegd'}`
        + `  bron ${r.bron_toestand || 'niet gemeten'}`
        + `${r.toestanden_in_bron === null ? '' : `  toestanden in bron ${r.toestanden_in_bron}`}`);
      console.log(`      ${r.waarom}`);
    }
    for (const [s, n] of Object.entries(u.aantallen)) console.log(`${s.padEnd(18)} = ${n}`);
    console.log('GESCHREVEN   = NEE (dit script past het register niet aan)');
    const nieuw = u.aantallen[HERCONTROLE.NIEUWERE_TOESTAND];
    const afw = u.aantallen[HERCONTROLE.AFWIJKEND];
    console.log(`EINDOORDEEL  = ${nieuw || afw ? 'AANDACHT' : online ? 'PASS' : 'NIET GEMETEN'}`);
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => {
    console.error(`FOUT: ${e.message}`);
    process.exitCode = 1;
  });
}
