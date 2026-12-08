/* ============================================================================
   SCHEDULER — DE PROFIELEN: WIE WORDT HERBEREKEND, EN WIE ZEKER NIET
   ----------------------------------------------------------------------------
   Een PROFIEL is hier een geregistreerde rapportage: een aanvraag plus de
   modules en bronnen die zij gebruikt. De scheduler herberekent er alleen die
   waarvan de gewijzigde bron werkelijk in het document terechtkomt.

   WAT HIER NIET WORDT NAGEBOUWD, en dat is het grootste deel:

     - DE SELECTIE. `actualisatie.mjs` heeft de omgekeerde index al:
       `nieuweIndex()`, `voegRapportageToe()`, `geraakteRapportages()` en
       `actualiseer()`. Die laatste doet ook de short-circuit — bij een gelijke
       inhoudshash wordt de index niet eens bezocht. Dat is precies §41 ("geen
       volledige herberekening bij elke kleine wijziging") en het staat er al,
       inclusief de toets `10.000 rapportages, 12 geraakt`.
     - DE BEREKENING. `engine.mjs::verzamelFeiten()` en `stelSamen()` maken het
       profiel; `dataversie()` geeft het zijn identiteit.
     - HET NETWERKSURROGAAT. `proefaanvraag.mjs::metProefnetwerk()` zorgt dat
       een herberekening nul verzoeken naar buiten doet.

   WAT HIER WEL IS GEBOUWD: de bewaring, en één regel die daarin
   onverhandelbaar is.

   EEN UITGEGEVEN PROFIEL WIJZIGT NIET.

   Een uitgegeven rapportage is een document dat bij een klant ligt. Zijn
   dataversie staat erin afgedrukt, en het blad 'Reproduceerbaarheid' belooft
   dat hetzelfde nummer hetzelfde document oplevert. Zou een synchronisatie dat
   bestand overschrijven, dan is die belofte onwaar geworden zonder dat iemand
   het heeft gemerkt — en een onjuiste bewering in een klantdocument is erger
   dan een ontbrekende.

   Daarom schrijft een herberekening ALTIJD een nieuwe versie NAAST de oude. De
   uitgegeven versie blijft byte-voor-byte staan, en de aanwijzing `actueel`
   noemt erbij welke versie is uitgegeven en dus bevroren is. Dezelfde keuze
   staat al in `engine.mjs::uitMomentopname()`: de generatiedatum komt uit de
   momentopname en niet uit de klok.
   ========================================================================== */
import { existsSync, readFileSync, readdirSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import {
  nieuweIndex, voegRapportageToe, geraakteRapportages, actualiseer,
} from '../../rapport/actualisatie.mjs';
import { verzamelFeiten, stelSamen, lokaleBronnen } from '../../rapport/engine.mjs';
import { metProefnetwerk } from '../proefaanvraag.mjs';
import { lokaalpad } from '../graaf.mjs';
import { schrijfAtomisch, journaliseer, REGEL } from './opslag.mjs';

const map = (o, id) => join(o.werkmap, 'profielen', id);

const VEILIG = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,80}$/;
function veilig(id) {
  if (typeof id !== 'string' || !VEILIG.test(id) || id.includes('..')) {
    throw new Error(`'${id}' is geen geldig profiel-id`);
  }
  return id;
}

/**
 * Een profiel aanmelden.
 *
 * `modules` en `bronnen` worden doorgegeven aan `voegRapportageToe()`, dat ze
 * valideert tegen `modules.mjs` en `BRONREGISTER`. Een typefout in een
 * modulesleutel knalt dus hier en niet pas als het profiel maanden later niet
 * blijkt te invalideren.
 */
export function meldAan(o, { id, aanvraag, modules = [], bronnen = null }) {
  veilig(id);
  mkdirSync(map(o, id), { recursive: true });
  const bestaand = lees(o, id);
  const profiel = {
    id,
    aanvraag,
    modules,
    bronnen,
    aangemeld: bestaand?.aangemeld || new Date().toISOString(),
    uitgegeven: bestaand?.uitgegeven || null,
  };
  schrijfAtomisch(join(map(o, id), 'profiel.json'), `${JSON.stringify(profiel, null, 2)}\n`);
  return profiel;
}

export function lees(o, id) {
  const pad = join(map(o, veilig(id)), 'profiel.json');
  if (!existsSync(pad)) return null;
  try { return JSON.parse(readFileSync(pad, 'utf8')); } catch { return null; }
}

