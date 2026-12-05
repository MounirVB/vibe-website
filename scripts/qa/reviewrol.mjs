#!/usr/bin/env node
/* ============================================================================
   DE REVIEWROL — de negentien gebieden van §66 bij elkaar
   ----------------------------------------------------------------------------
   §66 vraagt onafhankelijke reviewers voor negentien gebieden, en: *"Laat
   reviewers actief proberen de implementatie te laten falen. Herstel
   bevestigde kritieke bevindingen. Herhaal relevante tests na reparatie."*

   Dit script telt die negentien niet op uit wat er ligt, maar legt wat er ligt
   tegen een VASTE LIJST. Dat is het hele punt. Een rol die zijn eigen inhoud
   optelt, komt altijd op honderd procent: vijf reviews zijn dan vijf van de
   vijf. De lijst hieronder komt uit de opdracht en verandert niet omdat er een
   bestand ontbreekt.

   DRIE STANDEN PER GEBIED, en de derde is de belangrijkste:

     GEREVIEWD        er is een rapport en het draagt een eindoordeel
     RAPPORT_ZONDER_OORDEEL  er is een rapport maar geen `EINDOORDEEL … =`-regel
     NIET_GEREVIEWD   er is geen rapport

   NIET_GEREVIEWD is geen nul en geen PASS. Het is een gat, en het staat in de
   uitvoer als gat. Een eerdere oplevering meldde "vier reviews met ruwe
   metingen" als bewijs onder een eis die negentien gebieden vraagt; dat las
   als voortgang terwijl vijftien gebieden niemand had bekeken.

   ═══════════════ EN DE TWEEDE HELFT VAN §66, DIE HIER ONTBRAK ═════════════
   §66 vraagt twee dingen. Deze rol mat alleen het eerste.

     1 · onafhankelijke reviews over negentien gebieden        — werd gemeten
     2 · "Herstel bevestigde kritieke bevindingen. Herhaal
          relevante tests na reparatie."                       — werd NIET gemeten

   GEMETEN GEVOLG, op 5 december 2026. Deze rol gaf
   `BEVINDINGEN — 30 kritiek over 17 gebied(en)` en `--streng` gaf exitcode 1,
   terwijl `docs/strategisch-dossier/reviewbevindingen.md` beschrijft dat alle
   negentien openstaande bevindingen op 3 en 4 december zijn afgehandeld. De
   rol telt namelijk de ernstregels in de REVIEWRAPPORTEN, en die rapporten
   veranderen niet als er wordt gerepareerd — zij zijn verslagen. Een poort
   waarvan de uitslag niet KAN veranderen, meet niets over de reparatie: zij
   zou ook over een jaar dertig kritieke bevindingen melden.

   DAAROM EEN TWEEDE BRON, en die staat los van de rapporten:
   `scripts/qa/kritieke-bevindingen.json` draagt per kritieke bevinding wat
   ermee is gebeurd en WELKE TOETS dat vasthoudt. De rol legt de twee tegen
   elkaar en dat levert vier standen per bevinding:

     HERSTELD              het register zegt (deels) opgelost EN het genoemde
                           toetsbestand bestaat
     HERSTELD_ZONDER_BEWIJS  het register zegt opgelost maar noemt geen
                           bestaand toetsbestand — §66 vraagt juist die toets
     HERSTELD_TOETS_ROOD   het toetsbestand bestaat EN is opnieuw gedraaid EN
                           hij faalt — zie de derde helft hieronder
     OPEN                  het register zegt open of extern geblokkeerd
     NIET_VERANTWOORD      de bevinding staat in een rapport en NIET in het
                           register

   NIET_VERANTWOORD IS DE BELANGRIJKSTE, want zij maakt de poort FAIL-CLOSED:
   een nieuwe kritieke bevinding in een reviewrapport valt automatisch buiten
   het register en wordt een gat. De identiteit komt uit de KOPREGEL van de
   bevinding in het rapport en niet uit het register, dus het register kan
   zichzelf niet volledig verklaren.

   ════════ EN DE DERDE HELFT: "HERHAAL RELEVANTE TESTS NA REPARATIE" ════════
   §66 vraagt dat letterlijk, en het acceptatiecriterium van ACC-06 zegt het na:
   *"bevestigde kritieke bevindingen hersteld EN DE BETROKKEN TOETSEN OPNIEUW
   GEDRAAID"*. Tot 5 december 2026 mat deze rol daarvan niets. `existsSync()`
   is het enige wat zij deed, en dat is een LEZING van de bestandsnaam en geen
   meting van de toets: een toetsbestand dat bestaat en rood is, dat leeg is,
   of dat op zijn eerste import omvalt, kwam even goed door als HERSTELD.

   `--hertoets` draait daarom elk genoemd toetsbestand ECHT opnieuw, in een
   eigen proces (`node --test --test-reporter=tap <pad>`), en neemt de exitcode
   van die loop als uitspraak. Een rood resultaat geeft HERSTELD_TOETS_ROOD en
   `--streng` zakt erop.

   DRIETALLIG, en dat is hier geen nettigheid: `toets_groen` is `true`, `false`
   of `null`, waar `null` betekent NIET GEDRAAID. Zonder dat derde geval zou
   "niet herdraaid" als groen lezen — precies de stille PASS die deze rol moet
   voorkomen. Daarom eist `--streng` ook `--hertoets`: een herhaling die niet
   is gedraaid, is geen herhaling die is geslaagd.

   EN HET REGISTER IS GEEN BEWIJS. Het zegt wat `reviewbevindingen.md` zegt;
   de rol CONTROLEERT zelf of het genoemde toetsbestand bestaat. Dat is het
   verschil tussen een stand lezen en een stand meten, en het leverde
   onmiddellijk iets op: bevinding 11/B2 — een snellaadstation met `aantal: 0`
   dat een volledige investering en subsidie opleverde — is gerepareerd in
   `scripts/rapport/financieel.mjs` en er is in de hele repository GEEN
   toetsbestand dat `aantalStations` of "geen installatie opgegeven" noemt.

   Draaien:
     node scripts/qa/reviewrol.mjs
     node scripts/qa/reviewrol.mjs --hertoets (draait elke genoemde toets
                                               opnieuw; duurt zo lang als die
                                               toetsen samen duren)
     node scripts/qa/reviewrol.mjs --streng --hertoets
                                              (exitcode 1 bij een gat, een
                                               NIET_VERANTWOORDe bevinding, een
                                               herstelclaim zonder bewijs, een
                                               OPEN kritieke bevinding, een
                                               herhaalde toets die ROOD is, of
                                               een herhaling die niet is
                                               gedraaid)
   ========================================================================== */
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const MAP = join(WORTEL, 'uitvoer', 'reviews-ronde3');
const REGISTERPAD = join(WORTEL, 'scripts', 'qa', 'kritieke-bevindingen.json');

