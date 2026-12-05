/* ============================================================================
   SUBSIDIEREGELINGEN — HET REGISTER, ZIJN POORTEN EN ZIJN ACTUALITEIT (SUB-01)
   ----------------------------------------------------------------------------
   GEMETEN GROND, 5 december 2026. §20 noemt zeven regelingen. ÉÉN ervan had een
   eigen register: SPRILA, in data/prijzen/prijsstaffels.json, groep `sprila`,
   met een meting die datum, bron-URL en bytegrootte draagt. De zes andere —
   Flex-e, EIA, SDE++, DUMAVA, SVVE en relevante lokale subsidies — stonden
   nergens vastgelegd, en `module-subsidies.mjs` kon er dus niets over zeggen.

   data/subsidies/regelingen.json is dat register. Dit bestand is wat het register
   TOT IETS MAAKT: het leest het, keurt het af wanneer het niet aan zijn eigen
   regels voldoet, en geeft per regeling een oordeel op een PEILDATUM.

   DRIE DINGEN DIE HIER WORDEN AFGEDWONGEN, en elk ervan komt letterlijk uit het
   acceptatiecriterium van SUB-01: "geen verouderde bedragen of deadlines als
   actueel; geen gegarandeerde subsidie of compliance geclaimd".

   1. EEN OPEN LOKET MET EEN VERSTREKEN SLUITINGSDATUM IS GEEN OPEN LOKET.
      `beoordeelRegeling()` vergelijkt `loket.open_tot` met de peildatum. Staat
      de stand op OPEN terwijl die datum voorbij is, dan is de uitspraak
      VERLOPEN en niet actueel — tenzij het register een `erkend_verlopen`
      draagt met een reden en een `herstel_voor`-datum, en die datum nog niet
      is verstreken. Dat is exact de vorm van data/seo/vervaldata.json, en met
      dezelfde reden: een erkenning is geen parkeerplaats.

      DIT IS WAT ANDERS DAN EEN GESLOTEN LOKET. Een loket dat GESLOTEN heet en
      een sluitingsdatum in het verleden draagt, is CONSISTENT en volledig
      actueel: 'dit loket is op 16 oktober 2026 gesloten' is informatie. Het
      defect is de tegenwoordige tijd over een verstreken datum. Die twee door
      elkaar halen zou elk gesloten loket als een fout laten lezen, en dan gaat
      de poort uit.

   2. EEN GEGARANDEERDE SUBSIDIE MAG NERGENS WORDEN GECLAIMD.
      `scanSubsidiegaranties()` is de subsidie-tegenhanger van
      `scanVerbodenBeweringen()` in `wetgeving.mjs`. Die laatste bewaakt
      NALEVING (W1..W6) en raakt een subsidietoezegging niet: 'u krijgt
      € 300.000 subsidie' komt door alle zes patronen heen. De poort staat op
      het register én op de uitvoer van het blad, want een belofte die in een
      module ontstaat, raakt een scan op het register niet.

   3. EEN NIET GEMETEN GEGEVEN IS `null` EN NOOIT 0.
      `aantal: 0` en 'niet gemeten' sturen een lezer naar een andere handeling.
      `valideerRegeling()` eist daarom dat een bedrag, een budget of een datum
      die er niet is, op null staat EN in `niet_gemeten` wordt genoemd — een
      lege bedragenlijst zonder reden is een stille bewering dat er geen bedrag
      bestaat.

   WAT DIT BESTAND NIET DOET. Het rekent geen subsidiebedrag uit voor een
   situatie. Dat is dezelfde keuze die `module-subsidies.mjs` voor SPRILA al
   maakt en om dezelfde reden: de gegevens die daarvoor nodig zijn, vraagt de
   aanvraagpagina met opzet niet.
   ========================================================================== */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..');
export const REGELINGENPAD = join(WORTEL, 'data', 'subsidies', 'regelingen.json');

const DATUM = /^\d{4}-\d{2}-\d{2}$/;

const vandaag = () => new Date().toISOString().slice(0, 10);

/** De drie standen die een loket kan hebben. NIET_GEMETEN is er een. */
export const LOKETSTAND = Object.freeze({
  OPEN: 'OPEN',
  GESLOTEN: 'GESLOTEN',
  NIET_GEMETEN: 'NIET_GEMETEN',
});

/** De bestuurslaag die de regeling uitvoert. */
export const BESTUURSLAGEN = Object.freeze(['RIJK', 'PROVINCIE', 'GEMEENTE']);

