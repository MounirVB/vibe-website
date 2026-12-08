/* ============================================================================
   DE WACHTRIJTOESTAND OP SCHIJF — QUEUEHERSTEL (§60, post 8)
   ----------------------------------------------------------------------------
   `api/rapport/wachtrij.js` zei in zijn eigen koptekst:

     "GEEN PERSISTENTE RIJ. Bij een herstart is de rij leeg en staan de
      openstaande rapportages op IN_BEHANDELING. … `herstelOnderbroken()` zet
      ze bij het opstarten op MISLUKT, zodat niemand eeuwig op een rapportage
      wacht die nooit komt."

   GEMETEN OP 5 DECEMBER 2026: `herstelOnderbroken` bestond nergens in de
   gevolgde code — nul voorkomens buiten die ene commentaarregel. De rij werd
   bij een herstart weggegooid en de rapportages bleven voor altijd op
   IN_BEHANDELING staan. Een aanvrager die om 9:00 een rapportage aanvraagt en
   om 9:01 een herstart meemaakt, blijft tot het vervallen van zijn link op
   "IN_BEHANDELING" kijken; er komt nooit een mail en nooit een fout.

   EN `scripts/release/herstelproef.mjs` PROEFDE EEN BESTAND DAT NIEMAND
   SCHREEF. Die proef zette een `wachtrij.json` klaar, maakte hem stuk en zette
   hem terug — een volledige herstelproef op een verzonnen vorm. Dit bestand is
   de reden dat die vorm nu uit het product komt: de proef schrijft met
   `bewaarStaat()` en leest met `leesStaat()`, dus kan de vorm niet meer
   uiteenlopen met wat de keten werkelijk wegschrijft.

   ────────────────── WAT HIER MET OPZET NIET IN GAAT ─────────────────────────
   GEEN CONTACTGEGEVENS. Een taak in de wachtrij draagt `{rapport_id, aanvraag,
   contact, correlatie}` en `contact` bevat de naam en het e-mailadres van de
   aanvrager. `opslag.schoonAanvraag()` haalt die er bij het aanmaken juist uit,
   zodat een opslagmap die uitlekt geen klantenbestand is. Een wachtrijbestand
   met `contact` erin zou die grens in één regel ongedaan maken. Hier gaan
   daarom UITSLUITEND rapport-id's in.

   DAT HEEFT EEN PRIJS, en die hoort erbij te staan: zonder contactgegevens kan
   een onderbroken rapportage NIET worden afgemaakt met een mail naar de
   aanvrager. Hetzelfde geldt al voor `verwerkOpnieuw()` in index.js. Het
   herstel is dus eerlijk en niet volledig: de rapportage gaat op MISLUKT met
   een reden, zodat de aanvrager een antwoord ziet en een beheerder haar
   opnieuw kan aanbieden (§47).

   ─────────────────────────── DRIETALLIG HERSTEL ─────────────────────────────
   `herstelOnderbroken()` geeft `gemeten: true`, `false` of `null`:

     true  — er stond een leesbare toestand op schijf; wat erin stond is
             nagelopen en per rapportage afgehandeld.
     false — er stond een toestand en zij was ONLEESBAAR. Dan is er iets stuk
             en dat is een meting; er wordt niets gemuteerd.
     null  — er stond GEEN toestand. Dat is niet hetzelfde als een lege rij:
             een verse boom, een eerste start en een proces dat nooit iets in
             de rij had, geven alle drie deze uitkomst.

   EN ER WORDT NOOIT GEMUTEERD BUITEN DE TOESTAND OM. Alleen rapportages die in
   de bewaarde toestand staan, worden op MISLUKT gezet. Zonder die grens zou
   een tweede proces dat dezelfde opslag deelt, het werk van het eerste
   doodverklaren terwijl het nog loopt.
   ========================================================================== */
import {
  existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, unlinkSync,
} from 'node:fs';
import { join } from 'node:path';

import {
  WORTEL, WACHTRIJSTAAT, STATUS, geldigId, lees, markeerMislukt,
} from './opslag.js';

/** De reden die een onderbroken rapportage meekrijgt. */
export const REDEN_HERSTART = 'het proces is herstart terwijl deze rapportage in de wachtrij stond; '
  + 'zij is niet opgemaakt. Vraag haar opnieuw aan of laat een beheerder haar opnieuw aanbieden.';

export function wachtrijpad(wortel = WORTEL) {
  return join(wortel, WACHTRIJSTAAT);
}

/**
 * De toestand zoals zij op schijf gaat.
 *
 * DE VELDNAMEN KOMEN UIT DE PROEF die er al was (`diepte`, `in_behandeling`,
 * `grenzen.gelijktijdig`, `grenzen.maximaal`, `wachtend`), zodat het
 * herstelscript niet hoeft te worden herschreven om dezelfde grootheid te
 * blijven meten. `in_uitvoering` en `geschreven` zijn erbij gekomen: zonder de
 * eerste is niet te zeggen welke rapportage MIDDEN in het werk werd
 * afgebroken, en dat is juist degene die nooit meer afkomt.
 */
export function staatUitToestand({
  wachtend = [], inUitvoering = [], grenzen = {},
} = {}, { nu = Date.now() } = {}) {
  const ids = (lijst) => [...new Set(lijst)].filter((id) => geldigId(id));
  const w = ids(wachtend);
  const u = ids(inUitvoering);
  return {
    _wat: 'de wachtrijtoestand van de rapportageketen; uitsluitend rapport-id\'s, geen contactgegevens',
    geschreven: new Date(nu).toISOString(),
    diepte: w.length,
    in_behandeling: u.length,
    grenzen: {
      gelijktijdig: grenzen.gelijktijdig ?? null,
      maximaal: grenzen.rijlengte ?? grenzen.maximaal ?? null,
    },
    wachtend: w,
    in_uitvoering: u,
  };
}

