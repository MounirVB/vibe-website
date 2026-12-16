/* ============================================================================
   VIBE ENERGY — EEN PAGINA PER BEDRIJVENTERREIN
   ----------------------------------------------------------------------------
   §3 van de negende directieopdracht: "Gebruik de volledige database van 3.646
   bedrijventerreinen als uitgangspunt. Ontwikkel een schaalbare
   publicatiearchitectuur waarmee ieder bedrijventerrein beoordeeld en, indien
   geschikt, gepubliceerd kan worden."

   DEZE MODULE IS GEEN NIEUWE ARCHITECTUUR. Zij heeft precies de vorm van haar
   drie zusters — `genereer-nationaal.mjs`, `genereer-nieuws.mjs` en de
   gemeentetak in `genereer.mjs` — en wordt op dezelfde manier aangeroepen:
   `bouwTerreinen({ register, motor, schrijf, reg })`. De route komt uit
   `data/seo/routes.json`, de vorm uit `lib/sjabloon.mjs`, de data uit
   `lib/terreinen.mjs` en daarmee uit het IBIS-register dat de rapportlaag al
   leest. Er is GEEN bestand per pagina: §4 van de opdracht verbiedt dat
   ("Geen verplicht handmatig geschreven bestand per pagina") en de 337
   gemeentepagina's bewijzen al dat het niet nodig is.

   ══ HOE DEZE PAGINA'S VAN ELKAAR VERSCHILLEN, EN WAAROM DAT HET HELE PUNT IS

   §4 verbiedt "generieke teksten waarin uitsluitend de plaatsnaam wordt
   vervangen". Dat is geen stijlregel maar een meetbare eis: de overlappoort
   van deze repository weigert een pagina die te veel op een andere lijkt.

   GEMETEN VOORAF, en dit is de reden dat deze module werkt zoals zij werkt.
   Een eerste opzet van een terreinpagina — een vaste alineareeks met de
   getallen erin — haalde over twee maximaal verschillende terreinen jaccard
   0,2555 bij een pilotdrempel van 0,16, en over alle 3.646 kwam er ÉÉN door.
   De oorzaak was niet te weinig datavariatie (3.640 van de 3.646 dragen een
   unieke attribuutsignatuur) maar te weinig WOORDEN: ongeveer 200 per pagina,
   waarvan de meeste in elke pagina hetzelfde.

   Daarom draagt deze module VOORWAARDELIJKE SECTIES. Welke secties een pagina
   krijgt, volgt uit wat het register over dát terrein zegt:

     uitgeefbare grond   → een sectie over uitbreidingsruimte
     vol                 → een sectie over groeien binnen de bestaande grens
     verouderd           → een sectie over het herstructureringsmoment
     herstructurering    → de hectares per vorm
     parkmanagement      → een sectie over de collectieve route
     geen parkmanagement → diezelfde vraag, maar andersom gesteld
     ontsluiting bekend  → een sectie over vervoer en laadvraag
     milieucategorie     → een sectie over wat die categorie toelaat

   GEMETEN OVER DE 3.498 PUBLICATIEWAARDIGE TERREINEN: 2.134 verschillende
   sectiesignaturen, waarvan 1.701 bij precies één terrein voorkomen. De
   grootste groep met dezelfde structuur is 158 terreinen; die 158 liggen over
   veel gemeenten verspreid, en de gemeentecontext (netbeheerder, buurterreinen,
   opgeleverd werk) verschilt dan weer per gemeente.

   WAT ER NIET OP KOMT, en dat is recht en geen smaak:
     · GEEN netcongestiecijfer, -kleur, -status of wachtrij. PER_GEBRUIKSVORM in
       scripts/rapport/bronnen.mjs zet SEO_PAGINA voor de capaciteitskaart op
       GEWEIGERD met exact die voorwaarde. §3 van de opdracht zegt zelf
       "Netcongestie-informatie binnen toegestane publicatierechten", en binnen
       die rechten is het antwoord: niet op een openbare pagina.
     · GEEN bedrag en geen terugverdientijd. Dat is de prijsmodule en die is
       niet openbaar.
     · GEEN terreingrens op een kaart. `the_geom` is bewust niet geoogst
       (gemeten: ongeveer 7,0 MB over 3.744 features), dus de pagina zegt niet
       waar het terrein precies ligt.
     · GEEN verzonnen veld. Een ontbrekend attribuut wordt op de pagina
       BENOEMD in plaats van ingevuld.

   DE LICENTIEPLICHT STAAT IN DE RENDERER EN NIET IN EEN AFSPRAAK. IBIS is
   CC-0, maar met twee voorwaarden uit `RECHTEN.ibis`: de credit "IBIS
   Bedrijventerreinen, Interprovinciaal Overleg" en "altijd met het peiljaar
   erbij". Beide komen uit `bronVoorTerreinen()` en gaan door `bronregel()`,
   zodat geen enkele pagina ze kan missen.
   ========================================================================== */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  pagina, opening, directAntwoord, tekstsectie, specs, faqSectie, verwant, conversie,
  esc, bronregel, ic,
} from './lib/sjabloon.mjs';
import { href, url } from './lib/paden.mjs';
import { dienst, faq as faqLd } from './lib/schema.mjs';
import {
  alleTerreinen, bronVoorTerreinen, onderscheidendeVelden, vormWoord, VORMGRENZEN,
  bebouwingsgraad, laadPanden,
} from './lib/terreinen.mjs';
/* ══ DE CTA KOMT UIT PROPOSITIES EN NIET UIT conversieVoor() ════════════════
   GEMETEN KRINGVERWIJZING, en zij maakte de hele publicatie onstabiel.

   `conversieVoor()` in scripts/seo/conversie.mjs leest
   `data/seo/paginaclassificatie.json`. Dat bestand bouwt de keten op UIT DE
   PAGINA'S ZELF (stap 8 en 10 in bouw.mjs). Een terreinpagina die haar knop
   daaruit haalt, hangt dus af van een bestand dat van haar eigen tekst
   afhangt: paginatekst → classificatie → CTA → paginatekst.

   Gevolg, gemeten op 7 december 2026: twee opeenvolgende ketenruns leverden
   een andere knoptekst en dus een andere paginatekst, en poort 11 sprong van
   0,5932 naar 0,7070 zonder dat er iets aan de data of de generator was
   veranderd. Een vastgezette selectie wordt daardoor óf stil onjuist, óf de
   selectie moet elke run opnieuw — en dan is de site nooit twee keer gelijk.

   `PROPOSITIES.gebied` in lib/conversiepropositie.mjs is de bron die
   genereer.mjs al gebruikt voor de 337 gemeentepagina's en de 12
   provinciepagina's, op regel 756 en 1216. Hij leest geen classificatie en is
   dus een pure functie van de route. Daarmee is de tekst van een
   terreinpagina een pure functie van het IBIS-register, en pas dan kan een
   selectie erop worden vastgezet. */
import { PROPOSITIES } from './lib/conversiepropositie.mjs';
import { dakRegels, dakBron } from './lib/dakvlakken.mjs';
import { profielzinnen } from './lib/terreinprofiel.mjs';
import { PLAATSHOUDER as VINGER_PLAATSHOUDER } from './lib/vingerafdruk.mjs';
import { omschrijvingTerrein } from './lib/zoekfragment.mjs';

/* ── DE GEMEENTECONTEXT, EN WAAROM ZIJ ER BIJ MOET ──────────────────────────
   §3 van de opdracht somt op wat een terreinpagina moet dragen, en vier van die
   punten gaan NIET over het terrein maar over het gebied eromheen: "Gemeente en
   regio", "Aanwezige bedrijvigheid", "Netbeheerder", "Energie-initiatieven".

   Een eerste versie van deze module las uitsluitend de IBIS-rij. GEMETEN
   gevolg: bij de overlapdrempel van poort 11 (jaccard 0,60) kwamen er 221 van
   de 3.498 kandidaten door, en de selectievolgorde deed daar vrijwel niets aan
   (221 op hectares, 252 op paginalengte, 221 op zeldzaamheid). De bindende
   beperking was gedeelde tekst, niet gebrek aan data.

   Deze drie registers zijn de uitweg, en zij zijn het ook inhoudelijk: zij
   dragen 342 verschillende waarden — één per gemeente — en de gemeentepagina's
   publiceren ze al, dus het publicatierecht is beproefd. Zij worden hier
   GELEZEN en niet herbouwd. */
const bewijs = (naam) => JSON.parse(
  readFileSync(resolve(wortel, 'data', 'bewijs', `${naam}.json`), 'utf8')
);

const wortel = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/* ----------------------------------------------------------------- hulpjes */

const pos = (v) => typeof v === 'number' && v > 0;
const PLAATSHOUDER = new Set(['X', 'Y', '']);
const echt = (v) => v !== null && v !== undefined
  && !(typeof v === 'string' && PLAATSHOUDER.has(v.trim()));

/* Een geheel getal met Nederlandse duizendpunten. */
const getal = (v) => new Intl.NumberFormat('nl-NL').format(v);

/* DE OPHAALDATUM VAN DE PANDENLAAG, uit de laag zelf. Een datum hier
   opschrijven zou verouderen zodra de laag wordt ververst, en dan staat er een
   bronregel die niet klopt met wat er is gemeten. */
function pandenBronDatum() {
  const laag = laadPanden();
  return laag.ok ? laag.laag.bron_datum : null;
}

/* Een hectaregetal met één decimaal en een Nederlandse komma. IBIS levert
   200.0074; "200,0 ha" is wat een lezer kan gebruiken, en de volle precisie
   suggereert een nauwkeurigheid die een registerwaarde niet heeft. */
