/* ============================================================================
   BLADKEURING — elke pagina van elke PDF, meetbaar
   ----------------------------------------------------------------------------
   WAAROM DIT BESTAAT. Elke opmaakfout die dit project tot nu toe heeft gehad,
   is gevonden door een PDF te openen en ernaar te kijken. De toetsen waren
   groen: 1.121 stuks, terwijl op blad 6 achtmaal een eenzame letter in de
   marge stond, een zin zonder punt doorliep in de volgende en een afronding
   "100 %" zei boven een tabel die 80 ontbrekende panden opsomde.

   Kijken schaalt niet. Eenentwintig rapportages met een bijlage zijn ruim
   driehonderd bladen, en bij de volgende ronde zijn het er meer. Wat een mens
   op een blad ziet, is grotendeels MEETBAAR: tekst die buiten de marge valt,
   een blad dat vrijwel leeg is, een kop die onderaan een blad alleen achter-
   blijft, een woord dat met een beletselteken eindigt, een getal zonder
   duizendscheiding, het woord `undefined`.

   WAT DIT NIET IS. Dit vervangt het kijken niet; het maakt het kijken gericht.
   Smaak, toon, of een tabel die inhoudelijk niets zegt — daar heeft een
   meting geen oordeel over. De keuring wijst de bladen aan die het bekijken
   waard zijn, en zegt waarom.

   DRIE SOORTEN BEVINDING, en het verschil is belangrijk:
     FOUT    het document is hiermee niet uitleverbaar
     LET_OP  een mens moet hiernaar kijken; het kan kloppen
     TELLING geen oordeel, alleen een getal dat je wilt weten

   DE MEETWIJZE. `pdftotext -bbox-layout` geeft per woord een rechthoek in
   punten. Daarmee is te zien waar tekst werkelijk staat, en niet waar de CSS
   belooft dat zij komt. Dat onderscheid is de kern: de opmaakfouten in dit
   project ontstonden allemaal in dat gat.
   ========================================================================== */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { basename } from 'node:path';

import {
  VASTGOEDTYPEN, binnenBladgrens, BLADSTAND, bandhaalbaarheid, BANDOORDEEL,
} from './contracten.mjs';

/* A4 in punten en de marges die render.mjs werkelijk aanhoudt.

   DEZE GETALLEN ZIJN GEMETEN EN NIET AANGENOMEN. De eerste versie van dit
   bestand zette de zijmarge op 18 mm omdat dat een redelijk getal leek; de
   keuring meldde daarop 374 woorden buiten het tekstvlak op dertien bladen,
   allemaal op precies 16,0 mm. De renderer houdt `padding:17mm 16mm 22mm`.

   Om te voorkomen dat deze twee uit elkaar lopen, leest `margesUitRenderer()`
   ze bij het toetsen rechtstreeks uit render.mjs. Wijzigt de opmaak, dan wordt
   de toets rood in plaats van dat de keuring stil het verkeerde vlak meet. */
const MM = 72 / 25.4;
const A4 = { breedte: 595.276, hoogte: 841.89 };
const MARGE = { boven: 17 * MM, onder: 22 * MM, links: 16 * MM, rechts: 16 * MM };

/* DE VOETBAND. De bladvoet staat met opzet ÍN de ondermarge: render.mjs zet
   hem op `position:absolute; bottom:10mm`. Gemeten op de gebiedsrapportage
   Arnhem staat hij met zijn onderkant op 11,3 mm en zijn bovenkant op 14,7 mm
   van de onderrand, op elk van de dertien bladen.

   Zonder dit onderscheid meldde de keuring dertien keer 'buiten het tekstvlak'
   voor iets wat precies op zijn plaats stond — en een keuring die op elk blad
   een onterechte fout geeft, wordt na één keer uitgezet. De band loopt van
   8 tot 18 mm: ruim om de gemeten voet heen, en nog altijd 4 mm onder het
   tekstvlak zodat echte overloop zichtbaar blijft. */
const VOETBAND = { van: 8 * MM, tot: 18 * MM };

/* Waaraan de voet te herkennen is, als extra grendel naast de positie: alleen
   deze twee vormen horen daar te staan. Komt er iets anders in die band, dan
   is dat wél een bevinding. */
const VOETTEKST = /^(blad \d+ van \d+|Vibe Energy|·|[\d]{1,2} \w+ \d{4}|bijlage)/i;

/**
 * De bladpadding zoals render.mjs hem in zijn stijlblad zet, in millimeter.
 * Geeft null als de regel niet te vinden is — dan is de opmaak verbouwd en
 * hoort de toets dat te melden in plaats van een getal te verzinnen.
 */
export function margesUitRenderer(bron) {
  const m = /padding:\s*(\d+(?:\.\d+)?)mm\s+(\d+(?:\.\d+)?)mm\s+(\d+(?:\.\d+)?)mm/.exec(String(bron || ''));
  if (!m) return null;
  return { boven: Number(m[1]), zij: Number(m[2]), onder: Number(m[3]) };
}

/* Hoeveel een woord buiten de marge mag steken voordat het telt. Een letter
   met een schreef of een afbreekstreepje steekt een fractie uit; drie punt is
   ruim een millimeter en vangt alleen echte overschrijdingen. */
const SPELING_PT = 3;

/* Onder hoeveel woorden een blad 'vrijwel leeg' heet. Gemeten op de bestaande
   rapportages: een normaal tekstblad draagt 180 tot 420 woorden, een blad met
   één tabel rond de 90. Veertig is dus ruim onder alles wat normaal is — maar
   een laatste blad van een module mag best licht zijn, en daarom is dit
   LET_OP en geen FOUT. */
const LEEG_ONDER_WOORDEN = 40;

export const ERNST = {
  FOUT: 'FOUT',
  LET_OP: 'LET_OP',
  TELLING: 'TELLING',
};

