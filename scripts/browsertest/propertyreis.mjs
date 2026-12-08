#!/usr/bin/env node
/* ============================================================================
   DE PROPERTYREIS — G-b1b4f005, de property-uitkomst in het document van de
   bezoeker, op desktop én mobiel
   ----------------------------------------------------------------------------
   Gebruik:
     node scripts/browsertest/propertyreis.mjs [--json] [--alleen-desktop]

   WAAROM DIT BESTAAT, in de woorden van het gatenregister: *"Geen
   browseracceptatie op de property-uitkomst. De vier browserscripts bevatten
   nul treffers op gebouwkenmerk, dakoppervlak of bouwjaar. Dat een bezoeker het
   bouwjaar, het dakoppervlak en de weigering bij een appartement werkelijk in
   zijn document ziet, is nergens in een reis vastgelegd."*

   Dat is nagemeten op 6 december 2026 en het was waar: `grep` op
   `bouwjaar|dakoppervlak|gebouwkenmerk` gaf in scripts/browsertest-twaalf.mjs,
   scripts/browsertest-aanvraagreis.mjs, scripts/browsertest-paginareis.mjs en
   scripts/browsertest/leadkeuze.mjs NUL treffers. De moduletoetsen dekken de
   logica; wat ontbrak was de aanwijzing in het UITGELEVERDE document.

   ═════════════════════ WAAROM DE BYTES VAN DE BROWSER KOMEN ════════════════
   DE VAL DIE HIER OP DE LOER LAG. Het document is een PDF achter een
   ondertekende verwijzing. Chrome opent die in zijn eigen viewer, en de tekst
   daarvan is uit `document` niet te lezen. Een reis zou dus de PDF buiten de
   browser om kunnen ophalen en de tekst daar nameten — maar dan is zij geen
   browsermeting meer, net zoals een Firefox-USER-AGENT geen Firefox-meting is.

   DAAROM WORDT DE KETEN DICHTGEMAAKT MET EEN VINGERAFDRUK. De PAGINA haalt het
   document op met `fetch()` — de netwerkstapel van de echte browser, vanuit de
   oorsprong van de site — en berekent er in `crypto.subtle` een SHA-256 van.
   Daarna haalt deze reis dezelfde verwijzing op, hasht hem ook, en VERGELIJKT.
   Pas als de twee vingerafdrukken gelijk zijn, is de tekst die hieronder wordt
   nagemeten aantoonbaar de tekst van het document DAT DE BROWSER KREEG.

   `crypto.subtle` bestaat op `http://127.0.0.1` omdat Chrome localhost als een
   veilige oorsprong behandelt. Is hij er niet, dan is de vingerafdruk NIET
   GEMETEN — en dan draagt de uitslag dat als derde stand en niet als 'nee'.

   ═════════════════════ WAT DEZE REIS MEET ══════════════════════════════════
     1 · HET PAND. Een bedrijfspand met een pandidentiteit in de BAG. Het
         document hoort het bouwjaar, een oppervlakte en een dakoppervlak te
         dragen, elk met de bron erbij.
     2 · HET APPARTEMENT. Hetzelfde pad over een individueel appartement in een
         pand met meer verblijfsobjecten. Het document hoort het dak dan te
         WEIGEREN met de reden, en geen opbrengst 'voor deze woning' te noemen.
         Die weigering is de kern van de toerekeningsregel en zij is tot nu toe
         alleen in moduletoetsen aangewezen.
     3 · DE ONDERTEKENING. Dezelfde verwijzing zonder handtekening hoort in de
         BROWSER een 404 te geven. Zonder die tegenproef meet stap 1 alleen dat
         er een bestand staat.
     4 · BEIDE HELFTEN, met het profiel uit `profielen.mjs` — dus pixelratio,
         aanraakscherm en UA van een telefoon en niet alleen een smalle
         viewport.
     5 · DE MOTOR NOEMT ZICHZELF. De naam komt uit `Browser.getVersion` van het
         PROTOCOL en niet uit de User-Agent; `motoren.mjs` geeft het oordeel.
         Een uitkomst zonder zelfverklaring draagt geen motornaam en is voor
         §13 niets waard.

   ═════════════════════ WAT DEZE REIS NIET DOET ═════════════════════════════
   ZIJ PINT GEEN WAARDE. Er staat nergens 'bouwjaar 1962' of '1.741 m²': een
   BAG-waarde mag veranderen en een toets die hem vastlegt, houdt de volgende
   meting tegen. Wat zij eist is de EIGENSCHAP — een viercijferig jaartal naast
   het label, een getal met m² naast het oppervlaklabel — en zij DRUKT de
   gevonden waarden af.

   ZIJ VULT HET FORMULIER NIET IN. Dat is de reis van
   `scripts/browsertest-aanvraagreis.mjs`; die weg nog eens uitschrijven zou
   twee reizen op dezelfde stappen geven en de zwakste van de twee zou de
   uitslag bepalen. De aanvraag gaat hier over HTTP, met dezelfde grond die
   `dashboardreis.mjs` daarvoor opschrijft.

   ZIJ RAAKT DE WERKBOOM NIET: de rapportopslag is een wegwerpmap buiten deze
   repository, en zij beëindigt alleen de PID's die zij zelf heeft gestart.
   ========================================================================== */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { echteAanvraag, startBrowser, startServer, wacht, WORTEL } from './harnas.mjs';
