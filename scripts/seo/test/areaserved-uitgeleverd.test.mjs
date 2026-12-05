/* ============================================================================
   POORT — DE UITGELEVERDE PAGINA'S, NIET DE GENERATOR
   ----------------------------------------------------------------------------
   Bevinding 8a van §66 (GEO-review, 3 december 2026) had TWEE helften, en de
   tweede is lang de reden geweest dat zij op DEELS_OPGELOST stond. Het
   reviewregister schreef het zelf op:

     "de GENERATOR hangt Service.areaServed nu achter een werkvoorwaarde; de
      326 reeds gegenereerde gemeentepagina's dragen de oude bewering tot er
      een generatieronde over heen is gegaan"

   `scripts/seo/test/schema-areaserved.test.mjs` dekt de eerste helft: zij
   leest `genereer.mjs` en eist dat `gebied` achter `heeftWerk` hangt. Dat is
   een toets op de BRON. Wat Google en elke generatieve lezer te zien krijgen
   staat in de HTML die hier ligt, en daar mat niets aan.

   DAT ONDERSCHEID IS IN DEZE REPOSITORY GEEN THEORIE. Een generator kan
   gerepareerd zijn terwijl het artefact de oude bewering nog draagt; dan is de
   toets groen en de site fout. Deze poort meet daarom het ARTEFACT.

   ───────────────────────────── DE EIS, TWEE KANTEN ─────────────────────────
   De verzameling gebiedsnamen die de uitgeleverde pagina's als
   `areaServed: AdministrativeArea` noemen, is GELIJK aan de verzameling
   gebieden met bewezen eigen werk. Beide kanten doen mee en dat is met opzet:

     naar links   een naam ZONDER bewezen werk is de oorspronkelijke bevinding:
                  gestructureerde data die de zichtbare tekst van de pagina
                  tegenspreekt, 326 keer hetzelfde patroon.
     naar rechts  een gebied MET bewezen werk dat NERGENS wordt genoemd, zou
                  betekenen dat de reparatie het kind met het badwater heeft
                  weggegooid. Een poort die alleen naar links kijkt, wordt
                  groen door `areaServed` helemaal weg te halen — en §5
                  verbiedt juist het weghalen van functionaliteit om een eis te
                  halen.

   ─────────────────────── WAT DEZE POORT NIET DOET ──────────────────────────
   Zij pint GEEN aantal en GEEN vindplaats vast. "Elf gemeenten" en "15
   pagina's" zijn de uitkomst van vandaag, niet de eis; komt er een project bij
   in Zwolle, dan hoort deze poort groen te blijven zodra de pagina's opnieuw
   zijn gebouwd. De noemer komt uit `data/bewijs/projecten-geo.json` en
   `data/geo/*.json` — dezelfde bronnen die de generator gebruikt, maar langs
   een eigen weg gelezen.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/* Mappen die niet worden uitgeleverd: broncode, gegenereerd materiaal,
   documentatie en werkmappen. Wat hierbuiten valt, gaat mee naar de host. */
const NIET_UITGELEVERD = new Set([
  'node_modules', 'uitvoer', 'docs', 'scripts', 'api', 'intelligence', 'data',
]);

function uitgeleverdePaginas(map = WORTEL) {
  const uit = [];
  for (const item of readdirSync(map, { withFileTypes: true })) {
    if (item.name.startsWith('.')) continue;
    if (NIET_UITGELEVERD.has(item.name)) continue;
    const pad = join(map, item.name);
    if (item.isDirectory()) uit.push(...uitgeleverdePaginas(pad));
    else if (item.name.endsWith('.html')) uit.push(pad);
  }
  return uit;
}

/**
 * Elke `areaServed` uit de JSON-LD van één pagina, als {type, naam}.
 *
 * DE JSON-LD WORDT GEPARST EN NIET GEGREPT waar dat kan: `JSON.parse` op het
 * scriptblok zegt wat een lezer ziet. Valt een blok niet te parsen, dan is dat
 * zelf een bevinding en die wordt gemeld in plaats van overgeslagen.
 */