/* ==========================================================================
   DE TEKSTCONTROLES
   --------------------------------------------------------------------------
   Elk patroon hier staat voor een fout die werkelijk in een uitgeleverde PDF
   heeft gestaan. Een patroon zonder vindplaats hoort hier niet: dan is het
   een vermoeden en levert het ruis die ervoor zorgt dat niemand de uitkomst
   meer leest.
   ========================================================================== */
const TEKSTCONTROLES = [
  {
    sleutel: 'onopgeloste_waarde',
    ernst: ERNST.FOUT,
    /* `\b` VOOR EEN BLOKHAAK IS GEEN WOORDGRENS. Het eerste patroon was
       /\b(undefined|NaN|\[object Object\]|null)\b/ en dat vond "undefined"
       en "null" wél, maar "[object Object]" NOOIT — want tussen een spatie en
       een '[' staat geen woordgrens. Het patroon miste daarmee precies de
       fout die het bestaansrecht van deze controle is: "[object Object]"
       stond letterlijk in een uitgeleverde portefeuillerapportage.
       Het literal krijgt daarom zijn eigen tak, zonder grenzen eromheen. */
    patroon: /\[object [A-Z]\w*\]|\b(undefined|NaN|null)\b/g,
    waarom: 'een waarde uit de code staat onvertaald op het blad',
    /* VINDPLAATS: de portefeuillerapportage toonde "[object Object]" doordat
       een veld `melding` heette en de renderer `waarom` las. */
  },
  {
    sleutel: 'sjabloonrest',
    ernst: ERNST.FOUT,
    patroon: /\$\{[^}]*\}|\{\{[^}]*\}\}/g,
    waarom: 'een sjabloonplaatshouder is niet ingevuld',
  },
  {
    sleutel: 'getal_zonder_scheiding',
    ernst: ERNST.LET_OP,
    /* Vijf cijfers of meer aaneen, maar NIET als het een jaartal, een
       postcode, een BAG-identificatie of een bedrag met decimalen is. De
       BAG-identificatie is zestien cijfers en komt in de bijlage voor; die
       hoort juist ongescheiden te blijven. */
    patroon: /(?<![\d.,])\d{5,8}(?![\d.,])/g,
    uitzondering: (treffer, regel) =>
      /identificatie|BAG|pandid|vbo|EAN|postcode|nummeraanduiding|dataversie|dv[0-9]+-|SHA|hash|tabel|dataset|CBS|StatLine/i.test(regel)
      /* Een CBS-tabelcode als '81575NED' is een naam en geen hoeveelheid. */
      || new RegExp(`${treffer}[A-Z]{2,}`).test(regel)
      /* Een reeks cijfers binnen een hexadecimale sleutel is geen getal.
         GEMETEN: de dataversie `dv1-76e9db6f1cd08936` leverde '08936' op. */
      /* CIJFERS DIE AAN EEN GROTER TEKEN VASTZITTEN, ZIJN GEEN GETAL.
         Een hoeveelheid staat los tussen spaties: '17.734 m²'. Zit de reeks
         vast aan een letter, een koppelteken of een onderstreep, dan is zij
         deel van een identificatie: 'dv1-76e9db6f1cd08936',
         'gmb-2024-436255', '81575NED'. Dit vervangt de eerdere, engere
         hexadecimale toets. */
      || new RegExp(`[\\w-]${treffer}|${treffer}[\\w-]`).test(regel)
      /* Een coördinaat is een plaats en geen hoeveelheid; een duizendpunt
         erin zou hem onleesbaar maken. GEMETEN: de omhullende rechthoek van
         Arnhem staat als '183548, 438459, 196442, 454549' in de bijlage.

         Op het label alleen toetsen is niet genoeg: `pdftotext -layout` zet
         de labelkolom en de getallenkolom soms op dezelfde uitvoerregel en
         soms niet, afhankelijk van de kolombreedte. Daarom ook een toets op
         de VORM — drie of meer getallen van zes cijfers op een rij is een
         coördinatenreeks en geen hoeveelheid. */
      || /rechthoek|co.rdinaat|\bRD\b|bbox|EPSG|rijksdriehoek/i.test(regel)
      || /(\b\d{6}\b[,\s]+){2,}\b\d{6}\b/.test(regel)
      /* Een wetsidentificatie als BWBR0045194 is een naam. */
      || new RegExp(`[A-Z]{2,}0*${treffer}`).test(regel)
      || treffer.length > 8,
    waarom: 'een getal van vijf cijfers of meer zonder duizendscheiding',
    /* VINDPLAATS: "dit gebied heeft 93276 panden en het budget staat op 2000"
       — een `waarom` uit een adapter die letterlijk op het blad belandde. */
  },
  {
    sleutel: 'afgekapt_woord',
    ernst: ERNST.LET_OP,
    /* Een beletselteken DIRECT achter letters. Een nette afkapping van deze
       engine zet er een spatie voor — zie `kort()` in module-infrastructuur —
       juist zodat dit onderscheid meetbaar is. Zonder die afspraak is uit de
       tekst alleen niet te zien of 'niet…' een afgekapt woord is of het hele
       woord 'niet' gevolgd door een afkapping. */
    patroon: /[a-zà-ÿ]{2}…/g,
    waarom: 'een afkapping valt midden in een woord',
    /* VINDPLAATS: "dan wordt geen trans…" in de infrastructuurtabel. */
  },
  {
    sleutel: 'zin_zonder_punt',
    ernst: ERNST.LET_OP,
    /* DEZE CONTROLE IS OMGEKEERD TEN OPZICHTE VAN DE EERSTE OPZET, en dat is
       het hele punt.

       Eerst stond hier: een kleine letter, een spatie, een hoofdletter — met
       een lijst eigennamen als uitzondering. Op één rapportage leverde dat
       drie meldingen op en alle drie waren vals: 'provincie Gelderland',
       'het Europees Parlement', 'omgeving Energie Dataportaal'. De lijst
       eigennamen zou dan moeten groeien met elke plaatsnaam, elk register en
       elke regeling van Nederland en Europa. Dat is geen controle maar een
       woordenboek, en het is nooit af.

       Omgekeerd is het eenvoudig EN scherp: een zin die zonder punt doorloopt
       in de volgende begint bijna altijd met een van een handvol Nederlandse
       zinsopeners. Juist die woorden staan zelden midden in een zin met een
       hoofdletter. Het echte geval — "…staat achter in de rij Dat raakt
       optimalisatie…" — valt er precies onder. */
    patroon: new RegExp(
      `\\b[a-zà-ÿ]{3,} (${[
        'Dat', 'Dit', 'Deze', 'Die', 'Daarom', 'Daarmee', 'Daardoor', 'Daarbij',
        'Hierdoor', 'Hiermee', 'Hierbij', 'Zonder', 'Wanneer', 'Zodra',
        'Wij', 'Ook', 'Maar', 'Want', 'Dus', 'Toch', 'Alleen', 'Bovendien',
      ].join('|')})\\b`,
      'g',
    ),
    waarom: 'twee zinnen lijken aaneengeplakt zonder punt',
    /* VINDPLAATS: "…staat achter in de rij Dat raakt optimalisatie…" */
  },
  {
    sleutel: 'dubbele_spatie',
    ernst: ERNST.LET_OP,
    patroon: / {3,}/g,
    uitzondering: () => true, /* in een tabel is uitlijning met spaties normaal */
    waarom: 'drie of meer spaties achter elkaar',
  },
];

