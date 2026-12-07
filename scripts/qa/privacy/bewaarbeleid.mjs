/* ============================================================================
   BEWAARBELEID — bewaartermijn, verwijdering op verzoek, scheiding (QA-02)
   ----------------------------------------------------------------------------
   Deze laag voegt GEEN tweede opslag toe. `api/rapport/opslag.js` blijft de
   enige plek die weet waar een rapportage staat; dit bestand leest die opslag,
   meet wat er werkelijk ligt en voert het bewaarbeleid uit over ALLE plekken
   waar iets van een aanvrager achterblijft — niet alleen over de map die de
   opslaglaag kent.

   WAAROM DIT EEN EIGEN LAAG IS, en niet een paar regels in `opslag.js`:

   1. TWEE TERMIJNEN DIE NIET DEZELFDE ZIJN. De ondertekende verwijzing
      verloopt na `GELIJK_SECONDEN` uit `scripts/rapport/uitgifte.mjs`; de DATA
      verloopt na `BEWAARTERMIJN_MS` uit `api/rapport/opslag.js`. Dat zijn twee
      getallen in twee bestanden, en alleen het tweede is instelbaar via de
      omgeving. `toetsTermijnen()` meet of ze nog bij elkaar horen, want het
      verschil is precies waar dit soort voorzieningen stuk gaat: een link die
      werkt op data die weg is, of data die blijft terwijl de klant leest dat
      zij na zeven dagen vervalt.

   2. DE OPSLAGMAP IS NIET DE ENIGE PLEK. Gemeten in deze sessie: de
      wachtrij bewaart in `uitzonderingen` de VOLLEDIGE taak inclusief
      `contact` (naam, e-mail, telefoon, organisatie), de testadapters bewaren
      het verzonden bericht en de lead in het geheugen, en de opdrachtregel
      schrijft momentopnamen naar `uitvoer/rapporten/momentopnamen/` — buiten
      elke termijn, en gevolgd door git. Een verwijderingsverzoek dat alleen
      de opslagmap leegmaakt, laat dus bewijs liggen.

   3. EEN VERWIJDERING DIE NIET IS NAGEMETEN, IS EEN BELOFTE. Daarom geeft
      `verwijderAanvrager()` nooit alleen een aantal terug: hij geeft een
      controle mee die ALLE bytes onder de opslagwortel en in de meegegeven
      structuren opnieuw doorzoekt op de zoektermen. Vindt die iets, dan heet
      de uitkomst ONVOLLEDIG — ook als het verwijderen zelf lukte.

   WAT DEZE LAAG NIET KAN, en dat staat in `ONBEREIKBAAR`: de idempotentiekaart
   en de statuskaart van de CRM-adapter zitten in een closure en zijn van
   buiten niet te wissen, en wat al bij een externe CRM of maildienst ligt,
   ligt daar. Dat is geen tekortkoming van dit bestand maar een naad die de
   hoofdsessie moet leggen; de lijst staat in de uitvoer, zodat niemand denkt
   dat 'verwijderd' compleet is.
   ========================================================================== */
import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  existsSync, readdirSync, readFileSync, statSync, rmSync, writeFileSync,
} from 'node:fs';
import { join, resolve, sep } from 'node:path';

import { geldigId, STATUS } from '../../../api/rapport/opslag.js';
import { GELDIG_SECONDEN, geldigSecondenVoor } from '../../rapport/uitgifte.mjs';

/* De bestandsnamen die één rapportage op schijf vormt. Uit `opslag.js`
   overgenomen en NIET geïmporteerd — het zijn daar letterlijke strings in
   `bewaarResultaat()`. Wijkt die lijst af, dan valt dat op in
   `toetsBestandsnamen()`, die de echte map met deze lijst vergelijkt. */
export const ARTEFACTEN = [
  'meta.json', 'rapport.html', 'rapport.pdf', 'rapport.json', 'momentopname.json',
];

/** Bestanden die NAAST de rapportages onder de opslagwortel kunnen liggen. */
export const LOSSE_BESTANDEN = ['integratiestaat.json'];

/* ======================================================= 1 · DE TERMIJNEN */

/**
 * De twee termijnen zoals ze werkelijk in de code staan, met hun bron.
 * Leest `BEWAARTERMIJN_MS` niet uit de module maar uit de omgeving, zodat
 * dezelfde functie ook de termijn van een ANDER proces kan beoordelen — de
 * constante in `opslag.js` is bij import vastgelegd.
 */
export function termijnen({ omgeving = process.env } = {}) {
  const standaardMs = 7 * 24 * 3600 * 1000;
  const ruw = omgeving.RAPPORT_BEWAARTERMIJN_MS;
  const n = Number(ruw);
  const dataMs = ruw === undefined || ruw === '' || !Number.isFinite(n) ? standaardMs : n;
  return {
    data: {
      ms: dataMs,
      dagen: Number((dataMs / 86_400_000).toFixed(3)),
      bron: 'api/rapport/opslag.js · BEWAARTERMIJN_MS',
      instelbaar: 'RAPPORT_BEWAARTERMIJN_MS',
      standaard: ruw === undefined || ruw === '',
    },
    /* DE LINK VOLGT DE DATA SINDS BESLUIT V11.2 (5 december 2026). Hier stond
       `seconden: GELDIG_SECONDEN` met `instelbaar: null`, en die asymmetrie WAS
       de bevinding BT2. Zij is weggenomen in de code en niet in dit veld: de
       functie `geldigSecondenVoor()` leest dezelfde variabele, dus dit veld
       meet de koppeling en beschrijft haar niet. */
    link: {
      seconden: geldigSecondenVoor(omgeving),
      dagen: Number((geldigSecondenVoor(omgeving) / 86_400).toFixed(3)),
      bron: 'scripts/rapport/uitgifte.mjs · geldigSecondenVoor()',
      instelbaar: 'RAPPORT_BEWAARTERMIJN_MS',
      standaard: geldigSecondenVoor(omgeving) === GELDIG_SECONDEN,
    },
    opruimen: [
      {
        wie: 'api/rapport/index.js · setInterval(60_000) in maakRapportRoutes',
        voorwaarde: 'het serverproces draait',
      },
      {
        wie: 'api/rapport/beheer.js · POST /api/intern/beheer/ruim-op',
        voorwaarde: 'een beheerder met de beheersleutel roept hem aan',
      },
    ],
  };
}

/**
 * Toetst de twee termijnen tegen elkaar en tegen wat de klant te lezen krijgt.
 * @returns {{ok: boolean, bevindingen: Array<{code: string, waarom: string}>}}
 */
