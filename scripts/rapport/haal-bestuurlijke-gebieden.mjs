#!/usr/bin/env node
/* ============================================================================
   GEMEENTE- EN PROVINCIENAMEN UIT EEN BRON MET EEN LICENTIE
   ----------------------------------------------------------------------------
   node scripts/rapport/haal-bestuurlijke-gebieden.mjs

   WAAROM DIT BESTAND BESTAAT. `data/geo/gemeenten.json` is opgehaald bij de
   PDOK Locatieserver. Die dienst draagt GEEN licentieverklaring: niet in zijn
   openapi, niet als datasetrecord op data.overheid.nl. Zolang dat zo is, mag
   geen veld van hem in een klantdocument — en gemeente en provincie staan in
   elk rapport.

   De licentiepoort vond dat ook, zodra hij bestond: `L2 pdok_locatieserver`.

   PDOK Bestuurlijke Gebieden (Kadaster) levert dezelfde namen WEL met een
   licentie. Gemeten 29 november 2026 op de collectie-wortel:

       license: CC BY 4.0 -> https://creativecommons.org/licenses/by/4.0/deed.nl

   En de namen komen overeen. Gemeten tegen `data/geo/gemeenten.json`:

       gemeentenaam   340 van 342 gelijk
       provincienaam  342 van 342 gelijk

   De twee afwijkingen zijn de gevallen waar de Locatieserver de spreektaalvorm
   draagt en het register de formele: `Hengelo` tegen `Hengelo (O)`, en
   `Den Haag` tegen `'s-Gravenhage`. Het rapport neemt de FORMELE naam, want
   die is de naam waarvan wij het gebruiksrecht kunnen aantonen.

   DIT BESTAND VERVANGT `data/geo/gemeenten.json` NIET. Dat register draagt ook
   slugs, aliassen en centroïden, en de hele SEO-keten hangt eraan. Hier staan
   uitsluitend de twee velden die in een klantrapport terechtkomen.
   ========================================================================== */
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));
const WORTEL = join(HIER, '..', '..');
const DOEL = join(WORTEL, 'data/geo/bestuurlijke-gebieden.json');

const BASIS = 'https://api.pdok.nl/kadaster/bestuurlijkegebieden/ogc/v1';
const UA = 'vibe-report-engine/0.1 (bronregister; read-only)';

async function json(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!r.ok) throw new Error(`${url} gaf HTTP ${r.status}`);
  return r.json();
}

async function hoofd() {
  /* De licentie wordt OPGEHAALD, niet aangenomen. Een bronregister dat zijn
     eigen licentieclaim niet meet, is een bewering. */
  const wortel = await json(`${BASIS}/collections?f=json`);
  const licentie = (wortel.links || []).find((l) => l.rel === 'license');
  if (!licentie) throw new Error('geen licentieverwijzing op de collectiewortel — niet gebruiken');

  const fc = await json(`${BASIS}/collections/gemeentegebied/items?limit=1000&f=json`);
  const kenmerken = (fc.features || []).map((f) => f.properties).filter((p) => p?.code);
  if (kenmerken.length < 300) throw new Error(`slechts ${kenmerken.length} gemeenten — dat is te weinig`);

  const per_gemeente = {};
  const provincies = new Set();
  for (const p of kenmerken) {
    const code = String(p.code).replace(/\D/g, '').padStart(4, '0');
    per_gemeente[code] = { naam: p.naam, provincie: p.ligt_in_provincie_naam };
    provincies.add(p.ligt_in_provincie_naam);
  }

  const uit = {
    _toelichting:
      'Gemeente- en provincienaam uit een bron MET een licentie, voor gebruik in klantrapportages. ' +
      'De PDOK Locatieserver draagt geen licentieverklaring en mag daarom geen veld in een ' +
      'klantdocument leveren; deze dienst wel. Gegenereerd door ' +
      'scripts/rapport/haal-bestuurlijke-gebieden.mjs — niet met de hand bijwerken.',
    bron: 'PDOK Bestuurlijke Gebieden (Kadaster), laag gemeentegebied',
    bron_url: `${BASIS}/collections/gemeentegebied/items`,
    licentie: licentie.title || 'CC BY 4.0',
    licentie_url: licentie.href,
    credit: 'Bestuurlijke Gebieden, Kadaster — CC BY 4.0',
    ophaaldatum: new Date().toISOString().slice(0, 10),
    aantal_gemeenten: Object.keys(per_gemeente).length,
    aantal_provincies: provincies.size,
    waarschuwing:
      'Het register verandert bij herindelingen, doorgaans per 1 januari. Draai dit script ' +
      'opnieuw vóór elke release.',
    per_gemeente,
  };

  writeFileSync(DOEL, `${JSON.stringify(uit, null, 2)}\n`);
  console.log(`${DOEL}`);
  console.log(`  ${uit.aantal_gemeenten} gemeenten, ${uit.aantal_provincies} provincies`);
  console.log(`  licentie: ${uit.licentie} (${uit.licentie_url})`);
}

hoofd().catch((e) => { console.error(`FOUT: ${e.message}`); process.exit(1); });
