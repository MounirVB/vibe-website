/* ============================================================================
   MODULE — DE ENERGIE-INFRASTRUCTUUR OM U HEEN
   ----------------------------------------------------------------------------
   De rapportagekant van `netbeheerder-intelligence.mjs`.

   WAT DIT BLAD BEANTWOORDT: niet "wie is uw netbeheerder" — dat staat al op
   het netbeheerderblad — maar "welke transportvormen biedt die netbeheerder
   hier werkelijk aan, en wat moet u aanleveren om te weten of u ervoor in
   aanmerking komt".

   DE REGEL DIE DIT BLAD DRAAGT: een landelijke regeling mag NOOIT als
   lokaal beschikbare oplossing worden gepresenteerd. Gemeten in het register:
   van de 39 vastgelegde transportvormen staan er twee op BESCHIKBAAR, en dat
   zijn allebei landelijke kaders. Geen enkele regionale vorm is
   onvoorwaardelijk beschikbaar — alles hangt aan restcapaciteit, een
   netcheck, een station of een congestiegebied.

   Dat is precies de informatie die een ondernemer nergens anders krijgt, en
   het is ook de reden dat dit blad geen beloftes doet: wat er beschikbaar
   is, hangt af van een toets die alleen de netbeheerder kan uitvoeren.

   HET VERSCHIL TUSSEN GEBIEDSCAPACITEIT EN AANSLUITCAPACITEIT staat er
   expliciet. Die twee worden voortdurend verward, en de verwarring kost
   ondernemers maanden: dat er in een gebied ruimte is, zegt niets over uw
   aansluiting, en andersom.

   ══════════════════════════════════════════════════════════════════════════
   DE BRON DIE DIT BLAD DRAAGT — EN WAAROM HIJ ER TOT 3 DECEMBER 2026 NIET WAS
   ══════════════════════════════════════════════════════════════════════════
   GEMETEN. `bronnen` werd gebouwd uit `v.bron?.naam || v.netbeheerder_naam`.
   Geen van de 39 posten in `data/netbeheerders/transportvormen.json` draagt
   een van die twee velden — `bron` is daar
   `{url, opgehaald, http_status, bytes, datum_bron}`. `.filter(Boolean)`
   maakte van die twee `undefined`'s stil een LEGE LIJST, dus `m.bronnen` was
   ALTIJD `[]`. Twaalf van de veertien uitgeleverde rapportages renderden dit
   blad met een gevulde tabel ("Blokstroom — Stedin", "voorwaardelijk
   beschikbaar"), de licentiepoort zag nul bronnen en gaf PASS, en de module
   ontbrak in de tabel "Gebruikte bronnen" naast tien modules die er wél in
   stonden. Van de 129 GEREED-modules in die set waren dit de ENIGE twaalf
   zonder enige bron bij een feitelijke waarde.

   WELK RECHT ER WEL IS VASTGELEGD, gemeten en niet aangenomen:

     · `transportvormenregister` staat NIET in RECHTEN (15 sleutels, geen van
       deze). Het bestand draagt zelf geen veld `licentie`.
     · Het enige vastgelegde recht staat als
       `BUITEN_RECHTEN.transportvormenregister` in
       scripts/authority/producten/licentiepoort.mjs: `uitkomst: ONBEVESTIGD`,
       `publiek: false`, `credit: null`, en één voorwaarde — "intern bruikbaar.
       Elke voorwaarde die in dit product staat, is een LETTERLIJK citaat van
       de gemeten pagina met de URL en de ophaaldatum eronder, en nooit een
       samenvatting die als uitspraak van de netbeheerder kan lezen."
     · 39 van de 39 posten dragen `bron.url` EN `bron.opgehaald`.

   DAAROM DE TWEEDE VAN DE VIER KEUZES: EEN EXPLICIETE ONZEKERHEID.
     1 een alternatieve bron is niet nodig — de bron IS gemeten;
     2 een expliciete onzekerheid: wat hier staat is ONZE lezing van een pagina
       die wij op een datum hebben gemeten, met die URL en die datum naast de
       bewering;
     3 de claim weglaten zou twaalf rapportages een blad leeghalen;
     4 er wordt niets berekend, dus er is geen berekening om te weigeren.

   DRIE DINGEN DIE DAARUIT VOLGEN, en ze staan alle drie in de code hieronder:

   A  DE BRONNAAM SCHRIJFT DE UITSPRAAK AAN ONZE METING TOE EN NOEMT HET WOORD
      'NETBEHEERDER' NIET. `licentiepoort.mjs` heeft een patroon
      `/netbeheerder/i` dat naar `netbeheerder_register` wijst — de GEBIEDEN-
      afleiding uit mijnaansluiting open data, een heel andere bron met een
      heel andere licentie. Een bronnaam met dat woord erin zou daarop vallen.
      De Authority-kant waarschuwt daar bij naam voor.

   B  DE URL EN DE MEETDATUM STAAN IN DE KERN, naast de bewering, en niet
      alleen in de bijlage. `render.mjs` stelt die regel zelf: "WAT ER NOOIT
      NAAR DE BIJLAGE MAG: een bronvermelding, een voorbehoud of een
      beperking." Gemeten vóór deze reparatie: kern 0 treffers op de bron-URL,
      bijlage 2 tot 4.

   C  ER WORDT GEEN CREDIT AFGEDRUKT. `credit: null` in de enige vastgelegde
      post. Dát er geen licentieverklaring is gemeten, staat er wél — dat is
      een beperking bij de bewering en geen detail.

   WAT HIER NIET IS OPGELOST: er is nog geen post voor dit register in
   `RECHTEN`. Zolang die er niet is, is er geen gemeten rechtspositie voor
   klantrapportgebruik om naar te verwijzen, en verzinnen wij er geen.
   ========================================================================== */