/** Wat een bedrag in dit register kan zijn. */
export const BEDRAGSOORTEN = Object.freeze(['PERCENTAGE', 'EURO', 'EURO_PER_EENHEID']);

/* ============================================================================
   HET OORDEEL OP DE PEILDATUM — VIJF STANDEN EN NIET TWEE
   ----------------------------------------------------------------------------
   ACTUEEL_OPEN       het loket staat open en de sluitingsdatum ligt in de
                      toekomst, of er is geen sluitingsdatum gemeten
   ACTUEEL_GESLOTEN   het loket is gesloten en de datums bevestigen dat; dit is
                      bruikbare informatie en geen gebrek
   NOG_NIET_OPEN      de openingsdatum ligt ná de peildatum
   VERLOPEN           de uitspraak zegt OPEN terwijl de sluitingsdatum voorbij
                      is; dit mag NIET als actueel gelden
   NIET_TE_BEOORDELEN er is geen stand en geen datum gemeten
   ========================================================================== */
export const REGELINGSTAND = Object.freeze({
  ACTUEEL_OPEN: 'ACTUEEL_OPEN',
  ACTUEEL_GESLOTEN: 'ACTUEEL_GESLOTEN',
  NOG_NIET_OPEN: 'NOG_NIET_OPEN',
  VERLOPEN: 'VERLOPEN',
  NIET_TE_BEOORDELEN: 'NIET_TE_BEOORDELEN',
});

export const REGELINGSTANDLABEL = Object.freeze({
  ACTUEEL_OPEN: 'Het loket staat open',
  ACTUEEL_GESLOTEN: 'Het loket is gesloten',
  NOG_NIET_OPEN: 'Het loket gaat later open',
  VERLOPEN: 'Deze uitspraak is verlopen en geldt niet als actueel',
  NIET_TE_BEOORDELEN: 'De stand van dit loket is niet vastgesteld',
});

/* ============================================================================
   DE POORT OP EEN SUBSIDIETOEZEGGING — ZES PATRONEN
   ----------------------------------------------------------------------------
   WAAROM DIT NIET DE POORT VAN `wetgeving.mjs` IS. Die zes patronen (W1..W6)
   bewaken NALEVING: 'voldoet aan de wet', 'gecertificeerd', 'compliance',
   'garandeert naleving', 'wettelijk goedgekeurd', 'u voldoet'. Gemeten: de zin
   'u krijgt € 300.000 subsidie' en 'u heeft recht op deze regeling' komen door
   alle zes heen. Een subsidietoezegging is een andere belofte en vraagt dus
   eigen patronen.

   DE PATRONEN GELDEN OOK OP ONZE EIGEN TEKSTEN, en dat is geen strengheid maar
   de enige manier waarop zo'n poort iets waard is. Wie een voorbehoud schrijft
   met 'u ontvangt subsidie' erin, krijgt hem rood.

   WAT ER WEL MAG. 'De regeling keert per laadpunt € X uit', 'het maximale
   subsidiebedrag per aanvraag is € X', 'het budget was op 16 oktober 2026
   overtekend'. Dat zijn uitspraken over de REGELING en niet over de lezer. Het
   verschil zit in het onderwerp van de zin, en daarom staan de voornaamwoorden
   in de patronen.
   ========================================================================== */
export const SUBSIDIEGARANTIES = [
  {
    code: 'S1',
    patroon: /\bgegarandeerde?\s+(subsidie|bijdrage|financiering|aftrek)/i,
    waarom: 'Een subsidie is nooit gegarandeerd: de uitvoerende dienst beslist op de volledige aanvraag en binnen het budget van dat moment.',
  },
  {
    code: 'S2',
    patroon: /garande\w*[^.]{0,60}\b(subsidie|bijdrage|toekenning|budget|aftrek)\b/i,
    waarom: 'Een garantie op een toekenning is precies de belofte die hier niet gedaan kan worden.',
  },
  {
    code: 'S3',
    patroon: /\b(u|uw\s+[a-zA-Z]+|uw\s+organisatie)\s+(krijgt|ontvangt|heeft)\s+(?:dan\s+)?(?:de\s+|een\s+)?(subsidie|bijdrage|aftrek)/i,
    waarom: 'Een uitspraak over de lezer zelf. Dit register zegt wat een regeling uitkeert, niet dat de lezer het krijgt.',
  },
  {
    code: 'S4',
    patroon: /\brecht\s+op\s+(subsidie|deze\s+(?:subsidie|regeling)|de\s+(?:subsidie|regeling))/i,
    waarom: 'Een subsidieregeling geeft geen recht: zij geeft een mogelijkheid om aan te vragen zolang er budget is.',
  },
  {
    code: 'S5',
    patroon: /\b(zeker|verzekerd|gegarandeerd)\s+van\s+(de\s+|een\s+)?(subsidie|bijdrage|toekenning)/i,
    waarom: 'Suggereert een toekenning die niemand heeft gedaan.',
  },
  {
    code: 'S6',
    patroon: /\b(subsidie|bijdrage)\s+(?:is|wordt)\s+(?:al\s+)?(toegekend|gegarandeerd|zeker)\b/i,
    waarom: 'Een toekenning is een besluit van de uitvoerende dienst en staat niet in een rapportage.',
  },
];

