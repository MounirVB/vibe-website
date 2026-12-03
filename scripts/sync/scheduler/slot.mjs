/* ============================================================================
   SCHEDULER — HET SLOT OP DE WERKMAP: ÉÉN CYCLUS PER WERKMAP, MET EEN
   HOUDBAARHEIDSDATUM EN EEN GEMETEN OVERNAMEREGEL
   ----------------------------------------------------------------------------
   WAT ER ZONDER DIT BESTAND GEBEURDE, en het is gemeten en niet beredeneerd.
   Twee cycli die tegelijk in dezelfde werkmap starten:

     1. `herstel()` van de tweede cyclus verklaart het gestageerde bestand van
        de EERSTE cyclus een weesbestand en schuift het naar `onderbroken/`.
        Dat bestand was niet wees: er stond een levend proces achter.
     2. De eerste cyclus faalt daarna op "bevestiging geweigerd: er staat geen
        gestageerde versie op …", krijgt een dode letter en een nieuwe
        ladderpoging voor een bron die nooit onbereikbaar was.
     3. Beide cycli melden PASS, en de verslaghash van de tweede is ongelijk
        aan `actueel.json`.
     4. `bewaarStaat()` en `bewaarLadder()` zijn een lees-wijzig-schrijf van een
        heel bestand; de laatste schrijver wist het werk van de ander.

   DRIE EIGENSCHAPPEN DIE DIT SLOT MOET HEBBEN, en ze zitten elkaar in de weg.

   A. UITSLUITING OVER PROCESSEN HEEN. `existsSync()` gevolgd door schrijven is
      precies de race die hier wordt gerepareerd: tussen de vraag en het
      antwoord past een ander proces. De enige primitieve die over processen
      heen atomair is en die een gewoon bestandssysteem geeft, is een CREATIE
      die faalt als het pad al bestaat — `openSync(pad, 'wx')` — en een
      MAPCREATIE die faalt als de map al bestaat, `mkdirSync(pad)` zonder
      `recursive`. Beide worden hier gebruikt, elk voor iets anders.

   B. GEEN PERMANENTE BLOKKADE. Dit is de valkuil van elk slot: een `kill -9`
      laat het slotbestand staan, en een slot zonder vervaldatum zet de
      scheduler daarmee voor altijd dicht. Daarom draagt het slot een
      `verloopt`-tijdstip dat elke hartslag opschuift, en daarom bestaat de
      overnameregel hieronder.

   C. DE OVERNAME MOET ÉÉN WINNAAR HEBBEN. Twee kandidaten die tegelijk een
      verlopen slot overnemen, mogen niet beide doorgaan. Een "schrijf en lees
      terug"-overname lost dat NIET op: A schrijft, A leest zichzelf terug, en
      daarna schrijft B er alsnog over — A denkt dan dat hij houder is terwijl
      B dat is. Daarom gaat de overname via een MAPCREATIE op een naam die uit
      de verlopen lease zelf wordt afgeleid: per lease kan precies één kandidaat
      die map aanmaken, en de andere krijgt EEXIST. Dat is geen afspraak maar
      een eigenschap van `mkdir`.

   WANNEER EEN SLOT OVERGENOMEN MAG WORDEN — en de eerste reden is een METING
   en geen bewering. De oude tekst in `opslag.mjs::herstel()` zei bij elke
   onderbroken taak "het proces dat hem uitvoerde bestaat niet meer". Dat was
   nooit gemeten. Hier wel:

     1. DE HOUDER IS AANTOONBAAR WEG. Staat het slot op DEZE machine, dan wordt
        met signaal 0 gevraagd of die pid nog bestaat. Signaal 0 doodt niets —
        het is de standaardmanier om naar het bestaan van een proces te vragen,
        en er wordt uitsluitend naar de pid UIT HET SLOTBESTAND gevraagd, nooit
        naar een procesnaam of een patroon. Bestaat de pid niet meer (ESRCH),
        dan is de houder weg en mag de lease direct over. Een hergebruikte pid
        leest als "leeft nog", en dat is de veilige kant: dan wordt er gewacht
        tot de lease verloopt.
     2. DE LEASE IS VERLOPEN. Een houder op een andere machine, of een pid die
        door hergebruik nog bestaat, wordt pas na `verloopt` overgenomen.
     3. HET SLOTBESTAND IS LEEG OF ONLEESBAAR. Dan is het proces omgevallen
        tussen het aanmaken en het schrijven. Zo'n bestand laten staan zou
        hetzelfde zijn als B hierboven: een slot dat niemand ooit nog opent.
        De overname gaat via dezelfde mapcreatie, met een naam die uit de
        vingerafdruk van dat bestand komt (wijzigingstijd en omvang), zodat
        twee kandidaten ook hier één winnaar hebben.

   HET TOKEN IS DE IDENTITEIT, NIET DE PID. Een pid wordt hergebruikt en zegt
   op een andere machine niets. Vrijgeven en verlengen lukken alleen met het
   token dat in het bestand staat: een proces dat zijn lease al kwijt was, mag
   het slot van de nieuwe houder niet wegnemen en niet verlengen.

   HET OVERNAMEREGISTER GROEIT EN WORDT NIET OPGERUIMD. Onder
   `<werkmap>/slot-overnames/` komt één LEGE map per overgenomen lease. Dat is
   met opzet: een oude sleutel weghalen zou een kandidaat die lang heeft
   stilgestaan opnieuw recht geven op een lease die inmiddels van een ander is.
   Een overname gebeurt alleen na een crash of een verlopen lease, dus dit zijn
   er weinig; wie ze ooit wil opruimen, doet dat met een bewaartermijn en niet
   tijdens een overname. De tweede controle hieronder (staat de lease op schijf
   nog op hetzelfde token?) is de grendel die een traag teruggekeerde kandidaat
   alsnog tegenhoudt.

   WAT DIT SLOT NIET IS. Het is geen slot over machines heen met een
   gedeeld bestandssysteem waarop `rename` niet atomair is (NFS), en het is geen
   vervanging voor een database-lease. Het bewaakt ÉÉN WERKMAP op ÉÉN
   bestandssysteem, en dat is precies de eenheid waarin deze scheduler schrijft.
   ========================================================================== */
