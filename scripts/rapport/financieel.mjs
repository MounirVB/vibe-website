/* ============================================================================
   REPORT ENGINE — FINANCIELE CALCULATIEMODULE (FIN-01, FIN-02)
   ----------------------------------------------------------------------------
   DEZE MODULE BEVAT GEEN ENKEL BEDRAG. Elke prijs komt uit
   `data/prijzen/prijsstaffels.json`. Dat is geen stijlkeuze maar de eis: de
   directie levert voorlopig geen prijzen, en wanneer zij dat doet moet de
   module aangaan door CONFIGURATIE — vier velden per post: status GOEDGEKEURD,
   waarde (of staffel), geldig_van en goedgekeurd_door. Geen nieuwe code.

   WAAROM DIT DE GEVOELIGSTE MODULE IS. Elke andere module die iets niet weet,
   laat een regel leeg. Een financiele module die iets niet weet en tóch een
   getal afdrukt, zet een bedrag onder de naam van Vibe Energy waar een klant
   op gaat rekenen. Daarom is de grondregel hier strenger dan elders:

     ZONDER GOEDGEKEURDE PRIJS IS ER GEEN BEDRAG IN HET OBJECT.

   Niet nul, niet een bandbreedte, niet een veld met null erin — de sleutels
   `bedrag`, `onder` en `boven` BESTAAN dan niet. Een renderer die ze opzoekt,
   vindt niets; hij kan ze dus ook niet per ongeluk als nul afdrukken.
   `bewaakPubliekeUitkomst()` handhaaft dat op het teruggegeven object zelf.

   DE VIJF HARDE REGELS, elk met een negatieve test in test/financieel.test.mjs

     1. zonder GOEDGEKEURDE prijs is toonbaar false en draagt het object geen
        bedrag;
     2. een VERLOPEN prijs telt als niet goedgekeurd. Hetzelfde geldt voor een
        prijs die op de gevraagde datum nog niet gold, en voor een post die
        GOEDGEKEURD heet maar geen goedkeurder noemt — een goedkeuring zonder
        naam is geen goedkeuring;
     3. een post met zichtbaarheid INTERN komt nooit in een publieke uitkomst.
        Niet als bedrag, niet als tussenresultaat, niet in een rekenstap, en
        niet als SLEUTELNAAM: `prijsVoor()` echoot in publieke modus zelfs de
        gevraagde sleutel niet terug. `bereken()` leest geen enkele `waarde`
        van een interne post, en de test bewijst dat met een register dat gooit
        zodra die waarde wordt aangeraakt;
     4. een SYNTHETISCHE prijs werkt alleen met `testcontext: true`, en dan
        draagt de uitkomst een markering die met `defineProperty` is
        vastgezet: hem verwijderen of overschrijven gooit;
     5. een terugverdientijd zonder verbruiksgegevens bestaat niet. Dat is geen
        tekortkoming maar de juiste uitkomst: zonder verbruik is niet bekend
        welk deel van de opwek de klant zelf gebruikt, en dat deel bepaalt de
        waarde van elke kWh.

   WAT DEZE MODULE NIET DOET. Zij kent geen inflatie, geen rente, geen
   degradatie, geen fiscale regelingen (EIA, KIA, vpb) en geen restwaarde. Een
   terugverdientijd hier is een eenvoudige deling: netto-investering gedeeld
   door de jaarlijkse besparing van het eerste jaar. Dat staat ook in
   `grondslag` van de uitkomst, zodat niemand haar voor een netto contante
   waarde aanziet.

   KOPPELVLAK MET DE LICENTIEPOORT — OPEN PUNT VOOR DE INTEGRATIE.
   `licentiepoort.mjs` keurt elke bron af die niet in `RECHTEN` staat (L1). De
   rekenstappen van deze module dragen twee soorten bron:
     - de eigen prijsstaffel. Die is bewust verwoord als "eigen berekening van
       Vibe Energy op basis van ..." en valt daarmee onder het bestaande
       `_eigen`-patroon van BRONSLEUTEL;
     - RVO/SPRILA. Die is EXTERN en staat NIET in RECHTEN. Een subsidiebedrag
       in een rapport laat L1 dus vuren tot iemand `rvo_sprila` aan RECHTEN en
       een patroon aan BRONSLEUTEL toevoegt. Dat hoort in bronnen.mjs en
       licentiepoort.mjs, en die twee bestanden zijn niet van deze taak. Het is
       met opzet niet verdoezeld door de RVO-bron als eigen werk te verwoorden.
   ========================================================================== */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRIJSSTATUS, PRIJSZICHTBAARHEID, HERKOMSTKLASSE } from './contracten.mjs';
/* ONDER EEN ANDERE NAAM, en dat is geen smaak: dit bestand heeft op regel 473
   al een eigen `weigering(reg, status, waarom, extra)` over een geweigerde
   PRIJSPOST. Twee functies met dezelfde naam in één bestand laat `node --check`
   meteen omvallen, en dat is precies wat de statische poort hier vond. */
import { staatAan, weigering as vlagWeigering } from '../vlaggen.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..');
/* ══ HET PRIJSREGISTER STAAT NIET IN DE PUBLIEKE RELEASEBOOM ════════════════
   GEMETEN OP 8 DECEMBER 2026, op de echte productiedienst. De subsidiemodule
   van rapport VB9LYjExjw66ZhingYd5WA kwam GEREED met de reden:

     "het prijsregister is niet te lezen op /app/data/prijzen/prijsstaffels.json:
      ENOENT: no such file or directory"

   En dat is GEEN ongelukje. `scripts/release/schonebranch.mjs` classificeert
   dit bestand onder §45 als "Vertrouwelijke prijsconfiguratie" en laat het met
   opzet buiten de schone releaseboom — de repository is publiek. Nagemeten:
   `git ls-tree -r release/productie-20261207 | grep data/prijzen/` geeft nul
   treffers, terwijl het bestand in de ontwikkelboom wél door git wordt
   gevolgd.

   DE SPANNING IS ECHT EN DE OPLOSSING IS NIET "HET BESTAND TOCH MEESTUREN".
   §8 van de dertiende opdracht verbiedt uitdrukkelijk het verzwakken van
   bronrechten en productiebeveiliging, en een prijsregister in een publieke
   repository is precies dat. De juiste plek voor zo'n bestand is de
   CONFIGURATIE van de dienst, niet de broncode.

   `RAPPORT_PRIJSPAD` is daarom bijgekomen. Hij laat de dienst naar een pad op
   zijn eigen volume wijzen (de API-dienst draagt er al een op
   /data/rapporten). Zonder die variabele gedraagt deze laag zich precies zoals
   voorheen, dus een omgeving die haar niet kent verandert niet stil — zij
   houdt alleen het gebrek, en de module zegt met zoveel woorden welk pad zij
   niet kon lezen.

   WAT HIERMEE NIET IS OPGELOST: het bestand moet nog op dat volume KOMEN. Dat
   is een handeling buiten deze repository en staat als open post in
   data/uitvoering/uitvoeringslijst.json. */
export const PRIJSPAD = process.env.RAPPORT_PRIJSPAD
  || join(WORTEL, 'data', 'prijzen', 'prijsstaffels.json');

/** De zes uitkomsten die een financiele module teruggeeft, in rapportvolgorde. */
export const UITKOMSTSLEUTELS = [
  'investeringsindicatie', 'opbrengstwaarde', 'exploitatiekosten',
  'besparing', 'terugverdientijd', 'subsidiebedrag',
];

export const MARKERING_SYNTHETISCH =
  'SYNTHETISCHE PRIJZEN — deze bedragen komen uit een testregister en zijn geen prijzen van Vibe Energy. Niet in een klantdocument.';
export const MARKERING_VERTROUWELIJK =
  'VERTROUWELIJK — interne inkoopprijs en marge. Niet in een klantdocument, een API-respons of een frontendbundel.';

/* De negen velden die elke post MOET hebben. Een post die er een mist, is geen
   halve prijs maar een kapot register, en dat hoort bij het laden te knallen en
   niet tijdens het opmaken van een klantrapport. */
const VERPLICHTE_VELDEN = [
  'sleutel', 'omschrijving', 'eenheid', 'zichtbaarheid', 'status',
  'versie', 'geldig_van', 'geldig_tot', 'waarde', 'goedgekeurd_door',
];

/* Statussen waarbij een post een versie MOET dragen. Een ontbrekende prijs
   heeft geen versie — er is niets om te versioneren. Een prijs die wel een
   bedrag draagt zonder versie is niet herleidbaar, en dan is een historisch
   rapport niet te verantwoorden. */
const STATUS_MET_VERSIE = [PRIJSSTATUS.GOEDGEKEURD, PRIJSSTATUS.CONCEPT, PRIJSSTATUS.SYNTHETISCH, PRIJSSTATUS.VERLOPEN];

/* ------------------------------------------------------------------ datums
   ISO-datums vergelijken wij als TEKST. Dat werkt alleen op `JJJJ-MM-DD`, en
   een andere vorm vergelijkt stil verkeerd: '29-11-2026' is lexicografisch
   groter dan '2026-12-18', dus zo'n datum zou elke prijs als VERLOPEN laten
   lezen — een storing die als beleid aankomt. Daarom weigeren wij de vorm
   hardop in plaats van hem te interpreteren. */
const DATUMVORM = /^\d{4}-\d{2}-\d{2}$/;

export function vandaag() {
  return new Date().toISOString().slice(0, 10);
}

function eisDatum(d, waar) {
  if (typeof d !== 'string' || !DATUMVORM.test(d)) {
    throw new TypeError(`${waar}: '${d}' is geen datum in de vorm JJJJ-MM-DD`);
  }
  const t = Date.parse(`${d}T00:00:00Z`);
  if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== d) {
    throw new TypeError(`${waar}: '${d}' bestaat niet als datum`);
  }
  return d;
}

/* --------------------------------------------------------------- het register */

/**
 * Leest en valideert het prijsregister.
 * @param {string} [pad]  afwijkend pad; zonder opgaaf `data/prijzen/prijsstaffels.json`
 */