/**
 * Loopt elke string in een structuur langs en geeft elke subsidietoezegging
 * terug, met het pad waar hij staat.
 *
 * Bedoeld voor de poort: draai dit over het register EN over elke uitkomst.
 */
export function scanSubsidiegaranties(iets, pad = '') {
  const bevindingen = [];
  const bezoek = (waarde, waar) => {
    if (typeof waarde === 'string') {
      for (const b of SUBSIDIEGARANTIES) {
        const m = waarde.match(b.patroon);
        if (m) bevindingen.push({ code: b.code, pad: waar, tekst: m[0], waarom: b.waarom });
      }
      return;
    }
    if (Array.isArray(waarde)) {
      waarde.forEach((x, i) => bezoek(x, `${waar}[${i}]`));
      return;
    }
    if (waarde && typeof waarde === 'object') {
      for (const [k, v] of Object.entries(waarde)) bezoek(v, waar ? `${waar}.${k}` : k);
    }
  };
  bezoek(iets, pad);
  return bevindingen;
}

/* ================================================================== VALIDATIE */

/** De velden die een regeling MOET dragen. Een gesloten lijst. */
export const REGELINGVELDEN = Object.freeze([
  'sleutel', 'naam', 'afkorting', 'bestuurslaag', 'korte_omschrijving',
  'doelgroep', 'loket', 'bedragen', 'budget', 'niet_gemeten', 'bron',
  'aanvullende_bronnen', 'bedragen_elders', 'erkend_verlopen',
  'wijziging_aangekondigd',
]);

/** Velden die een regeling MAG dragen maar niet hoeft. */
export const REGELINGVELDEN_OPTIONEEL = Object.freeze(['uit_initiatievenregister']);

/**
 * Keurt één regeling. Geeft een LIJST bevindingen; leeg is schoon.
 *
 * ELKE EIS HIER HEEFT EEN GEMETEN REDEN en geen van hen is netheid:
 *
 *   · geen bron met URL en peildatum  → dan is een bedrag niet na te lezen en
 *     niet op ouderdom te wegen. Dat is letterlijk het acceptatiecriterium.
 *   · een lege bedragenlijst zonder regel in `niet_gemeten` → een stille
 *     bewering dat er geen bedrag bestaat.
 *   · een loket op OPEN of GESLOTEN zonder enige datum → dan is de stand niet
 *     tegen een peildatum te houden en kan hij nooit verlopen.
 *   · een `erkend_verlopen` zonder `herstel_voor` → een erkenning zonder
 *     einddatum is een parkeerplaats, en dat is precies wat
 *     data/seo/vervaldata.json verbiedt.
 */