import {
  openSync, writeSync, fsyncSync, closeSync, existsSync, readFileSync,
  statSync, mkdirSync, rmSync,
} from 'node:fs';
import { join } from 'node:path';
import { hostname } from 'node:os';
import { randomUUID, createHash } from 'node:crypto';
import { journaliseer, REGEL, schrijfAtomisch } from './opslag.mjs';

/** Hoe lang een lease geldig is zonder hartslag. */
export const SLOT = {
  /* Dertig seconden, en de hartslag schuift hem elke seconde op. Dat is ruim
     genoeg voor een pauze van de vuilnisophaler en kort genoeg om een
     weggevallen proces op een ANDERE machine niet een halve nacht te laten
     blokkeren. Op deze machine is die halve nacht er niet: daar is de pid de
     meting. */
  houdbaarheid_ms: lees('SYNC_SLOT_HOUDBAARHEID_MS', 30000, 2000, 60 * 60 * 1000),
  /* De hartslag moet ruim binnen de houdbaarheid vallen, anders verloopt een
     lease tussen twee tikken. */
  hartslag_ms: lees('SYNC_SLOT_HARTSLAG_MS', 1000, 100, 30000),
};

/**
 * Eén lezer voor een getal uit de omgeving, met een bodem en een plafond.
 *
 * `Number(process.env.X || standaard)` vangt alleen een LEGE waarde: een
 * onleesbare waarde is waarheidswaar, dus `'abc' || 30000` is `'abc'` en
 * `Number('abc')` is `NaN`. Een houdbaarheid van NaN betekent dat elke
 * vergelijking met `verloopt` onwaar is, en dan is het slot er niet. Dezelfde
 * fout is in `api/rapport/wachtrij.js` al een keer gemeten en opgeschreven.
 */
