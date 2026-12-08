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
  transportvormenVoorGemeente, VORMSTATUS, GEOSOORT,
} from './netbeheerder-intelligence.mjs';
/* §17 EIST CAPACITY INTELLIGENCE *IN* NETBEHEERDER INTELLIGENCE, en op de
   rapportagekant was die naad er niet. Zie de toelichting bij
   `congestiegebiedBlok()`. */
import { machineleesbareStand } from './capaciteit/index.mjs';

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

/* ============================================================================
   DE WEERLEGDE REDEN IS BIJ DE WORTEL WEGGEHAALD — G-d3bade66
   ----------------------------------------------------------------------------
   HIER STOND EEN FILTER. `geldtHier()` gaf bij een vorm die alleen binnen een
   congestiegebied geldt als grond dat de capaciteitskaart "voor een commercieel
   rapport niet vrijgegeven" zou zijn. Dat was waar toen die regel werd
   geschreven en is het niet meer: `capaciteit/bron.mjs` zet
   GEBRUIKSVORM.KLANTRAPPORT op TOESTEMMING.TOEGESTAAN en `bronnen.mjs` legt de
   vrijgave vast. De zin stond in 96 bestanden onder uitvoer/, en de vorige
   ronde weigerde hem AF TE DRUKKEN — met in zijn eigen kop de regel dat de
   datalaag corrigeren "een aparte stap" was.

   DIE STAP IS GEZET. `netbeheerder-intelligence.mjs` geeft voor een
   congestiegebiedvorm nu `congestiegebiedUitspraak()`, die de GEMETEN
   gebiedsstand gebruikt: AANTOONBAAR met de richting die knelt, UITGESLOTEN in
   een gebied waar gemeten niets knelt, en NIET_TE_BEPALEN zonder stand, bij
   een meerduidige gemeente of bij een ongemeten gebied.

   HET FILTER IS DAAROM VERDWENEN. Een vervangregel die nul keer treft, is dode
   code die de lezer laat denken dat de datalaag nog ongerepareerd is — en dat
   is de zevende van de dertien valkuilen van deze boom: een toelichting die
   iets anders belooft dan de code doet.
   ========================================================================== */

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
  /* HIER STOND EEN FILTER (`ONWARE_ZINNEN`) dat één weerlegde zin uit de
     datalaag onderweg verving. Dat was de goede reparatie zolang de datalaag
     die zin nog gaf; bij G-d3bade66 is hij daar bij de wortel weggehaald —
     `geldtHier()` geeft voor een congestiegebiedvorm nu de GEMETEN
     gebiedsstand. Een vervangregel die daarna nul keer treft, is dode code die
     de lezer laat denken dat de datalaag nog ongerepareerd is; hij is dus mee
     verdwenen, en `infrastructuur-congestienaad.test.mjs` bewaakt beide
     helften. */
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

/* ============================================================================
   CAPACITY INTELLIGENCE *IN* NETBEHEERDER INTELLIGENCE — §17
   ----------------------------------------------------------------------------
   WAT ER WERD GEMETEN, op 3 december 2026 over data/netbeheerders/
   transportvormen.json:

     39 transportvormen in het register
     15 daarvan met `geografische_beschikbaarheid.soort = ALLEEN_CONGESTIEGEBIED`
        — de GROOTSTE groep van de negen geosoorten

   Die vijftien kunnen door `geldtHier()` nooit op AANTOONBAAR uitkomen, want
   die functie weet niet of dit adres in een congestiegebied ligt. Zij belanden
   dus alle vijftien in de emmer 'mogelijk', met de reden: *"Welke gebieden dat
   zijn, staat niet in dit register: de capaciteitskaart is voor een commercieel
   rapport niet vrijgegeven."*

   DIE REDEN IS ONWAAR GEWORDEN, en dat is het eigenlijke gat. Gemeten in deze
   repository:

     scripts/rapport/capaciteit/bron.mjs  GEBRUIKSVORM.KLANTRAPPORT staat op
                                          TOESTEMMING.TOEGESTAAN
     scripts/rapport/bronnen.mjs          "DE CAPACITEITSKAART IS VRIJGEGEVEN
                                          DOOR DE DIRECTIE"

   De capaciteitskaart is dus vrijgegeven, en de managementsamenvatting drukt
   haar gebiedsstand al af als kerncijfer. Deze module kende die laag niet: zij
   importeerde niets uit `capaciteit/`, terwijl `capaciteit/koppeling.mjs`
   andersom wél uit `netbeheerder-intelligence.mjs` importeert. De
   afhankelijkheid liep precies de verkeerde kant op.

   WAT DIT BLOK DOET, EN WAT HET NIET DOET. Het herclassificeert niets: de
   emmers komen onveranderd uit `transportvormenVoorGemeente()`, en de
   DATALAAG blijft zeggen dat zij het niet kan bepalen — dat is waar, want zij
   krijgt de gebiedsstand niet mee. Dit blok zet de GEMETEN gebiedsstand naast
   die vijftien vormen, zodat de lezer het antwoord krijgt dat wij wél hebben.

   DRIE GRENZEN DIE HIER HARD ZIJN:

   1 · §11 — EEN GEBIEDSSTAND IS GEEN AANSLUITINGSUITSPRAAK. Er staat dat het
       GEBIED in die richting knelt, nooit dat deze aansluiting iets niet kan.
       Het voorbehoud staat in dezelfde alinea en niet in een voetnoot.
   2 · §13 — DE TWEE RICHTINGEN BLIJVEN APART. Afname en teruglevering zijn
       twee verschillende gesprekken met de netbeheerder, en een congestievorm
       hangt aan één van de twee.
   3 · NIET GEMETEN IS GEEN RUIMTE. `beperkt_afname === null` betekent dat de
       bron er niets over zegt; dat krijgt zijn eigen alinea met de echte reden
       — niet gemeten, of de gemeente valt onder meerdere gebieden — en nooit
       de onware reden dat de kaart niet zou zijn vrijgegeven.
   ========================================================================== */