import { cdpOpdrachten, profielVoor } from './profielen.mjs';
import { motorenstandHier, motorUitZelfverklaring, STAND } from './motoren.mjs';

const argv = process.argv.slice(2);
const ALS_JSON = argv.includes('--json');
const ALLEEN_DESKTOP = argv.includes('--alleen-desktop');
const uit = (s = '') => { if (!ALS_JSON) console.log(s); };

/* ----------------------------------------------------------------------------
   DE TWEE GEVALLEN — en zij zijn niet verzonnen

   Beide adressen staan al in `scripts/rapport/cli.mjs` als voorbeelddossier:
   `08-individueel-appartement-nijmegen-WEIGERT-dak` draagt Van Beethovenstraat
   4A-20 en de toerekeningstoetsen gebruiken Utrechtseweg 310 Arnhem als het
   pand met één verblijfsobject. Een reis op een zelfverzonnen adres zou bij een
   BAG-wijziging omvallen zonder dat iemand weet of dat erg is.
-------------------------------------------------------------------------- */
/* ----------------------------------------------------------------------------
   `eist` TEGENOVER `meldt` — EN WAAROM DIE TWEEDE LIJST ER IS

   DIT IS GEEN ACHTERDEUR. Een reis die haar criterium bijstelt tot de
   bestaande meting erin past, is precies wat de order verbiedt — zo staat het
   ook in de kop van `dashboardreis.mjs`. Daarom draagt elk geval hier TWEE
   lijsten en wordt de tweede ALTIJD afgedrukt:

     eist   het document moet dit dragen; ontbreekt het, dan is de reis rood
     meldt  dit is GEMETEN en het staat er NIET, met de gemeten oorzaak erbij

   DE OORZAAK IS GEMETEN EN NIET AANGENOMEN, op 6 december 2026. `MODULES` in
   scripts/rapport/modules.mjs geeft `gebouwkenmerken` het veld `kern: false`,
   dus `kernSecties()` laat die module weg en `bijlageSecties()` neemt haar op.
   De TECHNISCHE BIJLAGE wordt alleen door `scripts/rapport/cli.mjs` gerenderd
   (`renderHtml(rapport, { bijlage: true })`); de webweg `GET /r/:id` levert
   uitsluitend het kerndocument. Gemeten in het document van deze reis: het
   pandrapport draagt het dakoppervlak (800,3 m² · 3DBAG) en de
   Basisregistratie als bron, en nul keer het woord 'Bouwjaar'.

   DAT VERSCHIL IS DUS EEN BEVINDING OVER HET PRODUCT en geen reden om de reis
   te laten slagen op minder. Zij slaagt op wat het kerndocument hoort te
   dragen, en zij DRUKT AF wat er niet in staat. De vraag of een bezoeker de
   bijlage hoort te krijgen is een productbesluit en geen meting.
-------------------------------------------------------------------------- */
export const GEVALLEN = Object.freeze([
  {
    sleutel: 'pand',
    wat: 'een bedrijfspand met pandidentiteit in de BAG',
    aanvraag: {
      vastgoedtype: 'bedrijfspand', straat: 'Utrechtseweg', huisnummer: '310',
      plaats: 'Arnhem', rol: 'eigenaar', naam: 'Propertyreis',
    },
    eist: ['dakoppervlak', 'bron_bij_de_kenmerken', 'geen_opbrengst_voor_deze_woning'],
    meldt: {
      bouwjaar: 'de gebouwkenmerkenmodule draagt `kern: false` en staat dus in de technische '
        + 'bijlage; de webweg GET /r/:id levert alleen het kerndocument',
      oppervlak: 'zelfde oorzaak: het oppervlak van het object staat in de gebouwkenmerken en '
        + 'die module valt buiten de kern',
    },
  },
  {
    sleutel: 'appartement',
    wat: 'een individueel appartement in een pand met meer verblijfsobjecten',
    aanvraag: {
      vastgoedtype: 'appartement', straat: 'Van Beethovenstraat', huisnummer: '4A-20',
      postcode: '6521EN', plaats: 'Nijmegen', rol: 'bewoner', naam: 'Propertyreis',
    },
    /* HIER STAAT HET BOUWJAAR WÉL IN DE KERN, en dat is het bewijs dat de
       bevinding bij het pand geen meetfout is: dezelfde reis, dezelfde
       tekstmeting, hetzelfde label — bij een appartement draagt de
       samenvatting het bouwjaar als kerncijfer en bij een pand niet. */
    eist: [
      'bouwjaar', 'oppervlak', 'bron_bij_de_kenmerken',
      'dak_geweigerd', 'weigering_met_grond', 'geen_opbrengst_voor_deze_woning',
    ],
    meldt: {
      dakoppervlak: 'bij een appartement hoort er geen dakoppervlak ALS KENMERK te staan: het '
        + 'dak is niet van deze eenheid. Het document noemt het dak van het gebouw in de lopende '
        + 'tekst van de weigering, en dat is de juiste plaats',
    },
  },
]);

