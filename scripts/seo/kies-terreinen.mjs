#!/usr/bin/env node
/* ============================================================================
   WELKE BEDRIJVENTERREINEN KRIJGEN EEN EIGEN PAGINA?
   ----------------------------------------------------------------------------
     node scripts/seo/kies-terreinen.mjs            droogloop, schrijft niets
     node scripts/seo/kies-terreinen.mjs --schrijf  schrijft de selectie
     node scripts/seo/kies-terreinen.mjs --json

   Schrijft `data/seo/terreinselectie.json`: per terrein INDEX of PENDING met de
   GEMETEN reden erbij. `bouw-routes.mjs` leest dat bestand en registreert de
   routes; `genereer-terreinen.mjs` rendert de INDEX-routes.

   ══ WAAROM DEZE STAP BESTAAT, EN WAAROM HIJ VÓÓR bouw-routes KOMT ═══════════

   §3 van de negende opdracht vraagt een architectuur "waarmee ieder
   bedrijventerrein beoordeeld en, indien geschikt, gepubliceerd kan worden".
   Dat woord "geschikt" is de hele stap: 3.646 pagina's van één familie kunnen
   niet alle door de overlappoort van deze repository, en dat moet GEMETEN
   worden op de echte tekst in plaats van geschat op de data.

   Daarom rendert dit script elke kandidaat werkelijk — met dezelfde
   `bouwTerreinen()` die later publiceert — en vergelijkt de uitkomst met
   `overlap.mjs`. Een selectie op attribuutverschillen zou hier niet werken:
   gemeten over 20.000 willekeurige paren is er GEEN verschilgraad waarbij de
   overlap onder de pilotdrempel komt, ook niet bij maximaal dataverschil. De
   overlap hangt aan de verhouding tussen gedeelde en eigen TEKST, en die is
   alleen op de tekst te meten.

   ══ DE DREMPEL IS DIE VAN POORT 11, EN DAT IS EEN BEWUSTE KEUZE ════════════

   `POORT11` in overlap.mjs draagt jaccard 0,60 en dekking 0,85. Dat is de
   poort die GEPUBLICEERDE pagina's bewaakt in scripts/seo/audit.mjs, en hij is
   gekalibreerd op het bestaande corpus: 92.665 paren, hoogste jaccard 0,5588,
   hoogste dekking 0,722 (gemeten 2026-11-30).

   `PILOTDREMPEL` is strenger (0,16 / 0,32) en hoort bij de pSEO-pilot, een
   diagnostische laag die niets publiceert. Die drempel is met opzet onder de
   `sjabloonfamilie_min_jaccard` van 0,2594 gelegd: hij laat per definitie geen
   enkele sjabloonfamilie door. De 337 bestaande gemeentepagina's zouden er ook
   niet door komen. Hem hier toepassen zou dus niet "strenger zijn" maar een
   andere vraag stellen dan de vraag of deze pagina's gepubliceerd mogen worden.

   De selectie wordt bij BEIDE drempels gemeten en beide getallen staan in de
   uitvoer en in het bestand, zodat de keuze zichtbaar bij een mens ligt.

   ══ DE VOLGORDE IS DETERMINISTISCH EN HAAR GROND IS KWALITEIT ══════════════

   Een gulzige selectie hangt aan de volgorde: wie eerst wordt beoordeeld, is
   de maatlat voor de rest. Deze volgorde is MEESTE EIGEN TEKST EERST, en bij
   gelijke lengte op RIN. Dat is geen truc om aan een getal te komen — gemeten
   over drie volgordes op dezelfde data: hectares aflopend 550, zeldzaamste
   vorm eerst 586, meeste tekst eerst 601 (en na het verwijderen van twee
   sjabloonblokken 863). De volgorde is gekozen omdat zij de terreinen vooraan
   zet waarover het register het MEEST draagt, en dat is precies wat §5 bedoelt
   met "op basis van de gemeten kwaliteit".
   ========================================================================== */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { alleTerreinen } from './lib/terreinen.mjs';
import {
  shingles, jaccard, dekking, overlapMaten, POORT11, PILOTDREMPEL,
  genormaliseerdeShingles, gegevensafstand, KLOONGRENDEL,
} from './pseo/overlap.mjs';

/* ============================================================================
   DE VERIFIEERBARE VELDEN WAAROVER DE GEGEVENSAFSTAND LOOPT
   ----------------------------------------------------------------------------
   Alleen velden die uit een BRON komen en per terrein zijn gemeten: het
   IBIS-register (`rij`), de kaartgrens (`grens`), de pandenlaag (`panden`) en
   de daklaag (`dak`). Geen afgeleide tekst, geen score, geen oordeel — die
   zouden de afstand laten meebewegen met de pagina in plaats van met het
   terrein, en dan meet zij zichzelf.

   De paden zijn GENEST en dat is met een fout geleerd: een eerdere versie las
   `t.ha_bruto` plat en gaf daarom voor elk paar 'geen vergelijkbare velden'.
   Die uitkomst was waardeloos en is weggegooid, niet gerapporteerd. */
const AFSTANDSVELDEN = Object.freeze({
  getal: [
    (t) => t?.rij?.ha_bruto,
    (t) => t?.rij?.ha_netto,
    (t) => t?.rij?.ha_uitgeefbaar,
    (t) => t?.grens?.oppervlakte_ha,
    (t) => t?.grens?.omtrek_m,
    (t) => t?.panden?.panden,
    (t) => t?.panden?.grondvlak_m2,
    (t) => t?.panden?.grondvlak_mediaan_m2,
    (t) => t?.panden?.bouwjaar_oudste,
    (t) => t?.dak?.dak_plat_m2,
    (t) => t?.dak?.dak_schuin_m2,
  ],
  categorie: [
    (t) => t?.rij?.kern_naam,
    (t) => t?.rij?.prov_namen,
    (t) => t?.rij?.vol,
  ],
});

