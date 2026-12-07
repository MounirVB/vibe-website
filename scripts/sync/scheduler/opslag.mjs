/* ============================================================================
   SCHEDULER — DE PERSISTENTE LAAG: JOURNAAL, TAAKSTAAT EN VERSIEBEWARING
   ----------------------------------------------------------------------------
   DIT IS DE EIGENSCHAP DIE DE BESTAANDE WACHTRIJ NIET HEEFT, en zij zegt dat
   zelf. `api/rapport/wachtrij.js` draagt in zijn eigen kop:

       "4. GEEN PERSISTENTE RIJ. Bij een herstart is de rij leeg en staan de
           openstaande rapportages op IN_BEHANDELING. Dat is een bewuste grens
           van deze fase."

   Voor een rapportage is dat verdedigbaar: een aanvrager kan opnieuw op de
   knop drukken. Voor een BRONSYNCHRONISATIE niet. Een synchronisatie die
   halverwege afbreekt, laat een half bestand achter dat er volledig uitziet,
   en daarna rekent elke rapportage met gegevens die niemand heeft gezien.

   DE ENIGE INVARIANT DIE HIER BEWAAKT WORDT, en alles eronder dient haar:

       `actueel.json` VERWIJST NOOIT NAAR EEN ONVOLLEDIGE VERSIE.

   Hoe dat wordt bereikt — en waarom de volgorde van deze drie stappen de hele
   garantie is:

     1. STAGEREN. De nieuwe waarde gaat naar `stage/<taak>.json`. Dat pad wordt
        door niemand gelezen. Valt het proces hier om, dan is er een weesbestand
        en verder niets.
     2. BEVESTIGEN. De gestageerde bytes worden OPNIEUW van schijf gelezen,
        geparseerd en gehasht. Pas als die hash gelijk is aan de hash die bij
        het stageren is berekend, wordt het bestand naar
        `versies/<inhoudshash>.json` hernoemd. Een half weggeschreven bestand
        haalt deze stap per definitie niet.
     3. AANWIJZEN. Nu pas wordt `actueel.json` vervangen, en ook dat via
        tmp + fsync + rename. Een lezer ziet of de oude of de nieuwe aanwijzing,
        nooit een halve.

   `herstel()` ruimt na een herstart op: weesbestanden onder `stage/` gaan naar
   `onderbroken/` met de reden, taken die op UITVOEREND stonden worden
   ONDERBROKEN, een aanwijzing naar een verdwenen versie valt terug op de
   nieuwste versie die er nog wél heel is, en weesbestanden onder
   `afgeleiden/<laag>/stage/` gaan naar `afgeleiden/<laag>/onderbroken/`. Niets
   daarvan is stil: elke stap komt in het journaal.

   WIE `herstel()` MAG AANROEPEN, en dat is sinds deze ronde een harde regel.
   Hij verklaart ÉLK bestand onder `stage/` een weesbestand en ÉLKE taak op
   AANGEBODEN of UITVOEREND onderbroken. Naast een LEVENDE cyclus is dat
   verwoestend: gemeten schoof een tweede cyclus de stage van de eerste naar
   `onderbroken/`, waarna die eerste faalde op "bevestiging geweigerd" en een
   dode letter plus een nieuwe ladderpoging kreeg voor een bron die nooit weg
   was. `draaiCyclus()` roept `herstel()` daarom pas aan NA het nemen van het
   slot uit `slot.mjs`, en geeft mee wat er over de vorige houder is GEMETEN.

   WAT HIER MET OPZET NIET STAAT: een opruimbeleid. Oude versies blijven. Dat is
   de eis "de historische versie blijft bestaan"; wie ze ooit wil opruimen, doet
   dat met een besluit en een bewaartermijn, zoals `opslag.js::ruimVerlopenOp()`
   dat voor rapportages doet.
   ========================================================================== */
import {
  mkdirSync, existsSync, readFileSync, readdirSync, renameSync, rmSync,
  openSync, writeSync, fsyncSync, closeSync, appendFileSync, statSync,
} from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inhoudshash } from '../../rapport/actualisatie.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..', '..');

/**
 * Waar de scheduler zijn staat bewaart.
 *
 * Standaard een puntmap in de repositoriewortel, dezelfde conventie als
 * `api/rapport/opslag.js` (`.rapporten`). Met `SYNC_WERKMAP` of met
 * `--werkmap` is hij te verplaatsen, en dat is wat de toetsen doen: die werken
 * in een verse map per toets, zodat twee sessies elkaars staat niet zien.
 */
export const STANDAARD_WERKMAP = process.env.SYNC_WERKMAP || join(WORTEL, '.sync');