export function laadPrijzen(pad = PRIJSPAD) {
  let ruw;
  try {
    ruw = readFileSync(pad, 'utf8');
  } catch (e) {
    throw new Error(`het prijsregister is niet te lezen op ${pad}: ${e.message}`);
  }
  let reg;
  try {
    reg = JSON.parse(ruw);
  } catch (e) {
    throw new Error(`het prijsregister op ${pad} is geen geldige JSON: ${e.message}`);
  }
  return valideerRegister(reg, pad);
}

/**
 * Toetst de vorm van een register en gooit bij de eerste fout.
 *
 * Dit gebeurt bij het LADEN en niet bij het gebruiken, want een register is
 * configuratie: wie er een prijs in zet, moet onmiddellijk horen dat de post
 * niet aangaat. De alternatieve plek — een weigering tijdens het opmaken van
 * een rapport — ziet eruit als "er is geen prijs" terwijl er een tikfout staat.
 */
export function valideerRegister(reg, waar = 'het prijsregister') {
  if (!reg || typeof reg !== 'object' || Array.isArray(reg)) {
    throw new Error(`${waar}: de wortel is geen object`);
  }
  if (typeof reg.versie !== 'string' || !reg.versie.trim()) {
    throw new Error(`${waar}: 'versie' ontbreekt. Zonder registerversie is een uitkomst niet te verantwoorden`);
  }
  if (!Array.isArray(reg.posten)) throw new Error(`${waar}: 'posten' is geen lijst`);

  const gezien = new Set();
  for (const post of reg.posten) {
    if (!post || typeof post !== 'object') throw new Error(`${waar}: een post is geen object`);
    for (const veld of VERPLICHTE_VELDEN) {
      if (!(veld in post)) throw new Error(`${waar}: post '${post.sleutel}' mist het veld '${veld}'`);
    }
    if (typeof post.sleutel !== 'string' || !post.sleutel.trim()) {
      throw new Error(`${waar}: een post heeft geen bruikbare sleutel`);
    }
    if (gezien.has(post.sleutel)) {
      /* Twee posten met dezelfde sleutel: `find()` pakt de eerste en de tweede
         verdwijnt stil. Dat is precies het geval waarin iemand een prijs
         bijwerkt door hem eronder te plakken en denkt dat het gelukt is. */
      throw new Error(`${waar}: sleutel '${post.sleutel}' komt twee keer voor`);
    }
    gezien.add(post.sleutel);

    if (!Object.values(PRIJSSTATUS).includes(post.status)) {
      throw new Error(`${waar}: post '${post.sleutel}' heeft status '${post.status}', die niet in PRIJSSTATUS staat`);
    }
    if (!Object.values(PRIJSZICHTBAARHEID).includes(post.zichtbaarheid)) {
      throw new Error(`${waar}: post '${post.sleutel}' heeft zichtbaarheid '${post.zichtbaarheid}', die niet in PRIJSZICHTBAARHEID staat`);
    }
    for (const veld of ['geldig_van', 'geldig_tot']) {
      if (post[veld] !== null) eisDatum(post[veld], `${waar}: post '${post.sleutel}' veld ${veld}`);
    }
    if (post.geldig_van && post.geldig_tot && post.geldig_tot < post.geldig_van) {
      throw new Error(`${waar}: post '${post.sleutel}' loopt af (${post.geldig_tot}) voordat hij begint (${post.geldig_van})`);
    }

    const heeftStaffel = post.staffel !== undefined && post.staffel !== null;
    if (heeftStaffel) valideerStaffel(post, waar);
    if (heeftStaffel && post.waarde !== null) {
      /* OF een waarde OF een staffel. Met beide is niet te zeggen welke geldt,
         en de keuze zou dan in code vallen in plaats van in configuratie. */
      throw new Error(`${waar}: post '${post.sleutel}' heeft zowel 'waarde' als 'staffel'`);
    }

    const draagtBedrag = [PRIJSSTATUS.GOEDGEKEURD, PRIJSSTATUS.CONCEPT, PRIJSSTATUS.SYNTHETISCH].includes(post.status);
    if (draagtBedrag && !heeftStaffel && typeof post.waarde !== 'number') {
      throw new Error(`${waar}: post '${post.sleutel}' staat op ${post.status} maar draagt geen waarde en geen staffel`);
    }
    if (STATUS_MET_VERSIE.includes(post.status) && (typeof post.versie !== 'string' || !post.versie.trim())) {
      throw new Error(`${waar}: post '${post.sleutel}' staat op ${post.status} maar noemt geen versie`);
    }
    if (post.status === PRIJSSTATUS.GOEDGEKEURD && !post.geldig_van) {
      throw new Error(`${waar}: post '${post.sleutel}' is goedgekeurd maar noemt geen geldig_van`);
    }
    if (post.status === PRIJSSTATUS.ONTBREEKT && (post.waarde !== null || heeftStaffel)) {
      /* Een post die ONTBREEKT heet en toch een bedrag draagt, is de
         gevaarlijkste vorm van dit bestand: iemand zet een prijs klaar, laat de
         status staan, en een latere wijziging van één statusveld zet een
         ongecontroleerd bedrag live. */
      throw new Error(`${waar}: post '${post.sleutel}' staat op ONTBREEKT maar draagt wél een waarde`);
    }
  }
  return reg;
}

function valideerStaffel(post, waar) {
  if (!Array.isArray(post.staffel) || post.staffel.length === 0) {
    throw new Error(`${waar}: post '${post.sleutel}' heeft een staffel die geen gevulde lijst is`);
  }
  let vorigeTot = -Infinity;
  for (const band of post.staffel) {
    if (!band || typeof band !== 'object') throw new Error(`${waar}: post '${post.sleutel}' heeft een band die geen object is`);
    if (typeof band.van !== 'number' || typeof band.waarde !== 'number') {
      throw new Error(`${waar}: post '${post.sleutel}' heeft een band zonder numerieke 'van' of 'waarde'`);
    }
    if (band.tot !== null && typeof band.tot !== 'number') {
      throw new Error(`${waar}: post '${post.sleutel}' heeft een band met een niet-numerieke 'tot'`);
    }
    if (band.tot !== null && band.tot <= band.van) {
      throw new Error(`${waar}: post '${post.sleutel}' heeft een band waarvan 'tot' niet boven 'van' ligt`);
    }
    if (band.van < vorigeTot) {
      /* Overlappende of ongeordende banden: `find()` pakt de eerste die past en
         de bedoeling van de tweede verdwijnt stil. Een staffel is alleen een
         staffel als de banden oplopen en elkaar niet raken. */
      throw new Error(`${waar}: post '${post.sleutel}' heeft banden die overlappen of niet oplopen bij van=${band.van}`);
    }
    vorigeTot = band.tot === null ? Infinity : band.tot;
  }
}

function zoekPost(reg, sleutel) {
  /* Geen index en geen cache. Het register heeft tientallen posten, en een
     cache die naast een gewijzigd register blijft staan is een bron van
     onverklaarbare uitkomsten in precies de module waar dat het duurst is. */
  return (reg.posten || []).find((p) => p.sleutel === sleutel) || null;
}

/** De sleutels van alle posten met zichtbaarheid INTERN. */
export function internePosten(reg) {
  return (reg?.posten || [])
    .filter((p) => p.zichtbaarheid === PRIJSZICHTBAARHEID.INTERN)
    .map((p) => p.sleutel);
}

/* ------------------------------------------------------------------ prijsVoor */

function bandVoor(staffel, hoeveelheid) {
  for (const b of staffel) {
    const boven = b.tot === null ? Infinity : b.tot;
    if (hoeveelheid >= b.van && hoeveelheid < boven) return b;
  }
  return null;
}

function staffelbereik(staffel) {
  return staffel.map((b) => `${b.van}–${b.tot === null ? 'open' : b.tot}`).join(', ');
}

function onbruikbaar(reg, status, waarom, extra = {}) {
  return {
    bruikbaar: false, status, waarom, prijsversie: reg?.versie ?? null, ...extra,
  };
}

/**
 * Zoekt één prijs op en zegt of hij bruikbaar is.
 *
 * @param {string} sleutel
 * @param {object} [opties]
 * @param {string} [opties.op]           peildatum, JJJJ-MM-DD; zonder opgaaf vandaag
 * @param {object} [opties.register]     een al geladen register
 * @param {number} [opties.hoeveelheid]  verplicht bij een staffelpost. De
 *        aanroepers geven hem ook mee bij een post die vandaag GEEN staffel
 *        heeft; daardoor kan de directie een vaste prijs later tot staffel
 *        maken door uitsluitend het register te wijzigen.
 * @param {boolean} [opties.intern]      alleen een interne berekening zet dit
 * @param {boolean} [opties.testcontext] alleen een test zet dit
 * @returns {object} `bruikbaar: false` ⇒ er is GEEN `waarde` in het object
 */