import { MODULESTATUS } from './contracten.mjs';
import {
  transportvormenVoorGemeente, VORMSTATUS,
} from './netbeheerder-intelligence.mjs';

const NAAM = 'Wat uw netbeheerder hier aanbiedt';
const SLEUTEL = 'infrastructuur';

const STATUSLABEL = {
  BESCHIKBAAR: 'beschikbaar',
  VOORWAARDELIJK: 'voorwaardelijk beschikbaar',
  PILOT: 'proef',
  AANGEKONDIGD: 'aangekondigd',
  NIET_BESCHIKBAAR: 'niet beschikbaar',
  BEEINDIGD: 'beëindigd',
  ONBEKEND: 'onbekend',
};

/* Hoeveel vormen op het KERNblad. Gemeten: met acht per tabel nam dit blad
   drie pagina's, en de lijst 'mogelijk' is per netbeheerder lang omdat
   vrijwel elke vorm aan een netcheck hangt. Vier is genoeg om te laten zien
   dát er iets is; de volledige lijst staat in de bijlage, en daar staat hij
   met zijn bron-URL en meetdatum. */
const TOON = 4;

/* Kleine aantallen schrijft een mens voluit. 'Voor alle 2 vormen' leest als
   machine-uitvoer, en dat is precies de indruk die deze voetnoot moest
   wegnemen. Boven de tien wordt het cijfer weer leesbaarder dan het woord. */
const TELWOORD = [null, null, 'twee', 'drie', 'vier', 'vijf', 'zes', 'zeven', 'acht', 'negen', 'tien'];

/* GEMETEN: bij een LANDELIJKE vorm bestaat `geldt_hier_waarom` uit niets
   anders dan het voorbehoud, driemaal achter elkaar — "Dit is een landelijke
   regeling. Landelijk is GEEN lokale beschikbaarheid: … Landelijke regeling.
   LET OP: landelijk is geen lokale beschikbaarheid." Dat is in de datalaag
   terecht, want die mag niet aannemen dat een lezer een voetnoot ziet. In een
   tabel met vier rijen staat het er dan twaalf keer en vult het een blad.

   De voetnoot onder de tabel draagt het voorbehoud één keer. De KOLOM moet
   zeggen wat de regeling IS, en dat staat in `doelgroep`. */