/* Woorden die legitiem met een hoofdletter midden in een zin staan. Deze lijst
   is bewust kort en expliciet: hij groeit alleen met wat werkelijk in een
   rapportage voorkomt. */
const EIGENNAMEN = new Set([
  'Vibe', 'Energy', 'Home', 'Liander', 'Enexis', 'Stedin', 'Westland', 'Rendo',
  'Coteq', 'Enduris', 'TenneT', 'Nederland', 'Nederlandse', 'Europese', 'Basis',
  'Basisregistratie', 'Kadaster', 'PDOK', 'CBS', 'RVO', 'ACM', 'KOOP', 'BAG',
  'EAN', 'PVGIS', 'Arnhem', 'Rotterdam', 'Amsterdam', 'Utrecht', 'Eindhoven',
  'Nijmegen', 'Zwolle', 'Breda', 'Tilburg', 'Groningen', 'Haag', 'Cuijk',
  'Dat', 'Die', 'Dit', 'Deze', 'Een', 'Het', 'De', 'Wij', 'Zij', 'Uw', 'LET',
  'Samen', 'Wat', 'Waar', 'Wie', 'Hoe', 'Als', 'Of', 'En', 'Voor', 'Bij',
]);

/* ==========================================================================
   DE PDF UITLEZEN
   ========================================================================== */

/**
 * De woorden van een PDF met hun rechthoek, per blad.
 *
 * `pdftotext -bbox-layout` levert XHTML met <page>, <block>, <line> en <word>,
 * elk met left/top/right/bottom in punten. Wij lezen alleen wat wij nodig
 * hebben; een volledige XML-ontleding zou een afhankelijkheid toevoegen voor
 * vier attributen.
 */
function bladenUitPdf(pad) {
  const xml = execFileSync('pdftotext', ['-bbox-layout', pad, '-'], {
    encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
  });

  const bladen = [];
  const bladPatroon = /<page width="([\d.]+)" height="([\d.]+)">([\s\S]*?)<\/page>/g;
  let b;
  while ((b = bladPatroon.exec(xml)) !== null) {
    const breedte = Number(b[1]);
    const hoogte = Number(b[2]);
    const woorden = [];
    const woordPatroon =
      /<word xMin="([\d.-]+)" yMin="([\d.-]+)" xMax="([\d.-]+)" yMax="([\d.-]+)">([\s\S]*?)<\/word>/g;
    let w;
    while ((w = woordPatroon.exec(b[3])) !== null) {
      woorden.push({
        x: Number(w[1]), y: Number(w[2]),
        x2: Number(w[3]), y2: Number(w[4]),
        tekst: ontsnap(w[5]),
      });
    }
    bladen.push({ nummer: bladen.length + 1, breedte, hoogte, woorden });
  }
  return bladen;
}

function ontsnap(s) {
  return String(s)
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'");
}

/**
 * De platte tekst per blad, met regeleinden. Voor de tekstcontroles: die
 * werken op zinnen en niet op losse woorden.
 */
function tekstPerBlad(pad) {
  const ruw = execFileSync('pdftotext', ['-layout', pad, '-'], {
    encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
  });
  /* \f is de bladscheiding die pdftotext zet. */
  return ruw.split('\f').filter((t, i, a) => i < a.length - 1 || t.trim());
}