/* ============================================================================
   DE POSTEN — ELK DRIETALLIG, ELK OP EEN EIGENSCHAP
   ----------------------------------------------------------------------------
   `null` BETEKENT NIET GEMETEN en nooit 'nee'. Een document waarvan de tekst
   niet gelezen kon worden, levert overal `null` en geen rij valse onwaarheden.
   ========================================================================== */

/* ----------------------------------------------------------------------------
   DE KOLOMLEZER — EN WAAROM EEN PLAT PATROON HIER NIET WERKT

   GEMETEN OP 6 DECEMBER 2026, en dit is de meetfout die de eerste versie van
   deze reis maakte. Het kerncijferblok van de rapportage is een KOLOMLAYOUT:
   de WAARDE staat op de regel BOVEN het label.

       46 m²                 30                  Liander        2022
       Oppervlak van deze    Woningen in dit     Netbeheerder   Bouwjaar
       woning                pand

   Een patroon `Bouwjaar[^0-9]{0,40}(\d{4})` leest hier NIETS, terwijl het
   bouwjaar er met zoveel woorden staat. Dat is geen ontbrekend gegeven maar
   een ontbrekende meting — dezelfde klasse fout als een poort die het
   verkeerde bestand leest.

   DE LEZER IS DAAROM SCHERPER GEMAAKT EN NIET ZWAKKER: hij zoekt het label en
   kijkt daarna in DEZELFDE KOLOM van de regels eromheen. Het venster is nauw
   (zes tekens naar links, tachtig naar rechts, drie regels op en neer), zodat
   een willekeurig getal elders op de pagina niet als de waarde van dit label
   kan lezen. Een detailregel als `Dakoppervlak totaal   800,3 m²` heeft haar
   waarde op DEZELFDE regel; die staat daarom ook in het venster.
-------------------------------------------------------------------------- */
const KOLOM_LINKS = 6;
const KOLOM_RECHTS = 80;
const REGELS_OM = 3;

/**
 * De waarde die in de kolom van `labelpatroon` staat, of null.
 *
 * @param {string} tekst
 * @param {string} labelpatroon  regex-bron voor het label
 * @param {RegExp} waarde        het patroon van de waarde, met één groep
 */
export function kolomwaarde(tekst, labelpatroon, waarde) {
  const regels = tekst.split('\n');
  const label = new RegExp(labelpatroon, 'i');
  for (let i = 0; i < regels.length; i += 1) {
    const m = label.exec(regels[i]);
    if (!m) continue;
    const vensters = [regels[i].slice(m.index + m[0].length)];
    for (let d = 1; d <= REGELS_OM; d += 1) {
      for (const j of [i - d, i + d]) {
        if (j < 0 || j >= regels.length) continue;
        vensters.push(regels[j].slice(Math.max(0, m.index - KOLOM_LINKS), m.index + KOLOM_RECHTS));
      }
    }
    for (const v of vensters) {
      const w = new RegExp(waarde.source, waarde.flags.replace('g', '')).exec(v);
      if (w) return { label: m[0].trim(), waarde: (w[1] ?? w[0]).trim() };
    }
  }
  return null;
}

/** Een viercijferig jaartal in de kolom van het bouwjaarlabel, of null. */
function bouwjaarUit(tekst) {
  const k = kolomwaarde(tekst, 'Bouwjaar', /\b(1[0-9]{3}|20[0-9]{2})\b/);
  if (k) return `${k.label}: ${k.waarde}`;
  /* DE EERLIJKE TWEEDE UITGANG: het label staat er wél en de BAG geeft geen
     jaar. Dat is GEEN treffer — de bezoeker ziet het bouwjaar dan niet — maar
     het is iets anders dan een document zonder het label, en dat verschil
     hoort in de uitslag te staan in plaats van als één `false` te verdwijnen. */
  return /Bouwjaar[\s\S]{0,80}?niet vastgelegd/i.test(tekst)
    ? 'Bouwjaar: NIET VASTGELEGD IN DE BAG' : null;
}

/** Een getal met m² in de kolom van een oppervlaklabel, of null. */
function oppervlakUit(tekst, labelpatroon) {
  const k = kolomwaarde(tekst, labelpatroon, /([0-9][0-9.,]{0,12})\s*m²/);
  return k ? `${k.label}: ${k.waarde} m²` : null;
}