function ha(v) {
  if (!Number.isFinite(v)) return null;
  return `${v.toFixed(1).replace('.', ',')} ha`;
}

/* De naam uit IBIS staat vaak in kapitalen (NOORDERHOOGEBRUG) en soms met een
   toevoeging tussen haakjes. Een H1 in kapitalen leest als geschreeuw, dus
   wordt de naam genormaliseerd — maar NIET geraden: alleen de hoofdletterstand
   verandert, geen letter en geen woord. Een naam die al gemengd is, blijft. */
export function naamNet(naam) {
  /* DUBBELE SPATIES WORDEN SAMENGETROKKEN, en dat is met een poort gevonden.
     IBIS draagt namen als `BUITENHAVEN  (INCL. GRASLAAN)` met twee spaties.
     De pagina kreeg die letterlijk mee, maar `classificeer.mjs` leest de titel
     met samengetrokken witruimte — en poort 4 meldde daarop "titel staat niet
     in het HTML-bestand". Een dubbele spatie is een artefact van de bron en
     geen informatie over het terrein, dus hij gaat eruit vóór de naam ergens
     anders terechtkomt. */
  const s = String(naam || '').replace(/\s+/g, ' ').trim();
  if (!s) return s;
  const letters = s.replace(/[^A-Za-z]/g, '');
  if (!letters || letters !== letters.toUpperCase()) return s;
  return s
    .toLowerCase()
    .replace(/(^|[\s(\-/'])([a-z])/g, (_m, voor, l) => `${voor}${l.toUpperCase()}`);
}

/* De drie ontsluitingsklassen van IBIS zijn letters, en een letter is op een
   pagina geen informatie. Deze tabellen zetten ze om in de uitspraak die zij
   in het register betekenen. De codes staan in de bron; de verwoording is van
   ons en zegt niets wat de code niet zegt. */
const BEREIKBAARHEID = Object.freeze({
  A: 'direct aan een autosnelweg',
  B: 'binnen enkele kilometers van een autosnelweg',
  C: 'aan een provinciale weg',
  D: 'via het onderliggende wegennet',
});
const SPOOR = Object.freeze({
  A: 'geen spooraansluiting',
  B: 'een eigen spooraansluiting',
  C: 'een spooraansluiting in de directe omgeving',
  D: 'spoor in de omgeving zonder eigen aansluiting',
  E: 'spoor niet van toepassing',
});
const WATER = Object.freeze({
  A: 'een eigen kade of laad- en losvoorziening aan het water',
  B: 'water in de directe omgeving',
  C: 'water op afstand',
  D: 'water zonder voorziening',
  E: 'geen watergebonden ligging',
});

/* DE TITEL WORDT GEKORT OP EEN WOORDGRENS EN NIET OP TEKEN 70.
   `.slice(0, 70)` sneed "Buitenhaven (Incl. Graslaan), Almelo: bedrijventerrein"
   af tot "Buitenhaven (Incl. Graslaan), Almelo:" — een titel die op een
   dubbele punt eindigt en niets meer belooft. Poort 4 betrapte dat als een
   titel die niet in het bestand staat.

   De regel is nu: de gemeente en het woord 'bedrijventerrein' zijn de dragende
   delen en blijven staan; is de terreinnaam zo lang dat het geheel over de
   grens gaat, dan wordt de NAAM gekort op een woordgrens met een ellips. Zo
   eindigt de titel nooit op een leesteken en blijft hij zeggen waarover de
   pagina gaat.

   DE GRENS STAAT SINDS 16 DECEMBER 2026 OP 65 EN NIET MEER OP 70. Google toont
   rond 60 tot 65 tekens; gemeten stonden 215 terreintitels tussen 66 en 70
   tekens, en die verloren in het zoekresultaat de merkstaart halverwege
   ("| Vibe En…"). Bij 65 valt de merkstaart in trap 2 netjes weg. */
export function terreinTitel(naam, gemeentenaam, grens = 65, onderscheid = null) {
  /* HET ONDERSCHEID BIJ EEN NAAMBOTSING. Vier titels bleven dubbel, en dat zijn
     precies de gevallen waar ook de slug botst: twee terreinen met dezelfde
     naam in één gemeente (gemeten: 3 van de 3.646) plus één paar dat op de
     ellips samenviel. De ROUTE lost dat al op met de RIN erachter; de titel
     hoort hetzelfde onderscheid te dragen, want poort 12 weigert een dubbele
     titel en terecht: twee pagina's met dezelfde titel spelen elkaar uit op
     dezelfde zoekvraag.
     Het onderscheid is de KERN wanneer die afwijkt — leesbaar voor een mens —
     en anders het RIN-nummer, dat altijd uniek is. */
  if (onderscheid) {
    const basis = `${naam} (${onderscheid})`;
    return terreinTitel(basis, gemeentenaam, grens, null);
  }
  /* DRIE TRAPPEN, EN DE NAAM WORDT ALS LAATSTE AANGETAST.
     Een eerste versie kortte de NAAM met een ellips zodra het geheel niet
     paste. Poort 12 betrapte het gevolg: 10 van de 1.043 titels waren dubbel,
     doordat twee lange terreinnamen in dezelfde gemeente op hetzelfde
     voorvoegsel uitkwamen. Een afgekapte naam onderscheidt niet meer.

     De merkstaart valt daarom eerst weg — die staat op elke pagina en
     onderscheidt niets — en pas als het dan nóg niet past, wordt de naam
     gekort. Gemeten over de 3.646 terreinnamen: trap 1 dekt het overgrote
     deel, trap 2 een handvol, en trap 3 blijft het vangnet voor een naam die
     langer is dan de titelgrens zelf. */
  const metMerk = `, ${gemeentenaam}: bedrijventerrein | Vibe Energy`;
  if (naam.length + metMerk.length <= grens) return `${naam}${metMerk}`;

  const zonderMerk = `, ${gemeentenaam}: bedrijventerrein`;
  if (naam.length + zonderMerk.length <= grens) return `${naam}${zonderMerk}`;

  const kort = `, ${gemeentenaam}`;
  /* Past de volle naam met alleen de gemeente, dan blijft de naam heel. De
     snede hieronder haalde anders ook bij een naam die wél paste het laatste
     woord weg ("Spijksedijk (Tengnagelwaard-Vliegenwaard)" werd
     "Spijksedijk…"), gemeten 16 december 2026. */
  if (naam.length + kort.length <= grens) return `${naam}${kort}`;
  const ruimte = grens - kort.length;
  if (ruimte >= 8) {
    const gesneden = naam.slice(0, ruimte - 1).replace(/\s+\S*$/, '').replace(/[\s,;:·—–/(-]+$/, '') || naam.slice(0, ruimte - 1);
    return `${gesneden}…${kort}`;
  }
  /* Een gemeentenaam die alleen al over de grens gaat bestaat niet in
     data/geo/gemeenten.json (langste: Súdwest-Fryslân, 16 tekens), maar een
     titel zonder onderwerp is erger dan een lange titel. */
  return `${naam}${kort}`;
}

/* DE BRONREGEL PER TERREIN, MET HET PEILJAAR VAN DÍT TERREIN.
   `RECHTEN.ibis` stelt twee voorwaarden aan het CC-0-gebruik: de credit en
   "altijd met het peiljaar erbij". De laag mengt peiljaren (gemeten: 311 rijen
   2022, 3.335 rijen 2024), dus een vaste bronregel met één jaartal zou voor
   311 terreinen onwaar zijn. Daarom hangt het jaar aan de rij. */
let _bron = null;
function bronnenVoor(r) {
  if (!_bron) _bron = bronVoorTerreinen();
  return [{
    naam: `${_bron.credit}, peiljaar ${r.jaar}`,
    url: _bron.url,
    datum: _bron.datum,
  }];
}

/* ============================================================================
   DE TEKST PER TERREIN
   ----------------------------------------------------------------------------
   Elke functie hieronder levert `null` zodra het register het gegeven niet
   draagt. Dat is het mechanisme waardoor de pagina's verschillen: een sectie
   die niets te zeggen heeft, komt er niet.
   ========================================================================== */

function sectieOmvang(r, naam) {
  const regels = [];
  if (pos(r.ha_bruto)) regels.push(['Bruto oppervlak', ha(r.ha_bruto)]);
  if (pos(r.ha_netto)) regels.push(['Netto uitgeefbaar terrein', ha(r.ha_netto)]);
  if (Number.isFinite(r.ha_uitgegeven)) regels.push(['Reeds uitgegeven', ha(r.ha_uitgegeven)]);
  if (Number.isFinite(r.ha_uitgeefbaar)) {
    regels.push(['Nog uitgeefbaar',
      pos(r.ha_uitgeefbaar) ? ha(r.ha_uitgeefbaar) : '0,0 ha — geen uitgeefbare grond meer']);
  }
  if (echt(r.type)) regels.push(['Terreintype (IBIS-code)', String(r.type)]);
  if (echt(r.max_milieucategorie)) {
    regels.push(['Hoogste toegelaten milieucategorie', String(r.max_milieucategorie)]);
  }
  if (pos(r.start_jaar)) regels.push(['Startjaar van uitgifte', String(r.start_jaar)]);
  if (echt(r.plan_fase) && String(r.plan_fase) !== 'GEACCORDEERD') {
    regels.push(['Planfase', String(r.plan_fase)]);
  }
  if (echt(r.kern_naam)) regels.push(['Kern', naamNet(r.kern_naam)]);
  if (r.vol === true) regels.push(['Vol volgens IBIS', 'ja']);
  else if (r.vol === false) regels.push(['Vol volgens IBIS', 'nee']);
  if (regels.length < 3) return null;
  /* DE BRONREGEL HOORT IN DEZE SECTIE EN NIET ALLEEN IN DE NOOT. Poort 10 van
     audit.mjs zoekt een `data-bron`-alinea binnen de `<section>` die een cijfer
     draagt; `noot` rendert gewone tekst en telt dus niet. Gemeten gevolg
     zonder deze regel: 863 blokkerende bevindingen, één per terreinpagina. */
  return specs({
    variant: 'cijfers',
    kop: `${naam} in cijfers`,
    rijen: regels,
    noot: `Een regel die hier niet staat, draagt het register voor dit terrein niet.`,
    bronnen: bronnenVoor(r),
  });
}

/* ============================================================================
   DE VORM EN LIGGING VAN HET TERREIN — UIT DE TERREINGRENS
   ----------------------------------------------------------------------------
   §3 van docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md vraagt de
   terreingrenzen te ontsluiten EN te integreren. Deze sectie is die integratie
   aan de paginakant: zij vertelt wat de kaart zegt en het register niet kan
   zeggen.

   WAT DE KAART TOEVOEGT. Het register noemt hectares. De kaart zegt of die
   hectares in één blok liggen of in losse stukken, of het terrein compact is of
   een lint, en hoe de kaartoppervlakte zich verhoudt tot de administratieve
   bruto-oppervlakte. Alle drie verschillen per terrein en geen ervan is uit een
   andere kolom af te leiden — dus is dit eigen inhoud en geen opvulling.

   HET VERSCHIL TUSSEN KAART EN REGISTER WORDT GENOEMD EN NIET WEGGEPOETST.
   Beide getallen zijn van IBIS en zij meten iets anders: `HA_BRUTO` is de
   administratieve bruto-oppervlakte, de kaartoppervlakte is wat de ingetekende
   grens omsluit. Waar zij meer dan een tiende van elkaar verschillen, staat dat
   er met die uitleg bij. Een pagina die één van de twee kiest en de andere
   verzwijgt, zou een nauwkeurigheid voorwenden die de bron niet heeft.

   ZONDER GRENS GEEN SECTIE. Vijf van de 3.646 terreinen dragen in de bron geen
   geometrie; hun pagina laat dit blok weg in plaats van streepjes te tonen. */
function sectieVorm(grens, r, naam) {
  if (!grens) return null;
  const regels = [];
  const woord = vormWoord(grens.compactheid);

  regels.push(['Oppervlak volgens de ingetekende grens', ha(grens.oppervlakte_ha)]);
  if (Number.isFinite(grens.ha_kaart_vs_register) && Math.abs(grens.ha_kaart_vs_register) >= 0.1) {
    regels.push(['Verschil met het bruto-oppervlak uit het register',
      `${grens.ha_kaart_vs_register > 0 ? '+' : ''}${ha(grens.ha_kaart_vs_register)}`]);
  }
  regels.push(['Omtrek van de grens', `${new Intl.NumberFormat('nl-NL').format(grens.omtrek_m)} m`]);
  if (grens.aantal_vlakken > 1) {
    regels.push(['Losse delen', `${grens.aantal_vlakken} — het terrein ligt niet in één blok`]);
  }
  if (grens.gaten > 0) {
    regels.push(['Uitgesneden stukken binnen de grens', String(grens.gaten)]);
  }
  if (woord) {
    regels.push(['Vorm', `${woord} (compactheid ${String(grens.compactheid).replace('.', ',')} op `
      + `een schaal waarop 1,0 een cirkel is)`]);
  }
  if (regels.length < 3) return null;

  return specs({
    kop: `De vorm van ${naam} op de kaart`,
    rijen: regels,
    noot: 'De oppervlakte, de omtrek en de vorm zijn gerekend op de ingetekende terreingrens uit '
      + 'dezelfde IBIS-laag; de veelhoek zelf staat niet op deze pagina. Het bruto-oppervlak uit '
      + 'het register meet de administratieve omvang en de grens meet het ingetekende vlak — waar '
      + 'die twee verschillen, staat dat verschil erbij.',
    bronnen: bronnenVoor(r),
  });
}

/* WAT DE VORM BETEKENT VOOR EEN ENERGIEPLAN, en alleen wanneer de kaart iets
   zegt wat gevolgen heeft. Geen alinea bij een gewoon blokvormig terrein: dan
   valt er niets te melden en zou de tekst op elke pagina hetzelfde staan. */
function sectieVormGevolg(grens, r, naam) {
  if (!grens) return null;
  const langgerekt = grens.compactheid !== null && grens.compactheid < VORMGRENZEN.langgerekt_onder;
  const losseDelen = grens.aantal_vlakken > 2;
  if (!langgerekt && !losseDelen) return null;

  const delen = [];
  if (langgerekt) {
    delen.push(`<p>${esc(naam)} is langgerekt: de omtrek is groot ten opzichte van het oppervlak `
      + `(compactheid ${String(grens.compactheid).replace('.', ',')}; het middelste kwart van de `
      + `Nederlandse terreinen zit tussen ${String(VORMGRENZEN.langgerekt_onder).replace('.', ',')} `
      + `en ${String(VORMGRENZEN.compact_boven).replace('.', ',')}). Voor een gezamenlijke `
      + 'energievoorziening telt dat: de afstand tussen de verste twee aansluitingen bepaalt de '
      + 'kabellengte van een onderling net, en bij een lint loopt die snel op. Een opstelling per '
      + 'cluster is dan vaak goedkoper dan één centrale.</p>');
  }
  if (losseDelen) {
    delen.push(`<p>Het terrein bestaat uit ${grens.aantal_vlakken} losse delen. Een energiehub of `
      + 'een gedeelde batterij werkt per deel, niet per terrein: wat tussen de delen ligt — een '
      + 'weg, een watergang, andere bestemming — moet worden overgestoken en dat is een '
      + 'vergunningsvraag en geen technische.</p>');
  }

  /* DE BRONREGEL HOORT IN DEZE SECTIE, en dat is met poort 10 gevonden. Deze
     alinea's noemen een compactheid en een aantal vlakken, en poort 10 van
     audit.mjs zoekt binnen elke `<section>` met een cijfer een zichtbare
     `data-bron`-alinea. `noot` rendert gewone tekst en telt dus niet. Gemeten
     gevolg zonder deze regel: elke terreinpagina blokkerend rood, 1.107 keer
     dezelfde bevinding. */
  return tekstsectie({
    kop: 'Wat de vorm betekent voor een gezamenlijke voorziening',
    prose: `${delen.join('')}<p>Dit volgt uit de ingetekende terreingrens. Wat het voor úw `
      + 'aansluiting betekent, hangt af van de plek van uw pand op het terrein; dat staat in de '
      + 'gebiedsrapportage.</p>',
    bronnen: bronnenVoor(r),
  });
}

/* ============================================================================
   DE PANDEN OP HET TERREIN — DAKVLAK, BOUWJAAR EN GEBRUIKSMIX
   ----------------------------------------------------------------------------
   §3 van docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md vraagt
   het dakoppervlak per terrein en de sectormix per terrein. Beide staan hier,
   uit één bron die per pand antwoordt: de BAG-pandenlaag van PDOK, toegewezen
   aan het terrein waarin het zwaartepunt van het pand ligt. Zie de kop van
   scripts/seo/haal-panden.mjs.

   DIT IS HET MEEST ONDERSCHEIDENDE BLOK OP DE PAGINA, en dat is geen smaak maar
   meetkunde: een terrein van 11 ha met 14 panden uit 1968 en een
   bebouwingsgraad van 31 % is een andere plek dan een terrein van 11 ha met 3
   panden uit 2019 en 58 % bebouwing, en geen van die getallen staat in het
   IBIS-register.

   GEEN kWp OP DEZE PAGINA, en dat is een grendel die blijft staan. Met het
   gemeten dakvlak en de gemeten bebouwingsgraad zou een kWp-getal binnen
   handbereik lijken, maar de omrekening gebruikt `M2_PER_KWP = 5` uit
   module-gebied.mjs en die noemt zichzelf "een AANNAME over de maat van een
   module, geen meting". Het dakvlak staat er dus als dakvlak; de omrekening
   gebeurt in de rapportage, mét die aanname erbij. */
function sectiePanden(panden, grens, r, naam) {
  if (!panden || !panden.panden) return null;
  const regels = [];
  const graad = bebouwingsgraad(panden, grens);

  regels.push(['Panden binnen de terreingrens', `${getal(panden.panden)}`
    + (panden.panden_in_gebruik !== panden.panden
      ? ` — waarvan ${getal(panden.panden_in_gebruik)} met de status 'in gebruik'` : '')]);
  regels.push(['Gezamenlijk dakvlak (plat gerekend)',
    `${getal(Math.round(panden.dakvlak_m2_plat))} m² — ${ha(panden.dakvlak_m2_plat / 10000)}`]);
  if (graad !== null) {
    regels.push(['Bebouwingsgraad', `${(graad * 100).toFixed(1).replace('.', ',')} % van het `
      + 'oppervlak binnen de grens is bebouwd']);
  }
  if (panden.grondvlak_grootste_m2) {
    regels.push(['Grootste pand', `${getal(panden.grondvlak_grootste_m2)} m² grondvlak`]);
  }
  if (panden.bouwjaar_oudste && panden.bouwjaar_nieuwste) {
    regels.push(['Bouwjaren', panden.bouwjaar_oudste === panden.bouwjaar_nieuwste
      ? String(panden.bouwjaar_oudste)
      : `${panden.bouwjaar_oudste} tot ${panden.bouwjaar_nieuwste}, mediaan `
        + `${panden.bouwjaar_mediaan}`]);
  }
  if (panden.panden_voor_1992 > 0) {
    regels.push(['Panden van vóór 1992', `${getal(panden.panden_voor_1992)} — gebouwd vóór de `
      + 'eerste landelijke isolatie-eis in het Bouwbesluit']);
  }
  if (panden.verblijfsobjecten) {
    regels.push(['Verblijfsobjecten (bedrijfseenheden)', getal(panden.verblijfsobjecten)]);
  }
  const mix = Object.entries(panden.gebruiksmix || {}).filter(([k]) => k !== 'onbekend').slice(0, 4);
  if (mix.length) {
    regels.push(['Gebruiksfuncties van de panden',
      mix.map(([k, v]) => `${k} ${getal(v)}×`).join(' · ')]);
  }
  if (regels.length < 3) return null;

  return specs({
    kop: `De bebouwing op ${naam}`,
    rijen: regels,
    noot: 'Geteld uit de BAG: elk pand hoort bij het terrein waarin zijn zwaartepunt ligt. Het '
      + 'dakvlak is de som van de pandvoetafdrukken en geldt dus voor een plat dak; de werkelijke '
      + 'dakvorm per pand staat in 3DBAG en is in deze laag niet meegenomen. Wat dit dakvlak aan '
      + 'zonvermogen kan dragen, hangt af van de paneelmaat en de dakconstructie, en dat staat in '
      + 'de gebiedsrapportage en niet op deze pagina.',
    bronnen: [
      ...bronnenVoor(r),
      {
        naam: 'Basisregistratie Adressen en Gebouwen (BAG) via PDOK',
        url: 'https://service.pdok.nl/lv/bag/wfs/v2_0',
        opgehaald: pandenBronDatum(),
      },
    ],
  });
}

/* ============================================================================
   HET GEMETEN DAK — UIT DE 3DBAG, PER TERREIN
   ----------------------------------------------------------------------------
   DE PANDENSECTIE ZEGT ZELF WAT HIER ONTBRAK. Haar noot luidt: "Het dakvlak is
   de som van de pandvoetafdrukken en geldt dus voor een plat dak; de werkelijke
   dakvorm per pand staat in 3DBAG en is in deze laag niet meegenomen." Deze
   sectie is die ontbrekende laag.

   WAAROM ZIJ ER OOK OM EEN TWEEDE REDEN IS. Gemeten op 8 december 2026 staan
   804 van de 3.646 terreinen op INDEX; van de 2.842 afgewezen terreinen valt
   2.617 op TEKSTOVERLAP met een andere terreinpagina en niet op een ontbrekend
   gegeven. De grens en de panden staan al op de pagina en de overlap blijft.
   Van de 292 afgewezen paren waarvan BEIDE terreinen een dakmeting hebben,
   verschillen bij ALLE 292 vijf of zes van de zes dakvelden. Deze sectie geeft
   die pagina's dus eigen inhoud, zonder dat er één drempel wordt verlaagd.

   DE DEKKING STAAT IN DE EERSTE REGEL EN NIET IN DE NOOT. De 3DBAG dekt niet
   elk BAG-pand; wie de getallen leest zonder te weten over hoeveel panden zij
   gaan, leest ze verkeerd. `bruikbaar()` in lib/dakvlakken.mjs weigert een
   terrein met een dekking onder de helft, met een afgekapte bevraging of zonder
   gemeten pand — dan is er geen blok en geen streepje.

   GEEN kWp OP DEZE PAGINA. Dezelfde regel als bij de pandensectie: de omrekening
   van vierkante meters naar vermogen hangt af van de paneelmaat en de
   dakconstructie, en die aanname hoort in de rapportage te staan waar zij
   genoemd kan worden. Hier staat het OPPERVLAK. */
function sectieDak(dak, r, naam) {
  const { regels, dekking } = dakRegels(dak);
  if (regels.length < 4) return null;

  const bron = dakBron();
  return specs({
    kop: `Het gemeten dak op ${naam}`,
    rijen: regels,
    noot: 'De dakvorm komt uit de 3DBAG, die de BAG-panden combineert met het Actueel '
      + 'Hoogtebestand. Elk getal hierboven geldt voor de panden die 3DBAG voor dit terrein '
      + `levert${dekking !== null ? ` — ${Math.round(dekking * 100)} % van de BAG-panden binnen deze grens` : ''}`
      + '; de panden die ontbreken dragen ook dak, en dat dak staat hier dus NIET bij. Wat dit '
      + 'oppervlak aan zonvermogen kan dragen, hangt af van de paneelmaat en de dakconstructie: '
      + 'die omrekening staat in de rapportage, met de aanname erbij, en niet op deze pagina.',
    bronnen: [
      ...bronnenVoor(r),
      ...(bron ? [{ naam: bron.naam, url: bron.url, opgehaald: bron.opgehaald }] : []),
    ],
  });
}

/* WAT DE BEBOUWING BETEKENT, en alleen wanneer de getallen iets zeggen dat
   gevolgen heeft. Geen alinea bij een terrein zonder opvallende stand: dan zou
   dezelfde tekst op elke pagina staan en is zij gedeelde in plaats van eigen
   inhoud. */
function sectiePandenGevolg(panden, grens, naam) {
  if (!panden || !panden.panden) return null;
  const graad = bebouwingsgraad(panden, grens);
  const oud = panden.panden_voor_1992;
  const deelOud = panden.panden ? oud / panden.panden : 0;
  const delen = [];

  if (panden.dakvlak_m2_plat >= 20000) {
    delen.push(`<p>Op ${esc(naam)} ligt samen ${esc(ha(panden.dakvlak_m2_plat / 10000))} dakvlak. `
      + 'Dat is de belangrijkste onbenutte vierkante meter van een bedrijventerrein: hij draagt '
      + 'geen huur, kost geen grond en is in bezit van de bedrijven die er al zitten. Wat er aan '
      + 'zonvermogen op past en wat de dakconstructie toelaat, is per pand een eigen vraag.</p>');
  }
  if (deelOud >= 0.5 && oud >= 3) {
    delen.push(`<p>${esc(getal(oud))} van de ${esc(getal(panden.panden))} panden zijn gebouwd vóór `
      + '1992, het jaar van de eerste landelijke isolatie-eis in het Bouwbesluit. Bij een hal uit '
      + 'die tijd zijn twee dingen vaker een vraag dan bij nieuwbouw: of het dak het gewicht van '
      + 'panelen draagt, en of de warmtevraag niet eerst met isolatie omlaag moet voordat een '
      + 'warmtepomp iets oplevert.</p>');
  }
  if (graad !== null && graad < 0.2 && panden.panden >= 3) {
    delen.push(`<p>De bebouwingsgraad is ${(graad * 100).toFixed(1).replace('.', ',')} procent: het `
      + 'grootste deel van het terrein is niet bebouwd. Dat verandert waar de ruimte zit — '
      + 'carports, veldopstellingen en een batterij op een eigen plek zijn hier eerder mogelijk '
      + 'dan op een vol gebouwd terrein, en dat is een vergunningsvraag bij de gemeente.</p>');
  }
  if (!delen.length) return null;

  return tekstsectie({
    kop: 'Wat de bebouwing betekent voor een energieplan',
    prose: `${delen.join('')}<p>Dit volgt uit de BAG-panden binnen de terreingrens. Wat het voor `
      + 'úw pand betekent, hangt af van uw dak, uw aansluiting en uw verbruik; dat staat in de '
      + 'rapportage.</p>',
    bronnen: [{
      naam: 'Basisregistratie Adressen en Gebouwen (BAG) via PDOK',
      url: 'https://service.pdok.nl/lv/bag/wfs/v2_0',
      opgehaald: pandenBronDatum(),
    }],
  });
}

/* De profielsectie. De zinnen komen uit lib/terreinprofiel.mjs; zie de kop
   daar voor de vier gemeten ontwerpen en waarom dit de sobere is.

   MINDER DAN TWEE ZINNEN IS GEEN SECTIE: één losse zin onder een eigen kop
   geeft op veel pagina's dezelfde kop met dezelfde ene zin, en dat is precies
   de gedeelde tekst die vermeden moet worden. */
function sectieProfiel(t, r, naam) {
  const zinnen = profielzinnen({
    rij: r,
    panden: t.panden ?? null,
    grens: t.grens ?? null,
    dak: t.dak ?? null,
    naam,
    route: t.route ?? '',
  });
  if (zinnen.length < 2) return null;
  return tekstsectie({
    kop: `Wat de gemeten stand van ${naam} betekent`,
    /* `esc()` OVER DE HELE ZIN. De zinnen zijn PLATTE TEKST en dragen een
       terreinnaam uit het register; een naam met een & of een < erin zou
       anders ongeldige HTML geven. Er zit met opzet geen markup in, dus de
       hele zin escapen is zowel juist als het veiligst. */
    prose: zinnen.map((z) => `<p>${esc(z)}</p>`).join(''),
    bronnen: bronnenVoor(r),
  });
}

function sectieRuimte(r, naam, gemeentenaam) {
  if (pos(r.ha_uitgeefbaar)) {
    const deel = pos(r.ha_netto) ? Math.round((r.ha_uitgeefbaar / r.ha_netto) * 100) : null;
    return tekstsectie({
      kop: 'Er is nog uitgeefbare grond',
      prose: `<p>Op ${esc(naam)} is volgens IBIS nog ${esc(ha(r.ha_uitgeefbaar))} uitgeefbaar`
        + (deel !== null ? `, ${deel} procent van het netto terrein` : '')
        + `. Dat maakt dit terrein een plek waar een nieuwbouw of een uitbreiding nog fysiek past — `
        + 'en dan is de vraag niet of er grond is, maar of er vermogen is.</p>'
        + '<p>Een nieuwe vestiging vraagt een nieuwe aansluiting of een verzwaring van een '
        + 'bestaande, en dat is precies het punt waarop een plan in Nederland stilvalt. Wat er '
        + `in ${esc(gemeentenaam)} aan transportcapaciteit beschikbaar is, staat niet op deze `
        + 'pagina: dat is informatie van de netbeheerder en die mag hier niet herpubliceerd '
        + 'worden. Wat wij wel kunnen doen, is uw eigen situatie doorrekenen — wat uw proces '
        + 'vraagt, wat een batterij aan piek wegneemt en welke opstelling binnen een beschikbare '
        + 'aansluitwaarde past.</p>',
      bronnen: bronnenVoor(r),
    });
  }
  if (r.vol === true) {
    return tekstsectie({
      kop: 'Dit terrein is vol',
      prose: `<p>IBIS merkt ${esc(naam)} aan als vol: er is geen uitgeefbare grond meer. Voor een `
        + 'zittend bedrijf is dat geen slecht nieuws maar een randvoorwaarde. Groeien betekent '
        + 'hier intensiveren in plaats van uitbreiden, en dat verschuift de vraag van vierkante '
        + 'meters naar kilowatts.</p>'
        + '<p>Een vol terrein is ook de plek waar een collectieve oplossing het meest oplevert: '
        + 'de bedrijven staan dicht op elkaar, de aansluitingen liggen er al, en de pieken van '
        + 'buren vallen zelden op hetzelfde kwartier. Wat daarvan bij u haalbaar is, hangt af van '
        + 'uw profiel en van wat uw aansluiting aankan.</p>',
      bronnen: bronnenVoor(r),
    });
  }
  return null;
}

function sectieVeroudering(r, naam) {
  const vormen = [
    ['facelift', r.ha_facelift],
    ['revitalisering', r.ha_revitalisering],
    ['zware revitalisering', r.ha_zware_revitalisering],
    ['herprofilering', r.ha_herprofilering],
    ['transformatie', r.ha_transformatie],
  ].filter(([, v]) => pos(v));

  if (!vormen.length && r.verouderd !== true) return null;

  const lijst = vormen.map(([n, v]) => `${n} ${ha(v)}`).join(', ');
  const kop = vormen.length ? 'Er ligt een herstructureringsopgave' : 'Dit terrein is als verouderd aangemerkt';

  let prose = '';
  if (r.verouderd === true) {
    prose += `<p>IBIS merkt ${esc(naam)} aan als verouderd`
      + (echt(r.oorzaak_veroudering) ? `, met oorzaakcode ${esc(String(r.oorzaak_veroudering))}` : '')
      + '. Wat die aanmerking betekent, bepaalt de provincie die het register bijhoudt; het is een '
      + 'planologisch oordeel over het terrein en geen oordeel over de bedrijven erop.</p>';
  }
  if (vormen.length) {
    prose += `<p>Er staan hectares in een herstructureringsvorm: ${esc(lijst)}`
      + (pos(r.ha_bruto_verouderd) ? `, op ${esc(ha(r.ha_bruto_verouderd))} bruto verouderd terrein` : '')
      + '. Dat is voor een energieplan het belangrijkste gegeven op deze pagina, en de reden is '
      + 'prozaïsch: bij een herstructurering gaat de grond open. Kabels, laadinfrastructuur en een '
      + 'collectieve aansluiting zijn op dat moment een fractie van de kosten die zij later vragen. '
      + 'Een moment dat zich per terrein eens in de decennia voordoet.</p>';
  } else {
    prose += '<p>Het register noemt bij dit terrein geen hectares in een herstructureringsvorm. De '
      + 'aanmerking staat er wel; wat eraan gebeurt, staat er niet.</p>';
  }
  return tekstsectie({ kop, prose, bronnen: bronnenVoor(r) });
}

function sectieOrganisatie(r, naam) {
  if (r.parkmanagement === true) {
    return tekstsectie({
      kop: 'Er is al parkmanagement',
      prose: `<p>Op ${esc(naam)} bestaat volgens IBIS een vorm van parkmanagement`
        + (echt(r.terreinbeheer) ? `; het terreinbeheer staat op naam van ${esc(naamNet(r.terreinbeheer))}` : '')
        + '. Dat is zeldzamer dan het lijkt: 840 van de 3.646 terreinen in het register dragen deze '
        + 'aanmerking.</p>'
        + '<p>Voor een collectief energieproject is dat de ontbrekende schakel die op de meeste '
        + 'terreinen juist ontbreekt. Een gedeelde batterij, een gezamenlijk laadplein of een '
        + 'energiehub vraagt een partij die kan contracteren, factureren en aanspreekbaar is. Waar '
        + 'die er al is, begint het gesprek niet bij de oprichting van een vereniging maar bij de '
        + 'techniek.</p>',
      bronnen: bronnenVoor(r),
    });
  }
  if (r.parkmanagement === false) {
    return tekstsectie({
      kop: 'Geen parkmanagement — wat dat betekent voor een collectief plan',
      prose: `<p>Het register noemt voor ${esc(naam)} geen parkmanagement. Dat sluit een `
        + 'collectieve oplossing niet uit, maar het verandert de volgorde: er is dan geen partij '
        + 'die namens het terrein kan contracteren, en dat is bij een gedeelde aansluiting of een '
        + 'gezamenlijke batterij de eerste vraag die een netbeheerder stelt.</p>'
        + '<p>De praktische route is dan per bedrijf beginnen en de techniek zo kiezen dat zij '
        + 'later te koppelen is. Een batterij achter uw eigen aansluiting levert ook alleen al '
        + 'rendement; dat zij over een paar jaar in een collectief past, is winst en geen '
        + 'voorwaarde.</p>',
      bronnen: bronnenVoor(r),
    });
  }
  return null;
}

function sectieOntsluiting(r, naam) {
  const delen = [];
  if (echt(r.externe_bereikbaarheid) && BEREIKBAARHEID[r.externe_bereikbaarheid]) {
    delen.push(`het terrein ligt ${BEREIKBAARHEID[r.externe_bereikbaarheid]}`);
  }
  if (echt(r.spoorontsluiting) && SPOOR[r.spoorontsluiting] && r.spoorontsluiting !== 'A' && r.spoorontsluiting !== 'E') {
    delen.push(`er is ${SPOOR[r.spoorontsluiting]}`);
  }
  if (echt(r.waterontsluiting) && WATER[r.waterontsluiting] && r.waterontsluiting !== 'E') {
    delen.push(`en wat het water betreft: ${WATER[r.waterontsluiting]}`);
  }
  if (delen.length < 2) return null;

  const parkeer = echt(r.parkeren) && r.parkeren === 'A'
    ? ' Het register noemt parkeervoorzieningen op het terrein zelf.'
    : '';

  return tekstsectie({
    kop: 'Ontsluiting, en waarom die de laadvraag bepaalt',
    prose: `<p>Volgens IBIS geldt voor ${esc(naam)}: ${esc(delen.join(', '))}.${parkeer}</p>`
      + '<p>Die ligging bepaalt wat er aan voertuigen staat, en daarmee wat er geladen moet worden. '
      + 'Een terrein aan een snelweg trekt distributie en dus zware voertuigen met een korte '
      + 'standtijd; een terrein aan het onderliggende wegennet draagt vaker bestelwagens die een '
      + 'nacht staan. Dat verschil is het verschil tussen snelladen op vermogen en langzaam laden '
      + 'op spreiding — en dus tussen een zware aansluiting en een slimme laadregeling.</p>',
    bronnen: bronnenVoor(r),
  });
}

function sectieMilieucategorie(r, naam) {
  if (!echt(r.max_milieucategorie)) return null;
  const mc = String(r.max_milieucategorie);
  const n = Number(mc);
  if (!Number.isFinite(n)) return null;

  const zwaar = n >= 5
    ? '<p>Een categorie vanaf 5 laat zware industrie toe. Dat betekent processen met een hoog en '
      + 'vaak constant vermogen, en daar is de aansluiting zelden het probleem maar de piek wel. '
      + 'Procesverschuiving en opslag leveren op zo\'n terrein meer op dan extra opwek.</p>'
    : n >= 3
      ? '<p>Een categorie 3 of 4 is het werkterrein van productie, groothandel en logistiek. Daar '
        + 'zit het vermogen in machines, koeling en steeds vaker in laden — drie profielen die op '
        + 'verschillende momenten piekken en zich daarom goed laten combineren.</p>'
      : '<p>Een lage milieucategorie wijst op lichte bedrijvigheid: kantoren, dienstverlening, '
        + 'kleinschalige bedrijfsruimte. Het vermogen zit daar in gebouwen en niet in processen, en '
        + 'dan is dakoppervlak vaak de eerste kans.</p>';

  return tekstsectie({
    kop: `Wat milieucategorie ${esc(mc)} toelaat`,
    prose: `<p>Het hoogste toegelaten milieuregime op ${esc(naam)} is categorie ${esc(mc)}`
      + (r.milieuzone === true ? ', en er geldt een milieuzonering' : '')
      + '. Die categorie zegt wat voor bedrijvigheid hier mag staan, en dat is voor een energieplan '
      + 'een betere voorspeller dan het aantal vierkante meters.</p>'
      + zwaar,
    bronnen: bronnenVoor(r),
  });
}

/* DE KANSEN KOMEN UIT `KANSREGELS` IN DE RAPPORTLAAG en worden hier alleen
   verwoord. Elke kans draagt `berust_op`: de attributen waaruit zij volgt. Die
   herkomst staat op de pagina, zodat een lezer ziet dat er niets is voorspeld. */
const OPLOSSINGSROUTE = Object.freeze({
  collectief: { route: 'energy-hubs', naam: 'Energy hubs en collectieve oplossingen' },
  ems: { route: 'kennis/ems-energiemanagementsysteem', naam: 'Energiemanagementsysteem' },
  flexibiliteit: { route: 'kennis/energiehandel-en-flexibiliteit', naam: 'Flexibiliteit en energiehandel' },
  aansluiting: { route: 'kennis/transportvermogen-versus-aansluitwaarde', naam: 'De grenzen van uw aansluiting' },
  laden: { route: 'laadplein', naam: 'Laadplein op eigen terrein' },
  zon: { route: 'systeem-zonnepanelen', naam: 'Zonnepanelen' },
  batterij: { route: 'systeem-energieopslag', naam: 'Batterij en energieopslag' },
  peakshaving: { route: 'kennis/peak-shaving', naam: 'Peak shaving' },
});

function sectieKansen(kansen, naam, motor, rij) {
  if (!kansen.length) return null;
  const items = kansen.map((k) => {
    const velden = (k.berust_op || []).map((b) => b.veld).join(', ');
    const routes = [...new Set(k.oplossingen.map((o) => OPLOSSINGSROUTE[o]).filter(Boolean))]
      .filter((o) => motor.isIndex(o.route));
    const links = routes.length
      ? ` Verder lezen: ${routes.map((o) => `<a href="${href(o.route)}">${esc(o.naam)}</a>`).join(', ')}.`
      : '';
    return `<li><strong>${esc(k.wat)}</strong> Dit volgt uit het veld ${esc(velden || 'onbekend')} `
      + `in het register.${links}</li>`;
  });
  return tekstsectie({
    kop: `Wat de registergegevens over ${esc(naam)} aanwijzen`,
    prose: `<ul>${items.join('')}</ul>`,
    bronnen: bronnenVoor(rij),
  });
}

/* ============================================================================
   DE GEMEENTECONTEXT — 342 VERSCHILLENDE VARIANTEN VAN ÉÉN SECTIE
   ----------------------------------------------------------------------------
   Deze sectie is de inhoudelijke reden dat een terreinpagina meer is dan een
   registeruittreksel: zij zegt in welke economie dit terrein ligt. Alle
   waarden komen uit registers die de gemeentepagina's al publiceren.

   WAT ER NIET IN STAAT: het netbeheerGEBIED als capaciteitsuitspraak. De naam
   van de netbeheerder mag (data/bewijs/netbeheerders.json, zelfde bron als de
   gemeentepagina), maar wat zijn net hier aankan niet — zie de kop van deze
   module. En een locatiequotiënt alleen wanneer het register hem zelf
   publiceerbaar verklaart met `lq_publiceerbaar`.
   ========================================================================== */
function sectieGemeente(g, ctx, naam, ctxBron) {
  const nb = ctx.netbeheerder;
  const vest = ctx.vestigingen;
  const takken = (ctx.takken || []).slice(0, 3);
  if (!nb && !vest && !takken.length) return null;

  const delen = [];

  if (vest) {
    delen.push(`<p>${esc(naam)} ligt in ${esc(g.naam)}, een gemeente met `
      + `${vest.toLocaleString('nl-NL')} vestigingen volgens het CBS-vestigingenregister. `
      + 'Dat getal zegt niets over dit terrein in het bijzonder, maar wel over de markt eromheen: '
      + 'wie hier een energieplan maakt, doet dat in een gemeente van die omvang.</p>');
  }

  if (takken.length) {
    const beschrijving = takken.map((t) => {
      const lq = t.lq_publiceerbaar && Number.isFinite(t.lq) && t.lq >= 1.2
        ? ` — en dat is ${String(t.lq).replace('.', ',')} keer het landelijke aandeel`
        : '';
      return `${t.naam} met ${String(t.aandeel_pct).replace('.', ',')} procent van de vestigingen${lq}`;
    });
    delen.push(`<p>De grootste bedrijfstakken in ${esc(g.naam)} zijn `
      + `${esc(beschrijving.join('; '))}. Welke takken ergens overheersen, bepaalt het `
      + 'elektriciteitsprofiel sterker dan het aantal bedrijven: een gemeente met veel '
      + 'handel en logistiek draagt laadvraag en koeling, een gemeente met veel industrie '
      + 'draagt procesvermogen, en een gemeente met veel zakelijke diensten draagt vooral '
      + 'gebouwgebonden verbruik met een dak erboven.</p>');
  }

  if (nb && nb.netbeheerder_naam) {
    const zeker = nb.zekerheid === 'EENDUIDIG'
      ? `Het hele gemeentegebied valt onder één netbeheerder: ${esc(nb.netbeheerder_naam)}.`
      : `Het gemeentegebied is verdeeld over meer dan één netbeheerder; `
        + `${esc(nb.netbeheerder_naam)} dekt het grootste deel `
        + `(${nb.aandeel_grootste} procent van de steekproefpunten).`;
    delen.push(`<p>${zeker} Welke netbeheerder het gebied bedient, bepaalt bij wie een aanvraag `
      + 'voor een nieuwe of zwaardere aansluiting thuishoort, en welke flexibiliteitsregelingen '
      + 'daar gelden. Wat die netbeheerder op dit moment aankan, staat niet op deze pagina: dat '
      + 'is zijn eigen informatie en herpublicatie ervan op een openbare pagina is niet '
      + 'toegestaan.</p>');
  }

  /* DEZE SECTIE DRAAGT CBS-CIJFERS EN GEEN IBIS-CIJFERS, dus haar bronregel
     noemt het CBS en niet het IBIS-register. Een CBS-vestigingstal onder een
     IBIS-bronvermelding zou de verkeerde bron aanhalen. */
  return tekstsectie({
    kop: `De economie om ${esc(naam)} heen`,
    prose: delen.join(''),
    bronnen: ctxBron,
  });
}

function sectieNietGemeten(r, naam) {
  /* DRIE ALINEA'S ZIJN HIER WEGGEHAALD, en de reden is gemeten. Deze sectie
     legde op elke pagina in dezelfde woorden uit dat de terreingrens ontbreekt,
     dat netcapaciteit niet mag en dat er geen bedragen staan. Drie keer ongeveer
     vijftig woorden die op alle 3.498 pagina's identiek waren — en de
     overlappoort meet precies dat. Wat die alinea's zeiden, staat nu één keer
     per pagina en kort; het voorbehoud bij het directe antwoord en de derde
     FAQ-vraag zeggen het inhoudelijk al.

     Wat BLIJFT is de regel die per terrein VERSCHILT: welke velden het register
     voor dít terrein niet draagt. Dat is de enige regel in deze sectie die
     informatie toevoegt, en zij is er juist om een ontbrekend gegeven van een
     nul te onderscheiden. */
  const mist = [];
  if (!echt(r.max_milieucategorie)) mist.push('de hoogste toegelaten milieucategorie');
  if (!pos(r.start_jaar)) mist.push('het startjaar van de uitgifte');
  if (r.parkmanagement === null || r.parkmanagement === undefined) mist.push('of er parkmanagement is');
  if (r.verouderd === null || r.verouderd === undefined) mist.push('of het terrein als verouderd geldt');
  if (!echt(r.externe_bereikbaarheid)) mist.push('de externe bereikbaarheid');
  if (r.vol === null || r.vol === undefined) mist.push('of het terrein vol is');
  if (!echt(r.type)) mist.push('het terreintype');
  if (!echt(r.kern_naam)) mist.push('de kern');

  if (!mist.length) return null;

  return tekstsectie({
    kop: 'Wat het register niet zegt',
    prose: `<p>Voor ${esc(naam)} draagt IBIS geen waarde voor ${esc(mist.join(', '))}. `
      + 'Dat staat hier omdat een ontbrekend gegeven iets anders is dan een nul: wij vullen het '
      + 'niet in.</p>',
  });
}

/* ============================================================================
   DE GENERATOR
   ========================================================================== */

export function bouwTerreinen({ motor, schrijf, reg, gemeenten }) {
  /* De drie bewijsregisters worden ÉÉN keer gelezen en niet per terrein. Over
     3.646 terreinen zou dat 10.938 keer hetzelfde bestand parsen. */
  const nbReg = bewijs('netbeheerders');
  const vestReg = bewijs('vestigingen');
  const btReg = bewijs('bedrijfstakken');
  const bron = bronVoorTerreinen();
  const bronnen = [{ naam: `${bron.credit}, peiljaar per terrein`, url: bron.url, datum: bron.datum }];
  /* De gemeentecontext draagt haar EIGEN bronnen; zonder die regel zou een
     CBS-cijfer onder een IBIS-bronvermelding staan. */
  const ctxBronnen = [
    { naam: vestReg.bron, url: vestReg.bron_url, datum: vestReg.bron_datum },
    { naam: btReg.bron, url: btReg.bron_url, datum: btReg.bron_datum },
    { naam: nbReg.bron_netbeheergebieden, url: nbReg.bron_netbeheergebieden_url, datum: nbReg.bron_datum },
  ].filter((b) => b.naam && b.url);
  const lijst = alleTerreinen({ gemeenten });
  const perGemeente = new Map();
  for (const t of lijst) {
    if (!perGemeente.has(t.gemeente.gemeentecode)) perGemeente.set(t.gemeente.gemeentecode, []);
    perGemeente.get(t.gemeente.gemeentecode).push(t);
  }

  const geschreven = [];
  const overgeslagen = [];

  for (const t of lijst) {
    if (!motor.isIndex(t.route)) { overgeslagen.push({ route: t.route, waarom: 'geen INDEX-route' }); continue; }

    const r = t.rij;
    const naam = naamNet(t.naam);
    const g = t.gemeente;
    const gemeenteroute = `regios/${g.provincie_slug}/${g.slug}`;
    const heeftGemeentepagina = motor.isIndex(gemeenteroute);

    /* De buurterreinen in dezelfde gemeente, op netto oppervlak. Dit is de
       sterkste interne linkbron die deze familie heeft: hij bestaat altijd
       zodra de gemeente meer dan één terrein draagt, en hij verschilt per
       gemeente. */
    const buren = (perGemeente.get(g.gemeentecode) || [])
      .filter((x) => x.rin !== t.rin && motor.isIndex(x.route))
      .sort((a, b) => (b.rij.ha_netto || 0) - (a.rij.ha_netto || 0))
      .slice(0, 6);

    /* Dezelfde vorm als de gemeente- en provinciepagina's: de bestemming, de
       propositie en het label uit PROPOSITIES.gebied, met de route als
       herkomst en het ankerpunt van het formulier erachter. */
    const ctaUrl = `${href(PROPOSITIES.gebied.bestemming)}?van=${encodeURIComponent(t.route)}`
      + `&amp;p=${PROPOSITIES.gebied.propositie}#aanvraag`;

    const kernregel = [
      pos(r.ha_netto) ? `${ha(r.ha_netto)} netto` : null,
      r.vol === true ? 'vol' : (pos(r.ha_uitgeefbaar) ? `${ha(r.ha_uitgeefbaar)} uitgeefbaar` : null),
      echt(r.max_milieucategorie) ? `milieucategorie ${r.max_milieucategorie}` : null,
    ].filter(Boolean).join(' · ');

    const lead = `${naam} is een bedrijventerrein in ${g.naam}`
      + (echt(r.kern_naam) && naamNet(r.kern_naam) !== g.naam ? `, bij ${naamNet(r.kern_naam)}` : '')
      + `. Volgens het IBIS-register (peiljaar ${r.jaar}): ${kernregel || 'zie de cijfers hieronder'}. `
      + 'Hieronder staat wat die gegevens betekenen voor een energieplan op dit terrein, en wat er '
      + 'niet in de bron staat.';

    const antwoord = `${naam} ligt in de gemeente ${g.naam} (${g.provincie})`
      + (pos(r.ha_bruto) ? ` en beslaat volgens IBIS ${ha(r.ha_bruto)} bruto` : '')
      + (pos(r.ha_netto) ? `, waarvan ${ha(r.ha_netto)} netto uitgeefbaar terrein` : '')
      + '. '
      + (r.vol === true
        ? 'Het terrein is als vol aangemerkt: er is geen uitgeefbare grond meer. '
        : pos(r.ha_uitgeefbaar) ? `Er is nog ${ha(r.ha_uitgeefbaar)} uitgeefbaar. ` : '')
      + (echt(r.max_milieucategorie)
        ? `De hoogste toegelaten milieucategorie is ${r.max_milieucategorie}. ` : '')
      + (r.parkmanagement === true ? 'Er is parkmanagement. ' : '')
      + (r.verouderd === true ? 'Het terrein geldt in IBIS als verouderd. ' : '')
      + `Peiljaar ${r.jaar}.`;

    const ctx = {
      netbeheerder: (nbReg.per_gemeente || {})[g.gemeentecode] || null,
      vestigingen: (vestReg.per_gemeente || {})[g.gemeentecode] || null,
      takken: ((btReg.per_gemeente || {})[g.gemeentecode] || {}).takken || [],
    };

    const secties = [
      sectieOmvang(r, naam),
      sectieVorm(t.grens, r, naam),
      sectiePanden(t.panden, t.grens, r, naam),
      sectieDak(t.dak, r, naam),
      sectieGemeente(g, ctx, naam, ctxBronnen),
      sectieVormGevolg(t.grens, r, naam),
      sectiePandenGevolg(t.panden, t.grens, naam),
      sectieRuimte(r, naam, g.naam),
      sectieProfiel(t, r, naam, g.naam),
      sectieVeroudering(r, naam),
      sectieMilieucategorie(r, naam),
      sectieOrganisatie(r, naam),
      sectieOntsluiting(r, naam),
      sectieKansen(t.kansen, naam, motor, r),
      sectieNietGemeten(r, naam),
    ].filter(Boolean);

    const verwantGroepen = [];
    if (buren.length) {
      verwantGroepen.push({
        kop: `Andere bedrijventerreinen in ${g.naam}`,
        items: buren.map((x) => ({ route: x.route, naam: naamNet(x.naam) })),
      });
    }
    const oplossingen = [...new Set(t.kansen.flatMap((k) => k.oplossingen))]
      .map((o) => OPLOSSINGSROUTE[o]).filter(Boolean)
      .filter((o) => motor.isIndex(o.route));
    if (heeftGemeentepagina) {
      oplossingen.unshift({ route: gemeenteroute, naam: `Energie in ${g.naam}` });
    }
    if (oplossingen.length) {
      verwantGroepen.push({ kop: 'Wat hier kan werken', items: oplossingen.slice(0, 6) });
    }

    /* DE WEG OMHOOG, en zij is er met een meting bij gekomen. `INTERNE_LINKS`
       in pseo/publicatiegereed.mjs zet de ondergrens voor een gegenereerde
       pagina op 6 interne INDEX-links in <main>; gemeten op de eerste volledige
       run stond `gegenereerd_laagste` op 2, op terreinen die als ENIGE van hun
       gemeente zijn gekozen — die hebben geen buren om naar te verwijzen.

       Deze groep is geen vulling: de provinciepagina en de thematische hub zijn
       precies de twee pagina's waar een lezer heen wil die dit terrein heeft
       gezien en breder kijkt. De provincielink VERSCHILT per pagina (12
       waarden), dus hij voegt ook onderscheidende tekst toe in plaats van
       alleen gedeelde. */
    const omhoog = [
      heeftGemeentepagina ? null : { route: gemeenteroute, naam: `Energie in ${g.naam}` },
      { route: `regios/${g.provincie_slug}`, naam: `Energie in ${g.provincie}` },
      { route: 'sectoren/bedrijventerreinen', naam: 'Bedrijventerreinen en energie' },
      { route: 'energy-hubs', naam: 'Energy hubs en collectieve oplossingen' },
    ].filter(Boolean).filter((o) => motor.isIndex(o.route));
    if (omhoog.length) {
      verwantGroepen.push({ kop: 'Breder kijken', items: omhoog });
    }

    /* ══ LINKS DIE UIT DE GEMETEN GEGEVENS VAN DIT TERREIN VOLGEN ════════════
       HET DEFECT DAT HIERMEE WEGGAAT, en het is gemeten. Een terreinpagina had
       vier soorten interne links: de buren in dezelfde gemeente, de
       oplossingen die uit `kansen` volgen, de gemeente/provincie, en de
       thematische hub. Een terrein waarvan het register GEEN kans draagt én
       dat het enige gekozen terrein van zijn gemeente is, houdt daarvan vier
       over — onder de ondergrens van zes in `INTERNE_LINKS`. Gemeten op
       2026-12-11: 66 terreinen vielen daarop af, en 417 terreinen in het
       register dragen nul kansen.

       De oorzaak is een AFHANKELIJKHEID die er niet hoort te zijn: of deze
       pagina publiceerbaar is, hing af van of ANDERE terreinen al gepubliceerd
       waren. §3 van de twaalfde opdracht: "Voorkom dat publiceerbare
       bedrijventerreinen afhankelijk zijn van andere nog ongepubliceerde
       bedrijventerreinen."

       ELKE LINK HIER IS DOOR EEN GEMETEN VELD GERECHTVAARDIGD, en dat is de
       eis die dezelfde paragraaf stelt: "Geen kunstmatige of irrelevante links
       om een numerieke drempel te halen." Geen van deze regels staat er omdat
       er een link bij moest; elke regel noemt het veld waarop zij berust, en
       terreinen met andere gegevens krijgen andere links. Daarmee voegt deze
       groep ook ONDERSCHEIDENDE tekst toe in plaats van gedeelde — wat de
       overlapmeting verlaagt in plaats van verhoogt.

       Gekapt op vier, zodat de pagina geen linklijst wordt. */
    const uitGegevens = [
      /* Plat dak boven de PV-ondergrens die de daklaag zelf hanteert. */
      pos(t.dak?.dak_plat_m2) && pos(t.dak?.pv_ondergrens_m2)
        && t.dak.dak_plat_m2 >= t.dak.pv_ondergrens_m2
        ? { route: 'systeem-zonnepanelen', naam: 'Zonnepanelen op bedrijfsdak' }
        : null,
      /* Er is plat dak gemeten, ongeacht de ondergrens: de kennispagina gaat
         letterlijk over dakvlak op bedrijventerreinen. */
      pos(t.dak?.dak_plat_m2)
        ? { route: 'kennis/dakvlak-op-bedrijventerreinen', naam: 'Dakvlak op bedrijventerreinen' }
        : null,
      /* Het register merkt het terrein aan als vol: groei kan niet in
         oppervlak en moet dus uit de bestaande aansluiting komen. */
      r.vol === true
        ? {
          route: 'toepassingen/geen-extra-transportvermogen',
          naam: 'Groeien zonder extra transportvermogen',
        }
        : null,
      /* Er is uitgeefbare grond, dus er komt een nieuwe aansluiting bij. */
      pos(r.ha_uitgeefbaar)
        ? { route: 'kennis/netaansluiting-aanvragen', naam: 'Een netaansluiting aanvragen' }
        : null,
      /* Panden van voor 1992 in de gemeten pandenlaag, of het register merkt
         het terrein aan als verouderd. */
      pos(t.panden?.panden_voor_1992) || r.verouderd
        ? {
          route: 'verduurzaming-bedrijfspanden',
          naam: 'Verduurzaming van bestaande bedrijfspanden',
        }
        : null,
      /* Er is parkmanagement: een partij die collectief kan organiseren. */
      r.parkmanagement
        ? { route: 'energy-hubs', naam: 'Energy hubs en collectieve oplossingen' }
        : null,
      /* Zware milieucategorie: de sectorpagina over productie en industrie. */
      Number(r.max_milieucategorie) >= 4
        ? { route: 'sectoren/productie-en-industrie', naam: 'Productie en industrie' }
        : null,
    ].filter(Boolean).filter((o) => motor.isIndex(o.route));

    /* Geen pad twee keer: `telInterneLinks` telt unieke paden, dus een
       herhaling helpt de lezer niet en de ondergrens ook niet. */
    const alGelinkt = new Set(verwantGroepen.flatMap((gr) => gr.items.map((i) => i.route)));
    const nieuw = uitGegevens.filter((o) => !alGelinkt.has(o.route)).slice(0, 4);
    if (nieuw.length) {
      verwantGroepen.push({ kop: 'Wat hier van toepassing is', items: nieuw });
    }

    /* De vragen, één keer opgeschreven. `esc()` staat er NIET op: `faqSectie()`
       zet het antwoord in een <p> en `faqLd()` in een JSON-string, en poort 6
       vergelijkt de twee na het strippen van tags. Een dubbel geëscapete
       ampersand zou daar een verschil maken dat er inhoudelijk niet is. */
    const vragen = [
      {
        vraag: `Hoe groot is ${naam}?`,
        antwoord: pos(r.ha_bruto)
          ? `${ha(r.ha_bruto)} bruto${pos(r.ha_netto) ? ` en ${ha(r.ha_netto)} netto` : ''}, volgens IBIS met peiljaar ${r.jaar}.`
          : `Het IBIS-register draagt voor dit terrein geen bruto oppervlak, peiljaar ${r.jaar}.`,
      },
      {
        vraag: `Is er nog ruimte op ${naam}?`,
        antwoord: pos(r.ha_uitgeefbaar)
          ? `Volgens IBIS is er nog ${ha(r.ha_uitgeefbaar)} uitgeefbaar, peiljaar ${r.jaar}.`
          : r.vol === true
            ? `Nee. IBIS merkt het terrein aan als vol, peiljaar ${r.jaar}.`
            : `Het IBIS-register noemt geen uitgeefbare grond voor dit terrein, peiljaar ${r.jaar}.`,
      },
    ];

    const html = pagina({
      route: t.route,
      sjabloon: 'terrein',
      /* DE GEMEENTE HOORT IN DE TITEL, en poort 12 heeft dat gevonden: zonder
         haar deelden `ijsseldijk` in Capelle aan den IJssel en Kampen,
         `zeehaven-sloegebied` in Borsele en Vlissingen, en `west` in Pekela en
         Waadhoeke dezelfde <title>. Een terreinnaam is landelijk niet uniek —
         gemeten: 1.299 unieke titels op 1.302 pagina's — en een dubbele titel
         laat Google twee pagina's voor dezelfde zoekvraag tegen elkaar
         uitspelen. */
      titel: terreinTitel(naam, g.naam, 65, t.botst
        ? (echt(r.kern_naam) && naamNet(r.kern_naam) !== naam ? naamNet(r.kern_naam) : `RIN ${t.rin}`)
        : null),
      ogTitel: `${naam} — energie op het bedrijventerrein`,
      /* Geschreven voor de zoeker: scripts/seo/lib/zoekfragment.mjs. */
      beschrijving: omschrijvingTerrein({ naam, gemeente: g.naam, jaar: r.jaar }),
      kruimels: [
        { naam: 'Bedrijventerreinen', route: 'sectoren/bedrijventerreinen' },
        ...(heeftGemeentepagina ? [{ naam: g.naam, route: gemeenteroute }] : []),
      ],
      kruimelLabel: naam,
      /* DE WIJZIGINGSDATUM KOMT UIT DE VINGERAFDRUK, NIET UIT DE ROUTESET.
         HIER STOND `reg._gegenereerd`, EN DAT WAS EEN GEMETEN DEFECT. Die
         datum schuift op bij ELKE routesetwijziging (bouw-routes.mjs), en zij
         zat IN de bytes die `vingers.verwerk()` hasht. Gevolg: één terrein dat
         erbij komt of afvalt veranderde de hash van ALLE terreinpagina's, dus
         kreeg elke terreinpagina een nieuwe lastmod terwijl haar inhoud
         ongemoeid was. Gemeten in data/seo/vingerafdrukken.json op
         2026-12-12: 1.739 terreinrijen stonden alle op 2026-12-11, de datum
         van de routeset, tegen 181 op 12-07 en 176 op 12-08.

         Dat is precies de fout waarvoor qa-lastmod.mjs bestaat — zie de kop
         daar over b2de0c4, waar 34 sitemapregels hun datum uit een squash
         haalden — en genereer.mjs:239 draagt er een tweede geval van ("alle
         346 kregen daardoor gewijzigd = 2026-10-12").

         ALLE VIJF ANDERE PAGINAFAMILIES DOEN HET AL GOED: genereer.mjs zet op
         de regels 690, 965, 1083, 1544 en 1684 `VINGER_PLAATSHOUDER`. De
         vingerafdrukmodule hasht de uitvoer MET die plaatshouder op de plek
         van de datum en vult de datum daarna pas in (vingerafdruk.mjs:18-30,
         86, 103-129), zodat de hash datumonafhankelijk is en de datum alleen
         beweegt wanneer de INHOUD beweegt. De terreinfamilie sloot daar als
         enige op aan met een kant-en-klare datum, en omzeilde het mechanisme
         daarmee volledig.

         Deze regel zet haar op hetzelfde mechanisme als de rest. */
      gewijzigd: VINGER_PLAATSHOUDER,
      extraKnopen: [
        dienst(url(t.route), {
          naam: `Energieadvies voor ${naam}`,
          beschrijving: `Doorrekening van opslag, laden en opwek voor een vestiging op ${naam} in ${g.naam}.`,
          /* GEEN `gebied`. Zie de lange toelichting bij bouwGemeente() in
             genereer.mjs: `Service.areaServed` op een pagina zonder bewezen
             lokaal werk is gestructureerde data die de zichtbare tekst
             tegenspreekt, en dat is precies waar een doorway-sanctie op staat. */
          gebied: null,
        }),
        /* DE VRAGEN KOMEN UIT ÉÉN BRON, en dat is met een poort gevonden.
           Hier stonden twee lijsten: één voor de JSON-LD en één voor de
           zichtbare FAQ, met bijna dezelfde woorden. Poort 6 eist dat een
           FAQ-antwoord in de graaf LETTERLIJK op de pagina staat, en op twee
           terreinen liep het mis op één woord: de graaf zei "Het IBIS-register
           draagt voor dit terrein geen bruto oppervlak" en de pagina "Het
           register draagt...". Twee lijsten met dezelfde inhoud lopen altijd
           een keer uiteen; nu is er één. */
        faqLd(url(t.route), vragen),
      ].filter(Boolean),
      inhoud: [
        opening({
          kruimels: [
            { naam: 'Bedrijventerreinen', route: 'sectoren/bedrijventerreinen' },
            ...(heeftGemeentepagina ? [{ naam: g.naam, route: gemeenteroute }] : []),
          ],
          kruimelLabel: naam,
          h1: /bedrijventerrein|industrieterrein|bedrijvenpark|business ?park/i.test(naam)
            ? `Batterijopslag en laadpalen op ${naam} in ${g.naam}`
            : `Batterijopslag en laadpalen op bedrijventerrein ${naam} in ${g.naam}`,
          lead: esc(lead),
          naLead: bronregel(bronnen),
          acties: [
            `<a class="ve-btn ve-btn--primair ve-btn--lg" href="${ctaUrl}">${esc(PROPOSITIES.gebied.label)}${ic('pijl')}</a>`,
          ],
        }),
        directAntwoord({
          vraag: `Wat voor bedrijventerrein is ${naam}?`,
          antwoord: esc(antwoord),
          voorbehoud: 'Deze gegevens komen uit het IBIS-register met het peiljaar erbij; zij zeggen '
            + 'niets over een individueel pand, perceel of aansluiting op dit terrein, en niets over '
            + 'wat het net hier aankan.',
          bronnen,
        }),
        ...secties,
        faqSectie({ kop: `Vragen over ${naam}`, vragen, bronnen: bronnenVoor(r) }),
        verwant(verwantGroepen),
        conversie({
          kop: `Doorrekening voor uw vestiging op ${naam}`,
          tekst: 'Wij rekenen door wat uw aansluiting aankan, wat opslag aan piek wegneemt en wat er '
            + 'op uw dak past. Komt er geen werkbare opstelling uit, dan zeggen wij dat.',
          primair: {
            route: PROPOSITIES.gebied.bestemming,
            label: PROPOSITIES.gebied.label,
            query: { van: t.route, p: PROPOSITIES.gebied.propositie },
            anker: '#aanvraag',
          },
          secundair: heeftGemeentepagina
            ? { route: gemeenteroute, label: `Energie in ${g.naam}` }
            : { route: 'sectoren/bedrijventerreinen', label: 'Bedrijventerreinen en energie' },
        }),
      ],
    });

    schrijf(t.route, html);
    geschreven.push(t.route);
  }

  return { geschreven, overgeslagen, bron, onderscheidendeVelden };
}
