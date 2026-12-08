/* ============================================================================
   PSEO — DE ENTITEITEN DIE DEZE REPOSITORY WERKELIJK DRAAGT
   ----------------------------------------------------------------------------
   Een entiteit-naar-pagina engine begint niet bij de vraag "welke pagina's
   kunnen wij maken" maar bij "welke dingen heeft deze repository gemeten".
   Deze module leest daarom alleen bestaande, gemeten lagen en voegt er niets
   aan toe:

     data/netbeheerders/transportvormen.json   39 transportvormen, 7 netbeheerders
     data/bewijs/netbeheerders.json            netbeheerder per gemeente, met
                                               zekerheidsklasse
     data/wetgeving/verplichtingen.json        13 verplichtingen met grondslag
     data/initiatieven/initiatieven.json       10 publicaties (machinaal afgeleid)
     data/bewijs/bedrijventerreinen.json       terreinen per gemeente (IBIS)
     data/geo/gemeenten.json, provincies.json  342 gemeenten, 12 provincies
     data/seo/paginaclassificatie.json         448 bestaande pagina's

   DE AFLEIDINGEN STAAN HIER NIET OPNIEUW. `netbeheerder-intelligence.mjs` kent
   de transportvormen, hun statussen en de verouderingsregel al; die module
   wordt geïmporteerd en niet nagebouwd. Hetzelfde geldt voor de vastgoedtypen
   uit `contracten.mjs` en de conversievlaggen uit `conversie.mjs`.

   WAT EEN ENTITEIT HIER IS
     { familie, sleutel, label, entiteit, subjectmodule, registerrij,
       geografie, product, feiten[], bronnen[], waarschuwingen[] }

   · `entiteit` is de RAPPORT-entiteit (pand, gebied, portefeuille,
     verblijfsobject) waarover de rapportagemotor iets kan zeggen. Niet te
     verwarren met de SEO-entiteit, die hier `familie` + `sleutel` heet.
   · `subjectmodule` is de modulesleutel uit `scripts/rapport/modules.mjs` die
     het ONDERWERP van deze pagina draagt. Dit veld is de reden dat een pagina
     geen rapportage mag beloven die over iets anders gaat: een pagina over een
     transportvorm hangt aan de module `netbeheerder`, een pagina over een
     verplichting aan `wetgeving`.
   · `registerrij` is de exacte naam van de rij in
     `scripts/seo/pseo/data/entiteitregister.json`. Staat er geen rij, dan is de
     ZOEKVRAAG voor deze entiteitsoort nooit gemeten, en dat is een reden om te
     weigeren — niet een reden om te gokken.

   DE FEITEN ZIJN KORT EN VAN ONS. Dit is een bewuste grens.
   `transportvormen.json` bewaart onder `voorwaarden` teksten die LETTERLIJK op
   de pagina van de netbeheerder staan; `_veldbetekenis` zegt dat met zoveel
   woorden. Die teksten komen hier niet in `feiten` en dus ook niet op een
   pagina: dat zou het overnemen van de tekst van een derde zijn. Wat wél
   meegaat is `benodigde_gegevens` — het register noemt dat veld expliciet
   "Afgeleid uit de gemeten voorwaarden, niet uit een aanname over het proces" —
   plus de status, de geografische soort, de tellingen en de bronverwijzing met
   haar meetgegevens. De verwijzing naar de bron blijft staan, zodat een lezer
   de voorwaarden bij de netbeheerder zelf leest.

   GEEN BEDRAGEN. `let_op`-regels met een geldbedrag vallen weg. Dit is geen
   prijsmodule en PRIJSSTATUS in `contracten.mjs` verbiedt een getal zonder
   goedgekeurde prijs; een indicatief bedrag van een derde op een Vibe-pagina
   leest als een Vibe-prijs.
   ========================================================================== */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  VORMSTATUS, laadRegister, laadBewijsregister, laadGemeenten,
  isVerouderd, verouderdWaarom, LANDELIJK_VOORBEHOUD,
} from '../../rapport/netbeheerder-intelligence.mjs';
import { lees as leesProfiel, STANDAARDMAP as PROFIELENMAP } from '../../rapport/gebiedsprofielen/opslag.mjs';
import { voorSeo } from '../../rapport/gebiedsprofielen/profiel.mjs';
import { VASTGOEDTYPEN } from '../../rapport/contracten.mjs';
/* DE PRODUCTSLEUTELS KOMEN UIT DE CLASSIFICATIE EN WORDEN HIER NIET NAGEBOUWD.
   `relevante_oplossingen` in data/wetgeving/verplichtingen.json gebruikt exact
   deze twaalf sleutels; `maatregelenVan()` hieronder houdt dat vast in plaats
   van een tweede vocabulaire op te schrijven dat apart veroudert. */
import { PRODUCTSLEUTELS } from '../classificeer.mjs';
import {
  laadRegelingen, beoordeelRegeling, scanSubsidiegaranties, REGELINGSTAND, LOKETSTAND,
} from '../../rapport/subsidieregelingen.mjs';
/* HET INITIATIEVENREGISTER GAAT DOOR ZIJN EIGEN POORT. Zie `initiatieven()`
   hieronder: de rauwe `lees()`-helper omzeilde de acht poorten die
   `laadInitiatieven()` op elk initiatief legt. */
import { laadInitiatieven } from '../../rapport/initiatieven.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..', '..');
export const ENTITEITREGISTERPAD = join(HIER, 'data', 'entiteitregister.json');
export const GEBIEDSPROFIELENMAP = PROFIELENMAP;

const lees = (...p) => JSON.parse(readFileSync(join(WORTEL, ...p), 'utf8'));

/**
 * Enkelvoud of meervoud. Een pagina die "1 netbeheerder(s)" schrijft, leest als
 * een pagina die zijn eigen cijfer niet heeft bekeken.
 */
const tel = (n, enkel, meer) => `${n} ${n === 1 ? enkel : meer}`;

/* Een naam naar een URL-veilige sleutel. Dezelfde regel als `slug()` in
   kandidaten.mjs; die functie is daar niet geëxporteerd en de twee horen gelijk
   te blijven, dus houdt `test/entiteiten-nieuwe-families.test.mjs` vast dat zij
   op dezelfde invoer hetzelfde opleveren. */