/**
 * Schrijft de toestand weg, en GOOIT NOOIT.
 *
 * Een rij die niet kan volharden mag het verzoekpad niet breken: dan zou een
 * schijf die vol is een rapportageaanvraag laten mislukken die zonder deze
 * voorziening gewoon was gelukt. De reden komt terug in de uitkomst, zodat de
 * aanroeper haar in het logboek kan zetten.
 *
 * Eerst naar een tijdelijk bestand en dan `rename()`: een herstart MIDDEN in
 * het schrijven zou anders een half bestand achterlaten, en dat leest als een
 * onleesbare toestand terwijl er in werkelijkheid niets aan de hand was.
 */
export function bewaarStaat(staat, { wortel = WORTEL } = {}) {
  const pad = wachtrijpad(wortel);
  const tijdelijk = `${pad}.nieuw`;
  try {
    mkdirSync(wortel, { recursive: true });
    writeFileSync(tijdelijk, `${JSON.stringify(staat, null, 2)}\n`);
    renameSync(tijdelijk, pad);
    return { ok: true, pad };
  } catch (e) {
    try { if (existsSync(tijdelijk)) unlinkSync(tijdelijk); } catch { /* laat staan */ }
    return { ok: false, pad, waarom: String(e?.message || e) };
  }
}

export function staatBestaat({ wortel = WORTEL } = {}) {
  return existsSync(wachtrijpad(wortel));
}

/**
 * Leest de bewaarde toestand terug, of `null`.
 *
 * `null` dekt twee gevallen en `staatBestaat()` scheidt ze: er stond niets, of
 * er stond iets onleesbaars. Dat verschil bepaalt of een herstart NIET GEMETEN
 * of STUK moet melden, en die twee mogen niet op één hoop.
 */
export function leesStaat({ wortel = WORTEL } = {}) {
  const pad = wachtrijpad(wortel);
  if (!existsSync(pad)) return null;
  try {
    const o = JSON.parse(readFileSync(pad, 'utf8'));
    if (!o || typeof o !== 'object' || !Array.isArray(o.wachtend)) return null;
    return {
      ...o,
      wachtend: o.wachtend.filter((id) => geldigId(id)),
      in_uitvoering: Array.isArray(o.in_uitvoering) ? o.in_uitvoering.filter((id) => geldigId(id)) : [],
    };
  } catch {
    return null;
  }
}

/** De lege toestand — wat er staat zodra het herstel klaar is. */
export function leegStaat({ nu = Date.now() } = {}) {
  return staatUitToestand({}, { nu });
}

/**
 * Het herstel bij het opstarten.
 *
 * Wat hij doet, in deze orde:
 *   1. de bewaarde toestand lezen; is er geen of is zij onleesbaar, dan houdt
 *      het hier op en wordt er NIETS gemuteerd;
 *   2. elke rapportage uit die toestand opzoeken. Staat zij nog op
 *      IN_BEHANDELING, dan gaat zij op MISLUKT met `REDEN_HERSTART`;
 *   3. de toestand legen, zodat een tweede start niet dezelfde rapportages
 *      opnieuw doodverklaart.
 *
 * `onbekend` is een eigen uitkomst en geen fout: een id uit de toestand
 * waarvan de map is verlopen en opgeruimd, is terecht weg.
 */
export function herstelOnderbroken({ wortel = WORTEL, nu = Date.now(), log = null } = {}) {
  const bestond = staatBestaat({ wortel });
  const staat = leesStaat({ wortel });

  if (!bestond) {
    const uit = {
      gemeten: null,
      waarom: 'er staat geen wachtrijtoestand op schijf; over een vorige draai is niets te zeggen',
      hersteld: [], overgeslagen: [], onbekend: [], staat: null,
    };
    log?.('wachtrijherstel: niets gemeten', uit);
    return uit;
  }
  if (!staat) {
    const uit = {
      gemeten: false,
      waarom: `de wachtrijtoestand in ${wachtrijpad(wortel)} is onleesbaar; er is niets gemuteerd`,
      hersteld: [], overgeslagen: [], onbekend: [], staat: null,
    };
    log?.('wachtrijherstel: toestand onleesbaar', uit);
    return uit;
  }

  const hersteld = [];
  const overgeslagen = [];
  const onbekend = [];
  /* IN_UITVOERING EERST. Dat is de rapportage die midden in het werk is
     afgebroken; wie de uitvoer leest, hoort haar bovenaan te zien. */
  for (const id of [...staat.in_uitvoering, ...staat.wachtend]) {
    if (hersteld.includes(id) || overgeslagen.includes(id) || onbekend.includes(id)) continue;
    const meta = lees(id);
    if (!meta) { onbekend.push(id); continue; }
    if (meta.status !== STATUS.IN_BEHANDELING) { overgeslagen.push(id); continue; }
    markeerMislukt(id, REDEN_HERSTART);
    hersteld.push(id);
  }

  bewaarStaat(leegStaat({ nu }), { wortel });

  const uit = {
    gemeten: true,
    waarom: `${hersteld.length} onderbroken rapportage(s) op MISLUKT gezet, `
      + `${overgeslagen.length} had al een eindstatus, ${onbekend.length} bestaat niet meer`,
    hersteld, overgeslagen, onbekend, staat,
  };
  log?.('wachtrijherstel bij het opstarten', uit);
  return uit;
}