/* ============================================================================
   DE BLADGRENS VAN §30, OP HET DOCUMENT DAT ER WERKELIJK UITKOMT
   ----------------------------------------------------------------------------
   `binnenBladgrens()` in contracten.mjs had tot hier NUL functionele
   aanroepers: alleen zijn eigen toets las hem. Een streefwaarde die geen enkele
   poort ooit tegen een document legt, is geen streefwaarde maar een getal in
   een bestand. Hier wordt hij tegen de PDF gelegd, en dat is de enige plaats in
   de keten waar het ECHTE bladaantal bekend is — de opmaakschatting kan er
   naast zitten, de PDF niet.

   HET TYPE KOMT UIT DE PDF ZELF en niet uit een parameter. `render.mjs` zet het
   typelabel als vlag op de omslag; gemeten op de voorbeeldenset staat daar
   'GEBIEDSRAPPORTAGE', 'APPARTEMENTENCOMPLEX', 'BEDRIJFSPAND', 'INDIVIDUEEL
   APPARTEMENT' en 'VERENIGING VAN EIGENAARS' — de labels uit `VASTGOEDTYPEN`,
   in kapitalen. Daarmee hoeft geen aanroeper iets mee te geven en werkt de
   controle op elke PDF die deze motor heeft gemaakt, ook op een PDF die al in
   een map staat.

   DIT IS EEN MELDING EN GEEN AFKEURING. §30 zegt letterlijk "Streef naar" en in
   dezelfde paragraaf "Verwijder geen essentiële informatie om een paginalimiet
   te halen". Een FOUT hierop zou een document tegenhouden dat te veel waars
   bevat, en dat is precies wat §30 verbiedt. De ernst is daarom LET_OP, en
   `binnenBladgrens()` draagt zelf `blokkerend: false`.

   NIET GETOETST IS GEEN BEVINDING, MAAR WORDT WEL GETELD. §30 noemt voor zeven
   van de dertien vastgoedtypen geen getal, en voor de technische bijlage al
   helemaal niet — die vraagt §30 juist als uitwijk. Een LET_OP per document
   voor "hier is geen band" zou over zesentwintig documenten pure ruis zijn.
   Maar stil zwijgen is erger: dan is "er is geen band" niet te onderscheiden
   van "de band is gehaald". Daarom telt `keurAlles()` de standen apart, zodat
   zichtbaar blijft hoeveel documenten ongetoetst zijn gebleven.
   ========================================================================== */

/* De vlag die render.mjs op de omslag van een technische bijlage zet. Een
   bijlage heeft geen bladband: §30 wil juist dat methodologie en detailtabellen
   daarheen verhuizen, en een grens erop zou die uitwijk weer dichtzetten. */
const BIJLAGEVLAG = 'TECHNISCHE BIJLAGE';

/* Label in kapitalen → de sleutel uit VASTGOEDTYPEN. Afgeleid uit de tabel en
   NIET met de hand overgeschreven: een tweede handlijst naast een bestaande
   tabel loopt uiteen zodra er een type bijkomt, en dan valt dat type stil in
   'niet getoetst'. */
const TYPE_UIT_VLAG = new Map(
  Object.entries(VASTGOEDTYPEN).map(([sleutel, t]) => [t.label.toUpperCase(), sleutel]),
);

/**
 * Het vastgoedtype zoals het op de omslag van dit document staat.
 *
 * @param {string} eersteBlad  de platte tekst van blad 1
 * @returns {{type: string|null, bijlage: boolean, vlag: string|null}}
 */
export function typeUitOmslag(eersteBlad) {
  const regels = String(eersteBlad || '').split('\n')
    .map((r) => r.trim()).filter(Boolean);
  for (const r of regels) {
    if (r.toUpperCase() === BIJLAGEVLAG) return { type: null, bijlage: true, vlag: r };
    const sleutel = TYPE_UIT_VLAG.get(r.toUpperCase());
    /* OP DE HELE REGEL EN NIET OP EEN DEEL ERVAN. De ondertitel onder de vlag
       begint met hetzelfde label in gewone schrijfwijze — 'Gebiedsrapportage ·
       gemeente Arnhem' — en een gedeeltelijke match zou die regel ook als vlag
       lezen. Dat maakt hier geen verschil in uitkomst, maar wel zodra een
       ondertitel ooit een ander type noemt dan de omslag. */
    if (sleutel) return { type: sleutel, bijlage: false, vlag: r };
  }
  return { type: null, bijlage: false, vlag: null };
}

/**
 * De stand van dit document tegen de bladband van §30.
 *
 * @param {string} eersteBlad  platte tekst van blad 1
 * @param {number} bladen      het ECHTE aantal PDF-pagina's, omslag erbij
 */
export function bladgrensVan(eersteBlad, bladen) {
  const { type, bijlage, vlag } = typeUitOmslag(eersteBlad);
  if (bijlage) {
    return {
      stand: BLADSTAND.NIET_GETOETST, type: null, bijlage: true, inhoud: null,
      grens: null, blokkerend: false,
      waarom: '§30 geeft geen bladbereik voor een technische bijlage; hij vraagt juist dat '
        + 'methodologie en detailtabellen daarheen verhuizen',
    };
  }
  if (!type) {
    return {
      stand: BLADSTAND.NIET_GETOETST, type: null, bijlage: false, inhoud: null,
      grens: null, blokkerend: false,
      waarom: vlag
        ? `'${vlag}' is geen label uit VASTGOEDTYPEN, dus er is geen band om tegen te leggen`
        : 'op blad 1 staat geen typevlag; zonder type is er geen band om tegen te leggen',
    };
  }
  return { ...binnenBladgrens(type, bladen), type, bijlage: false };
}