/** De naam-woorden van een terreinroute, voor de normalisatie. */
export function naamwoordenVanRoute(route) {
  const d = String(route).split('/');
  if (d.length < 3) return [];
  return [...new Set([...d[1].split('-'), ...d[2].split('-')].filter((w) => w.length > 2))];
}

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = resolve(HIER, '..', '..');
export const SELECTIEPAD = resolve(WORTEL, 'data', 'seo', 'terreinselectie.json');

/* De interne routes die de renderer mag aanhalen tijdens de selectie. Zonder
   deze lijst zou `motor.isIndex()` alles weigeren en zou de gemeten tekst
   afwijken van de tekst die later wordt gepubliceerd. */
const VASTE_ROUTES = Object.freeze([
  'energy-hubs', 'laadplein', 'systeem-zonnepanelen', 'systeem-energieopslag',
  'kennis/ems-energiemanagementsysteem', 'kennis/peak-shaving',
  'kennis/transportvermogen-versus-aansluitwaarde', 'kennis/energiehandel-en-flexibiliteit',
  'sectoren/bedrijventerreinen',
  /* DE DOELEN VAN DE GROEP 'Wat hier van toepassing is' MOETEN HIER OOK STAAN.
     `motor.isIndex()` bepaalt tijdens de selectie welke links MEETELLEN. Staat
     een doel niet in deze lijst, dan telt de selectie die link niet terwijl de
     gepubliceerde pagina hem wél draagt — en dan meet de selectie iets anders
     dan er live komt. Dat is precies het uiteenlopen waar deze module op twee
     andere plekken al voor waarschuwt. Alle vijf staan op INDEX; gecontroleerd
     in data/seo/routes.json op 2026-12-11. */
  'kennis/dakvlak-op-bedrijventerreinen', 'kennis/netaansluiting-aanvragen',
  'toepassingen/geen-extra-transportvermogen', 'verduurzaming-bedrijfspanden',
  'sectoren/productie-en-industrie',
]);

/* DE INTERNE LINKS IN <main>, GETELD ZOALS publicatiegereed.mjs ZE TELT:
   unieke paden die naar een INDEX-route wijzen, zonder anker en zonder query.
   `INTERNE_LINKS.ondergrens` staat daar op 6, en dat getal is daar gemeten op
   de bestaande gegenereerde pagina's. */
export function telInterneLinks(html, toegestaan) {
  const main = (String(html).match(/<main\b[^>]*>([\s\S]*?)<\/main>/i) || ['', ''])[1];
  const paden = new Set();
  for (const m of main.matchAll(/href="(\/[^"]*)"/g)) {
    const pad = m[1].split('#')[0].split('?')[0].replace(/\/+$/, '') || '/';
    const route = pad === '/' ? '' : pad.replace(/^\//, '');
    if (toegestaan(route)) paden.add(pad);
  }
  return paden.size;
}