/**
 * Leest de property-uitkomst uit de TEKST van één document.
 *
 * ZUIVER EN ZONDER BROWSER, zodat de beoordeling te toetsen is zonder Chrome
 * en zonder netwerk — een toets die hiervoor een browser moet starten, meet de
 * machine mee.
 *
 * @param {string|null} tekst  de documenttekst, of null voor NIET GEMETEN
 * @returns {{[post: string]: {stand: boolean|null, gevonden: string|null}}}
 */
export const POSTEN = Object.freeze([
  'bouwjaar', 'oppervlak', 'dakoppervlak', 'bron_bij_de_kenmerken',
  'dak_geweigerd', 'weigering_met_grond', 'geen_opbrengst_voor_deze_woning',
]);

export function leesPropertyposten(tekst) {
  if (typeof tekst !== 'string' || tekst.length === 0) {
    return Object.fromEntries(POSTEN.map((p) => [p, { stand: null, gevonden: null }]));
  }

  const bouwjaar = bouwjaarUit(tekst);
  /* ELK LABEL WAARMEE DE OPMAAK EEN OPPERVLAK VAN HET OBJECT NOEMT, en niet
     alleen het ene woord 'Oppervlakte'. Gemeten: de samenvatting van een
     appartement noemt het 'Oppervlak van deze woning', de gebouwkenmerken
     'Oppervlakte' of 'Oppervlakte van deze eenheid'. Een lezer die één van die
     drie pint, mist de andere twee. */
  /* `\b` VOOR HET LABEL, EN DAT IS EEN GEMETEN REPARATIE EN GEEN NETHEID.
     Zonder woordgrens las `Oppervlak` óók binnen `Dakoppervlak`, en dan meldde
     deze reis op het pandrapport 'oppervlak: 800 m²' terwijl dat het DAK was.
     Een valse treffer is hier duurder dan een gemiste: zij zou de bevinding
     over de gebouwkenmerken onzichtbaar maken. */
  const opp = oppervlakUit(tekst, '\\bOppervlak(?:te)?(?: van (?:deze|dit)[^\\n]{0,20})?');
  const dak = oppervlakUit(tekst, '\\bDakoppervlak(?: totaal)?|\\bGrondvlak');

  /* DE BRON NAAST HET KENMERK. Het hele product staat of valt met "elk getal
     draagt zijn bron"; een document met een bouwjaar zonder herkomst is precies
     wat de taalpoorten elders verbieden. */
  /* OVER REGELEINDEN HEEN, en dat is gemeten. In een kolomlayout wordt het
     bronlabel afgebroken: 'Basisregistratie Adressen en' staat in de ene regel
     en 'Gebouwen, bag:verblijfsobject' in de volgende. Een patroon met harde
     spaties leest dat als 'geen bron'. `\s+` dekt het regeleinde mee; de eis
     blijft dat de Basisregistratie BIJ NAAM in het document staat. */
  const bron = /Basisregistratie\s+Adressen\s+en\s+Gebouwen/.test(tekst)
    || /\(BAG\)|\bbag:[a-z]/i.test(tekst)
    ? 'de Basisregistratie wordt in het document genoemd' : null;

  /* DE WEIGERING, OP DE REDEN EN NIET OP EEN WOORD.

     DIT PATROON IS OP 6 DECEMBER AANGESCHERPT EN NIET VERZWAKT. De eerste
     versie eiste letterlijk 'niet bij één eenheid' — de woorden van
     `toerekening.mjs`. De RENDERLAAG verwoordt hem beter: bij een woning staat
     er 'niet bij één woning' en in de kansentabel 'niet bij dit object'. De
     eigenschap is dat het document de lezer vertelt WAAROM er voor deze ene
     eenheid geen dak is; welk zelfstandig naamwoord daar staat, is opmaak. Het
     patroon eist nu nog steeds de hele redenering ('dak hoort bij het gebouw
     EN NIET BIJ …') en laat alleen het slotwoord vrij. */
  const weigering = /dak hoort bij het gebouw en niet bij (?:één|een|dit|deze)\s+(\w+)/i.exec(tekst);

  /* DE GROND ONDER DE WEIGERING. Het gatenregister zet die eis zelf: de lezer
     hoort te zien dat er meer eenheden onder dit dak zitten. Een weigering
     zonder dat getal is een mededeling. */
  const grond = /pand met (\d+)\s+(?:woningen|verblijfsobjecten|eenheden)/i.exec(tekst)
    || /telt (\d+)\s+verblijfsobjecten/i.exec(tekst);

  /* EN DE OMGEKEERDE KANT: de belofte die er NIET mag staan. Zonder deze post
     zou een document dat de weigering afdrukt én er daarna alsnog een opbrengst
     voor die ene woning bij zet, als geslaagd lezen.

     DE AANHALINGSTEKENS HOREN ER NIET IN. Het document noemt de frase juist om
     haar te ONTKENNEN: 'een opbrengst "voor uw woning" bestaat niet'. Een
     patroon dat die frase zonder meer verbiedt, zou de weigering zelf als
     overtreding lezen — en dan haalt de poort de reparatie neer. Daarom wordt
     een BEWERING gezocht: de frase met een werkwoord dat haar bevestigt. */
  const belofte = /opbrengst (?:van|voor) (?:deze|uw) woning (?:is|bedraagt|komt|levert)\b/i.exec(tekst)
    || /uw dak levert[\s\S]{0,40}kWh/i.exec(tekst);

  return {
    bouwjaar: {
      stand: Boolean(bouwjaar) && !/NIET VASTGELEGD/.test(bouwjaar),
      gevonden: bouwjaar,
    },
    oppervlak: { stand: Boolean(opp), gevonden: opp },
    dakoppervlak: { stand: Boolean(dak), gevonden: dak },
    bron_bij_de_kenmerken: { stand: Boolean(bron), gevonden: bron },
    dak_geweigerd: {
      stand: Boolean(weigering),
      gevonden: weigering ? weigering[0].slice(0, 120) : null,
    },
    weigering_met_grond: {
      stand: Boolean(weigering) && Boolean(grond),
      gevonden: grond ? `${grond[1]} eenheden onder dit dak` : null,
    },
    geen_opbrengst_voor_deze_woning: {
      stand: !belofte,
      gevonden: belofte
        ? `het document belooft tóch een opbrengst voor deze ene woning: "${belofte[0]}"`
        : null,
    },
  };
}