export function areaServedVan(html) {
  const uit = [];
  const stuk = [];
  for (const m of html.matchAll(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    let data;
    try { data = JSON.parse(m[1]); } catch { stuk.push(m[1].slice(0, 80)); continue; }
    const wandel = (k) => {
      if (Array.isArray(k)) { k.forEach(wandel); return; }
      if (!k || typeof k !== 'object') return;
      const a = k.areaServed;
      for (const v of Array.isArray(a) ? a : [a]) {
        if (v && typeof v === 'object' && v.name) uit.push({ type: v['@type'], naam: v.name });
      }
      for (const v of Object.values(k)) wandel(v);
    };
    wandel(data);
  }
  return { areas: uit, onparseerbaar: stuk };
}

/** De gebieden met bewezen eigen werk, uit de brongegevens. */
function gebiedenMetWerk() {
  const lees = (...p) => JSON.parse(readFileSync(join(WORTEL, ...p), 'utf8'));
  const perGemeente = lees('data', 'bewijs', 'projecten-geo.json').per_gemeente;
  const gemeenten = lees('data', 'geo', 'gemeenten.json').gemeenten;
  const provincies = lees('data', 'geo', 'provincies.json').provincies;
  const met = gemeenten.filter((g) => (perGemeente[g.gemeentecode] || []).length > 0);
  const codes = new Set(met.map((g) => g.provinciecode));
  return new Set([
    ...met.map((g) => g.naam),
    ...provincies.filter((p) => codes.has(p.provinciecode)).map((p) => p.naam),
  ]);
}

const PAGINAS = uitgeleverdePaginas();
const GEMETEN = PAGINAS.map((p) => ({
  pad: relative(WORTEL, p),
  ...areaServedVan(readFileSync(p, 'utf8')),
}));
const MET_WERK = gebiedenMetWerk();

describe('de uitgeleverde pagina’s zijn werkelijk gemeten', () => {
  test('er zijn pagina’s gevonden en zij dragen JSON-LD met areaServed', () => {
    /* Zonder deze regel is een lege verzameling groen, en dan bewijst de hele
       poort hieronder niets. Geen vast aantal: alleen "niet nul". */
    assert.ok(PAGINAS.length > 0, 'er is geen enkele uitgeleverde HTML-pagina gevonden');
    assert.ok(GEMETEN.some((g) => g.areas.length > 0),
      'geen enkele pagina draagt een areaServed in zijn JSON-LD; dan meet deze poort niets');
  });

  test('elk JSON-LD-blok is te parsen', () => {
    const stuk = GEMETEN.filter((g) => g.onparseerbaar.length)
      .map((g) => `${g.pad}: ${g.onparseerbaar.join(' | ')}`);
    assert.deepEqual(stuk, [],
      'een JSON-LD-blok dat niet te parsen is, wordt door een lezer overgeslagen — en door een\n'
      + 'poort die op tekst zoekt stil meegeteld');
  });

  test('er is bewezen werk om tegen te meten', () => {
    assert.ok(MET_WERK.size > 0,
      'data/bewijs/projecten-geo.json levert geen enkel gebied met werk; dan is de noemer leeg');
  });
});

describe('bevinding 8a · areaServed noemt alleen een gebied met bewezen werk', () => {
  test('geen uitgeleverde pagina noemt een gebied zonder bewezen werk', () => {
    const fout = [];
    for (const g of GEMETEN) {
      for (const a of g.areas) {
        if (a.type === 'Country') continue;
        if (!MET_WERK.has(a.naam)) fout.push(`${g.pad} → ${a.type}: ${a.naam}`);
      }
    }
    assert.deepEqual(fout, [],
      'DIT IS BEVINDING 8a, GEMETEN OP HET ARTEFACT. Deze pagina\'s beweren in hun JSON-LD dat\n'
      + 'Vibe in dat gebied levert, terwijl er geen opgeleverd project is — en de zichtbare tekst\n'
      + 'op diezelfde pagina zegt dat zelf. Op 3 december 2026 deden 326 van de 337\n'
      + 'gemeentepagina\'s dat. De generator is gerepareerd; is deze lijst niet leeg, dan is er\n'
      + 'sindsdien geen generatieronde (node scripts/seo/bouw.mjs --offline) over de pagina\'s\n'
      + 'gegaan, of er is een nieuwe Service-knoop bijgekomen die de werkvoorwaarde mist.');
  });

  test('DE SPIEGEL · elk gebied MET werk wordt ook werkelijk genoemd', () => {
    /* Zonder deze kant is de poort te halen door areaServed overal weg te
       laten, en dat is het weghalen van functionaliteit om een eis te halen. */
    const genoemd = new Set(
      GEMETEN.flatMap((g) => g.areas.filter((a) => a.type !== 'Country').map((a) => a.naam)),
    );
    const ontbreekt = [...MET_WERK].filter((n) => !genoemd.has(n)).sort();
    assert.deepEqual(ontbreekt, [],
      'deze gebieden hebben een opgeleverd project en worden door GEEN enkele uitgeleverde\n'
      + 'pagina als areaServed genoemd. De reparatie van 8a mag de ware uitspraak niet ook\n'
      + 'weghalen: een gemeente MET bewezen werk hoort genoemd te worden.');
  });
});