export function toetsTermijnen({ omgeving = process.env } = {}) {
  const t = termijnen({ omgeving });
  const b = [];
  const dataSec = t.data.ms / 1000;

  /* EEN VERSCHIL KLEINER DAN ÉÉN SECONDE IS GEEN BEVINDING. De vervaltijd in
     de handtekening staat in HELE seconden en `geldigSecondenVoor()` rondt naar
     boven af, dus een bewaartermijn van 1.500 ms geeft een link van 2 s. Dat is
     de resolutie van het formaat en niet een afwijkend beleid; erop melden zou
     BT1 bij elke niet-ronde millisecondewaarde laten afgaan. */
  if (Math.abs(dataSec - t.link.seconden) >= 1) {
    b.push({
      code: 'BT1',
      waarom:
        `de data vervalt na ${t.data.dagen} dagen en de ondertekende verwijzing na ${t.link.dagen} dagen. ` +
        (dataSec < t.link.seconden
          ? 'De handtekening blijft dus geldig op een rapportage die al weg is; de bezoeker krijgt dan de melding ' +
            'VERLOPEN van de opslaglaag en niet van de uitgifte — dezelfde tekst, een andere oorzaak.'
          : 'De rapportage blijft dus bestaan nadat de verwijzing is verlopen. Zij is dan alleen nog via een ' +
            'nieuwe verwijzing te bereiken, en die wordt bij elke statusopvraging opnieuw gemaakt.'),
    });
  }

  if (t.link.instelbaar === null && t.data.instelbaar) {
    b.push({
      code: 'BT2',
      waarom:
        'de bewaartermijn van de data is instelbaar (RAPPORT_BEWAARTERMIJN_MS) en die van de verwijzing niet. ' +
        'Wie de eerste verzet, verzet de tweede niet mee, en de klanttekst in api/adapters/mail.js en in ' +
        'meldingBij(VERLOPEN) noemt zeven dagen als vast gegeven.',
    });
  }

  /* De klanttekst noemt een hard getal. Dat is alleen waar bij de standaard.
     SINDS BESLUIT V11.2 IS DE VERLOOPPAGINA HIERUIT GEHAALD: `meldingBij()`
     leidt het aantal dagen af via `termijnInWoorden()` en noemt dus altijd de
     werkelijke termijn. Wat overblijft zijn de teksten die NIETS kunnen
     afleiden omdat zij statisch zijn, en die staan hier bij naam — zodat wie de
     termijn verzet, weet welke twee bestanden met de hand mee moeten. */
  if (t.data.dagen !== 7) {
    b.push({
      code: 'BT3',
      waarom:
        `de bewaartermijn staat op ${t.data.dagen} dagen, terwijl aanvraag/index.html en ` +
        'api/adapters/mail.js "zeven dagen" als vaste tekst afdrukken. Een van de twee liegt ' +
        'tegen de aanvrager. De verlooppagina zelf leidt de termijn sinds besluit V11.2 af ' +
        '(scripts/rapport/uitgifte.mjs · termijnInWoorden) en valt hier niet meer onder.',
    });
  }

  return { ok: b.length === 0, bevindingen: b, termijnen: t };
}

/* ====================================================== 2 · WAT ER LIGT */

/** Een pad binnen een wortel, met een harde insluitingscontrole. */
function binnen(wortel, ...delen) {
  const vol = resolve(join(wortel, ...delen));
  const w = resolve(wortel);
  if (vol !== w && !vol.startsWith(w + sep)) {
    throw new Error(`pad buiten de wortel geweigerd: ${vol}`);
  }
  return vol;
}

/**
 * De meta van één rapportage uit een WILLEKEURIGE wortel.
 *
 * `opslag.lees()` kan dit niet: die bindt zijn wortel bij import aan
 * `RAPPORT_OPSLAG`, en een beheerhandeling moet een map kunnen onderzoeken die
 * niet die van het eigen proces is. De vormcontrole op het id komt WEL uit
 * `opslag.js` — één bron voor de enige grendel tussen een verzoek en het
 * bestandssysteem.
 */
export function leesMeta(wortel, id) {
  if (!geldigId(id)) return null;
  const pad = binnen(wortel, id, 'meta.json');
  if (!existsSync(pad)) return null;
  try { return JSON.parse(readFileSync(pad, 'utf8')); } catch { return null; }
}

function bestandenVan(map) {
  const uit = [];
  for (const naam of readdirSync(map)) {
    const pad = join(map, naam);
    const st = statSync(pad);
    if (st.isDirectory()) {
      for (const k of bestandenVan(pad)) uit.push({ ...k, naam: join(naam, k.naam) });
      continue;
    }
    uit.push({ naam, bytes: st.size });
  }
  return uit;
}

/**
 * Wat er WERKELIJK op schijf staat onder een opslagwortel.
 * Geen aannames uit de code: dit leest de map.
 */
export function inventariseer({ wortel }) {
  if (!existsSync(wortel)) {
    return { wortel, bestaat: false, rapportages: [], los: [], onbekend: [], totaalBytes: 0 };
  }
  const rapportages = [];
  const los = [];
  const onbekend = [];
  let totaalBytes = 0;

  for (const d of readdirSync(wortel, { withFileTypes: true })) {
    if (!d.isDirectory()) {
      const bytes = statSync(join(wortel, d.name)).size;
      totaalBytes += bytes;
      los.push({ naam: d.name, bytes, bekend: LOSSE_BESTANDEN.includes(d.name) });
      continue;
    }
    if (!geldigId(d.name)) { onbekend.push(d.name); continue; }
    const bestanden = bestandenVan(join(wortel, d.name));
    for (const b of bestanden) totaalBytes += b.bytes;
    const meta = leesMeta(wortel, d.name);
    rapportages.push({
      id: d.name,
      leesbaar: Boolean(meta),
      status: meta?.status || null,
      aangemaakt: meta?.aangemaakt || null,
      vervalt: meta?.vervalt || null,
      dataversie: meta?.dataversie || null,
      aanvraagvelden: meta?.aanvraag ? Object.keys(meta.aanvraag).sort() : [],
      bestanden,
      bytes: bestanden.reduce((s, b) => s + b.bytes, 0),
    });
  }
  rapportages.sort((a, b) => String(a.aangemaakt).localeCompare(String(b.aangemaakt)));
  return { wortel, bestaat: true, rapportages, los, onbekend, totaalBytes };
}

/**
 * Per rapportage: wanneer vervalt de DATA, wanneer de LINK, en wat er NU geldt.
 *
 * De linkvervaltijd is niet uit de opslag te lezen — zij staat in de
 * handtekening die bij de levering is gemaakt. Wij rekenen hem daarom uit de
 * aanmaaktijd plus `GELDIG_SECONDEN`: dat is de VROEGSTE vervaltijd die een
 * link van deze rapportage kan hebben. Elke latere statusopvraging maakt een
 * nieuwe link met een nieuwe vervaltijd — zie de bevinding LV1.
 */