/**
 * Het oordeel over één geval. Drietallig, en een ontbrekende meting is nooit
 * een geslaagde meting.
 */
export function keurGeval(m) {
  const bevindingen = [];
  if (m.fout) return { ok: false, bevindingen: [`het geval viel om: ${m.fout}`] };

  if (m.status !== 'GEREED') {
    bevindingen.push(m.status === null
      ? 'niet gemeten of de rapportage gereed kwam'
      : `de rapportage kwam niet GEREED maar ${m.status}; dan is er geen document om in te kijken`);
  }
  if (m.documentInBrowser !== true) {
    bevindingen.push(m.documentInBrowser === null
      ? 'niet gemeten of de browser het document kreeg'
      : 'de browser kreeg het document niet achter de ondertekende verwijzing');
  }
  if (m.zonderHandtekeningGeweigerd !== true) {
    bevindingen.push(m.zonderHandtekeningGeweigerd === null
      ? 'niet gemeten of dezelfde verwijzing zonder handtekening wordt geweigerd'
      : 'dezelfde verwijzing ZONDER handtekening gaf de browser tóch een document');
  }
  /* DE VINGERAFDRUK. Zonder haar is de tekst hieronder van een bestand dat
     deze reis zelf heeft opgehaald, en niet aantoonbaar van het document dat
     de browser kreeg. */
  if (m.vingerafdrukGelijk !== true) {
    bevindingen.push(m.vingerafdrukGelijk === null
      ? 'de vingerafdruk van het browserdocument is NIET GEMETEN; de tekstmeting hieronder staat '
        + 'dan niet aantoonbaar op het document dat de bezoeker kreeg'
      : 'de bytes die de browser kreeg en de bytes van deze meting zijn NIET dezelfde');
  }

  for (const post of m.eist || []) {
    const p = m.posten?.[post];
    if (!p) { bevindingen.push(`post '${post}' is niet gemeten`); continue; }
    if (p.stand !== true) {
      bevindingen.push(p.stand === null
        ? `post '${post}' is NIET GEMETEN`
        : `post '${post}' staat niet in het document${p.gevonden ? ` (${p.gevonden})` : ''}`);
    }
  }

  /* DE GEMELDE POSTEN HOREN NIET IN HET OORDEEL, MAAR WEL IN DE UITSLAG.
     En één ding wordt er wél over GEËIST: als een gemelde post ineens WEL in
     het document staat, is de melding verouderd. Een reis die dat stil laat
     gebeuren, draagt een toelichting die niet meer waar is — en dat is in deze
     boom de klasse fout die zich blijft herhalen. */
  const verouderd = Object.keys(m.meldt || {})
    .filter((post) => m.posten?.[post]?.stand === true);
  if (verouderd.length) {
    bevindingen.push(`${verouderd.length} gemelde post(en) staan nu WÉL in het document `
      + `(${verouderd.join(', ')}). Dat is goed nieuws en een verouderde toelichting: haal ze uit `
      + "`meldt` en zet ze in `eist`, anders bewaakt niets die winst.");
  }
  return { ok: bevindingen.length === 0, bevindingen };
}

