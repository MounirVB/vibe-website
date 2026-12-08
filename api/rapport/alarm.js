/* ============================================================================
   HET ALARMPAD — §9 'Monitoring', en PROD-06
   ----------------------------------------------------------------------------
   WAT ER ONTBRAK, LETTERLIJK GEMETEN. `node scripts/release/deploymentplan.mjs`
   komt op zestien §59-onderdelen uit en meldt er één NIET VOORBEREID, met deze
   grond:

     *"er is geen alarmPAD in de acquisitiemotor: niets in api/ verstuurt een
     melding wanneer de wachtrij vastloopt of een bron uitvalt. De BESTEMMING
     bestaat wél — gemeten: RESEND_API_KEY op twee diensten, plus
     INTEL_MAIL_AFZENDER en INTEL_MAIL_ONTVANGER op vibe-intel-worker — dus dit
     is geen ontbrekende toegang en geen uitrolbesluit maar een ontbrekende
     lokale implementatie."*

   Dit bestand is die lokale implementatie. Er is NIETS extern aan: de
   verzendweg bestaat (`api/adapters/mail.js`), de bestemming bestaat
   (`data/infrastructuur/railway-productie.json` noemt RESEND_API_KEY op
   vibe-website-api én vibe-intel-worker), en wat eraan ontbrak was een laag die
   MEET wanneer er iets te melden is.

   ───────────────────── GEEN TWEEDE ADAPTER, GEEN TWEEDE METING ──────────────
   §1 verbiedt een nieuw component waar een bestaand hergebruikt kan worden, en
   dat is hier geen formaliteit maar de enige manier om dit betrouwbaar te
   krijgen. Elke laag die dit bestand nodig heeft, bestaat:

     wachtrij.toestand()   de diepte, de uitzonderingen en de grenzen
     aandacht()            de bronnen die niet ACTIEF zijn, met hun GEVOLG
     mail.stuurOpvolging() de verzendweg, met testmodus, idempotentiesleutel
                           en foutafhandeling. De kop van die functie schrijft
                           zelf op dat zij er is om een VIERDE weg te geven en
                           geen tweede adapter.
     grensUitOmgeving()    een getalsgrens uit de omgeving, met plafond en met
                           een waarschuwing bij een onleesbare waarde

   WAT HIER DUS NIEUW IS, is uitsluitend het OORDEEL: bij welke stand van die
   lagen hoort een melding, en hoe vaak mag die melding komen.

   ───────────── §9: CONSERVATIEVE STARTGRENZEN, EN CONFIGUREERBAAR ───────────
   §9 geeft deze keuze uitdrukkelijk weg: *"Kies zelfstandig conservatieve
   startcapaciteiten en schaalgrenzen. Maak deze configureerbaar."* De grenzen
   hieronder zijn de keuze, met per grens de grond erbij, en alle vier staan in
   de omgeving. Zij staan BEWUST ruim: een alarmlaag die bij de eerste
   vertraging afgaat, wordt binnen een week weggefilterd en meldt dan niets
   meer. Dat is erger dan geen alarm.

   ───────────────────────── DRIE STANDEN, NOOIT TWEE ────────────────────────
   `keurAlarm()` geeft per bewaking `true`, `false` of `null`:

     true    er is een alarm en de reden staat erbij
     false   gemeten, en er is niets aan de hand
     null    NIET GEMETEN — er is geen wachtrij in dit proces, of de
             integratiestaat is niet te lezen

   `null` is nooit 'geen alarm'. Een proces zonder wachtrij MELDT niet dat de
   rij in orde is; het meldt dat het er geen heeft. Die twee door elkaar halen
   zou een stille monitoring opleveren die groen afdrukt omdat zij niets kan
   zien — en dat is precies de vorm waarop deze repository al zes keer een valse
   groene heeft gehad.

   ─────────────────── EN HET VERSTUURT NIETS ONGEVRAAGD ─────────────────────
   `meldAlarm()` gaat langs de mailadapter, en die staat standaard in TESTMODUS
   (`MAIL_MODUS` moet op `live`) en achter de vlag `email` (§57). Zonder
   `ALARM_ONTVANGER` is er geen bestemming en weigert deze laag met die reden.
   Er gaat dus niets naar buiten tenzij drie dingen tegelijk waar zijn, en in
   een lokale acceptatie is er geen van die drie. Dat is wat §21 vraagt:
   *"Verstuur geen echte klantcommunicatie zonder productiebevoegdheid."*

   DE DEMPING ZIT IN DE LAAG EN NIET IN DE AANROEPER. Een bron die uitligt,
   ligt de hele dag uit; zonder demping stuurt een cyclus van een minuut
   veertienhonderd berichten per dag en is het alarm zijn eigen storing.
   `ALARM_DEMPING_MS` is de afstand tussen twee meldingen MET DEZELFDE
   AANLEIDING — een ándere aanleiding komt er direct door, want dat is nieuw
   nieuws.
   ========================================================================== */