export function vervalanalyse({ wortel, nu = Date.now() }) {
  const inv = inventariseer({ wortel });
  const rijen = inv.rapportages.map((r) => {
    const aangemaakt = r.aangemaakt ? Date.parse(r.aangemaakt) : null;
    const dataVervalt = r.vervalt ? Date.parse(r.vervalt) : null;
    const linkVervalt = aangemaakt === null ? null : aangemaakt + GELDIG_SECONDEN * 1000;
    return {
      id: r.id,
      status: r.status,
      dataVervalt: dataVervalt ? new Date(dataVervalt).toISOString() : null,
      linkVervaltVroegst: linkVervalt ? new Date(linkVervalt).toISOString() : null,
      dataVerlopen: dataVervalt !== null && dataVervalt < nu,
      linkVerlopen: linkVervalt !== null && linkVervalt < nu,
      dataLeeftLangerDanLink: dataVervalt !== null && linkVervalt !== null && dataVervalt > linkVervalt,
      bytes: r.bytes,
    };
  });
  return {
    wortel,
    gemetenOp: new Date(nu).toISOString(),
    rijen,
    verlopenMaarAanwezig: rijen.filter((r) => r.dataVerlopen).length,
    bytesVerlopen: rijen.filter((r) => r.dataVerlopen).reduce((s, r) => s + r.bytes, 0),
  };
}

/* ============================================ 3 · WAAR STAAT NOG MEER IETS */

/**
 * Het REGISTER van plekken waar iets van een aanvrager achterblijft, met per
 * plek of het bewaarbeleid er werkelijk bij komt. Dit is een vaststelling over
 * de code van deze repository, niet een aanname: elke regel noemt het bestand.
 */
export const BEWAARPLEKKEN = [
  {
    sleutel: 'opslagmap',
    wat: 'meta.json, rapport.html, rapport.pdf, rapport.json, momentopname.json per rapportage',
    waar: 'api/rapport/opslag.js · WORTEL (RAPPORT_OPSLAG)',
    persoonsgegeven: 'het adres van het pand; bij een woonadres is dat een persoonsgegeven',
    gedekt: true,
    hoe: 'vervalt-tijdstempel + ruimVerlopenOp()',
  },
  {
    sleutel: 'cli_momentopnamen',
    wat: 'momentopnamen met de volledige feiten en de aanvraag, per dataversie',
    waar: 'scripts/rapport/cli.mjs · uitvoer/rapporten/momentopnamen/',
    persoonsgegeven: 'het volledige BAG-adres en het vbo-id uit de aanvraag',
    gedekt: false,
    hoe: 'geen vervaltijd, geen opruimer; deze map wordt bovendien door git gevolgd',
  },
  {
    sleutel: 'wachtrij_uitzonderingen',
    wat: 'de volledige taak van een mislukte rapportage, INCLUSIEF contact (naam, e-mail, telefoon, organisatie)',
    waar: 'api/rapport/wachtrij.js · this.uitzonderingen (max 200)',
    persoonsgegeven: 'naam, e-mailadres, telefoonnummer, organisatie',
    gedekt: false,
    hoe: 'blijft tot het proces herstart of tot de 201e mislukking hem verdringt',
  },
  {
    sleutel: 'mailadapter',
    wat: 'het verzonden bericht met de voornaam in de aanhef en het ontvangeradres, en sinds §21 '
      + 'het afleverboek met de ontvanger zolang een herkansing mogelijk is',
    waar: 'api/adapters/mail.js · verzonden[] (testmodus) en het afleverboek',
    persoonsgegeven: 'naam en e-mailadres',
    gedekt: false,
    hoe: 'alleen leegVerzonden() voor ALLE berichten; geen verwijdering per persoon',
    /* DE MEETHAAK. Zie `dekking()`: de dekking van deze plek is een EIGENSCHAP
       van de adapter die er werkelijk is, en geen vaststelling uit een eerdere
       ronde. */
    meet: (adapters) => (adapters?.mail === undefined || adapters?.mail === null
      ? null
      : typeof adapters.mail.vergeetOntvanger === 'function'),
    gedekt_hoe: 'mail.vergeetOntvanger({email, naalden}) wist `verzonden` en minimaliseert het '
      + 'afleverboek, met een nameting over beide plekken',
  },
  {
    sleutel: 'crmadapter_lijst',
    wat: 'de lead met naam, e-mail, telefoon en organisatie plus het opgebouwde verzoeklichaam',
    waar: 'api/adapters/crm.js · geregistreerd[] (testmodus)',
    persoonsgegeven: 'naam, e-mailadres, telefoonnummer, organisatie',
    gedekt: false,
    hoe: 'alleen leeg() voor ALLE leads; geen verwijdering per persoon',
    meet: (adapters) => (adapters?.crm === undefined || adapters?.crm === null
      ? null
      : typeof adapters.crm.vergeetAanvrager === 'function'),
    gedekt_hoe: 'crm.vergeetAanvrager({email, naalden}) zoekt de rapportages van deze persoon op in '
      + '`geregistreerd` en haalt ze daarna via vergeet() uit elke plek van de adapter',
  },
  {
    sleutel: 'crmadapter_statussen',
    wat: 'rapport_id → leadstatus, en de twee kaarten eromheen (leadIds, idempotentiegrendel)',
    waar: 'api/adapters/crm.js · statussen (Map in een closure)',
    persoonsgegeven: 'geen directe, wel een verwijzing naar een verwijderde aanvraag',
    gedekt: false,
    hoe: 'van buiten de module niet te wissen; alleen leeg() wist alles',
    /* TWEE FUNCTIES EN NIET ÉÉN. `vergeet(rapport_id)` wist de kaarten voor één
       rapportage; `vergeetAanvrager()` vindt de rapportages van één persoon. De
       tweede zonder de eerste dekt deze plek niet, en de eerste zonder de
       tweede dekt haar alleen als de aanroeper elk rapport_id al kent. */
    meet: (adapters) => (adapters?.crm === undefined || adapters?.crm === null
      ? null
      : typeof adapters.crm.vergeet === 'function'
        && typeof adapters.crm.vergeetAanvrager === 'function'),
    gedekt_hoe: 'vergeet(rapport_id) wist statussen, leadIds en bevestigdPerSleutel; '
      + 'vergeetAanvrager() roept hem aan voor elk rapport_id van de persoon',
  },
  {
    sleutel: 'idempotentiekaart',
    wat: 'sha256(adres + e-mailadres) → rapport_id',
    waar: 'api/rapport/index.js · idempotent (Map in een closure)',
    persoonsgegeven: 'een hash zonder peper over een kleine veldenset; met een kandidatenlijst herleidbaar',
    gedekt: 'deels',
    hoe: 'wordt na VENSTER_MS (10 min) opgeruimd, maar is van buiten niet te wissen',
  },
  {
    sleutel: 'externe_crm',
    wat: 'de lead bij het dashboard',
    waar: 'LEAD_EINDPUNT (dashboard.vibeenergy.nl)',
    persoonsgegeven: 'naam, e-mailadres, telefoonnummer, organisatie',
    gedekt: false,
    hoe: 'buiten dit systeem; een verwijderingsverzoek moet daar apart worden uitgevoerd',
  },
  {
    sleutel: 'maildienst',
    wat: 'het verzonden bericht bij de verzender',
    waar: 'Resend (api.resend.com)',
    persoonsgegeven: 'naam en e-mailadres',
    gedekt: false,
    hoe: 'buiten dit systeem; de bewaartermijn is die van de dienst',
  },
  {
    sleutel: 'serverlog',
    wat: 'correlatie-id, rapport_id en vastgoedtype per aanvraag',
    waar: 'api/server.js (schrapt email, naam en link) en scripts/dev-server.mjs (schrapt NIETS)',
    persoonsgegeven: 'vandaag geen; de ontwikkelserver schrapt echter niet, dus een nieuwe logregel met een e-mailadres lekt daar wel',
    gedekt: false,
    hoe: 'logrotatie van de omgeving; geen eigen termijn',
  },
];