function lees(naam, standaard, bodem, plafond) {
  const ruw = process.env[naam];
  if (ruw === undefined || ruw === '') return standaard;
  const n = Number(ruw);
  if (!Number.isFinite(n)) return standaard;
  return Math.min(Math.max(Math.trunc(n), bodem), plafond);
}

export const slotpad = (o) => join(o.werkmap, 'slot.json');
const overnamemap = (o) => join(o.werkmap, 'slot-overnames');

/** Een korte, padveilige naam voor een lease. */
const leasenaam = (ruw) => createHash('sha256').update(String(ruw)).digest('hex').slice(0, 24);

/**
 * Wat staat er nu in het slotbestand?
 *
 * VIER UITKOMSTEN EN NIET TWEE, want het verschil tussen ze is precies waar een
 * slot stilletjes kan falen:
 *
 *   GEEN        er is geen slotbestand — vrij
 *   LEEG        het bestand bestaat en is nul bytes: een proces viel om tussen
 *               het aanmaken en het schrijven
 *   ONLEESBAAR  er staan bytes die geen geldige JSON met een token zijn
 *   HOUDER      een leesbare lease
 *
 * `LEEG` en `ONLEESBAAR` zijn met opzet niet samengevoegd met `GEEN`: zou dat
 * wel zo zijn, dan zou een kandidaat denken dat hij het slot vrij aantrof en
 * via `openSync(…, 'wx')` alsnog EEXIST krijgen, in een lus.
 */
export function leesSlot(o) {
  const pad = slotpad(o);
  if (!existsSync(pad)) return { staat: 'GEEN', houder: null, vingerafdruk: null };
  let st;
  try { st = statSync(pad); } catch { return { staat: 'GEEN', houder: null, vingerafdruk: null }; }
  const vingerafdruk = `${st.mtimeMs}:${st.size}`;
  if (st.size === 0) return { staat: 'LEEG', houder: null, vingerafdruk };
  let houder;
  try { houder = JSON.parse(readFileSync(pad, 'utf8')); } catch {
    return { staat: 'ONLEESBAAR', houder: null, vingerafdruk };
  }
  if (!houder || typeof houder.token !== 'string' || !houder.token) {
    return { staat: 'ONLEESBAAR', houder: null, vingerafdruk };
  }
  return { staat: 'HOUDER', houder, vingerafdruk };
}

/**
 * LEEFT DE HOUDER NOG? Een meting, met een eerlijk "niet gemeten".
 *
 * Alleen op dezelfde machine is dit te meten. Staat er een andere hostnaam in
 * het slot, dan is het antwoord NIET GEMETEN en beslist de houdbaarheidsdatum.
 * Signaal 0 doodt niets; het vraagt alleen of een pid bestaat.
 */
export function leeftHouder(houder, { nuHost = hostname() } = {}) {
  const pid = houder?.pid;
  if (!Number.isInteger(pid) || pid <= 0) {
    return { gemeten: false, leeft: null, waarom: 'het slot draagt geen bruikbare pid' };
  }
  if (houder?.hostnaam !== nuHost) {
    return {
      gemeten: false,
      leeft: null,
      waarom: `het slot staat op ${houder?.hostnaam || 'een onbekende machine'} en deze machine is ${nuHost}; `
        + 'een pid van een andere machine zegt hier niets',
    };
  }
  try {
    process.kill(pid, 0);
    return { gemeten: true, leeft: true, waarom: `signaal 0 kwam aan bij pid ${pid}` };
  } catch (e) {
    if (e.code === 'ESRCH') return { gemeten: true, leeft: false, waarom: `er is geen proces met pid ${pid}` };
    if (e.code === 'EPERM') {
      return { gemeten: true, leeft: true, waarom: `pid ${pid} bestaat en is van een andere eigenaar` };
    }
    return { gemeten: false, leeft: null, waarom: `signaal 0 gaf ${e.code || e.message}` };
  }
}