import { aandacht as bronnenMetAandacht, GEVOLG } from '../../scripts/rapport/integratiebeheer.mjs';
import { laad as laadIntegratiestaat } from './integratiestaat.js';
import { grensUitOmgeving } from './omgeving.js';

/* ============================================================================
   DE VIER GRENZEN — §9, MET DE GROND PER GRENS
   ========================================================================== */

export const GRENZEN = Object.freeze([
  {
    naam: 'ALARM_RIJDIEPTE',
    standaard: 25,
    max: 100000,
    wat: 'vanaf hoeveel wachtende taken de rij als vastgelopen geldt',
    grond:
      'de wachtrij draait standaard met RAPPORT_GELIJKTIJDIG=2 en een rapportage kost in deze '
      + 'werkboom tientallen seconden. Vijfentwintig wachtende taken is dus ruim een kwartier '
      + 'achterstand — genoeg om zeker te weten dat er iets staat en niet dat het even druk is.',
  },
  {
    naam: 'ALARM_UITZONDERINGEN',
    standaard: 5,
    max: 10000,
    wat: 'vanaf hoeveel mislukkingen in de uitzonderingenrij er een melding uitgaat',
    grond:
      'één mislukking is een aanvraag met een onbruikbaar adres en geen storing. Vijf na elkaar '
      + 'in hetzelfde proces is een patroon: de rij bewaart alleen de laatste 200 en is bij een '
      + 'herstart leeg, dus dit getal gaat altijd over één draaiend proces.',
  },
  {
    naam: 'ALARM_BRONNEN',
    standaard: 1,
    max: 1000,
    wat: 'vanaf hoeveel bronnen met het gevolg RAPPORT_VALT_OM er een melding uitgaat',
    grond:
      'hier is ÉÉN de juiste grens, en dat is geen inconsistentie met de twee hierboven. Een bron '
      + 'met gevolg RAPPORT_VALT_OM legt de hele keten stil: de engine geeft ONVOLDOENDE_DATA en '
      + 'er komt geen enkele rapportage meer uit. Lichtere gevolgen (MODULE_LEEG, DEGRADEERT) '
      + 'kosten diepgang en geen rapportage, en halen deze grens daarom niet.',
  },
  {
    naam: 'ALARM_DEMPING_MS',
    standaard: 3600000,
    max: 604800000,
    wat: 'de minimale afstand tussen twee meldingen met DEZELFDE aanleiding',
    grond:
      'een uur. Een bron die uitligt, ligt uren uit; zonder demping zou een cyclus van een minuut '
      + 'veertienhonderd berichten per dag sturen en zou het alarm zijn eigen storing worden. Een '
      + 'ANDERE aanleiding wordt niet gedempt, want dat is nieuw nieuws.',
  },
]);

/** De grenzen zoals zij NU in deze omgeving staan. Leest `grensUitOmgeving()`,
 *  dus een onleesbare waarde valt met één waarschuwing terug op de standaard.
 *
 *  DE OMGEVING GAAT MEE EN WORDT NIET AANGENOMEN. Zonder die doorgifte las
 *  deze functie altijd `process.env`, ook wanneer de aanroeper een eigen
 *  omgeving meegaf — en dan zet een beheerder een grens die niet werkt. */
