/* ============================================================================
   PSEO — DE PUBLICATIEBESLISSING
   ----------------------------------------------------------------------------
   DIT IS HET PRODUCT. De paginagenerator is het bijproduct.

   In deze repository is al één keer een pagina-laag gebouwd omdat het KON:
   349 regionale gebiedspagina's. Gemeten over 2026-08-28 t/m 2026-11-27
   leverden die samen 29 klikken op 4.014 vertoningen, bij een niet-merkopbrengst
   van 3 klikken voor de hele site. De pagina's ranken — 27 ervan haalden hun
   enige klik vanaf positie 1,0 tot 7,8 — dus meer woorden of meer links
   veranderen daar niets. Een engine die pagina's maakt omdat het kan, maakt dus
   aantoonbaar waardeloze pagina's.

   Daarom staat hier een LADDER met twaalf standen en acht poorten. Elke poort
   WEIGERT standaard: hij laat alleen door op een POSITIEVE meting. Een
   ontbrekende meting is nooit een stilzwijgend ja.

   DE TWAALF STANDEN
     1  ALLEEN_DATABASE             de entiteit staat in een gemeten laag; er is
                                    geen pagina van gemaakt
     2  KANDIDAAT                   er is een paginaobject; nog geen poort gedraaid
     3  GEWEIGERD_VRAAGBEWIJS       P1 — de zoekvraag is niet gemeten, afgewezen,
                                    uitgesteld, of de PROEF-plek is al bezet
     4  GEWEIGERD_GEEN_EIGEN_INHOUD P2 — te weinig feiten die nergens anders staan
     5  GEWEIGERD_KANNIBALISEERT    P3 — een bestaande of eerder goedgekeurde
                                    pagina pakt dezelfde vraag
     6  GEWEIGERD_GEEN_RAPPORTAGE   P4 — de motor levert voor deze entiteit geen
                                    rapportage, of niet over dit onderwerp
     7  GEWEIGERD_GEEN_CONVERSIEWEG P5 — er is geen vlag die deze belofte mag doen
     8  GEWEIGERD_TE_VEEL_OVERLAP   P6 — de tekst zit in de band van de weerlegde as
     9  GEWEIGERD_GEEN_BRONRECHT    P7 — voor een bron van deze kandidaat is geen
                                    rechtspositie gemeten
    10  GEWEIGERD_NIET_ACTUEEL      P8 — een bron draagt geen ophaaldatum, is te
                                    lang niet opnieuw opgehaald, of haar
                                    geldigheid is verstreken
    11  WACHT_OP_VRIJGAVE           alle acht poorten door; het bestand is lokaal
                                    gemaakt en wacht op een mens
    12  GEPUBLICEERD                een mens heeft vrijgegeven EN de route staat
                                    als INDEX in data/seo/routes.json

   WAAROM ER TWEE POORTEN BIJ ZIJN GEKOMEN. §24 somt twaalf controles per batch
   op. Zes poorten dekten daarvan vijf; bronrechten en actualiteit hadden geen
   poort, en de overige vijf (interne links, canonicals, structured data,
   mobiele werking, indexeerbaarheid) zijn pas op een gerenderd bestand te meten
   en staan daarom in `publicatiegereed.mjs`. Bronrechten werd tot dan toe
   alleen als PROXY gemeten: `p2EigenInhoud` eist een bron met url én
   ophaaldatum, en een url is geen licentie. Actualiteit was een waarschuwing en
   nooit een weigering.

   P7 EN P8 BOUWEN NIETS NA. P7 roept `poortVoor()` van de bestaande
   licentiepoort aan, P8 roept `verouderdWaarom()` van de bestaande
   netbeheerder-intelligence aan. Beide via `publicatiegereed.mjs`, dat de
   kandidaatvorm naar de vorm van die twee functies brengt en verder niets doet.

   STAND 10 IS VOOR DEZE ENGINE ONBEREIKBAAR, EN DAT IS HET ONTWERP.
   `data/seo/publicatiebesluit.json` zegt het al: "Zonder een regel in
   `vrijgegeven` promoveert een route NOOIT automatisch naar INDEX, ook niet als
   het bewijs toereikend is. Dit bestand is de plek waar een mens de
   verantwoordelijkheid neemt." Deze module leest dat bestand en kan er niets in
   schrijven. Zie `isVrijgegeven()`.

   WAT DEZE MODULE NIET OPNIEUW BOUWT
     · de vlaggen en de conversieweg  → scripts/seo/conversie.mjs
     · de overlapmaatstaf             → scripts/seo/pseo/overlap.mjs, met de
                                        definitie van poort 11 in audit.mjs
     · de rapportagedekking           → scripts/seo/pseo/dekking.mjs, gemeten met
                                        scripts/rapport/engine.mjs
     · de bronrechten en de actualiteit → scripts/seo/pseo/publicatiegereed.mjs,
                                        dat op zijn beurt de licentiepoort en
                                        netbeheerder-intelligence aanroept
     · het vrijgavebesluit            → data/seo/publicatiebesluit.json
   ========================================================================== */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { conversieVoor, vlagVoor } from '../conversie.mjs';
import {
  shingles, hoogsteOverlap, feitenNietElders, kannibalisatie, bestaandePaginas,
  eigenPaginas,
  PILOTDREMPEL, KERNSIGNAAL_DREMPEL, POORT11,
} from './overlap.mjs';
import { dekkingVoor } from './dekking.mjs';
import { ADVIES } from './entiteiten.mjs';
import { hoofdtekstVan } from './pagina.mjs';
import { bronrechtenVan, actualiteitVan } from './publicatiegereed.mjs';
import { staatAan, weigering } from '../../vlaggen.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..', '..');
export const PUBLICATIEBESLUITPAD = join(WORTEL, 'data', 'seo', 'publicatiebesluit.json');
export const ROUTESPAD = join(WORTEL, 'data', 'seo', 'routes.json');

export const STATUS = Object.freeze({
  ALLEEN_DATABASE: 'ALLEEN_DATABASE',
  KANDIDAAT: 'KANDIDAAT',
  GEWEIGERD_VRAAGBEWIJS: 'GEWEIGERD_VRAAGBEWIJS',
  GEWEIGERD_GEEN_EIGEN_INHOUD: 'GEWEIGERD_GEEN_EIGEN_INHOUD',
  GEWEIGERD_KANNIBALISEERT: 'GEWEIGERD_KANNIBALISEERT',
  GEWEIGERD_GEEN_RAPPORTAGE: 'GEWEIGERD_GEEN_RAPPORTAGE',
  GEWEIGERD_GEEN_CONVERSIEWEG: 'GEWEIGERD_GEEN_CONVERSIEWEG',
  GEWEIGERD_TE_VEEL_OVERLAP: 'GEWEIGERD_TE_VEEL_OVERLAP',
  GEWEIGERD_GEEN_BRONRECHT: 'GEWEIGERD_GEEN_BRONRECHT',
  GEWEIGERD_NIET_ACTUEEL: 'GEWEIGERD_NIET_ACTUEEL',
  WACHT_OP_VRIJGAVE: 'WACHT_OP_VRIJGAVE',
  GEPUBLICEERD: 'GEPUBLICEERD',
});

