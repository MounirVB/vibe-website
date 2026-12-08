/* De gemeten fixtures, één keer gelezen.
   ----------------------------------------------------------------------------
   Elke rij in test/data komt LETTERLIJK uit de brondata-export van de
   capaciteitskaart, opgehaald op 30 november 2026. Er is niets verzonnen en
   niets aangepast — ook de rijen zonder postcode en het veld met puntkomma's
   tussen aanhalingstekens staan erin, want dat zijn de gemeten vallen.

   Welke postcodes de toetsen bij naam gebruiken, en waarom:

     6441CV  Brunssum, voedingsgebied TRBK, TenneT Treebeek
             RNB transparant voor beide richtingen, TenneT ROOD voor beide.
             Het gemeten geval uit de FAQ: "Op de overzichtspagina ben ik rood,
             maar op de laag van de regionale netbeheerders ben ik transparant."
     7532CC  Enschede, ESDV — RNB rood bij afname, transparant bij teruglevering
     5151ZN  Heusden, WW — het omgekeerde: transparant bij afname, rood bij teruglevering
     7601AA  Almelo, AMLU — rood op beide RNB-richtingen
     7471AA  Hof van Twente, GO — geel op beide; gemeentecode '1735,0'
     2651VK  Lansingerland, CM19/30 — het veld met puntkomma's in aanhalingstekens
*/
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseerCsv } from '../adapter.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const DATA = join(HIER, 'data');

export function leesFixture(naam) {
  return readFileSync(join(DATA, naam), 'utf8');
}

export function rijenVan(naam) {
  return parseerCsv(leesFixture(naam)).rijen;
}

export const PC6 = 'congestie_pc6.fixture.csv';
export const TENNET = 'tennetcongestie.fixture.csv';
export const PROJECTEN = 'projecten.fixture.csv';
export const JAREN = 'voedingsgebieden_year.fixture.csv';

export function alleRijen() {
  return {
    pc6: rijenVan(PC6),
    tennet: rijenVan(TENNET),
    projecten: rijenVan(PROJECTEN),
    jaren: rijenVan(JAREN),
  };
}

/** Een gemeten rij uit de jaargranulariteitstabel, op gebied en jaar. */
export function jaarrij(gebiedId, jaar = '2026') {
  return rijenVan(JAREN).find((r) => r.voedingsgebied_id === gebiedId && r.jaar === String(jaar)) || null;
}