/* ============================================================================
   HOEVEEL INHOUD ER WERKELIJK OP DE BLADEN STAAT — UIT DE PDF ZELF
   ----------------------------------------------------------------------------
   WAAROM DIT ER BIJ MOET. `bladgrensVan()` hierboven meldt BOVEN_STREEF en
   noemt een getal. Wat die melding niet kan zeggen, is waar die bladen zitten,
   en dat is het verschil tussen twee totaal verschillende opdrachten:

     de inhoud past binnen de band, maar de bladvuller laat wit achter
       → een renderprobleem; er hoeft geen woord weg
     de inhoud past ook bij volmaakte bladvulling niet binnen de band
       → een redactionele keuze; §30 vraagt dan verplaatsen naar de bijlage

   Reviewbevinding 26 liet precies dat besluit open: "eerst moet vaststaan of
   de BAND of het RAPPORT verkeerd is". Zonder een inhoudsmaat is dat besluit
   niet te meten, en met de maat is het een rekensom.

   DE MAAT KOMT UIT DE PDF EN NIET UIT EEN PARAMETER, en dat is met opzet. De
   browsermeting van `meet.mjs` kent dezelfde getallen, maar die is alleen
   beschikbaar op het moment van genereren; `keur-bladen.mjs` krijgt een MAP met
   PDF's en niets anders. Een poort die om een meting vraagt die haar aanroeper
   niet heeft, draait nooit. `pdftotext -bbox-layout` geeft per woord een
   rechthoek, dus de bezette hoogte van een blad is af te lezen uit het laagste
   woord BOVEN de voetband.

   WAT ER WORDT GETELD. Per inhoudsblad: van de bovenmarge tot de onderkant van
   het laagste woord dat niet in de voetband staat. Dat is de bezette hoogte —
   inclusief het wit tussen de blokken, want dat wit is opmaak en geen
   verspilling. De omslag telt niet mee: die draagt met opzet weinig tekst en is
   geen inhoudsblad (zie `BLADGRENZEN`).

   WAT DEZE MAAT NIET IS. Zij is een ONDERGRENS van de inhoud: een blok dat op
   het volgende blad begint, laat hier wit achter dat in de maat niet voorkomt.
   Daardoor kan `bandhaalbaarheid()` de inhoud onderschatten en dus eerder
   'versnippering' dan 'te veel inhoud' zeggen. Dat is de goede kant om op te
   missen: zij beschuldigt het document niet van te veel inhoud zolang dat niet
   vaststaat.
   ========================================================================== */

/* DE GEOMETRISCHE HOOGTE EN NIET HET BUDGET VAN DE BLADVULLER, en dat is een
   keuze met gevolgen. `render.mjs` rekent met `BLADHOOGTE_MM - 18`: 239 mm, met
   18 mm speling omdat een browser een blok een paar millimeter hoger kan maken
   dan de schatting. Het TEKSTVLAK van een A4 met deze marges is 258 mm.

   `bandhaalbaarheid()` vraagt: past deze inhoud bij volmaakte bladvulling? Dat
   is een vraag over wat een blad FYSIEK kan dragen, niet over de marge die de
   vuller voor zichzelf houdt. Met 239 zou die speling als 'te veel inhoud'
   lezen — 19 mm per blad, over acht bladen ruim een half blad — en dan zou de
   poort de redactie aanspreken op een reserve van de renderer.

   Gemeten verschil op de voorbeeldenset: met 258 mm komen acht van de tien uit
   op VERSNIPPERING en twee op TE_VEEL_INHOUD. */
const BLADBUDGET_MM = (A4.hoogte - MARGE.boven - MARGE.onder) / MM;

/* GEËXPORTEERD voor de aanroeper die de inhoudshoogte NIET uit een PDF haalt
   maar uit de browsermeting van de bladvuller — zie de §30-regel in cli.mjs.
   Die aanroeper moet dezelfde fysieke maat gebruiken als deze keuring, anders
   geven twee metingen van hetzelfde document een ander oordeel. */
export const BLADVLAK_BUDGET_MM = BLADBUDGET_MM;

/**
 * De bezette hoogte van de INHOUDSbladen van dit document, in millimeter.
 *
 * @param {{nummer: number, hoogte: number, woorden: object[]}[]} bladen
 * @returns {{inhoudMm: number|null, bladen: number, perBlad: number[]}}
 *   `inhoudMm` is null wanneer er geen enkel inhoudsblad met tekst is — dan is
 *   er niets gemeten, en dat is geen nul.
 */
export function bezetteHoogte(bladen) {
  const perBlad = [];
  for (const blad of bladen || []) {
    /* Blad 1 is de omslag. */
    if (blad.nummer <= 1) continue;
    const boven = blad.woorden.filter((w) => w.tekst?.trim()
      && (blad.hoogte - w.y2) > VOETBAND.tot);
    if (!boven.length) { perBlad.push(0); continue; }
    const laagste = Math.max(...boven.map((w) => w.y2));
    perBlad.push(Math.max(0, (laagste - MARGE.boven) / MM));
  }
  const som = perBlad.reduce((n, x) => n + x, 0);
  if (!perBlad.length || som <= 0) return { inhoudMm: null, bladen: perBlad.length, perBlad };
  return { inhoudMm: som, bladen: perBlad.length, perBlad };
}

/**
 * De bevinding die bij een bladgrensstand hoort, of `null` wanneer er niets te
 * melden is.
 *
 * STAAT APART OM MEETBAAR TE ZIJN, en dat is geen netheid. In `keurPdf()`
 * verweven was deze regel alleen te toetsen door de BRONTEKST te lezen, en een
 * gerichte mutatieproef bewees het gat: `stand === BOVEN_STREEF || false` liet
 * alle toetsen groen, want de brontekst waarop zij zochten stond er nog. Een
 * grendel die alleen in een patroon op zijn eigen bron wordt gemeten, is geen
 * grendel. Nu kan een toets de uitkomst zelf vragen, zonder dat er een PDF
 * hoeft te bestaan.
 *
 * LET_OP EN NOOIT FOUT: §30 verbiedt in dezelfde paragraaf om voor een
 * paginalimiet informatie weg te halen.
 *
 * @param {object} bladgrens  uitkomst van `bladgrensVan()`
 * @param {number} bladen     het aantal pagina's, voor de vindplaats
 */