/** De standen in de volgorde van de ladder, voor een telling die leesbaar is. */
export const STATUSVOLGORDE = Object.freeze([
  STATUS.ALLEEN_DATABASE,
  STATUS.KANDIDAAT,
  STATUS.GEWEIGERD_VRAAGBEWIJS,
  STATUS.GEWEIGERD_GEEN_EIGEN_INHOUD,
  STATUS.GEWEIGERD_KANNIBALISEERT,
  STATUS.GEWEIGERD_GEEN_RAPPORTAGE,
  STATUS.GEWEIGERD_GEEN_CONVERSIEWEG,
  STATUS.GEWEIGERD_TE_VEEL_OVERLAP,
  STATUS.GEWEIGERD_GEEN_BRONRECHT,
  STATUS.GEWEIGERD_NIET_ACTUEEL,
  STATUS.WACHT_OP_VRIJGAVE,
  STATUS.GEPUBLICEERD,
]);

/** Welke poort bij welke weigering hoort. */
export const POORTSTATUS = Object.freeze({
  P1_VRAAGBEWIJS: STATUS.GEWEIGERD_VRAAGBEWIJS,
  P2_EIGEN_INHOUD: STATUS.GEWEIGERD_GEEN_EIGEN_INHOUD,
  P3_KANNIBALISATIE: STATUS.GEWEIGERD_KANNIBALISEERT,
  P4_RAPPORTAGEDEKKING: STATUS.GEWEIGERD_GEEN_RAPPORTAGE,
  P5_CONVERSIEWEG: STATUS.GEWEIGERD_GEEN_CONVERSIEWEG,
  P6_UNICITEIT: STATUS.GEWEIGERD_TE_VEEL_OVERLAP,
  P7_BRONRECHTEN: STATUS.GEWEIGERD_GEEN_BRONRECHT,
  P8_ACTUALITEIT: STATUS.GEWEIGERD_NIET_ACTUEEL,
});

/* -------------------------------------------------------- het vrijgavebesluit */

let _vrijgave = null;
let _index = null;

export function publicatiebesluit(pad = PUBLICATIEBESLUITPAD) {
  if (!_vrijgave) _vrijgave = JSON.parse(readFileSync(pad, 'utf8'));
  return _vrijgave;
}

export function herlaad() {
  _vrijgave = null;
  _index = null;
}

function indexRoutes(pad = ROUTESPAD) {
  if (!_index) {
    const reg = existsSync(pad) ? JSON.parse(readFileSync(pad, 'utf8')) : { routes: [] };
    _index = new Set((reg.routes || []).filter((r) => r.staat === 'INDEX').map((r) => r.route));
  }
  return _index;
}

/**
 * Heeft een mens deze route vrijgegeven, EN staat hij als INDEX in het
 * routeregister?
 *
 * Twee voorwaarden en geen van beide is af te leiden uit iets wat deze engine
 * zelf berekent. Daarom is stand 10 hier onbereikbaar: `vrijgegeven` is een
 * handmatige regel in data/seo/publicatiebesluit.json en `routes.json` wordt
 * door de bouwketen geschreven.
 */
export function isVrijgegeven(route) {
  /* ========================================================================
     DE VLAG `seo_publicatiebatches` — §57, ONDERDEEL TIEN
     ------------------------------------------------------------------------
     EEN DERDE VOORWAARDE, NAAST DE TWEE DIE HIER AL STONDEN. Vrijgave vraagt
     een handmatige regel in data/seo/publicatiebesluit.json EN de stand INDEX
     in data/seo/routes.json; daar komt nu een centrale schakelaar bij. Alle
     drie moeten waar zijn, en de vlag is de enige die niet per route maar in
     één keer voor de hele as geldt — dat is wat §57 met 'onafhankelijk
     activeerbaar onderdeel' bedoelt.

     PUBLIEK, DUS STANDAARD UIT. Gemeten in deze werkboom: het besluitbestand
     draagt 327 vrijgegeven routes. Zonder deze vlag zou één `git pull` in een
     opstelling die nog niet klaar is 327 pagina's op INDEX zetten. Met de
     vlag uit is dat getal 0 en blijft elk van de 327 besluiten staan.

     DE VLAG HAALT GEEN BESLUIT WEG. `publicatiebesluit()` blijft het bestand
     onverkort teruggeven; alleen de UITSPRAAK of een route vandaag vrij is,
     valt negatief uit. Een vlag die een besluit zou wissen, zou de weg terug
     afsnijden.
     ==================================================================== */
  if (!staatAan('seo_publicatiebatches')) return false;
  const besluit = publicatiebesluit();
  const sleutel = String(route).replace(/^\/+/, '');
  return Boolean(besluit.vrijgegeven?.[sleutel]) && indexRoutes().has(sleutel);
}

/**
 * Waarom een route niet vrij is, in de vorm die een lezer tot actie brengt.
 *
 * DRIE REDENEN EN NIET EEN. Zonder deze functie zou een route die door de vlag
 * dicht staat niet te onderscheiden zijn van een route waarvoor niemand een
 * besluit heeft genomen — en dat zijn twee verschillende acties: de een vraagt
 * een omgevingsvariabele, de ander een mens.
 */
export function waaromNietVrijgegeven(route) {
  const sleutel = String(route).replace(/^\/+/, '');
  if (!staatAan('seo_publicatiebatches')) return weigering('seo_publicatiebatches');
  if (!besluitVoor(sleutel)) {
    return `er is geen regel voor '${sleutel}' onder \`vrijgegeven\` in data/seo/publicatiebesluit.json; `
      + 'deze engine kan dat bestand niet schrijven';
  }
  if (!indexRoutes().has(sleutel)) {
    return `'${sleutel}' staat niet als INDEX in data/seo/routes.json`;
  }
  return null;
}

function besluitVoor(sleutel) {
  return Boolean(publicatiebesluit().vrijgegeven?.[sleutel]);
}

/* ============================================================================
   DE ZES POORTEN
   ----------------------------------------------------------------------------
   Elke poort is een functie die `{ ok, waarom, meting }` teruggeeft. `ok: true`
   betekent: er is een POSITIEVE meting gevonden. Elke andere uitkomst, ook een
   uitzondering of een ontbrekend bestand, is `ok: false`.
   ========================================================================== */

