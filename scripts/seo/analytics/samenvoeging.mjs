#!/usr/bin/env node
/* ============================================================================
   DE SAMENVOEGING — PER LANDINGSPAGINA DE HELE KETEN, MET PER GETAL DE BRON
   ----------------------------------------------------------------------------
     node scripts/seo/analytics/samenvoeging.mjs --opslag <pad> \
          [--export <export.csv> ...] [--totaal <n>] [--json]

   Dit is waar §54 om vraagt: "van organisch bezoek tot gewonnen opdracht" op
   één regel per landingspagina. De regel draagt:

     vertoningen · klikken   uit een prestatie-export, ORGANISCH — of ONTBREEKT
     aanvragen               uit de rapportopslag
     leads                   uit de rapportopslag
     dossiers niveau 2 / 3   uit de rapportopslag, GEREKEND met stand()
     offerte-overdrachten    uit de rapportopslag — zie hieronder

   DE VERKEERSKOLOMMEN ZIJN ORGANISCH, EN DAT IS NU AFGEDWONGEN

   De kop van deze tabel belooft "VAN ORGANISCH BEZOEK TOT GEWONNEN OPDRACHT".
   GEMETEN BEVINDING op deze laag: die belofte werd niet nagekomen. De
   kanaalkolom werd in `prestatie-export.mjs` per rij gelezen en daarna
   weggegooid — `voegExportsSamen()` droeg het veld niet over — en de
   dubbeltelling binnen één export telde rijen OP zonder naar kanaal te kijken.
   Een GA4-export met een kanaaldimensie leverde dus betaald, direct en
   referral opgeteld onder een kop die organisch bezoek belooft.

   WAT ER NU GEBEURT. Elke verkeerskolom draagt de ORGANISCHE maat. Daarnaast
   staat per pagina `kanalen` met dezelfde maten per klasse, zodat niets wordt
   weggegooid. En de belangrijkste regel: is er ook maar één rij met een
   kanaalnaam die het register niet kent, dan draagt de verkeerskolom ONTBREEKT
   met die reden — want dan is organisch niet van de rest te scheiden en zou
   elk getal een aanname zijn.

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

   DE OFFERTE-OVERDRACHT IS WEL MEETBAAR GEWORDEN

   DE OUDE STAND: deze kolom droeg onvoorwaardelijk ONTBREEKT, met de reden dat
   `POST /niveaus/:id/offerte` de overdracht bouwt en niet bewaart. Die reden is
   in deze sessie nagemeten in de bron en ONWAAR geworden:
   `api/rapport/intern-niveaus.js:987-991` roept `bewaarDossier()` aan met
   `offerte_overdracht` en `offerte_overdrachten`, en de samenvatting draagt op
   :963 de `herkomst_url` van de aanvraag.

   De kolom is daarom een OPSLAGTELLING geworden: nul is hier een meetwaarde,
   want de opslag is volledig voor zichzelf. Naast die kolom blijft
   `offertevoorbereiding` staan: hoe vaak het gesprek op
   `OFFERTE_IN_VOORBEREIDING` is gezet volgens `dossier.historie`. Dat is een
   ANDER feit — de route verzet het gesprek niet — en de twee worden nooit
   opgeteld.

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
import { leesPrestatieExport, voegExportsSamen, KANAALKLASSE } from './prestatie-export.mjs';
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

/* DE VIERDE REDEN, en zij is de kern van de organische belofte. Een pagina met
   ook maar één rij in een onbekende kanaalgroep is niet in organisch en
   niet-organisch te splitsen; elk getal zou dan een aanname zijn over waar dat
   verkeer vandaan kwam. */