/* De negentien gebieden, in de volgorde van §66. `sleutel` is waarop de
   `EINDOORDEEL`-regel in een rapport wordt herkend; `bestand` is het
   verwachte bestandsvoorvoegsel. */
export const GEBIEDEN = [
  { nr: '05', naam: 'Architectuur', sleutel: 'ARCHITECTUUR' },
  { nr: '06', naam: 'Softwarekwaliteit', sleutel: 'SOFTWAREKWALITEIT' },
  { nr: '07', naam: 'Data Intelligence', sleutel: 'DATA INTELLIGENCE' },
  { nr: '08', naam: 'Geografische verwerking', sleutel: 'GEOGRAFISCHE VERWERKING' },
  { nr: '09', naam: 'Capacity Intelligence', sleutel: 'CAPACITY INTELLIGENCE' },
  { nr: '10', naam: 'Energie-inhoud', sleutel: 'ENERGIE-INHOUD' },
  { nr: '11', naam: 'Financiële berekeningen', sleutel: 'FINANCIËLE BEREKENINGEN' },
  { nr: '12', naam: 'Commerciële functionaliteit', sleutel: 'COMMERCIËLE FUNCTIONALITEIT' },
  { nr: '13', naam: 'Rapportagekwaliteit', sleutel: 'RAPPORTAGEKWALITEIT' },
  { nr: '14', naam: 'SEO', sleutel: 'SEO' },
  { nr: '15', naam: 'GEO', sleutel: 'GEO' },
  { nr: '16', naam: 'Authority Engine', sleutel: 'AUTHORITY ENGINE' },
  { nr: '17', naam: 'Automatisering', sleutel: 'AUTOMATISERING' },
  { nr: '18', naam: 'Dashboard', sleutel: 'DASHBOARD' },
  { nr: '19', naam: 'CRM', sleutel: 'CRM' },
  { nr: '20', naam: 'Privacy', sleutel: 'PRIVACY' },
  { nr: '21', naam: 'Security', sleutel: 'SECURITY' },
  { nr: '22', naam: 'Release engineering', sleutel: 'RELEASE ENGINEERING' },
  { nr: '23', naam: 'Schaalbaarheid', sleutel: 'SCHAALBAARHEID' },
];

export const STAND = {
  GEREVIEWD: 'GEREVIEWD',
  ZONDER_OORDEEL: 'RAPPORT_ZONDER_OORDEEL',
  NIET_GEREVIEWD: 'NIET_GEREVIEWD',
};

/** De vijf standen van één kritieke bevinding. Zie de kop. */
export const HERSTEL = {
  HERSTELD: 'HERSTELD',
  ZONDER_BEWIJS: 'HERSTELD_ZONDER_BEWIJS',
  TOETS_ROOD: 'HERSTELD_TOETS_ROOD',
  OPEN: 'OPEN',
  NIET_VERANTWOORD: 'NIET_VERANTWOORD',
};

/** De standen waarop `--streng` zakt. Geen daarvan is een geslaagde herhaling. */
export const FAALSTANDEN = new Set([
  HERSTEL.ZONDER_BEWIJS, HERSTEL.TOETS_ROOD, HERSTEL.OPEN, HERSTEL.NIET_VERANTWOORD,
]);

/** Welke standen in het register als een reparatie gelden. */
const HERSTELSTANDEN = new Set(['OPGELOST', 'DEELS_OPGELOST']);

const ERNSTEN = ['KRITIEK', 'HOOG', 'MIDDEL', 'LAAG'];

/**
 * De tekst van één `## kopje`-sectie, of null als het kopje er niet is.
 *
 * STOPT BIJ EEN KOP VAN HETZELFDE OF EEN HOGER NIVEAU, en niet bij de eerste
 * kop die langskomt. Dat onderscheid is hier niet academisch: de reviewers
 * schrijven elke bevinding als een `###`-subkop ONDER `## Bevindingen`
 * ("### B1 · KRITIEK · bestand:regel — wat er fout is · GECONFIRMEERD"). Een
 * versie die bij elke `#{1,3}` stopte, sloot de sectie dus af bij de eerste
 * bevinding en telde er daarna geen één meer: zes rapporten met zeven kritieke
 * bevindingen leverden "KRITIEK 0 over 0 gebied(en)".
 */