export function bladgrensBevinding(bladgrens, bladen, haalbaarheid = null) {
  const stand = bladgrens?.stand;
  if (stand !== BLADSTAND.BOVEN_STREEF && stand !== BLADSTAND.ONDER_STREEF) return null;
  /* HET OORDEEL ERBIJ, zodra het is gemeten. Zonder dat is de melding een
     getal; met dat erbij is zij een opdracht aan óf de bladvuller óf de
     redactie. Is er niets gemeten, dan staat er niets bij — en nooit een
     oordeel dat niet is gemeten. */
  const erbij = haalbaarheid && haalbaarheid.oordeel !== BANDOORDEEL.NIET_GEMETEN
    ? ` — ${haalbaarheid.oordeel}: ${haalbaarheid.waarom}`
    : '';
  return {
    ernst: ERNST.LET_OP,
    blad: bladen,
    sleutel: 'bladgrens',
    oordeel: haalbaarheid?.oordeel || BANDOORDEEL.NIET_GEMETEN,
    wat: `${bladgrens.waarom} (type '${bladgrens.type}', ${bladen} pagina's)${erbij}`,
  };
}

/**
 * De volledige §30-stand van één document: de band, de gemeten inhoudshoogte
 * en het oordeel over de oorzaak.
 *
 * STAAT APART OM BEHOORLIJK TE TOETSEN, om precies de reden die een regel
 * hoger bij `bladgrensBevinding()` staat: in `keurPdf()` verweven was deze
 * aansluiting alleen te meten door een PDF op schijf te zetten, en een
 * mutatieproef bewees het gat — `inhoudMm: null, budgetMm: 0` meegeven liet
 * alle toetsen groen, want geen enkele toets vroeg de UITKOMST. Nu kan een
 * toets synthetische bladen aanbieden en het oordeel terugvragen.
 *
 * @param {string} eersteBlad   platte tekst van blad 1 (de omslag)
 * @param {object[]} bladen     de bladen met hun woordrechthoeken
 * @param {{vullerBudgetMm?: number|null}} opties
 *   `vullerBudgetMm` is de bladhoogte waarmee de BLADVULLER rekent. Hij komt
 *   als PARAMETER en niet uit een import, om dezelfde reden waarom
 *   `margesUitRenderer()` de brontekst krijgt aangeleverd: deze laag meet en
 *   oordeelt, en hangt met opzet niet aan render.mjs. `null` is NIET GEMETEN —
 *   dan is de uitkomst precies zoals zij zonder deze parameter was.
 * @returns {{bladgrens: object, bezet: object, haalbaarheid: object}}
 */
export function bandstandVan(eersteBlad, bladen, { vullerBudgetMm = null } = {}) {
  const aantal = Array.isArray(bladen) ? bladen.length : 0;
  const bladgrens = bladgrensVan(eersteBlad, aantal);
  const bezet = bezetteHoogte(bladen);
  const haalbaarheid = bandhaalbaarheid(bladgrens.type, {
    inhoudMm: bezet.inhoudMm, budgetMm: BLADBUDGET_MM, bladen: bezet.bladen, vullerBudgetMm,
  });
  return { bladgrens, bezet, haalbaarheid };
}

/* ==========================================================================
   DE CONTROLES
   ========================================================================== */

/** Valt er tekst buiten het tekstvlak? */
function buitenDeMarge(blad) {
  const links = MARGE.links - SPELING_PT;
  const rechts = blad.breedte - MARGE.rechts + SPELING_PT;
  const boven = MARGE.boven - SPELING_PT;
  const onder = blad.hoogte - MARGE.onder + SPELING_PT;

  /* De voetregel: de onderste regel van het blad, mits hij in de voetband
     valt. Die regel wordt niet aan de ondergrens getoetst — alleen aan de
     zijkanten, want ook een voet mag niet buiten het blad lopen. */
  const inVoetband = (w) => {
    const vanOnder = blad.hoogte - w.y2;
    return vanOnder >= VOETBAND.van && vanOnder <= VOETBAND.tot;
  };
  const voetWoorden = blad.woorden.filter((w) => w.tekst.trim() && inVoetband(w));
  const voetIsEcht = voetWoorden.length > 0
    && voetWoorden.some((w) => VOETTEKST.test(w.tekst.trim()));

  const uit = [];
  for (const w of blad.woorden) {
    if (!w.tekst.trim()) continue;
    const isVoet = voetIsEcht && inVoetband(w);
    const kanten = [];
    if (w.x < links) kanten.push(`links (${(w.x / MM).toFixed(1)} mm)`);
    if (w.x2 > rechts) kanten.push(`rechts (${((blad.breedte - w.x2) / MM).toFixed(1)} mm over)`);
    if (w.y < boven) kanten.push('boven');
    if (!isVoet && w.y2 > onder) {
      kanten.push(`onder (${((blad.hoogte - w.y2) / MM).toFixed(1)} mm van de rand)`);
    }
    if (kanten.length) uit.push({ woord: w.tekst, kanten });
  }
  return uit;
}

/**
 * Blijft er onderaan een blad een kop alleen achter?
 *
 * Een kop is hier: de laatste tekstregel van het blad, in een lettergrootte
 * die boven het gemiddelde ligt, zonder afsluitend leesteken. Dat is geen
 * waterdichte definitie — vandaar LET_OP — maar hij vangt de echte gevallen,
 * want een losse kop onderaan een blad is bijna altijd ook kort.
 */
function wezeKop(blad) {
  const regels = new Map();
  for (const w of blad.woorden) {
    const sleutel = Math.round(w.y / 2);
    if (!regels.has(sleutel)) regels.set(sleutel, []);
    regels.get(sleutel).push(w);
  }
  const gesorteerd = [...regels.entries()].sort((a, b) => a[0] - b[0]);
  if (gesorteerd.length < 3) return null;

  const laatste = gesorteerd[gesorteerd.length - 1][1];
  const tekst = laatste.map((w) => w.tekst).join(' ').trim();

  /* De voettekst van het blad telt niet mee: die staat er op elk blad. */
  if (/blad \d+ van \d+|Vibe Energy ·/.test(tekst)) {
    if (gesorteerd.length < 4) return null;
    return wezeKopOp(gesorteerd.slice(0, -1));
  }
  return wezeKopOp(gesorteerd);
}