export const REDEN_KANAAL_ONBEKEND =
  'deze pagina draagt verkeer uit een kanaalgroep die het register niet kent, of uit een export '
  + 'zonder kanaalkolom. Organisch is daarmee niet van betaald, direct en referral te scheiden, en '
  + 'deze tabel kopt organisch bezoek. Doen: exporteer de kanaalgroepering mee, of vul '
  + 'ORGANISCHE_KANAALNAMEN of NIET_ORGANISCHE_KANAALNAMEN in prestatie-export.mjs aan met de ECHTE '
  + 'naam uit uw interface.';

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

    /* ======================================================================
       DE VERKEERSKANT — ORGANISCH, OF ONTBREEKT MET DE REDEN
       ----------------------------------------------------------------------
       VIER UITKOMSTEN PER MAAT, en ze zijn niet uitwisselbaar omdat elk de
       lezer naar een andere handeling stuurt:

         1 geen enkele bruikbare export     exporteer iets
         2 pagina staat in geen export      deze pagina had geen vertoningen in
                                            de periode, of de export is afgekapt
         3 de kolom bestaat niet            exporteer het andere tabblad
         4 het kanaal is niet te bepalen    exporteer de kanaalgroepering mee

       De vierde is nieuw en hij is de reden dat deze kop nu waar is. Een
       pagina met een onbekende kanaalgroep kan geen organisch getal dragen:
       alles wat er dan staat, is een aanname over waar dat verkeer vandaan
       kwam.

       EN EEN AFWEZIGE ORGANISCHE KLASSE IS GEEN ONTBREKENDE METING, zolang het
       kanaal van elke rij WEL bekend is. Staat een pagina met alleen betaalde
       rijen in de export, dan is organisch daar werkelijk nul gemeten — de rij
       van die pagina stond er, dus de nul komt uit een meting en niet uit een
       aanname. Zie code V05 in de verzinselpoort voor waarom die grens bij het
       bestaan van de rij ligt en niet bij de waarde nul.
       ====================================================================== */
    const bron = {};
    const waarom_ontbreekt = {};
    const verkeer = {};
    const klassen = e?.per_kanaalklasse || {};
    const organisch = klassen[KANAALKLASSE.ORGANISCH] || null;
    const kanaalOnbepaald = Boolean(klassen[KANAALKLASSE.ONBEKEND]);
    for (const maat of VERKEERSMATEN) {
      const inExport = Boolean(e) && e[maat] !== null && e[maat] !== undefined;
      if (!inExport) {
        verkeer[maat] = ONTBREEKT;
        if (!bruikbaar.length) waarom_ontbreekt[maat] = REDEN_GEEN_ENKELE_EXPORT;
        else if (!e) waarom_ontbreekt[maat] = REDEN_GEEN_EXPORT;
        else waarom_ontbreekt[maat] = REDEN_KOLOM_ONTBREEKT;
        continue;
      }
      if (kanaalOnbepaald) {
        verkeer[maat] = ONTBREEKT;
        waarom_ontbreekt[maat] = REDEN_KANAAL_ONBEKEND;
        continue;
      }
      /* `?? 0` MAG HIER, en alleen hier: we weten dat de rij van deze pagina in
         de export stond (`inExport`) en dat elk kanaal van die rijen bekend is
         (`!kanaalOnbepaald`). Er is dan geen organische rij, en dat betekent
         nul organisch verkeer — een meting en geen aanname. */
      verkeer[maat] = organisch?.[maat] ?? 0;
      bron[maat] = {
        bestand: e.bronbestanden.join(' + '),
        systeem: e.bronnen.join(' + '),
        label: exportSamen.telling_label,
        kanaalklasse: KANAALKLASSE.ORGANISCH,
        kanaalnamen: e.kanaalnamen,
        /* DE RIJ VAN DEZE PAGINA STOND WERKELIJK IN EEN EXPORT — dat is wat
           een nul in deze rij tot een meting maakt. De verzinselpoort test op
           precies dit veld; zie de toelichting bij code V05 daar voor waarom
           het niet op de waarde nul test. */
        rij_bestaat_in_export: true,
      };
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
    /* ======================================================================
       DE GEWONNEN OPDRACHT — HET LAATSTE FEIT VAN §54, APART VAN AFGEROND
       ----------------------------------------------------------------------
       GEMETEN GAT (G-231c2ac1). `afgeronde_gesprekken` stond hier als de
       dichtstbijzijnde kolom bij 'gewonnen opdracht', en dat was eerlijk
       benoemd en tegelijk het verkeerde getal: een gesprek dat netjes is
       dichtgezet zonder dat er iets is verkocht, is óók afgerond.

       DE SOM IS `null` ALS ER GEEN ENKEL BEDRAG IS VASTGELEGD, en nul alleen
       als er werkelijk nul gewonnen opdrachten in deze groep zitten. Die twee
       dingen verschillen: een nul in een omzetkolom leest als een meting.
       ====================================================================== */
    const gewonnenRij = rapportages.filter((r) => r.gewonnen);
    const metBedrag = gewonnenRij.filter((r) => Number.isFinite(r.gewonnen.opdrachtwaarde_excl));
    const gewonnenOpdrachten = gewonnenRij.length;
    const verlorenOpdrachten = rapportages.filter((r) => r.verloren).length;
    const opdrachtwaarde = metBedrag.length
      ? metBedrag.reduce((s, r) => s + r.gewonnen.opdrachtwaarde_excl, 0)
      : null;
    /* DE GEBOUWDE OVERDRACHTEN, uit meta.dossier.offerte_overdracht. Dit is een
       OPSLAGTELLING en dus mag nul: de opslag is volledig voor zichzelf. */
    const offerteOverdrachten = rapportages.filter((r) => r.offerte_overdracht).length;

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

      /* DE GEBOUWDE OFFERTE-OVERDRACHTEN. Een getal en geen ONTBREEKT: de route
         legt de overdracht vast (intern-niveaus.js:987-991), dus de opslag KAN
         deze vraag beantwoorden en een nul is hier een meetwaarde. */
      offerte_overdrachten: offerteOverdrachten,

      /* EEN ANDER FEIT, DUS EEN ANDERE KOLOM. Een verzet gesprek is geen
         gebouwde overdracht; wie ze optelt, rapporteert offertes dubbel. */
      offertevoorbereiding,
      afgeronde_gesprekken: afgerondeGesprekken,

      /* NOG EEN ANDER FEIT. `afgeronde_gesprekken` zegt dat een gesprek is
         dichtgezet; `gewonnen_opdrachten` zegt dat er is verkocht. Wie ze
         optelt of door elkaar haalt, overschat de gewonnen omzet. */
      gewonnen_opdrachten: gewonnenOpdrachten,
      verloren_opdrachten: verlorenOpdrachten,
      opdrachtwaarde_excl: opdrachtwaarde,
      gewonnen_zonder_waarde: gewonnenOpdrachten - metBedrag.length,

      /* WAT ER PER KANAALKLASSE IS GEMETEN. Niets wordt weggegooid: de
         verkeerskolommen hierboven zijn de ORGANISCHE maten, en hier staat
         dezelfde maat per klasse zodat betaald en onbekend verkeer zichtbaar
         blijven in plaats van stil mee te tellen. */
      /* MET HET BRONBESTAND IN ELKE KLASSE. De verkeerskolom kan ONTBREEKT
         dragen terwijl deze uitsplitsing wél getallen heeft — juist wanneer het
         kanaal niet te bepalen is. Dan staat er geen `bron[maat]`, en zonder een
         bronbestand hier zou een getal in deze uitsplitsing niet na te lopen
         zijn. De verzinselpoort eist dat met code V12. */
      kanalen: e
        ? Object.fromEntries(Object.entries(klassen).map(([klasse, maten]) => [
          klasse, { ...maten, bronbestand: e.bronbestanden.join(' + ') },
        ]))
        : null,
      kanaalnamen: e?.kanaalnamen || [],
      kanaal_onbepaald: kanaalOnbepaald,

      campagnes: [...new Set(rapportages.map((r) => r.campagne).filter(Boolean))],
      intenties: [...new Set(rapportages.map((r) => r.intentie).filter(Boolean))],
      rapport_ids: rapportages.map((r) => r.rapport_id),

      bron: {
        ...bron,
        aanvragen: opslagbron,
        leads: opslagbron,
        dossiers_niveau_2: { ...opslagbron, gerekend_met: 'scripts/rapport/niveaus.mjs stand().hoogste_niveau' },
        dossiers_niveau_3: { ...opslagbron, gerekend_met: 'scripts/rapport/niveaus.mjs stand().hoogste_niveau' },
        offerte_overdrachten: { ...opslagbron, gerekend_met: 'dossier.offerte_overdracht, vastgelegd door api/rapport/intern-niveaus.js:987-991' },
        offertevoorbereiding: { ...opslagbron, gerekend_met: 'dossier.historie[].naar === OFFERTE_IN_VOORBEREIDING' },
        afgeronde_gesprekken: { ...opslagbron, gerekend_met: 'dossier.historie[].naar === AFGEROND' },
        gewonnen_opdrachten: { ...opslagbron, gerekend_met: 'dossier.historie[].naar === GEWONNEN' },
        verloren_opdrachten: { ...opslagbron, gerekend_met: 'dossier.historie[].naar === VERLOREN' },
        opdrachtwaarde_excl: {
          ...opslagbron,
          gerekend_met: 'som van dossier.uitkomst.opdrachtwaarde_excl over de GEWONNEN dossiers; '
            + 'null zodra geen enkel gewonnen dossier een vastgelegd bedrag draagt',
        },
      },
      waarom_ontbreekt: {
        ...waarom_ontbreekt,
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
    ketenwaarschuwingen: keten.waarschuwingen,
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
    console.log('De verkeerskolommen dragen ORGANISCH verkeer. Staat er ONTBREEKT waar de pagina wél in');
    console.log('een export staat, lees dan de reden onder PER GETAL DE BRON: dan is het kanaal niet te');
    console.log('bepalen en zou elk getal een aanname zijn over waar dat verkeer vandaan kwam.');
    console.log(
      `${'landingspagina'.padEnd(34)}${'route'.padStart(9)}${'vertoning.'.padStart(11)}${'klikken'.padStart(10)}`
      + `${'aanvr.'.padStart(8)}${'leads'.padStart(7)}${'niv2'.padStart(6)}${'niv3'.padStart(6)}`
      + `${'overdr.'.padStart(9)}${'off.voorb.'.padStart(11)}`,
    );
    console.log('-'.repeat(110));
    for (const r of s.landingspaginas) {
      console.log(
        `${(r.landingspagina.replace('https://www.vibeenergy.nl', '') || '/').slice(0, 33).padEnd(34)}`
        + `${String(r.routestaat).slice(0, 8).padStart(9)}`
        + `${nf(r.vertoningen).slice(0, 10).padStart(11)}${nf(r.klikken).slice(0, 9).padStart(10)}`
        + `${String(r.aanvragen).padStart(8)}${String(r.leads).padStart(7)}`
        + `${String(r.dossiers_niveau_2).padStart(6)}${String(r.dossiers_niveau_3).padStart(6)}`
        + `${String(r.offerte_overdrachten).padStart(9)}${String(r.offertevoorbereiding).padStart(11)}`,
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
      if (r.kanaalnamen.length) console.log(`    kanaalgroepen          ${r.kanaalnamen.join(', ')}`);
      for (const [klasse, maten] of Object.entries(r.kanalen || {})) {
        const zichtbaar = Object.entries(maten)
          .filter(([k, v]) => k !== 'rij_aantal' && v !== null && v !== undefined)
          .map(([k, v]) => `${k} ${v}`);
        if (zichtbaar.length) console.log(`    ${`kanaal ${klasse}`.padEnd(22)} ${zichtbaar.join(' · ')}`);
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
    if (!s.ketenbreuken.length) {
      console.log('  GEEN. Deze lijst is geteld op de gelezen rapportages en niet aangenomen.');
    }
    for (const b of s.ketenbreuken) {
      console.log(`\n  schakel ${b.schakel}: ${b.naam}`);
      console.log(`    gevolg   ${b.gevolg}`);
      console.log(`    bewijs   ${b.bewijs}`);
    }
    for (const w of s.ketenwaarschuwingen) {
      console.log(`\n  WAARSCHUWING ${w.over}: ${w.naam}`);
      console.log(`    gevolg   ${w.gevolg}`);
      console.log(`    bewijs   ${w.bewijs}`);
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