/** De soorten journaalregels. Een regel met een andere soort is een fout. */
export const REGEL = {
  CYCLUS_START: 'CYCLUS_START',
  CYCLUS_EINDE: 'CYCLUS_EINDE',
  TAAK_AANGEBODEN: 'TAAK_AANGEBODEN',
  TAAK_DUBBEL: 'TAAK_DUBBEL',
  TAAK_GESTART: 'TAAK_GESTART',
  TAAK_GEREED: 'TAAK_GEREED',
  TAAK_MISLUKT: 'TAAK_MISLUKT',
  TAAK_HERKANSING: 'TAAK_HERKANSING',
  TAAK_AFGEWEZEN: 'TAAK_AFGEWEZEN',
  TAAK_ONDERBROKEN: 'TAAK_ONDERBROKEN',
  TEMPO_GEWACHT: 'TEMPO_GEWACHT',
  OPHAAL_GEDAAN: 'OPHAAL_GEDAAN',
  VALIDATIE_GOED: 'VALIDATIE_GOED',
  VALIDATIE_FOUT: 'VALIDATIE_FOUT',
  VERSIE_GESTAGEERD: 'VERSIE_GESTAGEERD',
  VERSIE_BEVESTIGD: 'VERSIE_BEVESTIGD',
  VERSIE_VERWORPEN: 'VERSIE_VERWORPEN',
  ONGEWIJZIGD: 'ONGEWIJZIGD',
  WIJZIGING: 'WIJZIGING',
  AFHANKELIJKEN: 'AFHANKELIJKEN',
  PROFIEL_HERBEREKEND: 'PROFIEL_HERBEREKEND',
  PROFIEL_OVERGESLAGEN: 'PROFIEL_OVERGESLAGEN',
  UITGIFTE_BESCHERMD: 'UITGIFTE_BESCHERMD',
  /* De vier afgeleide lagen die §34 na de gebiedsprofielen noemt. Drie soorten
     en niet één: een laag die ONGEWIJZIGD terugkomt is iets anders dan een laag
     die MISLUKTE, en een verworpen momentopname is weer iets anders dan beide —
     die laatste betekent dat de bevestiging een halve berekening heeft
     tegengehouden, en dat is het bewijs van de grendel uit §37. */
  AFGELEIDE_BIJGEWERKT: 'AFGELEIDE_BIJGEWERKT',
  AFGELEIDE_MISLUKT: 'AFGELEIDE_MISLUKT',
  AFGELEIDE_VERWORPEN: 'AFGELEIDE_VERWORPEN',
  /* DE HERBOUWKETEN VAN §35, drie soorten en niet één. `AFHANKELIJKEN`
     hierboven is het PLAN; deze drie zijn de UITVOERING ervan, en zij staan
     los omdat een gemeld plan jarenlang voor een uitvoering is doorgegaan.
     GEWEIGERD is nadrukkelijk geen MISLUKT: het eerste is een grens die werkt
     (een publicatiestap hoort bij een mens), het tweede is een stap die
     draaide en fout ging — of die gegevens wegnam en is teruggedraaid. */
  HERBOUW_UITGEVOERD: 'HERBOUW_UITGEVOERD',
  HERBOUW_GEWEIGERD: 'HERBOUW_GEWEIGERD',
  HERBOUW_MISLUKT: 'HERBOUW_MISLUKT',
  HERSTEL_WEESSTAGE: 'HERSTEL_WEESSTAGE',
  HERSTEL_TAAK: 'HERSTEL_TAAK',
  HERSTEL_TERUGVAL: 'HERSTEL_TERUGVAL',
  DODE_LETTER: 'DODE_LETTER',
  /* DE LICENTIE ALS EIGEN GEVAL, en twee soorten en niet één. Een gewijzigd
     gebruiksrecht is een gebeurtenis van de bron; het AKKOORD erop is een
     handeling van een mens. Wie die twee op één soort zet, kan later niet
     nalezen wie wat heeft geaccepteerd. Zie `licentieoordeel()` in
     detectie.mjs en `licentiewachtstand()` hieronder. */
  LICENTIE_GEWIJZIGD: 'LICENTIE_GEWIJZIGD',
  LICENTIE_AKKOORD: 'LICENTIE_AKKOORD',
  /* HET SLOT OP DE WERKMAP, vijf soorten en niet één. Een slot dat alleen
     "genomen" en "vrijgegeven" journaliseert, verzwijgt precies de twee regels
     die een beheerder nodig heeft: dat een cyclus NIET is gedraaid omdat een
     ander proces bezig was, en dat een lease van een weggevallen proces is
     OVERGENOMEN. `SLOT_KWIJT` is de derde: een proces dat merkt dat zijn eigen
     lease niet meer op zijn naam staat. Zie slot.mjs. */
  SLOT_GENOMEN: 'SLOT_GENOMEN',
  SLOT_OVERGENOMEN: 'SLOT_OVERGENOMEN',
  SLOT_GEWEIGERD: 'SLOT_GEWEIGERD',
  SLOT_VRIJGEGEVEN: 'SLOT_VRIJGEGEVEN',
  SLOT_KWIJT: 'SLOT_KWIJT',
};