function wezeKopOp(regels) {
  const hoogte = (r) => Math.max(...r.map((w) => w.y2 - w.y));
  const alle = regels.map((r) => hoogte(r[1]));
  const gemiddeld = alle.reduce((s, h) => s + h, 0) / alle.length;

  const laatsteRegel = regels[regels.length - 1][1];
  const tekst = laatsteRegel.map((w) => w.tekst).join(' ').trim();
  const h = hoogte(laatsteRegel);

  if (h > gemiddeld * 1.25 && tekst.length < 80 && !/[.!?:]$/.test(tekst)) {
    return tekst;
  }
  return null;
}

/* ==========================================================================
   DE KEURING
   ========================================================================== */

/**
 * Keurt één PDF, blad voor blad.
 *
 * @param {string} pad   absoluut pad naar de PDF
 * @returns {object} { bestand, bladen, bevindingen, telling }
 */
export function keurPdf(pad, { vullerBudgetMm = null } = {}) {
  if (!existsSync(pad)) {
    return {
      bestand: basename(pad),
      bladen: 0,
      bevindingen: [{ ernst: ERNST.FOUT, blad: null, sleutel: 'ontbreekt', wat: `${pad} bestaat niet` }],
      telling: {},
      /* NIET `null` EN NIET WEGLATEN. Een aanroeper die de standen telt, moet
         een ontbrekend document kunnen onderscheiden van een document zonder
         band; zonder dit veld zou `uit.bladgrenzen` de noemer verliezen. */
      bladgrens: {
        stand: BLADSTAND.NIET_GETOETST, type: null, bijlage: false, inhoud: null,
        grens: null, blokkerend: false,
        waarom: 'het bestand bestaat niet, dus er is geen bladaantal gemeten',
      },
    };
  }

  const bladen = bladenUitPdf(pad);
  const teksten = tekstPerBlad(pad);
  const bevindingen = [];

  /* De bladmaat zelf. Een rapportage die niet op A4 staat, is geen
     rapportage maar een ongeluk. */
  for (const blad of bladen) {
    const goedeMaat = Math.abs(blad.breedte - A4.breedte) < 2 && Math.abs(blad.hoogte - A4.hoogte) < 2;
    if (!goedeMaat) {
      bevindingen.push({
        ernst: ERNST.FOUT, blad: blad.nummer, sleutel: 'bladmaat',
        wat: `${blad.breedte.toFixed(0)}×${blad.hoogte.toFixed(0)} pt in plaats van A4`,
      });
    }

    const uit = buitenDeMarge(blad);
    if (uit.length) {
      bevindingen.push({
        ernst: ERNST.FOUT, blad: blad.nummer, sleutel: 'buiten_de_marge',
        wat: `${uit.length} woord(en) buiten het tekstvlak: `
          + uit.slice(0, 3).map((u) => `'${u.woord}' ${u.kanten.join(' en ')}`).join('; '),
      });
    }

    /* EEN BLAD MET ALLEEN EEN VOETREGEL IS EEN GESPLITST BLAD, en dat is
       een FOUT en geen waarschuwing.

       GEMETEN: blad 10 van de gebiedsrapportage Arnhem werd 304,1 mm op een
       bladhoogte van 296. De printer knipte hem in tweeën en het tweede stuk
       droeg één creditregel plus de voetregel van blad 10 — met de rest van
       het papier leeg eronder en een paginateller die 'blad 10 van 12' zei
       terwijl het document dertien vellen telde.

       Deze controle vangt dat ook wanneer er niets anders overloopt: valt er
       nauwelijks tekst buiten de voetband, dan is dit geen blad maar het
       restant van het vorige. */
    const inhoud = blad.woorden.filter((w) => {
      if (!w.tekst.trim()) return false;
      const vanOnder = blad.hoogte - w.y2;
      return vanOnder > VOETBAND.tot;
    }).length;

    if (inhoud <= 4) {
      bevindingen.push({
        ernst: ERNST.FOUT, blad: blad.nummer, sleutel: 'gesplitst_blad',
        wat: `dit blad draagt ${inhoud} woorden boven de voetregel; `
          + 'het is vrijwel zeker het restant van een blad dat te hoog werd',
      });
    } else if (inhoud < LEEG_ONDER_WOORDEN && blad.nummer > 1) {
      /* Blad 1 is de omslag en draagt met opzet weinig tekst: een titel, een
         adres, een datum en vier kenmerken. Gemeten: 35 woorden. Hem elke
         keuring als 'bijna leeg' melden levert ruis op een blad dat precies
         is zoals het bedoeld is. */
      bevindingen.push({
        ernst: ERNST.LET_OP, blad: blad.nummer, sleutel: 'bijna_leeg',
        wat: `${inhoud} woorden op dit blad`,
      });
    }

    const kop = wezeKop(blad);
    if (kop) {
      bevindingen.push({
        ernst: ERNST.LET_OP, blad: blad.nummer, sleutel: 'losse_kop',
        wat: `'${kop}' staat als laatste op het blad, zonder tekst eronder`,
      });
    }
  }

  /* De tekstcontroles, per blad zodat de bevinding een bladnummer draagt. */
  teksten.forEach((tekst, i) => {
    for (const c of TEKSTCONTROLES) {
      const regels = tekst.split('\n');
      for (let r = 0; r < regels.length; r += 1) {
        const regel = regels[r];
        const treffers = regel.match(c.patroon);
        if (!treffers) continue;
        /* EEN AFGEBROKEN IDENTIFICATIE IS GEEN GETAL. GEMETEN: het
           publicatiekenmerk 'gmb-2025-468361' breekt in een smalle tabelcel
           na het koppelteken, en dan staat '468361' alleen op de volgende
           regel. Zonder de vorige regel is dat niet van een hoeveelheid te
           onderscheiden. Eindigt die op een koppelteken, dan hoort dit getal
           bij het woord ervoor. */
        const vorige = r > 0 ? regels[r - 1].trimEnd() : '';
        if (/[-/]$/.test(vorige)) continue;
        for (const t of treffers) {
          if (c.uitzondering && c.uitzondering(t, regel)) continue;
          bevindingen.push({
            ernst: c.ernst, blad: i + 1, sleutel: c.sleutel,
            wat: `${c.waarom}: '${t.trim()}'`,
            regel: regel.trim().slice(0, 110),
          });
        }
      }
    }
  });

  /* DE BLADBAND VAN §30, op het ECHTE bladaantal van deze PDF. Zie de
     toelichting bij `bladgrensVan()`: dit is de aansluiting die
     `binnenBladgrens()` niet had. */
  /* EN WELK VAN DE TWEE HET IS — versnippering of te veel inhoud. De maat komt
     uit de PDF zelf; zie `bezetteHoogte()`. De drie stappen staan in
     `bandstandVan()` zodat een toets de uitkomst kan vragen zonder PDF. */
  const { bladgrens, bezet, haalbaarheid } = bandstandVan(teksten[0] || '', bladen,
    { vullerBudgetMm });
  const bandbevinding = bladgrensBevinding(bladgrens, bladen.length, haalbaarheid);
  if (bandbevinding) bevindingen.push(bandbevinding);

  const telling = {};
  for (const b of bevindingen) telling[b.sleutel] = (telling[b.sleutel] || 0) + 1;

  return {
    bestand: basename(pad), bladen: bladen.length, bevindingen, telling, bladgrens,
    bezet, haalbaarheid,
  };
}