export function prijsVoor(sleutel, {
  op = vandaag(), register = null, hoeveelheid = null, intern = false, testcontext = false,
} = {}) {
  const reg = register || laadPrijzen();
  eisDatum(op, 'prijsVoor(op)');

  /* ========================================================================
     DE VLAG `financiele_berekeningen` — §57, ONDERDEEL ZES
     ------------------------------------------------------------------------
     HIER, OMDAT DIT DE ENIGE PRIJSOPVRAGING IS. `mandje().vraag()` gaat
     erlangs en dus ook `bereken()`, `berekenIntern()`, de businesscase en de
     offerteregels: gemeten met een grep op `prijsVoor(` over deze laag staat
     er precies één aanroep buiten de export zelf, namelijk die in `mandje()`.
     Eén poort, zes afnemers.

     DE WEIGERING GEBRUIKT `onbruikbaar()` EN NIET IETS NIEUWS, en dat is de
     hele reden dat deze vlag hier zit en niet in `bereken()`. Een onbruikbare
     prijs is een stand die deze laag overal al verwerkt: `weigerOmPrijzen()`
     noemt de ontbrekende posten, elke uitkomst komt op `toonbaar: false`, en
     `bereken()` schrijft dan zijn eigen regel — "Er staat geen bedrag in deze
     rapportage". De rapportage verschijnt dus zonder bedragen in plaats van
     met bedragen uit een laag die uit hoorde te staan. Een eigen weg in
     `bereken()` zou een tweede, zwakkere terugval opleveren, en de
     lekcontrole op de uitgang (`bewaakPubliekeUitkomst()`) overslaan.

     DE STATUS IS `ONTBREEKT`. Dat is wat de laag voor "er is geen prijs"
     gebruikt, en een uitgezette rekenlaag levert geen prijs. `CONCEPT` zou
     zeggen dat er een prijs is die nog niet is vrijgegeven, en dat is iets
     anders.
     ==================================================================== */
  if (!staatAan('financiele_berekeningen')) {
    return onbruikbaar(reg, PRIJSSTATUS.ONTBREEKT, vlagWeigering('financiele_berekeningen'), {
      vlag_uit: 'financiele_berekeningen',
    });
  }

  const post = zoekPost(reg, sleutel);

  if (!post) {
    return onbruikbaar(reg, PRIJSSTATUS.ONTBREEKT,
      `er is geen prijspost met sleutel '${sleutel}' in ${reg.versie}`, { sleutel });
  }

  /* REGEL 3. Een interne post bestaat in een publieke berekening niet, en het
     antwoord noemt de sleutel dan ook niet. Dat is geen geheimzinnigheid maar
     hygiene: wie dit antwoord per ongeluk in een rapportobject hangt, hangt er
     geen interne postnaam in die later in een klantdocument opduikt. De
     aanroeper weet zelf welke sleutel hij vroeg. */
  if (post.zichtbaarheid === PRIJSZICHTBAARHEID.INTERN && !intern) {
    return {
      bruikbaar: false,
      status: PRIJSSTATUS.ONTBREEKT,
      intern_geweigerd: true,
      prijsversie: reg.versie,
      waarom: 'de gevraagde prijspost is intern; in een publieke berekening bestaat hij niet',
    };
  }

  const basis = {
    sleutel: post.sleutel,
    omschrijving: post.omschrijving,
    eenheid: post.eenheid,
    zichtbaarheid: post.zichtbaarheid,
    versie: post.versie,
    prijsversie: reg.versie,
    groep: post.groep || null,
  };

  if (post.status === PRIJSSTATUS.ONTBREEKT) {
    return onbruikbaar(reg, PRIJSSTATUS.ONTBREEKT,
      post.waarom || 'voor deze post is geen prijs vastgelegd', basis);
  }
  if (post.status === PRIJSSTATUS.CONCEPT) {
    return onbruikbaar(reg, PRIJSSTATUS.CONCEPT,
      'deze prijs is een concept en nog niet vrijgegeven voor een klantdocument', basis);
  }
  if (post.status === PRIJSSTATUS.VERLOPEN) {
    return onbruikbaar(reg, PRIJSSTATUS.VERLOPEN,
      `deze prijs is in het register als verlopen gemarkeerd (gold tot ${post.geldig_tot || 'onbekend'})`, basis);
  }
  if (post.status === PRIJSSTATUS.SYNTHETISCH && !testcontext) {
    /* REGEL 4. Een synthetische prijs is een testgegeven. Hij gaat alleen mee
       wanneer de aanroeper er EXPLICIET om vraagt; de afwezigheid van die vlag
       is geen reden om hem "voor het gemak" toch te gebruiken. */
    return onbruikbaar(reg, PRIJSSTATUS.SYNTHETISCH,
      'dit is een synthetische prijs; die is uitsluitend bruikbaar wanneer expliciet om een testcontext is gevraagd', basis);
  }

  /* REGEL 2. Geldigheid staat los van de status: een post die GOEDGEKEURD heet
     maar buiten zijn venster wordt opgevraagd, is niet goedgekeurd VOOR DIE
     DATUM. Beide richtingen tellen — een prijs van volgend jaar is vandaag
     net zo onbruikbaar als een prijs van vorig jaar. */
  if (post.geldig_van && op < post.geldig_van) {
    return onbruikbaar(reg, PRIJSSTATUS.ONTBREEKT,
      `deze prijs geldt pas vanaf ${post.geldig_van}; op ${op} was er geen vastgestelde prijs`, basis);
  }
  if (post.geldig_tot && op > post.geldig_tot) {
    return onbruikbaar(reg, PRIJSSTATUS.VERLOPEN,
      `deze prijs gold tot en met ${post.geldig_tot} en is op ${op} verlopen`, basis);
  }

  /* Een goedkeuring zonder naam is geen goedkeuring. Zonder deze regel gaat een
     prijs live door één statusveld te wijzigen, zonder dat iemand ervoor staat. */
  if (post.status === PRIJSSTATUS.GOEDGEKEURD
      && (typeof post.goedgekeurd_door !== 'string' || !post.goedgekeurd_door.trim())) {
    return onbruikbaar(reg, PRIJSSTATUS.CONCEPT,
      'deze post staat op GOEDGEKEURD maar noemt geen goedkeurder; een goedkeuring zonder naam is geen goedkeuring', basis);
  }

  let waarde = post.waarde;
  let band = null;
  if (post.staffel) {
    if (typeof hoeveelheid !== 'number' || !Number.isFinite(hoeveelheid)) {
      return onbruikbaar(reg, PRIJSSTATUS.ONTBREEKT,
        `deze post is een staffel op ${post.staffelbasis || 'een hoeveelheid'}; zonder die hoeveelheid is er geen bedrag`, basis);
    }
    band = bandVoor(post.staffel, hoeveelheid);
    if (!band) {
      /* BUITEN DE STAFFEL IS IETS ANDERS DAN GEEN PRIJS. Een DC-laadstation van
         10 kW valt onder de SPRILA-ondergrens van 20 kW: dat is een echte
         uitsluiting en geen gat in het register. De aanroeper moet die twee
         kunnen onderscheiden, anders weigert hij de hele subsidie omdat er één
         te klein station bij staat. */
      return onbruikbaar(reg, PRIJSSTATUS.ONTBREEKT,
        `${hoeveelheid} valt buiten elke staffelband van deze post (banden: ${staffelbereik(post.staffel)})`,
        { ...basis, buiten_staffel: true, banden: staffelbereik(post.staffel) });
    }
    waarde = band.waarde;
  }

  if (typeof waarde !== 'number' || !Number.isFinite(waarde)) {
    /* Een gevalideerd register komt hier niet. Een register dat in het geheugen
       is opgebouwd zonder `valideerRegister()` wél, en dan zou `null` als 0
       doorrekenen: een investering van nul euro in een klantrapport. Liever
       luid weigeren dan een gratis installatie beloven. */
    return onbruikbaar(reg, PRIJSSTATUS.ONTBREEKT,
      'deze post is vrijgegeven maar draagt geen bruikbaar bedrag', basis);
  }
  if (waarde < 0) {
    /* Een negatief tarief zou een investering in een uitkering veranderen. */
    return onbruikbaar(reg, PRIJSSTATUS.ONTBREEKT,
      `deze post draagt een negatief bedrag (${waarde}); dat kan geen prijs zijn`, basis);
  }

  return {
    ...basis,
    bruikbaar: true,
    status: post.status,
    waarde,
    band: band ? { van: band.van, tot: band.tot } : null,
    geldig_van: post.geldig_van,
    geldig_tot: post.geldig_tot,
    goedgekeurd_door: post.goedgekeurd_door,
    synthetisch: post.status === PRIJSSTATUS.SYNTHETISCH,
    bron: bronregel(reg, post),
  };
}

/**
 * De bronregel zoals die in een rekenstap komt.
 *
 * Een eigen prijsstaffel is EIGEN WERK en wordt zo verwoord; een extern
 * gemeten subsidiebedrag is van de bron en wordt met naam genoemd. Dat verschil
 * is niet cosmetisch: de licentiepoort leest deze tekst.
 */
function bronregel(reg, post) {
  /* Een post mag zijn eigen bronregel dragen. Dat is er voor het geval dat
     later een tarief uit een externe bron komt: dan is het aanpassen van de
     bronvermelding óók configuratie en geen codewijziging. */
  if (typeof post.bron === 'string' && post.bron.trim()) return post.bron;
  const groep = reg.groepen?.[post.groep];
  if (groep?.bron && post.groep !== 'intern' && /rvo|cbs|kadaster|pdok|jrc/i.test(groep.bron)) {
    return groep.bron;
  }
  return `eigen berekening van Vibe Energy op basis van de goedgekeurde prijsstaffel ${post.versie || reg.versie}`;
}

/* -------------------------------------------------------- uitkomsten bouwen */

function weigering(reg, status, waarom, extra = {}) {
  const u = {
    toonbaar: false, status, waarom,
    prijsversie: reg?.versie ?? null,
    herkomst: HERKOMSTKLASSE.BEREKEND,
    ...extra,
  };
  for (const veld of ['bedrag', 'onder', 'boven']) {
    if (veld in u) {
      throw new Error(`weigering() kreeg '${veld}' mee; een niet-toonbare uitkomst draagt geen bedrag`);
    }
  }
  return u;
}

function afgerond(n, decimalen) {
  const f = 10 ** decimalen;
  return Math.round(n * f) / f;
}

/**
 * Een toonbare uitkomst. Bij een bandbreedte komen `onder` en `boven` erin en
 * GEEN `bedrag`: anders drukt een renderer die alleen `bedrag` kent de
 * ondergrens af als was het de uitkomst, en dat is te gunstig of te somber
 * zonder dat de lezer het ziet.
 */
function uitkomst(reg, { onder, boven, status, eenheid, decimalen = 0, stappen = [], posten = [], voorbehoud = null, grondslag = null, synthetisch = false, perOnderwerp = null }) {
  const o = afgerond(onder, decimalen);
  const b = afgerond(boven, decimalen);
  const u = {
    toonbaar: true,
    status,
    prijsversie: reg.versie,
    herkomst: HERKOMSTKLASSE.BEREKEND,
    eenheid,
  };
  if (o === b) u.bedrag = o;
  else { u.onder = o; u.boven = b; }
  if (stappen.length) u.stappen = stappen;
  if (posten.length) u.posten = posten;
  if (perOnderwerp && Object.keys(perOnderwerp).length) u.per_onderwerp = perOnderwerp;
  if (voorbehoud) u.voorbehoud = voorbehoud;
  if (grondslag) u.grondslag = grondslag;
  if (synthetisch) stempel(u, 'markering', MARKERING_SYNTHETISCH);
  return u;
}