function sectie(tekst, patroon) {
  const regels = tekst.split('\n');
  const kop = (r) => (r.match(/^(#{1,6})\s/) || [])[1]?.length ?? 0;
  const begin = regels.findIndex((r) => kop(r) > 0 && patroon.test(r));
  if (begin === -1) return null;
  const niveau = kop(regels[begin]);
  let eind = regels.length;
  for (let i = begin + 1; i < regels.length; i += 1) {
    const n = kop(regels[i]);
    if (n > 0 && n <= niveau) { eind = i; break; }
  }
  return regels.slice(begin + 1, eind).join('\n');
}

/**
 * Leest één reviewrapport.
 *
 * DE ERNSTEN WORDEN ALLEEN IN DE SECTIE `## Bevindingen` GETELD, en dat is
 * geen nettigheid maar de hele correctheid van dit script.
 *
 * De eerste versie telde elke ernst die aan het BEGIN VAN EEN REGEL stond,
 * waar hij ook stond. Dat leek genoeg — een bevinding begint immers met zijn
 * ernst — maar `scripts/qa/test/reviewrol.test.mjs` liet hem omvallen op een
 * reviewtekst die in zijn eigen methodeparagraaf schreef:
 *
 *     HOOG voor een gat dat gegevens blootlegt, en MIDDEL voor de rest.
 *
 * Die regel begint met `HOOG` en werd dus geteld als een bevinding die niemand
 * had gevonden. Het is exact de vorm die in deze repo ZEVEN keer fout is
 * gegaan: een poort die zijn eigen beschrijving meet. Een rol over
 * REVIEWTEKSTEN is daar extra gevoelig voor, want zulke teksten praten over
 * ernst.
 *
 * De sectie is de juiste scheiding: een reviewer die uitlegt wat hij met
 * KRITIEK bedoelt, doet dat in zijn methode of inleiding; een bevinding staat
 * onder `## Bevindingen`. Staat dat kopje er niet, dan wordt er NIETS geteld
 * en zegt `heeftBevindingenKopje` dat — nul bevindingen omdat het kopje
 * ontbreekt, is iets anders dan nul bevindingen omdat er niets is.
 */
export function leesRapport(tekst, { sleutel }) {
  const oordeelregel = tekst.match(
    new RegExp(`EINDOORDEEL\\s+${sleutel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*=\\s*(.+)`, 'i'),
  );
  const bevindingen = sectie(tekst, /Bevinding/i);
  const ernst = Object.fromEntries(ERNSTEN.map((e) => [e, 0]));
  /* EEN BEVINDING IS EEN KOP OF EEN LIJSTREGEL, nooit een losse volzin. Die
     aanhef is de tweede helft van de scheiding (de eerste is de sectie), en
     zij is nodig omdat de ernst in de praktijk op twee plaatsen staat:

         ### B1 · KRITIEK · `bestand.mjs:120` — wat er fout is · GECONFIRMEERD
         - **KRITIEK** `api/server.js:42` — de route staat open

     De ernst staat dus NIET altijd vooraan; er kan een eigen nummering voor
     staan. Daarom wordt binnen de aanhefregel de eerste 90 tekens afgezocht
     en niet alleen het begin. Buiten een aanhefregel wordt niets geteld, zodat
     een toelichting in proza geen bevinding wordt. */
  const aanhef = /^\s*(?:#{1,6}|[-*>|]|\d+[.)])\s/;
  /* De kritieke bevindingen MET hun eigen kenmerk, in de volgorde van het
     rapport. Dit is de linkerkant van de koppeling met het herstelregister. */
  const kritiek = [];
  for (const regel of (bevindingen || '').split('\n')) {
    if (!aanhef.test(regel)) continue;
    const m = regel.slice(0, 90).match(/\b(KRITIEK|HOOG|MIDDEL|LAAG)\b/);
    if (m) ernst[m[1]] += 1;
    if (m && m[1] === 'KRITIEK') {
      kritiek.push({
        kenmerk: kenmerkVan(regel),
        kop: regel.trim().slice(0, 160),
        geconfirmeerd: /\bGECONFIRMEERD\b/.test(regel),
      });
    }
  }
  /* TWEE BEVINDINGEN MET HETZELFDE KENMERK IN ÉÉN RAPPORT krijgen een
     volgnummer, zodat zij niet op dezelfde registeringang vallen en de een de
     ander stil verantwoordt. */
  const gezien = new Map();
  for (const k of kritiek) {
    const n = (gezien.get(k.kenmerk) || 0) + 1;
    gezien.set(k.kenmerk, n);
    if (n > 1) k.kenmerk = `${k.kenmerk}#${n}`;
  }
  /* Hoeveel van de bevindingen de reviewer werkelijk heeft laten falen. Een
     VERMOEDEN is een leesbevinding en geen bewijs; het verschil hoort in de
     rol te staan en niet te worden weggepoetst. */
  const geconfirmeerd = ((bevindingen || '').match(/\bGECONFIRMEERD\b/g) || []).length;
  const vermoeden = ((bevindingen || '').match(/\bVERMOEDEN\b/g) || []).length;
  return {
    oordeel: oordeelregel ? oordeelregel[1].trim() : null,
    ernst,
    kritiek,
    geconfirmeerd,
    vermoeden,
    heeftBevindingenKopje: bevindingen !== null,
    heeftNietGemetenKopje: sectie(tekst, /niet heb kunnen meten/i) !== null,
  };
}

/**
 * Het eigen kenmerk van een bevinding, uit zijn KOPREGEL.
 *
 * DE REVIEWERS NUMMEREN NIET HETZELFDE, en dat is geen slordigheid: elk
 * rapport is door een andere reviewer geschreven. Gemeten over de zeventien
 * rapporten met een kritieke bevinding komen vijf vormen voor:
 *
 *     ### A01 · KRITIEK · `aanvraag/aanvraag.js:30` — …        → A01
 *     ### B-01 · KRITIEK · `api/adapters/crm.js:148` …          → B-01
 *     ### 1 · KRITIEK — `api/rapport/aanvraag.js:62` …          → 1
 *     ### KRITIEK 1 — blad 1 noemt een opbrengst …              → KRITIEK-1
 *     ### KRITIEK                                               → KRITIEK
 *
 * De laatste vorm draagt geen eigen aanduiding; dan IS `KRITIEK` het kenmerk.
 * Dat is eerlijk en het werkt, omdat zo'n rapport er precies één heeft — en
 * komt er een tweede bij, dan krijgt die `KRITIEK#2` en valt hij buiten het
 * register. Precies wat er moet gebeuren met een bevinding die niemand heeft
 * verantwoord.
 */
export function kenmerkVan(regel) {
  const kop = String(regel).replace(/^\s*(?:#{1,6}|[-*>|]|\d+[.)])\s*/, '').trim();
  const voor = /^\*{0,2}([A-Za-z]{0,3}-?\d{1,3}|[A-Za-z]{1,4})\*{0,2}\s*[·—–:-]\s*\**KRITIEK/.exec(kop);
  if (voor) return voor[1].toUpperCase();
  const na = /^\**KRITIEK\**\s*(\d{1,3})\b/.exec(kop);
  if (na) return `KRITIEK-${na[1]}`;
  return 'KRITIEK';
}

/**
 * Het herstelregister, of null als het er niet is.
 *
 * `null` IS HIER NIET LEEG. Zonder register weet deze rol niets over
 * reparaties, en dat is iets anders dan "er is niets gerepareerd". De uitvoer
 * zegt dat verschil.
 */
export function leesRegister(pad = REGISTERPAD, lees = readFileSync) {
  try {
    const j = JSON.parse(lees(pad, 'utf8'));
    return Array.isArray(j.bevindingen) ? j : null;
  } catch {
    return null;
  }
}

/* ============================================================================
   DE HERHALING — "Herhaal relevante tests na reparatie"
   ----------------------------------------------------------------------------
   Het verschil met `existsSync` is het hele punt: dit draait de toets. De
   exitcode van de loop is de uitspraak, want dat is het enige wat een
   toetsloop zelf over zichzelf zegt; de aantallen eronder komen uit de
   TAP-uitvoer en zijn voor het verslag.

   NIET GEDRAAID IS GEEN UITSLAG. Komt de loop niet van de grond — geen node,
   geen rechten, een signaal — dan is `groen` `null` en niet `false`. Een
   kapotte meting is iets anders dan een rode toets, en wie die twee
   gelijkstelt, leert niets van de uitslag.

   EN ER STAAT GEEN TIJDSLIMIET OP. Een stopwatch is hier geen eis: deze
   vierentwintig toetsen duren samen ruim twee minuten en een grens die dicht
   tegen die gemeten duur ligt, valt om onder machinelast. Duurt een toets te
   lang, dan is dat een bevinding voor de toets en niet voor deze rol.
   ========================================================================== */

/**
 * Hoe een toetsbestand werkelijk wordt gedraaid. Apart zodat hij te vervangen is.
 *
 * `NODE_TEST_CONTEXT` GAAT ERUIT, en dat is geen nettigheid. Node zet die
 * variabele in de omgeving van elk toetsbestand dat hij draait. Erft een
 * kleinkind haar, dan denkt het dat het zélf een toetskind is: het schrijft
 * geen TAP maar de interne V8-serialisatie naar zijn ouder, en het sluit af
 * met exitcode 0 OOK ALS ER TOETSEN FALEN.
 *
 * GEMETEN OP 5 DECEMBER 2026 in de eigen regressietoets van deze laag: een
 * toetsbestand dat niet eens laadt, kwam met `groen: true` terug zodra deze
 * functie van binnen een toetsloop werd aangeroepen. Precies de vorm die deze
 * rol moet uitsluiten — een poort die groen meldt omdat zij de verkeerde kant
 * van zijn eigen omgeving leest.
 */
export function draaiToetsbestand(pad, { wortel = WORTEL } = {}) {
  const begin = Date.now();
  const omgeving = { ...process.env };
  delete omgeving.NODE_TEST_CONTEXT;
  const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', pad], {
    cwd: wortel, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: omgeving,
  });
  const duur_ms = Date.now() - begin;
  /* `r.error` of een signaal betekent dat de loop NIET is gedraaid. Dan is er
     niets gemeten, en `null` zegt dat. */
  if (r.error || r.signal || typeof r.status !== 'number') {
    return {
      gedraaid: false,
      groen: null,
      exitcode: r.status ?? null,
      toetsen: null,
      gefaald: null,
      duur_ms,
      reden: r.error ? String(r.error.message) : r.signal ? `signaal ${r.signal}` : 'geen exitcode',
    };
  }
  const uit = `${r.stdout || ''}\n${r.stderr || ''}`;
  const getal = (p) => { const m = p.exec(uit); return m ? Number(m[1]) : null; };
  return {
    gedraaid: true,
    groen: r.status === 0,
    exitcode: r.status,
    toetsen: getal(/^# tests (\d+)$/m),
    gefaald: getal(/^# fail (\d+)$/m),
    duur_ms,
    reden: r.status === 0 ? null : 'de toetsloop gaf een exitcode die niet nul is',
  };
}

/**
 * Een hertoetser die elk pad ÉÉN keer draait.
 *
 * Vierentwintig toetsbestanden dekken dertig bevindingen: zes paden worden door
 * twee bevindingen genoemd. Zonder deze onthouding zou `eenheid-van-rekenen`
 * vier keer draaien, en dan meet de rol dezelfde toets vier keer in plaats van
 * dertig bevindingen één keer.
 */
export function maakHertoetser({ draai = draaiToetsbestand } = {}) {
  const gezien = new Map();
  const hertoetser = (pad) => {
    if (!gezien.has(pad)) gezien.set(pad, draai(pad));
    return gezien.get(pad);
  };
  hertoetser.gedraaide = gezien;
  return hertoetser;
}

/**
 * De herstelstand van één kritieke bevinding.
 *
 * @param {{gebied: string, kenmerk: string}} bevinding  uit het REVIEWRAPPORT
 * @param {object|null} register
 * @param {(pad: string) => boolean} bestaat  de bewijscontrole, als parameter
 *   zodat zij te toetsen is zonder de bestanden van deze werkboom.
 * @param {((pad: string) => object)|null} hertoetser  draait de genoemde toets
 *   opnieuw. ONTBREEKT HIJ, dan is de herhaling NIET GEMETEN — `toets_groen`
 *   wordt `null` en de stand blijft wat zij zonder herhaling was.
 */
export function herstelstandVan(bevinding, register, bestaat, hertoetser = null) {
  const ingang = register?.bevindingen?.find(
    (b) => b.gebied === bevinding.gebied && String(b.kenmerk).toUpperCase() === bevinding.kenmerk,
  ) || null;
  if (!ingang) {
    return {
      ...bevinding,
      herstel: HERSTEL.NIET_VERANTWOORD,
      stand: null,
      bewijs: null,
      bewijs_bestaat: null,
      toets_groen: null,
      toets_uitslag: null,
      waarom: register
        ? 'deze kritieke bevinding staat in het reviewrapport en NIET in '
          + 'scripts/qa/kritieke-bevindingen.json; niemand heeft haar verantwoord'
        : 'er is geen herstelregister gelezen, dus over deze bevinding is niets bekend — '
          + 'dat is iets anders dan dat er niets is gerepareerd',
    };
  }
  const isHerstel = HERSTELSTANDEN.has(String(ingang.stand));
  /* DE BEWIJSCONTROLE IS EEN METING EN GEEN LEZING. Het register MAG zeggen
     dat iets is opgelost; of er een toets staat die dat vasthoudt, bepaalt
     deze rol zelf. `null` betekent: er is geen bestand genoemd, dus er is
     niets om te controleren. */
  const bewijsBestaat = ingang.bewijs ? Boolean(bestaat(join(WORTEL, ingang.bewijs))) : null;
  if (!isHerstel) {
    return {
      ...bevinding,
      herstel: HERSTEL.OPEN,
      stand: ingang.stand,
      bevindingsnummer: ingang.bevinding ?? null,
      bewijs: ingang.bewijs ?? null,
      bewijs_bestaat: bewijsBestaat,
      /* Een OPEN bevinding wordt niet herdraaid: haar toets is geen
         herstelbewijs, en een groene toets naast een openstaande bevinding mag
         haar niet hersteld laten lijken. */
      toets_groen: null,
      toets_uitslag: null,
      waarom: ingang.waarom || 'het register noemt geen reden',
    };
  }
  /* DE HERHALING DIE §66 VRAAGT. Alleen zinvol als er een bestand IS; zonder
     bestand is de claim al zonder bewijs. `null` is hier NIET GEDRAAID. */
  const uitslag = hertoetser && bewijsBestaat === true ? hertoetser(ingang.bewijs) : null;
  const toetsGroen = uitslag ? uitslag.groen ?? null : null;
  const herstel = bewijsBestaat !== true
    ? HERSTEL.ZONDER_BEWIJS
    : toetsGroen === false ? HERSTEL.TOETS_ROOD : HERSTEL.HERSTELD;
  return {
    ...bevinding,
    herstel,
    stand: ingang.stand,
    bevindingsnummer: ingang.bevinding ?? null,
    bewijs: ingang.bewijs ?? null,
    bewijs_bestaat: bewijsBestaat,
    toets_groen: toetsGroen,
    toets_uitslag: uitslag,
    waarom: herstel === HERSTEL.HERSTELD
      ? (ingang.waarom || 'het register noemt geen reden')
      : herstel === HERSTEL.TOETS_ROOD
        ? `het register meldt ${ingang.stand} en het toetsbestand bestaat, maar de toets is `
          + `OPNIEUW GEDRAAID en faalt: ${uitslag.gefaald ?? '?'} van ${uitslag.toetsen ?? '?'} `
          + `rood (exitcode ${uitslag.exitcode}). §66 vraagt de herhaling na reparatie, en dit `
          + 'is de uitslag daarvan'
        : `het register meldt ${ingang.stand} maar `
          + (ingang.bewijs
            ? `het genoemde toetsbestand bestaat niet: ${ingang.bewijs}`
            : 'noemt geen toetsbestand')
          + ` — §66 vraagt juist die toets. ${ingang.waarom || ''}`.trimEnd(),
  };
}

/** Het bestand van een gebied, of null. Herkent op het nummervoorvoegsel. */
function bestandVoor(gebied, namen) {
  const treffer = namen.find((n) => n.startsWith(`${gebied.nr}-`) && n.endsWith('.md'));
  return treffer ? join(MAP, treffer) : null;
}

export function rol({ register = leesRegister(), bestaat = existsSync, hertoetser = null } = {}) {
  const namen = existsSync(MAP) ? readdirSync(MAP) : [];
  return GEBIEDEN.map((g) => {
    const pad = bestandVoor(g, namen);
    if (!pad) {
      return { ...g, stand: STAND.NIET_GEREVIEWD, bestand: null, kritiek: [], herstel: [] };
    }
    const gelezen = leesRapport(readFileSync(pad, 'utf8'), g);
    return {
      ...g,
      bestand: pad.slice(WORTEL.length + 1),
      stand: gelezen.oordeel ? STAND.GEREVIEWD : STAND.ZONDER_OORDEEL,
      ...gelezen,
      /* DE KOPPELING. Per kritieke bevinding uit DIT rapport de stand uit het
         register, met de bewijscontrole erbij — en, als er een hertoetser is,
         de uitslag van de HERHAALDE toets. */
      herstel: gelezen.kritiek.map(
        (k) => herstelstandVan(
          { gebied: g.nr, kenmerk: k.kenmerk, kop: k.kop }, register, bestaat, hertoetser,
        ),
      ),
    };
  });
}

/**
 * De herstelstand over alle gebieden, geteld per stand.
 *
 * `herhaald` is DRIETALLIG geteld: groen, rood en niet gedraaid. Dat derde
 * getal moet zichtbaar blijven, want anders leest een rol die zonder
 * `--hertoets` is gedraaid als een rol waarin alles groen was.
 */
export function herstelsamenvatting(r) {
  const alle = r.flatMap((g) => g.herstel || []);
  const per = Object.fromEntries(Object.values(HERSTEL).map((h) => [h, 0]));
  for (const b of alle) per[b.herstel] += 1;
  const herhaald = {
    groen: alle.filter((b) => b.toets_groen === true).length,
    rood: alle.filter((b) => b.toets_groen === false).length,
    niet_gedraaid: alle.filter((b) => (b.toets_groen ?? null) === null).length,
  };
  const bestanden = [...new Set(alle.filter((b) => b.toets_uitslag).map((b) => b.bewijs))];
  /* DE STAND UIT HET REGISTER APART GETELD. `HERSTELD` dekt OPGELOST en
     DEELS_OPGELOST, en dat verschil mag niet in één getal verdwijnen: "alle 30
     hersteld" leest anders dan "28 opgelost en 2 half". */
  const perRegisterstand = Object.create(null);
  for (const b of alle) {
    const k = b.stand || 'GEEN INGANG';
    perRegisterstand[k] = (perRegisterstand[k] || 0) + 1;
  }
  return {
    alle, per, totaal: alle.length, herhaald,
    herhaalde_bestanden: bestanden.length,
    per_registerstand: perRegisterstand,
  };
}

/* ============================================================================
   HET OORDEEL ALS FUNCTIE, EN NIET ALS LOSSE TEKST IN DE UITVOER
   ----------------------------------------------------------------------------
   Dit stond eerder alleen in het uitvoerblok onderaan, en daardoor was het
   enige wat deze poort BESLUIT het enige wat niemand kon toetsen. Nu is het
   een functie met een `faalt`, en de CLI drukt haar af.
   ========================================================================== */
export function poortoordeel(r, { register, samenvatting, hertoetsGevraagd = false } = {}) {
  const h = samenvatting ?? herstelsamenvatting(r);
  const gereviewd = r.filter((g) => g.stand === STAND.GEREVIEWD);
  const gaten = r.filter((g) => g.stand === STAND.NIET_GEREVIEWD);
  const zonder = r.filter((g) => g.stand === STAND.ZONDER_OORDEEL);
  const kritiekTotaal = gereviewd.reduce((s, g) => s + (g.ernst?.KRITIEK || 0), 0);
  const slecht = Object.entries(h.per)
    .filter(([stand, n]) => n > 0 && FAALSTANDEN.has(stand))
    .map(([stand, n]) => `${n} ${stand}`);

  if (gaten.length || zonder.length) {
    return {
      faalt: true,
      oordeel: `DEELS — ${gereviewd.length}/${GEBIEDEN.length} gereviewd, `
        + `${gaten.length + zonder.length} zonder oordeel`,
    };
  }
  if (!register) {
    return {
      faalt: true,
      oordeel: `REVIEWDEKKING VOLLEDIG, HERSTEL NIET GEMETEN — ${gereviewd.length}/`
        + `${GEBIEDEN.length} gereviewd, ${kritiekTotaal} kritiek, geen herstelregister`,
    };
  }
  if (slecht.length) {
    return {
      faalt: true,
      oordeel: `BEVINDINGEN — van de ${h.totaal} kritieke: ${h.per[HERSTEL.HERSTELD]} hersteld `
        + `met bewijs, ${slecht.join(', ')}`,
    };
  }
  /* ALLES VERANTWOORD. Maar "verantwoord" en "herhaald" zijn twee dingen: §66
     vraagt de herhaling, en zonder `--hertoets` is die NIET GEDRAAID. Dat is
     geen groen, en het oordeel zegt dat met zoveel woorden. */
  if (!hertoetsGevraagd) {
    return {
      faalt: true,
      oordeel: `REVIEWDEKKING VOLLEDIG, HERHALING NIET GEDRAAID — ${gereviewd.length}/`
        + `${GEBIEDEN.length} gereviewd en alle ${h.totaal} kritieke bevindingen verantwoord `
        + 'met een BESTAAND toetsbestand; §66 vraagt ook de herhaling na reparatie en die is '
        + 'niet gemeten (draai met --hertoets)',
    };
  }
  if (h.herhaald.niet_gedraaid > 0) {
    return {
      faalt: true,
      oordeel: `HERHALING INCOMPLEET — ${h.herhaald.groen} van de ${h.totaal} kritieke `
        + `bevindingen heeft een HERDRAAIDE groene toets, ${h.herhaald.niet_gedraaid} is niet `
        + 'gedraaid',
    };
  }
  return {
    faalt: false,
    oordeel: `VOLLEDIG — ${gereviewd.length}/${GEBIEDEN.length} gereviewd, alle ${h.totaal} `
      + `kritieke bevindingen verantwoord en alle ${h.herhaalde_bestanden} betrokken `
      + 'toetsbestanden OPNIEUW GEDRAAID en groen',
  };
}

/* ------------------------------------------------------------------ uitvoer */
if (import.meta.url === `file://${process.argv[1]}`) {
  const HERTOETS = process.argv.includes('--hertoets');
  /* De hertoetser draait ECHTE toetsloops in subprocessen. Hij staat achter een
     vlag omdat die loops samen minuten duren; zonder de vlag is de herhaling
     NIET GEDRAAID, en het eindoordeel zegt dat. */
  const hertoetser = HERTOETS ? maakHertoetser() : null;
  if (HERTOETS) {
    console.log('--hertoets: elke genoemde toets wordt OPNIEUW GEDRAAID; dit duurt zo lang');
    console.log('            als die toetsen samen duren.');
    console.log('');
  }
  const r = rol({ hertoetser });
  const breed = Math.max(...GEBIEDEN.map((g) => g.naam.length));

  console.log('DE REVIEWROL — de negentien gebieden van §66');
  console.log('='.repeat(100));
  for (const g of r) {
    const teken = g.stand === STAND.GEREVIEWD ? '✓' : g.stand === STAND.ZONDER_OORDEEL ? '½' : '·';
    const tel = g.ernst
      ? ERNSTEN.filter((e) => g.ernst[e]).map((e) => `${e.toLowerCase()} ${g.ernst[e]}`).join(', ')
      : '';
    console.log(`  ${teken} ${g.nr}  ${g.naam.padEnd(breed)}  ${(g.oordeel || g.stand).slice(0, 46).padEnd(46)} ${tel}`);
  }
  console.log('');

  /* ========================================================================
     WAAR MIJN TELLING AFWIJKT VAN DIE VAN DE REVIEWER
     ------------------------------------------------------------------------
     Deze rol telt ernstregels; de reviewer schrijft zijn eigen aantal in zijn
     eindoordeel ("BEVINDINGEN (19)"). Die twee lopen uiteen zodra een rapport
     meerdere bevindingen onder één kop zet — bij rapportagekwaliteit telde ik
     4 regels onder een oordeel dat 19 zegt.

     DE REVIEWER HEEFT VOORRANG. Hij heeft de bevindingen gevonden; deze rol
     heeft ze alleen geteld. Een afwijking wordt daarom GEMELD en niet
     weggepoetst, want de verleiding is om het getal te kiezen dat het beste
     uitkomt — en dat is precies hoe een telling onbetrouwbaar wordt.
     ====================================================================== */
  const afwijkend = [];
  for (const g of r) {
    if (g.stand !== STAND.GEREVIEWD) continue;
    const eigen = /\((\d+)\)/.exec(g.oordeel || '');
    if (!eigen) continue;
    const geteld = ERNSTEN.reduce((s2, e) => s2 + g.ernst[e], 0);
    if (Number(eigen[1]) !== geteld) afwijkend.push({ naam: g.naam, zegt: Number(eigen[1]), geteld });
  }
  if (afwijkend.length) {
    console.log('TELLING WIJKT AF — het oordeel van de reviewer heeft voorrang boven mijn telling');
    for (const a of afwijkend) {
      console.log(`                 ${a.naam}: eindoordeel zegt ${a.zegt}, ik tel ${a.geteld} ernstregel(s)`);
    }
    console.log('                 (een rapport dat meerdere bevindingen onder één kop zet, telt lager)');
    console.log('');
  }

  const gereviewd = r.filter((g) => g.stand === STAND.GEREVIEWD);
  const gaten = r.filter((g) => g.stand === STAND.NIET_GEREVIEWD);
  const zonder = r.filter((g) => g.stand === STAND.ZONDER_OORDEEL);
  const kritiek = gereviewd.filter((g) => g.ernst.KRITIEK > 0);

  console.log(`GEREVIEWD        ${gereviewd.length} van de ${GEBIEDEN.length}`);
  if (zonder.length) console.log(`ZONDER OORDEEL   ${zonder.length}: ${zonder.map((g) => g.naam).join(', ')}`);
  if (gaten.length) console.log(`NIET GEREVIEWD   ${gaten.length}: ${gaten.map((g) => g.naam).join(', ')}`);
  console.log(`KRITIEK          ${kritiek.reduce((s, g) => s + g.ernst.KRITIEK, 0)} over ${kritiek.length} gebied(en)`);
  for (const g of kritiek) console.log(`                 ${g.naam}: ${g.ernst.KRITIEK} — zie ${g.bestand}`);
  const zonderKopje = gereviewd.filter((g) => !g.heeftNietGemetenKopje);
  if (zonderKopje.length) {
    console.log(`GEEN 'NIET GEMETEN'-KOPJE  ${zonderKopje.length}: ${zonderKopje.map((g) => g.naam).join(', ')}`);
    console.log("                 (een review zonder dat kopje heeft zijn eigen grenzen niet opgeschreven)");
  }
  /* Nul bevindingen omdat het kopje ontbreekt is iets anders dan nul
     bevindingen omdat er niets is. Zonder deze regel leest het eerste als het
     tweede, en dat is precies de stille PASS die deze rol moet voorkomen. */
  const zonderBevindingenkopje = gereviewd.filter((g) => !g.heeftBevindingenKopje);
  if (zonderBevindingenkopje.length) {
    console.log(`GEEN 'BEVINDINGEN'-KOPJE   ${zonderBevindingenkopje.length}: ${zonderBevindingenkopje.map((g) => g.naam).join(', ')}`);
    console.log('                 (er is bij deze gebieden NIETS geteld — dat is geen nul bevindingen)');
  }
  console.log('');

  /* ========================================================================
     DE TWEEDE HELFT VAN §66 — WAT ER MET DIE KRITIEKE BEVINDINGEN IS GEBEURD
     ------------------------------------------------------------------------
     Zie de kop. Zonder register staat hier NIET GEMETEN en geen nul: de rol
     weet dan niets over reparaties, en dat is iets anders dan dat er niets is
     gerepareerd.
     ====================================================================== */
  const register = leesRegister();
  const h = herstelsamenvatting(r);

  console.log('HERSTEL VAN DE KRITIEKE BEVINDINGEN — de tweede helft van §66');
  console.log('-'.repeat(100));
  if (!register) {
    console.log('  NIET GEMETEN — er is geen leesbaar herstelregister op');
    console.log(`                 ${REGISTERPAD.slice(WORTEL.length + 1)}`);
    console.log('                 Zonder dat register is over GEEN enkele kritieke bevinding bekend');
    console.log('                 of zij is gerepareerd. Dat is geen nul.');
  } else {
    console.log(`  register       ${REGISTERPAD.slice(WORTEL.length + 1)} (${register.bevindingen.length} ingangen, gemeten ${register._gemeten || 'zonder datum'})`);
    for (const stand of Object.values(HERSTEL)) {
      const n = h.per[stand];
      if (!n) continue;
      console.log(`  ${stand.padEnd(22)} ${String(n).padStart(2)} van de ${h.totaal}`);
    }
    /* En waaruit die HERSTELD is opgebouwd. Een DEELS_OPGELOST hoort niet in
       hetzelfde getal te verdwijnen als een OPGELOST. */
    console.log(`  waarvan, volgens het register: ${Object.entries(h.per_registerstand)
      .map(([k, n]) => `${n} ${k}`).join(', ')}`);
    /* ELKE BEVINDING DIE NIET SCHOON HERSTELD IS, STAAT ER VOLUIT. Een
       openstaande of onverantwoorde kritieke bevinding die alleen in een
       JSON-bestand staat, bestaat in de praktijk niet — dezelfde regel waarmee
       reviewbevindingen.md zijn open lijst voluit opschrijft. */
    for (const b of h.alle) {
      if (b.herstel === HERSTEL.HERSTELD) continue;
      console.log('');
      console.log(`  ${b.herstel} · gebied ${b.gebied} · ${b.kenmerk}`);
      console.log(`     ${b.kop}`);
      console.log(`     register: ${b.stand || 'GEEN INGANG'}`
        + (b.bevindingsnummer ? ` (bevinding ${b.bevindingsnummer})` : ''));
      console.log(`     bewijs:   ${b.bewijs || 'geen toetsbestand genoemd'}`
        + (b.bewijs_bestaat === null ? ' — NIET GECONTROLEERD' : b.bewijs_bestaat ? ' — bestaat' : ' — BESTAAT NIET'));
      console.log(`     ${b.waarom}`);
    }

    /* ======================================================================
       DE HERHALING, DRIETALLIG GETELD
       ----------------------------------------------------------------------
       `niet_gedraaid` staat er als eigen getal en niet als restpost. Zonder
       --hertoets is dat het volle aantal, en dan hoort de lezer te zien dat
       hier NIETS is herhaald in plaats van dat er niets rood was.
       ==================================================================== */
    console.log('');
    console.log(`  HERHAALDE TOETSEN  groen ${h.herhaald.groen}, rood ${h.herhaald.rood}, `
      + `NIET GEDRAAID ${h.herhaald.niet_gedraaid} (van de ${h.totaal} bevindingen)`);
    if (h.herhaalde_bestanden) {
      const tijd = h.alle
        .filter((b) => b.toets_uitslag)
        .reduce((s, b) => { s.set(b.bewijs, b.toets_uitslag.duur_ms); return s; }, new Map());
      const totaal = [...tijd.values()].reduce((a, b) => a + b, 0);
      console.log(`                     ${h.herhaalde_bestanden} toetsbestand(en) werkelijk `
        + `gedraaid, samen ${(totaal / 1000).toFixed(1)} s`);
    } else {
      console.log('                     --hertoets is niet gegeven: §66 vraagt "herhaal relevante');
      console.log('                     tests na reparatie" en die herhaling is hier NIET GEMETEN');
    }
  }
  console.log('');

  /* Een gat is geen bevinding en geen PASS. Het eindoordeel zegt daarom BEIDE
     getallen en trekt er geen gemiddelde van. Zie `poortoordeel()` hierboven;
     de CLI drukt alleen af wat die functie besluit, zodat het besluit
     toetsbaar is zonder dit proces te starten. */
  const { oordeel, faalt } = poortoordeel(r, {
    register, samenvatting: h, hertoetsGevraagd: HERTOETS,
  });
  console.log(`EINDOORDEEL REVIEWROL = ${oordeel}`);

  const STRENG = process.argv.includes('--streng');
  process.exit(STRENG && faalt ? 1 : 0);
}