/* ============================================================================
   DE DEKKING WORDT GEMETEN OP DE ADAPTERS DIE ER ZIJN
   ----------------------------------------------------------------------------
   `BEWAARPLEKKEN[].gedekt` is een VASTSTELLING, en een vaststelling verjaart.
   Dat is hier werkelijk gebeurd: drie regels stonden op `gedekt: false` met
   `hoe: 'alleen leeg() voor ALLE leads'` terwijl `vergeet(rapport_id)` al
   bestond, en de verwijderroutine meldde daardoor een rest op een naad die er
   niet meer was — een AVG-verzoek dat als ONVOLLEDIG werd afgedaan op een
   opslag die leeg was.

   DUS MEET DE EIGENSCHAP EN PIN DE VINDPLAATS NIET. Een plek met een `meet`-
   haak vraagt de adapter of hij de verwijdering kan uitvoeren; een plek zonder
   haak houdt zijn vaststelling, want daar valt niets aan een adapter te vragen
   (een map op schijf, een externe dienst).

   DRIETALLIG, en de derde stand is de hele reden dat dit een functie is: GEEN
   ADAPTER MEEGEGEVEN is `null` — NIET GEMETEN — en niet `false`. Zonder dat
   onderscheid zou een aanroeper die de adapters niet bij de hand heeft, een
   lijst 'onbereikbare plekken' krijgen die uitsluitend zegt dat hij niet heeft
   gekeken.
   ========================================================================== */
export function dekking({ adapters = null } = {}) {
  return BEWAARPLEKKEN.map((p) => {
    if (typeof p.meet !== 'function') return { ...p, gemeten: false };
    const uit = p.meet(adapters);
    return {
      ...p,
      gemeten: true,
      gedekt: uit,
      hoe: uit === true ? (p.gedekt_hoe || p.hoe)
        : (uit === null
          ? 'NIET GEMETEN: er is geen adapter meegegeven, dus is deze plek niet bevraagd'
          : p.hoe),
    };
  });
}

/* ============================================================================
   WAT DEZE LAAG NIET KAN WISSEN — EN WAAROM DIT EEN FUNCTIE NAAST EEN LIJST IS
   ----------------------------------------------------------------------------
   `ONBEREIKBAAR` blijft bestaan en blijft de STATISCHE lijst: zij leest de
   vaststellingen zonder adapter en is daarmee het antwoord op "wat kan deze
   laag in het ALGEMEEN niet". Negen lezers buiten dit bestand gebruiken haar
   zo, en haar vorm veranderen zou die negen stil iets anders geven.

   Wie de werkelijke stand wil, gebruikt `onbereikbaarMet({adapters})`. Dat is
   wat `verwijderAanvrager()` doet, want daar ZIJN de adapters.
   ========================================================================== */
export const ONBEREIKBAAR = BEWAARPLEKKEN.filter((p) => p.gedekt !== true);

/** De onbereikbare plekken, gemeten op de adapters die werkelijk meedoen. */
export function onbereikbaarMet({ adapters = null } = {}) {
  return dekking({ adapters }).filter((p) => p.gedekt !== true);
}

/* ====================================== 4 · DE SLEUTEL VAN EEN AANVRAGER */

export const MINIMALE_PEPER = 32;

/**
 * De pseudonieme sleutel van een aanvrager: HMAC-SHA256 over het e-mailadres
 * met een peper uit de omgeving.
 *
 * WAAROM NIET DE BESTAANDE IDEMPOTENTIESLEUTEL. Die is `sha256` ZONDER peper
 * over vastgoedtype, adres en e-mailadres. Zo'n hash is geen pseudonym maar
 * een vingerafdruk: wie een adressenlijst heeft, rekent hem na. Een HMAC met
 * een peper die alleen in de omgeving staat, is niet na te rekenen zonder die
 * peper.
 *
 * WAAROM ALLEEN HET E-MAILADRES. Een verwijderingsverzoek gaat over een
 * PERSOON en niet over een adres. Wie twee panden heeft laten doorrekenen,
 * verwacht dat beide weg zijn.
 *
 * ER IS MET OPZET GEEN TERUGVAL. Zonder peper geeft deze functie geen sleutel
 * maar een weigering met de reden. Een ingebakken standaardpeper zou werken,
 * en daarom zou niemand merken dat hij er is.
 */
export function aanvragerSleutel(email, { omgeving = process.env } = {}) {
  const peper = omgeving.RAPPORT_PERSOONSSLEUTEL;
  if (typeof peper !== 'string' || peper.length < MINIMALE_PEPER) {
    return {
      ok: false,
      waarom:
        `RAPPORT_PERSOONSSLEUTEL ontbreekt of is korter dan ${MINIMALE_PEPER} tekens. ` +
        'Zonder peper is een pseudonieme sleutel na te rekenen uit een adressenlijst; ' +
        'daarom is er geen terugval op een vaste waarde.',
    };
  }
  const genormaliseerd = String(email || '').trim().toLowerCase();
  if (!genormaliseerd) return { ok: false, waarom: 'geen e-mailadres opgegeven' };
  return {
    ok: true,
    sleutel: `as1-${createHmac('sha256', peper).update(genormaliseerd).digest('base64url').slice(0, 32)}`,
  };
}

/** Twee sleutels vergelijken in constante tijd. */
export function sleutelsGelijk(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const x = Buffer.from(a, 'utf8');
  const y = Buffer.from(b, 'utf8');
  if (x.length !== y.length) return false;
  return timingSafeEqual(x, y);
}

/**
 * Welke rapportages horen bij deze sleutel?
 *
 * GEMETEN VANDAAG: nul, altijd. `opslag.maakAan()` schrijft geen sleutel in de
 * meta en `opslag.verwijderVoorSleutel()` zoekt op `meta.sleutel` — een veld
 * dat nergens wordt gezet. Deze functie leest daarom BEIDE velden en meldt
 * apart hoeveel rapportages helemaal geen sleutel dragen. Dat getal is de
 * naad: zolang het gelijk is aan het totaal, is verwijdering op e-mailadres
 * niet uit te voeren en moet een verzoek op rapport_id worden gedaan.
 */