/* -- P1 · is de zoekvraag voor deze soort gemeten, en mag hij gebouwd worden? */

export function p1Vraagbewijs(k, { proefPlekken = new Map() } = {}) {
  if (!k.registerrij) {
    /* EEN ONTBREKENDE RIJ IS SINDS 8 DECEMBER 2026 GEEN WEIGERINGSGROND MEER,
       maar zij blijft een ONTBREKENDE METING. §1 van
       docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md: "Een
       ontbrekende registerrij is geen reden om een relevante categorie niet te
       onderzoeken of ontwikkelen."

       Deze poort laat zo'n soort nu door wanneer er een vastgelegd
       overkoepelend besluit onder ligt, en NOOIT op zichzelf: zonder dat
       besluit staat de weigering er nog precies zo. En `meting` blijft
       ONGEMETEN, want er is nog steeds niets gemeten — het besluit staat
       apart onder `besluit`, zodat een lezer die twee niet verwart. */
    if (k.adviesbesluit && k.advies !== ADVIES.ONGEMETEN && k.advies !== ADVIES.AFWIJZEN) {
      const b = k.adviesbesluit;
      return {
        ok: true,
        waarom: `de soort '${k.familie}' heeft GEEN rij in het entiteitregister en er is dus geen `
          + `meting die zegt dat er vraag naar is. Een DIRECTIEBESLUIT laat haar toch ontwikkelen `
          + `(${b.opdrachtregel || b.opdracht}, ${b.datum}). De ontbrekende meting blijft een `
          + 'ontbrekende meting en is een prioriteringsgegeven; de overige poorten blijven '
          + 'onverkort gelden',
        meting: { advies: ADVIES.ONGEMETEN, registerrij: null },
        besluit: {
          advies: k.advies, opdracht: b.opdracht, regel: b.opdrachtregel || null, datum: b.datum,
        },
      };
    }
    return {
      ok: false,
      waarom: `de soort '${k.familie}' heeft geen rij in het entiteitregister, dus is er geen `
        + 'meting die zegt dat er vraag naar is. De geografische as is precies zo gebouwd: '
        + '349 pagina\'s, 29 klikken',
      meting: { advies: ADVIES.ONGEMETEN, registerrij: null },
    };
  }
  if (k.advies === ADVIES.AFWIJZEN) {
    return {
      ok: false,
      waarom: `het entiteitregister wijst de soort '${k.registerrij}' AF. Een poort die deze `
        + 'soort toch doorlaat, is kapot',
      meting: { advies: k.advies, registerrij: k.registerrij },
    };
  }
  if (k.advies === ADVIES.UITSTELLEN) {
    return {
      ok: false,
      waarom: `het entiteitregister zet de soort '${k.registerrij}' op UITSTELLEN: niet nu, en de `
        + 'ontbrekende voorwaarde staat in de bron',
      meting: { advies: k.advies, registerrij: k.registerrij },
    };
  }
  if (k.advies === ADVIES.PROEF) {
    const bezet = proefPlekken.get(k.registerrij);
    if (bezet && bezet !== k.url) {
      return {
        ok: false,
        waarom: `PROEF betekent: bouw er precies ÉÉN en meet. Die plek voor '${k.registerrij}' is `
          + `bezet door ${bezet}`,
        meting: { advies: k.advies, registerrij: k.registerrij, bezet_door: bezet },
      };
    }
    return {
      ok: true,
      waarom: `het entiteitregister zet deze soort op PROEF: precies één pagina mag, en dit is hem`,
      meting: { advies: k.advies, registerrij: k.registerrij, proef: true },
    };
  }
  if (k.advies === ADVIES.BOUWEN) {
    /* EEN BESLUIT WORDT NIET ALS METING GERAPPORTEERD. Sinds 7 december 2026
       kan een directiebesluit het advies van een registerrij overrulen (zie
       data/directiebesluiten.json en `adviesVoor()` in entiteiten.mjs). Die
       twee zijn niet hetzelfde ding, en deze poort geeft zijn uitkomst terug
       onder de sleutel `meting`. Zou hij hier alleen `k.advies` noemen, dan
       stond er "het entiteitregister adviseert BOUWEN" bij een rij die
       AFWIJZEN meet — en dan is de nulmeting die §1 van de opdracht juist wil
       behouden, uit het verslag verdwenen. Daarom staan ze hier beide, met de
       opdracht erbij die het besluit geeft. */
    if (k.adviesbesluit) {
      const b = k.adviesbesluit;
      return {
        ok: true,
        waarom: `een DIRECTIEBESLUIT laat '${k.registerrij}' bouwen (${b.opdrachtregel || b.opdracht}, `
          + `${b.datum}). De METING onder die rij staat onveranderd op ${b.advies_was} met `
          + `zoekvraag ${k.adviesrij ? k.adviesrij.zoekvraag_oordeel : 'onbekend'} en commercieel `
          + `${k.adviesrij ? k.adviesrij.commercieel : 'onbekend'}; zij is historische nulmeting en `
          + 'geen afwijzingsgrond meer. De overige poorten blijven onverkort gelden',
        meting: {
          advies: b.advies_was,
          registerrij: k.registerrij,
          zoekvraag_oordeel: k.adviesrij ? k.adviesrij.zoekvraag_oordeel : null,
          commercieel: k.adviesrij ? k.adviesrij.commercieel : null,
        },
        besluit: {
          advies: k.advies, opdracht: b.opdracht, regel: b.opdrachtregel || null, datum: b.datum,
        },
      };
    }
    return {
      ok: true,
      waarom: `het entiteitregister adviseert BOUWEN voor '${k.registerrij}': zoekvraag aangetoond, `
        + 'zakelijke intentie, en informatie die per entiteit echt verschilt',
      meting: { advies: k.advies, registerrij: k.registerrij },
    };
  }
  return {
    ok: false,
    waarom: `onbekend advies '${k.advies}' — een onbekende waarde is geen toestemming`,
    meting: { advies: k.advies, registerrij: k.registerrij },
  };
}

/* -- P2 · draagt deze pagina eigen inhoud die nergens anders al staat? ------- */

/* HET AANTAL BESTAANDE PAGINA'S WORDT GETELD EN NIET OPGESCHREVEN. Hier stond
   'de 448 bestaande pagina's' als letterlijk getal in de reden die een lezer te
   zien krijgt. Op 5 december 2026 kwamen er twee onderwerppagina's bij en was
   dat getal onwaar in een uitspraak die juist naspeurbaarheid belooft. Het
   corpus is `bestaandePaginas()`, dus wordt het daar opgevraagd. */
const corpusOmvang = () => bestaandePaginas().length;

