/* ============================================================================
   ACCEPTATIEVOORRAAD — EEN GEMARKEERDE CAPACITEITSVOORRAAD VOOR EEN POORT
   ----------------------------------------------------------------------------
   WAAROM DIT BESTAAT, en het is geen testhulpje.

   De echte capaciteitsvoorraad is 123.563.169 B en staat in `.sync/`, een map
   die in `.gitignore` staat. Gevolg, gemeten op 5 december 2026 in deze verse
   werkboom: `existsSync(voorraadpad())` is false. De congestiestand en de
   netuitbreidingen (de §16-velden 10 en 11) vervallen dus altijd, en daarmee
   was de ENE HELFT van de scheiding die CAP-01 vraagt op geen enkele machine te
   meten: wat er gebeurt wanneer die velden WEL gevuld zijn, en of de openbare
   projectie ze dan werkelijk weert.

   `scripts/rapport/gebiedsprofielen/test/cli-scope-en-seo.test.mjs` zegt dat
   zelf met zoveel woorden: zij neemt de ene of de andere tak afhankelijk van
   `bestandenUitVoorraad() !== null`. Dat is een eerlijke toets en geen meting
   van de koppeling — op elke machine zonder voorraad bewijst zij alleen dat er
   niets te weren was.

   §8 van de opdracht wijst de weg: *"gebruik GEMARKEERDE testwaarden voor
   acceptatie"*. Dit bestand levert die: een volledige voorraad in de vorm die
   `bestandenUitVoorraad()` verwacht, opgebouwd uit de GEMETEN fixtures in
   `test/data/`, met een merk dat haar nergens voor echt kan laten doorgaan.

   ───────────────────── WAT HIERIN GEEN VERZINSEL IS ─────────────────────────
   De rijen komen LETTERLIJK uit de brondata-export van de Capaciteitskaart,
   opgehaald op 30 november 2026 — zie de kop van `test/hulp.mjs`. Er is niets
   verzonnen en niets aangepast. Wat er wél aan is toegevoegd is een MERK:

     _acceptatiefixture  true
     bronversie          begint met 'ACCEPTATIE-FIXTURE'
     gemeten_op          2026-11-30, de echte ophaaldatum van de fixtures

   Een afnemer die die velden niet leest, krijgt gewoon gemeten brondata met een
   echte meetdatum. Een afnemer die ze wél leest, kan nooit beweren dat dit de
   actuele landelijke stand is: de set dekt 18 gemeenten en geen 342.

   ──────────────────── DRIE GRENZEN, EN ALLE DRIE SLUITEN ────────────────────

   1. ZIJ SCHRIJFT NOOIT OP HET ECHTE PAD. `voorraadpad(null)` is de map die de
      scheduler en de productieroute lezen. Een acceptatiefixture die daar
      belandt, is een rapportage met een onvolledige landelijke stand erin — en
      dat is precies de fout die een gemarkeerde testwaarde moet voorkomen.
      `schrijfAcceptatievoorraad()` weigert dat pad, en weigert ook elke map
      binnen de echte `.sync/`.
   2. DE WERKMAP IS VERPLICHT. Geen standaardwaarde, want een standaardwaarde
      zou de eerste grens stilletjes omzeilen.
   3. ZIJ OPENT GEEN RECHT. Een gevulde voorraad maakt de congestiestand
      LEESBAAR, niet PUBLICEERBAAR. `RECHTEN.capaciteitskaart.publiek` blijft
      false en `PER_GEBRUIKSVORM.SEO_PAGINA` blijft GEWEIGERD; de weigering in
      `voorSeo()` hangt daaraan. Dat is nu juist wat met deze fixture te BEWIJZEN
      valt in plaats van aan te nemen.
   ========================================================================== */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseerCsv } from './adapter.mjs';
import { bestandenUitRijen } from './index.mjs';
import { voorraadpad } from './voorraad.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(HIER, 'test', 'data');

/** Het merk. Wie hierop zoekt, vindt elke acceptatievoorraad. */
export const MERK = 'ACCEPTATIE-FIXTURE';

/** De echte ophaaldatum van de fixtures; zie de kop van test/hulp.mjs. */
export const GEMETEN_OP = '2026-11-30';

/**
 * De gemeenten die deze fixture dekt, met hun kale code.
 *
 * AFGELEID UIT DE RIJEN en niet met de hand opgeschreven: een handlijst naast
 * een bestand loopt uit de pas zodra de fixture verandert, en dan noemt een
 * toets een gemeente die er niet in zit.
 */
export function gemeentenInFixture() {
  const uit = new Map();
  for (const r of rijen('congestie_pc6.fixture.csv')) {
    const code = String(r.Gemeentecode || '').split(',')[0].trim();
    if (!code || !/^\d+$/.test(code)) continue;
    uit.set(code.padStart(4, '0'), r.Gemeentenaam || null);
  }
  return [...uit.entries()].map(([code, naam]) => ({ code, naam })).sort((a, b) => a.code.localeCompare(b.code));
}