export function vindVoorSleutel({ wortel, sleutel }) {
  const inv = inventariseer({ wortel });
  const treffers = [];
  let zonderSleutel = 0;
  for (const r of inv.rapportages) {
    const meta = leesMeta(wortel, r.id);
    const kandidaat = meta?.aanvrager_sleutel || meta?.sleutel || null;
    if (!kandidaat) { zonderSleutel += 1; continue; }
    if (sleutelsGelijk(kandidaat, sleutel)) treffers.push(r.id);
  }
  return {
    treffers,
    zonderSleutel,
    totaal: inv.rapportages.length,
    vindbaar: inv.rapportages.length > 0 && zonderSleutel < inv.rapportages.length,
  };
}

/* ================================================= 5 · DE CONTROLE ACHTERAF */

/** Alle bestanden onder een pad, zonder symlinks te volgen. */
function alleBestanden(pad, diep = 0) {
  if (diep > 8 || !existsSync(pad)) return [];
  const st = statSync(pad);
  if (st.isFile()) return [pad];
  if (!st.isDirectory()) return [];
  return readdirSync(pad).flatMap((n) => alleBestanden(join(pad, n), diep + 1));
}

/**
 * Zoekt zoektermen terug in ALLE bytes onder de opgegeven paden en in de
 * meegegeven structuren.
 *
 * Bestanden worden als `latin1` gelezen en niet als utf8: een PDF is geen
 * tekst, en een naam die in een PDF-objectstroom staat, moet net zo goed
 * gevonden worden als een naam in JSON.
 */
export function controleerRestanten({
  paden = [], naalden = [], inGeheugen = [], kleineLetters = true,
}) {
  const alle = naalden.map((n) => String(n ?? '').trim());
  /* TE KORT is ruis: een term van drie tekens vindt zichzelf overal.
     ONTAARD is erger, want hij vindt zichzelf in een BINAIR formaat en leest
     dan als een lek. GEMETEN IN DEZE SESSIE: het synthetische telefoonnummer
     '0000000000' werd gevonden in rapport.pdf op positie 157.625 — daar staat
     de vrije xref-regel `0000000000 65535 f` die elke PDF heeft. Een
     controle die daarop alarm slaat, is een controle die niemand meer
     vertrouwt. Zulke termen worden daarom NIET gezocht en WEL gemeld. */
  const ontaard = alle.filter((n) => n.length >= 4 && new Set(n).size <= 1);
  const teKort = alle.filter((n) => n.length < 4);
  const termen = alle.filter((n) => n.length >= 4 && new Set(n).size > 1);
  const treffers = [];

  for (const basis of paden) {
    for (const bestand of alleBestanden(basis)) {
      let inhoud;
      try { inhoud = readFileSync(bestand, 'latin1'); } catch { continue; }
      const hooi = kleineLetters ? inhoud.toLowerCase() : inhoud;
      for (const t of termen) {
        const naald = kleineLetters ? t.toLowerCase() : t;
        const i = hooi.indexOf(naald);
        if (i !== -1) treffers.push({ soort: 'bestand', waar: bestand, naald: t, positie: i });
      }
    }
  }

  for (const { naam, waarde } of inGeheugen) {
    let tekst;
    try { tekst = JSON.stringify(waarde ?? null); } catch { tekst = String(waarde); }
    const hooi = kleineLetters ? String(tekst).toLowerCase() : String(tekst);
    for (const t of termen) {
      const naald = kleineLetters ? t.toLowerCase() : t;
      if (hooi.includes(naald)) treffers.push({ soort: 'geheugen', waar: naam, naald: t, positie: hooi.indexOf(naald) });
    }
  }

  return {
    schoon: treffers.length === 0,
    treffers,
    gezocht: termen,
    teKort,
    ontaard,
    overgeslagen: teKort.length + ontaard.length,
  };
}

/* ======================================================= 6 · VERWIJDEREN */

/** Eén rapportage verwijderen uit een willekeurige wortel, met insluiting. */
export function verwijderRapportage(wortel, id) {
  if (!geldigId(id)) return { ok: false, waarom: 'ongeldige rapportage-identificatie' };
  const map = binnen(wortel, id);
  if (!existsSync(map)) return { ok: false, waarom: 'bestaat niet' };
  rmSync(map, { recursive: true, force: true });
  return { ok: true };
}

/**
 * Verwijdert ALLES van één aanvrager, en meet achteraf of er niets achterbleef.
 *
 * @param {object} o
 * @param {string} o.wortel            de opslagwortel
 * @param {string[]} o.rapportIds      de rapportages die bij deze aanvrager horen
 * @param {string} [o.email]           om op te zoeken en om op te controleren
 * @param {string[]} [o.naalden]       extra zoektermen (naam, telefoon, organisatie)
 * @param {string} [o.sleutel]         pseudonieme sleutel, als de meta hem draagt
 * @param {string[]} [o.extraPaden]    mappen buiten de opslag (cli-momentopnamen)
 * @param {object} [o.adapters]        {mail, crm} — de testadapters uit de keten
 * @param {object} [o.wachtrij]        de wachtrij, voor rij en uitzonderingen
 */
