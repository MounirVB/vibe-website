/* ============================================================================
   MODULE — DE MANAGEMENTSAMENVATTING
   ----------------------------------------------------------------------------
   Het eerste inhoudelijke blad. Vier kerncijfers, één grafiek, en in drie
   zinnen wat deze rapportage zegt.

   WAAROM DIT BESTAAT. Tot hier opende het document met het locatieprofiel:
   gemeente, provincie, adres, BAG-identificaties. Alles juist en niets
   verkeerd, maar wie hem opent ziet dertien bladen met tabellen en moet zelf
   de conclusie opdiepen. Een directielid dat dit op een telefoon openslaat,
   besluit in tien seconden of hij verder leest.

   DRIE REGELS DIE DIT BLAD NIET OVERTREEDT.

   1. GEEN GETAL ZONDER HERKOMST. Onder elk kerncijfer staat waar het vandaan
      komt. Een groot getal zonder bron is precies het soort pagina waar deze
      rapportage zich van onderscheidt.

   2. DE TOEREKENING GELDT OOK HIER. Mag het dak niet aan deze aanvraag worden
      toegerekend — een appartement in een pand met dertig woningen — dan
      staat er geen dakcijfer op dit blad. Een samenvatting die een weigering
      drie bladen verderop tegenspreekt, is erger dan geen samenvatting.

   3. LIEVER DRIE CIJFERS DAN ZES. Een kerncijfer dat wij niet hebben, laten
      wij weg; er komt geen streepje voor in de plaats. Vier vakken met een
      streepje lezen als 'wij weten niets', terwijl twee gevulde vakken
      zeggen wat wij wél weten.
   ========================================================================== */
import { MODULESTATUS } from './contracten.mjs';
import { STATUS } from './bronnen.mjs';
import { gestapeldeStaaf, hoogteUitSvg } from './design/grafiek.mjs';

const NAAM = 'In het kort';
const SLEUTEL = 'samenvatting';

const nf = (n, d = 0) => new Intl.NumberFormat('nl-NL', {
  minimumFractionDigits: d, maximumFractionDigits: d,
}).format(n);

/* Dezelfde aannames als de dakmodule, en met opzet uit ÉÉN plek. Stonden ze
   hier opnieuw, dan zou een wijziging in de dakmodule dit blad stil laten
   afwijken — en twee verschillende getallen voor hetzelfde dak in één
   document is het duurste wat dit rapport kan doen. */
export const AANNAMES = {
  bruikbaarDeel: 0.60,   // obstakels, randen, looppaden
  kwpPerM2: 0.21,        // moduledichtheid
};

function dakcijfers(feiten) {
  const d = feiten.dak;
  if (d?.status !== STATUS.GEMETEN) return null;
  if (feiten.toerekening && !feiten.toerekening.dak.magToerekenen) return null;
  const totaal = d.waarde.opp_dak_totaal_m2;
  if (!(totaal > 0)) return null;

  const bruikbaar = totaal * AANNAMES.bruikbaarDeel;
  const kwp = bruikbaar * AANNAMES.kwpPerM2;
  const perKwp = feiten.opbrengst?.status === STATUS.GEMETEN
    ? feiten.opbrengst.waarde.kwh_per_kwp_per_jaar
    : null;
  return {
    totaal,
    plat: d.waarde.opp_dak_plat_m2 ?? null,
    schuin: d.waarde.opp_dak_schuin_m2 ?? null,
    kwp,
    kwh: perKwp ? kwp * perKwp : null,
    model: feiten.opbrengst?.waarde?.modelversie || null,
  };
}

/**
 * De kerncijfers. Elk met een herkomstregel; wat wij niet hebben, komt er
 * niet in als streepje te staan.
 */
export function kerncijfers(feiten) {
  const uit = [];
  const d = dakcijfers(feiten);

  if (d) {
    uit.push({
      label: 'Dakoppervlak', waarde: `${nf(Math.round(d.totaal))} m²`,
      herkomst: '3DBAG, landelijk hoogtebestand',
    });
    uit.push({
      label: 'Indicatief vermogen', waarde: `${nf(Math.round(d.kwp))} kWp`,
      herkomst: `${Math.round(AANNAMES.bruikbaarDeel * 100)} % bruikbaar, ${nf(AANNAMES.kwpPerM2, 2)} kWp/m² — aanname`,
    });
    if (d.kwh) {
      uit.push({
        label: 'Indicatieve opbrengst', waarde: `${nf(Math.round(d.kwh / 1000))} MWh/jaar`,
        herkomst: `${d.model || 'PVGIS'}, meetjaren 2005–2023`,
      });
    }
  }

  const n = feiten.netbeheerder;
  if (n?.status === STATUS.GEMETEN && n.waarde?.netbeheerder) {
    uit.push({
      label: 'Netbeheerder', waarde: n.waarde.netbeheerder,
      herkomst: n.waarde.zekerheid === 'EENDUIDIG'
        ? 'eenduidig voor deze gemeente'
        : `${n.waarde.aandeel_grootste} % van deze gemeente`,
    });
  }

  const p = feiten.pand;
  if (uit.length < 4 && p?.status === STATUS.GEMETEN && p.waarde?.bouwjaar) {
    uit.push({
      label: 'Bouwjaar', waarde: String(p.waarde.bouwjaar),
      herkomst: 'Basisregistratie Adressen en Gebouwen',
    });
  }

  return uit.slice(0, 4);
}