/* Een markering die niet stil weg te halen is. `configurable: false` maakt
   `delete` en herschrijven een TypeError in een module (altijd strict mode).
   Een kopie via spread verliest die onwisbaarheid wel, maar niet de WAARDE —
   en `controleerLek()` vindt hem daar alsnog. */
function stempel(obj, veld, waarde) {
  Object.defineProperty(obj, veld, { value: waarde, enumerable: true, writable: false, configurable: false });
  return obj;
}

/** Het interval van een toonbare uitkomst, als [onder, boven]. */
function interval(u) {
  if ('bedrag' in u) return [u.bedrag, u.bedrag];
  return [u.onder, u.boven];
}

const nl = (n, d = 0) => Number(n).toLocaleString('nl-NL', { minimumFractionDigits: d, maximumFractionDigits: d });
const euro = (n, d = 0) => `€ ${nl(n, d)}`;

function stap(wat, waarde, eenheid, bron, { decimalen = 0, nadruk = false } = {}) {
  return {
    wat,
    waarde: afgerond(waarde, decimalen),
    eenheid,
    getal: eenheid === 'euro' ? euro(waarde, decimalen) : `${nl(waarde, decimalen)} ${eenheid}`,
    bron,
    ...(nadruk ? { nadruk: true } : {}),
  };
}

/* Een verzameling opgevraagde prijzen, zodat een component in één keer kan
   zeggen WELKE posten ontbreken in plaats van alleen de eerste. Een directie
   die hoort "er ontbreekt een prijs" levert één prijs; een directie die hoort
   welke vier er ontbreken, levert er vier. */
function mandje(reg, op, testcontext, intern = false) {
  const opgevraagd = [];
  return {
    vraag(sleutel, hoeveelheid = null) {
      const p = prijsVoor(sleutel, { register: reg, op, hoeveelheid, testcontext, intern });
      opgevraagd.push(p);
      return p;
    },
    /* BUITEN DE STAFFEL IS GEEN ONTBREKENDE PRIJS. Gemeten in de eigen test:
       één DC-laadstation van 10 kW — onder de SPRILA-ondergrens van 20 kW —
       liet het hele subsidiebedrag weigeren, inclusief de vier AC-stations die
       er wél recht op geven. Een uitsluiting van één onderdeel mag de rest van
       de aanvraag niet meesleuren; zij hoort in het voorbehoud. */
    ontbrekend() { return opgevraagd.filter((p) => !p.bruikbaar && !p.buiten_staffel); },
    gebruikt() { return opgevraagd.filter((p) => p.bruikbaar); },
    synthetisch() { return opgevraagd.some((p) => p.bruikbaar && p.synthetisch); },
  };
}

/** De status waarmee een component weigert, en de reden per ontbrekende post. */
function weigerOmPrijzen(reg, m, kop) {
  const mis = m.ontbrekend();
  /* EEN SYNTHETISCHE PRIJS IS GEEN PRIJS. Stond hier de status SYNTHETISCH van
     de geweigerde post, dan draagt een niet-toonbare PUBLIEKE uitkomst het
     woord SYNTHETISCH — en dan vuurt controleerLek() op een object waarin
     niets synthetisch is gebruikt. Vanuit de publieke kant is de eerlijke
     status ONTBREEKT; de reden staat voluit in `waarom`. */
  const eerste = mis[0]?.status || PRIJSSTATUS.ONTBREEKT;
  const status = eerste === PRIJSSTATUS.SYNTHETISCH ? PRIJSSTATUS.ONTBREEKT : eerste;
  const redenen = mis.map((p) => `${p.sleutel ? `${p.sleutel}: ` : ''}${p.waarom}`);
  return weigering(reg, status, `${kop} ${redenen.join('; ')}.`, {
    ontbrekende_posten: [...new Set(mis.map((p) => p.sleutel).filter(Boolean))],
  });
}

/* ------------------------------------------------------ 1 · investeringsindicatie */

function getalOfNul(x) {
  return typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : 0;
}

/* ============================================================================
   HOEVEEL STATIONS — en waarom dit geen `|| 1` is
   ----------------------------------------------------------------------------
   Op twee plekken stond `getalOfNul(d?.aantal) || 1`. `getalOfNul` geeft 0
   terug voor een expliciete `0` én voor een negatief getal, en `0 || 1` is 1.
   Dus:

       dc: [{ vermogen_kw: 150, aantal: 0 }]   → ÉÉN station van 150 kW
       dc: [{ vermogen_kw: 150, aantal: -2 }]  → ÉÉN station van 150 kW

   Gemeten door een onafhankelijke review op 3 december 2026: dat zette
   € 135.000 voor een niet-besteld snellaadstation in de investeringsindicatie,
   en vroeg er ook SPRILA-subsidie over aan.

   HET ONDERSCHEID DAT ONTBRAK is tussen AFWEZIG en NUL. Een `dc`-regel zonder
   `aantal` betekent "één station" — dat is een redelijke standaard en de reden
   dat de `|| 1` er ooit kwam. Een `aantal: 0` betekent "geen", en dat is een
   uitspraak van de aanvrager die niet mag worden overruled. Een negatief
   getal is ongeldige invoer en wordt ook geen 1: stil een station erbij
   verzinnen is erger dan een regel overslaan.

   `GEMETEN_NUL` tegenover `ONTBREKEND` is in dit project al de regel voor
   brongegevens (zie `WAARDESOORT` in capaciteit/model.mjs); hier gold hij nog
   niet.
   ========================================================================== */
function aantalStations(d) {
  if (d?.aantal === undefined || d?.aantal === null) return 1;  // afwezig = één
  return getalOfNul(d.aantal);                                   // 0 blijft 0
}

/* ============================================================================
   DE INVESTERING PER §8-ONDERWERP — HET BEDRAG BESTOND EN WAS NIET BEREIKBAAR
   ----------------------------------------------------------------------------
   §8 niveau 3 noemt twintig onderwerpen en vraagt per onderwerp dimensionering
   ÉN waardering. `investeringsindicatie()` rekent de vier installatiedelen al
   afzonderlijk uit — elke `stap()` hieronder draagt zijn eigen bedrag — maar
   gaf alleen het TOTAAL terug als getal. `onderwerpdekking()` in
   businesscase.mjs kon daardoor voor PV, batterij, Laadpleinontwerp en EMS
   niets anders melden dan GEDIMENSIONEERD: er stond een maat en geen bedrag,
   terwijl het bedrag een regel eerder was uitgerekend.

   GEMETEN op 5 december 2026 met een volledige businesscase plus laadplan
   (4 AC-duopalen, 2 × AC 43 kW, 1 × DC 150 kW): `zonder_waardering` stond op
   negen van de twintig, en vier van die negen waren deze vier.

   DIT IS GEEN NIEUWE REKENLAAG EN GEEN NIEUWE PRIJS. De posten, de staffels en
   de bedragen zijn exact dezelfde; er komt uitsluitend een SLEUTEL bij waaronder
   het al berekende bedrag te vinden is. Een tweede berekening naast deze zou de
   fout zijn die §1 verbiedt.

   DE SLEUTELS ZIJN DE ONDERWERPNAMEN VAN §8 en niet die van `ONTSLUIT`, omdat
   dit de kaart IS van post naar §8-onderwerp. `test/businesscase.test.mjs`
   toetst dat elke sleutel hier een onderwerp uit `ONDERWERPEN_NIVEAU3` is;
   zonder die poort kan hier een naam staan die aan de andere kant nooit wordt
   opgezocht, en dan is dit veld een belofte en geen koppeling.
   ========================================================================== */
export const ONDERWERP_PER_INSTALLATIEDEEL = Object.freeze({
  pv: 'PV-dimensionering',
  batterij: 'Batterijdimensionering',
  laden: 'Laadpleinontwerp',
  ems: 'EMS-functionaliteit',
});

