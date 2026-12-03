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
import { machineleesbareStand } from './capaciteit/index.mjs';
import { STATUS } from './bronnen.mjs';
import { gestapeldeStaaf, hoogteUitSvg } from './design/grafiek.mjs';

const NAAM = 'In het kort';
const SLEUTEL = 'samenvatting';

const nf = (n, d = 0) => new Intl.NumberFormat('nl-NL', {
  minimumFractionDigits: d, maximumFractionDigits: d,
}).format(n);

/* ============================================================================
   DIT BLAD REKENT NIET MEER ZELF
   ----------------------------------------------------------------------------
   Hier stond een EIGEN `AANNAMES` met `bruikbaarDeel` en `kwpPerM2`, met de
   toelichting dat zij "met opzet uit ÉÉN plek" kwamen. Dat was precies niet
   het geval: de dakmodule had dezelfde twee waarden nog een keer, plus een
   halvering van het schuine deel en een afwaardering van het tweede dakschild
   die dit blad niet kende. Gemeten op de uitgeleverde voorbeelden:

     Utrechtseweg 310 Arnhem   dit blad 101 kWp   blad 4  91,8 kWp
     Vijzelstraat 68 Amsterdam dit blad 590 kWp   blad 4 555,4 kWp
     Kerkstraat 1 Cuijk        dit blad  14 kWp   blad 4   7,5 kWp

   De getallen komen nu uit `zon/kern.mjs`, en dit blad drukt dezelfde grens af
   als blad 4: de ONDERgrens. De bovengrens staat in de kernzin als
   bandbreedte. Een blad dat "indicatief" zegt, hoort niet op de gunstigste
   grens te gaan staan.
   ========================================================================== */
import {
  rekenZon, weergave, vermogenUit, opbrengstUit, AANNAMES as ZONAANNAMES,
} from './zon/index.mjs';

export { ZONAANNAMES as AANNAMES };