export function valideerRegeling(r, waar = 'een regeling') {
  const uit = [];
  if (!r || typeof r !== 'object' || Array.isArray(r)) return [`${waar}: dit is geen object`];
  const naam = r.sleutel ? `${waar} '${r.sleutel}'` : waar;

  const vreemd = Object.keys(r).filter(
    (k) => !REGELINGVELDEN.includes(k) && !REGELINGVELDEN_OPTIONEEL.includes(k),
  );
  if (vreemd.length) uit.push(`${naam}: onbekend veld: ${vreemd.join(', ')}`);
  for (const v of REGELINGVELDEN) {
    if (!(v in r)) uit.push(`${naam}: veld ontbreekt: ${v}`);
  }

  if (!r.sleutel || !String(r.sleutel).trim()) uit.push(`${waar}: sleutel ontbreekt`);
  if (!r.naam || !String(r.naam).trim()) uit.push(`${naam}: naam ontbreekt`);
  if (!BESTUURSLAGEN.includes(r.bestuurslaag)) {
    uit.push(`${naam}: "${r.bestuurslaag}" is geen bestuurslaag uit BESTUURSLAGEN`);
  }

  /* ------------------------------------------------------------------- BRON */
  if (!r.bron || typeof r.bron !== 'object') {
    uit.push(`${naam}: er is geen bron`);
  } else {
    if (!r.bron.naam || !String(r.bron.naam).trim()) uit.push(`${naam}: de bron draagt geen naam`);
    if (!r.bron.url || !String(r.bron.url).trim()) {
      uit.push(`${naam}: de bron draagt geen URL; een bedrag zonder vindplaats is niet na te lezen`);
    } else {
      try { new URL(String(r.bron.url)); } catch { uit.push(`${naam}: "${r.bron.url}" is geen geldige URL`); }
    }
    if (!DATUM.test(String(r.bron.opgehaald || ''))) {
      uit.push(`${naam}: de bron draagt geen peildatum in de vorm JJJJ-MM-DD`);
    }
    /* `http_status: null` MAG. Wat niet mag, is een status die niet is
       gemeten als een getal invullen — maar dat is hier niet te zien. Wel te
       zien: een status zonder `gemeten_met`, want dan is onbekend hoe hij is
       vastgesteld. */
    if (r.bron.http_status === undefined) uit.push(`${naam}: de bron draagt geen http_status (null mag, afwezig niet)`);
    if (!r.bron.gemeten_met || !String(r.bron.gemeten_met).trim()) {
      uit.push(`${naam}: de bron zegt niet waarmee hij is gemeten`);
    }
  }

  /* ------------------------------------------------------------- DOELGROEP */
  if (!r.doelgroep || typeof r.doelgroep !== 'object') {
    uit.push(`${naam}: doelgroep is geen object`);
  } else {
    if (!r.doelgroep.tekst || !String(r.doelgroep.tekst).trim()) {
      uit.push(`${naam}: de doelgroep draagt geen tekst`);
    }
    if (!r.doelgroep.grond || !String(r.doelgroep.grond).trim()) {
      uit.push(`${naam}: de doelgroep draagt geen grond; waar komt deze omschrijving vandaan?`);
    }
    if (!r.doelgroep.rollen || typeof r.doelgroep.rollen !== 'object' || Array.isArray(r.doelgroep.rollen)) {
      uit.push(`${naam}: doelgroep.rollen is geen object`);
    } else {
      for (const [rol, w] of Object.entries(r.doelgroep.rollen)) {
        if (w !== true && w !== false) {
          uit.push(`${naam}: doelgroep.rollen.${rol} is "${w}"; alleen true of false mogen hier staan — een rol die niet is vastgesteld, staat er NIET in`);
        }
      }
    }
  }

  /* ----------------------------------------------------------------- LOKET */
  if (!r.loket || typeof r.loket !== 'object') {
    uit.push(`${naam}: loket is geen object`);
  } else {
    if (!Object.values(LOKETSTAND).includes(r.loket.stand)) {
      uit.push(`${naam}: "${r.loket.stand}" is geen loketstand uit LOKETSTAND`);
    }
    for (const veld of ['open_van', 'open_tot']) {
      const d = r.loket[veld];
      if (d !== null && !DATUM.test(String(d || ''))) {
        uit.push(`${naam}: loket.${veld} is "${d}" en dat is geen datum in de vorm JJJJ-MM-DD of null`);
      }
    }
    if (!r.loket.waarom || !String(r.loket.waarom).trim()) {
      uit.push(`${naam}: loket.waarom ontbreekt; een stand zonder grond is niet na te rekenen`);
    }
    /* EEN STAND DIE NOOIT KAN VERLOPEN, IS GEEN ACTUALITEITSCONTROLE. Een
       loket op OPEN of GESLOTEN zonder enige datum is niet tegen een peildatum
       te houden; dan is de stand een bewering die eeuwig blijft staan. */
    if (r.loket.stand !== LOKETSTAND.NIET_GEMETEN && !r.loket.open_van && !r.loket.open_tot) {
      const uitgelegd = (r.niet_gemeten || []).some((t) => /datum|periode|sluiting|openstelling/i.test(String(t)))
        || /sluitingsdatum staat er niet|geen sluitingsdatum|loopt volgens de bron/i.test(String(r.loket.waarom || ''));
      if (!uitgelegd) {
        uit.push(
          `${naam}: loket.stand is ${r.loket.stand} zonder open_van en zonder open_tot. Zo'n stand `
          + 'kan nooit verlopen. Noem de ontbrekende datum in niet_gemeten of in loket.waarom',
        );
      }
    }
  }

  /* -------------------------------------------------------------- BEDRAGEN */
  if (!Array.isArray(r.bedragen)) {
    uit.push(`${naam}: bedragen is geen lijst`);
  } else {
    for (const b of r.bedragen) {
      if (!b || typeof b !== 'object') { uit.push(`${naam}: een bedrag is geen object`); continue; }
      if (!BEDRAGSOORTEN.includes(b.soort)) uit.push(`${naam}: "${b.soort}" is geen bedragsoort`);
      if (typeof b.waarde !== 'number' || !Number.isFinite(b.waarde)) {
        uit.push(`${naam}: het bedrag "${b.wat}" draagt geen getal`);
      }
      if (!b.wat || !String(b.wat).trim()) uit.push(`${naam}: een bedrag zonder omschrijving`);
      if (!b.eenheid || !String(b.eenheid).trim()) uit.push(`${naam}: het bedrag "${b.wat}" draagt geen eenheid`);
    }
    /* EEN LEGE LIJST IS GEEN NUL. Zonder regel in `niet_gemeten` en zonder
       verwijzing naar een ander register leest 'geen bedragen' als 'deze
       regeling keert niets uit'. */
    if (!r.bedragen.length && !r.bedragen_elders && !(r.niet_gemeten || []).length) {
      uit.push(
        `${naam}: geen bedragen, geen bedragen_elders en geen regel in niet_gemeten. Een lege `
        + 'bedragenlijst zonder reden is een stille bewering dat er geen bedrag bestaat',
      );
    }
  }

  if (!Array.isArray(r.niet_gemeten)) uit.push(`${naam}: niet_gemeten is geen lijst`);
  if (!Array.isArray(r.aanvullende_bronnen)) uit.push(`${naam}: aanvullende_bronnen is geen lijst`);

  /* ---------------------------------------------------------------- BUDGET */
  if (r.budget !== null) {
    if (typeof r.budget !== 'object' || Array.isArray(r.budget)) {
      uit.push(`${naam}: budget is geen object en niet null`);
    } else {
      for (const veld of ['totaal', 'nog_beschikbaar']) {
        const w = r.budget[veld];
        if (w !== null && (typeof w !== 'number' || !Number.isFinite(w))) {
          uit.push(`${naam}: budget.${veld} is "${w}"; een niet gemeten budget staat op null en niet op 0`);
        }
      }
      if (r.budget.stand_per !== null && !DATUM.test(String(r.budget.stand_per || ''))) {
        uit.push(`${naam}: budget.stand_per is "${r.budget.stand_per}" en dat is geen datum of null`);
      }
      /* EEN BUDGETBEDRAG ZONDER PEILDATUM IS EEN BEDRAG DAT NIET VEROUDERT.
         Een budgetstand verandert per dag; zonder `stand_per` is niet te zien
         of de lezer naar vorige week of naar vorig jaar kijkt. */
      if (r.budget.nog_beschikbaar !== null && !r.budget.stand_per) {
        uit.push(`${naam}: budget.nog_beschikbaar draagt een bedrag zonder budget.stand_per`);
      }
    }
  }

  /* ------------------------------------------------------- ERKEND VERLOPEN */
  if (r.erkend_verlopen !== null) {
    const e = r.erkend_verlopen;
    if (typeof e !== 'object' || Array.isArray(e)) {
      uit.push(`${naam}: erkend_verlopen is geen object en niet null`);
    } else {
      if (!DATUM.test(String(e.op || ''))) uit.push(`${naam}: erkend_verlopen.op is geen datum`);
      if (!e.waarom || !String(e.waarom).trim()) uit.push(`${naam}: erkend_verlopen zonder waarom`);
      if (!DATUM.test(String(e.herstel_voor || ''))) {
        uit.push(
          `${naam}: erkend_verlopen zonder herstel_voor. Een erkenning zonder einddatum is een `
          + 'parkeerplaats, en dat is precies wat data/seo/vervaldata.json verbiedt',
        );
      }
    }
  }

  /* ----------------------------------------------- WIJZIGING AANGEKONDIGD */
  if (r.wijziging_aangekondigd !== null) {
    const w = r.wijziging_aangekondigd;
    if (typeof w !== 'object' || Array.isArray(w)) {
      uit.push(`${naam}: wijziging_aangekondigd is geen object en niet null`);
    } else {
      if (!DATUM.test(String(w.per || ''))) uit.push(`${naam}: wijziging_aangekondigd.per is geen datum`);
      if (!w.wat || !String(w.wat).trim()) uit.push(`${naam}: wijziging_aangekondigd zonder wat`);
    }
  }

  /* ---------------------------------------------- DE EIGEN TOEZEGGINGSPOORT */
  for (const b of scanSubsidiegaranties(r, naam)) {
    uit.push(`${b.code} op ${b.pad}: "${b.tekst}" — ${b.waarom}`);
  }

  return uit;
}