function investeringsindicatie(reg, invoer, op, testcontext) {
  const m = mandje(reg, op, testcontext);
  const stappen = [];
  /* Per installatiedeel het bedrag dat hieronder wordt opgeteld. Een deel dat
     niet is opgegeven komt er NIET in met een nul: nul euro investering en
     "niet opgegeven" zijn twee verschillende uitspraken, en de eerste leest als
     een gemeten bedrag. */
  const perDeel = {};
  const boek = (deel, bedrag) => {
    perDeel[deel] = (perDeel[deel] || 0) + bedrag;
  };
  let onder = 0;
  let boven = 0;

  const kwp = getalOfNul(invoer.pv?.kwp);
  const kwpBoven = Math.max(kwp, getalOfNul(invoer.pv?.kwp_boven));
  const kwh = getalOfNul(invoer.batterij?.kwh);
  const acStations = telAcStations(invoer.laden);
  const dcKw = (Array.isArray(invoer.laden?.dc) ? invoer.laden.dc : [])
    .reduce((s, d) => s + getalOfNul(d?.vermogen_kw) * aantalStations(d), 0);
  const ems = invoer.ems === true;

  if (!kwp && !kwh && !acStations && !dcKw && !ems) {
    return weigering(reg, PRIJSSTATUS.ONTBREEKT,
      'er is geen installatie opgegeven, dus er is niets om een investering van te indiceren.');
  }

  if (kwp) {
    const p = m.vraag('pv_investering_per_kwp', kwp);
    /* De staffelband hangt aan het VERMOGEN. Bij een bandbreedte in kWp kan de
       bovengrens in een andere band vallen dan de ondergrens; die vragen wij
       dan apart op in plaats van de onderste band door te rekenen. */
    const pBoven = kwpBoven !== kwp ? m.vraag('pv_investering_per_kwp', kwpBoven) : p;
    if (p.bruikbaar && pBoven.bruikbaar) {
      onder += kwp * p.waarde;
      boven += kwpBoven * pBoven.waarde;
      boek('pv', kwp * p.waarde);
      stappen.push(stap(`Zonnestroom, ${nl(kwp, 1)} kWp bij ${euro(p.waarde)} per kWp`, kwp * p.waarde, 'euro', p.bron));
    }
  }
  if (kwh) {
    const p = m.vraag('batterij_investering_per_kwh', kwh);
    if (p.bruikbaar) {
      onder += kwh * p.waarde;
      boven += kwh * p.waarde;
      boek('batterij', kwh * p.waarde);
      stappen.push(stap(`Batterijopslag, ${nl(kwh)} kWh bij ${euro(p.waarde)} per kWh`, kwh * p.waarde, 'euro', p.bron));
    }
  }
  if (acStations) {
    const p = m.vraag('laadstation_ac_investering_per_stuk', acStations);
    if (p.bruikbaar) {
      onder += acStations * p.waarde;
      boven += acStations * p.waarde;
      boek('laden', acStations * p.waarde);
      stappen.push(stap(`${nl(acStations)} AC-laadstations bij ${euro(p.waarde)} per station`, acStations * p.waarde, 'euro', p.bron));
    }
  }
  if (dcKw) {
    const p = m.vraag('laadstation_dc_investering_per_kw', dcKw);
    if (p.bruikbaar) {
      onder += dcKw * p.waarde;
      boven += dcKw * p.waarde;
      boek('laden', dcKw * p.waarde);
      stappen.push(stap(`DC-laden, ${nl(dcKw)} kW bij ${euro(p.waarde)} per kW`, dcKw * p.waarde, 'euro', p.bron));
    }
  }
  if (ems) {
    const p = m.vraag('ems_investering_per_locatie');
    if (p.bruikbaar) {
      onder += p.waarde;
      boven += p.waarde;
      boek('ems', p.waarde);
      stappen.push(stap('Energiemanagement, per locatie', p.waarde, 'euro', p.bron));
    }
  }

  if (m.ontbrekend().length) {
    /* EEN HALVE INVESTERING IS GEEN INVESTERING. Zou de module de bekende delen
       optellen en de rest weglaten, dan staat er een te laag totaal zonder dat
       de lezer ziet dat er iets mist — en dat is de ene fout die een klant
       rechtstreeks geld kost. */
    return weigerOmPrijzen(reg, m, 'Er is geen investeringsindicatie omdat niet alle benodigde prijzen zijn vastgesteld —');
  }

  /* DE KAART WORDT HIER GELEGD EN NIET AAN DE ANDERE KANT GERADEN. `perDeel`
     draagt de sleutels van de installatiedelen; `ONDERWERP_PER_INSTALLATIEDEEL`
     zet ze om naar de onderwerpnaam van §8. Zou de lezer die omzetting doen,
     dan staan er twee kaarten en loopt er één achter. */
  const perOnderwerp = {};
  for (const [deel, bedrag] of Object.entries(perDeel)) {
    const onderwerp = ONDERWERP_PER_INSTALLATIEDEEL[deel];
    if (!onderwerp) continue;
    perOnderwerp[onderwerp] = afgerond(bedrag, 0);
  }

  return uitkomst(reg, {
    onder, boven, status: statusVan(m), eenheid: 'euro', stappen,
    posten: m.gebruikt().map((p) => p.sleutel),
    synthetisch: m.synthetisch(),
    perOnderwerp,
    grondslag: 'Een indicatie op basis van de vastgestelde prijsstaffel, exclusief btw en exclusief werk dat pas na een opname op locatie bekend is: kabeltracé, dakconstructie, meterkast en eventuele verzwaring.',
  });
}

function telAcStations(laden) {
  if (!laden) return 0;
  /* Een DUOPAAL is EEN station met twee laadpunten, geen twee stations. Het
     register houdt die vier soorten daarom apart; hier tellen wij stations. */
  return getalOfNul(laden.ac_11kw_enkel) + getalOfNul(laden.ac_11kw_duo)
    + getalOfNul(laden.ac_43kw_enkel) + getalOfNul(laden.ac_43kw_duo);
}

function statusVan(m) {
  return m.synthetisch() ? PRIJSSTATUS.SYNTHETISCH : PRIJSSTATUS.GOEDGEKEURD;
}

/* ------------------------------------------------------------ 2 · opbrengstwaarde */

function opbrengstwaarde(reg, invoer, op, testcontext) {
  const kwh = getalOfNul(invoer.pv?.kwh_per_jaar);
  const kwhBoven = Math.max(kwh, getalOfNul(invoer.pv?.kwh_per_jaar_boven));
  if (!kwh) {
    return weigering(reg, PRIJSSTATUS.ONTBREEKT,
      'er is geen jaaropbrengst opgegeven, dus er is geen opbrengst om een waarde aan te hangen.');
  }

  const deel = eigengebruiksdeel(invoer);
  if (deel === null) {
    /* REGEL 5, de wortel ervan. Een kWh die de klant zelf gebruikt is het
       afnametarief waard; een kWh die het net op gaat het teruglevertarief —
       in 2026 een verschil van een factor drie of meer. Zonder verbruik is dat
       deel onbekend, en dan is de opbrengstwaarde geen onzekere schatting maar
       een onbekende. Wij vullen hem niet met een vuistregel. */
    return weigering(reg, PRIJSSTATUS.ONTBREEKT,
      'zonder verbruiksgegevens is niet bekend welk deel van de opwek u zelf gebruikt. Dat deel bepaalt de waarde van elke kWh — eigen gebruik is het afnametarief waard, teruglevering het teruglevertarief — dus zonder verbruik is er geen opbrengstwaarde.');
  }

  const m = mandje(reg, op, testcontext);
  const afname = m.vraag('elektriciteitstarief_afname_per_kwh');
  const teruglever = m.vraag('teruglevertarief_per_kwh');
  if (m.ontbrekend().length) {
    return weigerOmPrijzen(reg, m, 'Er is geen opbrengstwaarde omdat de tarieven niet zijn vastgesteld —');
  }

  const waardePerKwh = deel * afname.waarde + (1 - deel) * teruglever.waarde;
  return uitkomst(reg, {
    onder: kwh * waardePerKwh,
    boven: kwhBoven * waardePerKwh,
    status: statusVan(m), eenheid: 'euro per jaar',
    stappen: [
      stap('Verwachte jaaropbrengst', kwh, 'kWh per jaar', 'berekend uit de stappen in de dakmodule'),
      stap(`Eigen gebruik, ${nl(deel * 100)} % van de opwek bij ${euro(afname.waarde, 2)} per kWh`, kwh * deel * afname.waarde, 'euro', afname.bron),
      stap(`Teruglevering, ${nl((1 - deel) * 100)} % bij ${euro(teruglever.waarde, 2)} per kWh`, kwh * (1 - deel) * teruglever.waarde, 'euro', teruglever.bron),
      stap('Opbrengstwaarde per jaar', kwh * waardePerKwh, 'euro', 'berekend uit de stappen hierboven', { nadruk: true }),
    ],
    posten: m.gebruikt().map((p) => p.sleutel),
    synthetisch: m.synthetisch(),
    grondslag: 'De waarde van het eerste jaar, bij de tarieven van vandaag. Geen inflatie, geen prijsindexatie en geen degradatie van de panelen.',
  });
}

/**
 * Het deel van de opwek dat de klant zelf gebruikt, als getal tussen 0 en 1.
 * `null` betekent: niet vast te stellen, en dat is geen 0.
 */
function eigengebruiksdeel(invoer) {
  const d = invoer.verbruik?.eigengebruiksdeel;
  if (d === null || d === undefined) return null;
  if (typeof d !== 'number' || !Number.isFinite(d) || d < 0 || d > 1) {
    /* Dit is een fout bij de aanroeper, niet een ontbrekend gegeven. Stil
       weigeren zou als "wij weten het niet" aankomen terwijl er 85 is
       meegegeven waar 0,85 was bedoeld — en dan rekent niemand het na. */
    throw new TypeError(`verbruik.eigengebruiksdeel moet een getal tussen 0 en 1 zijn, niet '${d}'`);
  }
  return d;
}

/* --------------------------------------------------------- 3 · exploitatiekosten */

function exploitatiekosten(reg, invoer, op, testcontext, inv) {
  const kwp = getalOfNul(invoer.pv?.kwp);
  const ems = invoer.ems === true;
  if (!kwp && !ems) {
    /* Deze module kent twee exploitatieposten: onderhoud van een
       zonnestroominstallatie en monitoring per locatie. Een batterij of een
       laadplein heeft ook exploitatiekosten, maar daar is geen post voor — en
       die bedenken wij hier niet. */
    return weigering(reg, PRIJSSTATUS.ONTBREEKT,
      'er zijn exploitatieposten voor zonnestroom (onderhoud) en voor energiemanagement (monitoring); geen van beide is opgegeven.');
  }

  const m = mandje(reg, op, testcontext);
  const stappen = [];
  let onder = 0;
  let boven = 0;

  if (kwp) {
    const p = m.vraag('onderhoud_pv_per_kwp_per_jaar', kwp);
    if (p.bruikbaar) {
      onder += kwp * p.waarde;
      boven += kwp * p.waarde;
      stappen.push(stap(`Onderhoud en inspectie, ${nl(kwp, 1)} kWp bij ${euro(p.waarde, 2)} per kWp per jaar`, kwp * p.waarde, 'euro', p.bron));
    }
  }
  if (ems) {
    const p = m.vraag('monitoring_per_locatie_per_jaar');
    if (p.bruikbaar) {
      onder += p.waarde;
      boven += p.waarde;
      stappen.push(stap('Monitoring en energiemanagement per jaar', p.waarde, 'euro', p.bron));
    }
  }

  /* De verzekering hangt aan de INVESTERING, en die kan zelf niet-toonbaar
     zijn. Dan is de verzekeringspost niet "nul" maar onbekend, en de hele
     exploitatie-uitkomst wordt te laag. Dus weigeren, met de investering als
     genoemde oorzaak. */
  const pVerz = m.vraag('verzekering_deel_van_investering_per_jaar');
  if (pVerz.bruikbaar) {
    if (!inv?.toonbaar) {
      return weigering(reg, PRIJSSTATUS.ONTBREEKT,
        'de verzekering is een deel van de investering, en er is geen investeringsindicatie. Een exploitatiebedrag zonder verzekering zou te laag zijn.');
    }
    const [iOnder, iBoven] = interval(inv);
    onder += iOnder * pVerz.waarde;
    boven += iBoven * pVerz.waarde;
    stappen.push(stap(`Verzekering, ${nl(pVerz.waarde * 100, 2)} % van de investering per jaar`, iOnder * pVerz.waarde, 'euro', pVerz.bron));
  }

  if (m.ontbrekend().length) {
    return weigerOmPrijzen(reg, m, 'Er zijn geen exploitatiekosten omdat niet alle benodigde prijzen zijn vastgesteld —');
  }

  return uitkomst(reg, {
    onder, boven, status: statusVan(m), eenheid: 'euro per jaar', stappen,
    posten: m.gebruikt().map((p) => p.sleutel),
    synthetisch: m.synthetisch(),
    grondslag: 'De jaarlijkse kosten van het eerste jaar. Vervanging van een omvormer halverwege de levensduur zit hier niet in.',
  });
}