export function slugify(s) {
  return String(s)
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/* GEMETEN NAAD. `laadGemeenten()` in netbeheerder-intelligence.mjs geeft de
   LIJST terug en niet het bestandsobject: die functie doet zelf al
   `json.gemeenten || json`. Wie hier `laadGemeenten().gemeenten || []`
   schrijft, houdt een lege lijst over en dus een familie zonder kandidaten —
   en dat valt niet op, want een lege familie is geen fout. Deze functie
   gooit liever. */
function gemeentelijst() {
  const g = laadGemeenten();
  const lijst = Array.isArray(g) ? g : (g.gemeenten || []);
  if (!lijst.length) throw new Error('data/geo/gemeenten.json levert geen gemeenten');
  return lijst;
}

/* ============================================================================
   HET ENTITEITREGISTER — IS DE ZOEKVRAAG VOOR DEZE SOORT ÜBERHAUPT GEMETEN?
   ========================================================================== */

let _register = null;

export function entiteitregister(pad = ENTITEITREGISTERPAD) {
  if (!_register) _register = JSON.parse(readFileSync(pad, 'utf8'));
  return _register;
}

/** Alleen voor toetsen die een ander register willen laten lezen. */
export function herlaad() {
  _register = null;
}

export const ADVIES = Object.freeze({
  BOUWEN: 'BOUWEN',
  PROEF: 'PROEF',
  UITSTELLEN: 'UITSTELLEN',
  AFWIJZEN: 'AFWIJZEN',
  ONGEMETEN: 'ONGEMETEN',
});

/* ============================================================================
   DE DIRECTIEBESLUITEN — EEN BESLUIT IS GEEN METING
   ----------------------------------------------------------------------------
   `entiteitregister.json` vermengde twee dingen die niet hetzelfde zijn: een
   MEtING (`zoekvraag_oordeel`, `commercieel`) en een BESLUIT (`advies`). Op
   7 december 2026 heeft de directie twee van die besluiten omgedraaid
   (§1 van docs/strategisch-dossier/12-opdracht-strategische-correctie.md:
   "Bedrijventerreinen: ACTIEF ONTWIKKELEN", "Gemeenten: ACTIEF VERRIJKEN").

   DAT ADVIES IS NIET IN HET REGISTER GEWIJZIGD, en dat is geen omzichtigheid
   maar een eis van het register zelf. Het is een KOPIE van een meting uit een
   andere werkboom, en `test/entiteitregister.test.mjs` legt elke rij naast de
   bron-CSV plus elke rij naast de vijf velden die `_toelichting` belooft. Een
   advies daar wijzigen zou de kopie laten liegen over haar bron — terwijl §1
   juist zegt: "Behoud deze resultaten als historische nulmeting."

   Het besluit staat daarom in `data/directiebesluiten.json`, met per besluit
   de opdracht, de regel eruit, de datum, het oorspronkelijke advies en de
   reden waarom de meting haar rol als afwijzingsgrond verliest. `adviesVoor()`
   geeft beide terug: `advies` is wat er nú geldt, `rij` is onverkort de
   oorspronkelijke meting, en `besluit` zegt waar het verschil vandaan komt.
   Niets gaat verloren en een lezer ziet altijd allebei.

   EEN BESLUIT ZONDER HERKOMST WORDT GEWEIGERD. Zonder alle vijf velden gooit
   deze lezer, want een override die niet narekenbaar is, is erger dan geen
   override: zij ziet er precies zo uit als een stille verzwakking van een
   poort.
   ========================================================================== */
export const DIRECTIEBESLUITENPAD = join(HIER, 'data', 'directiebesluiten.json');

const BESLUIT_VERPLICHT = Object.freeze(
  ['registerrij', 'advies_was', 'advies_wordt', 'opdracht', 'datum']
);

/* DE CACHE IS PER PAD EN NIET ÉÉN WAARDE, en dat is met een toets gevonden.
   Een `let _besluiten = null` die het pad-argument negeert, geeft bij een
   TWEEDE aanroep met een ander pad stil de eerste lijst terug. De toets die
   bewijst dat een besluit zonder herkomst wordt geweigerd, kreeg daardoor geen
   uitzondering: hij gaf een eigen bestand mee en kreeg het echte register.
   Een weigering die niet vuurt omdat de invoer nooit is gelezen, meet niets.
   `entiteitregister()` heeft hetzelfde patroon met een `herlaad()` ernaast; een
   Map per pad is hier eenvoudiger en heeft geen tweede functie nodig. */
const _besluitenPerPad = new Map();

export function directiebesluiten(pad = DIRECTIEBESLUITENPAD) {
  if (_besluitenPerPad.has(pad)) return _besluitenPerPad.get(pad);
  if (!existsSync(pad)) { _besluitenPerPad.set(pad, new Map()); return _besluitenPerPad.get(pad); }
  const json = JSON.parse(readFileSync(pad, 'utf8'));
  const uit = new Map();
  for (const b of json.besluiten || []) {
    const mist = BESLUIT_VERPLICHT.filter((v) => !b[v]);
    if (mist.length) {
      throw new Error(
        `directiebesluiten.json: besluit over '${b.registerrij || '(zonder registerrij)'}' mist `
        + `${mist.join(', ')}. Een besluit zonder herkomst is niet narekenbaar en wordt geweigerd.`
      );
    }
    if (!Object.hasOwn(ADVIES, b.advies_wordt)) {
      throw new Error(
        `directiebesluiten.json: '${b.advies_wordt}' is geen advies dat de poort kent `
        + `(${Object.keys(ADVIES).join(', ')})`
      );
    }
    uit.set(b.registerrij, b);
  }
  _besluitenPerPad.set(pad, uit);
  return uit;
}

/* ============================================================================
   HET OVERKOEPELENDE BESLUIT — ÉÉN BESLUIT OVER ALLE FAMILIES
   ----------------------------------------------------------------------------
   §1 van docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md zet
   ALLE relevante entiteitstypen en paginafamilies op ACTIEF ONTWIKKELEN en
   zegt: "Dit besluit vervangt alle eerdere categorische strategische
   uitsluitingen." Twee gevolgen die deze lezer moet dragen:

     1 een registerrij met advies AFWIJZEN, UITSTELLEN of PROEF levert
       BOUWEN op;
     2 een registerrij die NIET in het register staat, levert ook BOUWEN op.
       §1: "Een ontbrekende registerrij is geen reden om een relevante
       categorie niet te onderzoeken of ontwikkelen."

   DAARMEE IS ZOEKVRAAG EEN PRIORITERINGSGEGEVEN GEWORDEN EN GEEN BLOKKADE. Dat
   is precies wat P1_VRAAGBEWIJS tot nu toe was, en het is de enige poort die
   verandert: hij rapporteert nog, maar weigert niet meer op het register.

   DE METING VERDWIJNT NIET. `rij` blijft onverkort het oorspronkelijke advies,
   `zoekvraag_oordeel` en `commercieel` dragen, en P1 geeft meting en besluit
   apart terug. §1 eist dat ook: "Behoud de historische metingen en adviezen
   intact als onderzoeksbewijs."

   WAT DIT NIET DOET. §1 sluit af met: "Dit besluit geeft geen toestemming om
   inhoudelijke kwaliteitscriteria, bronrechten of technische
   veiligheidsvoorwaarden te omzeilen." P2 tot P8 blijven onverkort gelden, en
   dat zijn de poorten die het werk doen: op 7 december 2026 weerden P3, P5 en
   P6 samen 713 van de 1.472 kandidaten.

   EEN RIJBESLUIT IS SPECIFIEKER EN GAAT VOOR. Staat er voor deze rij een
   besluit in `besluiten[]`, dan geldt dat — met zijn eigen tegenproef op
   `advies_was`, die een stil bijgewerkt register betrapt. Zo blijft leesbaar
   waarom juist die twee rijen op 7 december als eerste open gingen.

   HET PAD IS EEN ARGUMENT OMDAT DE TEGENPROEF ANDERS NIET MEETBAAR IS. Een
   lezer die altijd BOUWEN teruggeeft, is niet te onderscheiden van een lezer
   die een besluit uitvoert, tenzij een toets hem een bestand ZONDER dat
   besluit kan meegeven. Vandaar `pad`; de toets in
   test/directiebesluiten.test.mjs gebruikt hem.
   ========================================================================== */
const _overkoepelendPerPad = new Map();

function overkoepelend(pad = DIRECTIEBESLUITENPAD) {
  if (_overkoepelendPerPad.has(pad)) return _overkoepelendPerPad.get(pad);

  let uit = null;
  if (existsSync(pad)) {
    const o = JSON.parse(readFileSync(pad, 'utf8'))._overkoepelend;
    if (o && o.van_kracht === true) {
      /* DEZELFDE HERKOMSTEIS ALS BIJ EEN RIJBESLUIT. Een overkoepelend besluit
         raakt méér rijen, niet minder, dus de eis is niet lichter. */
      const mist = ['advies_wordt', 'opdracht', 'datum'].filter((v) => !o[v]);
      if (mist.length) {
        throw new Error(
          `directiebesluiten.json: _overkoepelend mist ${mist.join(', ')}. Een besluit over ALLE `
          + 'families zonder opdracht en datum is niet narekenbaar en wordt geweigerd.'
        );
      }
      if (!Object.hasOwn(ADVIES, o.advies_wordt)) {
        throw new Error(
          `directiebesluiten.json: _overkoepelend draagt '${o.advies_wordt}' en dat is geen advies `
          + `dat de poort kent (${Object.keys(ADVIES).join(', ')})`
        );
      }
      uit = o;
    }
  }
  _overkoepelendPerPad.set(pad, uit);
  return uit;
}

/**
 * Het advies voor een registerrij.
 *
 * Levert `{advies, rij, besluit}`. `advies` is wat er nú geldt, `rij` is de
 * oorspronkelijke meting en `besluit` is null wanneer er niets is overruled.
 *
 * ZONDER BESLUIT levert een rij die niet bestaat ONGEMETEN op en NOOIT een
 * standaardadvies. Dat was de hele reden dat dit register er is: de
 * geografische as is gebouwd zonder dat de vraag ernaar was gemeten, en pas
 * achteraf bleek dat 349 pagina's samen 29 klikken opleverden. Dat getal is
 * sinds 7 december 2026 historische nulmeting en geen afwijzingsgrond meer, en
 * sinds 8 december 2026 vervangt het overkoepelende besluit (blok hierboven)
 * elke categorische uitsluiting — óók die van een ontbrekende rij.
 */
export function adviesVoor(registerrij, pad = DIRECTIEBESLUITENPAD) {
  const alles = overkoepelend(pad);

  /* GEEN RIJ, OF EEN RIJ DIE HET REGISTER NIET KENT. Zonder overkoepelend
     besluit is dat ONGEMETEN en weigert P1. Met het besluit is het BOUWEN, en
     dan reist het besluit mee zodat een lezer ziet dat hier NIETS is gemeten
     maar wel iets is besloten — `rij` blijft null en liegt dus niet over een
     meting die er niet is. */
  const zonderRij = () => (alles
    ? {
      advies: alles.advies_wordt,
      rij: null,
      besluit: { ...alles, soort: 'OVERKOEPELEND', advies_was: ADVIES.ONGEMETEN },
    }
    : { advies: ADVIES.ONGEMETEN, rij: null, besluit: null });

  if (!registerrij) return zonderRij();
  const rij = entiteitregister().adviezen.find((a) => a.naam === registerrij);
  if (!rij) return zonderRij();

  const besluit = directiebesluiten(pad).get(registerrij) || null;
  if (!besluit) {
    if (!alles) return { advies: rij.advies, rij, besluit: null };
    if (alles.advies_wordt === rij.advies) {
      /* Het besluit verandert hier niets; dan hoort er ook geen besluit in het
         antwoord te staan. Anders leest elke rij als overruled. */
      return { advies: rij.advies, rij, besluit: null };
    }
    return {
      advies: alles.advies_wordt,
      rij,
      besluit: { ...alles, soort: 'OVERKOEPELEND', advies_was: rij.advies },
    };
  }

  /* DE TEGENPROEF OP HET BESLUIT ZELF. Staat er `advies_was: AFWIJZEN` terwijl
     de meting ondertussen op iets anders staat, dan is het besluit genomen over
     een andere stand dan die er nu is en mag het niet stil doorwerken. Dit
     betrapt een register dat na het besluit is bijgewerkt. */
  if (besluit.advies_was !== rij.advies) {
    throw new Error(
      `directiebesluiten.json: het besluit over '${registerrij}' gaat uit van advies `
      + `'${besluit.advies_was}', maar het register zegt nu '${rij.advies}'. Het besluit is dus `
      + 'genomen over een andere stand. Leg het opnieuw voor in plaats van het door te laten.'
    );
  }
  return { advies: besluit.advies_wordt, rij, besluit };
}

/* ============================================================================
   DE FAMILIES
   ----------------------------------------------------------------------------
   Negen soorten. Vier ervan staan er met opzet in terwijl het register ze
   AFWIJST of UITSTELT: een engine die alleen families kent die mogen, bewijst
   niet dat zijn poorten werken. De pilot moet kunnen laten zien dat een
   bedrijventerrein-kandidaat en een gemeente×product-kandidaat er niet
   doorkomen.
   ========================================================================== */

export const FAMILIES = Object.freeze({
  netbeheerder: {
    label: 'Netbeheerder als verzorgingsgebied',
    registerrij: 'Netbeheerder als verzorgingsgebied, zónder plaatsnaam (zelf toegevoegd)',
    entiteit: 'pand',
    subjectmodule: 'netbeheerder',
    bron: 'data/netbeheerders/transportvormen.json + data/bewijs/netbeheerders.json',
  },
  transportvorm: {
    label: 'Transportvorm of flexibiliteitsregeling',
    /* De registerrij hangt aan de FAMILIE van de vorm; zie
       TRANSPORTVORM_REGISTERRIJ. */
    registerrij: null,
    entiteit: 'pand',
    subjectmodule: 'netbeheerder',
    bron: 'data/netbeheerders/transportvormen.json',
  },
  verplichting: {
    label: 'Wettelijke verplichting',
    registerrij: null,
    entiteit: 'pand',
    subjectmodule: 'wetgeving',
    bron: 'data/wetgeving/verplichtingen.json',
  },
  gemeente: {
    label: 'Gemeente',
    registerrij: 'Gemeente',
    entiteit: 'gebied',
    subjectmodule: 'gebied',
    bron: 'data/geo/gemeenten.json',
  },
  gemeente_product: {
    label: 'Gemeente × product',
    /* Met opzet null: deze combinatie staat NIET in het entiteitregister. Er is
       dus geen meting die zegt dat er vraag naar is. */
    registerrij: null,
    entiteit: 'gebied',
    subjectmodule: 'gebied',
    bron: 'data/geo/gemeenten.json × de twaalf productsleutels uit classificeer.mjs',
  },
  bedrijventerrein: {
    label: 'Bedrijventerrein',
    registerrij: 'Bedrijventerrein (IBIS)',
    entiteit: 'gebied',
    subjectmodule: 'gebied',
    bron: 'data/bewijs/bedrijventerreinen.json',
  },
  initiatief: {
    label: 'Openbaar initiatief van een andere organisatie',
    registerrij: 'Elektriciteitsinfrastructuurprojecten (hoogspanningsstations, netuitbreidingen)',
    entiteit: 'gebied',
    subjectmodule: 'initiatieven',
    bron: 'data/initiatieven/initiatieven.json',
  },
  netbeheerder_gemeente: {
    label: 'Netbeheerder × gemeente',
    registerrij: 'Netbeheerder × gemeente',
    entiteit: 'gebied',
    subjectmodule: 'netbeheerder',
    bron: 'data/bewijs/netbeheerders.json',
  },
  provincie: {
    label: 'Provincie',
    registerrij: 'Provincie',
    entiteit: 'gebied',
    subjectmodule: 'gebied',
    bron: 'data/geo/provincies.json',
  },
  /* ------------------------------------------------------------------------
     FAMILIE 10 EN 11 · DE TWEE SOORTEN DIE §23 NOEMT EN DIE HIER ONTBRAKEN

     §23 vraagt landingspagina's voor zeven soorten: gemeenten, WOONPLAATSEN,
     bedrijventerreinen, netgebieden, lokale initiatieven, VASTGOEDTYPEN en
     lokale energieproblematiek. Van die zeven hadden woonplaats en
     vastgoedtype geen familie, en daarmee kon de engine over die twee niets
     zeggen — ook niet dat zij niet mogen. Een soort zonder familie is geen
     weigering maar een blinde vlek, en dat is het verschil dat deze twee
     dichten.

     BEIDE KOMEN ER MET DE REGISTERRIJ DIE ER WERKELIJK VOOR STAAT, en die
     rijen zijn niet positief. Dat is de uitkomst en niet een tekort:
       · woonplaats — het entiteitregister draagt GEEN rij voor een woonplaats
         of een plaatsnaam. `registerrij: null` geeft dus ADVIES.ONGEMETEN en
         P1 weigert met de reden dat de zoekvraag voor deze soort nooit is
         gemeten. Precies dat is er met de geografische as misgegaan.
       · vastgoedtype — het register draagt 'Energielabel per gebouwtype en
         EP-Online als databron' en zet die op UITSTELLEN. Dat is de rij die
         over een gebouwTYPE gaat; 'Commercieel vastgoedobject / adres (eigen
         projectobjecten)' staat op PROEF maar gaat over één OBJECT en niet
         over een type, en die rij hier gebruiken zou een gunstiger advies
         lenen van een andere entiteitsoort.
     ------------------------------------------------------------------------ */
  woonplaats: {
    label: 'Woonplaats',
    registerrij: null,
    entiteit: 'gebied',
    subjectmodule: 'gebied',
    bron: 'data/geo/plaatsresolutie.json',
  },
  vastgoedtype: {
    label: 'Vastgoedtype',
    registerrij: 'Energielabel per gebouwtype en EP-Online als databron',
    entiteit: 'pand',
    /* De modulesleutel uit scripts/rapport/modules.mjs die het GEBOUW draagt;
       `gebouw` bestaat daar niet, `gebouwkenmerken` wel. */
    subjectmodule: 'gebouwkenmerken',
    bron: 'VASTGOEDTYPEN uit scripts/rapport/contracten.mjs',
  },
  /* ------------------------------------------------------------------------
     FAMILIE 12 · DE SUBSIDIEREGELING — DE EERSTE FAMILIE DIE NIET GEOGRAFISCH IS
     EN NIET UIT EEN NETBEHEERDER- OF WETGEVINGSREGISTER KOMT

     WAAROM ZIJ ER IS, EN WAAROM JUIST DEZE. De telling van §24 bleef op acht
     pagina's staan, en de oorzaak is op 5 december 2026 gemeten: P1_VRAAGBEWIJS
     weigerde toen 1.403 van de 1.465 kandidaten omdat het entiteitregister voor
     hun soort geen positief advies draagt. Die twee getallen zijn de stand van
     VÓÓR deze familie; de huidige staan in `VOLLEDIGE_HERBEOORDELING` in
     pilot.mjs. Het register draagt 22 rijen met BOUWEN of PROEF; dertien
     daarvan hadden geen familie in deze engine, en over die dertien kon de
     engine dus niets zeggen — ook niet dat zij mogen. Precies dezelfde blinde
     vlek als bij woonplaats en vastgoedtype, een laag hoger.

     DRIE VAN DIE DERTIEN RIJEN HEBBEN EEN GEMETEN BRON IN DEZE REPOSITORY:
     data/subsidies/regelingen.json, op 5 december 2026 van rvo.nl gelezen met
     per regeling een url en een leesdatum. Deze familie bouwt op die bron en op
     geen andere. De tien rijen zonder zo'n bron blijven zonder familie, en
     `rijenZonderFamilie()` hieronder noemt ze bij naam in plaats van ze stil te
     laten.

     DE ANDERE VIER REGELINGEN KOMEN ER MET OPZET BIJ. SDE++ staat in het
     register op UITSTELLEN, de lokale regelingen op AFWIJZEN, en DUMAVA en SVVE
     hebben er geen rij. Zij leveren dus vier kandidaten die P1 op vier
     verschillende manieren hoort te weigeren — UITSTELLEN, AFWIJZEN en tweemaal
     ONGEMETEN. Een familie die alleen zijn drie winnaars aanlevert, bewijst niet
     dat de poort nog werkt.
     ------------------------------------------------------------------------ */
  subsidieregeling: {
    label: 'Subsidieregeling',
    /* De registerrij hangt aan de REGELING en niet aan de familie; zie
       SUBSIDIE_REGISTERRIJ. */
    registerrij: null,
    entiteit: 'pand',
    subjectmodule: 'subsidies',
    bron: 'data/subsidies/regelingen.json',
  },
});

/**
 * Van de sleutel van een regeling naar de rij in het entiteitregister.
 *
 * ZELFDE STRENGHEID ALS BIJ DE VERPLICHTINGEN. Het register noemt 'EIA, MIA,
 * Vamil en KIA — de combinatie- en rekenvraag'; dat is de rij die over de
 * fiscale regelingen gaat en dus de rij van EIA. Het noemt 'SPRILA' en 'Flex-e
 * (subsidie flexibel elektriciteitsverbruik)' bij naam. Het noemt 'SDE++', maar
 * op UITSTELLEN — die rij komt er dus WEL in, want een UITSTELLEN-weigering is
 * een andere en betere weigering dan 'nooit gemeten'. Voor DUMAVA en SVVE
 * draagt het register geen enkele rij; die staan op null en worden geweigerd
 * omdat hun zoekvraag niet is gemeten.
 *
 * DE LOKALE REGELINGEN KRIJGEN DE AFWIJZEN-RIJ DIE OVER HEN GAAT, en niet de
 * andere. Het register draagt twee afwijzende rijen in dit gebied:
 * 'Programmatic laag van 162 subsidieregelingen uit de RVO open-data-API' gaat
 * over een laag uit één landelijke API, en 'Provinciale en gemeentelijke
 * subsidieregelingen' gaat over precies deze regeling. De tweede is de juiste;
 * de eerste zou een andere entiteitsoort lenen.
 */
export const SUBSIDIE_REGISTERRIJ = Object.freeze({
  flex_e: 'Flex-e (subsidie flexibel elektriciteitsverbruik)',
  eia: 'EIA, MIA, Vamil en KIA — de combinatie- en rekenvraag',
  sprila: 'SPRILA',
  sde_plus_plus: 'SDE++',
  dumava: null,
  svve: null,
  lokaal: 'Provinciale en gemeentelijke subsidieregelingen',
});

/**
 * Van de familie van een transportvorm naar de rij in het entiteitregister.
 *
 * STRENG EN LETTERLIJK. `opslag` en `zonbalans` staan er niet in: het register
 * noemt geen enkele rij waarin een opslag- of terugleverregeling van een
 * netbeheerder als entiteitsoort is getoetst. Dan is de zoekvraag ernaar niet
 * gemeten, en dan weigert de poort. Dat is geen oordeel over die regelingen —
 * het is de weigering om opnieuw te bouwen zonder meting.
 */
export const TRANSPORTVORM_REGISTERRIJ = Object.freeze({
  ato: 'Non-firm ATO en flexibele transportcontracten per netbeheerder (zelfbedacht)',
  blokstroom: 'EIGEN KANDIDAAT B: contractvorm x netbeheerder (GTO, G-CBC, GDS, VVTR)',
  reststroom: 'EIGEN KANDIDAAT B: contractvorm x netbeheerder (GTO, G-CBC, GDS, VVTR)',
  gto: 'EIGEN KANDIDAAT B: contractvorm x netbeheerder (GTO, G-CBC, GDS, VVTR)',
  congestiemanagement: 'NIEUW: Netbeheerprocedure x netbeheerder (non-firm ATO, GTV, congestiemanagement, capaciteitsbeperkingscontract, verzwaring, traforuimte, bouwaansluiting)',
  cbc: 'NIEUW: Netbeheerprocedure x netbeheerder (non-firm ATO, GTV, congestiemanagement, capaciteitsbeperkingscontract, verzwaring, traforuimte, bouwaansluiting)',
  csc: 'NIEUW: Netbeheerprocedure x netbeheerder (non-firm ATO, GTV, congestiemanagement, capaciteitsbeperkingscontract, verzwaring, traforuimte, bouwaansluiting)',
  redispatch: 'NIEUW: Netbeheerprocedure x netbeheerder (non-firm ATO, GTV, congestiemanagement, capaciteitsbeperkingscontract, verzwaring, traforuimte, bouwaansluiting)',
  maatschappelijk_prioriteren: 'NIEUW: Netbeheerprocedure x netbeheerder (non-firm ATO, GTV, congestiemanagement, capaciteitsbeperkingscontract, verzwaring, traforuimte, bouwaansluiting)',
  opslag: null,
  zonbalans: null,
});

/**
 * Van de sleutel van een verplichting naar de rij in het entiteitregister.
 *
 * Even streng. Het register noemt `Laadpuntverplichting bestaande
 * niet-woongebouwen`; dat is NIET de laadpuntverplichting bij nieuwbouw en ook
 * niet die bij een ingrijpende renovatie. Het noemt `Energiebesparingsplicht en
 * informatieplicht`; dat is niet de onderzoeksplicht, die een derde,
 * afzonderlijke verplichting is. Het noemt `EED-auditplicht`; dat is niet de
 * eis van een energiebeheersysteem boven 85 TJ. Die vier staan hieronder dus op
 * null en hun kandidaten worden geweigerd met de reden dat hun zoekvraag niet
 * gemeten is.
 */
export const VERPLICHTING_REGISTERRIJ = Object.freeze({
  energiebesparingsplicht_activiteit: 'Energiebesparingsplicht en informatieplicht (deadline 1 december 2027)',
  energiebesparingsplicht_gebouw: 'Energiebesparingsplicht en informatieplicht (deadline 1 december 2027)',
  informatieplicht_energiebesparing: 'Energiebesparingsplicht en informatieplicht (deadline 1 december 2027)',
  onderzoeksplicht_energiebesparing: null,
  label_c_kantoor: 'Energielabel C voor kantoren',
  energielabel_bij_transactie: null,
  laadpunt_bestaand_gebouw: 'Laadpuntverplichting bestaande niet-woongebouwen (EPBD IV / Bbl)',
  laadpunten_nieuwbouw: null,
  laadpunten_ingrijpende_renovatie: null,
  eed_energie_audit: 'EED-auditplicht',
  energiebeheersysteem_herziene_eed: null,
  rapportage_werkgebonden_personenmobiliteit: null,
  co2_grenswaarde_werkgebonden_mobiliteit: null,
});

/* De twee statussen waarvan `netbeheerder-intelligence.mjs` zegt dat zij
   suggereren dat een klant er vandaag iets mee kan. Diezelfde twee, hier
   opnieuw opgeschreven omdat de set daar niet geëxporteerd is; de toets houdt
   vast dat het precies deze twee zijn. */
export const STATUS_DRAAGT_AANBOD = new Set([VORMSTATUS.BESCHIKBAAR, VORMSTATUS.VOORWAARDELIJK]);

/**
 * Een GENOEMD BEDRAG, en niet het woord euro.
 *
 * GEMETEN ONDERSCHEID. De eerste versie was `/(?:€|\beuro\b|\bEUR\b)/i` en die
 * wierp ook dit gegeven weg: "De prijs in euro per MWh die u vraagt" — een veld
 * dat de KLANT moet aanleveren, zonder enig bedrag erin. Daarmee verdween een
 * echt gegeven van de pagina om een reden die er niet was. Wat hier weg moet is
 * een bedrag dat WIJ noemen, bijvoorbeeld "indicatieve aanpassingskosten van
 * 1.500 euro" bij ZonBalans. Dus: een cijfer naast de munt, niet de munt alleen.
 */
export const GELDBEDRAG = /(?:€\s*\d|\d[\d.,]*\s*(?:euro|EUR)\b)/i;

/** `let_op`-regels zonder genoemd bedrag. Zie de kop. */
function schoneLetOp(lijst) {
  return (lijst || []).filter((r) => !GELDBEDRAG.test(String(r)));
}

/* ============================================================================
   FAMILIE 1 · NETBEHEERDER ALS VERZORGINGSGEBIED
   ========================================================================== */

export function netbeheerders() {
  const reg = laadRegister();
  const bewijs = laadBewijsregister();
  const gemeentenLijst = gemeentelijst();
  const uit = [];

  for (const nb of reg.netbeheerders || []) {
    /* Het werkgebied komt uit het BEWIJSREGISTER en niet uit een aanname. Alleen
       gemeenten waarvan de meting EENDUIDIG is tellen mee: bij OVERWEGEND of
       VERDEELD mag deze netbeheerder niet als DE netbeheerder van die gemeente
       worden genoemd — dat is de regel uit netbeheerder-intelligence.mjs en uit
       `_zekerheid_klassen` in het bewijsregister zelf. */
    const eenduidig = [];
    const overig = [];
    for (const [code, rij] of Object.entries(bewijs.per_gemeente || {})) {
      if (rij.netbeheerder !== nb.register_label) continue;
      (rij.zekerheid === 'EENDUIDIG' ? eenduidig : overig).push(code);
    }
    const provincies = new Set();
    for (const code of eenduidig) {
      const g = gemeentenLijst.find((x) => x.gemeentecode === code);
      if (g?.provincie) provincies.add(g.provincie);
    }

    const vormen = (reg.transportvormen || []).filter(
      (v) => Array.isArray(v.netbeheerders) && v.netbeheerders.includes(nb.sleutel)
    );
    const metAanbod = vormen.filter((v) => STATUS_DRAAGT_AANBOD.has(v.status));

    const feiten = [];
    if (eenduidig.length) {
      feiten.push(`${nb.naam} is in ${eenduidig.length} van de ${Object.keys(bewijs.per_gemeente || {}).length} gemeenten de enige gemeten netbeheerder voor elektriciteit`);
    }
    if (provincies.size) {
      feiten.push(`het eenduidige werkgebied van ${nb.register_label} ligt in ${tel(provincies.size, 'provincie', 'provincies')}: ${[...provincies].sort().join(', ')}`);
    }
    if (overig.length) {
      feiten.push(`in ${tel(overig.length, 'gemeente', 'gemeenten')} is ${nb.register_label} wel gemeten maar niet eenduidig; daar mag geen enkele netbeheerder als DE netbeheerder worden genoemd`);
    }
    if (metAanbod.length) {
      feiten.push(`voor ${nb.register_label} zijn ${metAanbod.length} transportvormen gemeten met de status BESCHIKBAAR of VOORWAARDELIJK: ${metAanbod.map((v) => v.naam).join('; ')}`);
    }
    /* DE BENODIGDE GEGEVENS PER VORM STAAN HIER MET OPZET NIET.
       Eerst stonden ze er wel, en dat leverde een gemeten defect op: de
       overzichtspagina van een netbeheerder werd dan de SOM van al haar
       vormpagina's en overlapte er dus met elke afzonderlijke vorm. De
       uniciteitspoort weigerde daardoor zes van de zeven netbeheerderpagina's —
       terecht, want een pagina die alleen herhaalt wat elders al staat, voegt
       niets toe. Wat deze pagina WEL draagt, zijn de aggregaten die op geen
       enkele vormpagina staan: het werkgebied, de verdeling over statussen en
       de soorten gebiedsbeperking. De vormpagina's dragen de details. */
    const perStatus = {};
    const perGeosoort = {};
    for (const v of vormen) {
      perStatus[v.status] = (perStatus[v.status] || 0) + 1;
      const gs = v.geografische_beschikbaarheid?.soort || 'ONBEKEND';
      perGeosoort[gs] = (perGeosoort[gs] || 0) + 1;
    }
    if (vormen.length) {
      feiten.push(`de ${vormen.length} gemeten vormen van ${nb.register_label} verdelen zich over de statussen ${Object.entries(perStatus).map(([s, n]) => `${s} (${n})`).join(', ')}`);
      feiten.push(`hun gebiedsbeperking is van de soort ${Object.entries(perGeosoort).map(([s, n]) => `${s} (${n})`).join(', ')}`);
      const verouderde = vormen.filter((v) => isVerouderd(v));
      if (verouderde.length) {
        feiten.push(`${verouderde.length} van die ${vormen.length} vormen is volgens onze eigen verouderingsregel niet actueel: ${verouderde.map((v) => v.sleutel).join(', ')}`);
      }
    }

    uit.push({
      familie: 'netbeheerder',
      sleutel: nb.sleutel,
      label: nb.naam,
      kortLabel: nb.register_label || nb.naam,
      entiteit: FAMILIES.netbeheerder.entiteit,
      subjectmodule: FAMILIES.netbeheerder.subjectmodule,
      registerrij: FAMILIES.netbeheerder.registerrij,
      geografie: { niveau: 'land', naam: 'Nederland', plaats: null },
      product: ['aansluiting'],
      soort: nb.soort,
      aantal_gemeenten_eenduidig: eenduidig.length,
      aantal_gemeenten_niet_eenduidig: overig.length,
      aantal_vormen: vormen.length,
      aantal_vormen_met_aanbod: metAanbod.length,
      /* De NAMEN en niet alleen de tellingen. Zij zijn het enige wat deze
         netbeheerder van de andere zes onderscheidt, en de kannibalisatiepoort
         meet precies dat onderscheid. */
      vormen_met_aanbod: metAanbod.map((v) => v.naam),
      provincies: [...provincies].sort(),
      feiten,
      bronnen: [
        ...(nb.informatiebronnen || []).map((b) => ({
          naam: `${nb.register_label} — ${b.wat}`,
          url: b.url,
          opgehaald: b.opgehaald,
          http_status: b.http_status,
        })),
        {
          naam: bewijs.bron_netbeheergebieden,
          url: bewijs.bron_netbeheergebieden_url,
          licentie: bewijs.licentie_netbeheergebieden,
          opgehaald: bewijs.bron_datum,
        },
      ],
      waarschuwingen: nb.soort === 'landelijk'
        ? [`${nb.naam} is de landelijke netbeheerder en staat met opzet niet in het gemeenteregister: TenneT hoort nooit als "de netbeheerder van deze gemeente" in een document.`]
        : [],
    });
  }
  return uit;
}

/* ============================================================================
   FAMILIE 2 · TRANSPORTVORM
   ========================================================================== */

export function transportvormen() {
  const reg = laadRegister();
  const perSleutel = new Map((reg.netbeheerders || []).map((n) => [n.sleutel, n]));
  const uit = [];

  for (const v of reg.transportvormen || []) {
    const landelijk = v.landelijk === true;
    const nbs = Array.isArray(v.netbeheerders) ? v.netbeheerders : [];
    const namen = nbs.map((s) => perSleutel.get(s)?.register_label || s);
    const verouderd = verouderdWaarom(v);

    const feiten = [];
    feiten.push(v.naam);
    for (const g of v.benodigde_gegevens || []) feiten.push(g);
    if (namen.length) {
      feiten.push(`gemeten bij ${tel(namen.length, 'netbeheerder', 'netbeheerders')}: ${namen.join(', ')}`);
    }
    if ((v.niet_gemeten_voor || []).length) {
      feiten.push(`niet onderzocht voor: ${v.niet_gemeten_voor.map((s) => perSleutel.get(s)?.register_label || s).join(', ')}`);
    }

    /* `let_op` GAAT NAAR DE GRENZEN EN NIET NAAR DE FEITEN. Het zijn
       voorbehouden bij de meting — "de Netcode is in deze ronde NIET gelezen",
       "het jaartal staat er niet bij" — en die horen onder "Wat hier niet
       staat". Zij tellen dus ook niet mee voor de feitendrempel van poort P2. */
    const waarschuwingen = [...schoneLetOp(v.let_op)];
    if (landelijk) waarschuwingen.push(LANDELIJK_VOORBEHOUD);
    if (!STATUS_DRAAGT_AANBOD.has(v.status)) {
      waarschuwingen.push(`De status van deze vorm is ${v.status}. ${reg._statusbetekenis?.[v.status] || ''}`.trim());
    }
    if (verouderd.length) {
      waarschuwingen.push(`Verouderd: ${verouderd.map((r) => r.waarom).join('; ')}`);
    }
    if (v.geografische_beschikbaarheid?.soort === 'ONBEKEND') {
      waarschuwingen.push('Waar deze vorm geldt, is niet gemeten.');
    }

    uit.push({
      familie: 'transportvorm',
      sleutel: v.sleutel,
      label: v.naam,
      kortLabel: v.naam,
      entiteit: FAMILIES.transportvorm.entiteit,
      subjectmodule: FAMILIES.transportvorm.subjectmodule,
      registerrij: TRANSPORTVORM_REGISTERRIJ[v.familie] ?? null,
      geografie: { niveau: 'land', naam: 'Nederland', plaats: null },
      /* DE VORMFAMILIE PLUS WAT HET REGISTER ZELF ALS MAATREGEL NOEMT, en in
         die volgorde een VERENIGING en geen vervanging. De eerste drie
         sleutels volgen uit de familie en stonden hier al; `relevante_oplossingen`
         is op 5 december 2026 aan dit register toegevoegd en kan er alleen bij
         doen. Zou het de familiesleutels VERVANGEN, dan zou een rij die geen
         maatregel uit haar bron prijsgeeft links kwijtraken die zij vandaag
         terecht heeft — een reparatie die iets afbreekt. */
      product: [...new Set([
        'aansluiting',
        ...(v.familie === 'opslag' ? ['batterij'] : []),
        ...(v.familie === 'zonbalans' ? ['zon'] : []),
        ...maatregelenVan(v).product,
      ])],
      maatregelen_onbekend: maatregelenVan(v).onbekend,
      vormfamilie: v.familie,
      status: v.status,
      statusbetekenis: reg._statusbetekenis?.[v.status] || null,
      landelijk,
      aanvraagbaar: v.aanvraagbaar,
      netbeheerders: namen,
      geosoort: v.geografische_beschikbaarheid?.soort || 'ONBEKEND',
      aantal_voorwaarden_gemeten: (v.voorwaarden || []).length,
      benodigde_gegevens: v.benodigde_gegevens || [],
      verouderd: isVerouderd(v),
      verouderd_redenen: verouderd,
      feiten,
      bronnen: v.bron?.url
        ? [{
          naam: `${namen.join(', ') || 'landelijk'} — bronpagina van deze vorm`,
          url: v.bron.url,
          opgehaald: v.bron.opgehaald,
          http_status: v.bron.http_status,
          datum_bron: v.bron.datum_bron || null,
        }]
        : [],
      waarschuwingen,
    });
  }
  return uit;
}

/* ============================================================================
   FAMILIE 3 · WETTELIJKE VERPLICHTING
   ========================================================================== */

/* ============================================================================
   DE MAATREGELEN DIE HET REGISTER PER VERPLICHTING NOEMT
   ----------------------------------------------------------------------------
   `relevante_oplossingen` is een GEMETEN veld van
   data/wetgeving/verplichtingen.json: per verplichting de maatregelen waarmee
   eraan te voldoen valt. Alle dertien rijen dragen het, en de waarden zijn
   exact de `PRODUCTSLEUTELS` van scripts/seo/classificeer.mjs.

   DIT VELD WAS ER AL EN KWAM NERGENS AAN. `verplichtingen()` zette
   `product: []` als vaste waarde, en `interneLinksVoor()` in
   publicatiegereed.mjs kiest zijn links juist OP dat veld (regel 2: de
   oplossing die bij elk product van deze pagina hoort). De vijf
   verplichtingenpagina's die door alle acht poorten kwamen, haalden daardoor 3
   of 4 interne links terwijl §24 om interne links vraagt en de ondergrens 6 is
   — niet omdat er geen verwante pagina's bestaan, maar omdat de gemeten relatie
   de kandidaat niet bereikte.

   EEN ONBEKENDE SLEUTEL GAAT ERUIT EN NIET STIL MEE. Zou het register morgen
   een waarde dragen die geen productsleutel is, dan zou die via de kandidaat in
   `OPLOSSINGSROUTE_PER_PRODUCT` worden opgezocht, daar niets vinden en geen
   link opleveren — een stille nul. Daarom filtert deze functie op het
   vocabulaire van de classificatie en geeft zij de afgekeurde waarden apart
   terug, zodat de toets ze kan zien.
   ========================================================================== */
export function maatregelenVan(v) {
  const ruw = Array.isArray(v?.relevante_oplossingen) ? v.relevante_oplossingen : [];
  const geldig = [];
  const onbekend = [];
  for (const m of ruw) {
    if (PRODUCTSLEUTELS.includes(m)) geldig.push(m);
    else onbekend.push(m);
  }
  return { product: geldig, onbekend };
}

/* ============================================================================
   DE DRIE REGISTERS DIE EEN MAATREGELVELD DRAGEN, EN WAAR HUN BEWIJS STAAT
   ----------------------------------------------------------------------------
   `relevante_oplossingen` bestond op 5 december 2026 alleen in
   data/wetgeving/verplichtingen.json. Twee andere registers misten het, en dat
   was MEETBAAR het gebrek: /transportvormen/gto-liander en /subsidies/eia
   haalden daardoor 5 en 4 interne links waar controle 7 van §24 om 6 vraagt —
   niet omdat er geen verwante pagina bestaat, maar omdat niemand de relatie had
   vastgelegd. Zij dragen het veld nu alle drie, in exact de twaalf
   `PRODUCTSLEUTELS`.

   DE BEWIJSVELDEN STAAN HIER EN NIET IN DE TOETS. Per register: welke velden
   van een rij de GEMETEN BRONTEKST zijn. Dat onderscheid is de hele grendel van
   §22. Niet in de lijst, en met opzet:

     · `soort` en `familie` — dat is onze eigen taxonomie en geen bron. `soort`
       van raamcontract_csp_landelijk is letterlijk 'collectief'; zou dat als
       bewijs gelden, dan bewijst het register zichzelf.
     · `niet_gemeten` — daar staat juist wat NIET is vastgesteld. Het woord
       'energieprestatie' in de DUMAVA-rij staat in die lijst; als bewijs zou
       het een maatregel opleveren uit een punt dat uitdrukkelijk ontbreekt.

   `let_op` STAAT ER WEL IN, en dat is een bewuste asymmetrie: het zijn
   voorbehouden bij de meting en dus brontekst, maar zij kunnen uitsluitend een
   LEGE lijst onderbouwen — een voorbehoud noemt nooit een maatregel.

   TWEE RIJVORMEN, OM ÉÉN GEMETEN REDEN. Bij `verplichting` en `transportvorm`
   staat het veld OP de rij. Bij `subsidieregeling` kan dat niet:
   `REGELINGVELDEN` in scripts/rapport/subsidieregelingen.mjs is een GESLOTEN
   lijst en een onbekend veld op een regeling laat `valideerRegister()` gooien —
   het hele subsidieblad en de SEO-keten vallen dan om. Dat bestand is in dit
   pakket geen bezit, dus staat de post daar in een blok op het hoogste niveau,
   dat die keuring niet raakt. `blok` zegt hier welke vorm het is; de regels
   erboven gelden voor beide gelijk.
   ========================================================================== */
export const MAATREGELREGISTERS = Object.freeze({
  verplichting: Object.freeze({
    pad: ['data', 'wetgeving', 'verplichtingen.json'],
    lijst: 'verplichtingen',
    blok: null,
    maatregelveld: 'relevante_oplossingen',
    grondveld: 'relevante_oplossingen_grond',
    bewijsvelden: Object.freeze(['naam', 'korte_omschrijving', 'criteria_toelichting',
      'gevolg_bij_niet_voldoen', 'benodigde_gegevens']),
  }),
  transportvorm: Object.freeze({
    pad: ['data', 'netbeheerders', 'transportvormen.json'],
    lijst: 'transportvormen',
    blok: null,
    maatregelveld: 'relevante_oplossingen',
    grondveld: 'relevante_oplossingen_grond',
    bewijsvelden: Object.freeze(['naam', 'doelgroep', 'voorwaarden', 'benodigde_gegevens',
      'status_reden', 'let_op']),
  }),
  subsidieregeling: Object.freeze({
    pad: ['data', 'subsidies', 'regelingen.json'],
    lijst: 'regelingen',
    blok: '_relevante_oplossingen',
    maatregelveld: 'maatregel',
    grondveld: 'grond',
    bewijsvelden: Object.freeze(['naam', 'korte_omschrijving', 'doelgroep', 'bedragen_elders']),
  }),
});

/**
 * De maatregelpost van één registerrij: de geldige maatregelen, de afgekeurde
 * waarden en de grond — ongeacht of het veld op de rij staat of in een blok.
 *
 * @param {string} naam sleutel in `MAATREGELREGISTERS`
 * @param {object} reg het hele registerbestand
 * @param {object} rij de rij zelf
 */
export function maatregelpostVan(naam, reg, rij) {
  const spec = MAATREGELREGISTERS[naam];
  if (!spec) return { product: [], onbekend: [], grond: undefined, aanwezig: false };
  const post = spec.blok ? (reg?.[spec.blok]?.[rij?.sleutel] ?? null) : rij;
  const lijst = post?.[spec.maatregelveld];
  const { product, onbekend } = maatregelenVan({ relevante_oplossingen: lijst });
  return {
    product,
    onbekend,
    grond: post?.[spec.grondveld],
    aanwezig: Array.isArray(lijst),
  };
}

/**
 * De gemeten brontekst van één registerrij: alleen de bewijsvelden van zijn
 * register, als één tekenreeks.
 *
 * Een object met een `tekst`-veld (`doelgroep` in het regelingenregister) geeft
 * die tekst; een ander object geeft niets, want dan is er geen gemeten zin om
 * naar te verwijzen.
 */
export function brontekstVan(rij, bewijsvelden) {
  const uit = [];
  for (const veld of bewijsvelden) {
    const x = rij?.[veld];
    if (typeof x === 'string') {
      uit.push(x);
    } else if (Array.isArray(x)) {
      for (const y of x) {
        if (typeof y === 'string') uit.push(y);
      }
    } else if (x && typeof x === 'object' && typeof x.tekst === 'string') {
      /* ALLEEN `tekst` EN NIET ELKE WAARDE VAN HET OBJECT. `doelgroep` in het
         regelingenregister is `{tekst, grond, rollen}`: `tekst` is de gemeten
         omschrijving, `grond` zegt hoe zij is vastgesteld. Die grond is
         meetverantwoording en geen brontekst — bij de rij `lokaal` staat er
         letterlijk dat de regelingsteksten NIET zijn gelezen, en zo'n zin mag
         nooit een maatregel onderbouwen. */
      uit.push(x.tekst);
    }
  }
  return uit.join(' · ');
}

export function verplichtingen() {
  const reg = lees('data', 'wetgeving', 'verplichtingen.json');
  const uit = [];

  for (const v of reg.verplichtingen || []) {
    const criteria = Object.entries(v.toepassingscriteria || {});
    const feiten = [];
    feiten.push(v.naam);
    if (v.grondslag?.regeling && v.grondslag?.artikel) {
      feiten.push(`${v.grondslag.regeling}${v.grondslag.afkorting ? ` (${v.grondslag.afkorting})` : ''}, ${v.grondslag.artikel}, toestand ${v.grondslag.toestand}`);
    }
    for (const [sleutel, waarde] of criteria) {
      const toel = v.criteria_toelichting?.[sleutel];
      feiten.push(`${sleutel} = ${JSON.stringify(waarde)}${toel ? ` — ${toel}` : ''}`);
    }
    if (v.criteria_logica?.waarom) feiten.push(v.criteria_logica.waarom);
    const maatregelen = maatregelenVan(v);
    /* `niet_vastgesteld` GAAT NIET IN `feiten`. Eerst stond het er wel, en dan
       verscheen "Het aantal parkeervakken bij dit gebouw. Er is in fase 1 geen
       register waaruit wij dat meten." onder de kop "De gemeten feiten" — een
       punt dat uitdrukkelijk NIET is vastgesteld, gepresenteerd als meting. Het
       hoort bij de grenzen, en het telt dus ook niet mee voor de drempel van
       poort P2. Zie `waarschuwingen` hieronder. */

    uit.push({
      familie: 'verplichting',
      sleutel: v.sleutel,
      label: v.naam,
      kortLabel: v.naam,
      entiteit: FAMILIES.verplichting.entiteit,
      subjectmodule: FAMILIES.verplichting.subjectmodule,
      registerrij: VERPLICHTING_REGISTERRIJ[v.sleutel] ?? null,
      geografie: { niveau: 'land', naam: 'Nederland', plaats: null },
      /* De maatregelen die het register bij DEZE verplichting noemt; zie
         `maatregelenVan()`. Dit veld wordt door geen enkele poort gelezen —
         gemeten: `kandidaat.product` komt in besluit.mjs en overlap.mjs niet
         voor — en bepaalt uitsluitend welke interne links regel 2 van
         `interneLinksVoor()` vindt. Het vult dus geen poort aan en omzeilt er
         ook geen. */
      product: maatregelen.product,
      maatregelen_onbekend: maatregelen.onbekend,
      soort: v.soort,
      korte_omschrijving: v.korte_omschrijving || null,
      aantal_criteria: criteria.length,
      criteriasleutels: criteria.map(([k]) => k),
      aantal_niet_vastgesteld: (v.niet_vastgesteld || []).length,
      feiten,
      bronnen: [
        v.grondslag?.leesbare_url
          ? {
            naam: `${v.grondslag.regeling} ${v.grondslag.artikel}`,
            url: v.grondslag.leesbare_url,
            opgehaald: v.grondslag.opgehaald,
            http_status: v.grondslag.http_status,
            /* Gemeten en eerlijk: het register zegt zelf dat deze leesbare url
               niet is aangeroepen. Dat hoort op de pagina te staan en niet
               weggelaten te worden. */
            url_gemeten: v.grondslag.leesbare_url_gemeten === true,
          }
          : null,
        ...(v.aanvullende_bronnen || []).map((b) => ({
          naam: b.naam, url: b.url, opgehaald: b.opgehaald, http_status: b.http_status,
        })),
      ].filter(Boolean),
      waarschuwingen: (v.niet_vastgesteld || []).length
        ? [
          `Deze pagina is geen compliancebeoordeling. ${v.niet_vastgesteld.length === 1 ? 'Dit punt is' : `Deze ${v.niet_vastgesteld.length} punten zijn`} NIET vastgesteld:`,
          ...v.niet_vastgesteld,
        ]
        : ['Deze pagina is geen compliancebeoordeling.'],
    });
  }
  return uit;
}

/* ============================================================================
   DE GEBIEDSPROFIELEN — DE LAAG DIE §23 EN §24 BIJ NAAM NOEMEN
   ----------------------------------------------------------------------------
   `data/gebiedsprofielen/` draagt per gemeente een vooraf berekend profiel.
   Gemeten op 3 december 2026 uit `index.json`: 342 profielen, alle van de soort
   `gemeente`, jaargang 2026, 0 onleesbaar, elk met 4 gevulde velden.

   DE PROJECTIE WORDT NIET HIER GEMAAKT. `voorSeo()` in
   scripts/rapport/gebiedsprofielen/profiel.mjs doet dat al, en zij draagt twee
   poorten die een eigen projectie hier zou missen: `publiek: true` in het
   veldenboek ÉN `publiek: true` in RECHTEN voor de bron van dat veld. EP-Online
   en de capaciteitskaart staan daar op false, en zo'n veld hoort nooit op een
   gegenereerde pagina. Deze module roept die functie dus aan en kijkt niet zelf
   in `profiel.velden`.

   `leesProfiel()` KRIJGT EEN PADARGUMENT MEE, en dat is de naad die
   eindrapport.md:503 beschrijft: een module die zijn bron zonder pad leest, kan
   een bronversie uit een andere opslag nooit bereiken. Daarom reist
   `profielenmap` van `alleEntiteiten()` tot hier.
   ========================================================================== */

/**
 * De SEO-projectie van het gebiedsprofiel van één gemeente, of de reden dat er
 * geen is.
 *
 * Een ontbrekend profiel is NOOIT een lege uitkomst die als nul leest: de
 * uitkomst draagt `ok: false` met de reden, en de familie zet die reden onder
 * "Wat hier niet staat".
 */
export function gebiedsprofielVoor(gemeentecode, { profielenmap = GEBIEDSPROFIELENMAP, jaargang = 2026 } = {}) {
  return gebiedsprofielVoorGebied({
    soort: 'gemeente', identificatie: `GM${gemeentecode}`, jaargang, profielenmap,
  });
}

/* ============================================================================
   HETZELFDE, VOOR ELKE SOORT — EN WAAROM DAT NODIG WERD
   ----------------------------------------------------------------------------
   `gebiedsprofielVoor()` was op de GEMEENTE vastgelegd, en dat was juist zolang
   de profielmap alleen gemeenten droeg. Gemeten op 5 december 2026 draagt zij
   drie soorten: 342 gemeenten, 12 provincies en 4 netgebieden. Een functie die
   `GM${code}` samenstelt, kan die twee nieuwe soorten niet bereiken.

   DE OUDE NAAM BLIJFT, want hij heeft aanroepers in dit bestand en in de
   toetsen; hij is nu een omhulsel van één regel om deze functie.
   ========================================================================== */
export function gebiedsprofielVoorGebied({
  soort, identificatie, jaargang = 2026, profielenmap = GEBIEDSPROFIELENMAP,
} = {}) {
  const gebied = { soort, identificatie, jaargang };
  let r;
  try {
    r = leesProfiel(gebied, { wortel: profielenmap });
  } catch (e) {
    return { ok: false, waarom: `het gebiedsprofiel is niet te lezen: ${e.message}`, velden: [] };
  }
  if (!r?.ok || !r.profiel) {
    return {
      ok: false,
      waarom: `voor ${soort} ${identificatie} staat geen profiel in ${profielenmap}`
        + `${r?.waarom ? `: ${r.waarom}` : ''}`,
      velden: [],
    };
  }
  const seo = voorSeo(r.profiel);
  if (!seo.ok) return { ok: false, waarom: seo.waarom, velden: [] };
  return {
    ok: true,
    pad: r.pad,
    gebied: seo.gebied,
    peildatum: seo.peildatum,
    dataversie: seo.dataversie,
    velden: seo.velden,
    geweerd: seo.geweerd,
    credits: seo.credits,
    /* DE SAMENSTELLING VAN EEN SAMENGESTELD PROFIEL REIST MEE. Een provincie-
       of netgebiedprofiel is een SOM over gemeenteprofielen; loopt die som niet
       over alle gemeenten die het gebied raken, dan zijn de getallen een
       ondergrens en moet de kandidaat dat als waarschuwing dragen. Zonder dit
       veld zou een netgebiedpagina een som over 66 gemeenten presenteren als
       het hele netgebied. */
    samenstelling: r.profiel.samenstelling || null,
  };
}

/* Een getal met zijn eenheid, in Nederlandse schrijfwijze. Een pagina die
   '119223 panden' schrijft, leest als een pagina die haar eigen cijfer niet
   heeft bekeken. */
const NL = new Intl.NumberFormat('nl-NL');
const cijfer = (v, eenheid) => (typeof v === 'number'
  ? `${NL.format(v)}${eenheid ? ` ${eenheid}` : ''}`
  : `${v}${eenheid ? ` ${eenheid}` : ''}`);

/**
 * De gemeten velden van een gebiedsprofiel als feiten, en zijn bronnen als
 * bronnen met een peildatum.
 *
 * DE PEILDATUM GAAT MEE ALS `opgehaald`. Zonder die datum weigert de
 * actualiteitspoort P8 de kandidaat met "de bron draagt geen ophaaldatum" — en
 * dat deed zij, gemeten op 3 december 2026, voor alle vier gemeentekandidaten.
 */
function profielFeitenEnBronnen(profiel) {
  const feiten = [];
  const bronnen = [];
  if (!profiel.ok) return { feiten, bronnen };
  for (const v of profiel.velden) {
    feiten.push(`${v.titel}: ${cijfer(v.waarde, v.eenheid)} — ${v.dekking}`);
  }
  const perBron = new Map();
  for (const v of profiel.velden) {
    if (!perBron.has(v.bron)) {
      perBron.set(v.bron, {
        credit: v.credit, peildatum: v.peildatum, url: v.bron_url || null, velden: [],
      });
    }
    perBron.get(v.bron).velden.push(v.sleutel);
  }
  for (const [naam, b] of perBron) {
    bronnen.push({
      naam: `${naam} — ${b.velden.join(', ')} uit het gebiedsprofiel`,
      /* DE URL KOMT UIT HET PROFIEL EN STOND HIER OP `null`, EN DAT WEIGERDE
         TWAALF KANDIDATEN. Poort P2_EIGEN_INHOUD eist dat ten minste één bron
         zowel een url als een ophaaldatum draagt; alle twaalf provincies
         vielen daarop om. De SEO-projectie draagt sinds 5 december 2026
         `bron_url`, afgeleid uit het gemeten ENDPOINT van de route in
         bronmeting.mjs — niet verzonnen, en `null` zodra dat endpoint een
         lokaal bestandspad is. */
      url: b.url || null,
      opgehaald: b.peildatum || profiel.peildatum,
      licentie: b.credit || null,
      gebiedsprofiel: profiel.dataversie,
    });
  }
  return { feiten, bronnen };
}

/* ============================================================================
   FAMILIE 4 TOT 9 · DE FAMILIES DIE ER STAAN OM GEWEIGERD TE WORDEN
   ----------------------------------------------------------------------------
   Elk met een deterministische steekproef, zodat de pilot elke keer dezelfde
   kandidaten oplevert. `maxPerFamilie` snijdt de lijst af; de volgorde is
   alfabetisch op sleutel en niet toevallig.
   ========================================================================== */

export function gemeenten({ max = 4, profielenmap = GEBIEDSPROFIELENMAP } = {}) {
  const lijst = gemeentelijst().slice().sort((a, b) => a.slug.localeCompare(b.slug));
  const bewijs = laadBewijsregister();
  const geo = lees('data', 'geo', 'gemeenten.json');
  return lijst.slice(0, max).map((g) => {
    const nb = bewijs.per_gemeente?.[g.gemeentecode];
    const feiten = [`gemeente ${g.naam}, gemeentecode ${g.gemeentecode}, provincie ${g.provincie}`];
    if (nb?.netbeheerder) feiten.push(`netbeheerder elektriciteit: ${nb.netbeheerder} (${nb.zekerheid})`);

    const profiel = gebiedsprofielVoor(g.gemeentecode, { profielenmap });
    const uitProfiel = profielFeitenEnBronnen(profiel);
    feiten.push(...uitProfiel.feiten);

    const waarschuwingen = [];
    if (!profiel.ok) waarschuwingen.push(`Geen gebiedsprofiel: ${profiel.waarom}`);
    for (const w of profiel.geweerd || []) {
      waarschuwingen.push(`Het veld ${w.veld} uit het gebiedsprofiel staat hier niet: ${w.waarom}`);
    }

    return {
      familie: 'gemeente',
      sleutel: g.slug,
      label: g.naam,
      kortLabel: g.naam,
      entiteit: FAMILIES.gemeente.entiteit,
      subjectmodule: FAMILIES.gemeente.subjectmodule,
      registerrij: FAMILIES.gemeente.registerrij,
      geografie: { niveau: 'gemeente', naam: g.naam, plaats: null },
      product: ['zon', 'batterij', 'laden', 'aansluiting'],
      gemeentecode: g.gemeentecode,
      provincie: g.provincie,
      provincie_slug: g.provincie_slug,
      gebiedsprofiel: profiel.ok
        ? { dataversie: profiel.dataversie, peildatum: profiel.peildatum, velden: profiel.velden.length }
        : null,
      feiten,
      /* DE BRON VAN HET GEMEENTEREGISTER DRAAGT ZIJN EIGEN OPHAALDATUM, en die
         stond hier eerder niet. `data/geo/gemeenten.json` noemt bovenaan `bron`
         en `ophaaldatum`; de familie gaf alleen de bestandsnaam door en gooide
         de datum weg. Gevolg, gemeten: poort P8 weigerde deze kandidaat met "de
         bron draagt geen ophaaldatum" terwijl de datum in het bestand stond. */
      bronnen: [
        { naam: geo.bron || 'data/geo/gemeenten.json', url: null, opgehaald: geo.ophaaldatum || null },
        ...uitProfiel.bronnen,
      ],
      waarschuwingen,
    };
  });
}

export function gemeenteProducten({ max = 4, profielenmap = GEBIEDSPROFIELENMAP } = {}) {
  /* Vier combinaties, elk met een andere gemeente en een ander product, zodat
     niet één gemeente de uitkomst bepaalt. */
  const producten = ['batterij', 'laden', 'zon', 'ems'];
  return gemeenten({ max, profielenmap }).map((g, i) => {
    const product = producten[i % producten.length];
    return {
      ...g,
      familie: 'gemeente_product',
      sleutel: `${g.sleutel}-${product}`,
      label: `${g.label} · ${product}`,
      kortLabel: `${g.label} · ${product}`,
      registerrij: FAMILIES.gemeente_product.registerrij,
      product: [product],
      productsleutel: product,
      feiten: [...g.feiten, `product ${product} in ${g.label}`],
    };
  }).slice(0, max);
}

export function bedrijventerreinen({ max = 3 } = {}) {
  const bron = lees('data', 'bewijs', 'bedrijventerreinen.json');
  const gem = gemeentelijst();
  const codes = Object.keys(bron.per_gemeente || {}).sort();
  const uit = [];
  for (const code of codes) {
    if (uit.length >= max) break;
    const rij = bron.per_gemeente[code];
    const g = gem.find((x) => x.gemeentecode === code);
    if (!g) continue;
    /* `per_gemeente[code]` IS de lijst terreinen en niet een object met een
       veld `terreinen`. Gemeten op data/bewijs/bedrijventerreinen.json:
       elke waarde is een array van {rin, naam, jaar, ha_bruto, ha_netto,
       ha_uitgeefbaar, type}. */
    const terreinen = Array.isArray(rij) ? rij : (Array.isArray(rij?.terreinen) ? rij.terreinen : []);
    const feiten = [`gemeente ${g.naam} heeft ${tel(terreinen.length, 'bedrijventerrein', 'bedrijventerreinen')} in IBIS`];
    for (const t of terreinen.slice(0, 5)) {
      feiten.push(typeof t === 'string'
        ? t
        : `${t.naam} (RIN ${t.rin}), ${t.ha_netto} ha netto, peiljaar ${t.jaar}`);
    }
    uit.push({
      familie: 'bedrijventerrein',
      sleutel: g.slug,
      label: `Bedrijventerreinen in ${g.naam}`,
      kortLabel: g.naam,
      entiteit: FAMILIES.bedrijventerrein.entiteit,
      subjectmodule: FAMILIES.bedrijventerrein.subjectmodule,
      registerrij: FAMILIES.bedrijventerrein.registerrij,
      geografie: { niveau: 'terrein', naam: g.naam, plaats: null },
      product: ['collectief', 'aansluiting'],
      gemeentecode: code,
      feiten,
      bronnen: [{ naam: bron.bron, url: bron.bron_url, licentie: bron.licentie, opgehaald: bron.bron_datum }],
      waarschuwingen: [],
    });
  }
  return uit;
}

/**
 * De SEO-projectie van het initiatievenregister.
 *
 * HIER STOND `lees('data', 'initiatieven', 'initiatieven.json')`, EN DAARMEE
 * LAS DE SEO-KANT HET REGISTER ZONDER ZIJN POORTEN. `laadInitiatieven()` in
 * scripts/rapport/initiatieven.mjs doet drie dingen die een rauwe JSON.parse
 * niet doet: hij eist een `versie` (zonder registerversie is een uitkomst niet
 * te verantwoorden), hij weigert een dubbele sleutel, en hij laat elk
 * initiatief langs `keurLijst()` — de acht poorten die onder meer een bron met
 * URL, ophaaldatum en HTTP-status afdwingen. De rapportagekant gebruikte die
 * poorten wel, de publicatiekant niet; de publicatiekant is juist de kant
 * waar een ongekeurd gegeven naar buiten gaat.
 *
 * EEN ONGELDIG REGISTER GOOIT NU, EN DAT IS DE BEDOELING. Een SEO-bouw die
 * doorloopt op een register dat zijn eigen poorten niet haalt, publiceert
 * gegevens waarvan niemand de herkomst heeft gecontroleerd. Liever een bouw
 * die stopt met de reden erbij.
 */
export function initiatieven({ max = 3 } = {}) {
  const bron = laadInitiatieven();
  return (bron.initiatieven || []).slice(0, max).map((i) => ({
    familie: 'initiatief',
    sleutel: i.sleutel,
    label: i.naam.length > 90 ? `${i.naam.slice(0, 90)}…` : i.naam,
    kortLabel: `${i.soort} in ${i.locatie?.gemeentenaam || 'onbekend gebied'}`,
    entiteit: FAMILIES.initiatief.entiteit,
    subjectmodule: FAMILIES.initiatief.subjectmodule,
    registerrij: FAMILIES.initiatief.registerrij,
    geografie: {
      niveau: 'gemeente',
      naam: i.locatie?.gemeentenaam || null,
      plaats: i.locatie?.plaats || null,
    },
    product: i.relevante_oplossingen || [],
    status: i.status,
    feiten: [
      i.naam,
      `soort ${i.soort}, status ${i.status}, publicatiedatum ${i.publicatiedatum}`,
    ],
    bronnen: [{
      naam: i.bron?.naam, url: i.bron?.url, opgehaald: i.bron?.opgehaald,
      http_status: i.bron?.http_status, licentie: bron.licentie,
    }],
    waarschuwingen: [
      bron._tier,
    ].filter(Boolean),
  }));
}

export function netbeheerderGemeenten({ max = 3 } = {}) {
  const bewijs = laadBewijsregister();
  const gem = gemeentelijst().slice().sort((a, b) => a.slug.localeCompare(b.slug));
  const uit = [];
  for (const g of gem) {
    if (uit.length >= max) break;
    const rij = bewijs.per_gemeente?.[g.gemeentecode];
    if (!rij?.netbeheerder) continue;
    uit.push({
      familie: 'netbeheerder_gemeente',
      sleutel: `${rij.netbeheerder.toLowerCase()}-${g.slug}`,
      label: `${rij.netbeheerder} in ${g.naam}`,
      kortLabel: `${rij.netbeheerder} · ${g.naam}`,
      entiteit: FAMILIES.netbeheerder_gemeente.entiteit,
      subjectmodule: FAMILIES.netbeheerder_gemeente.subjectmodule,
      registerrij: FAMILIES.netbeheerder_gemeente.registerrij,
      geografie: { niveau: 'gemeente', naam: g.naam, plaats: null },
      product: ['aansluiting'],
      feiten: [
        `${rij.netbeheerder} is in ${g.naam} de gemeten netbeheerder voor elektriciteit (${rij.zekerheid})`,
      ],
      bronnen: [{
        naam: bewijs.bron_netbeheergebieden, url: bewijs.bron_netbeheergebieden_url,
        licentie: bewijs.licentie_netbeheergebieden, opgehaald: bewijs.bron_datum,
      }],
      waarschuwingen: [],
    });
  }
  return uit;
}

export function provincies({ max = 2, profielenmap = GEBIEDSPROFIELENMAP } = {}) {
  const bron = lees('data', 'geo', 'provincies.json');
  const lijst = (bron.provincies || []).slice().sort((a, b) => a.slug.localeCompare(b.slug));
  return lijst.slice(0, max).map((p) => {
    /* ======================================================================
       HIER STOND DAT ER GEEN PROVINCIEPROFIEL BESTAAT, EN DAT IS VERJAARD
       ----------------------------------------------------------------------
       De vorige versie droeg een vaste waarschuwing met deze grond: "gemeten
       op 3 december 2026 draagt data/gebiedsprofielen/index.json 342 profielen
       en alle 342 zijn van de soort gemeente". Die meting was juist en is op
       5 december 2026 ONJUIST GEWORDEN: de index draagt nu 358 profielen,
       waarvan 12 van de soort `provincie`, gebouwd door
       scripts/rapport/gebiedsprofielen/samenstelling.mjs met
       `voegProfielenSamen()`.

       Een vaste waarschuwing die een gemeten stand vastlegt, wordt daarmee een
       ONWARE zin op de pagina — en zij weigerde deze familie op
       P2_EIGEN_INHOUD, want zonder profielfeiten draagt een provinciepagina
       alleen haar naam. Gemeten vóór deze wijziging: alle 12 provincies
       geweigerd op P2_EIGEN_INHOUD.

       DE WAARSCHUWING IS NU VOORWAARDELIJK en komt uit de UITKOMST: is er geen
       profiel, dan zegt zij dat met de reden die de leeslaag teruggeeft; is de
       som over de gemeenten niet volledig, dan zegt zij dat de getallen een
       ondergrens zijn. Dat laatste komt uit `samenstelling.waarschuwing` van
       het profiel zelf en wordt hier niet opnieuw bedacht.
       ====================================================================== */
    const profiel = gebiedsprofielVoorGebied({
      soort: 'provincie', identificatie: p.provinciecode, profielenmap,
    });
    const uitProfiel = profielFeitenEnBronnen(profiel);

    const waarschuwingen = [];
    if (!profiel.ok) {
      waarschuwingen.push(`Geen gebiedsprofiel voor deze provincie: ${profiel.waarom}`);
    }
    if (profiel.samenstelling?.waarschuwing) {
      waarschuwingen.push(profiel.samenstelling.waarschuwing);
    }
    /* DE BOUWJAARVERDELING IS NIET OPGETELD, en dat hoort op de pagina te
       staan: `voegProfielenSamen()` weigert een verdeling op te tellen omdat
       het verschil stil in de som schuift zodra één gemeente een restpost
       mist. Die reden komt uit het profiel en niet uit deze module. */
    for (const n of profiel.samenstelling?.niet_samengevoegd || []) {
      waarschuwingen.push(`Niet opgeteld over de gemeenten: ${n.veld} — ${n.waarom}`);
    }
    for (const w of profiel.geweerd || []) {
      waarschuwingen.push(`Het veld ${w.veld} uit het gebiedsprofiel staat hier niet: ${w.waarom}`);
    }

    return {
      familie: 'provincie',
      sleutel: p.slug,
      label: p.naam,
      kortLabel: p.naam,
      entiteit: FAMILIES.provincie.entiteit,
      subjectmodule: FAMILIES.provincie.subjectmodule,
      registerrij: FAMILIES.provincie.registerrij,
      geografie: { niveau: 'provincie', naam: p.naam, plaats: null },
      product: ['zon', 'batterij', 'laden', 'aansluiting'],
      provinciecode: p.provinciecode,
      gebiedsprofiel: profiel.ok
        ? {
          dataversie: profiel.dataversie,
          peildatum: profiel.peildatum,
          velden: profiel.velden.length,
          leden_meegeteld: profiel.samenstelling?.leden_meegeteld ?? null,
          leden_aangeboden: profiel.samenstelling?.leden_aangeboden ?? null,
        }
        : null,
      feiten: [
        `provincie ${p.naam}, provinciecode ${p.provinciecode}`,
        ...(profiel.samenstelling
          ? [`dit profiel is een som over ${profiel.samenstelling.leden_meegeteld} van de `
            + `${profiel.samenstelling.leden_aangeboden} gemeenteprofielen van deze provincie`]
          : []),
        ...uitProfiel.feiten,
      ],
      /* Zelfde correctie als bij de gemeentefamilie: het bestand draagt `bron` en
         `ophaaldatum` en die gingen verloren. */
      bronnen: [
        { naam: bron.bron || 'data/geo/provincies.json', url: null, opgehaald: bron.ophaaldatum || null },
        ...uitProfiel.bronnen,
      ],
      waarschuwingen,
    };
  });
}

/* ============================================================================
   FAMILIE 10 · WOONPLAATS
   ----------------------------------------------------------------------------
   `data/geo/plaatsresolutie.json` draagt de plaatsnamen uit
   scripts/projecten.json, opgelost naar de gemeente waarin zij liggen. Gemeten
   op 3 december 2026: 12 resoluties, bron PDOK Locatieserver v3_1, opgehaald
   2026-10-10.

   ALLEEN EEN OPGELOSTE PLAATS. Een rij met status anders dan OPGELOST draagt
   geen gemeentecode, en zonder gemeentecode is er geen gebied waarover iets te
   zeggen valt. Die rijen worden dus overgeslagen en niet met een lege
   gemeentenaam doorgelaten.

   DE PLAATS DIE ZELF EEN GEMEENTE IS, DRAAGT DAT ALS FEIT. Het register zegt
   het met `plaats_is_gemeente`, en dat verschil bepaalt of een pagina over de
   plaats iets anders kan zeggen dan de gemeentepagina — anders is het dezelfde
   pagina onder een tweede URL, en dat is precies wat de kannibalisatiepoort
   hoort te weigeren.
   ========================================================================== */

export function woonplaatsen({ max = 3, profielenmap = GEBIEDSPROFIELENMAP } = {}) {
  const bron = lees('data', 'geo', 'plaatsresolutie.json');
  const opgelost = (bron.resoluties || [])
    .filter((r) => r.status === 'OPGELOST' && r.gemeentecode)
    .slice()
    .sort((a, b) => String(a.plaats).localeCompare(String(b.plaats)));

  return opgelost.slice(0, max).map((r) => {
    const profiel = gebiedsprofielVoor(r.gemeentecode, { profielenmap });
    const uitProfiel = profielFeitenEnBronnen(profiel);
    const feiten = [
      `woonplaats ${r.plaats} ligt in de gemeente ${r.gemeentenaam} (gemeentecode ${r.gemeentecode}), provincie ${r.provincienaam}`,
      r.plaats_is_gemeente
        ? `${r.plaats} is zelf ook de naam van de gemeente`
        : `${r.plaats} is een woonplaats binnen een gemeente met een andere naam`,
      `het register vond deze plaats als ${r.treffer_type} met de treffer ${r.treffer}`,
      ...uitProfiel.feiten,
    ];
    const waarschuwingen = [
      'Deze cijfers gaan over de hele GEMEENTE en niet over de woonplaats: de gebiedsprofielen '
      + 'worden per gemeente berekend en er is geen profiel per woonplaats.',
    ];
    if (!profiel.ok) waarschuwingen.push(`Geen gebiedsprofiel: ${profiel.waarom}`);

    return {
      familie: 'woonplaats',
      sleutel: slugify(r.plaats),
      label: r.plaats,
      kortLabel: r.plaats,
      entiteit: FAMILIES.woonplaats.entiteit,
      subjectmodule: FAMILIES.woonplaats.subjectmodule,
      registerrij: FAMILIES.woonplaats.registerrij,
      geografie: { niveau: 'plaats', naam: r.gemeentenaam, plaats: r.plaats },
      product: ['zon', 'batterij', 'laden', 'aansluiting'],
      gemeentecode: r.gemeentecode,
      gemeentenaam: r.gemeentenaam,
      provincie: r.provincienaam,
      plaats_is_gemeente: r.plaats_is_gemeente === true,
      gebiedsprofiel: profiel.ok
        ? { dataversie: profiel.dataversie, peildatum: profiel.peildatum, velden: profiel.velden.length }
        : null,
      feiten,
      bronnen: [
        { naam: r.bron || bron.bron, url: r.bron_url || null, opgehaald: r.opgehaald || bron.ophaaldatum || null },
        ...uitProfiel.bronnen,
      ],
      waarschuwingen,
    };
  });
}

/* ============================================================================
   FAMILIE 11 · VASTGOEDTYPE
   ----------------------------------------------------------------------------
   `VASTGOEDTYPEN` in scripts/rapport/contracten.mjs is het contract van de
   rapportagemotor: per type het label, de rapport-entiteit en of het om
   collectief bezit gaat. Die tabel wordt hier gelezen en niet nagebouwd.

   DE FEITEN ZIJN DE CONTRACTEIGENSCHAPPEN EN GEEN BESCHRIJVING VAN HET TYPE.
   Een alinea over "wat een kantoorpand is" zou een tekst zijn die uit geen
   gemeten laag komt, en §23 verbiedt juist de generieke tekst met een naam
   erin. Wat hier staat is wat de motor van dit type weet: welke entiteit hij
   erbij hoort te gebruiken, of het type in de aanvraagreis bestaat, en of het
   collectief is.
   ========================================================================== */

export function vastgoedtypen({ max = 3 } = {}) {
  const sleutels = Object.keys(VASTGOEDTYPEN).slice().sort();
  const uit = [];
  for (const s of sleutels) {
    if (uit.length >= max) break;
    const t = VASTGOEDTYPEN[s];
    /* `gebied` en `portefeuille` zijn geen vastgoedTYPE maar een bereik; zij
       dragen entiteit `gebied` respectievelijk `portefeuille` en horen niet in
       een familie die over één pand gaat. */
    if (t.entiteit !== 'pand') continue;
    uit.push({
      familie: 'vastgoedtype',
      sleutel: s,
      label: t.label,
      kortLabel: t.label,
      entiteit: FAMILIES.vastgoedtype.entiteit,
      subjectmodule: FAMILIES.vastgoedtype.subjectmodule,
      registerrij: FAMILIES.vastgoedtype.registerrij,
      geografie: { niveau: 'land', naam: 'Nederland', plaats: null },
      product: ['zon', 'batterij', 'laden', 'aansluiting'],
      vastgoedtype: s,
      collectief: t.collectief === true,
      in_aanvraagreis: t.in_aanvraagreis !== false,
      feiten: [
        `het vastgoedtype ${t.label} hangt in de rapportagemotor aan de entiteit ${t.entiteit}`,
        t.collectief
          ? `${t.label} is in het contract als COLLECTIEF bezit gemerkt: meerdere eigenaren of gebruikers achter één aansluiting`
          : `${t.label} is in het contract niet als collectief bezit gemerkt`,
        t.in_aanvraagreis === false
          ? `${t.label} bestaat NIET als keuze in de aanvraagreis, dus kan een pagina dit type niet doorgeven`
          : `${t.label} bestaat als keuze in de aanvraagreis`,
      ],
      bronnen: [{
        naam: 'VASTGOEDTYPEN in scripts/rapport/contracten.mjs — eigen contract van de rapportagemotor',
        url: null,
        /* GEEN OPHAALDATUM, EN DAT IS GEEN NALATIGHEID. Dit is geen externe bron
           maar een tabel in deze repository; er is niets opgehaald. De
           actualiteitspoort weigert daar terecht op: een pagina die alleen op
           een interne tabel rust, heeft geen gemeten actualiteit. */
        opgehaald: null,
      }],
      waarschuwingen: [
        'Deze pagina draagt geen gegevens over een concreet pand. Het vastgoedtype is een '
        + 'contracteigenschap van de rapportagemotor en geen gemeten gebouw.',
      ],
    });
  }
  return uit;
}

/* ============================================================================
   FAMILIE 12 · SUBSIDIEREGELING
   ----------------------------------------------------------------------------
   `data/subsidies/regelingen.json` wordt NIET hier gelezen maar via
   `laadRegelingen()` uit scripts/rapport/subsidieregelingen.mjs. Die functie
   draait `valideerRegister()` over het bestand — een gesloten veldenlijst, de
   bedragsoorten, de bestuurslagen en de datumvorm — en zonder die keuring zou
   deze familie een halfgevulde regeling als entiteit opleveren.

   DE STAND OP DE PEILDATUM KOMT OOK DAARVANDAAN. `beoordeelRegeling()` kent
   vijf standen en niet twee, en de enige die hier blokkeert is VERLOPEN: een
   loket dat OPEN heet terwijl zijn gemeten sluitingsdatum voorbij is. Het
   acceptatiecriterium van SUB-01 zegt dat een verstreken termijn niet als
   actueel mag gelden, en een pagina die dat toch doet, hoort niet te bestaan.
   Zo'n regeling wordt dus overgeslagen MET de reden in
   `NIET_SAMENSTELBAAR_SUBSIDIE`, niet stil weggelaten.

   ACTUEEL_GESLOTEN IS GEEN WEIGERING. 'Het loket is op 15 oktober 2026
   gesloten' is informatie en geen verouderde bewering; dat onderscheid staat in
   de kop van `beoordeelRegeling()` en wordt hier niet opnieuw bedacht. De stand
   komt wel als FEIT op de pagina en, zodra `actueel !== true`, ook als grens.

   DE BEDRAGEN MOGEN HIER WEL, EN DAT IS EEN ANDER GEVAL DAN DE `let_op`-REGELS
   VAN EEN TRANSPORTVORM. De kop van deze module gooit een geldbedrag uit een
   `let_op` weg omdat een indicatief bedrag van een derde op een Vibe-pagina als
   een Vibe-prijs leest. Een subsidiebedrag is geen prijs van ons: het is wat
   een gepubliceerde regeling uitkeert, `RECHTEN.rvo_subsidies` scopeert het
   gebruiksrecht uitdrukkelijk op juist die bedragen, en de zin zegt wat DE
   REGELING doet en niet wat de lezer krijgt. Dat laatste is geen belofte op
   mijn woord: `scanSubsidiegaranties()` draait hieronder over elke samengestelde
   entiteit en gooit bij de eerste van zijn zes patronen.
   ========================================================================== */

/** Waarom een regeling geen entiteit is geworden. Leeg is de normale stand. */
export const NIET_SAMENSTELBAAR_SUBSIDIE = 'VERLOPEN_UITSPRAAK';

const getal = (n) => new Intl.NumberFormat('nl-NL').format(n);

const bedragWaarde = (b) => (b.soort === 'PERCENTAGE'
  ? `${b.waarde} ${b.eenheid || 'procent'}`
  : `${getal(b.waarde)} ${b.eenheid || 'euro'}`);

const bedragTekst = (b) => `${b.wat}: ${bedragWaarde(b)}${b.toelichting ? ` — ${b.toelichting}` : ''}`;

/* ============================================================================
   DE TOEZEGGINGSGRENS OP EEN PAGINA IS KORTER DAN DIE IN HET REGISTER
   ----------------------------------------------------------------------------
   `_geen_garantie` in data/subsidies/regelingen.json is een REGISTERnoot: zij
   opent met "Niets in dit register is een toezegging" en legt daarna uit hoe
   een bedrag per eenheid gelezen hoort te worden. Die noot letterlijk op een
   pagina zetten was de eerste opzet en zij is om twee redenen vervangen.

   DE EERSTE IS INHOUDELIJK: een pagina is het register niet. Een lezer van
   /subsidies/flex-e leest een zin over een bestand dat hij niet ziet.

   DE TWEEDE IS GEMETEN. Die noot is 45 van de 143 vijfwoordreeksen die
   /subsidies/flex-e en /subsidies/eia deelden, en met haar erin haalden die
   twee onderling jaccard 0,2273 tegen een drempel van 0,16 — P6_UNICITEIT
   weigerde EIA en SPRILA dus op een alinea die op elke pagina van de familie
   woordelijk gelijk is. Dezelfde val als bij de netbeheerderfamilie, waar een
   vaste staart zes van de zeven pagina's omlegde.

   DE SUBSTANTIE BLIJFT VOLLEDIG. Het acceptatiecriterium van SUB-01 vraagt dat
   er geen toezegging over een subsidie wordt gedaan; die zin staat hieronder
   onverkort, met de drie dingen die werkelijk beslissen (de volledige aanvraag,
   het budget van dat moment, de uitvoerende dienst). Wat eraf is, is de
   leeswijzer bij het begrip 'bedrag per eenheid' — en die hoort bij het
   register. `scanSubsidiegaranties()` blijft over elke samengestelde entiteit
   draaien, dus de poort is niet verzwakt maar de tekst verkort.
   ========================================================================== */
export const GEEN_TOEZEGGING =
  'Dit is geen toezegging. Of een aanvraag wordt toegekend, beslist de uitvoerende dienst op de '
  + 'volledige aanvraag en binnen het budget van dat moment.';

/**
 * De subsidieregelingen als entiteiten.
 *
 * @param {object} [opties]
 * @param {string} [opties.peildatum] JJJJ-MM-DD. MEEGEVEN IN EEN TOETS: de
 *        stand van een loket hangt van de dag af, en een toets die `new Date()`
 *        laat beslissen verandert van kleur zonder dat de code verandert.
 * @param {string} [opties.registerpad] een ander regelingenregister, voor een
 *        toets die een VERLOPEN regeling wil zien.
 */
function bouwSubsidieregelingen({ peildatum = null, registerpad = undefined } = {}) {
  const reg = registerpad ? laadRegelingen(registerpad) : laadRegelingen();
  const op = peildatum || new Date().toISOString().slice(0, 10);
  const uit = [];
  const overgeslagen = [];
  const slugs = new Map();

  for (const r of reg.regelingen || []) {
    const oordeel = beoordeelRegeling(r, op);
    if (oordeel.stand === REGELINGSTAND.VERLOPEN) {
      overgeslagen.push({
        sleutel: r.sleutel,
        reden: NIET_SAMENSTELBAAR_SUBSIDIE,
        waarom: oordeel.waarom,
      });
      continue;
    }

    /* EEN REGELING ZONDER GEMETEN LOKETSTAND, ZONDER BEDRAG EN ZONDER BUDGET
       LEVERT GEEN PAGINA, en dat is een KWALITEITSEIS en geen smaak.

       De rij `lokaal` ("Lokale en provinciale subsidieregelingen") draagt
       `loket.stand: NIET_GEMETEN`, `bedragen: []` en `budget: null`, en haar
       eigen `niet_gemeten` zegt het met zoveel woorden: "De bedragen,
       percentages, openstellingsperiodes en voorwaarden van elke lokale
       regeling. Alleen de publicatiemetadata is gemeten, niet de
       regelingstekst." Een pagina die een subsidieregeling aankondigt zonder
       stand, bedrag of budget vertelt dus niets wat een aanvrager verder
       brengt — zij belooft een categorie die zij niet heeft gelezen.

       WAAROM DIT HIER STAAT EN NIET IN EEN VERSLAG. Tot 8 december 2026 was dit
       een prozaoordeel in docs/strategisch-dossier/16-verslag-autonome-run.md,
       en de poorten kenden het niet. Zodra /subsidies/sde van deze weg af ging,
       haalde /subsidies/lokaal-en-provinciaal alle acht poorten en zou hij zijn
       gepubliceerd. Een inhoudelijk oordeel dat alleen in een document staat,
       is geen poort. Nu is het er een, met de bron als grond.

       DRIE VELDEN SAMEN EN NIET ÉÉN. Flex-e draagt `nog_beschikbaar: 0` en
       geen enkel bedrag in `bedragen`, maar wel een budget met een gemeten
       stand; die mag dus wel. Pas als alle drie ontbreken, is er niets te
       vertellen. */
    const geenStand = !r.loket || r.loket.stand === 'NIET_GEMETEN' || !r.loket.stand;
    const geenBedrag = !(r.bedragen || []).length;
    const geenBudget = !r.budget;
    if (geenStand && geenBedrag && geenBudget) {
      overgeslagen.push({
        sleutel: r.sleutel,
        reden: 'GEEN_GEMETEN_INHOUD',
        waarom: `de loketstand is ${r.loket?.stand || 'afwezig'}, er is geen enkel bedrag gemeten `
          + 'en er is geen budget. Een pagina over een subsidieregeling zonder stand, bedrag en '
          + 'budget belooft een regeling die dit register niet heeft gelezen. De bron zegt dat '
          + `zelf: "${(r.niet_gemeten || [])[0] || r.loket?.waarom || 'geen toelichting'}"`,
      });
      continue;
    }

    /* DE ROUTE VOLGT HET INHOUDSBESTAND WANNEER DAT BESTAAT, en dat is op
       8 december 2026 met een echte dubbele pagina gevonden.

       De inhoudsmachine publiceert `data/inhoud/subsidie/<naam>.json` op
       `/subsidies/<naam>`. Deze familie leidde haar route af van de AFKORTING —
       'sde_plus_plus' is een bestandsnaam en 'SDE++' is hoe de regeling heet —
       en voor vijf van de zes regelingen levert dat dezelfde slug. Dan weigert
       P3_KANNIBALISATIE de kandidaat met URL_BESTAAT en is er niets aan de
       hand. Voor SDE++ niet: het inhoudsbestand heet `sde-plus-plus` en de
       afkorting slugificeert naar `sde`. De poorten zagen twee verschillende
       url's, lieten de kandidaat door, en de ketenrun zette `/subsidies/sde`
       naast het bestaande `/subsidies/sde-plus-plus` — twee pagina's over één
       regeling. Poort 8 ving het op als weespagina, want niets linkte naar de
       tweede.

       DE REPARATIE IS DE ROUTE EN NIET EEN OVERSLAANLIJST. Zou de regeling hier
       worden overgeslagen, dan verdween zij ook uit de poortverslagen en uit de
       telling, en meet de familie minder dan zij kan. Door de route te laten
       samenvallen met de pagina die er al is, zegt P3_KANNIBALISATIE precies
       wat er aan de hand is: deze entiteit HEEFT een pagina. Eén entiteit, één
       route, één poort die het uitlegt.

       DRIE SPELLINGEN WORDEN GEPROBEERD omdat de registersleutel `flex_e` en
       `sde_plus_plus` met lage streepjes draagt terwijl de bestanden
       `flex-e.json` en `sde-plus-plus.json` heten.

       EEN BOTSING NA HET SLUGIFICEREN BLIJFT GOOIEN: twee regelingen op één
       route is geen zeldzaam geval om te negeren maar een gooi. */
    const spellingen = [...new Set([r.sleutel, slugify(r.sleutel), slugify(r.afkorting || r.sleutel)])];
    const alBelegd = spellingen.find(
      (naam) => existsSync(join(WORTEL, 'data', 'inhoud', 'subsidie', `${naam}.json`))
    );
    const slug = alBelegd || slugify(r.afkorting || r.sleutel);
    if (slugs.has(slug)) {
      throw new Error(
        `twee regelingen leveren de routesleutel '${slug}': ${slugs.get(slug)} en ${r.sleutel}`
      );
    }
    slugs.set(slug, r.sleutel);

    const feiten = [];
    feiten.push(`${r.naam} is een regeling van de bestuurslaag ${r.bestuurslaag}`);
    feiten.push(`stand van het loket op ${op}: ${oordeel.label} — ${oordeel.waarom}`);
    /* DE MEETNOOT VAN HET LOKET ZELF, EN NIET ALLEEN HET OORDEEL EROVER. De zin
       van `beoordeelRegeling()` hierboven is per opzet dezelfde vorm voor elke
       regeling — zij vergelijkt stand met datum — terwijl `loket.waarom` per
       regeling vastlegt WAT er is gelezen en wanneer. Dat is het gegeven dat
       deze pagina van de andere onderscheidt, en zonder die regel vertelt de
       pagina het oordeel zonder de meting. */
    if (r.loket?.waarom) feiten.push(`wat over dit loket is gelezen: ${r.loket.waarom}`);
    for (const b of r.bedragen || []) feiten.push(bedragTekst(b));
    if (r.budget) {
      const deel = [];
      if (r.budget.totaal !== null && r.budget.totaal !== undefined) {
        deel.push(`totaalbudget ${new Intl.NumberFormat('nl-NL').format(r.budget.totaal)} euro`);
      }
      /* NUL IS HIER EEN GEMETEN WAARDE EN GEEN LEEGTE: Flex-e draagt
         `nog_beschikbaar: 0` met de toelichting dat beide subcategorieën zijn
         overtekend. `null` is het andere geval en komt niet op de pagina. */
      if (r.budget.nog_beschikbaar !== null && r.budget.nog_beschikbaar !== undefined) {
        deel.push(`nog beschikbaar ${new Intl.NumberFormat('nl-NL').format(r.budget.nog_beschikbaar)} euro`);
      }
      if (r.budget.stand_per) deel.push(`stand per ${r.budget.stand_per}`);
      if (deel.length) feiten.push(`budget: ${deel.join(', ')}`);
      if (r.budget.toelichting) feiten.push(r.budget.toelichting);
    }
    /* DE DOELGROEP IN ONZE WOORDEN, MET DE GROND ERBIJ. `doelgroep.grond` zegt
       per regeling waar de omschrijving vandaan komt en waarom zij geen citaat
       is — `RECHTEN.rvo_subsidies` scopeert het gebruiksrecht op de bedragen en
       niet op de paginatekst. Die grond hoort bij de omschrijving te staan en
       niet in een bestand dat de lezer niet ziet. */
    if (r.doelgroep?.tekst) {
      feiten.push(`doelgroep in onze woorden: ${r.doelgroep.tekst}`
        + `${r.doelgroep.grond ? ` (vastgesteld: ${r.doelgroep.grond})` : ''}`);
    }
    if (r.bedragen_elders) {
      feiten.push(`de bedragen per eenheid van deze regeling staan in ${r.bedragen_elders} en niet in het regelingenregister`);
    }

    const waarschuwingen = [GEEN_TOEZEGGING];
    if (oordeel.actueel !== true) {
      waarschuwingen.push(
        `De stand van dit loket is op ${op} niet vast te stellen: ${oordeel.waarom}`
      );
    }
    for (const n of r.niet_gemeten || []) waarschuwingen.push(n);
    if (r.wijziging_aangekondigd) {
      waarschuwingen.push(`De bron kondigt een wijziging aan: ${r.wijziging_aangekondigd}`);
    }

    const post = maatregelpostVan('subsidieregeling', reg, r);

    const entiteit = {
      familie: 'subsidieregeling',
      sleutel: slug,
      registersleutel: r.sleutel,
      label: r.naam,
      kortLabel: r.afkorting || r.naam,
      entiteit: FAMILIES.subsidieregeling.entiteit,
      subjectmodule: FAMILIES.subsidieregeling.subjectmodule,
      registerrij: SUBSIDIE_REGISTERRIJ[r.sleutel] ?? null,
      geografie: {
        niveau: r.bestuurslaag === 'RIJK' ? 'land' : 'geen',
        naam: r.bestuurslaag === 'RIJK' ? 'Nederland' : null,
        plaats: null,
      },
      /* HET PRODUCT IS WAT HET REGISTER ALS MAATREGEL NOEMT, EN NIETS ANDERS.
         Hier stond `product: []` met als grond dat het regelingenregister geen
         veld droeg dat een regeling aan een maatregel koppelt. Dat is op
         5 december 2026 verholpen aan de REGISTERKANT: het blok
         `_relevante_oplossingen` in data/subsidies/regelingen.json noemt per
         regeling de maatregel, met een grond die de gemeten bronzin citeert.
         Drie van de zeven houden een LEGE lijst, met de reden erbij — bij EIA
         is de bron drie keer opgevraagd en noemt zij geen enkel bedrijfsmiddel.
         Een lege lijst levert hier dus nog steeds geen link op, en dat is het
         antwoord van de bron en geen vergissing van deze functie. */
      product: post.product,
      maatregelen_onbekend: post.onbekend,
      bestuurslaag: r.bestuurslaag,
      loketstand: r.loket?.stand || LOKETSTAND.NIET_GEMETEN,
      regelingstand: oordeel.stand,
      regelingstand_actueel: oordeel.actueel,
      korte_omschrijving: r.korte_omschrijving || null,
      aantal_bedragen: (r.bedragen || []).length,
      aantal_niet_gemeten: (r.niet_gemeten || []).length,
      /* DE WAARDEN DIE DEZE REGELING VAN DE ANDERE ONDERSCHEIDEN, en daarom
         staan zij als eigen veld op de entiteit in plaats van alleen in de
         feitenlijst: `tekstSubsidieregeling()` in kandidaten.mjs bouwt zijn
         titel, kop en beschrijving eruit op. Dat is de les van de
         netbeheerderfamilie — een vaste staart maakt zeven jassen om één tekst
         en de uniciteitspoort weigert er dan zes. */
      loket_van: r.loket?.open_van || null,
      loket_tot: r.loket?.open_tot || null,
      bedrag_eerste: (r.bedragen || []).length
        ? { wat: r.bedragen[0].wat, waarde: bedragWaarde(r.bedragen[0]) }
        : null,
      budget_totaal: r.budget?.totaal ?? null,
      budget_nog_beschikbaar: r.budget?.nog_beschikbaar ?? null,
      budget_stand_per: r.budget?.stand_per || null,
      feiten,
      bronnen: [
        r.bron?.url
          ? {
            naam: r.bron.naam,
            url: r.bron.url,
            opgehaald: r.bron.opgehaald,
            http_status: r.bron.http_status,
          }
          : null,
        ...(r.aanvullende_bronnen || []).map((b) => ({
          naam: b.naam, url: b.url, opgehaald: b.opgehaald, http_status: b.http_status ?? null,
        })),
      ].filter(Boolean),
      waarschuwingen,
    };

    /* DE POORT VAN HET REGISTER, OVER DE UITKOMST. De docstring van
       `scanSubsidiegaranties()` zegt het zelf: draai dit over het register ÉN
       over elke uitkomst. Een bevinding hier is geen reden om de patronen te
       verzachten maar om de zin te herschrijven; dezelfde keuze staat in
       module-wetgeving.mjs bij poort W1. */
    const toezeggingen = scanSubsidiegaranties(
      { feiten: entiteit.feiten, waarschuwingen: entiteit.waarschuwingen },
      `subsidieregeling:${slug}`
    );
    if (toezeggingen.length) {
      throw new Error(
        `de samengestelde entiteit '${slug}' doet een subsidietoezegging: `
        + toezeggingen.map((t) => `${t.code} op ${t.pad} ("${t.tekst}") — ${t.waarom}`).join('; ')
      );
    }

    uit.push(entiteit);
  }

  return { entiteiten: uit, overgeslagen };
}

/** De subsidieregelingen als entiteiten. Zie `bouwSubsidieregelingen()`. */
export function subsidieregelingen(opties = {}) {
  return bouwSubsidieregelingen(opties).entiteiten;
}

/**
 * De regelingen die GEEN entiteit zijn geworden, met de reden per stuk.
 *
 * DIT IS EEN EIGEN FUNCTIE EN GEEN EXTRA EIGENSCHAP OP DE LIJST HIERBOVEN. Een
 * veld op een array overleeft geen `.map()`, geen spread en geen `JSON.stringify`
 * van de lijst; de lezer ziet dan een lege overslaanlijst en concludeert dat er
 * niets is overgeslagen. Dat is de stille nul die §2 verbiedt.
 */
export function overgeslagenSubsidieregelingen(opties = {}) {
  return bouwSubsidieregelingen(opties).overgeslagen;
}

/* ============================================================================
   ALLES BIJ ELKAAR
   ========================================================================== */

export const FAMILIEBOUWERS = Object.freeze({
  netbeheerder: () => netbeheerders(),
  transportvorm: () => transportvormen(),
  verplichting: () => verplichtingen(),
  gemeente: (o) => gemeenten(o),
  gemeente_product: (o) => gemeenteProducten(o),
  bedrijventerrein: (o) => bedrijventerreinen(o),
  initiatief: (o) => initiatieven(o),
  netbeheerder_gemeente: (o) => netbeheerderGemeenten(o),
  provincie: (o) => provincies(o),
  woonplaats: (o) => woonplaatsen(o),
  vastgoedtype: (o) => vastgoedtypen(o),
  subsidieregeling: (o) => subsidieregelingen(o),
});

/* ============================================================================
   HET PLAFOND VAN HET REGISTER — WAAROM DE TELLING VAN §24 STAAT WAAR ZIJ STAAT
   ----------------------------------------------------------------------------
   §24 streeft naar 30 tot 50 inhoudelijk sterke kandidaten "wanneer de gegevens
   dit toelaten" en verbiedt in de regel erna om aantallen te forceren. Die twee
   zinnen samen vragen om een GEMETEN plafond en niet om een getal: hoeveel
   onderwerpen laat het entiteitregister vandaag toe, en welke daarvan kan deze
   engine bereiken?

   Deze functie rekent dat uit over het register zelf. Zij telt niets dat niet
   in een bestand staat: een rij heet 'met familie' zodra een van de families of
   een van de drie sleuteltabellen (transportvorm, verplichting,
   subsidieregeling) haar naam noemt, en anders 'zonder familie' — met de
   klasse en het advies erbij, zodat een lezer kan zien welke post de volgende
   is.

   HIER STAAT MET OPZET GEEN VERWACHTE UITKOMST IN EEN GETAL. Een toets die
   'dertien' vastpint, wordt rood door juist de reparatie die hij moest bewaken:
   een familie erbij hoort dat getal te verlagen. `test/registerplafond.test.mjs`
   toetst daarom de REGEL — elke positieve rij staat in precies één van de twee
   lijsten — en niet de lengte ervan.
   ========================================================================== */
export function registerplafond(pad = ENTITEITREGISTERPAD) {
  const rijen = entiteitregister(pad).adviezen || [];
  const genoemd = new Set();
  for (const f of Object.values(FAMILIES)) if (f.registerrij) genoemd.add(f.registerrij);
  for (const tabel of [TRANSPORTVORM_REGISTERRIJ, VERPLICHTING_REGISTERRIJ, SUBSIDIE_REGISTERRIJ]) {
    for (const v of Object.values(tabel)) if (v) genoemd.add(v);
  }

  const positief = rijen.filter((r) => r.advies === ADVIES.BOUWEN || r.advies === ADVIES.PROEF);
  const beschrijf = (r) => ({
    naam: r.naam, advies: r.advies, klasse: r.klasse || null,
    zoekvraag: r.zoekvraag_oordeel || null, commercieel: r.commercieel || null,
  });

  return {
    rijen_totaal: rijen.length,
    positief_totaal: positief.length,
    met_familie: positief.filter((r) => genoemd.has(r.naam)).map(beschrijf),
    zonder_familie: positief.filter((r) => !genoemd.has(r.naam)).map(beschrijf),
    /* Rijen die een familie noemt maar die in het register niet bestaan. Dit
       hoort leeg te zijn; een naam die hier opduikt is een tikfout in een
       sleuteltabel, en die levert stil ADVIES.ONGEMETEN op in plaats van een
       fout. */
    genoemd_maar_niet_in_register: [...genoemd]
      .filter((n) => !rijen.some((r) => r.naam === n)).sort(),
    /* PROEF betekent: bouw er precies ÉÉN. Een positieve rij op PROEF kan dus
       nooit meer dan één pagina opleveren, hoeveel entiteiten haar familie ook
       heeft. Dat is het harde deel van het plafond en het staat hier als
       getal omdat het uit het register volgt en niet uit een keuze. */
    proefrijen: positief.filter((r) => r.advies === ADVIES.PROEF).length,
    bouwrijen: positief.filter((r) => r.advies === ADVIES.BOUWEN).length,
  };
}

/** Alleen de positieve registerrijen zonder familie, als namen. */
export function rijenZonderFamilie(pad = ENTITEITREGISTERPAD) {
  return registerplafond(pad).zonder_familie.map((r) => r.naam);
}

/**
 * Alle entiteiten, met hun advies uit het register erbij.
 *
 * @param {object} [opties]
 * @param {string[]} [opties.families] welke families; standaard alle elf.
 * @param {object} [opties.steekproef] per familie `{ max }`.
 * @param {string} [opties.profielenmap] de map met de gebiedsprofielen. DIT
 *        ARGUMENT IS DE NAAD UIT eindrapport.md:503: een module die zijn bron
 *        zonder pad leest, kan een bronversie uit een andere opslag nooit
 *        bereiken, en een toets kan er geen eigen profiel naast zetten.
 */
export function alleEntiteiten({
  families = Object.keys(FAMILIEBOUWERS),
  steekproef = {},
  profielenmap = GEBIEDSPROFIELENMAP,
} = {}) {
  const uit = [];
  for (const f of families) {
    const bouwer = FAMILIEBOUWERS[f];
    if (!bouwer) throw new Error(`onbekende familie '${f}'`);
    for (const e of bouwer({ profielenmap, ...(steekproef[f] || {}) })) {
      /* `adviesbesluit` REIST MEE OMDAT P1 ANDERS EEN BESLUIT ALS METING
         RAPPORTEERT. Die poort geeft zijn uitkomst terug onder de sleutel
         `meting`, en met een directiebesluit is `advies` niet meer de meting
         maar wat er geldt. De meting staat in `adviesrij` en het besluit
         hier; P1 noemt beide. Zonder dit veld zou het besluitverslag van een
         kandidaat zeggen "de meting zegt BOUWEN" terwijl de meting AFWIJZEN
         zegt — precies het soort stille onwaarheid waar dit register tegen is. */
      const { advies, rij, besluit } = adviesVoor(e.registerrij);
      uit.push({ ...e, advies, adviesrij: rij, adviesbesluit: besluit });
    }
  }
  return uit;
}