/** Keurt het hele register en GOOIT bij een bevinding. */
export function valideerRegister(reg, waar = 'het subsidieregister') {
  if (!reg || typeof reg !== 'object' || Array.isArray(reg)) throw new Error(`${waar}: de wortel is geen object`);
  if (typeof reg.versie !== 'string' || !reg.versie.trim()) {
    throw new Error(`${waar}: 'versie' ontbreekt. Zonder registerversie is een uitkomst niet te verantwoorden`);
  }
  if (!DATUM.test(String(reg.opgesteld || ''))) {
    throw new Error(`${waar}: 'opgesteld' is geen datum in de vorm JJJJ-MM-DD; dan is de ouderdom van dit register niet te bepalen`);
  }
  if (!Array.isArray(reg.regelingen)) throw new Error(`${waar}: 'regelingen' is geen lijst`);
  if (!reg._geen_garantie || !String(reg._geen_garantie).trim()) {
    throw new Error(`${waar}: '_geen_garantie' ontbreekt. Het acceptatiecriterium van SUB-01 verbiedt een gegarandeerde subsidie; die regel hoort in het register zelf te staan`);
  }

  const gezien = new Set();
  const bevindingen = [];
  for (const [i, r] of reg.regelingen.entries()) {
    if (gezien.has(r?.sleutel)) bevindingen.push(`regeling ${i}: de sleutel '${r.sleutel}' staat er twee keer in`);
    gezien.add(r?.sleutel);
    bevindingen.push(...valideerRegeling(r, `regeling ${i}`));
  }
  if (bevindingen.length) {
    throw new Error(`${waar}: ${bevindingen.length} bevinding(en) — ${bevindingen.join(' | ')}`);
  }
  return reg;
}

