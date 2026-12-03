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

/* ============================================================================
   DE SYNCHRONISATIETAAK — WAT DEZE VOORRAAD VAN EEN SCHEDULER VRAAGT
   ----------------------------------------------------------------------------
   WAT HIER IS GEMETEN, op 4 december 2026 in deze werkboom:

     · `vernieuwVoorraad()` heeft ÉÉN aanroeper buiten de toetsen, en dat is de
       handmatige opdracht `scripts/sync/cli.mjs` (regel 399). De voorraad
       wordt dus alleen met de hand ververst;
     · `taakregister()` in scripts/sync/scheduler/taken.mjs levert ZES taken —
       bestuurlijke_gebieden, netbeheerder_register, locatieserver_gemeenten,
       cbs_vestigingen, cbs_bedrijfstakken en projecten_eigen — en geen
       capaciteitstaak;
     · het bronregister geeft de capaciteitskaart `actualisatie: {dagen: 1}`,
       de kortste houdbaarheid in dat register.

   EN DE GROND DIE HET TAAKREGISTER DAARVOOR NOEMT, IS MEETBAAR ONJUIST.
   Dat bestand schrijft dat de capaciteitskaart "vast op UITGESCHAKELD" staat.
   Gemeten: `vaste_status` komt in integratiebeheer.mjs precies ÉÉN keer voor
   en die post is TenneT ("Alle rechten zijn voorbehouden"); de post
   capaciteitskaart draagt er geen. En `PER_GEBRUIKSVORM` in ./bron.mjs zet
   OPVRAGING en INTERNE_VERWERKING op TOEGESTAAN met gemeten grond. Er is dus
   geen juridische grens die een taak tegenhoudt — er is een ontbrekende
   koppeling.

   WAT DEZE EXPORT IS, EN WAT ZIJ NIET IS. Zij is de BESCHRIJVING van de taak
   in de vorm die het taakregister leest: een sleutel, een bron, een
   ophaalfunctie, een validatie en een tempogrens. Zij REGISTREERT zichzelf
   niet — `scripts/sync/scheduler/taken.mjs` is een bestand van een andere
   werkstroom en wordt hier niet gewijzigd. Eén regel daar (`capaciteit:
   CAPACITEITSTAAK`) sluit de keten; zolang die regel er niet is, blijft de
   voorraad handwerk en zegt `voorraadstand()` dat hardop.

   WAAROM DE OPHAALSOORT HIER 'EXTERN' IS EN NIET 'BESTAND'. De zes bestaande
   taken lezen óf een gecommitte kopie (nul verzoeken) óf een open dienst. Deze
   taak haalt zeven bestanden bij de bron, waarvan één van 47.032.375 B
   (gemeten 2026-11-30, zie de kop van ./index.mjs). Dat is een extern verzoek
   met een tempogrens, en de voorraad die eruit komt is een WERKKOPIE in een
   genegeerde map — geen gecommitte dataset. Daarom draagt deze taak ook geen
   `dataset`: er is geen bestand in de repository dat zij bijwerkt.
   ========================================================================== */

/** De houdbaarheid die het bronregister aan deze bron geeft, in dagen. */
export const ACTUALISATIE_DAGEN = 1;

/** De standen die `voorraadstand()` onderscheidt. Drie, en geen twee. */
export const VOORRAADSTAND = Object.freeze({
  VERS: 'VERS',
  VEROUDERD: 'VEROUDERD',
  ONTBREEKT: 'ONTBREEKT',
});

/**
 * Is de voorraad nog binnen zijn houdbaarheid?
 *
 * DRIE STANDEN EN NIET TWEE, en dat is dezelfde regel als bij de kleuren: een
 * ONTBREKENDE voorraad is geen verouderde voorraad. Een verouderde voorraad
 * draagt gegevens die te oud zijn; een ontbrekende draagt niets. De eerste
 * vraagt een verversing, de tweede ook een reden waarom hij er nooit kwam.
 */
