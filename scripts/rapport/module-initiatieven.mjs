/* ============================================================================
   MODULE — WAT ER IN DIT GEBIED SPEELT
   ----------------------------------------------------------------------------
   De rapportagekant van `initiatieven.mjs`.

   TWEE REGELS DIE DEZE MODULE NIET MAG BREKEN, en die allebei in de
   datalaag al zijn afgedwongen — hier staan zij nog een keer, want een
   module die zinnen bouwt, kan een belofte maken die het register niet
   draagt.

   1. EEN AANGEKONDIGD INITIATIEF IS GEEN OPERATIONEEL PROJECT. De
      statuslabels zijn zo geschreven dat 'in voorbereiding' en 'operationeel'
      hoorbaar verschillen, ook voor een lezer die de kolom niet leest.
   2. VIBE ENERGY IS NERGENS BIJ BETROKKEN tenzij het in het eigen
      projectregister staat. Deze module noemt Vibe niet in dezelfde zin als
      een openbaar initiatief; de eigen projecten staan in een andere module
      (`praktijkcases`) en dat onderscheid blijft.

   WAT EEN LEZER HIERAAN HEEFT.
   Een ondernemer die overweegt te investeren, wil weten of de gemeente al
   iets doet — een energy hub twee straten verder verandert wat er mogelijk
   is. En een parkmanager die een collectief voorstel moet verdedigen, heeft
   aan een lopend programma meer dan aan een rekensom.
   ========================================================================== */
import { MODULESTATUS } from './contracten.mjs';
import {
  initiatievenVoor, statusLabel, INITIATIEFSTATUS, STATUSRANG,
} from './initiatieven.mjs';
import { STATUS } from './bronnen.mjs';

const NAAM = 'Wat er in dit gebied speelt';
const SLEUTEL = 'initiatieven';

/* Hoeveel initiatieven op het blad komen. Meer dan zes leest niemand, en de
   rangorde in `initiatieven.mjs` zet de meest gevorderde bovenaan. */
const TOON = 6;

const datum = (iso) => {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' });
};

export function initiatievenModule(feiten, ctx = {}) {
  if (!feiten || typeof feiten !== 'object' || feiten._blokkade) {
    return {
      naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [],
      waarom: 'Er is geen gebied vastgesteld, dus er is niets op te zoeken.',
    };
  }
  const gemeentecode = feiten.gemeente?.gemeentecode || null;
  const provincie = feiten.gemeente?.provincie || null;
  if (!gemeentecode && !provincie) {
    return {
      naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [],
      waarom: 'Zonder vastgestelde gemeente kunnen wij geen initiatieven in de omgeving opzoeken.',
    };
  }

  let uit;
  try {
    uit = initiatievenVoor({ gemeentecode, provincie });
  } catch (e) {
    return {
      naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [],
      waarom: `Het initiatievenregister is niet te lezen: ${e.message}`,
    };
  }

  const lijst = Array.isArray(uit?.waarde) ? uit.waarde : [];

  /* EEN LEGE UITKOMST IS EEN UITKOMST. Zij zegt niet dat er niets gebeurt;
     zij zegt dat wij in de bronnen die wij raadplegen niets hebben gevonden.
     Dat onderscheid hoort er letterlijk te staan. */
  if (!lijst.length) {
    return {
      naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [],
      waarom:
        uit?.status === STATUS.FOUT
          ? `Wij konden hier niet naar initiatieven zoeken: ${uit.waarom || 'onbekende reden'}.`
          : 'Wij hebben in de officiële bekendmakingen die wij raadplegen geen energie-initiatief '
            + 'in dit gebied gevonden. Dat betekent niet dat er niets gebeurt — het betekent dat er '
            + 'niets is gepubliceerd op een plek waar wij kijken.',
    };
  }

  const gesorteerd = [...lijst].sort(
    (a, b) => (STATUSRANG[b.status] ?? 0) - (STATUSRANG[a.status] ?? 0),
  );
  const top = gesorteerd.slice(0, TOON);

  const blokken = [{
    soort: 'tabel',
    kop: 'Openbaar aangekondigde initiatieven in de omgeving',
    kolommen: ['Initiatief', 'Soort', 'Stand van zaken', 'Gepubliceerd'],
    rijen: top.map((i) => [
      i.naam,
      String(i.soort || '').replace(/-/g, ' '),
      statusLabel(i.status),
      datum(i.publicatiedatum) || 'datum onbekend',
    ]),
    voet:
      'Deze initiatieven komen uit officiële bekendmakingen van overheden. Een AANGEKONDIGD of IN '
      + 'VOORBEREIDING zijnd initiatief is geen bestaande voorziening: er is een besluit of een '
      + 'voornemen gepubliceerd, meer niet. Vibe Energy is bij geen van deze initiatieven '
      + 'betrokken tenzij dat er uitdrukkelijk bij staat.',
  }];

  if (gesorteerd.length > TOON) {
    blokken.push({
      soort: 'voorbehoud',
      tekst:
        `Er zijn er ${gesorteerd.length} gevonden; hierboven staan de ${TOON} die het verst zijn `
        + 'gevorderd. De volledige lijst staat in de technische bijlage.',
    });
  }

  const bronnen = [...new Set(top.map((i) => i.bron?.naam).filter(Boolean))];

  return {
    naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.GEREED, blokken, bronnen,
    bijlage: gesorteerd.length > TOON ? {
      blokken: [{
        soort: 'tabel',
        kop: 'Alle gevonden initiatieven',
        kolommen: ['Initiatief', 'Soort', 'Stand van zaken', 'Bron', 'Identificatie'],
        rijen: gesorteerd.map((i) => [
          i.naam, String(i.soort || '').replace(/-/g, ' '), statusLabel(i.status),
          i.bron?.naam || '—', i.bron?.identificatie || '—',
        ]),
      }],
    } : undefined,
  };
}

export { INITIATIEFSTATUS };
