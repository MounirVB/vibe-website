/* ============================================================================
   MODULE — WETGEVING EN VERPLICHTINGEN
   ----------------------------------------------------------------------------
   De rapportagekant van `wetgeving.mjs`.

   DIT BLAD ZEGT VRIJWEL ALTIJD "WIJ WETEN HET NIET", EN DAT IS DE BEDOELING.
   Gemeten: van de dertien vastgelegde verplichtingen komt er vandaag geen
   enkele op VASTGESTELD. De reden is structureel en geen tekortkoming:
   de energiebesparingsplicht hangt aan het jaarverbruik, en jaarverbruik
   staat op de verbodenlijst van de aanvraag — wij vragen het met opzet niet.
   Label C hangt aan het energielabel, en dat ontbreekt op licentie.

   WAAROM HET BLAD ER DAN TOCH STAAT.
   Omdat "welke verplichting op u van toepassing KAN zijn, en welk gegeven dat
   beslist" commercieel en inhoudelijk het nuttigste is wat wij hier kunnen
   zeggen. Een ondernemer die niet weet dat de energiebesparingsplicht bestaat,
   heeft meer aan die vraag dan aan een leeg blad.

   WAT HIER NOOIT MAG STAAN.
   Dat een Vibe-product zorgt voor naleving, certificering of compliance.
   `wetgeving.mjs` heeft daar een eigen poort voor; deze module roept die aan
   op zijn eigen uitvoer, zodat een toekomstige formulering hem niet omzeilt.
   ========================================================================== */
import { MODULESTATUS } from './contracten.mjs';
import {
  beoordeelVerplichtingen, VERPLICHTINGSTATUS, VERPLICHTINGSTATUSLABEL,
  STATUSVOLGORDE, scanVerbodenBeweringen, GEEN_PRODUCTBELOFTE,
} from './wetgeving.mjs';

const NAAM = 'Wat de wet van u vraagt';
const SLEUTEL = 'wetgeving';

/* De statussen die een lezer moet zien, en in welke volgorde. NIET_VAN_TOEPASSING
   staat er wel in maar achteraan: weten wat NIET hoeft, bespaart geld. */
const TOON = STATUSVOLGORDE;

function regelVoor(u) {
  /* Wat er aan ontbreekt, in één zin. Dit is het veld waar de lezer iets mee
     kan; de status zelf is slechts de kop erboven. */
  const ontbreekt = (u.nog_nodig || u.open_criteria || []).map((x) => (typeof x === 'string' ? x : x.sleutel || x.wat || String(x)));
  if (u.status === VERPLICHTINGSTATUS.VASTGESTELD) {
    return 'alle toepassingscriteria zijn met gemeten gegevens getoetst en voldaan';
  }
  if (u.status === VERPLICHTINGSTATUS.TOEKOMSTIG) {
    return u.waarom || 'deze verplichting gaat later in';
  }
  if (u.status === VERPLICHTINGSTATUS.NIET_VAN_TOEPASSING) {
    return u.waarom || 'aantoonbaar niet van toepassing op dit object';
  }
  if (ontbreekt.length) {
    return `beslissend is: ${ontbreekt.slice(0, 2).join(' en ')}`;
  }
  return u.waarom || 'de toepassingscriteria zijn bekend, de gegevens niet';
}

/* ==========================================================================
   DE BIJLAGE — een tabel die TELT en een lijst die VERTELT
   --------------------------------------------------------------------------
   GEMETEN: de eerste opzet zette alle open punten per verplichting in één
   tabelcel. De langste cel werd 947 tekens en de tabel 11.523; dat waren
   ruim acht bladen tabel die niemand leest, want een alinea in een cel van
   vier kolommen is onleesbaar.

   Een tabel hoort te TELLEN. De punten zelf staan eronder als lijst, en
   alleen voor de verplichtingen waar het iets uitmaakt — die op MOGELIJK
   staan. Bij de rest is 'wij hebben de gegevens niet' het hele verhaal.
   ========================================================================== */
function bijlageblokken(alle) {
  const blokken = [{
    soort: 'tabel',
    kop: 'Per verplichting: wat er is getoetst',
    kolommen: ['Verplichting', 'Grondslag', 'Status', 'Getoetst', 'Open'],
    rijen: alle.map((u) => [
      u.naam || u.sleutel,
      [u.grondslag?.regeling, u.grondslag?.artikel].filter(Boolean).join(' '),
      VERPLICHTINGSTATUSLABEL[u.status] || u.status,
      String((u.getoetst || []).length),
      String((u.niet_vastgesteld || []).length),
    ]),
    voet:
      'De kolom GETOETST telt de toepassingscriteria waarvoor wij een gemeten gegeven hadden; '
      + 'OPEN telt wat wij niet hebben kunnen vaststellen. Een criterium met uitkomst ONBEKEND '
      + 'betekent dat wij het gegeven missen — niet dat de verplichting niet geldt.',
  }];

  /* De open punten voluit, maar alleen waar zij iets veranderen. Een
     verplichting op ONVOLDOENDE_GEGEVENS mist per definitie alles; die
     opsomming voegt niets toe aan de telling hierboven. */
  const relevant = alle.filter(
    (u) => u.status === VERPLICHTINGSTATUS.MOGELIJK && (u.niet_vastgesteld || []).length,
  );
  for (const u of relevant) {
    blokken.push({
      soort: 'kenmerken',
      kop: `Open punten bij ${u.naam || u.sleutel}`,
      regels: (u.niet_vastgesteld || []).slice(0, 6).map((t, i) => ({
        label: `Punt ${i + 1}`,
        waarde: String(t),
        herkomst: 'AFGELEID',
        bron: [u.grondslag?.regeling, u.grondslag?.artikel].filter(Boolean).join(' ') || 'wetgeving',
      })),
    });
  }
  return blokken;
}