let cache = null;

/** Het register, één keer gelezen en gekeurd. */
export function laadRegelingen(pad = REGELINGENPAD) {
  if (cache && cache.pad === pad) return cache.reg;
  let ruw;
  try {
    ruw = JSON.parse(readFileSync(pad, 'utf8'));
  } catch (e) {
    throw new Error(`het subsidieregister is niet te lezen op ${pad}: ${e.message}`);
  }
  const reg = valideerRegister(ruw, `het subsidieregister op ${pad}`);
  cache = { pad, reg };
  return reg;
}

/* ================================================= HET OORDEEL OP DE PEILDATUM */

/**
 * Hoe deze regeling op `peildatum` moet worden gelezen.
 *
 * DE ERKENNING WORDT HIER GELEZEN EN NIET ELDERS. Een VERLOPEN uitspraak is
 * blokkerend, TENZIJ de regeling een `erkend_verlopen` draagt met een reden en
 * een `herstel_voor`-datum die nog niet is verstreken. Na die datum vervalt de
 * erkenning en is de uitspraak alsnog verlopen — dezelfde regel als in
 * data/seo/vervaldata.json, en om dezelfde reden daar opgeschreven: een
 * erkenning is geen parkeerplaats.
 *
 * @param {object} r          een regeling uit het register
 * @param {string} peildatum  JJJJ-MM-DD
 */