export function grenzen({ omgeving = process.env } = {}) {
  const uit = {};
  for (const g of GRENZEN) {
    uit[g.naam] = grensUitOmgeving(g.naam, g.standaard, { max: g.max, omgeving });
  }
  return uit;
}

/* ============================================================================
   DE BEWAKINGEN — WAT ER WORDT GEMETEN
   ----------------------------------------------------------------------------
   Twee, en precies de twee die de deploymentmeting bij naam noemt: *"wanneer de
   wachtrij vastloopt of een bron uitvalt"*. Niet meer: een alarmlaag die alles
   bewaakt, meldt alles en wordt genegeerd.
   ========================================================================== */

export const BEWAKINGEN = Object.freeze(['wachtrij', 'bronnen']);

/**
 * Het oordeel over één momentopname. PUUR — geen klok, geen bestand, geen
 * netwerk — zodat de REGEL te toetsen is zonder een server te starten.
 *
 * @param {{toestand: object|null, bronnen: Array|null, grens?: object,
 *          omgeving?: object}} m
 * @returns {{alarm: boolean|null, bewakingen: Array, redenen: string[]}}
 */
export function keurAlarm({
  toestand = null, bronnen = null, grens = null, omgeving = process.env,
} = {}) {
  const g = grens || grenzen({ omgeving });
  const bewakingen = [];

  /* ── de wachtrij ───────────────────────────────────────────────────────── */
  if (!toestand || typeof toestand !== 'object') {
    bewakingen.push({
      bewaking: 'wachtrij',
      alarm: null,
      aanleiding: null,
      waarom: 'dit proces draagt geen wachtrij; daarover is langs deze weg geen uitspraak te doen',
    });
  } else {
    const diepte = Number(toestand.diepte);
    const uitz = Number(toestand.uitzonderingen);
    const redenen = [];
    /* NaN IS GEEN NUL. Een toestand zonder `diepte` mag niet als een lege rij
       lezen; dan meldt deze laag 'in orde' over een getal dat zij niet heeft. */
    const dieptGemeten = Number.isFinite(diepte);
    const uitzGemeten = Number.isFinite(uitz);
    if (dieptGemeten && diepte >= g.ALARM_RIJDIEPTE) {
      redenen.push(`de wachtrij staat op ${diepte} wachtende taken (grens ${g.ALARM_RIJDIEPTE})`);
    }
    if (uitzGemeten && uitz >= g.ALARM_UITZONDERINGEN) {
      redenen.push(`er staan ${uitz} mislukkingen in de uitzonderingenrij (grens ${g.ALARM_UITZONDERINGEN})`);
    }
    if (!dieptGemeten && !uitzGemeten) {
      bewakingen.push({
        bewaking: 'wachtrij',
        alarm: null,
        aanleiding: null,
        waarom: 'de wachtrijtoestand draagt geen diepte en geen uitzonderingentelling',
      });
    } else {
      bewakingen.push({
        bewaking: 'wachtrij',
        alarm: redenen.length > 0,
        /* DE AANLEIDING IS DE DEMPINGSSLEUTEL en draagt daarom GEEN getal: met
           het aantal erin zou elke nieuwe mislukking een nieuwe aanleiding
           zijn en zou de demping niets dempen. */
        aanleiding: redenen.length ? `wachtrij:${redenen.length > 1 ? 'beide' : (dieptGemeten && diepte >= g.ALARM_RIJDIEPTE ? 'diepte' : 'uitzonderingen')}` : null,
        waarom: redenen.length ? redenen.join('; ') : 'de wachtrij zit onder beide grenzen',
      });
    }
  }

  /* ── de bronnen ────────────────────────────────────────────────────────── */
  if (!Array.isArray(bronnen)) {
    bewakingen.push({
      bewaking: 'bronnen',
      alarm: null,
      aanleiding: null,
      waarom: 'de integratiestaat is in deze opstelling niet te lezen',
    });
  } else {
    /* ALLEEN HET ZWAARSTE GEVOLG. Een bron op MODULE_LEEG kost een blad en
       geen rapportage; daarop melden zou het alarm elke dag laten afgaan,
       want in een verse werkboom staat het halve bronregister op NOOIT. */
    const omvallers = bronnen.filter((b) => b?.gevolg === GEVOLG.RAPPORT_VALT_OM);
    const alarm = omvallers.length >= g.ALARM_BRONNEN;
    bewakingen.push({
      bewaking: 'bronnen',
      alarm,
      aanleiding: alarm ? `bronnen:${omvallers.map((b) => b.bron).sort().join(',')}` : null,
      waarom: alarm
        ? `${omvallers.length} bron(nen) met gevolg RAPPORT_VALT_OM: `
          + `${omvallers.map((b) => `${b.bron} (${b.status})`).join(', ')}. Zolang die staat, geeft `
          + 'de engine ONVOLDOENDE_DATA en komt er geen rapportage uit'
        : `geen bron met gevolg RAPPORT_VALT_OM (${bronnen.length} bron(nen) vragen aandacht om een `
          + 'lichtere reden)',
    });
  }

  /* HET SAMENVATTENDE OORDEEL IS OOK DRIETALLIG. Alles `null` betekent dat er
     niets is gemeten, en dat is geen 'geen alarm'. */
  const gemeten = bewakingen.filter((b) => b.alarm !== null);
  const alarm = gemeten.length === 0 ? null : gemeten.some((b) => b.alarm === true);

  return {
    alarm,
    bewakingen,
    redenen: bewakingen.filter((b) => b.alarm === true).map((b) => b.waarom),
    niet_gemeten: bewakingen.filter((b) => b.alarm === null).map((b) => b.bewaking),
    grenzen: g,
  };
}

