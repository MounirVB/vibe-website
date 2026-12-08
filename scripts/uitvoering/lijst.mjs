/* ============================================================================
   DE UITVOERINGSLIJST — ÉÉN PERSISTENT REGISTER, ACHT STANDEN
   ----------------------------------------------------------------------------
   §12 van docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md vraagt
   één persistente uitvoeringslijst met alle werkstromen, paginafamilies,
   databronnen, publicatiekansen en afhankelijkheden, met per onderdeel een van
   acht standen, en: "Gebruik deze registratie om automatisch de volgende
   werkzaamheden te selecteren."

   WAAROM DIT EEN REGISTER IS EN GEEN TABEL IN EEN VERSLAG. De vorige run hield
   de stand bij in een markdowntabel in `16-verslag-autonome-run.md`. Dat werkt
   voor een mens die hervat, maar niet voor "automatisch de volgende
   werkzaamheden selecteren": een tabel heeft geen afhankelijkheden, geen
   gecontroleerde standen en geen leesbare volgorde. Dit bestand draagt die
   drie, en het verslag blijft de leesbare samenvatting ernaast.

   WAT DIT REGISTER NIET IS. Het is geen logboek en geen notulen. Elke regel
   draagt een STAND en het BEWIJS waarop die stand rust — een meting uit een
   sessie, of een reden waarom er niet gemeten kon worden. Een regel zonder
   bewijs weigert de toets in test/uitvoeringslijst.test.mjs.

   DE ACHT STANDEN STAAN LETTERLIJK IN §12 en worden hier niet aangevuld. Komt
   er een toestand bij die er niet in past, dan hoort dat een directievraag te
   zijn en geen stille negende stand.
   ========================================================================== */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));
export const WORTEL = join(HIER, '..', '..');
export const LIJSTPAD = join(WORTEL, 'data', 'uitvoering', 'uitvoeringslijst.json');

/** De acht standen van §12, in de volgorde waarin de opdracht ze noemt. */
export const STAND = Object.freeze({
  NOG_TE_ONDERZOEKEN: 'Nog te onderzoeken',
  IN_UITVOERING: 'In uitvoering',
  GEIMPLEMENTEERD: 'Geïmplementeerd',
  GEVALIDEERD: 'Gevalideerd',
  GEPUBLICEERD: 'Gepubliceerd',
  OPERATIONEEL: 'Operationeel',
  EXTERN_GEBLOKKEERD: 'Extern geblokkeerd',
  INHOUDELIJK_AFGEWEZEN: 'Inhoudelijk afgewezen met bewijs',
});

export const STANDEN = Object.freeze(Object.values(STAND));

/* DE STANDEN DIE WERK OVERLATEN, en die dus kandidaat zijn voor "de volgende
   werkzaamheden". `Extern geblokkeerd` staat er NIET in: daar is zelfstandig
   niets aan te doen, en hem toch voorstellen zou de lijst laten rondlopen op
   iets dat niet vooruit kan. `Inhoudelijk afgewezen met bewijs` staat er ook
   niet in: dat is een AFGEROND onderzoek met een uitkomst. */
export const OPEN_STANDEN = Object.freeze([
  STAND.NOG_TE_ONDERZOEKEN,
  STAND.IN_UITVOERING,
  STAND.GEIMPLEMENTEERD,
  STAND.GEVALIDEERD,
]);

/* DE SOORTEN DIE §12 BIJ NAAM NOEMT. */
export const SOORTEN = Object.freeze([
  'werkstroom', 'paginafamilie', 'databron', 'publicatiekans', 'afhankelijkheid',
]);

export const VERPLICHT = Object.freeze(['id', 'wat', 'soort', 'stand', 'bewijs', 'opdracht']);

let _lijst = null;

export function lees(pad = LIJSTPAD) {
  if (_lijst && _lijst._pad === pad) return _lijst;
  if (!existsSync(pad)) throw new Error(`de uitvoeringslijst staat niet op ${pad}`);
  const json = JSON.parse(readFileSync(pad, 'utf8'));
  _lijst = { ...json, _pad: pad };
  return _lijst;
}

export function herlaad() {
  _lijst = null;
}

/**
 * Elke fout in het register, als lijst. Leeg betekent: het register is geldig.
 *
 * DIT GEEFT EEN LIJST EN GOOIT NIET. Een register met drie fouten hoort in één
 * keer gelezen te kunnen worden; wie bij de eerste stopt, moet drie keer
 * draaien.
 */
export function fouten(lijst = lees()) {
  const uit = [];
  const ids = new Set();
  const onderdelen = lijst.onderdelen || [];
  if (!onderdelen.length) uit.push('het register draagt geen enkel onderdeel');

  for (const o of onderdelen) {
    const naam = o.id || '(zonder id)';
    for (const veld of VERPLICHT) {
      if (!o[veld]) uit.push(`${naam}: veld '${veld}' ontbreekt`);
    }
    if (o.id) {
      if (ids.has(o.id)) uit.push(`${o.id}: komt twee keer voor; dan beslist de leesvolgorde`);
      ids.add(o.id);
    }
    if (o.stand && !STANDEN.includes(o.stand)) {
      uit.push(`${naam}: stand '${o.stand}' is geen van de acht standen van §12`);
    }
    if (o.soort && !SOORTEN.includes(o.soort)) {
      uit.push(`${naam}: soort '${o.soort}' staat niet in SOORTEN`);
    }
    if (o.opdracht && !String(o.opdracht).startsWith('docs/')) {
      uit.push(`${naam}: 'opdracht' wijst niet naar een vastgelegd opdrachtdocument`);
    }
    if (o.gemeten_op && !/^\d{4}-\d{2}-\d{2}$/.test(o.gemeten_op)) {
      uit.push(`${naam}: '${o.gemeten_op}' is geen ISO-datum`);
    }
  }

  /* AFHANKELIJKHEDEN MOETEN BESTAAN EN MOGEN GEEN KRING VORMEN. Zonder deze
     twee controles kan `volgende()` eindeloos rondlopen of naar een onderdeel
     wijzen dat niet bestaat. */
  for (const o of onderdelen) {
    for (const d of o.afhankelijk_van || []) {
      if (!ids.has(d)) uit.push(`${o.id}: hangt af van '${d}', en dat onderdeel bestaat niet`);
    }
  }
  const perId = new Map(onderdelen.filter((o) => o.id).map((o) => [o.id, o]));
  const grijs = new Set();
  const zwart = new Set();
  const kring = (id, pad) => {
    if (zwart.has(id)) return;
    if (grijs.has(id)) {
      uit.push(`kring in de afhankelijkheden: ${[...pad, id].join(' -> ')}`);
      return;
    }
    grijs.add(id);
    for (const d of perId.get(id)?.afhankelijk_van || []) {
      if (perId.has(d)) kring(d, [...pad, id]);
    }
    grijs.delete(id);
    zwart.add(id);
  };
  for (const id of perId.keys()) kring(id, []);

  return uit;
}