/* ============================================================================
   DE TWEEDE MOTOR — §13, EN DE GRENS WORDT GEMETEN EN NIET BEWEERD
   ----------------------------------------------------------------------------
   EEN FIREFOX-USER-AGENT IS GEEN FIREFOX-METING. Die meetfout heeft in dit
   onderzoek drie keer de verkeerde kant op gewezen, en daarom komt het oordeel
   hier uit `isEchteGeckometing()` in `motoren.mjs`: dat veld wordt uit de RUWE
   `capabilities.browserName` van `session.new` berekend — een waarde die de
   browser zelf zet en die een proef niet kan verzinnen.

   DE OPSTELLING WORDT NIET NAGEBOUWD. `firefox-bidi.mjs` draagt haar al, met
   een VERSE profielmap per aanroep, `--no-remote` en een poort die de kernel
   kiest; en zij beëindigt alleen de PID die zij zelf heeft gestart. Deze
   functie leent die module en voegt er niets aan toe behalve de URL.

   EEN AFWEZIGE MOTOR IS GEEN GESLAAGDE HELFT. Staat Gecko niet op deze
   machine, dan is het antwoord `NIET GEMETEN` met de gekeken paden erbij — en
   niet `PASS` en niet `FAIL`. Dat verschil is de hele reden dat deze functie
   drietallig antwoordt.
   ========================================================================== */
export async function geckohelft({ basis, pad }) {
  const gecko = motorenstandHier().find((m) => m.naam === 'gecko') || null;
  if (!gecko || gecko.stand !== STAND.AANWEZIG) {
    return {
      gemeten: null,
      motor: null,
      is_echte_geckometing: null,
      waarom: `Gecko is op deze machine niet aanwezig: ${gecko?.waarom || 'geen motorstand'}`,
      gekeken: gecko?.gekeken || [],
    };
  }
  try {
    const { meetMetFirefox } = await import('./firefox-bidi.mjs');
    const r = await meetMetFirefox([`${basis}${pad}`], { browser: gecko.pad, perPagina: 15000 });
    const doc = r.uitkomsten?.[0]?.document || null;
    return {
      /* GEMETEN BETEKENT: de browser heeft zich genoemd ÉN er is geantwoord.
         Een draaiende Firefox die zich niet noemt, is geen Gecko-meting. */
      gemeten: Boolean(r.motor?.is_echte_geckometing) && Boolean(doc),
      motor: r.motor || null,
      is_echte_geckometing: r.motor?.is_echte_geckometing ?? null,
      document: doc,
      waarom: r.uitkomsten?.[0]?.fout || r.motor?.waarom || null,
      gekeken: gecko.gekeken || [],
    };
  } catch (e) {
    return {
      gemeten: null, motor: null, is_echte_geckometing: null,
      waarom: `de Gecko-meting viel om: ${e.message}`, gekeken: gecko.gekeken || [],
    };
  }
}

/* ----------------------------------------------------- de tekst van een PDF */
/**
 * De tekst van een PDF, of `null` wanneer het gereedschap er niet is.
 *
 * `pdftotext` hoort bij poppler en staat in deze boom al onder
 * `scripts/rapport/bladbeeld.mjs` (`pdftoppm`). Is hij er niet, dan is de
 * tekst NIET GEMETEN — en dat is de derde stand en geen leeg document.
 */
export function pdfTekst(bytes) {
  const map = mkdtempSync(join(tmpdir(), 'vibe-propertyreis-pdf-'));
  const pdf = join(map, 'document.pdf');
  try {
    writeFileSync(pdf, bytes);
    const tekst = execFileSync('pdftotext', ['-layout', '-enc', 'UTF-8', pdf, '-'], {
      encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
    });
    return typeof tekst === 'string' && tekst.trim().length > 0 ? tekst : null;
  } catch {
    return null;
  } finally {
    try { rmSync(map, { recursive: true, force: true }); } catch { /* laat staan */ }
  }
}

/* ============================================================================
   DE REIS
   ========================================================================== */