/* ============================================================================
   DE DEMPING — EEN AANLEIDING PER PROCES, MET EEN TIJDSTIP
   ----------------------------------------------------------------------------
   IN HET GEHEUGEN VAN DIT PROCES, net als de uitzonderingenrij. Dat is een
   grens en geen gebrek, en zij staat in de uitkomst: na een herstart mag het
   alarm één keer opnieuw afgaan. Een bestand op schijf zou hier een tweede
   staat naast `integratiestaat.json` zetten, en die twee lopen uiteen.
   ========================================================================== */

const gemeld = new Map();

/** Alleen voor toetsen: de dempingsstand leegmaken. */
export function _vergeetMeldingen() {
  gemeld.clear();
}

/**
 * Mag deze aanleiding nu gemeld worden?
 * @returns {{mag: boolean, waarom: string, sinds_ms: number|null}}
 */
export function mag(aanleiding, { nu = Date.now(), demping = null, omgeving = process.env } = {}) {
  const grens = demping == null ? grenzen({ omgeving }).ALARM_DEMPING_MS : demping;
  const vorige = gemeld.get(String(aanleiding));
  if (vorige === undefined) return { mag: true, waarom: 'deze aanleiding is nog niet gemeld', sinds_ms: null };
  const sinds = nu - vorige;
  if (sinds >= grens) return { mag: true, waarom: `de vorige melding was ${sinds} ms terug`, sinds_ms: sinds };
  return {
    mag: false,
    waarom: `dezelfde aanleiding is ${sinds} ms terug gemeld en de demping staat op ${grens} ms`,
    sinds_ms: sinds,
  };
}

/* ============================================================================
   MELDEN — LANGS DE BESTAANDE VERZENDWEG
   ----------------------------------------------------------------------------
   DE ONTVANGER IS INTERN EN KOMT UIT DE OMGEVING. `ALARM_ONTVANGER`, zonder
   terugval: een ingebakken adres zou bij de eerste storing een melding naar
   iemand sturen die er niet om heeft gevraagd. Zonder die variabele is er geen
   bestemming en weigert deze laag met die reden — dat is een voorbereide
   activering en geen stille mislukking (§19 stap 6).

   ER STAAT GEEN KLANTGEGEVEN IN HET BERICHT. Dezelfde regel als op het
   beheerscherm: dit gaat over de MOTOR en niet over een aanvraag. Wat erin
   staat is de bewaking, de reden en de grens — en een rapport-id komt er niet
   in voor, ook niet van een mislukte taak.
   ========================================================================== */

export const ONTVANGERVARIABELE = 'ALARM_ONTVANGER';