export function p2EigenInhoud(k, opties = {}) {
  /* DE EIGEN GEPUBLICEERDE PAGINA HOORT NIET IN HET CORPUS WAARTEGEN DEZE
     KANDIDAAT WORDT GEMETEN. Zonder deze uitsluiting staan al zijn feiten 'al
     ergens' zodra hij één keer is gepubliceerd, en weigert deze poort hem met
     '0 van de 6 feiten komen nergens voor'. Dat is zelfvergelijking en geen
     kwaliteitsoordeel; §6 van de elfde opdracht draagt de reparatie op. De
     vergelijking met alle ANDERE pagina's blijft onverkort. */
  const eigen = opties.eigen || eigenPaginas(k, opties);
  const nieuw = feitenNietElders(k.feiten, { ...opties, uitgezonderd: eigen });
  const bronnenMetUrl = (k.bronnen || []).filter((b) => b.url && b.opgehaald);
  const drempel = PILOTDREMPEL.min_eigen_feiten;
  const corpusNu = corpusOmvang() - eigen.size;
  const eigenNoot = eigen.size
    ? ` (de eigen gepubliceerde pagina ${[...eigen].join(', ')} is buiten de vergelijking gelaten)`
    : '';

  if (nieuw.length < drempel) {
    return {
      ok: false,
      /* ══ DE CORPUSOMVANG STAAT IN `meting` EN NIET IN DEZE TEKST ════════════
         Hier stond "...komen nergens in de ${corpusNu} bestaande pagina's
         voor...", en dat getal maakte dit BESLUIT onreproduceerbaar.

         GEMETEN OP 9 DECEMBER 2026, in CI op PR #93: de poort "de
         generatorketen wijzigde bestanden" viel op twee bestanden, en het
         verschil in `data/seo/kandidaatselectie.json` was precies dit getal —
         1.567 bij mij, 1.613 in CI — plus het `_gemeten_op` dat daardoor
         meeliep.

         DE OORZAAK IS DE STAPVOLGORDE VAN bouw.mjs. `corpusOmvang()` leest
         data/seo/paginaclassificatie.json, en `classificeer` draait NA
         `kies-kandidaten`. Dit getal is dus altijd de corpusomvang van de
         VORIGE ketenrun, en na een publicatieronde klopt het pas bij de
         tweede bouw. Dat is dezelfde oscillatie als die in qa-nieuws.mjs, en
         zij kostte hier een CI-ronde van ruim een uur per publicatie.

         WAAR HET GETAL WEL EN NIET BLIJFT, en ik heb dat nagemeten in plaats
         van aangenomen. Het staat in `meting.corpus` hieronder, en die `meting`
         gaat WEL naar elke aanroeper in het geheugen — `beslis()` geeft haar
         terug — maar NIET naar data/seo/kandidaatselectie.json: dat bestand
         bewaart per kandidaat alleen `route`, `familie`, `staat`, `waarom` en
         `haalt_alle_poorten`. Nagemeten op 9 december 2026.

         De corpusomvang is dus niet langer in dat grootboek te vinden, en dat
         is de prijs van reproduceerbaarheid: een getal dat per definitie
         verandert zodra de site groeit, hoort niet in een bestand dat
         byte-identiek moet blijven. Wie het wil weten, leest het uit de
         uitvoer van de ketenrun of uit `beslis()` zelf; daar is staleness
         onmogelijk.

         Wat in `waarom` blijft staan is wat het besluit DRAAGT — hoeveel eigen
         feiten er zijn en wat de drempel is — en dat verandert niet met de
         omvang van de site. */
      waarom: `${nieuw.length} van de ${k.feiten.length} feiten komen nergens in de bestaande `
        + `pagina's voor; de drempel is ${drempel}. Minder dan dat is geen onderwerp maar een `
        + `herschikking van wat er al staat${eigenNoot}`,
      meting: {
        eigen_feiten: nieuw.length, feiten_totaal: k.feiten.length, drempel,
        corpus: corpusNu, eigen_uitgezonderd: [...eigen],
      },
    };
  }
  if (!bronnenMetUrl.length) {
    return {
      ok: false,
      waarom: 'geen enkele bron draagt zowel een url als een ophaaldatum. Een feit zonder '
        + 'naspeurbare bron is op een Vibe-pagina geen feit',
      meting: { eigen_feiten: nieuw.length, bronnen_met_url: 0 },
    };
  }
  return {
    ok: true,
    waarom: `${nieuw.length} van de ${k.feiten.length} feiten staan letterlijk nergens in de `
      + `${corpusOmvang()} bestaande pagina's, en er ${bronnenMetUrl.length === 1 ? 'is' : 'zijn'} `
      + `${bronnenMetUrl.length} bron(nen) met url en ophaaldatum`,
    meting: {
      eigen_feiten: nieuw.length,
      feiten_totaal: k.feiten.length,
      drempel,
      bronnen_met_url: bronnenMetUrl.length,
      voorbeelden: nieuw.slice(0, 3),
    },
  };
}

/* -- P3 · kannibaliseert hij een bestaande of eerder goedgekeurde pagina? ---- */

export function p3Kannibalisatie(k, { wortel = WORTEL, goedgekeurd = [], eigen = null } = {}) {
  /* EEN PAGINA KANNIBALISEERT ZICHZELF NIET. Staat deze route in de registers
     die DEZE motor zelf schrijft, dan is de pagina op die url de kandidaat
     zelf — niet een concurrent. §6 van de elfde opdracht: "Een gepubliceerde
     pagina mag niet worden afgekeurd uitsluitend omdat haar eigen URL al
     bestaat." Een pagina van een andere generator op dezelfde url staat NIET
     in die registers en blijft dus een botsing; dat is de weigering die de
     bestaande gemeente-URL's beschermt. */
  const mij = eigen || eigenPaginas(k, { wortel });
  const tegenBestaand = kannibalisatie(k, { wortel, uitgezonderd: mij });
  const tegenEigen = goedgekeurd.length
    ? kannibalisatie(k, { wortel, tegen: goedgekeurd, uitgezonderd: mij })
    : [];
  const alles = [...tegenBestaand, ...tegenEigen];
  const eigenNoot = mij.size
    ? `. De eigen gepubliceerde pagina (${[...mij].join(', ')}) is buiten de vergelijking gelaten`
    : '';

  if (alles.length) {
    return {
      ok: false,
      waarom: `${alles.length} botsing(en): ${alles.slice(0, 3).map((b) => `${b.regel} met ${b.url}`).join('; ')}`
        + `${alles.length > 3 ? ` en ${alles.length - 3} meer` : ''}${eigenNoot}`,
      meting: {
        botsingen: alles, drempel_kernsignaal: KERNSIGNAAL_DREMPEL, eigen_uitgezonderd: [...mij],
      },
    };
  }
  return {
    ok: true,
    waarom: `geen botsing met de ${corpusOmvang() - mij.size} bestaande pagina's en geen met de `
      + `${goedgekeurd.length} eerder goedgekeurde kandidaten: geen gelijke url, geen gelijk aanbod `
      + `op hetzelfde gebied, en het kernsignaal blijft onder ${KERNSIGNAAL_DREMPEL}${eigenNoot}`,
    meting: {
      botsingen: [], drempel_kernsignaal: KERNSIGNAAL_DREMPEL, eigen_uitgezonderd: [...mij],
    },
  };
}