const VOORBEHOUD_ZINNEN = [
  /dit is een landelijke regeling\.?/gi,
  /landelijk is GEEN lokale beschikbaarheid[^.]*\./gi,
  /landelijke regeling\.?/gi,
  /LET OP: landelijk is geen lokale beschikbaarheid\.?/gi,
];

/* GEMETEN: de terugval kapte op teken 147 af, midden in een woord — "dan
   wordt geen trans…" en "de capaciteitskaart is voor een commercieel…" stonden
   zo in de gebiedsrapportage Arnhem. Een afkapping hoort op een zinsgrens te
   vallen, en als die er niet is op een woordgrens; nooit in een woord. */
function kort(tekst, max = 170) {
  const t = String(tekst || '').trim();
  if (!t) return '';
  if (t.length <= max) return t;

  const venster = t.slice(0, max);
  const zin = venster.lastIndexOf('. ');
  if (zin > 60) return t.slice(0, zin + 1);

  const woord = venster.lastIndexOf(' ');
  const knip = woord > 40 ? woord : max;
  /* DE SPATIE VOOR HET BELETSELTEKEN IS EEN AFSPRAAK, geen opmaakkeuze.
     Zij maakt het verschil tussen een woord dat is afgekapt ('trans…') en een
     heel woord gevolgd door weggelaten tekst ('niet …') leesbaar — voor een
     mens én voor de bladkeuring, die precies op dat onderscheid zoekt. */
  return `${t.slice(0, knip).replace(/[\s,;:]+$/, '')} …`;
}

/* HOEVEEL AANHALINGSTEKENS VAN ELKE SOORT STAAN ER IN DEZE TEKST? */
function aanhalingen(tekst) {
  let n = 0;
  for (const teken of ["'", '"', '‘', '’', '“', '”']) {
    n += (String(tekst).match(new RegExp(teken, 'g')) || []).length;
  }
  return n;
}

/* NOOIT EEN AANGEHAALD FRAGMENT AFKAPPEN. `_veldbetekenis` in het register
   zegt over `voorwaarden`: "Alleen voorwaarden die LETTERLIJK op de gemeten
   pagina staan." `geldt_hier_waarom` haalt die voorwaarden soms aan —
   "Stedin: 'Op dit moment onderzoeken wij nog hoeveel capaciteit …'". Een
   afgekapte letterlijke voorwaarde is precies de samenvatting die de enige
   vastgelegde voorwaarde bij deze bron verbiedt. Staat er een aanhaling in en
   zou `kort()` hem inkorten, dan blijft de tekst heel. */
function kortBuitenAanhalingen(tekst) {
  const t = String(tekst || '').trim();
  const in0 = aanhalingen(t);
  if (!in0) return kort(t);
  const k = kort(t);
  return aanhalingen(k) === in0 ? k : t;
}

const GEEN_EIGEN_LEZING =
  'Wij hebben voor deze vorm geen eigen lezing vastgelegd. De gemeten pagina staat in de bijlage.';

function korteReden(v, landelijk = false) {
  if (landelijk) {
    /* Bij een landelijk kader: wat het is, niet waarom het hier niet geldt.
       `doelgroep` is onze eigen samenvatting van het kader; `_veldbetekenis`
       in het register noemt hem niet als letterlijk citaat. */
    return kortBuitenAanhalingen(v.doelgroep) || GEEN_EIGEN_LEZING;
  }
  /* GEEN TERUGVAL OP `voorwaarden[0]` MEER. Dat veld draagt volgens het
     register uitsluitend LETTERLIJKE voorwaarden van de gemeten pagina, en
     `kort()` kapte ze op 170 tekens af. Een afgekapt citaat dat als uitspraak
     van de netbeheerder leest, is precies wat hier niet mag. Hebben wij geen
     eigen lezing vastgelegd, dan zeggen wij dát — dat is de expliciete
     onzekerheid en geen gat. */
  let ruw = String(v.geldt_hier_waarom || '');
  for (const p of VOORBEHOUD_ZINNEN) ruw = ruw.replace(p, ' ');
  const zonder = ruw.replace(/\s{2,}/g, ' ').trim();
  return kortBuitenAanhalingen(zonder) || GEEN_EIGEN_LEZING;
}