export function bericht(uitslag, { omgeving = process.env } = {}) {
  const regels = [
    'De acquisitiemotor meldt een storing.',
    '',
    ...uitslag.bewakingen.map((b) => {
      const stand = b.alarm === true ? 'ALARM' : (b.alarm === false ? 'in orde' : 'NIET GEMETEN');
      return `${b.bewaking.toUpperCase().padEnd(10)} ${stand} — ${b.waarom}`;
    }),
    '',
    `Grenzen in deze opstelling: ${Object.entries(uitslag.grenzen).map(([k, v]) => `${k}=${v}`).join(', ')}`,
    'Elke grens is instelbaar in de omgeving; de grond per grens staat in api/rapport/alarm.js.',
    '',
    'Het volledige beeld staat op het beheerscherm, achter de beheersleutel:',
    `${omgeving.PUBLIEKE_BASIS || '(PUBLIEKE_BASIS is niet gezet)'}/beheer/`,
  ];
  return {
    onderwerp: `[Vibe] acquisitiemotor: ${uitslag.redenen.length} storing(en)`,
    tekst: regels.join('\n'),
  };
}

/**
 * Meet de motor en meld als dat nodig is.
 *
 * GOOIT NOOIT. Deze functie wordt vanuit een interval of een route aangeroepen;
 * een alarmlaag die het proces omlegt, is een storing die zij had moeten
 * melden. Elke uitkomst is een object met een reden erin.
 *
 * @param {{wachtrij?: object|null, mail?: object|null, omgeving?: object,
 *          nu?: number, staat?: object|null}} opties
 */
export async function meldAlarm({
  wachtrij = null, mail = null, omgeving = process.env, nu = Date.now(), staat = undefined,
} = {}) {
  let bronnen = null;
  try {
    const s = staat === undefined ? laadIntegratiestaat() : staat;
    bronnen = s ? bronnenMetAandacht(s) : null;
  } catch {
    /* NIET GEMETEN en geen leeg lijstje: een onleesbare staat mag niet als
       'geen bron valt om' lezen. */
    bronnen = null;
  }

  const uitslag = keurAlarm({
    toestand: wachtrij && typeof wachtrij.toestand === 'function' ? wachtrij.toestand() : null,
    bronnen,
    omgeving,
  });

  if (uitslag.alarm !== true) {
    return { verstuurd: false, uitslag, waarom: uitslag.alarm === null ? 'niets gemeten' : 'geen alarm' };
  }

  /* DE AANLEIDING IS DE SAMENVOEGING VAN DE ALARMERENDE BEWAKINGEN, zodat
     'de rij loopt vol' en 'een bron ligt eruit' apart worden gedempt. */
  const aanleiding = uitslag.bewakingen
    .filter((b) => b.alarm === true).map((b) => b.aanleiding).sort().join('|');

  const demp = mag(aanleiding, { nu, demping: uitslag.grenzen.ALARM_DEMPING_MS, omgeving });
  if (!demp.mag) return { verstuurd: false, uitslag, aanleiding, waarom: demp.waarom };

  const aan = String(omgeving[ONTVANGERVARIABELE] ?? '').trim();
  if (!aan) {
    return {
      verstuurd: false,
      uitslag,
      aanleiding,
      waarom: `er is een alarm en geen bestemming: ${ONTVANGERVARIABELE} is niet gezet. De melding `
        + 'is voorbereid en niet verstuurd',
    };
  }
  if (!mail || typeof mail.stuurOpvolging !== 'function') {
    return {
      verstuurd: false,
      uitslag,
      aanleiding,
      waarom: 'er is een alarm en geen verzendweg: dit proces draagt geen mailadapter',
    };
  }

  const b = bericht(uitslag, { omgeving });
  /* ============================================================================
     DE VERZENDING WORDT AFGEVANGEN, OOK AL VANGT DE ADAPTER ZELF AL AF
     ----------------------------------------------------------------------------
     `maakMailadapter()` vangt in `stuurOpvolging()` zijn eigen fouten en geeft
     `{ok:false, fout}` terug. Toch staat deze try hier, en dat is geen
     dubbeling: `mail` is een PARAMETER. In api/server.js is dat de echte
     adapter, maar in een toets, een proef of een toekomstige tweede
     verzendweg is het iets anders — en een object dat gooit, zou deze functie
     laten gooien. Gemeten op 5 december 2026 met een opzettelijk kapotte
     adapter: `meldAlarm()` gooide, en zij wordt uit een interval aangeroepen.
     Een alarmlaag die het proces omlegt, is de storing die zij moest melden.
     ========================================================================== */
  let uit;
  try {
    uit = await mail.stuurOpvolging({
      aan, onderwerp: b.onderwerp, tekst: b.tekst, aanleiding: `alarm|${aanleiding}`,
    });
  } catch (e) {
    return {
      verstuurd: false,
      uitslag,
      aanleiding,
      uitkomst: { ok: false, fout: String(e?.message || e) },
      waarom: `er is een alarm en de verzendweg gooide: ${e?.message || e}`,
    };
  }

  /* DE DEMPING WORDT GEZET OP EEN GESLAAGDE AANBIEDING EN NIET OP EEN POGING.
     Zou zij ook bij een mislukking worden gezet, dan dempt een kapotte
     verzendweg het alarm een uur lang — en dan zwijgt de monitoring precies
     wanneer er iets mis is. Testmodus telt WEL als geslaagd: de adapter heeft
     het bericht dan vastgelegd, en dat is wat er in die modus hoort te
     gebeuren. */
  if (uit?.ok === true) gemeld.set(aanleiding, nu);

  return { verstuurd: uit?.ok === true, uitslag, aanleiding, uitkomst: uit, waarom: null };
}