function eigenRecord({ token, cyclus, nu, houdbaarheidMs }) {
  return {
    token,
    pid: process.pid,
    hostnaam: hostname(),
    cyclus: cyclus || null,
    gestart: new Date(nu).toISOString(),
    gestart_ms: nu,
    vernieuwd_ms: nu,
    houdbaarheid_ms: houdbaarheidMs,
    verloopt_ms: nu + houdbaarheidMs,
    verloopt: new Date(nu + houdbaarheidMs).toISOString(),
  };
}

/**
 * HET SLOT NEMEN. Dit is de enige functie die een cyclus mag laten beginnen.
 *
 * @returns {{ok: true, token: string, houder: object, overgenomen: object|null}
 *          |{ok: false, reden: string, waarom: string, houder: object|null}}
 */
export function neemSlot(o, {
  cyclus = null, nu = Date.now(), houdbaarheidMs = SLOT.houdbaarheid_ms, token = randomUUID(),
} = {}) {
  const pad = slotpad(o);
  mkdirSync(o.werkmap, { recursive: true });
  const record = eigenRecord({ token, cyclus, nu, houdbaarheidMs });
  const tekst = `${JSON.stringify(record, null, 2)}\n`;

  /* ---- 1 · het vrije geval: creëren of falen, in één stap ---- */
  try {
    const fd = openSync(pad, 'wx');
    try {
      writeSync(fd, tekst);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    journaliseer(o, REGEL.SLOT_GENOMEN, {
      cyclus: record.cyclus, token, pid: record.pid, hostnaam: record.hostnaam, verloopt: record.verloopt,
    });
    return { ok: true, token, houder: record, overgenomen: null };
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
  }

  /* ---- 2 · er ligt een slot: mag het over? ---- */
  const gelezen = leesSlot(o);
  if (gelezen.staat === 'GEEN') {
    /* Tussen de EEXIST en deze leesactie is het slot vrijgegeven. Eén keer
       opnieuw proberen, met hetzelfde token; lukt dat ook niet, dan is er
       inmiddels een nieuwe houder en dat is een eerlijk BEZET. */
    return neemSlotNogEenKeer(o, { cyclus, nu, houdbaarheidMs, token });
  }

  const beoordeling = beoordeel(gelezen, { nu });
  if (!beoordeling.mag_over) {
    journaliseer(o, REGEL.SLOT_GEWEIGERD, {
      cyclus: cyclus || null,
      waarom: beoordeling.waarom,
      houder_token: gelezen.houder?.token || null,
      houder_pid: gelezen.houder?.pid ?? null,
      houder_cyclus: gelezen.houder?.cyclus || null,
      verloopt: gelezen.houder?.verloopt || null,
    });
    return { ok: false, reden: beoordeling.reden, waarom: beoordeling.waarom, houder: gelezen.houder };
  }

  /* ---- 3 · de overname, met mkdir als uitsluiting ---- */
  const sleutel = leasenaam(beoordeling.leasesleutel);
  mkdirSync(overnamemap(o), { recursive: true });
  try {
    mkdirSync(join(overnamemap(o), sleutel));
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
    journaliseer(o, REGEL.SLOT_GEWEIGERD, {
      cyclus: cyclus || null,
      waarom: 'een andere kandidaat heeft deze verlopen lease al overgenomen',
      houder_token: gelezen.houder?.token || null,
      lease: sleutel,
    });
    return {
      ok: false,
      reden: 'OVERNAME_VERLOREN',
      waarom: 'een andere kandidaat heeft deze verlopen lease al overgenomen',
      houder: gelezen.houder,
    };
  }

  /* DE TWEEDE CONTROLE, en hij is er voor de kandidaat die láng heeft
     stilgestaan. De mapcreatie sluit alle kandidaten van DEZE lease uit; een
     kandidaat die een lease van twee leases terug in zijn hand heeft, zou zijn
     map wél kunnen maken. Daarom moet de lease op schijf nog steeds dezelfde
     zijn als de lease waarop de kandidaat zijn recht baseert. */
  const nogmaals = leesSlot(o);
  const zelfdeLease = nogmaals.staat === gelezen.staat
    && (gelezen.staat === 'HOUDER'
      ? nogmaals.houder?.token === gelezen.houder?.token
      : nogmaals.vingerafdruk === gelezen.vingerafdruk);
  if (!zelfdeLease) {
    journaliseer(o, REGEL.SLOT_GEWEIGERD, {
      cyclus: cyclus || null,
      waarom: 'de lease op schijf veranderde tijdens de overname',
      houder_token: nogmaals.houder?.token || null,
      lease: sleutel,
    });
    return {
      ok: false,
      reden: 'LEASE_VERANDERDE',
      waarom: 'de lease op schijf veranderde tijdens de overname; een andere houder was eerder',
      houder: nogmaals.houder,
    };
  }

  schrijfAtomisch(pad, tekst);
  const van = {
    token: gelezen.houder?.token || null,
    pid: gelezen.houder?.pid ?? null,
    hostnaam: gelezen.houder?.hostnaam || null,
    cyclus: gelezen.houder?.cyclus || null,
    staat: gelezen.staat,
    waarom: beoordeling.waarom,
  };
  journaliseer(o, REGEL.SLOT_OVERGENOMEN, {
    cyclus: record.cyclus, token, pid: record.pid, verloopt: record.verloopt, van, lease: sleutel,
  });
  return { ok: true, token, houder: record, overgenomen: van };
}

/** Eén herhaling na een slot dat tussen twee stappen verdween. */
function neemSlotNogEenKeer(o, { cyclus, nu, houdbaarheidMs, token }) {
  const pad = slotpad(o);
  const record = eigenRecord({ token, cyclus, nu, houdbaarheidMs });
  try {
    const fd = openSync(pad, 'wx');
    try {
      writeSync(fd, `${JSON.stringify(record, null, 2)}\n`);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    journaliseer(o, REGEL.SLOT_GENOMEN, {
      cyclus: record.cyclus, token, pid: record.pid, hostnaam: record.hostnaam, verloopt: record.verloopt,
    });
    return { ok: true, token, houder: record, overgenomen: null };
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
    const nogmaals = leesSlot(o);
    journaliseer(o, REGEL.SLOT_GEWEIGERD, {
      cyclus: cyclus || null,
      waarom: 'het slot was net vrij en is door een ander proces genomen',
      houder_token: nogmaals.houder?.token || null,
    });
    return {
      ok: false,
      reden: 'BEZET',
      waarom: 'het slot was net vrij en is door een ander proces genomen',
      houder: nogmaals.houder,
    };
  }
}

/** Mag deze lease over, en op welke sleutel? */
function beoordeel(gelezen, { nu }) {
  if (gelezen.staat === 'LEEG' || gelezen.staat === 'ONLEESBAAR') {
    return {
      mag_over: true,
      reden: null,
      waarom: `het slotbestand is ${gelezen.staat === 'LEEG' ? 'nul bytes' : 'geen leesbare lease'}; `
        + 'het proces viel om tussen het aanmaken en het schrijven',
      leasesleutel: `kapot:${gelezen.staat}:${gelezen.vingerafdruk}`,
    };
  }
  const h = gelezen.houder;
  const leven = leeftHouder(h);
  if (leven.gemeten && leven.leeft === false) {
    return {
      mag_over: true,
      reden: null,
      waarom: `de houder is aantoonbaar weg: ${leven.waarom}`,
      leasesleutel: `dood:${h.token}`,
    };
  }
  const verloopt = Number(h.verloopt_ms);
  if (!Number.isFinite(verloopt)) {
    return {
      mag_over: true,
      reden: null,
      waarom: 'het slot draagt geen bruikbare houdbaarheidsdatum',
      leasesleutel: `zonderdatum:${h.token}`,
    };
  }
  if (verloopt <= nu) {
    return {
      mag_over: true,
      reden: null,
      waarom: `de lease verliep op ${h.verloopt} en het is nu ${new Date(nu).toISOString()}`
        + ` (${leven.gemeten ? leven.waarom : `leven niet gemeten: ${leven.waarom}`})`,
      leasesleutel: `verlopen:${h.token}:${verloopt}`,
    };
  }
  return {
    mag_over: false,
    reden: 'BEZET',
    waarom: `cyclus ${h.cyclus || '(zonder naam)'} van pid ${h.pid} op ${h.hostnaam} houdt het slot tot `
      + `${h.verloopt}; ${leven.gemeten ? leven.waarom : `leven niet gemeten: ${leven.waarom}`}`,
    leasesleutel: null,
  };
}

/**
 * DE LEASE OPSCHUIVEN. Alleen de houder van het token mag dat.
 *
 * Lukt dit niet, dan is de lease kwijt en moet de aanroeper dat MELDEN in
 * plaats van doorgaan alsof hij alleen is. Een hartslag die zijn eigen
 * mislukking inslikt, is erger dan geen hartslag: dan staat er een slot op
 * naam van iemand anders en denkt dit proces nog dat het alleen is.
 */
export function vernieuwSlot(o, token, { nu = Date.now(), houdbaarheidMs = SLOT.houdbaarheid_ms } = {}) {
  const gelezen = leesSlot(o);
  if (gelezen.staat !== 'HOUDER') {
    return { ok: false, reden: 'SLOT_WEG', waarom: `het slotbestand is ${gelezen.staat}`, houder: null };
  }
  if (gelezen.houder.token !== token) {
    return {
      ok: false,
      reden: 'NIET_DE_HOUDER',
      waarom: `het slot staat op token ${gelezen.houder.token} en niet op ${token}`,
      houder: gelezen.houder,
    };
  }
  const nieuw = {
    ...gelezen.houder,
    vernieuwd_ms: nu,
    houdbaarheid_ms: houdbaarheidMs,
    verloopt_ms: nu + houdbaarheidMs,
    verloopt: new Date(nu + houdbaarheidMs).toISOString(),
  };
  schrijfAtomisch(slotpad(o), `${JSON.stringify(nieuw, null, 2)}\n`);
  return { ok: true, houder: nieuw };
}

/**
 * HET SLOT VRIJGEVEN, en alleen als het nog het eigen slot is.
 *
 * Een proces dat zijn lease is kwijtgeraakt — omdat het te lang stilstond en
 * een ander hem overnam — mag het slot van die nieuwe houder niet weghalen.
 * Zou het dat wel doen, dan is het slot precies in het gevaarlijkste moment
 * open: terwijl er een cyclus loopt.
 */
export function geefSlotVrij(o, token, { cyclus = null } = {}) {
  const gelezen = leesSlot(o);
  if (gelezen.staat === 'GEEN') {
    return { ok: false, reden: 'SLOT_WEG', waarom: 'er is geen slotbestand om vrij te geven' };
  }
  if (gelezen.staat !== 'HOUDER' || gelezen.houder.token !== token) {
    journaliseer(o, REGEL.SLOT_KWIJT, {
      cyclus,
      token,
      waarom: gelezen.staat === 'HOUDER'
        ? `het slot staat inmiddels op token ${gelezen.houder.token}; dit proces geeft het NIET vrij`
        : `het slotbestand is ${gelezen.staat}; dit proces geeft het NIET vrij`,
    });
    return {
      ok: false,
      reden: 'NIET_DE_HOUDER',
      waarom: 'het slot staat niet meer op dit token; het wordt met opzet niet weggehaald',
      houder: gelezen.houder,
    };
  }
  rmSync(slotpad(o), { force: true });
  journaliseer(o, REGEL.SLOT_VRIJGEGEVEN, { cyclus: cyclus || gelezen.houder.cyclus || null, token });
  return { ok: true };
}