/** De statussen van een taak in de taakstaat. */
export const TAAKSTATUS = {
  AANGEBODEN: 'AANGEBODEN',
  UITVOEREND: 'UITVOEREND',
  GEREED: 'GEREED',
  MISLUKT: 'MISLUKT',
  ONDERBROKEN: 'ONDERBROKEN',
  AFGEWEZEN: 'AFGEWEZEN',
};

/* Een bronsleutel of taak-id wordt een PADDEEL. Een sleutel uit een
   configuratie mag nooit rechtstreeks een pad worden; dezelfde regel staat in
   `api/rapport/opslag.js::geldigId()`. */
const VEILIG = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,80}$/;
function veilig(deel, wat) {
  if (typeof deel !== 'string' || !VEILIG.test(deel) || deel.includes('..')) {
    throw new Error(`'${deel}' is geen geldige ${wat}: alleen letters, cijfers, punt, liggend streepje en koppelteken`);
  }
  return deel;
}

/* ============================================================== de werkmap */

export function opslag({ werkmap: gegeven = null } = {}) {
  /* `|| STANDAARD_WERKMAP` en niet een standaardparameter: een aanroeper die
     `{ werkmap: null }` doorgeeft — bijvoorbeeld een CLI-vlag die niet is
     meegegeven — zou met een standaardparameter een `join(null, …)` krijgen en
     een stapeldump in plaats van de standaardmap. */
  const werkmap = gegeven || STANDAARD_WERKMAP;
  const o = {
    werkmap,
    journaalpad: join(werkmap, 'journaal.ndjson'),
    taakstaatpad: join(werkmap, 'taakstaat.json'),
    dodeletterpad: join(werkmap, 'dode-letters.json'),
    retrypad: join(werkmap, 'retrystaat.json'),
  };
  mkdirSync(join(werkmap, 'bronnen'), { recursive: true });
  mkdirSync(join(werkmap, 'profielen'), { recursive: true });
  return o;
}

const bronmap = (o, bron) => join(o.werkmap, 'bronnen', veilig(bron, 'bronsleutel'));

/* ====================================================== atomisch schrijven */

/**
 * Schrijf en hernoem, met een fsync ertussen.
 *
 * `renameSync` is op één bestandssysteem atomair: een lezer ziet de oude of de
 * nieuwe inhoud. Maar een rename van een bestand waarvan de bytes nog in de
 * paginacache staan, kan na een stroomstoring een LEEG bestand opleveren — de
 * naam is dan al wel duurzaam. Daarom eerst `fsyncSync` op de
 * bestandsdescriptor en pas daarna hernoemen. Dat is het verschil tussen
 * "atomair" en "duurzaam", en alleen de combinatie draagt de invariant.
 */