export function alle(o) {
  const wortel = join(o.werkmap, 'profielen');
  if (!existsSync(wortel)) return [];
  return readdirSync(wortel, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => lees(o, d.name))
    .filter(Boolean)
    .sort((a, b) => a.id.localeCompare(b.id));
}

/** De omgekeerde index uit `actualisatie.mjs`, gevuld met alle profielen. */
export function index(o) {
  const ix = nieuweIndex();
  for (const p of alle(o)) {
    voegRapportageToe(ix, p.id, { modules: p.modules, bronnen: p.bronnen, dataversie: actueleVersie(o, p.id)?.dataversie || null });
  }
  return ix;
}

/**
 * Welke profielen raakt deze bronwijziging?
 *
 * Met `staat` en `waarde` loopt dit via `actualiseer()` — mét short-circuit.
 * Zonder die twee via `geraakteRapportages()`, en dan staat erbij dat er niets
 * is vergeleken.
 */
export function geraakt(o, bronsleutel, { staat = null, waarde = undefined, nu = Date.now() } = {}) {
  const ix = index(o);
  if (staat && waarde !== undefined) return actualiseer(ix, staat, bronsleutel, waarde, { nu });
  return { ...geraakteRapportages(ix, bronsleutel), gewijzigd: null };
}

/* ======================================================= versies bewaren */

export function versies(o, id) {
  const m = join(map(o, veilig(id)), 'versies');
  if (!existsSync(m)) return [];
  return readdirSync(m).filter((n) => n.endsWith('.json')).map((n) => {
    const pad = join(m, n);
    return { dataversie: n.replace(/\.json$/, ''), bytes: statSync(pad).size, mtime: statSync(pad).mtimeMs };
  }).sort((a, b) => a.mtime - b.mtime);
}

export function actueleVersie(o, id) {
  const pad = join(map(o, veilig(id)), 'actueel.json');
  if (!existsSync(pad)) return null;
  try { return JSON.parse(readFileSync(pad, 'utf8')); } catch { return null; }
}

export function leesVersie(o, id, dataversie) {
  const pad = join(map(o, veilig(id)), 'versies', `${veilig(dataversie)}.json`);
  if (!existsSync(pad)) return null;
  try { return JSON.parse(readFileSync(pad, 'utf8')); } catch { return null; }
}

/** De bytehash van een bewaarde profielversie. Hiermee is "onveranderd" te METEN. */
export function versiehash(o, id, dataversie) {
  const pad = join(map(o, veilig(id)), 'versies', `${veilig(dataversie)}.json`);
  if (!existsSync(pad)) return null;
  return createHash('sha256').update(readFileSync(pad)).digest('hex').slice(0, 16);
}

/**
 * Een profiel UITGEVEN: zijn huidige versie wordt bevroren.
 *
 * Vanaf dit moment is `versies/<dataversie>.json` een document dat bij een
 * ontvanger ligt. Een herberekening mag hem niet meer aanraken.
 */
export function legUitgifteVast(o, id, dataversie) {
  const p = lees(o, id);
  if (!p) throw new Error(`profiel ${id} bestaat niet`);
  if (!leesVersie(o, id, dataversie)) {
    throw new Error(`profiel ${id} heeft geen versie ${dataversie}; een uitgifte van een niet-berekende versie is geen uitgifte`);
  }
  const uit = {
    ...p,
    uitgegeven: { dataversie, wanneer: new Date().toISOString(), bytehash: versiehash(o, id, dataversie) },
  };
  schrijfAtomisch(join(map(o, id), 'profiel.json'), `${JSON.stringify(uit, null, 2)}\n`);
  return uit;
}

/* ===================================================== de herberekening */

/**
 * De sleutel in `lokaleBronnen()` die bij deze bronsleutel hoort — GELEZEN uit
 * de bestaande graaf en niet als tweede tabel opgeschreven.
 *
 * `lokaalpad(sleutel)` komt uit `graaf.mjs` en leest de padtabel uit
 * `engine.mjs::lokaleBronnen()`. Een eigen tabel hier zou binnen een maand
 * anders luiden dan die functie, en dan injecteert de scheduler een nieuwe
 * versie op een sleutel die de engine niet meer gebruikt — zonder foutmelding.
 */