/* ---------------------------------------------------------------- 4 · besparing */

function besparing(reg, opbrengst, exploitatie) {
  if (!opbrengst.toonbaar) {
    return weigering(reg, opbrengst.status,
      `er is geen besparing zonder opbrengstwaarde: ${opbrengst.waarom}`);
  }
  if (!exploitatie.toonbaar) {
    return weigering(reg, exploitatie.status,
      `er is geen besparing zonder exploitatiekosten: ${exploitatie.waarom}`);
  }
  const [oOnder, oBoven] = interval(opbrengst);
  const [eOnder, eBoven] = interval(exploitatie);
  /* INTERVALREKENEN, en in de juiste richting. De ondergrens van de besparing
     is de laagste opbrengst minus de HOOGSTE kosten; wie beide ondergrenzen op
     elkaar aftrekt, krijgt een te gunstige ondergrens. */
  const onder = oOnder - eBoven;
  const boven = oBoven - eOnder;
  const synth = opbrengst.status === PRIJSSTATUS.SYNTHETISCH || exploitatie.status === PRIJSSTATUS.SYNTHETISCH;
  return uitkomst(reg, {
    onder, boven,
    status: synth ? PRIJSSTATUS.SYNTHETISCH : PRIJSSTATUS.GOEDGEKEURD,
    eenheid: 'euro per jaar',
    stappen: [
      stap('Opbrengstwaarde per jaar', oOnder, 'euro', 'berekend uit de opbrengstwaarde'),
      stap('Exploitatiekosten per jaar', eBoven, 'euro', 'berekend uit de exploitatiekosten'),
      stap('Besparing per jaar', onder, 'euro', 'berekend uit de stappen hierboven', { nadruk: true }),
    ],
    synthetisch: synth,
    grondslag: 'Opbrengstwaarde minus exploitatiekosten, eerste jaar.',
  });
}

/* --------------------------------------------------------- 5 · terugverdientijd */

function terugverdientijd(reg, invoer, inv, besp, subsidie) {
  /* REGEL 5, EXPLICIET EN ALS EERSTE. De keten hieronder zou ook zonder deze
     controle weigeren — de opbrengstwaarde struikelt al over het ontbrekende
     verbruik — maar dan staat er in `waarom` een klacht over tarieven terwijl
     de werkelijke oorzaak het verbruik is. De lezer moet weten WAT hij moet
     aanleveren, niet welke post intern ontbrak. */
  if (eigengebruiksdeel(invoer) === null) {
    return weigering(reg, PRIJSSTATUS.ONTBREEKT,
      'een terugverdientijd zonder verbruiksgegevens bestaat niet. Met een recente jaarnota of kwartierdata is hij in één keer te berekenen; zonder die gegevens zou elk getal hier een aanname zijn.',
      { nodig: ['verbruik.kwh_per_jaar', 'verbruik.eigengebruiksdeel'] });
  }
  if (!inv.toonbaar) {
    return weigering(reg, inv.status, `er is geen terugverdientijd zonder investeringsindicatie: ${inv.waarom}`);
  }
  if (!besp.toonbaar) {
    return weigering(reg, besp.status, `er is geen terugverdientijd zonder jaarlijkse besparing: ${besp.waarom}`);
  }

  const [iOnder, iBoven] = interval(inv);
  const [sOnder, sBoven] = subsidie.toonbaar ? interval(subsidie) : [0, 0];
  const [bOnder, bBoven] = interval(besp);
  if (bOnder <= 0) {
    /* Geen weigering om een ontbrekende prijs, maar een ECHTE uitkomst: bij
       deze prijzen en dit verbruik verdient de opstelling zich niet terug. Dat
       hoort een lezer te horen, dus het staat in `waarom` en niet in stilte. */
    return weigering(reg, besp.status,
      `bij deze prijzen is de jaarlijkse besparing niet positief (${euro(bOnder)} per jaar), en dan bestaat er geen terugverdientijd.`);
  }

  const nettoOnder = Math.max(0, iOnder - sBoven);
  const nettoBoven = Math.max(0, iBoven - sOnder);
  const synth = inv.status === PRIJSSTATUS.SYNTHETISCH || besp.status === PRIJSSTATUS.SYNTHETISCH;
  return uitkomst(reg, {
    onder: nettoOnder / bBoven,
    boven: nettoBoven / bOnder,
    decimalen: 1,
    status: synth ? PRIJSSTATUS.SYNTHETISCH : PRIJSSTATUS.GOEDGEKEURD,
    eenheid: 'jaar',
    stappen: [
      stap('Investering', iOnder, 'euro', 'berekend uit de investeringsindicatie'),
      ...(subsidie.toonbaar ? [stap('Af: subsidie', sBoven, 'euro', 'berekend uit het subsidiebedrag')] : []),
      stap('Besparing per jaar', bBoven, 'euro', 'berekend uit de besparing'),
      stap('Terugverdientijd', nettoOnder / bBoven, 'jaar', 'berekend uit de stappen hierboven', { decimalen: 1, nadruk: true }),
    ],
    synthetisch: synth,
    grondslag: 'Netto-investering gedeeld door de besparing van het eerste jaar. Geen rente, geen inflatie, geen degradatie, geen fiscale regelingen en geen restwaarde — dit is een terugverdientijd, geen netto contante waarde.',
  });
}

/* ------------------------------------------------------------ 6 · subsidiebedrag
   SPRILA. De bedragen zijn openbaar en gemeten bij RVO; de twee rekenvallen uit
   de herverificatie staan in de structuur:

     1. een duopaal is EEN station met twee laadpunten. Daarom vier losse AC-
        posten in plaats van een vermenigvuldiging met het aantal laadpunten;
     2. bij DC telt het TOTALE stationvermogen, niet het maximum per laadpunt.
        Een station van 240 kW met twee punten van 120 kW valt in de band
        'vanaf 220 kW'. Daarom is `vermogen_kw` per STATION de staffelbasis. */

const BEDRIJFSGROOTTES = ['mkb', 'grootbedrijf'];

const AC_POSTEN = [
  ['ac_11kw_enkel', 'AC-laadstation vanaf 11 kW, één laadpunt'],
  ['ac_11kw_duo', 'AC-duopaal 2 × 11 kW (één station)'],
  ['ac_43kw_enkel', 'AC-laadstation vanaf 43 kW, één laadpunt'],
  ['ac_43kw_duo', 'AC-duopaal 2 × 43 kW (één station)'],
];