export function voorraadstand({ werkmap = null, nu = Date.now(), maxDagen = ACTUALISATIE_DAGEN } = {}) {
  const v = leesVoorraad({ werkmap });
  if (!v) {
    return {
      stand: VOORRAADSTAND.ONTBREEKT,
      ouderdom_dagen: null,
      max_dagen: maxDagen,
      waarom:
        'er is geen capaciteitsvoorraad in de werkmap. Dat is GEEN uitspraak dat er nergens '
        + 'congestie is: elke afnemer valt terug op ONBEKEND met de reden. Draai '
        + '`node scripts/sync/cli.mjs capaciteit-vernieuwen`.',
      opdracht: 'node scripts/sync/cli.mjs capaciteit-vernieuwen',
    };
  }
  const dagen = ouderdomInDagen({ werkmap, nu });
  if (dagen === null) {
    return {
      stand: VOORRAADSTAND.ONTBREEKT,
      ouderdom_dagen: null,
      max_dagen: maxDagen,
      waarom:
        'de voorraad draagt geen leesbare `gemeten_op`. Een voorraad zonder meetdatum is niet op '
        + 'houdbaarheid te beoordelen en wordt daarom als ontbrekend behandeld.',
      opdracht: 'node scripts/sync/cli.mjs capaciteit-vernieuwen',
    };
  }
  const verouderd = dagen > maxDagen;
  return {
    stand: verouderd ? VOORRAADSTAND.VEROUDERD : VOORRAADSTAND.VERS,
    ouderdom_dagen: dagen,
    max_dagen: maxDagen,
    gemeten_op: v.gemeten_op,
    bronversie: v.bronversie || null,
    waarom: verouderd
      ? `de voorraad is ${dagen} dagen oud en het bronregister geeft deze bron een houdbaarheid `
        + `van ${maxDagen} dag. De brondata-export draagt per bestand een eigen `
        + 'vernieuwingsdatum; een oudere kopie kan een opgelost knelpunt nog als knelpunt tonen.'
      : null,
    opdracht: verouderd ? 'node scripts/sync/cli.mjs capaciteit-vernieuwen' : null,
  };
}

/**
 * De capaciteitstaak, in de vorm die `taakregister()` leest.
 *
 * DE VIJF VELDEN ZIJN DIE VAN DE ZES BESTAANDE TAKEN, gemeten op de uitkomst
 * van `taakregister()`: `sleutel`, `bron`, `tempo`, `ophalen`, `ophaalwijze`
 * en `valideren`. `dataset` en `entiteiten` ontbreken met opzet — zie de
 * toelichting hierboven.
 *
 * `ophalen` KRIJGT DE WERKMAP VAN DE AANROEPER en kiest die niet zelf, zodat
 * een proefopstelling van de scheduler niet in de echte werkmap schrijft. Dat
 * is dezelfde reden waarom `vernieuwVoorraad()` die parameter al heeft.
 *
 * `valideren` WEIGERT EEN LEGE OPHAALRONDE. Zonder die controle zou een ronde
 * waarin alle zeven bestanden mislukten als geslaagde synchronisatie worden
 * vastgelegd, en dan staat er een verse meetdatum boven oude gegevens — de
 * gevaarlijkste uitkomst van deze hele laag.
 */
export const CAPACITEITSTAAK = Object.freeze({
  sleutel: 'capaciteit_voorraad',
  bron: 'capaciteitskaart',
  /* ÉÉN VERZOEK PER TIEN SECONDEN EN EEN EMMER VAN ÉÉN. De zeven bestanden
     worden serieel gehaald — dat staat zo in `laadBestanden()`, met de reden
     erbij: dit is geen moment om vier verzoeken tegelijk op een bron te zetten
     die ons niets verschuldigd is. Een hogere emmer zou die keuze stil
     terugdraaien. */
  tempo: { per_minuut: 6, capaciteit: 1 },
  ophaalwijze: 'EXTERN',
  actualisatie_dagen: ACTUALISATIE_DAGEN,
  ophalen: ({ werkmap = null } = {}) => async () => {
    const r = await vernieuwVoorraad({ werkmap });
    return {
      waarde: r,
      /* ZEVEN BESTANDEN, SERIEEL. Dit getal is het aantal verzoeken dat deze
         taak naar buiten doet en het hoort verantwoord te kunnen worden; het
         komt uit `BESTANDEN` in ./adapter.mjs en niet uit een aanname. */
      verzoeken: 7,
      soort: 'EXTERN',
      herkomst: r.pad,
    };
  },
  valideren: (uit) => {
    const v = uit?.waarde;
    if (!v?.pad) return { ok: false, waarom: 'de verversing gaf geen pad terug' };
    if (!v.bronversie || v.bronversie === 'ONBEKEND') {
      return {
        ok: false,
        waarom:
          'de voorraad draagt geen bronversie. Zonder bronversie is een bewaarde kopie niet met '
          + 'een verse te vergelijken, en dan kan de invalidatielaag niet zien dat er iets is '
          + 'veranderd.',
      };
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v.gemeten_op || ''))) {
      return { ok: false, waarom: 'de voorraad draagt geen leesbare meetdatum' };
    }
    if (!(Number(v.bytes) > 0)) {
      return {
        ok: false,
        waarom:
          'de weggeschreven voorraad is leeg. Een lege voorraad met een verse meetdatum is '
          + 'gevaarlijker dan geen voorraad: zij leest als een geldige meting zonder knelpunten.',
      };
    }
    return { ok: true };
  },
});