/** De vormen die uitsluitend binnen een congestiegebied gelden. */
function congestiegebiedVormen(vormen) {
  return (vormen || []).filter(
    (v) => v?.geografische_beschikbaarheid?.soort === GEOSOORT.ALLEEN_CONGESTIEGEBIED,
  );
}

/**
 * Wat de gemeten gebiedsstand zegt over de vormen die alleen binnen een
 * congestiegebied gelden.
 *
 * @param {object[]} vormen   alle vormen van deze netbeheerder
 * @param {object} feiten
 * @returns {{blok: object, bron: string|null}|null}
 */
function congestiegebiedBlok(vormen, feiten) {
  const betrokken = congestiegebiedVormen(vormen);
  if (!betrokken.length) return null;

  const namen = betrokken.slice(0, TOON).map((v) => v.naam).join(', ');
  const rest = betrokken.length > TOON ? ` en nog ${betrokken.length - TOON}` : '';
  /* HOOFDLETTER VOOROP, en dat is geen opmaak: `TELWOORD` levert 'acht', en
     aan het begin van een alinea las dat als een zin die midden in de vorige
     doorliep. `hierboven` stond er ook, en dat was onjuist — de volledige
     lijst staat in de BIJLAGE en niet boven dit blok. */
  const telwoord = TELWOORD[betrokken.length] || String(betrokken.length);
  const hoeveel = betrokken.length === 1
    ? 'Eén vorm van uw netbeheerder geldt'
    : `${telwoord.charAt(0).toUpperCase()}${telwoord.slice(1)} vormen van uw netbeheerder gelden`;
  const opsomming = `${hoeveel} uitsluitend binnen een congestiegebied: ${namen}${rest}. `
    + 'De volledige lijst staat in de technische bijlage.';

  const cs = machineleesbareStand(feiten?.congestie);

  /* NIET GEMETEN. De reden is de reden, en niet een bewering over rechten. */
  if (!cs) {
    return {
      bron: null,
      blok: {
        soort: 'voorbehoud',
        kop: 'Of dit gebied een congestiegebied is, hebben wij hier niet gemeten',
        tekst: `${opsomming} Voor dit adres hebben wij geen gebiedsstand van de capaciteitskaart `
          + 'vastgesteld, en dan weten wij niet of u binnen zo\'n gebied valt. Dat is '
          + 'uitdrukkelijk niet hetzelfde als "u valt erbuiten": er is niets gemeten.',
      },
    };
  }

  /* DE GEMEENTEROUTE. §10: hier kiest de keten met opzet geen gebied, en dan
     mag er geen richting staan — ook niet "beperkt". */
  if (cs.vorm === 'MEERDUIDIG') {
    return {
      bron: feiten.congestie?.bron || null,
      blok: {
        soort: 'voorbehoud',
        kop: 'Deze gemeente valt onder meerdere congestiegebieden',
        tekst: `${opsomming} De capaciteitskaart noemt voor deze gemeente ${cs.gebieden} `
          + 'verschillende gebieden, en wij kiezen er geen: welk gebied bij een adres hoort, '
          + 'hangt af van het voedingsgebied van de aansluiting. Of deze vormen hier gelden, '
          + 'is daarom per adres te bepalen en niet per gemeente.',
      },
    };
  }

  const a = cs.beperkt_afname;
  const t = cs.beperkt_teruglevering;
  const waar = cs.gebied ? `gebied ${cs.gebied}` : 'dit gebied';
  const datum = cs.vernieuwd_op ? `, stand ${cs.vernieuwd_op}` : '';
  const grens = ' Dat is de stand van het gebied en geen uitspraak over uw aansluiting: welke van '
    + 'deze vormen op uw EAN van toepassing is, zegt uw netbeheerder.';

  /* §13 — de twee richtingen apart. */
  const knelt = [a === true ? 'de afname' : null, t === true ? 'de teruglevering' : null]
    .filter(Boolean);
  if (knelt.length) {
    return {
      bron: feiten.congestie?.bron || null,
      blok: {
        soort: 'voorbehoud',
        kop: 'In dit gebied knelt het net, en dat maakt deze vormen hier relevant',
        tekst: `${opsomming} De capaciteitskaart meldt voor ${waar}${datum} een beperking op `
          + `${knelt.join(' en ')}. Een congestiegebied is precies de omstandigheid waarvoor deze `
          + `vormen zijn bedoeld, dus het is hier zinvol om ernaar te vragen.${grens}`,
      },
    };
  }

  /* ALLES GEMETEN EN NIETS KNELT. Dan is "hier waarschijnlijk niet" een
     uitkomst, en die hoort er te staan — ook al is zij commercieel minder
     gunstig. */
  if (a === false && t === false) {
    return {
      bron: feiten.congestie?.bron || null,
      blok: {
        soort: 'voorbehoud',
        kop: 'In dit gebied meldt de netbeheerder geen beperking',
        tekst: `${opsomming} De capaciteitskaart meldt voor ${waar}${datum} voor geen van beide `
          + 'richtingen een beperking. Deze vormen zijn daarmee hier waarschijnlijk niet aan de '
          + `orde — zij bestaan om congestie te verzachten.${grens}`,
      },
    };
  }

  /* EEN VAN DE TWEE RICHTINGEN IS NIET GEMETEN. `null` is geen ruimte. */
  const onbekend = [a === null ? 'de afname' : null, t === null ? 'de teruglevering' : null]
    .filter(Boolean);
  return {
    bron: feiten.congestie?.bron || null,
    blok: {
      soort: 'voorbehoud',
      kop: 'Over één richting zegt de capaciteitskaart hier niets',
      tekst: `${opsomming} Voor ${waar}${datum} is ${onbekend.join(' en ')} niet vastgesteld, en `
        + 'een niet gemeten netvlak is geen vrije capaciteit. Of deze vormen hier gelden, is '
        + `daarmee open.${grens}`,
    },
  };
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
    /* DE GEMETEN GEBIEDSSTAND GAAT MEE NAAR DE DATALAAG — G-d3bade66. Zonder
       deze doorgift selecteert `geldtHier()` op gemeentecode en geografische
       beschikbaarheid alleen, en dan raakt de gemeten beperking in deze
       richting de SELECTIE niet: vijftien van de negenendertig vormen belanden
       dan altijd in de emmer 'mogelijk'. `machineleesbareStand()` geeft `null`
       zodra de capaciteitslaag niets heeft gemeten, en dat is de veilige
       terugval: geen stand betekent NIET_TE_BEPALEN en nooit 'geen
       beperking'. */
    uit = transportvormenVoorGemeente(gemeentecode, {
      congestie: machineleesbareStand(feiten?.congestie),
    });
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

  /* DE GEMETEN GEBIEDSSTAND NAAST DE VORMEN DIE EEN CONGESTIEGEBIED VRAGEN.
     Zie de toelichting bij `congestiegebiedBlok()`: dit is de naad die §17
     eist en die hier ontbrak. Hij staat vóór het onderscheid hieronder, want
     dat onderscheid is de grens bij déze bewering. */
  /* DE UITGESLOTEN VORMEN HOREN HIER WEL BIJ, EN DAT IS GEMETEN — G-d3bade66.
     Sinds `geldtHier()` de gemeten gebiedsstand gebruikt, komt een
     congestiegebiedvorm in een gebied waar niets knelt in `uitgesloten`
     terecht in plaats van in `mogelijk`. `alleVormen` bevat die emmer met
     opzet niet — de bijlagetabel en de bronnenlijst horen geen vormen te
     dragen die hier niet gelden. Maar dit BLOK gaat juist over wat de meting
     voor die vormen betekent, inclusief "zij zijn hier niet aan de orde", en
     dat is een uitkomst en geen stilte. Zonder deze toevoeging verdween het
     blok precies in het geval dat het moest uitleggen; drie toetsen in
     `infrastructuur-congestienaad.test.mjs` hebben dat gemeten. */
  const congestieUit = congestiegebiedBlok([...alleVormen, ...(uit?.uitgesloten || [])], feiten);
  if (congestieUit) blokken.push(congestieUit.blok);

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

  /* DE CAPACITEITSKAART HOORT IN DE LIJST ZODRA ZIJ HIER IETS ZEGT. Zij draagt
     een creditplicht en de voorwaarde dat de meetdatum erbij staat; die datum
     staat in de tekst van het blok zelf. Een bron die een blad vult maar niet
     in de lijst staat, komt langs licentiepoort L1 zonder dat haar voorwaarden
     worden getoetst — dezelfde regel die de managementsamenvatting al volgt. */
  if (congestieUit?.bron) bronnen.push(congestieUit.bron);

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