function subsidiebedrag(reg, invoer, op, testcontext) {
  const laden = invoer.laden || {};
  const batterijKwh = getalOfNul(invoer.batterij?.kwh);
  const dcStations = Array.isArray(laden.dc) ? laden.dc : [];
  const acAantallen = AC_POSTEN.map(([sleutel]) => [sleutel, getalOfNul(laden[sleutel])]);
  const ietsAangevraagd = acAantallen.some(([, n]) => n > 0) || dcStations.length > 0 || batterijKwh > 0;

  if (!ietsAangevraagd) {
    return weigering(reg, PRIJSSTATUS.ONTBREEKT,
      'SPRILA subsidieert laadinfrastructuur en batterijopslag. Er is geen van beide opgegeven, dus er is geen subsidiebedrag.');
  }

  const grootte = invoer.bedrijfsgrootte;
  if (grootte === null || grootte === undefined) {
    return weigering(reg, PRIJSSTATUS.ONTBREEKT,
      'het subsidiebedrag per laadstation verschilt tussen mkb en groot bedrijf — voor het mkb is het het dubbele. Zonder die opgaaf is er geen bedrag.',
      { nodig: ['bedrijfsgrootte'] });
  }
  if (!BEDRIJFSGROOTTES.includes(grootte)) {
    /* Een onbekende waarde is een fout bij de aanroeper. Stil weigeren zou als
       "u krijgt geen subsidie" aankomen, en dat is commercieel het duurste
       foute antwoord dat deze module kan geven. */
    throw new TypeError(`bedrijfsgrootte moet ${BEDRIJFSGROOTTES.join(' of ')} zijn, niet '${grootte}'`);
  }

  const m = mandje(reg, op, testcontext);
  const stappen = [];
  const uitgesloten = [];
  let totaal = 0;

  for (const [sleutel, label] of AC_POSTEN) {
    const n = getalOfNul(laden[sleutel]);
    if (!n) continue;
    const p = m.vraag(`sprila_${sleutel}_${grootte}`);
    if (!p.bruikbaar) continue;
    totaal += n * p.waarde;
    stappen.push(stap(`${nl(n)} × ${label} bij ${euro(p.waarde)}`, n * p.waarde, 'euro', p.bron));
  }

  for (const d of dcStations) {
    const vermogen = getalOfNul(d?.vermogen_kw);
    const n = aantalStations(d);
    if (!vermogen) continue;
    const p = m.vraag(`sprila_dc_per_station_${grootte}`, vermogen);
    if (p.buiten_staffel) {
      /* EEN ECHTE UITSLUITING, GEEN GAT. Dit station valt buiten de regeling;
         de rest van de aanvraag blijft staan en de lezer hoort waarom dit deel
         niet meetelt. */
      uitgesloten.push(`${nl(n)} × DC-station van ${nl(vermogen)} kW valt buiten de SPRILA-staffel (${p.banden} kW) en levert geen subsidie.`);
      continue;
    }
    if (!p.bruikbaar) continue;
    totaal += n * p.waarde;
    stappen.push(stap(`${nl(n)} × DC-station van ${nl(vermogen)} kW (band ${p.band.van}–${p.band.tot === null ? 'open' : p.band.tot} kW) bij ${euro(p.waarde)}`, n * p.waarde, 'euro', p.bron));
  }

  if (batterijKwh) {
    const pMax = m.vraag('sprila_batterij_max_kwh');
    const pKwh = m.vraag(`sprila_batterij_per_kwh_${grootte}`);
    if (pMax.bruikbaar && pKwh.bruikbaar) {
      /* DE BOVENGRENS AFTOPPEN EN DAT ZEGGEN. Zonder aftopping zou een
         batterij van 2.000 kWh het dubbele subsidiebedrag tonen van wat de
         regeling maximaal verstrekt. */
      const subsidiabel = Math.min(batterijKwh, pMax.waarde);
      totaal += subsidiabel * pKwh.waarde;
      stappen.push(stap(
        subsidiabel < batterijKwh
          ? `Batterij, ${nl(subsidiabel)} kWh subsidiabel van ${nl(batterijKwh)} kWh (bovengrens ${nl(pMax.waarde)} kWh) bij ${euro(pKwh.waarde)} per kWh`
          : `Batterij, ${nl(subsidiabel)} kWh bij ${euro(pKwh.waarde)} per kWh`,
        subsidiabel * pKwh.waarde, 'euro', pKwh.bron));
      if (subsidiabel < batterijKwh) {
        uitgesloten.push(`Boven ${nl(pMax.waarde)} kWh is batterijcapaciteit niet subsidiabel; ${nl(batterijKwh - subsidiabel)} kWh telt niet mee.`);
      }
    }
  }

  const pOndergrens = m.vraag('sprila_ondergrens_per_locatie');
  if (m.ontbrekend().length) {
    return weigerOmPrijzen(reg, m, 'Er is geen subsidiebedrag omdat de SPRILA-bedragen niet bruikbaar zijn —');
  }
  if (totaal <= 0) {
    return weigering(reg, PRIJSSTATUS.GOEDGEKEURD,
      `de opgegeven onderdelen leveren geen subsidie op. ${uitgesloten.join(' ') || ''}`.trim());
  }
  if (totaal < pOndergrens.waarde) {
    /* De ondergrens is geen afrondingsregel maar een harde uitsluiting: onder
       dit bedrag verstrekt RVO niets. Het berekende totaal noemen wij wél —
       dat is wat iemand moet weten om te besluiten een station toe te voegen. */
    return weigering(reg, PRIJSSTATUS.GOEDGEKEURD,
      `het berekende subsidiebedrag is ${euro(totaal)} en blijft onder de ondergrens van ${euro(pOndergrens.waarde)} per locatie. Onder die grens verstrekt RVO geen subsidie.${uitgesloten.length ? ` ${uitgesloten.join(' ')}` : ''}`);
  }

  stappen.push(stap('Subsidiebedrag', totaal, 'euro', 'berekend uit de stappen hierboven', { nadruk: true }));
  const groep = reg.groepen?.sprila || {};
  const voorbehoud = [
    ...(Array.isArray(groep.voorbehoud) ? groep.voorbehoud : groep.voorbehoud ? [groep.voorbehoud] : []),
    ...uitgesloten,
  ].join('\n');

  return uitkomst(reg, {
    onder: totaal, boven: totaal, status: statusVan(m), eenheid: 'euro', stappen,
    posten: m.gebruikt().map((p) => p.sleutel),
    synthetisch: m.synthetisch(),
    voorbehoud,
    grondslag: `SPRILA-bedragen zoals gemeten bij RVO op ${groep.gemeten_op || 'de in het register genoemde datum'}. Dit is het bedrag waarop de regeling recht geeft, niet een toekenning.`,
  });
}

/* ---------------------------------------------------------------- bereken() */

/**
 * De publieke financiele uitkomst. Raakt GEEN enkele interne prijspost.
 *
 * @param {object} invoer
 * @param {object} [invoer.pv]        `{ kwp, kwp_boven?, kwh_per_jaar, kwh_per_jaar_boven? }`
 * @param {object} [invoer.batterij]  `{ kwh }`
 * @param {object} [invoer.laden]     `{ ac_11kw_enkel, ac_11kw_duo, ac_43kw_enkel, ac_43kw_duo, dc: [{vermogen_kw, aantal}] }`
 * @param {boolean} [invoer.ems]
 * @param {object} [invoer.verbruik]  `{ kwh_per_jaar?, eigengebruiksdeel }` — zonder dit geen terugverdientijd
 * @param {string} [invoer.bedrijfsgrootte] `mkb` of `grootbedrijf`
 * @param {object} [opties]
 * @param {string} [opties.op]           peildatum
 * @param {object} [opties.register]
 * @param {boolean} [opties.testcontext] alleen een test zet dit; opent synthetische prijzen
 */
export function bereken(invoer = {}, { op = vandaag(), register = null, testcontext = false } = {}) {
  const reg = register || laadPrijzen();
  eisDatum(op, 'bereken(op)');

  const inv = investeringsindicatie(reg, invoer, op, testcontext);
  const sub = subsidiebedrag(reg, invoer, op, testcontext);
  const expl = exploitatiekosten(reg, invoer, op, testcontext, inv);
  const opbr = opbrengstwaarde(reg, invoer, op, testcontext);
  const besp = besparing(reg, opbr, expl);
  const tvt = terugverdientijd(reg, invoer, inv, besp, sub);

  const resultaat = {
    investeringsindicatie: inv,
    opbrengstwaarde: opbr,
    exploitatiekosten: expl,
    besparing: besp,
    terugverdientijd: tvt,
    subsidiebedrag: sub,
    op,
    prijsversie: reg.versie,
    herkomst: HERKOMSTKLASSE.BEREKEND,
  };

  const toonbaar = UITKOMSTSLEUTELS.filter((k) => resultaat[k].toonbaar);
  resultaat.toonbaar = toonbaar.length > 0;
  const synthetisch = toonbaar.some((k) => resultaat[k].status === PRIJSSTATUS.SYNTHETISCH);
  resultaat.status = !resultaat.toonbaar
    ? PRIJSSTATUS.ONTBREEKT
    : synthetisch ? PRIJSSTATUS.SYNTHETISCH : PRIJSSTATUS.GOEDGEKEURD;
  if (!resultaat.toonbaar) {
    resultaat.waarom =
      'Er staat geen bedrag in deze rapportage. De prijsstaffel van Vibe Energy is nog niet vastgesteld, '
      + 'en een investeringsbedrag verzinnen is het enige wat deze rapportage nergens doet. Zodra de '
      + 'staffel is vastgesteld, staat het bedrag hier met dezelfde herkomstregels als de rest.';
  }
  /* De markering staat op het WORTELOBJECT én op elke uitkomst die een
     synthetische prijs gebruikte. Op de wortel omdat een lezer er niet langs
     kan; per uitkomst omdat een module soms één blok overneemt. */
  if (synthetisch) stempel(resultaat, 'markering', MARKERING_SYNTHETISCH);

  /* REGEL 3, op de uitgang. De controles in `prijsVoor()` zitten aan de
     INGANG; deze sweep kijkt naar wat er werkelijk in het object staat. Twee
     keer hetzelfde afdwingen is hier geen overdaad: een lek is onomkeerbaar
     zodra het document bij een klant ligt. */
  bewaakPubliekeUitkomst(resultaat, { register: reg, synthetischToegestaan: testcontext });
  return resultaat;
}

/* ------------------------------------------------------------ berekenIntern()
   De interne tegenhanger. Aparte functie, en met opzet geen vlag op
   `bereken()`: zo bestaat er geen codepad waarin een publieke uitkomst en een
   interne kostprijs in hetzelfde object kunnen eindigen. */

export function berekenIntern(invoer = {}, { op = vandaag(), register = null, testcontext = false } = {}) {
  const reg = register || laadPrijzen();
  eisDatum(op, 'berekenIntern(op)');
  const m = mandje(reg, op, testcontext, true);

  const kwp = getalOfNul(invoer.pv?.kwp);
  const kwh = getalOfNul(invoer.batterij?.kwh);
  const acStations = telAcStations(invoer.laden);
  let kostprijs = 0;
  if (kwp) {
    const p = m.vraag('pv_inkoop_per_kwp', kwp);
    if (p.bruikbaar) kostprijs += kwp * p.waarde;
  }
  if (kwh) {
    const p = m.vraag('batterij_inkoop_per_kwh', kwh);
    if (p.bruikbaar) kostprijs += kwh * p.waarde;
  }
  if (acStations) {
    const p = m.vraag('laadstation_ac_inkoop_per_stuk', acStations);
    if (p.bruikbaar) kostprijs += acStations * p.waarde;
  }

  const resultaat = { op, prijsversie: reg.versie };
  if (!kwp && !kwh && !acStations) {
    resultaat.kostprijs = weigering(reg, PRIJSSTATUS.ONTBREEKT, 'er is geen installatie opgegeven.');
    resultaat.brutomarge = weigering(reg, PRIJSSTATUS.ONTBREEKT, 'zonder kostprijs is er geen marge.');
  } else if (m.ontbrekend().length) {
    resultaat.kostprijs = weigerOmPrijzen(reg, m, 'Er is geen kostprijs omdat de inkoopposten niet zijn vastgesteld —');
    resultaat.brutomarge = weigering(reg, PRIJSSTATUS.ONTBREEKT, 'zonder kostprijs is er geen marge.');
  } else {
    resultaat.kostprijs = uitkomst(reg, {
      onder: kostprijs, boven: kostprijs, status: statusVan(m), eenheid: 'euro',
      posten: m.gebruikt().map((p) => p.sleutel), synthetisch: m.synthetisch(),
    });
    const publiek = bereken(invoer, { op, register: reg, testcontext });
    resultaat.brutomarge = publiek.investeringsindicatie.toonbaar
      ? uitkomst(reg, {
        onder: interval(publiek.investeringsindicatie)[0] - kostprijs,
        boven: interval(publiek.investeringsindicatie)[1] - kostprijs,
        status: statusVan(m), eenheid: 'euro', synthetisch: m.synthetisch(),
      })
      : weigering(reg, publiek.investeringsindicatie.status,
        `er is geen marge zonder verkoopprijs: ${publiek.investeringsindicatie.waarom}`);
  }

  /* Twee markeringen, want twee lezers: `vertrouwelijk` voor `controleerLek()`
     en de tekst voor een mens die dit object in een logregel terugvindt. */
  stempel(resultaat, 'vertrouwelijk', true);
  stempel(resultaat, 'markering', MARKERING_VERTROUWELIJK);
  return resultaat;
}