export function wetgevingModule(feiten, ctx = {}) {
  if (!feiten || typeof feiten !== 'object' || feiten._blokkade) {
    return {
      naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [],
      waarom: 'Er is geen object vastgesteld, dus er is geen verplichting aan te koppelen.',
    };
  }

  let uitkomst;
  try {
    uitkomst = beoordeelVerplichtingen(feiten, ctx);
  } catch (e) {
    return {
      naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [],
      waarom: `Het verplichtingenregister is niet te lezen: ${e.message}`,
    };
  }

  const alle = uitkomst.uitkomsten || uitkomst.verplichtingen || [];
  if (!alle.length) {
    return {
      naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [],
      waarom: 'Er staan geen verplichtingen in het register.',
    };
  }

  /* NIET_VAN_TOEPASSING laten wij weg uit de hoofdtabel zodra er meer dan
     drie zijn: een lezer die twaalf regels 'niet van toepassing' leest, vindt
     de twee die er wél toe doen niet meer. Zij staan dan samengevat eronder. */
  const perStatus = new Map();
  for (const u of alle) {
    if (!perStatus.has(u.status)) perStatus.set(u.status, []);
    perStatus.get(u.status).push(u);
  }
  const nietVanToepassing = perStatus.get(VERPLICHTINGSTATUS.NIET_VAN_TOEPASSING) || [];
  const inTabel = alle.filter(
    (u) => u.status !== VERPLICHTINGSTATUS.NIET_VAN_TOEPASSING || nietVanToepassing.length <= 3,
  );

  const blokken = [];

  if (inTabel.length) {
    blokken.push({
      soort: 'tabel',
      kop: 'Verplichtingen die hier kunnen gelden',
      kolommen: ['Verplichting', 'Status', 'Wat de doorslag geeft'],
      rijen: inTabel
        .sort((a, b) => TOON.indexOf(a.status) - TOON.indexOf(b.status))
        .map((u) => [
          u.naam || u.sleutel,
          VERPLICHTINGSTATUSLABEL[u.status] || u.status,
          regelVoor(u),
        ]),
      voet:
        'Een verplichting komt alleen op VASTGESTELD te staan als elk toepassingscriterium met '
        + 'een GEMETEN gegeven is getoetst. Een keuze in het aanvraagformulier telt daarvoor niet: '
        + 'dat u "kantoorpand" aanvinkt, maakt het pand nog geen kantoor in de zin van de regeling. '
        + 'Dit blad is een wegwijzer en geen juridisch advies.',
    });
  }

  if (nietVanToepassing.length > 3) {
    blokken.push({
      soort: 'voorbehoud',
      kop: `${nietVanToepassing.length} verplichtingen gelden hier aantoonbaar niet`,
      tekst: `${nietVanToepassing.map((u) => u.naam || u.sleutel).join(', ')}.`,
    });
  }

  /* HET VOORBEHOUD DAT DIT BLAD DRAAGT. Niet weg te laten: het is de reden
     dat de rest leesbaar mag zijn. */
  blokken.push({
    soort: 'voorbehoud',
    kop: 'Wat dit blad niet is',
    tekst:
      'Dit is geen juridisch advies en geen toets op naleving. Wij leggen naast elkaar welke '
      + 'regelingen er bestaan en welk gegeven bepaalt of zij op u van toepassing zijn. '
      /* NIET "of u voldoet aan de wet". Poort W1 in wetgeving.mjs zoekt op die
         woordcombinatie om te voorkomen dat een leverancier een
         nalevingsuitspraak doet. Mijn zin zei het tegenovergestelde, maar een
         patroon leest geen ontkenning — en een poort die op een onschuldige
         zin vuurt, wordt uitgezet. Liever de zin aanpassen dan de poort. */
      + `${GEEN_PRODUCTBELOFTE} Het oordeel daarover is aan het bevoegd gezag, niet aan uw installateur.`,
  });

  /* DE POORT OP DE EIGEN UITVOER. `wetgeving.mjs` scant op zes patronen die
     een nalevingsbelofte vormen. Hem hier aanroepen is geen overdaad: deze
     module bouwt nieuwe zinnen, en een belofte die hier ontstaat, zou de
     scan op het register niet raken. */
  /* `scanVerbodenBeweringen` geeft een LIJST bevindingen terug en geen
     {ok, bevindingen}-paar. Een lege lijst is schoon. */
  const bevindingen = scanVerbodenBeweringen(blokken, 'module-wetgeving');
  if (bevindingen.length) {
    return {
      naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [],
      waarom:
        'Dit blad is tegengehouden door de eigen controle op nalevingsbeweringen: '
        + `${bevindingen.map((b) => b.waarom || b.patroon || JSON.stringify(b)).join('; ')}.`,
    };
  }

  const bronnen = [...new Set(
    alle.map((u) => u.grondslag?.regeling).filter(Boolean),
  )].map((r) => `${r} (wetgeving, geraadpleegd via KOOP)`);

  return {
    naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.GEREED, blokken,
    bronnen,
    /* De volledige onderbouwing per criterium gaat naar de bijlage: welk
       criterium is getoetst, met welke waarde, uit welke bron. */
    bijlage: { blokken: bijlageblokken(alle) },
  };
}