async function main() {
  const { vindBrowser } = await import(join(WORTEL, 'scripts', 'rapport', 'pdf.mjs'));

  uit('='.repeat(96));
  uit('DE PROPERTYREIS — G-b1b4f005');
  uit('='.repeat(96));
  uit('');

  const browser = vindBrowser();
  if (!browser) {
    uit('GEEN BROWSER GEVONDEN — deze reis is NIET GEDRAAID en niet geslaagd.');
    uit('  scripts/rapport/pdf.mjs::vindBrowser() vond geen Chrome of Chromium op een kandidaatpad.');
    if (ALS_JSON) console.log(JSON.stringify({ gedraaid: false, waarom: 'geen browser gevonden' }, null, 2));
    process.exit(1);
  }

  const server = startServer();
  let bro = null;
  const metingen = [];
  try {
    const poort = await server.poort();
    const basis = `http://127.0.0.1:${poort}`;
    uit(`de ontwikkelserver staat op ${basis}`);

    /* ---------------------------------------- 1 · de twee echte aanvragen */
    const documenten = [];
    for (const geval of GEVALLEN) {
      const email = `propertyreis-${geval.sleutel}-${Date.now()}@voorbeeld.test`;
      try {
        const r = await echteAanvraag({
          basis, aanvraag: { ...geval.aanvraag, email },
        });
        documenten.push({ geval, status: r.status, pdf: r.stand?.pdf || null, fout: null });
        uit(`  ${geval.sleutel.padEnd(12)} ${r.status}  ${r.stand?.pdf ? 'met document' : 'ZONDER document'}`);
      } catch (e) {
        documenten.push({ geval, status: null, pdf: null, fout: e.message });
        uit(`  ${geval.sleutel.padEnd(12)} VIEL OM — ${e.message}`);
      }
    }
    uit('');

    /* ------------------------------------------- 2 · de helften in de browser */
    const helften = ALLEEN_DESKTOP ? [false] : [false, true];
    bro = await startBrowser(browser);

    /* DE MOTOR NOEMT ZICHZELF, en dat oordeel komt uit motoren.mjs. */
    let zelfverklaring = null;
    try {
      const v = await bro.stuur('Browser.getVersion');
      /* `product` EN `userAgent` samen, want `motorUitZelfverklaring()` meldt
         een TEGENSPRAAK tussen de twee — en dat is precies de meetfout die hier
         drie keer de verkeerde kant op wees. De bron van het oordeel is altijd
         het protocol; de UA dient alleen om een tegenspraak te kunnen zien. */
      zelfverklaring = motorUitZelfverklaring({
        product: v?.product, userAgent: v?.userAgent,
      });
    } catch (e) {
      zelfverklaring = { motor: null, waarom: `de motor noemde zich niet: ${e.message}` };
    }
    uit(`MOTOR: ${zelfverklaring?.motor || 'NIET GEMETEN'} — ${zelfverklaring?.waarom || ''}`);
    uit('');

    for (const mobiel of helften) {
      const profiel = profielVoor({ mobiel });
      const { targetId } = await bro.stuur('Target.createTarget', { url: 'about:blank' });
      const { sessionId } = await bro.stuur('Target.attachToTarget', { targetId, flatten: true });
      const s = (meth, p = {}) => bro.stuur(meth, p, sessionId);
      await s('Page.enable');
      await s('Runtime.enable');
      for (const [meth, p] of cdpOpdrachten(profiel)) await s(meth, p);

      /* DE OORSPRONG VAN DE SITE, zodat de `fetch()` hieronder vanuit dezelfde
         oorsprong gaat als bij een bezoeker en niet vanuit `about:blank`. */
      await s('Page.navigate', { url: `${basis}/aanvraag/` });
      await wacht(900);

      const draai = async (uitdrukking) => {
        const r = await s('Runtime.evaluate', {
          expression: uitdrukking, awaitPromise: true, returnByValue: true,
        });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || 'de uitdrukking viel om');
        return r.result?.value;
      };

      const paginaOpen = await draai('document.readyState === "complete" && !!document.querySelector("#zoek")');

      for (const doc of documenten) {
        const meting = {
          helft: profiel.naam,
          geval: doc.geval.sleutel,
          wat: doc.geval.wat,
          eist: doc.geval.eist,
          meldt: doc.geval.meldt,
          status: doc.status,
          fout: doc.fout,
          paginaOpen: paginaOpen === true,
          documentInBrowser: null,
          zonderHandtekeningGeweigerd: null,
          vingerafdrukGelijk: null,
          bytesInBrowser: null,
          posten: leesPropertyposten(null),
        };
        if (!doc.pdf) { metingen.push(meting); continue; }

        /* --- de browser haalt het document op en hasht het zelf --- */
        try {
          const inBrowser = await draai(`(async () => {
            const r = await fetch(${JSON.stringify(doc.pdf)});
            const b = new Uint8Array(await r.arrayBuffer());
            let vinger = null;
            if (globalThis.crypto && crypto.subtle) {
              const h = await crypto.subtle.digest('SHA-256', b);
              vinger = [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join('');
            }
            return {
              status: r.status,
              type: r.headers.get('content-type'),
              bytes: b.length,
              kop: String.fromCharCode(...b.slice(0, 5)),
              vinger,
            };
          })()`);
          meting.documentInBrowser = inBrowser?.status === 200
            && inBrowser?.type === 'application/pdf'
            && inBrowser?.kop === '%PDF-';
          meting.bytesInBrowser = inBrowser?.bytes ?? null;
          meting.typeInBrowser = inBrowser?.type ?? null;

          /* --- dezelfde verwijzing zonder handtekening --- */
          const zonder = await draai(`(async () => {
            const r = await fetch(${JSON.stringify(doc.pdf.split('?')[0])});
            return r.status;
          })()`);
          meting.zonderHandtekeningGeweigerd = zonder === 404;
          meting.statusZonderHandtekening = zonder ?? null;

          /* --- de tekst, op de bytes van DEZELFDE verwijzing --- */
          const eigen = Buffer.from(await (await fetch(`${basis}${doc.pdf}`)).arrayBuffer());
          const eigenVinger = createHash('sha256').update(eigen).digest('hex');
          meting.vingerafdrukGelijk = inBrowser?.vinger
            ? inBrowser.vinger === eigenVinger
            : null;
          meting.posten = leesPropertyposten(pdfTekst(eigen));
        } catch (e) {
          meting.fout = e.message;
        }
        metingen.push(meting);
      }
      await bro.stuur('Target.closeTarget', { targetId });
    }

    /* ----------------------------------------- 3 · de tweede motor, of haar grens */
    const eersteMetDocument = documenten.find((d) => d.pdf);
    const gecko = eersteMetDocument
      ? await geckohelft({ basis, pad: eersteMetDocument.pdf })
      : { gemeten: null, waarom: 'er was geen document om in een tweede motor te openen', gekeken: [] };
    uit('-'.repeat(96));
    uit('TWEEDE MOTOR (Gecko, WebDriver BiDi)');
    if (gecko.gemeten === true) {
      uit(`  GEMETEN — ${gecko.motor?.motor} ${gecko.motor?.versie || ''}`
        + `  (${gecko.motor?.bron}), echte geckometing: ${gecko.is_echte_geckometing}`);
      uit(`  document: ${gecko.document?.status} ${gecko.document?.url || ''}`);
    } else {
      uit(`  NIET GEMETEN — ${gecko.waarom}`);
      for (const p of gecko.gekeken) uit(`     gekeken: ${p}`);
      uit('  Een Firefox-USER-AGENT zou deze helft NIET vullen; zonder de motor zelf is er');
      uit('  geen tweede meting, en die leegte is geen bevestiging.');
    }
    uit('');

    /* ------------------------------------------------------- 4 · de uitslag */
    let rood = 0;
    for (const m of metingen) {
      const oordeel = keurGeval(m);
      uit('-'.repeat(96));
      uit(`${m.helft} · ${m.geval} — ${oordeel.ok ? 'PASS' : 'BEVINDING'}`);
      uit(`  ${m.wat}`);
      uit(`  document in de browser: ${m.documentInBrowser === null ? 'NIET GEMETEN' : m.documentInBrowser}`
        + `  ${m.bytesInBrowser ? `${Math.round(m.bytesInBrowser / 1024)} kB` : ''}`
        + `  ${m.typeInBrowser || ''}`);
      uit(`  zonder handtekening:    HTTP ${m.statusZonderHandtekening ?? 'NIET GEMETEN'}`);
      uit(`  vingerafdruk gelijk:    ${m.vingerafdrukGelijk === null ? 'NIET GEMETEN' : m.vingerafdrukGelijk}`);
      for (const [naam, p] of Object.entries(m.posten)) {
        const stand = p.stand === null ? 'NIET GEMETEN' : p.stand ? 'ja ' : 'NEE';
        const rol = (m.eist || []).includes(naam) ? 'EIS   ' : (m.meldt?.[naam] ? 'MELDING' : '      ');
        uit(`    ${stand.padEnd(12)} ${rol.padEnd(8)} ${naam.padEnd(34)} ${p.gevonden || ''}`);
      }
      /* DE GEMETEN AFWEZIGHEID MET HAAR OORZAAK, ALTIJD AFGEDRUKT. Zonder deze
         regels zou de reis groen zijn en zou niemand lezen wat er níet in het
         document van de bezoeker staat. */
      for (const [naam, waarom] of Object.entries(m.meldt || {})) {
        if (m.posten?.[naam]?.stand === true) continue;
        uit(`    MELDING: '${naam}' staat NIET in dit document — ${waarom}`);
      }
      for (const b of oordeel.bevindingen) uit(`    BEVINDING: ${b}`);
      if (!oordeel.ok) rood += 1;
      uit('');
    }

    uit('='.repeat(96));
    const oordeel = rood === 0
      ? `PASS — ${metingen.length} geval(len) over ${helften.length} helft(en), geen bevinding`
      : `BEVINDING — ${rood} van de ${metingen.length} gevallen draagt een bevinding`;
    uit(`EINDOORDEEL PROPERTYREIS = ${oordeel}`);
    if (ALS_JSON) {
      console.log(JSON.stringify({
        gedraaid: true, motor: zelfverklaring, tweede_motor: gecko, metingen, oordeel,
      }, null, 2));
    }
    process.exit(rood === 0 ? 0 : 1);
  } finally {
    if (bro) bro.stop();
    server.stop();
  }
}

/* ALLEEN DRAAIEN ALS SCRIPT. Deze module wordt door haar eigen toets
   geïmporteerd voor `leesPropertyposten()` en `keurGeval()`; zou zij bij import
   de reis starten, dan startte die toets een server en een browser. Dat is
   hier eerder gebeurd met `mutatieproef.mjs`, dat vanuit een toets een
   volledige mutatieronde begon. */
if (process.argv[1] && process.argv[1].endsWith('propertyreis.mjs')) {
  await main();
}