export function verwijderAanvrager({
  wortel, rapportIds = [], email = null, naam = null, telefoon = null,
  organisatie = null, sleutel = null, extraPaden = [], adapters = {}, wachtrij = null,
}) {
  const stappen = [];
  const naalden = [email, naam, telefoon, organisatie].filter(Boolean);

  /* 1 · de doelen bepalen. Opgegeven id's plus wat op sleutel vindbaar is. */
  const gevonden = sleutel ? vindVoorSleutel({ wortel, sleutel }) : null;
  const doelen = [...new Set([...rapportIds, ...(gevonden?.treffers || [])])].filter(geldigId);
  stappen.push({
    stap: 'doelen bepalen',
    opgegeven: rapportIds.length,
    viaSleutel: gevonden?.treffers.length ?? null,
    zonderSleutelInDeOpslag: gevonden?.zonderSleutel ?? null,
    doelen: doelen.length,
    ...(gevonden && !gevonden.vindbaar
      ? {
        waarschuwing:
          'geen enkele rapportage in deze opslag draagt een aanvragersleutel. ' +
          'Opzoeken op e-mailadres is dus onmogelijk; er zijn alleen de opgegeven rapport_ids verwijderd.',
      }
      : {}),
  });

  /* 2 · de rapportages van schijf. */
  const verwijderd = [];
  const overgeslagen = [];
  for (const id of doelen) {
    const u = verwijderRapportage(wortel, id);
    (u.ok ? verwijderd : overgeslagen).push({ id, waarom: u.waarom || null });
  }
  stappen.push({ stap: 'rapportages van schijf', verwijderd: verwijderd.length, overgeslagen });

  /* 3 · momentopnamen buiten de opslag. Alleen bestanden die een zoekterm
         bevatten, en alleen binnen de opgegeven mappen. Een map die niet is
         meegegeven, wordt niet aangeraakt. */
  const buiten = [];
  for (const basis of extraPaden) {
    for (const bestand of alleBestanden(basis)) {
      let inhoud;
      try { inhoud = readFileSync(bestand, 'latin1').toLowerCase(); } catch { continue; }
      const raakt = naalden.some((n) => inhoud.includes(String(n).toLowerCase()))
        || doelen.some((id) => inhoud.includes(id.toLowerCase()));
      if (!raakt) continue;
      binnen(basis, bestand.slice(resolve(basis).length + 1) || '.');
      rmSync(bestand, { force: true });
      buiten.push(bestand);
    }
  }
  stappen.push({ stap: 'momentopnamen buiten de opslag', verwijderd: buiten.length, mappen: extraPaden });

  /* ==========================================================================
     4 · DE ADAPTERS — NU VIA HUN EIGEN VERWIJDERING
     --------------------------------------------------------------------------
     Hier stond een `splice()` op `adapters.mail.verzonden` en
     `adapters.crm.geregistreerd`, met de aantekening: *"dat is geen nette
     koppeling en daarom staat de naad in ONBEREIKBAAR: mail.js en crm.js horen
     een eigen vergeet(email) te krijgen."* Die twee functies bestaan sinds
     5 december 2026, en het verschil is niet netheid:

       · `mail.verzonden` was de ENIGE mailplek die van buiten te zien was. Het
         AFLEVERBOEK van §21 is de tweede, en een verwijdering die alleen de
         eerste leegt, laat het adres in de tweede staan. Van buiten is dat boek
         niet te spliceren.
       · `crm.geregistreerd` was de enige CRM-lijst die van buiten te zien was.
         `statussen`, `leadIds`, `bevestigdPerSleutel` en de twee
         doorgiftekaarten staan in dezelfde closure en bleven dus staan — en
         juist daardoor meldde stap 7 een rest die er niet meer hoefde te zijn.

     DE TERUGVAL BLIJFT STAAN, en dat is met opzet. Een adapter zonder
     `vergeetOntvanger()`/`vergeetAanvrager()` — een oudere, of een
     vervangende — wordt op de oude manier behandeld, met `bereikbaar: false`
     erbij zodat de uitkomst zegt WELKE weg is gelopen. Een naad die stil van
     weg verandert, is een naad die je niet kunt meten.
     ======================================================================== */
  const uitMail = typeof adapters.mail?.vergeetOntvanger === 'function'
    ? { via: 'mail.vergeetOntvanger()', ...adapters.mail.vergeetOntvanger({ email, naalden }) }
    : {
      via: 'splice op mail.verzonden (deze adapter kent geen vergeetOntvanger)',
      ...wisUitLijst(adapters.mail?.verzonden, (m) => (
        (email && String(m.aan || '').toLowerCase() === String(email).toLowerCase())
        || naalden.some((n) => JSON.stringify(m).toLowerCase().includes(String(n).toLowerCase()))
      )),
    };
  const uitCrm = typeof adapters.crm?.vergeetAanvrager === 'function'
    ? {
      via: 'crm.vergeetAanvrager()',
      ...adapters.crm.vergeetAanvrager({ email, naalden, rapportIds: doelen }),
    }
    : {
      via: 'splice op crm.geregistreerd (deze adapter kent geen vergeetAanvrager)',
      ...wisUitLijst(adapters.crm?.geregistreerd, (g) => (
        doelen.includes(g.lead?.rapport_id)
        || naalden.some((n) => JSON.stringify(g).toLowerCase().includes(String(n).toLowerCase()))
      )),
    };
  stappen.push({ stap: 'de adapters ruimen hun eigen plekken op', mail: uitMail, crm: uitCrm });

  /* 5 · de wachtrij: wachtende taken en uitzonderingen dragen `contact`. */
  const uitRij = wisUitLijst(wachtrij?.rij, (t) => doelen.includes(t.rapport_id)
    || (email && String(t.contact?.email || '').toLowerCase() === String(email).toLowerCase()));
  const uitUitzonderingen = wisUitLijst(wachtrij?.uitzonderingen, (u) => doelen.includes(u.taak?.rapport_id)
    || (email && String(u.taak?.contact?.email || '').toLowerCase() === String(email).toLowerCase()));
  stappen.push({ stap: 'wachtrij', rij: uitRij, uitzonderingen: uitUitzonderingen });

  /* 6 · de controle. Zonder deze stap is 'verwijderd' een belofte. */
  const controle = controleerRestanten({
    paden: [wortel, ...extraPaden],
    naalden: [...naalden, ...doelen],
    inGeheugen: [
      { naam: 'mail.verzonden', waarde: adapters.mail?.verzonden ?? null },
      { naam: 'crm.geregistreerd', waarde: adapters.crm?.geregistreerd ?? null },
      { naam: 'wachtrij.rij', waarde: wachtrij?.rij ?? null },
      { naam: 'wachtrij.uitzonderingen', waarde: wachtrij?.uitzonderingen ?? null },
    ],
  });

  /* ==========================================================================
     7 · WAT ER NA ALLES NOG STAAT — GEMETEN, EN NIET MEER AANGENOMEN
     --------------------------------------------------------------------------
     Hier stond een lus die voor elk doel `crm.status(id)` las en bij een
     treffer de naad *"crm.js heeft geen vergeet(rapport_id); de Map zit in een
     closure"* meldde. Die naad bestond toen die regel werd geschreven, en op
     5 december 2026 niet meer: `vergeet()` wist `statussen`, `leadIds` en de
     idempotentiegrendel, en `vergeetAanvrager()` doet dat voor elk rapport_id
     van één persoon.

     EEN REST OP EEN NAAD DIE NIET BESTAAT, MAAKT EEN VOLLEDIGE VERWIJDERING
     ONVOLLEDIG — en dat is geen cosmetisch verschil: `uitkomst` is wat een
     verwerkingsregister en een antwoord aan een betrokkene uit dit systeem
     lezen. 'ONVOLLEDIG' op een opslag die leeg is, is een onjuiste mededeling
     over een AVG-verzoek.

     DUS: NOG ÉÉN KEER METEN EN NIETS CONCLUDEREN. Staat er na de opruiming
     nog een stand, dan is dat een echte rest en gaat hij in de uitkomst, maar
     dan MET de weg die hem heeft laten staan — `via` uit stap 4 — in plaats
     van met een naad uit een eerdere ronde.
     ======================================================================== */
  const resterend = [];
  for (const id of doelen) {
    if (typeof adapters.crm?.status !== 'function') continue;
    const stand = adapters.crm.status(id);
    if (!stand) continue;
    resterend.push({
      waar: 'api/adapters/crm.js · statussen',
      wat: `rapport_id ${id} heeft daar nog de status ${stand}`,
      naad: `de opruiming liep langs ${uitCrm.via} en die heeft deze stand niet weggehaald`,
    });
  }
  /* En de eigen nameting van de adapters telt mee: zij kennen plekken die van
     buiten niet te zien zijn, dus is hun `resterend` de enige meting daarover. */
  for (const [naam, uit] of [['mail', uitMail], ['crm', uitCrm]]) {
    for (const r of Array.isArray(uit.resterend) ? uit.resterend : []) {
      resterend.push({
        waar: r.waar || `api/adapters/${naam}.js`,
        wat: JSON.stringify(r),
        naad: `${naam}.${naam === 'mail' ? 'vergeetOntvanger' : 'vergeetAanvrager'}() meldt deze plek `
          + 'zelf als niet schoon',
      });
    }
  }

  return {
    uitkomst: controle.schoon && overgeslagen.length === 0 && resterend.length === 0
      ? 'VOLLEDIG'
      : 'ONVOLLEDIG',
    doelen,
    stappen,
    controle,
    resterend,
    /* DE ONBEREIKBARE PLEKKEN WORDEN GEMETEN OP DE ADAPTERS DIE ER WERKELIJK
       ZIJN, en niet uit het register overgeschreven. Zie `dekking()`. */
    onbereikbaar: dekking({ adapters })
      .filter((p) => p.gedekt !== true)
      .map((p) => ({ waar: p.waar, wat: p.wat, hoe: p.hoe })),
  };
}