/* -- P4 · draagt de rapportagemotor voor deze entiteit werkelijk inhoud? ----- */

export function p4Rapportagedekking(k, opties = {}) {
  let d;
  try {
    d = dekkingVoor(k.rapportagetype_entiteit, opties.dekkingspad);
  } catch (e) {
    return {
      ok: false,
      waarom: `de dekkingsmeting is niet te lezen: ${e.message}`,
      meting: null,
    };
  }
  if (!d) {
    return {
      ok: false,
      waarom: `voor entiteit '${k.rapportagetype_entiteit}' is geen rapportage gemeten. `
        + 'Niet gemeten is geen dekking; er is geen standaardwaarde',
      meting: { entiteit: k.rapportagetype_entiteit, gemeten: false },
    };
  }
  if (d.status !== 'GEREED') {
    return {
      ok: false,
      waarom: `de gemeten rapportage voor '${k.rapportagetype_entiteit}' is ${d.status}: ${d.waarom || 'zonder reden'}. `
        + 'Een pagina die een rapportage belooft die ONVOLDOENDE_DATA oplevert, wordt niet gepubliceerd',
      meting: { entiteit: k.rapportagetype_entiteit, status: d.status, meetgeval: d.meetgeval },
    };
  }
  if (!d.gereed.includes(k.subjectmodule)) {
    return {
      ok: false,
      waarom: `de rapportage is wel GEREED, maar de module '${k.subjectmodule}' die het ONDERWERP van `
        + `deze pagina draagt, werd niet GEREED (wel: ${d.gereed.join(', ')}). Dan gaat het document `
        + 'over iets anders dan de pagina',
      meting: { entiteit: k.rapportagetype_entiteit, status: d.status, gereed: d.gereed, subjectmodule: k.subjectmodule },
    };
  }
  return {
    ok: true,
    waarom: `gemeten met ${d.meetgeval}: status ${d.status}, dataversie ${d.dataversie}, `
      + `${d.gereed.length} modules GEREED waaronder '${k.subjectmodule}'. ${d.bereik}`,
    meting: {
      entiteit: k.rapportagetype_entiteit, status: d.status, dataversie: d.dataversie,
      gereed: d.gereed, leeg: d.leeg, meetgeval: d.meetgeval, momentopname: d.momentopname,
    },
  };
}

/* -- P5 · is er een conversieweg die deze belofte mag doen? ------------------ */

export function p5Conversieweg(k, opties = {}) {
  const vlag = vlagVoor(k.rapportagetype);
  if (!vlag) {
    return {
      ok: false,
      waarom: `'${k.rapportagetype}' heeft geen vlag in data/seo/vlaggen.json`,
      meting: { rapportagetype: k.rapportagetype, vlag: null },
    };
  }
  if (vlag.aan !== true) {
    return {
      ok: false,
      waarom: `de vlag van '${k.rapportagetype}' staat UIT: ${vlag.reden}`,
      meting: { rapportagetype: k.rapportagetype, aan: false, poorten: vlag.poorten },
    };
  }
  if (vlag.entiteit !== k.rapportagetype_entiteit) {
    return {
      ok: false,
      waarom: `de vlag van '${k.rapportagetype}' hoort bij entiteit '${vlag.entiteit}' en deze `
        + `kandidaat bij '${k.rapportagetype_entiteit}'`,
      meting: { rapportagetype: k.rapportagetype, vlagentiteit: vlag.entiteit },
    };
  }

  /* ══ EERST OP RAPPORTAGETYPE, DAN OP ENTITEIT ═══════════════════════════════
     DEZE POORT WAS OP ENTITEIT GESLEUTELD, en dat is precies het onderscheid
     dat zij niet kan maken: `VASTGOEDTYPEN` geeft `gebied` en
     `bedrijventerrein` beide `entiteit: 'gebied'`. Gemeten op 8 december 2026,
     toen de terreinmodule er kwam: "de vlag belooft … terrein, maar terrein
     werd niet GEREED in de gemeten rapportage" — over een hoofdstuk dat in een
     run van `--type gebied` met recht ontbreekt, want de engine filtert het met
     `alleenBij`. De poort weigerde dus een kandidaat op het bewijs van een
     ander document.

     Een sleutel op de naam van het RAPPORTAGETYPE is zo fijn als het
     onderscheid dat gemaakt moet worden; staat die er niet, dan blijft de
     entiteit de grond. Zo hoeft niet elk type een eigen meetgeval te dragen,
     en kan een type dat het nodig heeft er een krijgen (zie MEETGEVALLEN in
     dekking.mjs). */
  let d = null;
  let dekkingVia = null;
  for (const [sleutel, soort] of [[k.rapportagetype, 'rapportagetype'], [k.rapportagetype_entiteit, 'entiteit']]) {
    if (!sleutel || d) continue;
    try {
      const kandidaat = dekkingVoor(sleutel, opties.dekkingspad);
      if (kandidaat) { d = kandidaat; dekkingVia = soort; }
    } catch { /* een onleesbaar dekkingsbestand is hieronder 'niet gemeten' */ }
  }
  if (!d || d.status !== 'GEREED') {
    return {
      ok: false,
      waarom: 'zonder gemeten GEREED-rapportage voor dit rapportagetype of zijn entiteit is niet '
        + 'na te rekenen of de modules die de vlag belooft ook geleverd worden',
      meting: {
        rapportagetype: k.rapportagetype,
        gezocht_op: [k.rapportagetype, k.rapportagetype_entiteit].filter(Boolean),
        dekking: d ? d.status : 'niet gemeten',
      },
    };
  }
  const ontbreekt = (vlag.modules || []).filter((m) => !d.gereed.includes(m));
  if (ontbreekt.length) {
    return {
      ok: false,
      waarom: `de vlag belooft de modules ${vlag.modules.join(', ')}, maar ${ontbreekt.join(', ')} `
        + `werd niet GEREED in de gemeten rapportage (gevonden op ${dekkingVia}, meetgeval `
        + `${d.meetgeval || 'onbekend'})`,
      meting: { rapportagetype: k.rapportagetype, ontbreekt, dekking_via: dekkingVia, meetgeval: d.meetgeval || null },
    };
  }

  const conversie = conversieVoor(k);
  if (!conversie) {
    return {
      ok: false,
      waarom: 'scripts/seo/conversie.mjs geeft voor deze kandidaat geen conversieweg terug',
      meting: { rapportagetype: k.rapportagetype, conversie: null },
    };
  }
  if (conversie.aan !== true) {
    return {
      ok: false,
      waarom: `conversie.mjs valt terug op '${conversie.fallback?.propositie}' in plaats van het `
        + 'rapportagetype bij naam te noemen',
      meting: { rapportagetype: k.rapportagetype, fallback: conversie.fallback },
    };
  }

  /* GEMETEN NUANCE, GEEN WEIGERING. De module die het onderwerp van de pagina
     draagt, hoeft niet in de modulelijst van de vlag te staan. Staat hij er
     niet in, dan belooft de knop MINDER dan de pagina belooft — en dat is de
     veilige richting, dezelfde die conversie.mjs voor zijn terugval gebruikt.
     Het hoort wel zichtbaar te zijn, dus het staat in de meting en op de
     pagina. */
  const zwakker = !(vlag.modules || []).includes(k.subjectmodule);

  return {
    ok: true,
    waarom: `de vlag van '${k.rapportagetype}' staat AAN voor entiteit '${vlag.entiteit}', al haar `
      + `${(vlag.modules || []).length} modules werden GEREED, en conversie.mjs levert de knop `
      + `"${conversie.ctaTekst}" naar ${conversie.ctaRoute}`
      + `${zwakker ? `. LET OP: de onderwerpmodule '${k.subjectmodule}' staat niet in die modulelijst, dus de knop belooft minder dan deze pagina behandelt` : ''}`,
    meting: {
      rapportagetype: k.rapportagetype,
      aan: true,
      cta: conversie.ctaTekst,
      bestemming: conversie.ctaUrl,
      automatisch: conversie.automatisch,
      belofte_zwakker_dan_onderwerp: zwakker,
    },
    conversie,
  };
}