/* ============================================================================
   DE WACHT — DE AANROEPER, WANT ZONDER AANROEPER IS DIT GEEN MONITORING
   ----------------------------------------------------------------------------
   EEN LAAG MET NUL AANROEPERS IS HET PATROON DAT DEZE REPOSITORY HET VAAKST
   HEEFT GEHAD. `api/server.js` schrijft het zelf op bij de beheermount: *"Een
   laag met eigen toetsen en nul aanroepers is in deze ronde drie keer
   voorgekomen; dit was de derde."* Een alarmlaag die alleen afgaat als iemand
   een route aanroept, is geen monitoring maar een rapportje.

   `.unref()` ZOALS DE ANDERE INTERVALLEN IN DIT PROCES. Zonder dat houdt deze
   klok het proces open en sluit een CLI die de server importeert niet meer af;
   dezelfde regel staat bij het opruiminterval in api/server.js:180.

   DE EERSTE METING KOMT NA ÉÉN INTERVAL EN NIET BIJ HET STARTEN. Bij het
   starten is de rij per definitie leeg en de integratiestaat ongewijzigd; een
   meting daar zou alleen de koude start meten. Dat is precies de val die in
   deze boom op naam staat als 'een acceptatie die de lege staat meet'.
   ========================================================================== */
export const STANDAARD_WACHT_MS = 300000;

export function startAlarmwacht({
  wachtrij = null, mail = null, omgeving = process.env, intervalMs = null, log = console,
} = {}) {
  const ms = intervalMs == null
    ? grensUitOmgeving('ALARM_WACHT_MS', STANDAARD_WACHT_MS, { max: 86400000 })
    : intervalMs;

  const klok = setInterval(() => {
    meldAlarm({ wachtrij, mail, omgeving })
      .then((u) => {
        /* ALLEEN BIJ EEN ALARM EEN REGEL. Elke vijf minuten 'geen alarm'
           afdrukken maakt van een logboek een ruisbron, en dan wordt de regel
           die wél telt niet meer gelezen. */
        if (u.uitslag?.alarm !== true) return;
        log.warn?.(`[alarm] ${u.verstuurd ? 'gemeld' : 'NIET gemeld'}: `
          + `${u.uitslag.redenen.join('; ')}${u.waarom ? ` — ${u.waarom}` : ''}`);
      })
      .catch((e) => { log.warn?.(`[alarm] de alarmwacht viel om: ${e?.message || e}`); });
  }, ms);
  klok.unref?.();

  return { intervalMs: ms, stop() { clearInterval(klok); } };
}