/** De verdeling plat/schuin als gestapelde staaf. Null als zij niets toevoegt. */
function dakgrafiek(feiten) {
  const d = dakcijfers(feiten);
  if (!d || d.plat == null || d.schuin == null) return null;
  /* Een staaf van 100 % tegen 0 % laat niets zien wat de tabel niet al zegt. */
  if (d.plat <= 0 || d.schuin <= 0) return null;

  const svg = gestapeldeStaaf({
    titel: 'Waaruit dit dak bestaat',
    delen: [
      { label: 'Plat', waarde: Number(d.plat.toFixed(1)) },
      { label: 'Schuin', waarde: Number(d.schuin.toFixed(1)) },
    ],
    eenheid: 'm²',
    totaalLabel: 'dakoppervlak',
  });
  if (!svg) return null;
  return {
    soort: 'grafiek', svg, hoogteMm: hoogteUitSvg(svg),
    voet:
      'De verhouding bepaalt de hellingshoek waarmee wij rekenen: op een plat dak liggen panelen ' +
      'in opgestelde rijen van ongeveer twaalf graden, op een schuin dak volgen zij het dakvlak. ' +
      'Dat verschil werkt door in de opbrengst.',
  };
}

/** Wat deze rapportage in drie zinnen zegt. Rolafhankelijk. */
function kernzin(feiten, ctx) {
  const d = dakcijfers(feiten);
  const rol = ctx?.rol;
  const collectief = ctx?.collectief === true;

  /* EEN GEBIED OF EEN PORTEFEUILLE HEEFT GEEN DAK, en de weigering die daar
     uit de toerekening komt heeft een andere reden dan gedeeld eigendom.
     Zonder dit onderscheid stond er op de gebiedsrapportage van Arnhem
     letterlijk 'deze rapportage gaat over een object waarvan het dak niet aan
     u alleen toebehoort' — over een hele gemeente. */
  if (ctx?.entiteit === 'gebied') {
    return (
      'Deze rapportage gaat over een gebied en niet over één pand. Er is dus geen dak gemeten en ' +
      'geen opbrengst berekend: dat gebeurt per adres, in een vervolgrapportage over de panden ' +
      'die u hieruit kiest. Wat hier staat is de energiecontext van het gebied — wie het net ' +
      'beheert, wat er al gebeurt, en waar de ruimte zit.'
    );
  }

  if (ctx?.entiteit === 'portefeuille') {
    return (
      'Deze rapportage gaat over een lijst panden en niet over één adres. Wij hebben geen daken ' +
      'gemeten: de gegevens komen uit uw eigen bestand. Wat hier staat is wat die lijst bij ' +
      'elkaar laat zien en welke panden het eerst aandacht verdienen. De meting per pand volgt ' +
      'daarna, op de adressen die u aanwijst.'
    );
  }

  if (!d && feiten.toerekening && !feiten.toerekening.dak.magToerekenen) {
    return (
      'Deze rapportage gaat over een object waarvan het dak niet aan u alleen toebehoort. Wij ' +
      'rekenen daarom geen opbrengst voor u uit: dat zou een eigen dak suggereren dat er niet is. ' +
      'Wat er wél staat, is wat het gebouw als geheel kan, en wat er nodig is om daarover met de ' +
      'andere eigenaren een besluit te nemen.'
    );
  }

  if (!d) {
    return (
      'Deze rapportage is opgemaakt uit openbare registers. Waar een gegeven ontbreekt, staat dat ' +
      'er — wij vullen het niet in met een schatting. Wat hieronder staat is daarmee geen advies ' +
      'maar een vertrekpunt: het laat zien waar iets te halen valt en wat er nodig is om dat vast ' +
      'te stellen.'
    );
  }

  const vervolg = collectief
    ? 'Omdat dit een gezamenlijk object is, is de eerste stap niet technisch maar bestuurlijk: ' +
      'een besluit van de eigenaren over wie hierover gaat.'
    : rol === 'beheerder' || rol === 'parkmanager'
      ? 'U beheert dit object maar beslist er niet over; deze rapportage is opgezet om aan de ' +
        'eigenaar voor te leggen.'
      : 'De vervolgstap is een jaarnota en kwartierdata. Zonder uw verbruik in de tijd is er geen ' +
        'terugverdientijd, en zonder terugverdientijd is er geen besluit.';

  return (
    `Op dit dak van ${nf(Math.round(d.totaal))} m² past naar schatting ${nf(Math.round(d.kwp))} kWp aan zonnestroom` +
    (d.kwh ? `, goed voor ongeveer ${nf(Math.round(d.kwh / 1000))} MWh per jaar` : '') +
    '. Dat is een bovengrens uit openbare gegevens en geen aanbieding: obstakels, de ' +
    'dakconstructie en de capaciteit van uw aansluiting zijn op afstand niet vast te stellen. ' +
    vervolg
  );
}