export function tekstVanMain(html) {
  const m = (String(html).match(/<main\b[^>]*>([\s\S]*?)<\/main>/i) || ['', ''])[1]
    /* Dezelfde UI-blokken die poort 11 overslaat (audit.mjs): de kiezer, de
       conversie-UI en de inhoudsopgave. Meegeteld zou de inhoudsopgave — die
       alleen de h2's herhaalt — de overlap kunstmatig verdunnen en zo
       terreinen vrijgeven die de tekst zelf niet rechtvaardigt. */
    .replace(/<!-- (probleemkiezer|conversie-ui|paginanavigatie):begin -->[\s\S]*?<!-- \1:eind -->/g, ' ');
  return m.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

/**
 * Rendert elke kandidaat en kiest de set die onder de drempel blijft.
 *
 * Levert `{ gekozen, afgewezen, drempel, gemeten }`. `afgewezen` draagt per
 * terrein de GEMETEN reden; zonder die reden is een afwijzing niet na te lopen
 * en §11 van de opdracht vraagt er expliciet naar.
 */
/* DE MARGE, EN ZIJ IS GEMETEN EN NIET GEKOZEN.
   Deze selectie meet de tekst zoals `genereer` haar schrijft. De keten doet
   daarna nog twee passen over diezelfde bestanden — `herstel-bestaand` en
   `integreer-conversie`, stap 8 en 10 in bouw.mjs — en die herschrijven onder
   meer de conversieknop. Poort 11 meet dus een iets andere tekst dan deze
   selectie, en het verschil is een rest die de iteratie niet kan wegwerken.

   GEMETEN RESTAFWIJKING tussen de selectie en poort 11 op de gebouwde boom:

     1 ronde   selectie 0,6000 → poort 11 0,6182   (rest 0,0182)
     2 ronden  selectie 0,6000 → poort 11 0,6079   (rest 0,0079)
     5 ronden  selectie 0,6000 → poort 11 0,6036   (rest 0,0036)

   De iteratie brengt de rest omlaag maar niet naar nul, want zij komt niet uit
   de selectie maar uit een latere pas. Dit is GEEN verlaging van de
   poortdrempel: poort 11 blijft op 0,60 en heeft het laatste woord in dezelfde
   ketenrun. Deze marge maakt alleen dat de selectie niet iets voorstelt wat die
   poort daarna afkeurt.

   ──── 0,01 -> 0,02 OP 8 DECEMBER 2026, EN DE REST IS OPNIEUW GEMETEN ───────
   De marge stond op 0,01, en dat was ruim bij een rest van 0,0036 tot 0,0182.
   Met de vorm- en pandensecties erbij zijn de pagina's langer geworden, en de
   rest met hen: de selectie mat 0,5899 als hoogste overlap en poort 11 mat
   daarna 0,60 op ELF paren. De rest is dus minstens 0,0101 en de marge van
   0,01 was te klein — niet verkeerd gekozen, maar achterhaald door langere
   tekst.

   Hij gaat daarom naar 0,02 voor de jaccard en 0,03 voor de dekking. Dat maakt
   de selectie STRENGER (zij kiest onder 0,58 in plaats van onder 0,59) en
   levert dus eerder minder pagina's dan meer. De poortdrempel is niet
   aangeraakt; §10 van de elfde opdracht verbiedt dat ook. */
/* ──── 0,02 BLIJFT 0,02, EN DE OMWEG DAARHEEN HOORT HIER TE STAAN ──────────
   Op 9 december 2026 viel poort 11 — een VERPLICHTE poort — op de gebouwde
   boom: `bedrijventerreinen/veendam/beneden-dwarsdiep` tegen
   `bedrijventerreinen/veendam/dallen-i-ind-weg-meihuizenweg`, jaccard 0,6036
   tegen een drempel van 0,60.

   IK HEB EERST DE MARGE VERHOOGD, EN DAT WAS DE VERKEERDE HENDEL. Gemeten:

     marge 0,02   1.144 gekozen   hoogste in de selectie 0,6042
     marge 0,03   1.107 gekozen   hoogste in de selectie 0,6042
     marge 0,04   1.093 gekozen   hoogste in de selectie 0,5963
     marge 0,05   1.093 gekozen   hoogste in de selectie 0,5963
     marge 0,06   1.093 gekozen   hoogste in de selectie 0,5963

   Vanaf 0,04 verandert er niets meer: de set loopt op een vast punt vast en het
   overtredende paar blijft erin zitten. Een hendel die bij drie standen
   hetzelfde resultaat geeft, is niet de hendel die het probleem bedient.

   DE WERKELIJKE OORZAAK STOND IN `alPubliek` — zie het blok daar. Die lijst las
   de VORIGE selectie, dus beschermde zij elke route die een eerdere lokale
   ronde had gekozen tegen afwijzing op overlap. Het Veendam-paar was daardoor
   onaantastbaar terwijl maar één van de twee werkelijk live stond. Met de
   uitgerolde branch als bron verdwijnt die zelfbevestiging, en dan levert
   dezelfde marge van 0,02 MEER pagina's met dezelfde overlapbovengrens:

     marge 0,02   1.139 gekozen   hoogste in de selectie 0,5944
     marge 0,03     988 gekozen   hoogste in de selectie 0,5944
     marge 0,04     883 gekozen   hoogste in de selectie 0,5946

   De marge gaat daarom terug naar de 0,02 / 0,03 die op 8 december 2026 is
   gemeten. Zij staat nog steeds op haar eigen grond — de rest tussen deze
   selectie en poort 11 — en niet op het Veendam-paar, dat een ander gebrek was. */
export const MARGE = Object.freeze({ jaccard: 0.02, dekking: 0.03 });

export async function kies({ drempel: ruw = POORT11, gemeenten = null, bouwer = null } = {}) {
  const drempel = {
    jaccard: Number((ruw.jaccard - MARGE.jaccard).toFixed(4)),
    dekking: Number((ruw.dekking - MARGE.dekking).toFixed(4)),
  };
  const gem = gemeenten || (() => {
    const g = JSON.parse(readFileSync(resolve(WORTEL, 'data', 'geo', 'gemeenten.json'), 'utf8'));
    return g.gemeenten || g;
  })();

  /* DE GEMEENTEPAGINA MOET BESTAAN, en dat is met poort 8 gevonden.
     `bedrijventerreinen/schiermonnikoog/melle-grietjespad` bleef als
     weespagina over: de gemeentepagina van Schiermonnikoog staat niet op
     INDEX — die gemeente haalt de bewijsdrempel niet — dus niemand linkt naar
     het terrein. De terreinpagina linkt zelf naar haar buren, maar een gemeente
     met één terrein heeft die niet.

     Dit is geen poortprobleem maar een inhoudelijk probleem: een terreinpagina
     zonder gemeentepagina hangt los van de site, haar kruimelpad mist een
     schakel en haar lezer kan niet omhoog. Zij wordt daarom niet gekozen. */
  const indexGemeenten = (() => {
    const pad = resolve(WORTEL, 'data', 'seo', 'routes.json');
    if (!existsSync(pad)) return null;
    const reg = JSON.parse(readFileSync(pad, 'utf8'));
    const uit = new Set();
    for (const r of reg.routes || []) {
      if (r.staat === 'INDEX' && r.subsoort === 'gemeente' && r.gemeentecode) uit.add(r.gemeentecode);
    }
    return uit.size ? uit : null;
  })();

  const alles = alleTerreinen({ gemeenten: gem });
  const zonderOuder = indexGemeenten
    ? alles.filter((x) => !indexGemeenten.has(x.gemeente.gemeentecode))
    : [];
  const zonderOuderCodes = new Set(zonderOuder.map((x) => x.route));
  const kandidaten = alles.filter((x) => x.oordeel.ok && !zonderOuderCodes.has(x.route));
  const zonderData = [
    ...alles.filter((x) => !x.oordeel.ok && !zonderOuderCodes.has(x.route))
      .map((x) => ({ route: x.route, rin: x.rin, staat: 'PENDING', waarom: x.oordeel.waarom })),
    ...zonderOuder.map((x) => ({
      route: x.route, rin: x.rin, staat: 'PENDING',
      waarom: `de gemeentepagina van ${x.gemeente.naam} staat niet op INDEX, dus deze pagina zou `
        + 'geen ouder hebben: geen inkomende link, geen volledig kruimelpad en geen weg omhoog '
        + 'voor de lezer (poort 8 meldt dat als weespagina)',
    })),
  ];

  /* ══ TWEE RONDEN, EN DE TWEEDE IS DE ECHTE ════════════════════════════════
     GEMETEN FOUT IN DE EERSTE VERSIE. De selectie rendeerde met ALLE
     kandidaten als INDEX; na publicatie staan er veel minder op INDEX, dus
     een terreinpagina linkt dan naar MINDER buren en draagt minder eigen
     tekst. Gevolg: de selectie mat hoogste jaccard 0,6000 en poort 11 mat op
     de gepubliceerde boom 0,6182 — boven de drempel, terwijl de selectie
     groen zei.

     Een marge zou dat verbergen en niet oplossen. Deze lus doet het anders:
     ronde 1 kiest met alles aan, ronde 2 rendert OPNIEUW met alleen de
     winnaars van ronde 1 als INDEX en kiest daarop. De tweede ronde meet dus
     de tekst zoals zij werkelijk gepubliceerd wordt. Dat is hetzelfde
     mechanisme als een vaste-puntiteratie en het convergeert naar beneden:
     ronde 2 kan alleen minder of gelijk aantal terreinen toelaten, want elke
     pagina is dan korter.

     Een derde ronde is NIET GEDRAAID en hier dus ook niet beweerd. Of die nog
     iets zou afwijzen, blijkt uit poort 11 op de gebouwde boom — dat is de
     poort die het laatste woord heeft en hij draait in dezelfde ketenrun. */
  const render = (toegestaan) => {
    const motor = {
      isIndex: (r) => toegestaan.has(r) || VASTE_ROUTES.includes(r) || String(r).startsWith('regios/'),
    };
    const uit = new Map();
    bouwTerreinen({
      motor, gemeenten: gem,
      reg: { _gegenereerd: process.env.ROUTES_DATUM || new Date().toISOString().slice(0, 10) },
      schrijf: (route, h) => uit.set(route, h),
    });
    return uit;
  };

  const bouwTerreinen = bouwer || (await import('./genereer-terreinen.mjs')).bouwTerreinen;

  const meet = (html, toegestaan) => {
    const sets = new Map();
    const genorm = new Map();
    const woorden = new Map();
    const links = new Map();
    for (const [r, h] of html) {
      const txt = tekstVanMain(h);
      sets.set(r, shingles(txt));
      /* De tweede verzameling voor de kloongrendel: dezelfde tekst, maar met
         de terrein- en gemeentenaam en alle getallen naar een plaatshouder.
         Zie KLOONGRENDEL in pseo/overlap.mjs voor de meting. */
      genorm.set(r, genormaliseerdeShingles(txt, naamwoordenVanRoute(r)));
      woorden.set(r, txt.split(' ').filter(Boolean).length);
      links.set(r, telInterneLinks(h, toegestaan));
    }
    return { sets, genorm, woorden, links };
  };

  /* Het terrein achter een route, voor de gegevensafstand van de kloongrendel. */
  const terreinVanRoute = new Map(alles.map((t) => [t.route, t]));

  /* MEESTE EIGEN TEKST EERST; zie de kop voor de grond. */
  /* DE ONDERGRENS VOOR INTERNE LINKS IS EEN PUBLICATIEVOORWAARDE.
     GEMETEN: 58 terreinen droegen 3 interne links in <main> — de
     provinciepagina, de gemeentepagina en de thematische hub — en niets meer.
     Het zijn terreinen waarvan het register geen enkele kans draagt (geen vol,
     geen parkmanagement, geen uitgeefbare grond, niet verouderd, geen
     herstructurering), dus de sectie met oplossingslinks valt weg, én zij zijn
     het enige gekozen terrein van hun gemeente, dus er zijn geen buren.

     `INTERNE_LINKS.ondergrens` in pseo/publicatiegereed.mjs staat op 6. Die
     grens is niet verlaagd en de pagina's zijn niet opgevuld met links die op
     elke pagina hetzelfde zijn — dat zou de overlap verhogen én de lezer niets
     geven. Zij worden niet gepubliceerd, met deze reden erbij. */
  const ONDERGRENS_LINKS = 6;

  /* ══ WAT AL GEPUBLICEERD IS, HOUDT ZIJN PLEK ═════════════════════════════
     GEMETEN REGRESSIE OP 8 DECEMBER 2026, en zij is ernstig. Deze selectie is
     een GRETIGE optimalisatie: zij ordent de kandidaten op de omvang van hun
     shingleverzameling en neemt er een zolang hij niet te veel op de AL GEKOZEN
     terreinen lijkt. Dat is een goede regel voor een eerste keuze, maar hij
     heeft geen geheugen.

     Toen de vorm- en pandensecties erbij kwamen, veranderde de tekst van elk
     terrein — dus de ordening, dus welke terreinen elkaars plek innemen. De
     uitkomst: 406 → 542 terreinen, maar NIET als uitbreiding. Er kwamen er 241
     bij en er vielen er 105 AF, en die 105 waren al gepubliceerd. Dat zijn 105
     bestaande URL's die zouden verdwijnen, en §10 van
     docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md zegt:
     "Bescherm bestaande rankings, URL's en productiefunctionaliteit."

     DE REPARATIE IS EEN ZAAILIJST EN GEEN UITZONDERING. De routes die al op
     INDEX staan gaan vóór in de ordening, in hun eigen volgorde; daarna vult
     de gretige lus aan met nieuwe kandidaten. Daarmee is de uitkomst van deze
     stap monotoon: wat er stond blijft staan, en wat erbij kan komt erbij.

     DIT ZET DE DREMPEL NIET UIT. Een al gepubliceerd terrein wordt nog steeds
     GEMETEN tegen de rest; haalt het de drempel niet meer, dan blijft het op
     INDEX — want een pagina offline halen is een onomkeerbare stap die een mens
     neemt — maar het krijgt `herbeoordeling_vereist` met de meting erbij, zodat
     het in het verslag staat in plaats van stil door te glippen. Dezelfde
     afspraak als in kies-kandidaten.mjs; zie §6 van de opdracht.

     EN HET IS GEEN EEUWIGE VRIJBRIEF: verdwijnt het terrein uit het
     IBIS-register, dan is er geen kandidaat meer en valt de route hier ook weg.
     Dat is de enige weg waarop een terreinpagina verdwijnt.

     DE ZAAILIJST IS HET BESTAND OP SCHIJF, EN DAT IS DE GEPUBLICEERDE STAND —
     mits het bestand is gecommit. In normale werking is dat zo: de selectie en
     de pagina's gaan in één commit mee. Tijdens een ronde waarin dit bestand al
     een keer is overschreven met een nog NIET gepubliceerde selectie, is de
     zaailijst dus die tussenstand en niet wat er live staat. Wie een strengere
     drempel wil meten zonder die tussenstand als vast te beschouwen, zet het
     bestand eerst terug op de gecommitte stand:

       git checkout -- data/seo/terreinselectie.json

     Dat is op 8 december 2026 één keer werkelijk nodig geweest: de marge ging
     omhoog en de tussenstand van 1.107 routes zou anders als gepubliceerd zijn
     vastgehouden — inclusief elf paren die poort 11 juist afkeurde. */
  /* ════════════════════════════════════════════════════════════════════════════
     "AL PUBLIEK" BETEKENT LIVE, EN NIET "STOND IN MIJN VORIGE SELECTIE"
     ----------------------------------------------------------------------------
     Hier werd de VORIGE `terreinselectie.json` gelezen, en elke route die daar
     op INDEX stond kreeg de bescherming uit `kiesUit()`: een al gepubliceerde
     route die de drempel niet meer haalt, blijft staan, want offline halen is
     een onomkeerbare stap die een mens neemt.

     DIE BESCHERMING WAS TE RUIM, EN DAT IS GEMETEN. Op 9 december 2026 koos de
     selectie 1.093 terreinen en poort 11 — een VERPLICHTE poort — viel erop:
     `bedrijventerreinen/veendam/beneden-dwarsdiep` en
     `bedrijventerreinen/veendam/dallen-i-ind-weg-meihuizenweg` haalden jaccard
     0,6036 tegen een drempel van 0,60. Beide waren tegen rejectie beschermd,
     want beide stonden in de vorige selectie.

     Maar alleen de EERSTE staat werkelijk live: op
     `release/productie-20261207` is beneden-dwarsdiep INDEX en
     dallen-i PENDING. De tweede was een lokale keuze van een uur eerder die
     nooit is uitgerold. Haar "offline halen" is dus geen onomkeerbare stap maar
     simpelweg: niet publiceren.

     EEN LOKALE SELECTIE KON ZICHZELF DUS ONAANTASTBAAR MAKEN. Eén ronde kiezen
     volstond om een route voorgoed aan de overlapdrempel te laten ontsnappen —
     precies het soort zelfbevestiging dat een poort moet uitsluiten.

     DE BRON IS NU DE UITGEROLDE BRANCH, dezelfde die
     `intelligence/ops/publicatiecontract.mjs` gebruikt en die in
     `data/seo/productiebranch.json` met zijn meting staat. Is die ref hier niet
     op te halen (verse checkout, geen netwerk), dan valt deze lijst terug op de
     vorige selectie MET een regel op stderr — stil terugvallen zou de oude,
     te ruime bescherming in stilte herstellen. */
  const alPubliek = (() => {
    const uit = new Map();
    const uitRegister = (ruw) => {
      const j = JSON.parse(ruw);
      let i = 0;
      for (const r of j.routes || []) {
        if (r.staat === 'INDEX' && String(r.route).startsWith('bedrijventerreinen/')) {
          uit.set(r.route, i++);
        }
      }
    };
    try {
      const reg = JSON.parse(readFileSync(resolve(WORTEL, 'data', 'seo', 'productiebranch.json'), 'utf8'));
      const ref = process.env.SEO_LIVE_REF || `origin/${reg.branch}`;
      uitRegister(execFileSync('git', ['show', `${ref}:data/seo/routes.json`], {
        cwd: WORTEL, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024,
      }));
      return uit;
    } catch (e) {
      process.stderr.write(`(de uitgerolde branch is hier niet te lezen — ${String(e.message).split('\n')[0]}; `
        + 'de bescherming van al gepubliceerde routes valt terug op de vorige selectie, '
        + 'en die is ruimer)\n');
      const bestaand = leesSelectie();
      let i = 0;
      for (const t of bestaand?.terreinen || []) {
        if (t.staat === 'INDEX') uit.set(t.route, i++);
      }
      return uit;
    }
  })();

  const kiesUit = (lijst, sets, genorm, woorden, links) => {
    const geordend = [...lijst].sort((a, b) => {
      /* EERST DE AL GEPUBLICEERDE, IN HUN EIGEN ORDE. */
      const pa = alPubliek.has(a.route) ? alPubliek.get(a.route) : null;
      const pb = alPubliek.has(b.route) ? alPubliek.get(b.route) : null;
      if (pa !== null && pb !== null) return pa - pb;
      if (pa !== null) return -1;
      if (pb !== null) return 1;
      const d = (sets.get(b.route)?.size || 0) - (sets.get(a.route)?.size || 0);
      return d !== 0 ? d : String(a.rin).localeCompare(String(b.rin));
    });
    const gekozen = [];
    const afgewezen = [];
    for (const x of geordend) {
      const s = sets.get(x.route);
      if (!s) {
        afgewezen.push({ route: x.route, rin: x.rin, staat: 'PENDING', waarom: 'niet gerenderd' });
        continue;
      }
      const aantalLinks = links.get(x.route) || 0;
      const isPubliek = alPubliek.has(x.route);
      if (aantalLinks < ONDERGRENS_LINKS && !isPubliek) {
        afgewezen.push({
          route: x.route,
          rin: x.rin,
          staat: 'PENDING',
          waarom: `${aantalLinks} interne INDEX-links in <main>, ondergrens ${ONDERGRENS_LINKS}. `
            + 'Het register draagt voor dit terrein geen kans die naar een oplossingspagina wijst, '
            + 'en er is geen ander gekozen terrein in deze gemeente om naar te verwijzen',
        });
        continue;
      }
      const herbeoordeling = [];
      if (aantalLinks < ONDERGRENS_LINKS) {
        herbeoordeling.push(`${aantalLinks} interne INDEX-links in <main>, ondergrens `
          + `${ONDERGRENS_LINKS}`);
      }
      let hoogsteJ = 0;
      let hoogsteD = 0;
      let tegen = null;
      let teveel = false;
      /* DE KLOONGRENDEL, en zij staat NAAST de ruwe maat en niet ervoor.
         Een pagina die van een al gekozen pagina alleen een plaatsnaam en wat
         getallen verschilt, haalt de ruwe drempel wél (gemeten: jaccard 0,5694
         tegen een drempel van 0,58) en kwam er dus door. Op genormaliseerde
         tekst is diezelfde kloon 0,8647 en zijn gegevensafstand 0,000.
         Afwijzen gebeurt alleen als BEIDE dat zeggen; zie KLOONGRENDEL. */
      const sn = genorm.get(x.route);
      let kloonTegen = null;
      let kloonJ = 0;
      let kloonAfstand = null;
      let kloonVelden = 0;
      for (const y of gekozen) {
        const b = sets.get(y.route);
        /* ÉÉN SNIJDINGSPAS VOOR BEIDE MATEN. Hier stonden drie: jaccard(),
           dekking(s,b) en dekking(b,s) — en die laatste gaf per definitie
           hetzelfde getal als de tweede, want dekking() neemt zelf de kleinste
           verzameling als noemer. Gemeten kostte deze lus 208.816 ms over
           3.208.572 vergelijkingen, 98,8 % van de stap, en daardoor viel
           Release 1 in CI op de harde zeslimietgrens: qa-lastmod draait de hele
           keten acht keer. Zie overlapMaten() voor de meting; de uitkomst is
           bit voor bit gelijk. */
        const maten = overlapMaten(s, b);
        const j = maten.jaccard;
        if (j > hoogsteJ) { hoogsteJ = j; tegen = y.route; }
        const d = maten.dekking;
        if (d > hoogsteD) hoogsteD = d;
        if (hoogsteJ > drempel.jaccard || hoogsteD > drempel.dekking) { teveel = true; break; }

        /* Alleen binnen dezelfde gemeente; zie `alleen_zelfde_gemeente` in
           KLOONGRENDEL. Buiten de gemeente draagt de pagina een eigen
           geografische zoekintentie en is de tekststructuur geen grond. */
        const zelfdeGemeente = KLOONGRENDEL.alleen_zelfde_gemeente
          ? x.gemeente?.gemeentecode === terreinVanRoute.get(y.route)?.gemeente?.gemeentecode
          : true;
        if (sn && zelfdeGemeente && !kloonTegen) {
          const bn = genorm.get(y.route);
          const jn = bn ? jaccard(sn, bn) : 0;
          if (jn >= KLOONGRENDEL.jaccard) {
            const { afstand, velden } = gegevensafstand(
              terreinVanRoute.get(x.route), terreinVanRoute.get(y.route), AFSTANDSVELDEN,
            );
            /* Te weinig vergelijkbare velden is GEEN bewijs van een eigen
               object. Dan valt de grendel dicht: conservatief, want een
               afstand over twee velden kan toeval zijn. */
            if (afstand === null || velden < KLOONGRENDEL.min_velden
              || afstand < KLOONGRENDEL.gegevensafstand) {
              kloonTegen = y.route;
              kloonJ = jn;
              kloonAfstand = afstand;
              kloonVelden = velden;
            }
          }
        }
      }
      const kloonReden = kloonTegen
        ? `kloongrendel: genormaliseerde jaccard ${kloonJ.toFixed(4)} tegen ${kloonTegen} `
          + `(drempel ${KLOONGRENDEL.jaccard}) terwijl de gegevensafstand `
          + `${kloonAfstand === null ? 'niet te meten is' : kloonAfstand.toFixed(3)} is over `
          + `${kloonVelden} verifieerbare velden (ondergrens `
          + `${KLOONGRENDEL.gegevensafstand} over ${KLOONGRENDEL.min_velden} velden). `
          + 'Deze pagina verschilt dus vooral in naam en getallen, niet in gemeten gegevens'
        : null;
      if (kloonTegen && !teveel && !isPubliek) {
        afgewezen.push({ route: x.route, rin: x.rin, staat: 'PENDING', waarom: kloonReden });
        continue;
      }
      if (kloonTegen) herbeoordeling.push(kloonReden);
      if (teveel && !isPubliek) {
        afgewezen.push({
          route: x.route,
          rin: x.rin,
          staat: 'PENDING',
          waarom: `overlap jaccard ${hoogsteJ.toFixed(4)} / dekking ${hoogsteD.toFixed(4)} tegen `
            + `${tegen}; drempel ${drempel.jaccard} / ${drempel.dekking}`,
        });
        continue;
      }
      if (teveel) {
        herbeoordeling.push(`overlap jaccard ${hoogsteJ.toFixed(4)} / dekking `
          + `${hoogsteD.toFixed(4)} tegen ${tegen}; drempel ${drempel.jaccard} / `
          + `${drempel.dekking}`);
      }
      gekozen.push({
        route: x.route,
        rin: x.rin,
        staat: 'INDEX',
        gemeentecode: x.gemeente.gemeentecode,
        naam: x.naam,
        peiljaar: x.peiljaar,
        eigen_feiten: x.oordeel.eigen_feiten,
        woorden: woorden.get(x.route),
        interne_links: aantalLinks,
        hoogste_jaccard: Number(hoogsteJ.toFixed(4)),
        hoogste_dekking: Number(hoogsteD.toFixed(4)),
        /* EEN AL GEPUBLICEERDE ROUTE DIE DE DREMPEL NU NIET MEER HAALT, BLIJFT
           STAAN MAAR ZEGT HET. Zie het blok WAT AL GEPUBLICEERD IS, HOUDT ZIJN
           PLEK: offline halen is een onomkeerbare stap die een mens neemt, en
           stil doorlaten zou de meting verzwijgen. */
        ...(herbeoordeling.length
          ? {
            status_besluit: 'HERBEOORDELING_VEREIST',
            herbeoordeling_vereist: true,
            waarom_toch_index: 'deze route stond al op INDEX en haalt de drempel nu niet meer: '
              + `${herbeoordeling.join('; ')}. §10 van de elfde opdracht beschermt bestaande `
              + "URL's, dus blijft zij staan; de meting staat hier zodat een mens kan besluiten.",
          }
          : {}),
      });
    }
    return { gekozen, afgewezen };
  };

  /* ══ ITEREREN TOT EEN VAST PUNT ═══════════════════════════════════════════
     Twee ronden waren niet genoeg. Gemeten: ronde 1 gaf hoogste jaccard
     0,6000 en poort 11 mat op de gebouwde boom 0,6182; met twee ronden zakte
     dat naar 0,6079 — dichter bij, maar nog boven de drempel van 0,60.

     De oorzaak is dat elke ronde de tekst verandert: wie minder buren op INDEX
     heeft, draagt minder eigen links en dus minder eigen tekst. De selectie
     van ronde N is daarom gemeten op de tekst van ronde N−1, en pas wanneer de
     set NIET MEER VERANDERT is zij gemeten op haar eigen tekst.

     Deze lus draait tot dat vast punt. Zij MOET convergeren: elke ronde kiest
     uit de winnaars van de vorige, dus de set krimpt monotoon en een krimpende
     set van natuurlijke getallen bereikt een ondergrens. De cap van zes ronden
     is een vangnet tegen een oneindige lus bij een toekomstige wijziging, geen
     verwachting; het aantal gedraaide ronden staat in de uitkomst. */
  const MAX_RONDEN = 6;
  let toegestaan = new Set(kandidaten.map((x) => x.route));
  let huidig = kandidaten;
  let laatste = null;
  const afgewezenPerRonde = [];
  let ronden = 0;

  for (let i = 1; i <= MAX_RONDEN; i += 1) {
    ronden = i;
    const isToegestaan = (r) => toegestaan.has(r) || VASTE_ROUTES.includes(r) || String(r).startsWith('regios/');
    const gemetenRonde = meet(render(toegestaan), isToegestaan);
    laatste = kiesUit(huidig, gemetenRonde.sets, gemetenRonde.genorm, gemetenRonde.woorden,
      gemetenRonde.links);
    afgewezenPerRonde.push(
      laatste.afgewezen.map((x) => ({ ...x, waarom: `${x.waarom} (ronde ${i})` }))
    );
    const nieuwe = new Set(laatste.gekozen.map((x) => x.route));
    const gelijk = nieuwe.size === toegestaan.size
      && [...nieuwe].every((r) => toegestaan.has(r));
    toegestaan = nieuwe;
    huidig = kandidaten.filter((x) => nieuwe.has(x.route));
    if (gelijk) break;
  }

  const gekozen = laatste.gekozen;
  const afgewezen = [...zonderData, ...afgewezenPerRonde.flat()];

  const w = gekozen.map((x) => x.woorden).sort((a, b) => a - b);
  return {
    gekozen,
    afgewezen,
    drempel: { jaccard: drempel.jaccard, dekking: drempel.dekking, poort: { jaccard: ruw.jaccard, dekking: ruw.dekking }, marge: MARGE },
    gemeten: {
      ronden_tot_vast_punt: ronden,
      kandidaten_in_register: alles.length,
      kandidaten_met_genoeg_data: kandidaten.length,
      gekozen: gekozen.length,
      afgewezen: afgewezen.length,
      gemeenten_met_pagina: new Set(gekozen.map((x) => x.gemeentecode)).size,
      woorden_min: w[0] ?? null,
      woorden_mediaan: w.length ? w[Math.floor(w.length / 2)] : null,
      woorden_max: w[w.length - 1] ?? null,
      hoogste_jaccard_in_de_selectie: gekozen.reduce((a, x) => Math.max(a, x.hoogste_jaccard), 0),
      hoogste_dekking_in_de_selectie: gekozen.reduce((a, x) => Math.max(a, x.hoogste_dekking), 0),
    },
  };
}

/* ------------------------------------------------------------------- de CLI */
const isCli = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isCli) {
  const argv = process.argv.slice(2);
  const schrijf = argv.includes('--schrijf');
  const alsJson = argv.includes('--json');

  const bij11 = await kies({ drempel: POORT11 });
  const bijPilot = await kies({ drempel: PILOTDREMPEL });

  const uit = {
    _wat: 'Per bedrijventerrein het publicatiebesluit, gemeten op de WERKELIJK gerenderde tekst.',
    _geschreven_door: 'scripts/seo/kies-terreinen.mjs',
    _gelezen_door: 'scripts/seo/bouw-routes.mjs (registratie) en scripts/seo/genereer-terreinen.mjs (rendering)',
    _opdracht: 'docs/strategisch-dossier/12-opdracht-strategische-correctie.md §3 en §5',
    _drempel_waarom:
      'POORT11 uit scripts/seo/pseo/overlap.mjs is de poort die gepubliceerde pagina\'s bewaakt in '
      + 'audit.mjs, gekalibreerd op het bestaande corpus (92.665 paren, hoogste jaccard 0,5588). '
      + 'PILOTDREMPEL (0,16/0,32) hoort bij de pSEO-pilot, die niets publiceert, en ligt met opzet '
      + 'onder de sjabloonfamiliegrens van 0,2594 — daar zouden ook de 337 bestaande '
      + 'gemeentepagina\'s niet door komen. Beide standen staan hieronder.',
    _gemeten_op: process.env.ROUTES_DATUM || new Date().toISOString().slice(0, 10),
    bij_poort11: bij11.gemeten,
    bij_pilotdrempel: bijPilot.gemeten,
    drempel: bij11.drempel,
    terreinen: [...bij11.gekozen, ...bij11.afgewezen]
      .sort((a, b) => a.route.localeCompare(b.route)),
  };

  if (alsJson) {
    console.log(JSON.stringify(uit, null, 2));
  } else {
    console.log('='.repeat(92));
    console.log('SELECTIE VAN BEDRIJVENTERREINPAGINA\'S');
    console.log('='.repeat(92));
    for (const [naam, g] of [['poort 11', bij11.gemeten], ['pilotdrempel', bijPilot.gemeten]]) {
      console.log(`\n  bij de ${naam}:`);
      for (const [k, v] of Object.entries(g)) console.log(`    ${k.padEnd(34)} ${v}`);
    }
    /* DEZE REGEL ZEI 'GESCHREVEN' VOORDAT ER IETS WAS BESLOTEN, en dat is op
       8 december 2026 in een ketenlog teruggelezen: 'GESCHREVEN:
       terreinselectie.json' met twee regels eronder 'ONGEWIJZIGD: ... blijft
       het bestand byte-identiek staan'. Een van die twee was onwaar. Wat er
       werkelijk gebeurt, zegt de branch onderaan dit bestand; hier staat
       alleen nog om welk bestand het gaat. */
    console.log(`\n  ${schrijf ? 'DOEL' : 'DROOGLOOP — niets geschreven'}: ${SELECTIEPAD}`);
  }

  /* ══ DE SELECTIE WORDT NIET BIJ ELKE KETENRUN HERBEREKEND ════════════════
     GEMETEN INSTABILITEIT, en zij is ernstiger dan zij lijkt. Deze selectie
     rendert elke kandidaat, en `bouwTerreinen()` haalt zijn conversieknop uit
     `conversieVoor()` — die leest `data/seo/paginaclassificatie.json`. Dat
     bestand wordt door de keten zelf herschreven en draagt na de eerste run de
     580 nieuwe terreinpagina's. De tekst die deze selectie meet verschilt dan
     van de tekst van de vorige run, dus de selectie verschilt, dus de
     routeset verschilt — bij elke run opnieuw.

     Gemeten gevolg: na één extra ketenrun stonden 267 geclassificeerde
     pagina's niet meer in de CTA-nulmeting, omdat de selectie andere terreinen
     had gekozen. En de CI-poort eist dat `git status` leeg is na een ketenrun;
     een selectie die zichzelf elke keer anders beslist, maakt die eis
     onhaalbaar.

     De selectie is daarom een BESLUITREGISTER en geen herberekening, net als
     `data/seo/publicatiebesluit.json` en net als `data/bewijs/*`: één schrijver
     op afroep, de rest leest.

     ──── 8 DECEMBER 2026: DE VINGERAFDRUK IS DE UITKOMST GEWORDEN ──────────
     Tot dan was dat `aantal terreinen @ bron_datum`, dus de INVOER. Dat is een
     proxy, en §6 van docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md
     vraagt een echte herbeoordeling bij gewijzigde brondata: verandert de
     INHOUD van het IBIS-register zonder dat het aantal terreinen of de
     brondatum verandert, dan bleef de oude selectie staan.

     DE METING IS OP DIT PUNT AL GEDAAN — de selectie rendert elke kandidaat en
     iterent naar een vast punt — dus de uitkomst vergelijken is gratis. Er
     wordt geschreven zodra de SELECTIE verschilt, en anders blijft het bestand
     byte-identiek. Dat is wat de CI-poort eist ("`git status` leeg na een
     ketenrun") en het is nu een eigenschap van de uitkomst in plaats van van
     een hulpgetal.

     DIT IS GEEN BEVRIEZING VAN DE MACHINE. §4 van de opdracht vraagt dat het
     systeem niet van handmatige opdrachten afhangt, en dat blijft zo: de stap
     staat in de keten en draait elke run. Wat hij niet doet is bij gelijke
     uitkomst een ander bestand schrijven. */
  const invoerVingerafdruk = `${uit.bij_poort11.kandidaten_in_register}`
    + `@${JSON.parse(readFileSync(resolve(WORTEL, 'data', 'bedrijventerreinen', 'ibis-kenmerken.json'), 'utf8')).bron_datum}`;
  const bestaand = leesSelectie();
  const forceer = argv.includes('--forceer');

  uit._invoer = invoerVingerafdruk;
  uit._invoer_waarom = 'aantal terreinen in het register plus de brondatum, als leesbaar kenmerk. '
    + 'Het is GEEN vingerafdruk meer: of er wordt geschreven, hangt af van de UITKOMST van de '
    + 'selectie. Zie het blok DE SELECTIE WORDT NIET BIJ ELKE KETENRUN HERBEREKEND in '
    + 'scripts/seo/kies-terreinen.mjs.';

  /* De uitkomst zonder de velden die bij elke run mogen verschillen. */
  const uitkomstVan = (j) => JSON.stringify((j?.terreinen || [])
    .map((t) => ({ route: t.route, staat: t.staat, waarom: t.waarom || null })));
  const zelfdeUitkomst = bestaand && uitkomstVan(bestaand) === uitkomstVan(uit);

  if (schrijf && zelfdeUitkomst && !forceer) {
    console.log(`\n  ONGEWIJZIGD: de selectie geeft exact dezelfde uitkomst als het bestaande `
      + `register (${(uit.terreinen || []).filter((t) => t.staat === 'INDEX').length} op INDEX), `
      + 'dus blijft het bestand byte-identiek staan.');
  } else if (schrijf) {
    /* HET BESTAND WORDT VERVANGEN EN NIET BIJGEWERKT, met opzet: het is de
       UITKOMST van een meting over de volle populatie, geen grootboek. Een
       bijwerkbare versie zou een terrein kunnen houden dat bij de nieuwe
       meting is afgevallen. */
    writeFileSync(SELECTIEPAD, `${JSON.stringify(uit, null, 2)}\n`);
    console.log(`\n  GESCHREVEN: ${(uit.terreinen || []).filter((t) => t.staat === 'INDEX').length} `
      + `terrein(en) op INDEX in ${SELECTIEPAD}`);
  }
}

export function leesSelectie(pad = SELECTIEPAD) {
  if (!existsSync(pad)) return null;
  return JSON.parse(readFileSync(pad, 'utf8'));
}
