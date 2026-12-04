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

/* DE TITEL VAN EEN BEKENDMAKING IS GEEN NAAM. Gemeten op Twenterand: de
   publicatietitel is 258 tekens en bestaat uit een postadres, twee
   kadastrale aanduidingen, de plaatsnaam en de besluitdatum, in die
   volgorde. Dat is de administratieve kop van het Gemeenteblad en niet iets
   wat een lezer in een tabelcel kan verwerken.

   Wij knippen op de eerste komma na het onderwerp en vallen terug op een
   afkapping op woordgrens. De volledige titel blijft in de bijlage staan,
   want die is nodig om de publicatie terug te vinden. */
function kortetitel(ruw) {
  const t = String(ruw || '').replace(/\s+/g, ' ').trim();
  if (t.length <= 70) return t;
  const komma = t.indexOf(', ');
  if (komma > 20 && komma <= 70) return t.slice(0, komma);
  const knip = t.slice(0, 70).lastIndexOf(' ');
  return `${t.slice(0, knip > 30 ? knip : 70)} …`;
}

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

  /* GEMETEN CONTRACTBREUK. Hier stond `Array.isArray(uit?.waarde) ? … : []`,
     maar `initiatievenVoor()` geeft `waarde` terug als OBJECT:
     `{ aantal_publicaties, treffers: [...] }`. De lijst was dus altijd leeg
     en deze module stond bij ELKE rapportage op LEEG — ook op Twenterand,
     waar het register een energy hub draagt. De datalaag had 110 groene
     toetsen en de module ook; alleen de naad ertussen was niet gemeten. */
  /* GEMETEN CONTRACTBREUK, OP TWEE NIVEAUS.
     1. `initiatievenVoor()` geeft `waarde` terug als OBJECT
        `{ aantal_publicaties, treffers: [...] }` en niet als lijst. De module
        las `Array.isArray(uit.waarde)` en kwam dus ALTIJD op leeg uit — ook
        op Twenterand, waar het register een energy hub draagt.
     2. Elke treffer is zelf een omhulsel: `{ sleutel, niveau, waarom,
        initiatief: {...} }`. Na reparatie van (1) stonden er rijen met
        `null | | Stand van zaken onbekend | datum onbekend`, want de
        velden zitten één laag dieper. Dat was zichtbaar erger dan leeg.

     De datalaag had 110 groene toetsen en deze module ook. Alleen de naad
     ertussen was door niemand gemeten; beide kanten toetsten hun eigen vorm. */
  const treffers = Array.isArray(uit?.waarde?.treffers)
    ? uit.waarde.treffers
    : (Array.isArray(uit?.waarde) ? uit.waarde : []);
  const lijst = treffers
    .map((t) => (t && typeof t === 'object' && t.initiatief ? { ...t.initiatief, _waarom: t.waarom } : t))
    .filter((i) => i && i.naam);

  /* DE VERDENKING VAN EEN DUBBELING WERD BEREKEND EN WEGGEGOOID.
     `initiatievenVoor()` levert `mogelijke_dubbelingen` mee en zegt in zijn
     eigen voorbehoud: "Twee publicaties kunnen hetzelfde initiatief betreffen
     — zie `mogelijke_dubbelingen` voordat u ze telt." Deze module las dat veld
     niet. Gemeten op Twenterand (gemeentecode 1700): twee bekendmakingen,
     ÉÉN verdachte groep (gmb-2025-468361 en gmb-2024-436255, beide
     energy-hub in hetzelfde gebied), en het blad zette er twee rijen neer
     zonder één woord erover. "Twee energy hubs in uw gemeente" is dan een
     getal dat mogelijk één project twee keer telt, en niemand merkt het
     omdat elke rij apart juist is. */
  const dubbelingen = Array.isArray(uit?.waarde?.mogelijke_dubbelingen)
    ? uit.waarde.mogelijke_dubbelingen
    : [];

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
      kortetitel(i.naam),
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

  /* HET AANTAL MET DE VERDENKING ERBIJ, en niet alleen in de bijlage. Wie de
     tabel hierboven telt, moet in dezelfde blik kunnen zien dat twee rijen
     mogelijk één project zijn. De verdenking is een VERDENKING en geen
     vaststelling — gelijke gemeente plus gelijke soort betekent niet
     hetzelfde project — en dat staat er met zoveel woorden bij. */
  if (dubbelingen.length) {
    const publicaties = dubbelingen.reduce((n, g) => n + (g.publicaties?.length || 0), 0);
    blokken.push({
      soort: 'voorbehoud',
      kop: 'Let op bij het tellen van deze initiatieven',
      tekst:
        `Van de ${gesorteerd.length} gevonden bekendmakingen horen er ${publicaties} bij `
        + `${dubbelingen.length} ${dubbelingen.length === 1 ? 'groep' : 'groepen'} die mogelijk `
        + 'HETZELFDE initiatief beschrijven: dezelfde soort in hetzelfde gebied, bijvoorbeeld '
        + 'eerst de ingediende aanvraag en daarna het verleende besluit. Het aantal hierboven is '
        + 'daarom het aantal PUBLICATIES en niet zeker het aantal projecten.\n\n'
        + dubbelingen
          .map((g) => `· ${(g.publicaties || []).join(' en ')} — ${g.waarom}`)
          .join('\n')
        + '\n\nDit is een verdenking en geen vaststelling. Welke twee publicaties werkelijk over '
        + 'één project gaan, is alleen vast te stellen door ze naast elkaar te leggen; de '
        + 'vindplaats van elke publicatie staat in de technische bijlage.',
    });
  }

  const bronnen = [...new Set(top.map((i) => i.bron?.naam).filter(Boolean))];

  return {
    naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.GEREED, blokken, bronnen,
    /* DE BIJLAGE IS HIER GEEN EXTRA MAAR EEN LICENTIEVOORWAARDE.
       `RECHTEN.koop_sru` stelt: altijd met het publicatiekenmerk en de
       publicatiedatum erbij, en met een directe link naar de publicatie.
       Die drie passen niet in de kerntabel — de titel alleen is al 258
       tekens — dus staan zij hier, en daarom staat deze bijlage er ALTIJD
       als er iets gevonden is. Zij stond er eerst alleen bij meer dan zes
       initiatieven; bij twee was de voorwaarde dus niet nagekomen. */
    bijlage: gesorteerd.length ? {
      blokken: [{
        soort: 'tabel',
        kop: 'Alle gevonden initiatieven, met vindplaats',
        /* KENMERK EN VINDPLAATS IN ÉÉN KOLOM. Met vijf kolommen werd de
           kenmerkkolom zo smal dat 'gmb-2025-468361' na het koppelteken
           brak en '468361' alleen op een regel belandde — onleesbaar, en de
           bladkeuring las het terecht als een getal zonder duizendscheiding.
           Samen in één cel blijft het kenmerk heel en breekt de URL, die
           daar wél tegen kan. */
        kolommen: ['Initiatief', 'Stand van zaken', 'Gepubliceerd', 'Publicatiekenmerk en vindplaats'],
        rijen: gesorteerd.map((i) => [
          i.naam,
          statusLabel(i.status),
          datum(i.publicatiedatum) || 'datum onbekend',
          [i.bron?.identificatie || i.sleutel, i.bron?.url].filter(Boolean).join(' · ') || '—',
        ]),
        voet:
          'De volledige titel staat hier zoals de bekendmaking hem draagt; in de tabel op het '
          + 'kernblad is hij ingekort. Het publicatiekenmerk en de vindplaats staan erbij omdat '
          + 'de bron dat als voorwaarde stelt én omdat u de publicatie er zelf mee terugvindt.',
      },
      /* DRIE VELDEN DIE HET REGISTER PER INITIATIEF DRAAGT EN DIE GEEN
         KLANTDOCUMENT BEREIKTEN: `relevante_oplossingen`,
         `potentiele_doelgroep` en `mogelijke_vervolgstap`. Zij staan in
         `initiatieven.mjs` per soort vastgelegd (OPLOSSINGEN_PER_SOORT,
         DOELGROEP_PER_SOORT, VERVOLGSTAP_PER_SOORT) en worden bij het laden
         gekeurd op bestaande oplossingsleutels — maar deze module rendeerde
         ze niet, en daarmee was de hele vertaalslag van 'er is een publicatie'
         naar 'en dit kunt u ermee' onzichtbaar.

         ZIJ STAAN IN DE BIJLAGE EN NIET OP HET KERNBLAD, met twee redenen.
         De eerste: het zijn AFLEIDINGEN VAN ONS per soort initiatief en geen
         uitspraak van de bekendmakende organisatie, en dat verschil is op een
         kernblad naast een gemeten publicatiedatum niet vol te houden. De
         tweede: regel 2 in de kop van dit bestand verbiedt Vibe Energy in
         dezelfde zin als een openbaar initiatief; een vervolgstap die naar de
         BEKENDMAKENDE ORGANISATIE wijst, houdt die grens.

         ALLEEN WAT ER WERKELIJK STAAT. Een leeg veld levert geen regel: een
         initiatief zonder relevante oplossingen krijgt geen rij 'geen', want
         dat zou als beoordeling lezen in plaats van als ontbrekende
         afleiding. */
      ...(gesorteerd.some((i) => vervolgregels(i).length)
        ? [{
          soort: 'tabel',
          kop: 'Wat een initiatief voor u kan betekenen — onze eigen afleiding',
          kolommen: ['Initiatief', 'Soort', 'Voor wie dit kan gelden', 'Mogelijke vervolgstap', 'Oplossingen die dit raakt'],
          rijen: gesorteerd
            .filter((i) => vervolgregels(i).length)
            .map((i) => [
              kortetitel(i.naam),
              String(i.soort || '').replace(/-/g, ' '),
              i.potentiele_doelgroep || '—',
              i.mogelijke_vervolgstap || '—',
              (i.relevante_oplossingen || []).map((s) => String(s).replace(/-/g, ' ')).join(', ') || '—',
            ]),
          voet:
            'Deze drie kolommen zijn een AFLEIDING VAN VIBE ENERGY op grond van het SOORT '
            + 'initiatief, en geen uitspraak van de organisatie die de bekendmaking heeft '
            + 'gedaan. Zij zeggen niet dat u in aanmerking komt en niet dat een oplossing hier '
            + 'passend is; zij zeggen welke vraag het waard is om te stellen. Wat de publicatie '
            + 'zelf vermeldt, vindt u via het publicatiekenmerk in de tabel hierboven.',
        }]
        : []),
      ],
    } : undefined,
  };
}

/**
 * Welke van de drie afgeleide velden dit initiatief werkelijk draagt.
 *
 * Een initiatief zonder enig gevuld veld komt niet in de tabel: een rij met
 * drie streepjes is geen informatie maar ruis.
 */
function vervolgregels(i) {
  return [
    i?.potentiele_doelgroep || null,
    i?.mogelijke_vervolgstap || null,
    (i?.relevante_oplossingen || []).length ? i.relevante_oplossingen : null,
  ].filter(Boolean);
}

export { INITIATIEFSTATUS };