function wisUitLijst(lijst, hoort) {
  if (!Array.isArray(lijst)) return { gewist: 0, bereikbaar: false };
  let gewist = 0;
  for (let i = lijst.length - 1; i >= 0; i -= 1) {
    let raakt = false;
    try { raakt = hoort(lijst[i]); } catch { raakt = false; }
    if (raakt) { lijst.splice(i, 1); gewist += 1; }
  }
  return { gewist, bereikbaar: true, over: lijst.length };
}

/* ======================================================== 7 · SCHEIDING */

/** Velden die een persoon aanwijzen en dus niet in een rapportage horen. */
export const CONTACTVELDEN = ['naam', 'email', 'telefoon', 'organisatie', 'ip'];

/**
 * Is de rapportage-inhoud gescheiden van de persoon?
 *
 * Twee vragen, en zij zijn niet hetzelfde:
 *   A. staat er een contactveld in de META van een rapportage?
 *   B. staat de WAARDE van een contactgegeven ergens in de bytes?
 *
 * A is een structuurcontrole en die haalt `opslag.schoonAanvraag()` al. B is de
 * meting die telt: een naam kan ook in een PDF, in een momentopname of in een
 * logregel staan.
 */
export function scheidingsanalyse({ wortel, contact = {}, extraPaden = [] }) {
  const inv = inventariseer({ wortel });
  const structuur = [];
  for (const r of inv.rapportages) {
    const velden = r.aanvraagvelden.filter((v) => CONTACTVELDEN.includes(v));
    if (velden.length) structuur.push({ id: r.id, velden });
  }
  const naalden = CONTACTVELDEN.map((v) => contact[v]).filter(Boolean);
  const bytes = controleerRestanten({ paden: [wortel, ...extraPaden], naalden });
  return {
    gescheiden: structuur.length === 0 && bytes.schoon,
    structuur,
    bytes,
    rapportagesGemeten: inv.rapportages.length,
    /* Wat de rapportage WEL draagt en wat dat betekent. Een pandadres is geen
       contactgegeven, maar bij een woonadres is het wel een persoonsgegeven —
       en dat is precies waarom er een bewaartermijn op staat. */
    draagtWel: inv.rapportages[0]?.aanvraagvelden || [],
  };
}

/* ====================================================== 8 · BESTANDSNAMEN */

/**
 * Vergelijkt de artefactenlijst in dit bestand met wat er werkelijk ligt.
 * Een nieuw artefact dat niemand hier opschrijft, wordt wel verwijderd (de map
 * gaat in zijn geheel), maar niet gecontroleerd — en dan is deze lijst stil
 * verouderd.
 */
export function toetsBestandsnamen({ wortel }) {
  const inv = inventariseer({ wortel });
  const gezien = new Set();
  for (const r of inv.rapportages) for (const b of r.bestanden) gezien.add(b.naam);
  const onbekend = [...gezien].filter((n) => !ARTEFACTEN.includes(n));
  return { ok: onbekend.length === 0, gezien: [...gezien].sort(), onbekend };
}

/* ================================= 9 · SLEUTELS IN DE UITVOER VAN EEN PROCES

   WAAROM DEZE CONTROLE BESTAAT. Bij de doorzetproef is de wegwerpsleutel van
   de ontwikkelserver in een logbestand beland: `scripts/dev-server.mjs` drukt
   hem bij het opstarten naar stdout, en wie die stdout naar een bestand leidt,
   schrijft de sleutel naar schijf. Dat is geen fout van de proef maar van de
   afdrukregel, en zolang die regel bestaat gebeurt het bij elke volgende run
   opnieuw. Dus meten we hem in plaats van hem te onthouden.

   DE LIJST IS GEMETEN, niet verzonnen. Commando:
     grep -rhno "process\.env\.[A-Z_0-9]*\(SLEUTEL\|KEY\|TOKEN\|SECRET\|
       WACHTWOORD\|PASS\)[A-Z_0-9]*" api scripts aanvraag | sed 's/.*env\.//' |
       sort -u
   Dat gaf op 916a570 precies deze vier namen, en de toets `de lijst dekt elke
   geheime variabele in de boom` herhaalde die meting groen op a40fee0. Komt er
   een vijfde naam bij, dan valt die toets om en wordt deze lijst bijgewerkt in
   plaats van stil te verouderen.

   EN DAT IS OP 7 DECEMBER 2026 GEBEURD, met twee namen tegelijk. Deze toets
   viel om met "niet in SLEUTELVARIABELEN: QA_HARNESS_SECRET,
   SUPABASE_SERVICE_ROLE_KEY" — precies waarvoor hij is gebouwd. Beide komen uit
   `scripts/release/leadintegratie.mjs`, de gecontroleerde integratietest van de
   leadketen, en beide zijn werkelijk geheim:

     QA_HARNESS_SECRET          ondertekent de testcontextkopregel van het
                                Vibe-platform. Wie hem heeft, kan schrijfacties
                                als test markeren en dus buiten CRM en
                                rapportage houden.
     SUPABASE_SERVICE_ROLE_KEY  omzeilt RLS volledig.

   Zij staan nu in deze lijst, zodat controle 9 ook voor hen meet dat geen
   enkele afdrukregel hun WAARDE naar stdout schrijft. */