export function schrijfAtomisch(pad, tekst) {
  mkdirSync(dirname(pad), { recursive: true });
  const tijdelijk = `${pad}.nieuw-${process.pid}`;
  const fd = openSync(tijdelijk, 'w');
  try {
    writeSync(fd, tekst);
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  renameSync(tijdelijk, pad);
  return pad;
}

function leesJson(pad, terugval = null) {
  if (!existsSync(pad)) return terugval;
  try {
    return JSON.parse(readFileSync(pad, 'utf8'));
  } catch {
    return terugval;
  }
}

/* ================================================================ journaal */

/**
 * Eén regel in het journaal. Append-only NDJSON.
 *
 * WAAROM NDJSON EN GEEN JSON-ARRAY. Een array moet bij elke regel opnieuw
 * worden weggeschreven, en dan is de journaalschrijver zelf een plek waar een
 * afgebroken proces het geheugen van het systeem kan wissen. Een
 * append-only-bestand kan bij een crash hoogstens een halve laatste regel
 * hebben; `journaal()` laat die regel vallen en meldt dat.
 */
export function journaliseer(o, soort, velden = {}) {
  if (!Object.hasOwn(REGEL, soort)) {
    throw new Error(`'${soort}' is geen journaalsoort; bekend zijn ${Object.keys(REGEL).join(', ')}`);
  }
  /* `soort` STAAT ACHTERAAN, en dat is een gemeten fout en geen stijlkeuze.
     Hij stond vooraan, en een aanroeper die een veld `soort` meegaf — de
     ophaalwijze, de foutsoort — overschreef daarmee de SOORT VAN DE
     JOURNAALREGEL. Gevolg: het journaal bevatte regels van soort `BESTAND` en
     `PERMANENT`, en de regel `OPHAAL_GEDAAN` was nergens te vinden. Een
     journaal waarin een gebeurtenis van naam verandert, is geen journaal. De
     toets `het journaal mist OPHAAL_GEDAAN` vond dit. */
  const regel = { t: new Date().toISOString(), ...velden, soort };
  mkdirSync(dirname(o.journaalpad), { recursive: true });
  appendFileSync(o.journaalpad, `${JSON.stringify(regel)}\n`);
  return regel;
}

/**
 * Het journaal terug, met de onleesbare staart apart.
 *
 * Een afgekapte laatste regel wordt NIET stil weggelaten: hij komt terug in
 * `kapot`, want een journaal dat zijn eigen schade verzwijgt, is geen journaal.
 */
export function journaal(o, { soort = null, bron = null } = {}) {
  if (!existsSync(o.journaalpad)) return { regels: [], kapot: 0 };
  const regels = [];
  let kapot = 0;
  for (const r of readFileSync(o.journaalpad, 'utf8').split('\n')) {
    if (!r.trim()) continue;
    try {
      regels.push(JSON.parse(r));
    } catch {
      kapot += 1;
    }
  }
  const soorten = soort ? new Set(Array.isArray(soort) ? soort : [soort]) : null;
  return {
    regels: regels.filter((r) => (!soorten || soorten.has(r.soort)) && (!bron || r.bron === bron)),
    kapot,
  };
}

/* =============================================================== taakstaat */

export function taakstaat(o) {
  return leesJson(o.taakstaatpad, {});
}

/**
 * Een taak vastleggen. De staat wordt in zijn geheel atomair herschreven.
 *
 * Dat is traag bij duizenden taken en precies goed bij tientallen: deze
 * scheduler plant per cyclus één taak per bron, en het register kent 25
 * bronnen. Zou dat ooit duizenden worden, dan is het journaal de bron van
 * waarheid en wordt deze staat een projectie — niet andersom.
 */
export function zetTaak(o, taakId, velden) {
  veilig(taakId, 'taak-id');
  const staat = taakstaat(o);
  staat[taakId] = { ...(staat[taakId] || {}), taak_id: taakId, ...velden, bijgewerkt: new Date().toISOString() };
  schrijfAtomisch(o.taakstaatpad, `${JSON.stringify(staat, null, 2)}\n`);
  return staat[taakId];
}

export function leesTaak(o, taakId) {
  return taakstaat(o)[taakId] || null;
}

/**
 * Is deze taak al afgerond? Dan niet opnieuw uitvoeren — IDEMPOTENCY.
 *
 * De bestaande `Wachtrij.bied()` kent deze vraag niet: hij duwt elke
 * aanbieding in de rij, ook als het exact dezelfde taak is. Voor een
 * rapportage-aanvraag is dat juist (twee aanvragers mogen hetzelfde pand
 * vragen); voor een synchronisatietaak is het een dubbele ronde verzoeken naar
 * een bron van een derde.
 */
export function isAlGedaan(o, taakId) {
  const t = leesTaak(o, taakId);
  return Boolean(t && t.status === TAAKSTATUS.GEREED);
}

/* ============================================================ dode letters */

/**
 * De dead-letter-wachtrij, persistent.
 *
 * `Wachtrij.uitzonderingen` doet dit al in het geheugen, met een plafond van
 * 200 en zonder iets op schijf. Die lijst is na een herstart leeg, en dan is
 * een bron die drie nachten achter elkaar mislukte 's ochtends niet van een
 * bron te onderscheiden die nog nooit heeft gelopen.
 */
export function dodeLetters(o) {
  return leesJson(o.dodeletterpad, []);
}

export function zetDodeLetter(o, {
  bron, taak_id: taakId, taaksleutel = null, waarom, pogingen = null, soort = null,
}) {
  const lijst = dodeLetters(o);
  lijst.push({
    bron: bron || null,
    /* DE TAAKSLEUTEL ERBIJ, EN DAT IS EEN REPARATIE EN GEEN AANVULLING. Het
       taakregister kan twee taken op één bron hebben (`cbs_vestigingen` en
       `cbs_bedrijfstakken` dragen beide bron `cbs`). Zonder dit veld is een
       dode letter alleen aan een bron te binden, en dan wist de GESLAAGDE taak
       de dode letter van de MISLUKTE. Gemeten: één DODE_LETTER-regel in het
       journaal en nul dode letters op schijf. */
    taaksleutel: taaksleutel || null,
    taak_id: taakId || null,
    waarom: String(waarom || 'onbekende fout'),
    pogingen,
    soort,
    wanneer: new Date().toISOString(),
  });
  schrijfAtomisch(o.dodeletterpad, `${JSON.stringify(lijst, null, 2)}\n`);
  journaliseer(o, REGEL.DODE_LETTER, {
    bron: bron || null, taaksleutel: taaksleutel || null, taak_id: taakId || null,
    foutsoort: soort, waarom: String(waarom),
  });
  return lijst;
}

/**
 * Een dode letter wissen — PER TAAK en niet per bron.
 *
 * DRIE GEVALLEN, en ze zijn met opzet apart, want het verschil tussen een
 * ontbrekende en een lege taaksleutel is hier het verschil tussen een dode
 * letter die blijft staan en één die stil verdwijnt:
 *
 *   `taaksleutel` gegeven      alleen de regels van DIE taak van DIE bron gaan
 *                              weg. Een andere taak van dezelfde bron houdt
 *                              zijn eigen dode letter.
 *   `ookNaamloos` aan          daarbij gaan ook de regels van deze bron weg die
 *                              GEEN taaksleutel dragen. Dat zijn de regels van
 *                              vóór dit veld bestond, en zij zijn niet aan een
 *                              taak toe te rekenen. De aanroeper mag dit alleen
 *                              aanzetten als in deze cyclus GEEN ENKELE taak
 *                              van deze bron is mislukt — anders zou een oude
 *                              regel verdwijnen op het succes van een andere
 *                              taak, en dat is precies de fout die hierboven
 *                              is gerepareerd.
 *   geen van beide             er wordt niets gewist. Een aanroeper die alleen
 *                              een bron weet, weet niet genoeg; stil alles van
 *                              die bron wissen was de oude, kapotte regel.
 */
export function wisDodeLetter(o, bron, { taaksleutel = null, ookNaamloos = false } = {}) {
  const lijst = dodeLetters(o).filter((d) => {
    if (d.bron !== bron) return true;
    if (d.taaksleutel === null || d.taaksleutel === undefined) return !ookNaamloos;
    return d.taaksleutel !== taaksleutel;
  });
  schrijfAtomisch(o.dodeletterpad, `${JSON.stringify(lijst, null, 2)}\n`);
  return lijst;
}

/* ====================================================== licentiewachtstand */

/** De bestandsnaam van de wachtstand, zodat een toets hem niet hoeft te raden. */
export const LICENTIEWACHTSTAND = 'licentie-wachtstand.json';

const licentiepad = (o) => join(o.werkmap, LICENTIEWACHTSTAND);

/**
 * DE PUBLICATIEPOORT BIJ EEN LICENTIEWIJZIGING, en zij staat hier bij de dode
 * letters omdat zij dezelfde soort staat is: persistente werkmapstaat die een
 * volgende cyclus moet kunnen lezen.
 *
 * WAAROM ZIJ MOET BLIJVEN STAAN. Een licentiewijziging is precies ÉÉN cyclus
 * lang te zien: in de volgende ronde is de nieuwe licentie de BEKENDE licentie,
 * de inhoudshash is gelijk, en `vergelijk()` meldt ONGEWIJZIGD. Zonder iets op
 * schijf zou de cyclus dan weer groen zijn en zou de wijziging ongemerkt zijn
 * gepasseerd — hetzelfde patroon als de dode letter die na een herstart leeg
 * was (zie `dodeLetters()`).
 *
 * WAAROM ZIJ NIET IN `licentiepoort.mjs` STAAT. Er zijn in deze repository al
 * twee bestanden met die naam — `scripts/rapport/licentiepoort.mjs` voor het
 * gerenderde rapport en `scripts/authority/producten/licentiepoort.mjs` voor de
 * Authority-producten. Een derde ernaast wordt de zwakste van de drie, want hij
 * erft geen verbetering van de andere twee.
 */
export function licentiewachtstand(o) {
  return leesJson(licentiepad(o), []);
}

/**
 * Een licentiewijziging in de wachtstand zetten. PER TAAKSLEUTEL.
 *
 * Twee taken kunnen dezelfde bron hebben (`cbs_vestigingen` en
 * `cbs_bedrijfstakken` dragen beide bron `cbs`), en hun registers kunnen een
 * verschillende licentie dragen. Een wachtstand per BRON zou de ene taak op het
 * akkoord van de andere laten passeren — dezelfde fout die bij de dode letters
 * is gerepareerd.
 */
export function zetLicentiewachtstand(o, {
  taaksleutel, bron = null, stand, was = null, nu = null, velden = {}, waarom = null,
}) {
  veilig(taaksleutel, 'taaksleutel');
  const lijst = licentiewachtstand(o).filter((x) => x.taaksleutel !== taaksleutel);
  lijst.push({
    taaksleutel,
    bron: bron || taaksleutel,
    stand,
    was,
    nu,
    velden,
    waarom: waarom || null,
    sinds: new Date().toISOString(),
  });
  schrijfAtomisch(licentiepad(o), `${JSON.stringify(lijst, null, 2)}\n`);
  return lijst;
}

/**
 * Een wachtstand opheffen — ALLEEN met een grond.
 *
 * Een poort die opengaat zonder dat iemand opschrijft waarom, is geen poort.
 * De grond komt in `journaal.ndjson` terecht, zodat later na te lezen is wie
 * welk gebruiksrecht heeft geaccepteerd.
 */
export function wisLicentiewachtstand(o, taaksleutel, { door = null, grond = null } = {}) {
  if (!grond || !String(grond).trim()) {
    throw new Error('een licentieakkoord vraagt een `grond`: zonder opgeschreven reden is de '
      + 'wachtstand een formaliteit en geen poort');
  }
  const lijst = licentiewachtstand(o);
  const weg = lijst.filter((x) => x.taaksleutel === taaksleutel);
  const over = lijst.filter((x) => x.taaksleutel !== taaksleutel);
  schrijfAtomisch(licentiepad(o), `${JSON.stringify(over, null, 2)}\n`);
  for (const x of weg) {
    journaliseer(o, REGEL.LICENTIE_AKKOORD, {
      taaksleutel: x.taaksleutel, bron: x.bron, stand: x.stand, was: x.was, nu: x.nu,
      door: door || null, grond: String(grond),
    });
  }
  return over;
}

/* ====================================================== versies per bron */

/**
 * Stap 1 — de nieuwe waarde naar een pad dat NIEMAND leest.
 *
 * De hash wordt hier berekend met `inhoudshash()` uit `actualisatie.mjs`, en
 * dus met dezelfde vluchtige velden eruit (`opgehaald`, `ophaaldatum`, …). Een
 * eigen hashfunctie hier zou betekenen dat de scheduler een wijziging ziet waar
 * de invalidatielaag er geen ziet, en dan hergenereert het systeem elke nacht
 * de hele voorraad.
 */
export function stageerVersie(o, bron, taakId, waarde) {
  veilig(taakId, 'taak-id');
  const map = join(bronmap(o, bron), 'stage');
  mkdirSync(map, { recursive: true });
  const pad = join(map, `${taakId}.json`);
  const hash = inhoudshash(waarde);
  const tekst = `${JSON.stringify({ hash, gestageerd: new Date().toISOString(), waarde }, null, 2)}\n`;
  const fd = openSync(pad, 'w');
  try {
    writeSync(fd, tekst);
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  journaliseer(o, REGEL.VERSIE_GESTAGEERD, { bron, taak_id: taakId, hash, bytes: Buffer.byteLength(tekst) });
  return { pad, hash, bytes: Buffer.byteLength(tekst) };
}

/**
 * Stap 2 en 3 — HERLEZEN, hash vergelijken, hernoemen, en dan pas aanwijzen.
 *
 * Het herlezen is niet overdreven zorg. Het is de enige stap die een half
 * weggeschreven bestand kan tegenhouden, en hij kost één leesactie per
 * synchronisatie. Een bevestiging die de bytes niet terugleest, bevestigt een
 * aanname.
 */
export function bevestigVersie(o, bron, taakId, verwachteHash) {
  const stagepad = join(bronmap(o, bron), 'stage', `${veilig(taakId, 'taak-id')}.json`);
  if (!existsSync(stagepad)) {
    return { ok: false, waarom: `er staat geen gestageerde versie op ${stagepad}` };
  }
  let inhoud;
  try {
    inhoud = JSON.parse(readFileSync(stagepad, 'utf8'));
  } catch (e) {
    verwerpStage(o, bron, taakId, `de gestageerde bytes zijn geen geldige JSON (${e.message})`);
    return { ok: false, waarom: 'de gestageerde bytes zijn geen geldige JSON; dit is een halve dataset en wordt niet bevestigd' };
  }
  const herberekend = inhoudshash(inhoud?.waarde);
  if (!inhoud?.hash || herberekend !== inhoud.hash || (verwachteHash && verwachteHash !== herberekend)) {
    verwerpStage(o, bron, taakId,
      `de hash van de gestageerde bytes (${herberekend}) wijkt af van de verwachte (${verwachteHash || inhoud?.hash})`);
    return { ok: false, waarom: 'de hash van de gestageerde bytes klopt niet met de verwachte hash' };
  }

  const versiemap = join(bronmap(o, bron), 'versies');
  mkdirSync(versiemap, { recursive: true });
  const versiepad = join(versiemap, `${herberekend}.json`);
  /* Bestaat deze versie al, dan is dit een herhaalde synchronisatie met
     dezelfde inhoud. De bestaande versie BLIJFT staan en wordt niet
     overschreven: de eerste bevestiging is de historische waarheid. */
  if (existsSync(versiepad)) {
    rmSync(stagepad, { force: true });
  } else {
    renameSync(stagepad, versiepad);
  }

  const aanwijzing = {
    bron,
    hash: herberekend,
    versiepad: versiepad.slice(o.werkmap.length + 1),
    bevestigd: new Date().toISOString(),
    taak_id: taakId,
  };
  schrijfAtomisch(join(bronmap(o, bron), 'actueel.json'), `${JSON.stringify(aanwijzing, null, 2)}\n`);
  journaliseer(o, REGEL.VERSIE_BEVESTIGD, { bron, taak_id: taakId, hash: herberekend });
  return { ok: true, ...aanwijzing };
}

/** Een gestageerde versie verwerpen. Hij gaat naar `onderbroken/`, nooit weg. */
export function verwerpStage(o, bron, taakId, waarom) {
  const stagepad = join(bronmap(o, bron), 'stage', `${veilig(taakId, 'taak-id')}.json`);
  if (!existsSync(stagepad)) return null;
  const doelmap = join(bronmap(o, bron), 'onderbroken');
  mkdirSync(doelmap, { recursive: true });
  const doel = join(doelmap, `${taakId}-${Date.now()}.json`);
  renameSync(stagepad, doel);
  journaliseer(o, REGEL.VERSIE_VERWORPEN, { bron, taak_id: taakId, waarom: String(waarom), bewaard_als: doel.slice(o.werkmap.length + 1) });
  return doel;
}

/** De aanwijzing naar de actuele versie, of null. */
export function actueleVersie(o, bron) {
  return leesJson(join(bronmap(o, bron), 'actueel.json'), null);
}

/** De inhoud van de actuele versie, of null. */
export function actueleWaarde(o, bron) {
  const a = actueleVersie(o, bron);
  if (!a?.hash) return null;
  return leesVersie(o, bron, a.hash);
}

export function leesVersie(o, bron, hash) {
  const pad = join(bronmap(o, bron), 'versies', `${veilig(hash, 'versiehash')}.json`);
  const inhoud = leesJson(pad, null);
  return inhoud ? inhoud.waarde : null;
}

/** Alle bewaarde versies, oudste eerst. DE HISTORIE — hier wordt nooit gewist. */
export function versies(o, bron) {
  const map = join(bronmap(o, bron), 'versies');
  if (!existsSync(map)) return [];
  return readdirSync(map)
    .filter((n) => n.endsWith('.json'))
    .map((n) => {
      const pad = join(map, n);
      return { hash: n.replace(/\.json$/, ''), bytes: statSync(pad).size, mtime: statSync(pad).mtimeMs };
    })
    .sort((a, b) => a.mtime - b.mtime);
}

export function bronnenInOpslag(o) {
  const map = join(o.werkmap, 'bronnen');
  if (!existsSync(map)) return [];
  return readdirSync(map, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
}

/**
 * De afgeleide lagen die in deze werkmap een map hebben.
 *
 * DE NAMEN KOMEN UIT DE MAPLIJST EN NIET UIT EEN TABEL. `afgeleide.mjs::LAAG`
 * kent de vier namen al; die hier overschrijven zou een tweede tabel zijn die
 * geen verbetering erft — en importeren kan niet, want `afgeleide.mjs`
 * importeert dit bestand en dat zou een cyclus zijn. Wat er op schijf staat, is
 * hier ook de waarheid: `herstel()` moet een weesbestand opruimen van een laag
 * die hij niet bij naam kent.
 */
export function afgeleidenInOpslag(o) {
  const map = join(o.werkmap, 'afgeleiden');
  if (!existsSync(map)) return [];
  return readdirSync(map, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
}

/* ================================================================= herstel */

/**
 * HERSTEL NA EEN HERSTART. Dit is de functie die de belangrijkste toets van
 * deze werkstroom draagt.
 *
 * Drie dingen worden opgeruimd, en alle drie met een journaalregel:
 *
 *   1. WEESBESTANDEN onder `stage/`. Die horen bij een cyclus die nooit is
 *      afgerond. Zij gaan naar `onderbroken/` — niet naar `versies/`, en zeker
 *      niet naar `actueel.json`.
 *   2. TAKEN die op UITVOEREND stonden. Niemand voert ze nog uit; het proces
 *      dat ze had, bestaat niet meer. Zij worden ONDERBROKEN met reden, zodat
 *      een volgende cyclus ze opnieuw mag aanbieden en niemand op een taak
 *      wacht die nooit afkomt. Dezelfde keuze maakt
 *      `wachtrij.js::herstelOnderbroken()` voor rapportages.
 *   3. EEN AANWIJZING NAAR EEN VERDWENEN VERSIE. Dan valt `actueel` terug op de
 *      nieuwste versie die er nog heel is. Is er geen enkele, dan wordt de
 *      aanwijzing VERWIJDERD en niet op een gok laten staan: geen actuele
 *      versie is een eerlijke staat, een aanwijzing naar niets is dat niet.
 *   4. WEESBESTANDEN ONDER `afgeleiden/<laag>/stage/`. Die stap ontbrak, en de
 *      uitwerking was een VALS "niets te herstellen": een laagberekening die
 *      tussen het stageren en het bevestigen wegviel, liet een weesbestand
 *      achter en `herstel()` meldde 0 weesstages, 0 taken, 0 terugvallen. De
 *      lus liep alleen `bronnen/` af, en een afgeleide laag staat daar met
 *      opzet niet onder — zie de kop van `afgeleide.mjs`.
 *
 * WAT `herstel()` NIET WEET, en dat is sinds deze ronde opgeschreven in plaats
 * van verzwegen. De reden bij een ONDERBROKEN taak luidde "het proces dat hem
 * uitvoerde bestaat niet meer". Dat was nooit gemeten: deze functie kent geen
 * pid. Wie het WEL kan meten is `slot.mjs`, want die leest de pid van de houder
 * en vraagt met signaal 0 of hij nog bestaat. Daarom geeft `draaiCyclus()` dat
 * bewijs mee in `slotbewijs`, en zonder dat bewijs staat er NIET GEMETEN.
 *
 * @param {string|null} slotbewijs  wat er over de vorige houder is GEMETEN
 */
export function herstel(o, { nu = Date.now(), slotbewijs = null } = {}) {
  const weesstages = [];
  const weesafgeleiden = [];
  const teruggevallen = [];
  const takenHersteld = [];

  for (const bron of bronnenInOpslag(o)) {
    const stagemap = join(bronmap(o, bron), 'stage');
    if (existsSync(stagemap)) {
      for (const naam of readdirSync(stagemap)) {
        if (!naam.endsWith('.json')) continue;
        const taakId = naam.replace(/\.json$/, '');
        const bewaard = verwerpStage(o, bron, taakId,
          'weesbestand gevonden bij het opstarten: de cyclus die deze versie stageerde, is afgebroken '
          + 'vóór de bevestiging. Hij wordt NIET de actuele versie.');
        weesstages.push({ bron, taak_id: taakId, bewaard_als: bewaard });
        journaliseer(o, REGEL.HERSTEL_WEESSTAGE, { bron, taak_id: taakId });
      }
    }

    const a = actueleVersie(o, bron);
    if (a?.hash && leesVersie(o, bron, a.hash) === null) {
      const heel = versies(o, bron).filter((v) => leesVersie(o, bron, v.hash) !== null);
      const nieuwste = heel[heel.length - 1] || null;
      if (nieuwste) {
        schrijfAtomisch(join(bronmap(o, bron), 'actueel.json'), `${JSON.stringify({
          bron, hash: nieuwste.hash, versiepad: join('bronnen', bron, 'versies', `${nieuwste.hash}.json`),
          bevestigd: new Date(nu).toISOString(), teruggevallen_van: a.hash,
        }, null, 2)}\n`);
      } else {
        rmSync(join(bronmap(o, bron), 'actueel.json'), { force: true });
      }
      teruggevallen.push({ bron, was: a.hash, nu: nieuwste?.hash || null });
      journaliseer(o, REGEL.HERSTEL_TERUGVAL, { bron, was: a.hash, naar: nieuwste?.hash || null });
    }
  }

  /* ---- 4 · de weesbestanden van de AFGELEIDE LAGEN ---- */
  for (const laag of afgeleidenInOpslag(o)) {
    const stagemap = join(o.werkmap, 'afgeleiden', veilig(laag, 'laagnaam'), 'stage');
    if (!existsSync(stagemap)) continue;
    for (const naam of readdirSync(stagemap)) {
      if (!naam.endsWith('.json')) continue;
      const taakId = naam.replace(/\.json$/, '');
      const doelmap = join(o.werkmap, 'afgeleiden', laag, 'onderbroken');
      mkdirSync(doelmap, { recursive: true });
      const doel = join(doelmap, `${taakId}-${Date.now()}.json`);
      renameSync(join(stagemap, naam), doel);
      /* DEZELFDE TWEE JOURNAALSOORTEN die `afgeleide.mjs::verwerpAfgeleide()`
         en de bronkant al gebruiken. Een derde soort erbij verzinnen zou
         betekenen dat wie op AFGELEIDE_VERWORPEN filtert, deze regels mist. */
      journaliseer(o, REGEL.AFGELEIDE_VERWORPEN, {
        laag,
        taak_id: taakId,
        waarom: 'weesbestand gevonden bij het opstarten: de cyclus die deze momentopname stageerde, is '
          + 'afgebroken vóór de bevestiging. Hij wordt NIET de actuele momentopname.',
        bewaard_als: doel.slice(o.werkmap.length + 1),
      });
      journaliseer(o, REGEL.HERSTEL_WEESSTAGE, { laag, taak_id: taakId });
      weesafgeleiden.push({ laag, taak_id: taakId, bewaard_als: doel });
    }
  }

  for (const [taakId, t] of Object.entries(taakstaat(o))) {
    if (t.status !== TAAKSTATUS.UITVOEREND && t.status !== TAAKSTATUS.AANGEBODEN) continue;
    zetTaak(o, taakId, {
      status: TAAKSTATUS.ONDERBROKEN,
      waarom: `stond op ${t.status} bij het opstarten; over het proces dat hem uitvoerde: ${slotbewijs
        || 'NIET GEMETEN — herstel() is zonder slotbewijs aangeroepen en kent geen pid'}`,
    });
    takenHersteld.push({ taak_id: taakId, was: t.status, bron: t.bron || null });
    journaliseer(o, REGEL.HERSTEL_TAAK, {
      taak_id: taakId, bron: t.bron || null, was: t.status, slotbewijs: slotbewijs || null,
    });
  }

  return { weesstages, weesafgeleiden, teruggevallen, taken: takenHersteld };
}