function rijen(naam) {
  return parseerCsv(readFileSync(join(FIXTURES, naam), 'utf8')).rijen;
}

/**
 * De voorraad als object, in de vorm die `leesVoorraad()` teruggeeft.
 *
 * `bestandenUitRijen()` levert naast de zes bestanden ook `fouten`,
 * `bronversie` en `niet_opgehaald`. Die horen NIET onder `bestanden`, net als
 * in `vernieuwVoorraad()`: daar wordt op `'status' in v` gefilterd, en dezelfde
 * filter staat hier. Twee plekken die hetzelfde moeten doen, doen het dan
 * aantoonbaar hetzelfde.
 */
export function acceptatievoorraad() {
  const b = bestandenUitRijen({
    pc6: rijen('congestie_pc6.fixture.csv'),
    tennet: rijen('tennetcongestie.fixture.csv'),
    projecten: rijen('projecten.fixture.csv'),
    jaren: rijen('voedingsgebieden_year.fixture.csv'),
    bronversie: `${MERK}-${GEMETEN_OP}`,
  });
  const gemeenten = gemeentenInFixture();
  return {
    _wat:
      'ACCEPTATIEFIXTURE. Een gemeten deelverzameling van de brondata-export van de '
      + 'Capaciteitskaart, bedoeld om een poort te kunnen draaien in een werkboom zonder de echte '
      + 'voorraad. Dit is NIET de landelijke stand.',
    _recht:
      'INTERNE_VERWERKING staat op TOEGESTAAN; dit is interne verwerking in een opgegeven werkmap. '
      + 'Het publicatierecht verandert hier niet: SEO_PAGINA blijft GEWEIGERD en '
      + 'RECHTEN.capaciteitskaart.publiek blijft false.',
    _bron: 'Capaciteitskaart elektriciteitsnet, Netbeheer Nederland',
    _acceptatiefixture: true,
    _dekking: `${gemeenten.length} gemeenten, niet 342`,
    _gemeenten: gemeenten,
    bronversie: b.bronversie,
    gemeten_op: GEMETEN_OP,
    fouten: [],
    niet_opgehaald: b.niet_opgehaald,
    bestanden: Object.fromEntries(
      Object.entries(b).filter(([, v]) => v && typeof v === 'object' && !Array.isArray(v) && 'status' in v),
    ),
  };
}

/** Ligt dit pad binnen de echte, genegeerde werkmap? */
function isEchteWerkmap(pad) {
  const echt = resolve(dirname(dirname(voorraadpad(null))));
  const p = resolve(pad);
  return p === echt || p.startsWith(echt + sep);
}

/**
 * Schrijft de acceptatievoorraad in een opgegeven werkmap.
 *
 * @param {{werkmap: string}} opties de werkmap; VERPLICHT, zie grens 2
 * @returns {{ok: true, pad: string, bytes: number, gemeenten: number}
 *           | {ok: false, waarom: string}}
 */
export function schrijfAcceptatievoorraad({ werkmap } = {}) {
  if (typeof werkmap !== 'string' || !werkmap.trim()) {
    return {
      ok: false,
      waarom:
        'geef een werkmap op. Er is met opzet geen standaard: die zou op de echte, genegeerde '
        + 'werkmap uitkomen en dan zou een acceptatiefixture als landelijke voorraad kunnen lezen.',
    };
  }
  if (isEchteWerkmap(werkmap)) {
    return {
      ok: false,
      waarom:
        `'${werkmap}' is de echte werkmap van de scheduler en de productieroute. Een `
        + 'acceptatiefixture hoort daar nooit te liggen: zij dekt een handvol gemeenten en zou '
        + 'daar lezen als de landelijke stand.',
    };
  }
  const pad = voorraadpad(werkmap);
  const v = acceptatievoorraad();
  mkdirSync(dirname(pad), { recursive: true });
  const tekst = JSON.stringify(v);
  writeFileSync(pad, tekst);
  return { ok: true, pad, bytes: Buffer.byteLength(tekst), gemeenten: v._gemeenten.length };
}

/* ------------------------------------------------------------------ CLI ---
   `node scripts/rapport/capaciteit/acceptatievoorraad.mjs --werkmap <pad>`
   Handig om met de hand te zien wat een gevulde capaciteitskant doet:
     node scripts/rapport/capaciteit/acceptatievoorraad.mjs --werkmap /tmp/w
     node scripts/rapport/gebiedsprofielen/cli.mjs --seo-uitvoer \
       --gemeenten GM0153 --werkmap /tmp/w
*/
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--werkmap');
  const r = schrijfAcceptatievoorraad({ werkmap: i === -1 ? undefined : process.argv[i + 1] });
  if (!r.ok) {
    console.error(`GEWEIGERD  ${r.waarom}`);
    process.exit(1);
  }
  console.log(`ACCEPTATIEVOORRAAD  ${r.pad}`);
  console.log(`                    ${r.bytes} B, ${r.gemeenten} gemeenten, merk ${MERK}`);
}