/* -- P6 · is de inhoud uniek genoeg? ---------------------------------------- */

/**
 * HET CONVERSIEBLOK ZIT IN DE METING, EN DAT IS EEN KEUZE MET EEN GEVOLG.
 *
 * De knop en zijn belofte komen uit één centrale component
 * (scripts/seo/conversie.mjs) en zijn dus op elke pagina met hetzelfde
 * rapportagetype woordelijk gelijk. HOE GROOT DAT BLOK IS, STAAT NIET HIER MAAR
 * IN `CONVERSIEBLOK` in pagina.mjs, en `test/pagina.test.mjs` rekent elk getal
 * daar opnieuw na. Een getal in dit commentaar zou stil verjaren zodra een
 * gedeelde laag verandert — dat is op 2026-11-30 ook gebeurd, en daarom staat
 * het nu één plek verderop met een toets eronder.
 *
 * Het blijft meetellen, om twee redenen. Het STAAT straks in `<main>`, net als
 * op de 448 bestaande pagina's waarop de drempel is gekalibreerd; het eruit
 * halen zou kandidaten met een andere maat meten dan de ijkpopulatie. En het
 * gevolg is juist: bij de kortste kandidaten komt volgens
 * `CONVERSIEBLOK.grootste_aandeel` tweederde van de hoofdtekst uit dat gedeelde
 * blok, en zo'n pagina is naar inhoud grotendeels hetzelfde als elke andere
 * pagina van haar soort. Dat is een goede reden om haar niet te publiceren.
 */
export function p6Uniciteit(
  k,
  { wortel = WORTEL, conversie = null, extra = null, eigen = null } = {}
) {
  const tekst = hoofdtekstVan(k, conversie);
  const set = shingles(tekst);
  if (set.size < 40) {
    /* Dezelfde ondergrens als poort 11 in audit.mjs. Daar slaat hij een paar
       over; hier is hij een WEIGERING, want een kandidaat met minder dan veertig
       vijfwoordreeksen is een pagina van minder dan ongeveer vijfenveertig
       woorden en dan valt er niets te meten. */
    return {
      ok: false,
      waarom: `de pagina heeft ${set.size} vijfwoordreeksen; onder de 40 van poort 11 valt er niets `
        + 'te meten en is er ook niets te lezen',
      meting: { shingles: set.size, ondergrens: 40 },
    };
  }
  /* DE EIGEN GEPUBLICEERDE PAGINA WORDT NIET MET ZICHZELF VERGELEKEN. Gemeten
     op 7 december 2026: jaccard 0,5849 van een kandidaat met zijn eigen
     pagina, ruim boven de pilotdrempel van 0,16. §6 van de elfde opdracht:
     "Haar eigen tekst onderdeel is van de overlapmeting" mag geen
     afkeuringsgrond zijn. Alle andere pagina's blijven meedoen, dus een
     tweede pagina over hetzelfde onderwerp valt hier nog steeds door. */
  const mij = eigen || eigenPaginas(k, { wortel });
  const h = hoogsteOverlap(set, { wortel, extra, uitgezonderd: mij });
  if (h.jaccard > PILOTDREMPEL.jaccard) {
    return {
      ok: false,
      waarom: `jaccard ${h.jaccard.toFixed(4)} met ${h.url} boven de pilotdrempel `
        + `${PILOTDREMPEL.jaccard}. Die drempel is het midden van de LEGE BAND tussen de bestaande `
        + `pagina's met een eigen onderwerp (hoogste ${PILOTDREMPEL.eigen_onderwerp_max_jaccard}) en `
        + `de enige sjabloonfamilie die deze site heeft (laagste `
        + `${PILOTDREMPEL.sjabloonfamilie_min_jaccard}); de weerlegde geografische as begint pas bij `
        + `${PILOTDREMPEL.weerlegde_as_min_jaccard} en die laag bracht 29 klikken op. Nagerekend met `
        + 'node scripts/seo/pseo/kalibratie.mjs',
      meting: { jaccard: h.jaccard, tegen: h.url, drempel: PILOTDREMPEL.jaccard, shingles: set.size },
    };
  }
  if (h.hoogste_dekking > PILOTDREMPEL.dekking) {
    return {
      ok: false,
      waarom: `${(h.hoogste_dekking * 100).toFixed(1)} % van de kleinste van beide pagina's wordt `
        + `gedeeld met ${h.hoogste_dekking_url}; de grens is ${(PILOTDREMPEL.dekking * 100).toFixed(0)} % `
        + `(poort 11 houdt ${(POORT11.dekking * 100).toFixed(0)} % aan voor pagina's die al bestaan)`,
      meting: { dekking: h.hoogste_dekking, tegen: h.hoogste_dekking_url, drempel: PILOTDREMPEL.dekking },
    };
  }
  return {
    ok: true,
    waarom: `${set.size} vijfwoordreeksen · hoogste jaccard ${h.jaccard.toFixed(4)} met `
      + `${h.url || 'niets'} (drempel ${PILOTDREMPEL.jaccard}) · hoogste dekking `
      + `${(h.hoogste_dekking * 100).toFixed(1)} % (drempel ${(PILOTDREMPEL.dekking * 100).toFixed(0)} %)`,
    meting: {
      shingles: set.size,
      jaccard: h.jaccard,
      tegen: h.url,
      dekking: h.hoogste_dekking,
      dekking_tegen: h.hoogste_dekking_url,
      vergeleken_met: h.paren,
      eigen_uitgezonderd: h.eigen_overgeslagen || [],
      drempels: { jaccard: PILOTDREMPEL.jaccard, dekking: PILOTDREMPEL.dekking },
    },
    tekstShingles: set,
  };
}