export function samenvattingModule(feiten, ctx = {}) {
  if (!feiten || feiten._blokkade) {
    return {
      naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [],
      waarom: 'Er is geen rapportage opgesteld, dus er valt niets samen te vatten.',
    };
  }

  const kpis = kerncijfers(feiten);
  const grafiek = dakgrafiek(feiten);

  /* GEEN SAMENVATTING ZONDER CIJFERS. Een blad met alleen een alinea erop is
     geen managementsamenvatting maar een inleiding, en die staat al op het
     titelblad. Dan slaan wij dit blad liever over. */
  if (!kpis.length) {
    return {
      naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [],
      waarom:
        'Van dit object is geen enkel kerncijfer vastgesteld. Een samenvatting zonder cijfers is ' +
        'een inleiding, en die staat al voorin.',
    };
  }

  /* HET OBJECT ZELF, MET ZIJN BRON. §29 vraagt dat de eerste inhoudelijke
     pagina antwoord geeft op "wat weten wij over deze locatie". Dat begint
     bij WELKE locatie, en dat gegeven hoort hier met zijn herkomst te staan
     — niet alleen op de omslag, waar geen bron bij past.

     Dit blok is er bijgekomen toen het locatieprofiel naar de technische
     bijlage verhuisde: de adresregel uit de BAG verdween daarmee uit het
     kernrapport, en dat is het enige gegeven dat zegt over welk gebouw dit
     document gaat. */
  const v = feiten.verblijfsobject?.status === STATUS.GEMETEN ? feiten.verblijfsobject : null;
  const objectregels = [];
  if (v?.waarde?.adresregel) {
    objectregels.push({
      label: 'Adres', waarde: v.waarde.adresregel,
      herkomst: 'VASTGESTELD_FEIT',
      bron: 'Basisregistratie Adressen en Gebouwen (BAG), bag:verblijfsobject',
      bron_url: v.bron_url || null, opgehaald: v.opgehaald || null,
    });
  } else if (feiten._aanvraag?.straat) {
    objectregels.push({
      label: 'Adres (door u opgegeven)',
      waarde: [feiten._aanvraag.straat, feiten._aanvraag.huisnummer, feiten._aanvraag.plaats].filter(Boolean).join(' '),
      herkomst: 'DOOR_GEBRUIKER_VERSTREKT',
      bron: 'door u opgegeven; niet in de Basisregistratie teruggevonden',
    });
  }
  if (feiten.gemeente?.naam) {
    objectregels.push({
      label: 'Gemeente', waarde: `${feiten.gemeente.naam}, ${feiten.gemeente.provincie}`,
      herkomst: 'VASTGESTELD_FEIT',
      bron: feiten.geoBron?.bron || 'PDOK Bestuurlijke Gebieden (Kadaster), laag gemeentegebied',
      bron_url: feiten.geoBron?.endpoint || null,
    });
  }

  const blokken = [
    ...(objectregels.length ? [{ soort: 'kenmerken', kop: 'Waar deze rapportage over gaat', regels: objectregels }] : []),
    { soort: 'kpi', kpis },
    { soort: 'voorbehoud', kop: 'Wat deze rapportage zegt', tekst: kernzin(feiten, ctx) },
    grafiek,
  ].filter(Boolean);

  /* Alleen bronnen die hier een WAARDE hebben geleverd. */
  const bronnen = [];
  if (kpis.some((k) => k.herkomst.includes('3DBAG'))) bronnen.push('3DBAG');
  if (kpis.some((k) => k.label === 'Indicatieve opbrengst')) bronnen.push('PVGIS (JRC, European Commission)');
  if (kpis.some((k) => k.label === 'Netbeheerder')) bronnen.push('netbeheerderregister (eigen afgeleide uit mijnaansluiting open data)');
  if (kpis.some((k) => k.label === 'Bouwjaar')) bronnen.push('Basisregistratie Adressen en Gebouwen (BAG), bag:pand');
  if (kpis.some((k) => k.herkomst.includes('aanname'))) bronnen.push('aanname van Vibe Energy');

  return { naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.GEREED, blokken, bronnen };
}