function rijenVoor(vormen, landelijk = false) {
  return vormen.slice(0, TOON).map((v) => [
    v.naam,
    STATUSLABEL[v.status] || v.status,
    korteReden(v, landelijk),
  ]);
}

/**
 * De naam waaronder een gemeten pagina in `m.bronnen` en in de verantwoording
 * staat. Hij moet drie dingen doen, en alle drie zijn een eis en geen keuze:
 * de uitspraak aan ONZE meting toeschrijven, de URL en de ophaaldatum dragen
 * (L5 van de licentiepoort toetst dat beide in het document staan), en het
 * woord 'netbeheerder' NIET noemen — zie punt A in de kop van dit bestand.
 */
function bronnaamVoor(bron) {
  return `Eigen meting van de pagina ${bron.url} (opgehaald ${bron.opgehaald})`;
}

/**
 * De gemeten pagina's achter een lijst vormen, zonder dubbele.
 *
 * WERPT in plaats van stil te filteren. `.filter(Boolean)` op twee velden die
 * niet bestonden, is precies hoe `m.bronnen` twaalf rapportages lang leeg
 * bleef zonder dat er iets stuk leek. Een vorm zonder URL of zonder
 * ophaaldatum hoort hier zichtbaar te stranden; de voet van de bijlagetabel
 * belooft de lezer immers dat elke regel die twee draagt.
 */
function gemetenPaginas(vormen) {
  const uit = new Map();
  for (const v of vormen) {
    const url = v.bron?.url;
    const opgehaald = v.bron?.opgehaald;
    if (!url || !opgehaald) {
      throw new Error(
        `transportvorm '${v.sleutel || v.naam}' draagt geen ${url ? 'bron.opgehaald' : 'bron.url'}; `
        + 'zonder pagina en datum is er geen bron om deze uitspraak aan toe te schrijven',
      );
    }
    if (!uit.has(url)) uit.set(url, opgehaald);
  }
  return [...uit.entries()].map(([url, opgehaald]) => ({ url, opgehaald }));
}

/** 'https://… (gemeten 2026-11-30)', met een puntkomma ertussen. */
function paginalijst(paginas) {
  return paginas.map((p) => `${p.url} (gemeten ${p.opgehaald})`).join('; ');
}

/* Dekt een vorm meer netbeheerders dan de ene pagina die wij ervoor hebben
   gemeten? Dan schrijven wij die pagina niet aan één netbeheerder toe.
   GEMETEN: `ato_regulier` dekt liander, enexis, stedin, westland_infra en
   coteq en draagt één liander.nl-pagina. De bijlage van een Stedin-rapport
   schreef die rij daarmee aan Liander toe. */
function dekking(v) {
  const n = Array.isArray(v.netbeheerders) ? v.netbeheerders.length : 0;
  return n > 1 ? `${v.bron.url} — één pagina voor ${n} netbeheerders` : v.bron.url;
}