/* -- P7 · is er voor elke bron een GEMETEN rechtspositie? -------------------- */

/**
 * HET VERSCHIL TUSSEN 'GEEN RECHTSPOSITIE' EN 'NIET OPENBAAR' IS HIER DE HELE
 * POORT, en het is een gemeten verschil en geen nuance.
 *
 * `poortVoor()` in de licentiepoort geeft twee uitkomsten:
 *   `ok`                   voor elke bron is er een post, in RECHTEN of in
 *                          BUITEN_RECHTEN. Een sleutel die in geen van beide
 *                          staat levert `onbekend: true` en dan is er niemand
 *                          die de rechten van die bron heeft bekeken.
 *   `publicatie_mogelijk`  elke post staat op `publiek: true`.
 *
 * DEZE POORT WEIGERT OP HET EERSTE EN NIET OP HET TWEEDE. Een pilotbestand is
 * een intern werkstuk; het transportvormenregister staat met een GEMETEN reden
 * op `publiek: false` ("GEEN licentieverklaring gemeten … Openbaar maken vraagt
 * eerst een licentiebesluit") en dat verbiedt een intern werkstuk niet. Zou
 * deze poort op `publicatie_mogelijk` weigeren, dan vielen 46 van de 84
 * kandidaten weg op een beslissing die een mens nog moet nemen, en dan is de
 * poort geen meting meer maar een vooruitlopen op een licentiebesluit.
 *
 * `publicatie_mogelijk` is daarom NIET weggelaten maar verplaatst: het is de
 * grens tussen de pilotvariant en de publicatiegerede variant in `pagina.mjs`,
 * en het staat in de meting van deze poort zodat het zichtbaar blijft.
 */
export function p7Bronrechten(k) {
  let r;
  try {
    r = bronrechtenVan(k);
  } catch (e) {
    return { ok: false, waarom: `de licentiepoort gooide een uitzondering: ${e.message}`, meting: null };
  }
  if (!r.ok) {
    return {
      ok: false,
      waarom: `${r.weigeringen.length} bron(nen) zonder gemeten rechtspositie: `
        + r.weigeringen.map((w) => `${w.bron} — ${w.waarom}`).join('; '),
      meting: { stand: r.stand, weigeringen: r.weigeringen, publicatie_mogelijk: r.publicatie_mogelijk },
    };
  }
  const nietPubliek = r.posten.filter((p) => !p.publiek);
  return {
    ok: true,
    waarom: `voor alle ${r.posten.length} bronnen is er een gemeten rechtspositie (stand ${r.stand})`
      + `${nietPubliek.length
        ? `. NIET PUBLICATIEGEREED: ${nietPubliek.map((p) => p.sleutel).join(', ')} staat op publiek: false, dus mag dit werkstuk lokaal bestaan en niet openbaar`
        : '. Elke bron staat op publiek: true, dus mag een publicatiegerede variant'}`,
    meting: {
      stand: r.stand,
      publicatie_mogelijk: r.publicatie_mogelijk,
      bronnen: r.posten.map((p) => ({ sleutel: p.sleutel, publiek: p.publiek, in_rechten: p.in_rechten })),
      credits: r.credits,
      niet_publiek: nietPubliek.map((p) => p.sleutel),
    },
    bronrechten: r,
  };
}

/* -- P8 · is de inhoud op de peildatum nog actueel? -------------------------- */

/**
 * `verouderdWaarom()` doet het werk; deze poort kiest alleen WAT een weigering
 * is.
 *
 * EEN KANDIDAAT ZONDER ENIGE BRON WEIGERT OOK. Nul bronnen levert nul
 * verouderde bronnen op, en zonder deze regel leest die nul als "niets
 * verlopen" — dezelfde val als een lege lijst die als volledig leest.
 *
 * @param {object} k
 * @param {object} [opties]
 * @param {string} [opties.nu] de peildatum als JJJJ-MM-DD. Een toets geeft hem
 *        mee; zonder hem beslist de systeemklok en verandert de uitkomst zonder
 *        dat de code verandert.
 */
export function p8Actualiteit(k, { nu = null } = {}) {
  let a;
  try {
    a = actualiteitVan(k, { nu });
  } catch (e) {
    return { ok: false, waarom: `de actualiteitsmeting gooide een uitzondering: ${e.message}`, meting: null };
  }
  if (!a.bronnen_totaal) {
    return {
      ok: false,
      waarom: 'deze kandidaat noemt geen enkele bron, dus is er niets waarvan de actualiteit te meten valt',
      meting: { bronnen_totaal: 0, verlopen: 0, grenzen: a.grenzen },
    };
  }
  if (a.verlopen) {
    const eerste = a.per_bron.find((x) => x.redenen.length);
    return {
      ok: false,
      waarom: `${a.verlopen} van de ${a.bronnen_totaal} bronnen is niet actueel. `
        + `${eerste.naam}: ${eerste.redenen.map((r) => `${r.code} — ${r.waarom}`).join('; ')}`,
      meting: {
        bronnen_totaal: a.bronnen_totaal,
        verlopen: a.verlopen,
        per_bron: a.per_bron.filter((x) => x.redenen.length),
        grenzen: a.grenzen,
      },
    };
  }
  return {
    ok: true,
    waarom: `alle ${a.bronnen_totaal} bronnen dragen een ophaaldatum binnen `
      + `${a.grenzen.max_ophaaldagen} dagen, geen verstreken geldigheid en geen brondatum ouder dan `
      + `${a.grenzen.max_brondagen} dagen`,
    meting: { bronnen_totaal: a.bronnen_totaal, verlopen: 0, grenzen: a.grenzen },
  };
}

/* ============================================================================
   HET BESLUIT
   ========================================================================== */

export const POORTEN = Object.freeze([
  ['P1_VRAAGBEWIJS', p1Vraagbewijs],
  ['P2_EIGEN_INHOUD', p2EigenInhoud],
  ['P3_KANNIBALISATIE', p3Kannibalisatie],
  ['P4_RAPPORTAGEDEKKING', p4Rapportagedekking],
  ['P5_CONVERSIEWEG', p5Conversieweg],
  ['P6_UNICITEIT', p6Uniciteit],
  ['P7_BRONRECHTEN', p7Bronrechten],
  ['P8_ACTUALITEIT', p8Actualiteit],
]);