/** Keurt een lijst PDF's en vat samen. */
export function keurAlles(paden, { vullerBudgetMm = null } = {}) {
  const perBestand = paden.map((p) => keurPdf(p, { vullerBudgetMm }));
  const fouten = perBestand.flatMap((r) => r.bevindingen.filter((b) => b.ernst === ERNST.FOUT)
    .map((b) => ({ bestand: r.bestand, ...b })));
  const letOp = perBestand.flatMap((r) => r.bevindingen.filter((b) => b.ernst === ERNST.LET_OP)
    .map((b) => ({ bestand: r.bestand, ...b })));
  /* DE STANDEN WORDEN GETELD, OOK DE ONGETOETSTE. Zonder deze telling is "§30
     noemt voor dit type geen getal" niet te onderscheiden van "de band is
     gehaald", en dat is precies het onderscheid waarop `binnenBladgrens()`
     eerder omviel. Alle vier de standen staan er, ook op nul, zodat een lezer
     ziet dat er naar is gekeken. */
  const bladgrenzen = {
    [BLADSTAND.BINNEN]: 0,
    [BLADSTAND.BOVEN_STREEF]: 0,
    [BLADSTAND.ONDER_STREEF]: 0,
    [BLADSTAND.NIET_GETOETST]: 0,
  };
  for (const r of perBestand) bladgrenzen[r.bladgrens.stand] += 1;
  /* EN DE TWEE OORZAKEN APART GETELD. Een ronde waarin twaalf documenten
     BOVEN_STREEF staan, is iets heel anders wanneer dat twaalf keer
     versnippering is dan wanneer het twaalf keer te veel inhoud is: het eerste
     hoort in de bladvuller, het tweede in de redactie. Alle VIJF de oordelen
     staan er, ook op nul — NIET_GEMETEN moet te onderscheiden blijven van
     'het is goed', en BOVEN_VULBUDGET van beide: dat is een document waarvan
     de inhoud fysiek in de band past en niet in het budget van de vuller, en
     dus óók in de redactie hoort en niet in de vuller. */
  /* DEZE TABEL MOET ELK OORDEEL UIT `BANDOORDEEL` DRAGEN, en dat is geen
     netheid maar een gemeten valkuil: de optelling hieronder doet
     `bandoordelen[sleutel] += 1`, en op een sleutel die hier niet staat is dat
     `undefined + 1` — dus NaN. De poort zou dan niet omvallen maar `NaN`
     afdrukken in de regel `oorzaken`, en een telling die NaN is leest als een
     telling die nul is. Daarom wordt de tabel UIT de witte lijst opgebouwd en
     niet met de hand bijgehouden: komt er een zevende oordeel bij, dan staat
     het hier automatisch op nul in plaats van stil NaN te worden. */
  const bandoordelen = Object.fromEntries(Object.values(BANDOORDEEL).map((k) => [k, 0]));
  for (const r of perBestand) {
    const oordeel = r.haalbaarheid?.oordeel || BANDOORDEEL.NIET_GEMETEN;
    /* Een oordeel dat niet in de witte lijst staat, is een programmeerfout en
       geen uitslag. Hem stil wegtellen zou het document uit de telling laten
       verdwijnen; dan telt `oorzaken` minder documenten dan `standen`. */
    if (!(oordeel in bandoordelen)) {
      throw new Error(`bandhaalbaarheid() gaf het onbekende oordeel '${oordeel}'; `
        + `BANDOORDEEL kent ${Object.values(BANDOORDEEL).join(', ')}`);
    }
    bandoordelen[oordeel] += 1;
  }
  return {
    bestanden: perBestand.length,
    bladen: perBestand.reduce((s, r) => s + r.bladen, 0),
    fouten,
    letOp,
    bladgrenzen,
    bandoordelen,
    perBestand,
  };
}

/* Alleen voor de toetsen: zij moeten de drempels kunnen aanspreken zonder ze
   over te schrijven. */
export const _DREMPELS = { MARGE, SPELING_PT, LEEG_ONDER_WOORDEN, A4, MM };
export { TEKSTCONTROLES as _TEKSTCONTROLES, EIGENNAMEN as _EIGENNAMEN };