export function infrastructuurModule(feiten, ctx = {}) {
  if (!feiten || typeof feiten !== 'object' || feiten._blokkade) {
    return {
      naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [],
      waarom: 'Er is geen gebied vastgesteld, dus er is geen netbeheerder aan te wijzen.',
    };
  }
  const gemeentecode = feiten.gemeente?.gemeentecode || null;
  if (!gemeentecode) {
    return {
      naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [],
      waarom: 'Zonder vastgestelde gemeente kunnen wij de netbeheerder niet bepalen.',
    };
  }

  let uit;
  try {
    uit = transportvormenVoorGemeente(gemeentecode);
  } catch (e) {
    return {
      naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [],
      waarom: `Het transportvormenregister is niet te lezen: ${e.message}`,
    };
  }

  const lokaal = uit?.lokaal || [];
  const mogelijk = uit?.mogelijk || [];
  const landelijk = uit?.landelijk || [];

  if (!lokaal.length && !mogelijk.length && !landelijk.length) {
    return {
      naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [],
      waarom:
        uit?.waarschuwingen?.length
          ? `Wij konden geen transportvormen vaststellen: ${uit.waarschuwingen[0]}.`
          : 'Voor deze gemeente staan er geen transportvormen in ons register. Dat betekent niet '
            + 'dat er geen zijn; het betekent dat wij ze niet hebben gemeten.',
    };
  }

  /* DE BRON VÓÓR DE INHOUD, en dat is de hele les van deze module. Kan er geen
     pagina met datum bij een vorm worden aangewezen, dan wordt er geen tabel
     gebouwd en geen bewering gedaan: dan is dit blad LEEG met de reden erbij.
     Dat is dezelfde vorm als de terugval hierboven bij een onleesbaar
     register, en het is de derde van de vier keuzes — laat de onbewezen claim
     weg — in plaats van een lege bronlijst naast twee productnamen. */
  const alleVormen = [...lokaal, ...mogelijk, ...landelijk];
  let paginas;
  let kernPaginas;
  try {
    paginas = gemetenPaginas(alleVormen);
    kernPaginas = gemetenPaginas(lokaal.slice(0, TOON));
  } catch (e) {
    return {
      naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [],
      waarom: `Wij doen hier geen uitspraak: ${e.message}.`,
    };
  }

  const blokken = [];

  if (lokaal.length) {
    /* DELEN ALLE RIJEN DEZELFDE REDEN, DAN STAAT HIJ ÉÉN KEER.
       GEMETEN op de industriële rapportage Energieweg 50: beide rijen droegen
       woord voor woord "De netbeheerder noemt geen gebiedsbeperking binnen
       zijn verzorgingsgebied, en deze gemeente valt volgens het
       netbeheerderregister in dat gebied." Dat is geen fout in de data — de
       reden geldt werkelijk voor beide — maar twee identieke cellen onder
       elkaar lezen als een sjabloon dat is blijven hangen, en de lezer gaat
       dan aan de rest twijfelen. */
    const redenen = rijenVoor(lokaal);
    const gedeeld = redenen.length > 1 && redenen.every((r) => r[2] === redenen[0][2]);
    const gedeeldeReden = gedeeld
      ? `${lokaal.length === 2 ? 'Voor beide vormen' : `Voor alle ${TELWOORD[lokaal.length] || lokaal.length} vormen`} `
        + `hierboven is onze lezing dezelfde: ${redenen[0][2].charAt(0).toLowerCase()}${redenen[0][2].slice(1)}`
      : null;
    blokken.push({
      soort: 'tabel',
      kop: 'Aantoonbaar van toepassing in dit gebied',
      /* DE KOLOMKOPPEN BENOEMEN DE HERKOMST, en dat is geen opmaak. "Status"
         en "Wat erbij hoort" lazen als een uitspraak VAN de netbeheerder,
         terwijl de statuswaarde onze classificatie is (`_statusbetekenis` in
         het register) en de derde kolom onze lezing van een gemeten pagina. */
      kolommen: gedeeld
        ? ['Transportvorm', 'Onze classificatie']
        : ['Transportvorm', 'Onze classificatie', 'Onze lezing van de gemeten pagina'],
      rijen: gedeeld ? redenen.map((r) => [r[0], r[1]]) : redenen,
      /* DE BRONVERMELDING STAAT HIER, naast de bewering, en niet alleen in de
         bijlage — `render.mjs` stelt die regel zelf. Zij draagt drie dingen
         die de lezer nodig heeft om dit blad te kunnen wegen: dat het ONZE
         lezing is, dat er geen licentieverklaring van de netbeheerders is
         gemeten, en welke pagina's wij op welke datum hebben gelezen. */
      voet: [
        gedeeldeReden,
        'Wat hierboven staat, is onze lezing van pagina\'s die wij zelf hebben gemeten, en geen '
        + 'toezegging van uw netbeheerder: de classificatie is de onze. Voor dit register hebben '
        + 'wij geen licentieverklaring gemeten en wij noemen er daarom geen licentie bij; wat de '
        + 'uitspraak navolgbaar maakt, is de pagina en de datum.',
        `Gemeten: ${paginalijst(kernPaginas)}.`,
      ].filter(Boolean).join(' '),
    });
  }

  /* ==========================================================================
     "WIJ KUNNEN NIET VASTSTELLEN" GAAT NAAR DE BIJLAGE — §49
     --------------------------------------------------------------------------
     GEMETEN: dit blok is 132 mm op een bladbudget van 239, en het zegt in zijn
     eigen kop wat het is — een lijst vormen waarvan wij niet kunnen zeggen of
     de lezer ervoor in aanmerking komt. Een half blad in het kernrapport voor
     een "wij weten het niet" is precies waar §49 "commercieel sterker" tegen
     afzet.

     DE EERSTE TABEL BLIJFT, en die is de commerciële kern: "Aantoonbaar van
     toepassing in dit gebied". Het voorbehoud over gebiedscapaciteit blijft
     ook — dat is de beperking bij de bewering.

     IN DE BIJLAGE STOND DEZE LIJST AL, in de tabel "Alle vastgelegde
     transportvormen voor deze netbeheerder" met de status per vorm. Hij gaat
     daar nu apart bij, met zijn eigen kop en voet, zodat een adviseur hem in
     één blik vindt in plaats van hem uit de volledige lijst te moeten filteren. */
  const mogelijkTabel = mogelijk.length ? {
    soort: 'tabel',
    kop: 'Aangeboden, maar wij kunnen niet vaststellen of u ervoor in aanmerking komt',
    kolommen: ['Transportvorm', 'Onze classificatie', 'Wat de doorslag geeft'],
    rijen: rijenVoor(mogelijk),
    voet:
      'Deze vormen biedt uw netbeheerder aan, maar of zij op uw aansluiting van toepassing zijn, '
      + 'hangt af van gegevens die wij niet hebben: op welk station u zit, of u in een '
      + 'congestiegebied ligt, en hoeveel transportvermogen u nu gecontracteerd heeft.',
  } : null;

  /* ==========================================================================
     DE LANDELIJKE KADERS GAAN NAAR DE BIJLAGE — §49
     --------------------------------------------------------------------------
     Deze tabel zegt in haar eigen voet wat zij is: "Dit zijn landelijke
     regelingen. Dat zij bestaan, betekent NIET dat zij hier beschikbaar zijn
     … Wij noemen ze omdat u ernaar kunt vragen, niet omdat wij ze u kunnen
     toezeggen."

     Dat is per definitie context en geen bevinding over dít gebied. In een
     kernrapport dat 12 bladen lang was waar §49 er 5 tot 8 vraagt, kost zij
     een blad voor iets wat de lezer niet over zijn eigen situatie vertelt. In
     de bijlage staat zij volledig, met dezelfde voet.

     HET VOORBEHOUD DAT ERONDER STAAT BLIJFT IN DE KERN — "Gebiedscapaciteit
     is iets anders dan uw aansluitcapaciteit". Dat is de beperking bij de
     bewering, en die mag nooit naar een bijlage. */
  const landelijkeKaders = landelijk.length ? {
    soort: 'tabel',
    kop: 'Landelijke kaders — géén lokale toezegging',
      kolommen: ['Kader', 'Onze classificatie', 'Wat het inhoudt'],
    rijen: rijenVoor(landelijk, true),
    voet:
      'Dit zijn landelijke regelingen. Dat zij bestaan, betekent NIET dat zij hier beschikbaar '
      + 'zijn: de uitvoering verschilt per netbeheerder en per gebied. Wij noemen ze omdat u '
      + 'ernaar kunt vragen, niet omdat wij ze u kunnen toezeggen.',
  } : null;

  /* HET ONDERSCHEID DAT ONDERNEMERS MAANDEN KOST. */
  blokken.push({
    soort: 'voorbehoud',
    kop: 'Gebiedscapaciteit is iets anders dan uw aansluitcapaciteit',
    tekst:
      'Dat er in een gebied ruimte op het net is, zegt niets over wat ú mag afnemen of '
      + 'terugleveren: dat staat in uw eigen transportovereenkomst. En andersom — in een gebied '
      + 'met congestie kan uw bestaande aansluiting nog ruimte hebben die u niet gebruikt. Alleen '
      + 'uw netbeheerder kan op uw EAN-nummer zeggen wat er werkelijk beschikbaar is. Die aanvraag '
      + 'stellen wij voor u op.',
  });

  /* ==========================================================================
     `m.bronnen` NOEMT DE PAGINA'S ACHTER WAT ER IN DE KERN STAAT
     --------------------------------------------------------------------------
     Een module die GEREED is, mag niet ontbreken in de tabel "Gebruikte
     bronnen" — gemeten: zij ontbrak er in alle twaalf rapportages, naast tien
     modules die er wél in stonden. Die tabel vult `render.mjs` uit
     `m.bronnen`.

     WAAROM NIET ALLE ELF TOT VIJFTIEN PAGINA'S DIE DEZE MODULE HEEFT GELEZEN.
     GEMETEN met de volledige lijst erin: de kernrapporten werden 1 tot 2
     bladen langer, omdat de tabel "Gebruikte bronnen" dan vijftien lange
     URL's in één cel kreeg en over een bladovergang liep ("Gebruikte bronnen
     (vervolg)"). De KERN draagt uitsluitend de tabel met lokale vormen; de
     mogelijke en de landelijke vormen staan in de BIJLAGE, en die tabellen
     dragen hun URL en hun meetdatum PER RIJ — een sterkere toeschrijving dan
     een lijst op moduleniveau. De verantwoording van de kern noemt dus de
     pagina's achter de kern.

     DE TERUGVAL IS ER OM EEN GAT TE DICHTEN EN NIET UIT NETHEID: staan er voor
     deze gemeente geen lokale vormen, dan is er geen kerntabel, en dan zou
     `m.bronnen` leeg zijn terwijl de module GEREED is met een gevulde bijlage.
     Dat is precies de toestand die hier werd gerepareerd, dus dan noemt zij de
     pagina's van de bijlage. */
  const bronnen = (kernPaginas.length ? kernPaginas : paginas).map(bronnaamVoor);

  return {
    naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.GEREED, blokken, bronnen,
    bijlage: {
      blokken: [{
        soort: 'tabel',
        kop: 'Alle vastgelegde transportvormen voor deze netbeheerder',
        kolommen: ['Vorm', 'Onze classificatie', 'Landelijk', 'Pagina die wij hebben gemeten', 'Gemeten op'],
        rijen: alleVormen.map((v) => [
          v.naam, STATUSLABEL[v.status] || v.status,
          v.landelijk ? 'ja' : 'nee',
          dekking(v),
          v.bron.opgehaald,
        ]),
        voet:
          'Elke regel draagt de URL waar wij hem hebben gemeten en de datum waarop; een vorm '
          + 'zonder die twee komt niet door de module heen. Staat er achter een URL dat die ene '
          + 'pagina voor meer netbeheerders geldt, dan hebben wij hem bij één van hen gelezen en '
          + 'schrijven wij de inhoud niet aan uw eigen netbeheerder toe. De classificatie in de '
          + 'tweede kolom is de onze; voor dit register is geen licentieverklaring gemeten.',
      }, ...(mogelijkTabel ? [mogelijkTabel] : []), ...(landelijkeKaders ? [landelijkeKaders] : [])],
    },
  };
}

export { VORMSTATUS };

/* Alleen voor de opmaakregressietoetsen. */
export { kort as _kortVoorTests };

/* ALLEEN VOOR DE TOETSEN, en met een reden die geen netheid is. Het register
   draagt vandaag 39 van de 39 posten mét `bron.url` en `bron.opgehaald`, dus
   de weigering hieronder wordt door geen enkel echt gegeven geraakt. Een
   grendel die geen toets kan zien uitgaan, is geen grendel: gemeten in een
   gerichte mutatieproef overleefde `if (!url || !opgehaald)` → `if (false)`
   alle toetsen, en dan was de stille filtering gewoon terug. */
export { gemetenPaginas as _gemetenPaginasVoorTests };