export function beoordeelRegeling(r, peildatum = vandaag()) {
  const op = DATUM.test(String(peildatum || '')) ? String(peildatum) : vandaag();
  const loket = r?.loket || {};
  const van = DATUM.test(String(loket.open_van || '')) ? loket.open_van : null;
  const tot = DATUM.test(String(loket.open_tot || '')) ? loket.open_tot : null;

  const grond = {
    sleutel: r?.sleutel || null,
    peildatum: op,
    loketstand: loket.stand || null,
    open_van: van,
    open_tot: tot,
    erkenning: null,
    /* DRIETALLIG: true / false / null. `null` betekent NIET GEMETEN en is iets
       anders dan false. Een loket zonder gemeten sluitingsdatum is niet
       'niet verstreken'; het is 'niet vast te stellen'. */
    sluitingsdatum_verstreken: tot === null ? null : op > tot,
    openingsdatum_bereikt: van === null ? null : op >= van,
  };

  if (loket.stand === LOKETSTAND.NIET_GEMETEN || !loket.stand) {
    return {
      ...grond,
      stand: REGELINGSTAND.NIET_TE_BEOORDELEN,
      label: REGELINGSTANDLABEL.NIET_TE_BEOORDELEN,
      actueel: null,
      waarom: loket.waarom
        || 'het register draagt geen loketstand, dus er is op deze peildatum niets over te zeggen.',
    };
  }

  if (van && op < van) {
    return {
      ...grond,
      stand: REGELINGSTAND.NOG_NIET_OPEN,
      label: REGELINGSTANDLABEL.NOG_NIET_OPEN,
      actueel: true,
      waarom: `het loket gaat open op ${van}, en deze rapportage heeft peildatum ${op}.`,
    };
  }

  if (loket.stand === LOKETSTAND.GESLOTEN) {
    /* EEN GESLOTEN LOKET MET EEN DATUM IN HET VERLEDEN IS CONSISTENT. 'dit
       loket is op 16 oktober 2026 gesloten' is informatie en geen verouderde
       bewering. Het defect is de TEGENWOORDIGE TIJD over een verstreken
       datum, en dat is de tak hieronder. */
    return {
      ...grond,
      stand: REGELINGSTAND.ACTUEEL_GESLOTEN,
      label: REGELINGSTANDLABEL.ACTUEEL_GESLOTEN,
      actueel: true,
      waarom: tot
        ? `het loket is op ${tot} gesloten en deze rapportage heeft peildatum ${op}; de stand in het register klopt met de datum.`
        : `het register noemt dit loket gesloten; een sluitingsdatum is niet gemeten.`,
    };
  }

  /* loket.stand === OPEN */
  if (tot && op > tot) {
    const e = r.erkend_verlopen || null;
    const erkenningGeldig = Boolean(e && DATUM.test(String(e.herstel_voor || '')) && op <= e.herstel_voor);
    return {
      ...grond,
      erkenning: e
        ? { op: e.op || null, waarom: e.waarom || null, herstel_voor: e.herstel_voor || null, geldig: erkenningGeldig }
        : null,
      stand: REGELINGSTAND.VERLOPEN,
      label: REGELINGSTANDLABEL.VERLOPEN,
      /* OOK MET EEN GELDIGE ERKENNING IS DE UITSPRAAK NIET ACTUEEL. De
         erkenning zegt dat de bevinding niet BLOKKEERT, niet dat zij juist is.
         Die twee door elkaar halen is precies hoe een erkenning een
         parkeerplaats wordt. */
      actueel: false,
      blokkeert: !erkenningGeldig,
      waarom:
        `het register noemt dit loket OPEN terwijl de gemeten sluitingsdatum ${tot} vóór de `
        + `peildatum ${op} ligt. `
        + (e
          ? (erkenningGeldig
            ? `De afwijking is erkend op ${e.op} met hersteltermijn tot ${e.herstel_voor}: ${e.waarom}`
            : `De erkenning van ${e.op} is op ${e.herstel_voor} vervallen; deze uitspraak blokkeert weer.`)
          : 'Er is geen erkenning met een hersteltermijn, dus deze uitspraak mag niet als actueel gelden.'),
    };
  }

  return {
    ...grond,
    stand: REGELINGSTAND.ACTUEEL_OPEN,
    label: REGELINGSTANDLABEL.ACTUEEL_OPEN,
    actueel: true,
    waarom: tot
      ? `het loket is open tot en met ${tot}, en deze rapportage heeft peildatum ${op}.`
      : 'het register noemt dit loket open; een sluitingsdatum is niet gemeten, dus er staat hier geen einddatum.',
  };
}

/* ====================================================== DOELGROEP EN ROL */

/** Drietallig: true van toepassing, false uitgesloten, null niet vastgesteld. */
export function rolPast(r, rol) {
  const rollen = r?.doelgroep?.rollen || {};
  if (!rol) {
    return {
      van_toepassing: null,
      waarom: 'er is geen rol meegegeven, dus de doelgroep is niet tegen een rol te houden.',
    };
  }
  if (Object.prototype.hasOwnProperty.call(rollen, rol)) {
    const w = rollen[rol] === true;
    return {
      van_toepassing: w,
      waarom: w
        ? `de gemeten doelgroep van deze regeling noemt deze rol: ${r.doelgroep.tekst}`
        : `de gemeten doelgroep van deze regeling sluit deze rol uit: ${r.doelgroep.tekst}`,
    };
  }
  /* NIET VASTGESTELD IS GEEN NEE. De doelgroepomschrijving van de bron gaat
     over een organisatievorm of een technische voorwaarde en niet over de rol
     die de aanvraagpagina uitvraagt; die twee op elkaar leggen zou een
     uitsluiting verzinnen die de regeling niet maakt. */
  return {
    van_toepassing: null,
    waarom:
      `of deze regeling op de rol '${rol}' van toepassing is, volgt niet uit de gemeten `
      + `doelgroepomschrijving: ${r?.doelgroep?.tekst || 'die is er niet'}`,
  };
}