export function lokaleSleutelVoorDataset(datasetpad) {
  for (const sleutel of ['gemeenten', 'geoBron', 'netbeheerders', 'projGeo', 'vestigingen', 'bedrijfstakken', 'bestuurlijk', 'projecten']) {
    if (lokaalpad(sleutel) === datasetpad) return sleutel;
  }
  return null;
}

/**
 * Eén profiel herberekenen met een nieuwe bronversie erin.
 *
 * `injectie` is `{ [lokaleSleutel]: nieuweWaarde }`. De waarde gaat in het
 * object dat `lokaleBronnen()` teruggeeft; `verzamelFeiten(aanvraag, bronnen)`
 * accepteert dat object als tweede argument. Er wordt dus GEEN gecommit bestand
 * aangeraakt — dezelfde keuze en dezelfde reden als in
 * `proefaanvraag.mjs::lokaleBronnenZonder()`: in een werkboom waar meerdere
 * sessies werken, mag een herberekening geen bestand in de repository
 * overschrijven.
 *
 * `_hashes` wordt MEE bijgewerkt. Zonder dat verandert de dataversie niet — die
 * hash dekt juist de inhoud van de lokale bronnen — en dan levert een echte
 * bronwijziging hetzelfde versienummer op als daarvoor. Dat is de stilste
 * manier waarop reproduceerbaarheid kan sneuvelen.
 */
export async function herbereken(o, id, { injectie = {}, datasethashes = {} } = {}) {
  const p = lees(o, id);
  if (!p) throw new Error(`profiel ${id} bestaat niet`);

  const { uitkomst, onbekende_verzoeken: onbekend } = await metProefnetwerk({}, async () => {
    const bronnen = lokaleBronnen();
    for (const [sleutel, waarde] of Object.entries(injectie)) {
      if (!Object.hasOwn(bronnen, sleutel)) {
        throw new Error(`'${sleutel}' is geen sleutel van lokaleBronnen(); injectie zou stil niets doen`);
      }
      bronnen[sleutel] = waarde;
    }
    for (const [pad, h] of Object.entries(datasethashes)) bronnen._hashes[pad] = h;
    const feiten = await verzamelFeiten(p.aanvraag, bronnen);
    return stelSamen(feiten, { generatiedatum: p.aanvraag?.generatiedatum });
  });

  const rapport = uitkomst;
  const dataversie = rapport.dataversie;
  const vorige = actueleVersie(o, id);

  /* DE BESCHERMING. Een uitgegeven versie wordt nooit herschreven — ook niet
     als de herberekening per ongeluk dezelfde dataversie oplevert. */
  const uitgifte = p.uitgegeven?.dataversie || null;
  const raaktUitgifte = uitgifte !== null && uitgifte === dataversie;
  const versiepad = join(map(o, id), 'versies', `${dataversie}.json`);
  const bestondAl = existsSync(versiepad);

  if (!bestondAl) {
    schrijfAtomisch(versiepad, `${JSON.stringify({
      profiel: id,
      dataversie,
      berekend: new Date().toISOString(),
      status: rapport.status,
      titel: rapport.titel,
      modules: (rapport.modules || []).map((m) => ({ sleutel: m.sleutel, status: m.status, waarom: m.waarom || null })),
      bronnen: rapport.bronnen || [],
    }, null, 2)}\n`);
  }

  schrijfAtomisch(join(map(o, id), 'actueel.json'), `${JSON.stringify({
    profiel: id,
    dataversie,
    vorige_dataversie: vorige?.dataversie || null,
    /* De uitgegeven versie staat IN de aanwijzing. Zo kan niemand de actuele
       versie lezen zonder te zien dat er een bevroren versie naast ligt. */
    uitgegeven_dataversie: uitgifte,
    uitgifte_blijft_staan: uitgifte !== null,
    bijgewerkt: new Date().toISOString(),
  }, null, 2)}\n`);

  if (uitgifte) {
    journaliseer(o, REGEL.UITGIFTE_BESCHERMD, {
      profiel: id,
      uitgegeven_dataversie: uitgifte,
      nieuwe_dataversie: dataversie,
      /* Een uitgifte die per ongeluk dezelfde dataversie krijgt, is geen
         wijziging maar wel een geval dat benoemd hoort te worden. */
      zelfde_versie: raaktUitgifte,
    });
  }

  return {
    profiel: id,
    dataversie,
    vorige_dataversie: vorige?.dataversie || null,
    nieuwe_versie: !bestondAl,
    status: rapport.status,
    uitgegeven_dataversie: uitgifte,
    onbekende_verzoeken: onbekend,
  };
}
