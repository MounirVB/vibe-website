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

   Draaien:
     node scripts/qa/reviewrol.mjs
     node scripts/qa/reviewrol.mjs --streng   (exitcode 1 bij een gat of KRITIEK)
   ========================================================================== */
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const MAP = join(WORTEL, 'uitvoer', 'reviews-ronde3');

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
  for (const regel of (bevindingen || '').split('\n')) {
    if (!aanhef.test(regel)) continue;
    const m = regel.slice(0, 90).match(/\b(KRITIEK|HOOG|MIDDEL|LAAG)\b/);
    if (m) ernst[m[1]] += 1;
  }
  /* Hoeveel van de bevindingen de reviewer werkelijk heeft laten falen. Een
     VERMOEDEN is een leesbevinding en geen bewijs; het verschil hoort in de
     rol te staan en niet te worden weggepoetst. */
  const geconfirmeerd = ((bevindingen || '').match(/\bGECONFIRMEERD\b/g) || []).length;
  const vermoeden = ((bevindingen || '').match(/\bVERMOEDEN\b/g) || []).length;
  return {
    oordeel: oordeelregel ? oordeelregel[1].trim() : null,
    ernst,
    geconfirmeerd,
    vermoeden,
    heeftBevindingenKopje: bevindingen !== null,
    heeftNietGemetenKopje: sectie(tekst, /niet heb kunnen meten/i) !== null,
  };
}

/** Het bestand van een gebied, of null. Herkent op het nummervoorvoegsel. */
function bestandVoor(gebied, namen) {
  const treffer = namen.find((n) => n.startsWith(`${gebied.nr}-`) && n.endsWith('.md'));
  return treffer ? join(MAP, treffer) : null;
}

export function rol() {
  const namen = existsSync(MAP) ? readdirSync(MAP) : [];
  return GEBIEDEN.map((g) => {
    const pad = bestandVoor(g, namen);
    if (!pad) return { ...g, stand: STAND.NIET_GEREVIEWD, bestand: null };
    const gelezen = leesRapport(readFileSync(pad, 'utf8'), g);
    return {
      ...g,
      bestand: pad.slice(WORTEL.length + 1),
      stand: gelezen.oordeel ? STAND.GEREVIEWD : STAND.ZONDER_OORDEEL,
      ...gelezen,
    };
  });
}

/* ------------------------------------------------------------------ uitvoer */
if (import.meta.url === `file://${process.argv[1]}`) {
  const r = rol();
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

  /* Een gat is geen bevinding en geen PASS. Het eindoordeel zegt daarom BEIDE
     getallen en trekt er geen gemiddelde van. */
  const oordeel = gaten.length || zonder.length
    ? `DEELS — ${gereviewd.length}/${GEBIEDEN.length} gereviewd, ${gaten.length + zonder.length} zonder oordeel`
    : kritiek.length
      ? `BEVINDINGEN — ${kritiek.reduce((s, g) => s + g.ernst.KRITIEK, 0)} kritiek over ${kritiek.length} gebied(en)`
      : 'VOLLEDIG — 19/19 gereviewd, 0 kritiek';
  console.log(`EINDOORDEEL REVIEWROL = ${oordeel}`);

  const STRENG = process.argv.includes('--streng');
  process.exit(STRENG && (gaten.length || zonder.length || kritiek.length) ? 1 : 0);
}