/**
 * De onderdelen die nog werk overlaten, in de volgorde waarin ze opgepakt
 * kunnen worden.
 *
 * DE VOLGORDE IS GEEN SMAAK MAAR EEN REGEL, in deze orde:
 *   1 onderdelen zonder openstaande afhankelijkheid gaan vóór; wie wacht op
 *     iets dat nog niet klaar is, kan nu niets.
 *   2 daarna op de rang van de stand: `Gevalideerd` is bijna klaar en vraagt
 *     één stap (publiceren), `Nog te onderzoeken` vraagt de meeste. Bijna
 *     afgerond werk eerst afmaken levert eerder een publiceerbare pagina op
 *     dan tien half begonnen onderzoeken.
 *   3 daarna op `prioriteit` als die er staat, en anders op id. Dat laatste
 *     maakt de uitkomst deterministisch, en dat is een eis: twee runs van deze
 *     functie horen dezelfde volgende stap te noemen.
 */
export function openstaand(lijst = lees()) {
  const onderdelen = lijst.onderdelen || [];
  const perId = new Map(onderdelen.map((o) => [o.id, o]));
  const rang = {
    [STAND.GEVALIDEERD]: 0,
    [STAND.GEIMPLEMENTEERD]: 1,
    [STAND.IN_UITVOERING]: 2,
    [STAND.NOG_TE_ONDERZOEKEN]: 3,
  };

  const open = onderdelen.filter((o) => OPEN_STANDEN.includes(o.stand));
  const geblokkeerd = (o) => (o.afhankelijk_van || [])
    .map((d) => perId.get(d))
    .filter((d) => d && OPEN_STANDEN.includes(d.stand))
    .map((d) => d.id);

  return open
    .map((o) => ({ ...o, wacht_op: geblokkeerd(o) }))
    .sort((a, b) => (a.wacht_op.length === 0 ? 0 : 1) - (b.wacht_op.length === 0 ? 0 : 1)
      || (rang[a.stand] ?? 9) - (rang[b.stand] ?? 9)
      || (a.prioriteit ?? 50) - (b.prioriteit ?? 50)
      || String(a.id).localeCompare(String(b.id)));
}

/** De eerstvolgende werkzaamheid, of null wanneer er niets openstaat. */
export function volgende(lijst = lees()) {
  const o = openstaand(lijst)[0];
  return o || null;
}

/** Hoeveel onderdelen er per stand zijn. Alle acht standen staan er altijd in. */
export function telling(lijst = lees()) {
  const uit = {};
  for (const s of STANDEN) uit[s] = 0;
  for (const o of lijst.onderdelen || []) {
    if (Object.hasOwn(uit, o.stand)) uit[o.stand] += 1;
  }
  return uit;
}

const isCli = process.argv[1]
  && process.argv[1].endsWith('lijst.mjs');
if (isCli) {
  const lijst = lees();
  const f = fouten(lijst);
  const breed = process.stdout.columns && process.stdout.columns > 100 ? 100 : 92;

  console.log('='.repeat(breed));
  console.log('UITVOERINGSLIJST — §12 VAN HET OVERKOEPELENDE DIRECTIEBESLUIT');
  console.log('='.repeat(breed));
  console.log(`  ${(lijst.onderdelen || []).length} onderdelen · gelezen uit ${LIJSTPAD}`);

  console.log('\n  PER STAND:');
  for (const [stand, n] of Object.entries(telling(lijst))) {
    console.log(`    ${String(n).padStart(4)}  ${stand}`);
  }

  const open = openstaand(lijst);
  console.log(`\n  OPENSTAAND (${open.length}), in de volgorde waarin ze opgepakt kunnen worden:`);
  for (const o of open.slice(0, 25)) {
    const wacht = o.wacht_op.length ? `  WACHT OP ${o.wacht_op.join(', ')}` : '';
    console.log(`    ${o.stand.padEnd(22)} ${o.soort.padEnd(15)} ${o.id}${wacht}`);
    console.log(`      ${o.wat}`);
  }
  if (open.length > 25) console.log(`    ... en ${open.length - 25} meer`);

  const v = volgende(lijst);
  console.log('\n  DE VOLGENDE WERKZAAMHEID:');
  console.log(v ? `    ${v.id} — ${v.wat}` : '    (niets openstaand)');

  if (f.length) {
    console.log(`\n  ${f.length} FOUT(EN) IN HET REGISTER:`);
    for (const x of f) console.log(`    - ${x}`);
    process.exitCode = 1;
  }
}