/* ------------------------------------------------------------ controleerLek()
   FIN-02. De licentiepoort kan deze functie over een rapportobject, een
   API-respons of een gelezen frontendbundel halen.

   WAT HIJ VINDT
     - een interne postsleutel, als objectsleutel of IN een tekst;
     - `zichtbaarheid: 'INTERN'`, waar dan ook;
     - een veldnaam die een inkoopprijs of een marge aanduidt;
     - `vertrouwelijk: true` en de markering van `berekenIntern()`;
     - een synthetische prijs of markering in iets wat publiek is;
     - een object dat dieper nest dan de limiet. Dan meldt hij dat hij NIET
       alles heeft gezien, want een poort die stil stopt is geen poort.

   WAT HIJ NIET VINDT, en waarom dat hier staat in plaats van in een aanname:
   een LOS GETAL dat gelijk is aan een interne prijs. Zolang de interne posten
   leeg zijn, is er niets om tegen te matchen; zodra ze gevuld zijn, is matchen
   op getal onbetrouwbaar — 85 staat straks in elk rapport dat een kWh noemt.
   Wie een interne prijs doorrekent tot een getal zonder naam, komt hier dus
   langs. Dat is een gemeten grens van deze poort, geen vergeten geval.

   DE BARE WOORDEN 'marge' EN 'margin' STAAN NIET IN DE LIJST. Gemeten:
   `pdf.mjs` exporteert `A4_PT = { breedte, hoogte, marge }` — een
   paginamarge. Een poort die daarop vuurt, wordt binnen een week uitgezet, en
   een uitgezette poort vindt niets. Daarom alleen samenstellingen die
   ondubbelzinnig over geld gaan. */

const VERDACHTE_VELDNAMEN =
  /(^|_)(inkoop|inkoopprijs|inkoopkorting|kostprijs|brutomarge|nettomarge|winstmarge|kortingsruimte)(_|$)|(^|_)marge_(pct|procent|euro|bedrag)(_|$)|uurtarief_intern/i;

export function controleerLek(object, { register = null, maxDiepte = 24 } = {}) {
  const reg = register || laadPrijzen();
  const intern = internePosten(reg);
  const bevindingen = [];
  const gezien = new WeakSet();
  let knopen = 0;

  const meld = (code, waar, waarom, extra = {}) => {
    bevindingen.push({ code, ernst: 'BLOKKEREND', waar, waarom, ...extra });
  };

  const tekstCheck = (s, waar) => {
    for (const sleutel of intern) {
      if (s.includes(sleutel)) {
        meld('INTERNE_POST', waar, `de tekst noemt de interne prijspost '${sleutel}'`, { sleutel });
      }
    }
    if (s.includes(MARKERING_VERTROUWELIJK)) {
      meld('VERTROUWELIJK', waar, 'de tekst draagt de markering van een interne berekening');
    }
    if (s.includes(MARKERING_SYNTHETISCH)) {
      meld('SYNTHETISCH', waar, 'de tekst draagt de markering van een synthetische prijs');
    }
  };

  const loop = (node, waar, diepte) => {
    knopen += 1;
    if (diepte > maxDiepte) {
      meld('DIEPTE', waar, `de controle stopt op diepte ${maxDiepte}; dit object is niet volledig doorzocht`);
      return;
    }
    if (typeof node === 'string') { tekstCheck(node, waar); return; }
    if (!node || typeof node !== 'object') return;
    if (gezien.has(node)) return; // een cyclus is geen bevinding, maar wel een keer
    gezien.add(node);

    if (Array.isArray(node)) {
      node.forEach((kind, i) => loop(kind, `${waar}[${i}]`, diepte + 1));
      return;
    }

    for (const [sleutel, waarde] of Object.entries(node)) {
      const pad = `${waar}.${sleutel}`;
      if (intern.includes(sleutel)) {
        meld('INTERNE_POST', pad, `'${sleutel}' is een interne prijspost en hoort niet in een publiek artefact`, { sleutel });
      }
      if (VERDACHTE_VELDNAMEN.test(sleutel)) {
        meld('INTERNE_POST', pad, `de veldnaam '${sleutel}' duidt op een inkoopprijs of een marge`);
      }
      if (sleutel === 'zichtbaarheid' && waarde === PRIJSZICHTBAARHEID.INTERN) {
        meld('INTERNE_POST', pad, 'hier staat een prijspost met zichtbaarheid INTERN');
      }
      if (sleutel === 'vertrouwelijk' && waarde === true) {
        meld('VERTROUWELIJK', pad, 'dit object is als vertrouwelijk gemarkeerd door berekenIntern()');
      }
      if (sleutel === 'status' && waarde === PRIJSSTATUS.SYNTHETISCH) {
        meld('SYNTHETISCH', pad, 'hier staat een uitkomst die op een synthetische prijs rust');
      }
      if (sleutel === 'synthetisch' && waarde === true) {
        /* HET WORTELSTEMPEL IS GEEN PRIJS, en dat onderscheid ontbrak.

           `$.synthetisch` op de WORTEL van een rapport is de markering die
           zegt: dit document is een voorbeeld en is niet aan een klant
           uitgebracht. `engine.mjs` zet hem uit `aanvraag.synthetisch`. Dat is
           het TEGENDEEL van een lek — het is de waarschuwing zelf.

           GEMETEN GEVOLG van het ontbreken van dat onderscheid: de hele
           voorbeeldenset van veertien directierapportages werd geweigerd.
           `node scripts/rapport/cli.mjs --voorbeelden` gaf
           "EINDOORDEEL = FAIL (12 van 14)" met tweemaal F4 per rapport, beide
           wijzend naar `$.synthetisch`. Er was geen synthetische PRIJS in het
           spel — die rapportages dragen geen financiële module. Dit is sinds
           vóór deze ronde zo: geen van de drie betrokken bestanden is sinds
           1fcc9b1 gewijzigd.

           ELKE ANDERE PLEK BLIJFT GEWEIGERD. Een `synthetisch: true` op een
           prijspost, in een module, in een blok — dat is wél een lek, en de
           regel hieronder vuurt daar onverminderd. Het pad is de enige
           uitzondering, en hij is exact: `$.synthetisch` en niets anders. */
        if (pad === '$.synthetisch') {
          /* niets melden: dit is de voorbeeldmarkering op de wortel */
        } else {
          meld('SYNTHETISCH', pad, 'hier staat een synthetische prijs');
        }
      }
      loop(waarde, pad, diepte + 1);
    }
  };

  loop(object, '$', 0);
  return { ok: bevindingen.length === 0, bevindingen, knopen, interne_posten: intern.length };
}

/* -------------------------------------------------- bewaakPubliekeUitkomst()
   De twee structurele invarianten van een publieke uitkomst, op het object
   zoals het de deur uit gaat. Dit gooit, en dat is bedoeld: een lek of een
   bedrag onder een weigering is een programmeerfout in deze module, en die
   hoort luid te falen voordat het document bestaat — niet stil mee te reizen. */

export function bewaakPubliekeUitkomst(resultaat, { register = null, synthetischToegestaan = false } = {}) {
  for (const sleutel of UITKOMSTSLEUTELS) {
    const u = resultaat?.[sleutel];
    if (!u) continue;
    if (!u.toonbaar) {
      for (const veld of ['bedrag', 'onder', 'boven']) {
        if (veld in u) {
          throw new Error(`${sleutel}: toonbaar is false maar het object draagt '${veld}'. Een niet-toonbare uitkomst draagt geen bedrag.`);
        }
      }
      if (typeof u.waarom !== 'string' || !u.waarom.trim()) {
        throw new Error(`${sleutel}: toonbaar is false zonder 'waarom'. Een lege staat zonder reden is een gat, geen uitkomst.`);
      }
    } else {
      const heeftBedrag = 'bedrag' in u;
      const heeftBand = 'onder' in u && 'boven' in u;
      if (!heeftBedrag && !heeftBand) {
        throw new Error(`${sleutel}: toonbaar is true maar er is geen bedrag en geen bandbreedte.`);
      }
      if (heeftBedrag && heeftBand) {
        throw new Error(`${sleutel}: er staat zowel een bedrag als een bandbreedte in; dan is niet te zeggen wat gerenderd moet worden.`);
      }
    }
  }
  const lek = controleerLek(resultaat, { register });
  /* In een EXPLICIETE testcontext zijn synthetische bedragen de bedoeling; de
     markering blijft er wel op staan, zodat dezelfde controle buiten die
     context alsnog vuurt. De interne bevindingen worden nooit doorgelaten. */
  const bevindingen = synthetischToegestaan
    ? lek.bevindingen.filter((b) => b.code !== 'SYNTHETISCH')
    : lek.bevindingen;
  if (bevindingen.length) {
    throw new Error(
      `een publieke financiele uitkomst draagt interne of synthetische gegevens: ${
        bevindingen.map((b) => `${b.code} op ${b.waar} — ${b.waarom}`).join(' | ')}`
    );
  }
  return resultaat;
}