/* ============================================================ DE SAMENSTELLING */

/** De volgorde waarin een lezer dit wil zien: wat nog open staat, eerst. */
const STANDRANG = {
  ACTUEEL_OPEN: 0,
  NOG_NIET_OPEN: 1,
  ACTUEEL_GESLOTEN: 2,
  VERLOPEN: 3,
  NIET_TE_BEOORDELEN: 4,
};

/**
 * Het hele register beoordeeld op één peildatum, voor één rol.
 *
 * @param {object} [opties]
 * @param {string} [opties.peildatum]
 * @param {string} [opties.rol]
 * @param {object} [opties.register]  injecteerbaar register
 * @param {string} [opties.pad]
 */
export function beoordeelRegelingen({
  peildatum = vandaag(), rol = null, register = null, pad = null,
} = {}) {
  const reg = register ? valideerRegister(register, 'het meegegeven subsidieregister') : laadRegelingen(pad || REGELINGENPAD);
  const op = DATUM.test(String(peildatum || '')) ? String(peildatum) : vandaag();

  const uitkomsten = reg.regelingen.map((r) => {
    const stand = beoordeelRegeling(r, op);
    const past = rolPast(r, rol);
    return {
      sleutel: r.sleutel,
      naam: r.naam,
      afkorting: r.afkorting,
      bestuurslaag: r.bestuurslaag,
      korte_omschrijving: r.korte_omschrijving,
      doelgroep: r.doelgroep.tekst,
      doelgroep_grond: r.doelgroep.grond,
      rol_past: past.van_toepassing,
      rol_waarom: past.waarom,
      stand: stand.stand,
      stand_label: stand.label,
      stand_waarom: stand.waarom,
      actueel: stand.actueel,
      blokkeert: stand.blokkeert ?? false,
      erkenning: stand.erkenning,
      open_van: stand.open_van,
      open_tot: stand.open_tot,
      /* EEN VERLOPEN UITSPRAAK LEVERT GEEN BEDRAGEN. Dat is de kern van het
         acceptatiecriterium: niet de bedragen weglaten omdat zij fout zijn,
         maar omdat zij op deze peildatum niets zeggen. */
      bedragen: stand.stand === REGELINGSTAND.VERLOPEN ? [] : r.bedragen,
      bedragen_weggelaten: stand.stand === REGELINGSTAND.VERLOPEN ? r.bedragen.length : 0,
      bedragen_elders: r.bedragen_elders,
      budget: r.budget,
      niet_gemeten: r.niet_gemeten,
      bron: r.bron,
      aanvullende_bronnen: r.aanvullende_bronnen,
      wijziging_aangekondigd: r.wijziging_aangekondigd,
      uit_initiatievenregister: r.uit_initiatievenregister || null,
    };
  });

  uitkomsten.sort((a, b) => (STANDRANG[a.stand] - STANDRANG[b.stand]) || a.naam.localeCompare(b.naam, 'nl'));

  const aantallen = {};
  for (const s of Object.values(REGELINGSTAND)) aantallen[s] = 0;
  for (const u of uitkomsten) aantallen[u.stand] += 1;

  return {
    peildatum: op,
    versie: reg.versie,
    opgesteld: reg.opgesteld,
    rol: rol || null,
    uitkomsten,
    aantallen,
    /* HOE OUD DIT REGISTER IS, in hele dagen. Geen oordeel, een getal: de
       lezende laag beslist wat zij ermee zegt, net als bij wetgeving.mjs. */
    dagen_oud: dagenTussen(reg.opgesteld, op),
    geen_garantie: reg._geen_garantie,
    blokkerend: uitkomsten.filter((u) => u.blokkeert).map((u) => u.sleutel),
  };
}

/** Hele dagen tussen twee JJJJ-MM-DD-datums, of null als er iets niet klopt. */
export function dagenTussen(vanaf, tot) {
  if (!DATUM.test(String(vanaf || '')) || !DATUM.test(String(tot || ''))) return null;
  const a = Date.parse(`${vanaf}T00:00:00Z`);
  const b = Date.parse(`${tot}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((b - a) / 86400000);
}