export const SLEUTELVARIABELEN = [
  'RAPPORT_BEHEER_SLEUTEL',
  'BEHEER_SLEUTEL',
  'RAPPORT_UITGIFTE_SLEUTEL',
  'RESEND_API_KEY',
  'QA_HARNESS_SECRET',
  'SUPABASE_SERVICE_ROLE_KEY',
];

/** De bestanden die bij het opstarten iets naar stdout schrijven. */
export const AFDRUKBESTANDEN = ['scripts/dev-server.mjs', 'api/server.js'];

/**
 * Drukt een regel de WAARDE van een geheim af, of alleen zijn aanwezigheid?
 *
 * Dit onderscheid is de hele controle. `key ? 'present' : 'MISSING'` is goed
 * gedrag en mag niet als bevinding langskomen, anders went men aan de melding.
 * Alleen een interpolatie die NIETS anders is dan de variabele zelf zet de
 * waarde op de uitvoer.
 *
 * @returns {Array<{variabele: string, uitdrukking: string, waarde: boolean}>}
 */
export function keurAfdrukregel(regel) {
  if (!/console\.(log|error|warn|info|debug)/.test(regel)) return [];
  const uit = [];
  /* Elke `${...}` op de regel, plus de losse concatenaties met een + ervoor. */
  const stukken = [...String(regel).matchAll(/\$\{([^}]*)\}/g)].map((m) => m[1]);
  for (const s of stukken) {
    for (const v of SLEUTELVARIABELEN) {
      /* Op naamgrens, anders meldt `BEHEER_SLEUTEL` zich ook in
         `RAPPORT_BEHEER_SLEUTEL` en staat dezelfde regel er twee keer in. */
      if (!new RegExp(`(?<![A-Z0-9_])${v}(?![A-Z0-9_])`).test(s)) continue;
      /* Precies de variabele en niets meer: dan staat de waarde op stdout. */
      const kaal = new RegExp(`^\\s*(process\\.env\\.)?${v}\\s*$`);
      uit.push({ variabele: v, uitdrukking: s.trim(), waarde: kaal.test(s) });
    }
  }
  return uit;
}

/**
 * Leest de opgegeven bronbestanden en meldt elke regel die een sleutelwaarde
 * afdrukt. Leest alleen; raakt niets aan.
 *
 * @param {{wortel: string, bestanden?: string[]}} opties
 * @returns {{ok: boolean, treffers: Array, gekeurd: Array, ontbrekend: string[]}}
 */
export function toetsSleutelAfdruk({ wortel, bestanden = AFDRUKBESTANDEN }) {
  const treffers = [];
  const gekeurd = [];
  const ontbrekend = [];
  const inCommentaar = [];
  for (const rel of bestanden) {
    const pad = resolve(wortel, rel);
    if (!existsSync(pad)) { ontbrekend.push(rel); continue; }
    const regels = readFileSync(pad, 'utf8').split('\n');
    /* ========================================================================
       DEZE POORT LAS ZIJN EIGEN TOELICHTING — GEMETEN OP 5 DECEMBER 2026
       ------------------------------------------------------------------------
       `toetsSleutelAfdruk({wortel})` stond op `ok: false` met ÉÉN treffer:
       scripts/dev-server.mjs regel 225. Die regel is geen code maar de regel
       uit het blokcommentaar dat de OUDE fout beschrijft:

           GEMETEN: `console.log(... ${RAPPORT_BEHEER_SLEUTEL})` zette de WAARDE
           op stdout.

       De afdrukregel zelf is daar al jaren gerepareerd. De poort keurde dus de
       beschrijving van de reparatie af — een valse bevinding, en die is duurder
       dan een gemiste: wie hem drie keer ziet, kijkt de vierde keer niet meer.

       WAAROM `zonderCommentaar()` HIER NIET KAN, en dat is geen voorkeur.
       `scripts/qa/statisch.mjs` vervangt een `/* … *\/`-blok door ÉÉN SPATIE;
       de nieuwe regels erin verdwijnen dus en elk regelnummer ná dat blok
       schuift op. Deze poort MELDT een regelnummer, en een bevinding die naar
       de verkeerde regel wijst, is weer een valse bevinding. `zonderTekenreeksen()`
       kan ook niet: het argument van een `console.log` IS een tekenreeks, en
       zonder die tekenreeks meet deze poort niets meer.

       DUS WORDT DE STAND BIJGEHOUDEN TERWIJL WE DOOR DE REGELS LOPEN. Dat is
       geen tweede commentaarstripper maar een scanner die weet waar hij is;
       hij verandert de bron niet en houdt het regelnummer per definitie gelijk.
       De overgeslagen regels worden GETELD en teruggegeven, zodat een
       commentaarblok dat te veel wegneemt op te merken is in plaats van stil
       de hele meting leeg te maken.
       ====================================================================== */
    let blok = false;
    regels.forEach((ruw, i) => {
      let regel = ruw;
      if (blok) {
        const eind = regel.indexOf('*/');
        if (eind === -1) {
          inCommentaar.push({ bestand: rel, regel: i + 1 });
          return;
        }
        regel = regel.slice(eind + 2);
        blok = false;
      }
      /* Een blok dat op deze regel OPENT en niet sluit: de rest is commentaar. */
      const start = regel.indexOf('/*');
      if (start !== -1 && regel.indexOf('*/', start + 2) === -1) {
        blok = true;
        regel = regel.slice(0, start);
      }
      /* En een regelcommentaar, met dezelfde uitzondering als statisch.mjs
         maakt voor `://` in een URL. */
      regel = regel.replace(/(^|[^:])\/\/.*$/, '$1');
      if (regel.trim() === '') return;
      for (const t of keurAfdrukregel(regel)) {
        const rij = { bestand: rel, regel: i + 1, ...t };
        gekeurd.push(rij);
        if (t.waarde) {
          treffers.push({
            ...rij,
            waarom: `${rel} regel ${i + 1} zet de waarde van ${t.variabele} op stdout. `
              + 'Wie die uitvoer naar een bestand leidt, schrijft het geheim naar schijf.',
            herstel: 'druk de aanwezigheid af in plaats van de waarde, '
              + "bijvoorbeeld `${X ? 'gezet' : 'ONTBREEKT'}`",
          });
        }
      }
    });
  }
  return {
    ok: treffers.length === 0,
    treffers,
    gekeurd,
    ontbrekend,
    /* WAT ER IS OVERGESLAGEN, en niet alleen wat er is gevonden. Een poort die
       stil 400 regels wegneemt, meet niets en staat groen. */
    commentaarregels: inCommentaar.length,
  };
}

/** Een momentopname wegschrijven voor een toets — nooit in productiecode. */
export function _schrijfVoorToets(pad, inhoud) {
  writeFileSync(pad, typeof inhoud === 'string' ? inhoud : JSON.stringify(inhoud, null, 2));
  return pad;
}

export { STATUS };