/**
 * Het besluit over één kandidaat.
 *
 * ALLE ACHT POORTEN DRAAIEN, OOK NA EEN WEIGERING. De stand volgt uit de EERSTE
 * weigering — dat houdt de uitkomst voorspelbaar — maar een mens die moet
 * nareken wil alle acht uitslagen zien en niet alleen de eerste. Een poort die
 * na een eerdere weigering niet meer kan meten (P6 heeft de conversieweg van P5
 * nodig) meldt dat als zijn reden.
 *
 * @returns {{status, reden, poorten, conversie, tekstShingles, bronrechten}}
 */
export function beslis(k, opties = {}) {
  const poorten = [];
  let eerste = null;
  let conversie = null;
  let tekstShingles = null;
  let bronrechten = null;

  for (const [naam, fn] of POORTEN) {
    const extraOpties = naam === 'P6_UNICITEIT' ? { ...opties, conversie } : opties;
    let uit;
    try {
      uit = fn(k, extraOpties);
    } catch (e) {
      uit = { ok: false, waarom: `de poort gooide een uitzondering: ${e.message}`, meting: null };
    }
    if (naam === 'P5_CONVERSIEWEG' && uit.conversie) conversie = uit.conversie;
    if (naam === 'P6_UNICITEIT' && uit.tekstShingles) tekstShingles = uit.tekstShingles;
    if (naam === 'P7_BRONRECHTEN' && uit.bronrechten) bronrechten = uit.bronrechten;
    poorten.push({ poort: naam, ok: uit.ok, waarom: uit.waarom, meting: uit.meting ?? null });
    if (!uit.ok && !eerste) eerste = naam;
  }

  if (eerste) {
    const p = poorten.find((x) => x.poort === eerste);
    return {
      status: POORTSTATUS[eerste],
      reden: `${eerste} weigert: ${p.waarom}`,
      geweigerd_door: eerste,
      poorten,
      conversie,
      tekstShingles,
      bronrechten,
    };
  }

  if (isVrijgegeven(k.route)) {
    return {
      status: STATUS.GEPUBLICEERD,
      reden: `alle ${POORTEN.length} poorten door, en een mens heeft ${k.route} vrijgegeven in `
        + 'data/seo/publicatiebesluit.json terwijl de route als INDEX in data/seo/routes.json staat',
      geweigerd_door: null,
      poorten,
      conversie,
      tekstShingles,
      bronrechten,
    };
  }

  return {
    status: STATUS.WACHT_OP_VRIJGAVE,
    reden: `alle ${POORTEN.length} poorten door. De pagina is lokaal gemaakt en wacht op een mens: `
      + `zonder regel voor '${k.route}' onder \`vrijgegeven\` in data/seo/publicatiebesluit.json komt `
      + 'hij nooit op INDEX. Deze engine kan dat bestand niet schrijven',
    geweigerd_door: null,
    poorten,
    conversie,
    tekstShingles,
    bronrechten,
  };
}

/**
 * Het besluit over een hele lijst, in volgorde.
 *
 * DE VOLGORDE DOET TER ZAKE, en dat is geen tekort maar het ontwerp. Twee
 * kandidaten die elkaar kannibaliseren mogen er samen hoogstens één opleveren;
 * dan moet er een regel zijn die zegt WELKE. Dat is de eerste in de lijst, en de
 * lijst is deterministisch gesorteerd (familie, dan entiteitsleutel) zodat
 * dezelfde invoer dezelfde uitkomst geeft. De tweede krijgt een weigering die de
 * eerste bij naam noemt.
 *
 * Hetzelfde geldt voor de PROEF-plekken: het register zegt "bouw er precies
 * één", dus de eerste kandidaat van zo'n soort pakt de plek.
 */
export function beslisAlles(kandidaten, opties = {}) {
  const uit = [];
  const goedgekeurd = [];
  const extra = new Map();
  const proefPlekken = new Map();

  for (const k of kandidaten) {
    const b = beslis(k, { ...opties, goedgekeurd, extra, proefPlekken });
    uit.push({ kandidaat: k, besluit: b });
    if (b.status === STATUS.WACHT_OP_VRIJGAVE || b.status === STATUS.GEPUBLICEERD) {
      goedgekeurd.push(k);
      if (b.tekstShingles) extra.set(k.url, b.tekstShingles);
      if (k.advies === ADVIES.PROEF && k.registerrij && !proefPlekken.has(k.registerrij)) {
        proefPlekken.set(k.registerrij, k.url);
      }
    }
  }
  return uit;
}

/**
 * De telling: van N kandidaten naar M die wachten op vrijgave.
 *
 * TWEE TELLINGEN PER POORT, want zij antwoorden op verschillende vragen.
 *   per_poort_eerste  hoe vaak deze poort de EERSTE weigering was. Dit telt op
 *                     tot het aantal geweigerde kandidaten.
 *   per_poort_alle    hoe vaak deze poort weigerde, ongeacht of een eerdere
 *                     poort hem voor was. Hiermee is te zien dat een poort
 *                     werkelijk iets doet; zonder deze tweede telling lijkt een
 *                     late poort nooit te vuren terwijl hij wel weigert.
 */
export function telling(besluiten) {
  const per = {};
  for (const s of STATUSVOLGORDE) per[s] = 0;
  for (const b of besluiten) per[b.besluit.status] = (per[b.besluit.status] || 0) + 1;
  const door = per[STATUS.WACHT_OP_VRIJGAVE] + per[STATUS.GEPUBLICEERD];
  return {
    kandidaten: besluiten.length,
    door,
    geweigerd: besluiten.length - door,
    per_status: per,
    per_poort_eerste: POORTEN.reduce((a, [naam]) => {
      a[naam] = besluiten.filter((b) => b.besluit.geweigerd_door === naam).length;
      return a;
    }, {}),
    per_poort_alle: POORTEN.reduce((a, [naam]) => {
      a[naam] = besluiten.filter(
        (b) => b.besluit.poorten.some((p) => p.poort === naam && !p.ok)
      ).length;
      return a;
    }, {}),
    per_familie: besluiten.reduce((a, b) => {
      const f = b.kandidaat.familie;
      a[f] = a[f] || { kandidaten: 0, door: 0 };
      a[f].kandidaten += 1;
      if (b.besluit.status === STATUS.WACHT_OP_VRIJGAVE || b.besluit.status === STATUS.GEPUBLICEERD) {
        a[f].door += 1;
      }
      return a;
    }, {}),
  };
}
