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

function korteReden(v, landelijk = false) {
  if (landelijk) {
    /* Bij een landelijk kader: wat het is, niet waarom het hier niet geldt. */
    return kort(v.doelgroep || v.voorwaarden?.[0] || '—');
  }
  let ruw = String(v.geldt_hier_waarom || v.voorwaarden?.[0] || '');
  for (const p of VOORBEHOUD_ZINNEN) ruw = ruw.replace(p, ' ');
  const zonder = ruw.replace(/\s{2,}/g, ' ').trim();
  return kort(zonder) || '—';
}

function rijenVoor(vormen, landelijk = false) {
  return vormen.slice(0, TOON).map((v) => [
    v.naam,
    STATUSLABEL[v.status] || v.status,
    korteReden(v, landelijk),
  ]);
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
    blokken.push({
      soort: 'tabel',
      kop: 'Aantoonbaar van toepassing in dit gebied',
      kolommen: gedeeld
        ? ['Transportvorm', 'Status']
        : ['Transportvorm', 'Status', 'Wat erbij hoort'],
      rijen: gedeeld ? redenen.map((r) => [r[0], r[1]]) : redenen,
      voet: gedeeld
        ? `${lokaal.length === 2 ? 'Voor beide vormen' : `Voor alle ${TELWOORD[lokaal.length] || lokaal.length} vormen`} `
          + `hierboven geldt hetzelfde: ${redenen[0][2].charAt(0).toLowerCase()}${redenen[0][2].slice(1)}`
        : undefined,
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
    kolommen: ['Transportvorm', 'Status', 'Wat de doorslag geeft'],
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
      kolommen: ['Kader', 'Status', 'Wat het inhoudt'],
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

  const bronnen = [...new Set(
    [...lokaal, ...mogelijk, ...landelijk].map((v) => v.bron?.naam || v.netbeheerder_naam).filter(Boolean),
  )];

  return {
    naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.GEREED, blokken, bronnen,
    bijlage: {
      blokken: [{
        soort: 'tabel',
        kop: 'Alle vastgelegde transportvormen voor deze netbeheerder',
        kolommen: ['Vorm', 'Status', 'Landelijk', 'Bron', 'Gemeten op'],
        rijen: [...lokaal, ...mogelijk, ...landelijk].map((v) => [
          v.naam, STATUSLABEL[v.status] || v.status,
          v.landelijk ? 'ja' : 'nee',
          v.bron?.url || v.bron?.naam || '—',
          v.bron?.opgehaald || '—',
        ]),
        voet:
          'Elke regel draagt de URL waar wij hem hebben gemeten en de datum waarop. Een vorm '
          + 'zonder die twee staat niet in dit register.',
      }, ...(mogelijkTabel ? [mogelijkTabel] : []), ...(landelijkeKaders ? [landelijkeKaders] : [])],
    },
  };
}

export { VORMSTATUS };

/* Alleen voor de opmaakregressietoetsen. */
export { kort as _kortVoorTests };
