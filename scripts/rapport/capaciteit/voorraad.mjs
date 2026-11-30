/* ============================================================================
   CAPACITEITSVOORRAAD — de rapportage haalt nooit zelf op
   ----------------------------------------------------------------------------
   WAAROM DIT BESTAAT, en het is geen optimalisatie.

   `laadBestanden()` haalt zes bestanden bij de bron, waarvan één van 47 MB.
   Dat één keer per RAPPORTAGE doen is om drie redenen fout:

     1. §20 van de opdracht verbiedt het letterlijk: "verhoog niet simpelweg
        het aantal API-aanroepen per rapportage".
     2. Het breekt een invariant die al bestond en die een toets bewaakt:
        `scripts/qa/privacy/test/keten-privacy.test.mjs` draait de volledige
        keten en eist NUL externe verzoeken. Toen de capaciteitskaart
        rechtstreeks in `verzamelFeiten()` werd gehangen, werd die toets rood
        — terecht.
     3. Het maakt een rapportage afhankelijk van de beschikbaarheid van een
        bron op dat moment. Gemeten in deze sessie: het bestand
        `voedingsgebieden` gaf drie keer ExpiredToken en een half uur later
        HTTP 200.

   DE ARCHITECTUUR DIE DE OPDRACHT ZELF BESCHRIJFT (§38 t/m §43) is een
   scheduler die bronnen ververst, en afnemers die de verse kopie lezen. Dit
   bestand is die kopie: één voorraad per werkmap, met de bronversie en de
   meetdatum erbij.

   OVER HET RECHT OM DIT TE BEWAREN. `PER_GEBRUIKSVORM.OPSLAG` staat op
   ONBEVESTIGD: de bron geeft geen licentieverklaring. INTERNE_VERWERKING is
   wél toegestaan, en dat is wat dit is — een werkbestand in een map die niet
   in de repository staat (`.sync/` is genegeerd), nooit herpubliceerd, en met
   de meetdatum erin zodat niemand hem voor actueel aanziet.
   HISTORISCHE_MOMENTOPNAME is iets anders en staat ook op ONBEVESTIGD; deze
   voorraad houdt dus GEEN reeks bij, alleen de laatste stand.
   ========================================================================== */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { laadBestanden } from './index.mjs';

const WORTEL = resolve(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..'));

/** Waar de voorraad staat. Dezelfde map als de scheduler, en die is genegeerd. */
export function voorraadpad(werkmap = null) {
  return join(werkmap || join(WORTEL, '.sync'), 'capaciteit', 'voorraad.json');
}

/* De voorraad wordt per proces ÉÉN keer van schijf gelezen. Een rapportage
   leest hem dan uit het geheugen; honderd rapportages lezen hem één keer. */
let _geheugen = null;
let _gelezenVan = null;

/**
 * De voorraad, of null wanneer er geen is.
 *
 * GEEN NETWERK. Deze functie raakt de bron nooit aan — dat is het hele punt.
 * Is er geen voorraad, dan is het antwoord null en bepaalt de aanroeper wat
 * dat betekent. Een lege voorraad is GEEN gebied zonder congestie.
 */
export function leesVoorraad({ werkmap = null, vers = false } = {}) {
  const pad = voorraadpad(werkmap);
  if (!vers && _geheugen && _gelezenVan === pad) return _geheugen;
  if (!existsSync(pad)) return null;
  try {
    const v = JSON.parse(readFileSync(pad, 'utf8'));
    _geheugen = v;
    _gelezenVan = pad;
    return v;
  } catch (e) {
    /* Een kapotte voorraad is geen voorraad. Hem half lezen zou een
       rapportage met halve congestiegegevens opleveren, en dat is erger dan
       geen congestiegegevens. */
    return null;
  }
}

/** Alleen voor toetsen: het geheugen leegmaken zonder het bestand te raken. */
export function _vergeetVoorraad() {
  _geheugen = null;
  _gelezenVan = null;
}

/**
 * De voorraad vernieuwen. DIT is de enige plek die het netwerk raakt, en zij
 * wordt aangeroepen door de scheduler of met de hand — nooit door een
 * rapportage.
 */
export async function vernieuwVoorraad({ werkmap = null } = {}) {
  const bestanden = await laadBestanden();
  const pad = voorraadpad(werkmap);
  mkdirSync(dirname(pad), { recursive: true });

  const voorraad = {
    _wat: 'Werkkopie van de brondata-export van de Capaciteitskaart. INTERN.',
    _recht:
      'OPSLAG staat op ONBEVESTIGD bij de bron; dit is interne verwerking in een '
      + 'genegeerde werkmap, geen publicatie en geen historische reeks.',
    _bron: 'Capaciteitskaart elektriciteitsnet, Netbeheer Nederland',
    bronversie: bestanden.bronversie,
    gemeten_op: new Date().toISOString().slice(0, 10),
    fouten: bestanden.fouten || [],
    niet_opgehaald: bestanden.niet_opgehaald || [],
    bestanden: Object.fromEntries(
      Object.entries(bestanden)
        .filter(([, v]) => v && typeof v === 'object' && !Array.isArray(v) && 'status' in v)
        .map(([k, v]) => [k, v]),
    ),
  };
  writeFileSync(pad, JSON.stringify(voorraad));
  _geheugen = voorraad;
  _gelezenVan = pad;
  return { pad, bronversie: voorraad.bronversie, gemeten_op: voorraad.gemeten_op, bytes: readFileSync(pad).length };
}

/**
 * De voorraad in de vorm die `gebiedsstatusVoor…()` verwacht.
 * Geeft null wanneer er geen bruikbare voorraad is.
 */
export function bestandenUitVoorraad({ werkmap = null } = {}) {
  const v = leesVoorraad({ werkmap });
  if (!v?.bestanden) return null;
  return { ...v.bestanden, bronversie: v.bronversie, fouten: v.fouten || [], niet_opgehaald: v.niet_opgehaald || [] };
}

/** Hoe oud de voorraad is, in dagen. `null` als er geen voorraad is. */
export function ouderdomInDagen({ werkmap = null, nu = Date.now() } = {}) {
  const v = leesVoorraad({ werkmap });
  if (!v?.gemeten_op) return null;
  const t = Date.parse(`${v.gemeten_op}T00:00:00Z`);
  if (Number.isNaN(t)) return null;
  return Math.floor((nu - t) / 86400000);
}