function dakcijfers(feiten) {
  const d = feiten.dak;
  if (d?.status !== STATUS.GEMETEN) return null;
  const zon = rekenZon({
    dak: d, opbrengst: feiten.opbrengst, toerekening: feiten.toerekening, gemeten: STATUS.GEMETEN,
  });
  /* VIA `vermogenUit()` EN NIET VIA EEN EIGEN VELDTOEGANG. Een weigering van de
     kern draagt die velden niet; alleen die functie kent dat verschil, en zo
     kan een nieuwe weigeringsvorm hier geen stil `undefined` worden. */
  const kwp = vermogenUit(zon);
  if (!(kwp > 0)) return null;
  return {
    zon,
    totaal: zon.totaal_m2,
    plat: d.waarde.opp_dak_plat_m2 ?? null,
    schuin: d.waarde.opp_dak_schuin_m2 ?? null,
    kwp,
    kwh: opbrengstUit(zon),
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
    /* DEZELFDE AFRONDING ALS BLAD 4, en dat is geen stijlkeuze. Dit cijfer
       stond op hele kWp terwijl blad 4 op één decimaal drukt; op Cuijk las dat
       als 14 tegen 7,5. Beide bladen gebruiken nu dezelfde weergavehulp, zodat
       een verschil tussen de bladen nooit meer een afrondingsverschil KAN
       zijn. */
    uit.push({
      label: 'Indicatief vermogen', waarde: weergave.kwp(d.kwp),
      herkomst: `${Math.round(ZONAANNAMES.bruikbaarDeel.waarde * 100)} % bruikbaar, ${nf(ZONAANNAMES.kwpPerM2.waarde, 2)} kWp/m² — aanname, ondergrens`,
    });
    if (d.kwh) {
      uit.push({
        label: 'Indicatieve opbrengst', waarde: weergave.mwh(d.kwh),
        herkomst: `${d.model || 'PVGIS'}, meetjaren 2005–2023`,
      });
    }
  }

  /* ==========================================================================
     DE TRANSPORTCAPACITEIT STAAT VOOR HET BOUWJAAR
     --------------------------------------------------------------------------
     WAAROM DIT KERNCIJFER ER HOORT. §49 vraagt een managementsamenvatting die
     commercieel overtuigt, en gemeten op de voorbeeldenset stond de
     netcongestie nergens in de eerste vier cijfers — zij stond pas op het
     infrastructuurblad, drie bladen verder. Voor een bedrijfspand is "kan ik
     er nog vermogen bij vragen" de vraag die de hele businesscase bepaalt:
     knelt de afname, dan is een warmtepomp of een laadplein geen keuze maar
     een traject, en knelt de teruglevering, dan is een vol dak zonnepanelen
     een investering die niet mag leveren.

     HET IS EEN GEBIEDSSTAND EN GEEN AANSLUITINGSUITSPRAAK — §11. Daarom staat
     het gebied in de waarde, staat de meetdatum in de herkomst, en staat er
     letterlijk "gebiedsstand". Er komt geen kleur, geen MW en geen wachtrij in
     dit cijfer: dat zijn de getallen die, aan één adres gehangen, een uitspraak
     over de aansluiting worden.

     HET STAAT VOOR DE NETBEHEERDER, en dat is de echte keuze. De module levert
     vier cijfers; met een gemeten dak zijn dat dakoppervlak, vermogen en
     opbrengst, en de vierde plaats was van de netbeheerdersnaam. Gemeten: op de
     bedrijfspandvoorbeelden stond daar 'Enexis' en verdween de congestiestand
     volledig van dit blad.

     De naam van de netbeheerder is een WIE, de transportcapaciteit een KAN. De
     drie dakcijfers hierboven zijn alle drie een bovengrens die alleen betekenis
     heeft als er transport voor is; de naam van de beheerder verandert daar
     niets aan en staat voluit op het infrastructuurblad. Zodra er geen
     congestiestand is gemeten, schuift de netbeheerder vanzelf weer op de
     vierde plaats — de volgorde hieronder IS de prioriteit.
     ====================================================================== */
  const cs = machineleesbareStand(feiten.congestie);
  if (uit.length < 4 && cs?.vorm === 'PER_RICHTING'
      && (cs.beperkt_afname !== null || cs.beperkt_teruglevering !== null)) {
    /* KORT, EN DAT IS GEMETEN EN GEEN STIJLKEUZE. Zie de toelichting onder dit
       blok: een lange `herkomst` in een tegel van een kwart blad breekt over
       vier regels en maakt het hele kerncijferblok tientallen millimeters
       hoger. Het gebied, de meetdatum en het voorbehoud van §11 staan daarom in
       de KERNZIN, op volle breedte, waar zij vier millimeter kosten in plaats
       van veertig. */
    const woord = (b) => (b === null ? 'onbekend' : (b ? 'beperkt' : 'ruimte'));
    uit.push({
      label: 'Transportcapaciteit',
      waarde: `afname ${woord(cs.beperkt_afname)}, terug ${woord(cs.beperkt_teruglevering)}`,
      herkomst: `gebiedsstand${cs.vernieuwd_op ? ` ${cs.vernieuwd_op}` : ''}`,
    });
  } else if (uit.length < 4 && cs?.vorm === 'MEERDUIDIG') {
    /* De gemeenteroute. Hier kiest de keten met opzet geen gebied (§10), en
       dus mag hier geen richting staan — ook niet "beperkt". */
    uit.push({
      label: 'Transportcapaciteit',
      waarde: `${cs.gebieden} gebieden`,
      herkomst: 'verschilt per deel van de gemeente',
    });
  }

  const n = feiten.netbeheerder;
  if (uit.length < 4 && n?.status === STATUS.GEMETEN && n.waarde?.netbeheerder) {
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

  /* DE NETZIJDE IN DE KERNZIN, en alleen wanneer zij is gemeten.
     --------------------------------------------------------------------------
     GEMETEN AANLEIDING. De kernzin eindigde met "de capaciteit van uw
     aansluiting is op afstand niet vast te stellen" — waar, maar het laat
     onbesproken wat wij WEL weten: hoe het gebied ervoor staat. Bij een
     beperkte teruglevering is een bovengrens van 600 kWp een getal dat de
     lezer verkeerd leest, en dat is precies het blad waarop hij het snelst
     kijkt.

     DE RICHTING BEPAALT DE ZIN, want zij bepaalt het gesprek: bij een beperkte
     teruglevering gaat het over opslag en over wat je zelf verbruikt, bij een
     beperkte afname over het aangevraagde vermogen en de wachtrij. Beide
     beperkt is een derde gesprek en geen samenvoeging van de twee.
     Niet-vastgesteld krijgt GEEN zin: dan is er niets te zeggen.

     ÉÉN REGEL PER STAND, en dat is GEMETEN en geen stijlkeuze. De eerste versie
     van deze zinnen was twee regels lang en maakte het samenvattingsblad 10,4 mm
     hoger (212,6 → 223,0 mm, gemeten met meetSectiehoogtes op voorbeeld 05).
     Daarmee veranderde de bladindeling, en liepen ZES van de veertien
     voorbeelden één pagina over: 05, 06, 07, 09, 11 en 13, alle zes een
     pandrapportage met een gemeten dak. Een overgelopen blad kost een pagina
     zonder voetregel en een bladnummering die niet meer klopt.

     Het budget per blad is 239 mm van de 257, en de 18 mm speling is op de
     OUDE samenstelling afgeregeld (zie de toelichting bij BUDGET_MM in
     render.mjs). Een zin die het blad 10 mm hoger maakt, verschuift dus wat de
     vuller ernaast kan zetten. Kort houden is hier goedkoper dan de speling
     vergroten, want die kost een blad per twintig over de hele set. */
  const cs = machineleesbareStand(feiten.congestie);
  const netzijde = (() => {
    if (cs?.vorm !== 'PER_RICHTING') return '';
    const a = cs.beperkt_afname; const t = cs.beperkt_teruglevering;
    /* HET GEBIED EN HET VOORBEHOUD STAAN HIER, niet in de tegel. `waar` noemt
       het voedingsgebied bij naam zodat de stand een plaats heeft, en de zin
       sluit met de grens van §11: een gebiedsstand is geen uitspraak over deze
       aansluiting. */
    const waar = cs.gebied ? `gebied ${cs.gebied}` : 'dit gebied';
    const grens = ' Dat is de stand van het gebied en geen uitspraak over uw aansluiting.';
    if (a === true && t === true) {
      return ` In ${waar} knellen afname en teruglevering beide: wat u zelf verbruikt of `
        + `opslaat, hoeft niet door het net.${grens}`;
    }
    if (t === true) {
      return ` In ${waar} is de teruglevering beperkt; een vol dak levert dan niet `
        + `automatisch een vol contract.${grens}`;
    }
    if (a === true) {
      return ` In ${waar} is de afname beperkt; extra vermogen vragen is daar een traject `
        + `met een wachtrij.${grens}`;
    }
    if (a === false && t === false) {
      return ` In ${waar} meldt de netbeheerder voor geen van beide richtingen een beperking.`
        + grens;
    }
    return '';
  })();

  /* DE BANDBREEDTE HOORT IN DEZE ZIN EN NIET IN DE TEGEL. Het kopgetal is de
     ONDERgrens — hetzelfde getal als op blad 4 en in de businesscase — en de
     bovengrens staat hier, met de reden dat zij bestaat. Eerder stond in de
     tegel de bovengrens zonder dat het woord bandbreedte ergens op dit blad
     viel; dan leest de gunstigste grens als dé uitkomst. */
  const band = d.zon?.bandbreedte && d.zon.kwh_boven
    ? ` Ligt een deel van het schuine dak gunstiger dan wij hier aannemen, dan loopt die `
      + `opbrengst op tot ongeveer ${nf(Math.round(d.zon.kwh_boven / 1000))} MWh; welke van de twee `
      + 'geldt, blijkt uit een opname op locatie.'
    : '';

  return (
    `Op dit dak van ${nf(Math.round(d.totaal))} m² past naar schatting ${weergave.kwp(d.kwp)} aan zonnestroom` +
    (d.kwh ? `, goed voor ongeveer ${weergave.mwh(d.kwh).replace('/jaar', ' per jaar')}` : '') +
    '. Dat is een indicatie uit openbare gegevens en geen aanbieding: obstakels, de ' +
    'dakconstructie en de capaciteit van uw aansluiting zijn op afstand niet vast te stellen.' +
    band + netzijde + ' ' +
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
  /* DE CAPACITEITSKAART HOORT IN DE LIJST ZODRA ZIJ HIER IETS LEVERT. Haar
     recht draagt een creditplicht en de voorwaarde dat de meetdatum erbij
     staat; een bron die een blad vult maar niet in de lijst staat, komt langs
     licentiepoort L1 zonder dat haar voorwaarden worden getoetst. De tekst komt
     uit het feit zelf en niet uit een literal, zodat zij niet uiteen kan lopen
     met wat de capaciteitslaag meldt. */
  if (kpis.some((k) => k.label === 'Transportcapaciteit') && feiten.congestie?.bron) {
    bronnen.push(feiten.congestie.bron);
  }

  /* HETZELFDE MACHINELEESBARE VELD ALS DE DAKMODULE, en met opzet DEZELFDE
     uitkomst: een toets kan nu afdwingen dat blad 1 en blad 4 niet alleen
     dezelfde tekst afdrukken maar ook uit dezelfde berekening komen. */
  const zon = feiten.dak?.status === STATUS.GEMETEN
    ? rekenZon({
      dak: feiten.dak, opbrengst: feiten.opbrengst, toerekening: feiten.toerekening,
      gemeten: STATUS.GEMETEN,
    })
    : null;

  return { naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.GEREED, blokken, bronnen, zon };
}
