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
/* §32 — de commerciële kansen, de technische beperkingen en de nog benodigde
   gegevens horen op het EERSTE inhoudelijke blad. Zij komen uit dezelfde
   kansenlaag als het kansenblad, via `kansenVoorRapport()`, zodat er geen
   tweede ingangspunt naar die matrix bestaat. */
import { kansenVoorRapport } from './module-kansen.mjs';
import { KLASSE, TECHNISCH } from './kansen/assen.mjs';
import { gegevenTekst } from './kansen/regels.mjs';
/* §32 — de BELANGRIJKSTE FEITEN van een gebied en van een portefeuille komen
   uit dezelfde modules die ze op hun eigen blad afdrukken, en niet uit een
   tweede lezing van de feiten. Dezelfde keuze als bij `kansenVoorRapport()`
   hierboven: één ingangspunt, zodat blad 1 en het latere blad niet uiteen
   kunnen lopen. Zie de toelichting bij `omgevingscijfers()`. */
import { gebiedModule } from './module-gebied.mjs';
import { portefeuilleModule } from './module-portefeuille.mjs';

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

/* ============================================================================
   DE BELANGRIJKSTE FEITEN VAN EEN GEBIED, EEN PORTEFEUILLE EN EEN WONING
   ----------------------------------------------------------------------------
   §32 noemt als eerste van zes punten "Wat de belangrijkste feiten zijn", en
   sluit af met "Geen administratieve metadata als primaire commerciële
   inzichten". GEMETEN op 5 december 2026 over de twaalf commerciële
   voorbeelden, het kerncijferblok van de eerste inhoudspagina:

     01 gebiedsrapportage Arnhem       Netbeheerder=Liander
     02 bedrijventerrein Arnhem        Netbeheerder=Liander
     04 portefeuille Rotterdam         Netbeheerder=Stedin
     08 appartement Nijmegen           Netbeheerder=Liander, Bouwjaar=2022
     10 appartement Hilversum          Netbeheerder=Liander, Bouwjaar=1909

   Vijf van de twaalf openden met uitsluitend administratieve gegevens: een WIE
   en een registratiejaar. Dat is letterlijk wat de slotregel van §32 uitsluit,
   en de reden was structureel: `dakcijfers()` hierboven is de ENIGE bron van
   een inhoudelijk kerncijfer, en een gebied, een portefeuille en een
   appartement waarvan het dak niet mag worden toegerekend hebben geen dak.
   Alles wat daarna kwam — transportcapaciteit, netbeheerder, bouwjaar — vulde
   de lege plaatsen.

   EN DE FEITEN WAREN ER WEL. Gemeten op dezelfde set:

     01/02  de gebiedsmodule telt 93.277 panden in Arnhem — op blad 3
     04     de portefeuillemodule telt 121 panden en 245.741 m² dak — op blad 3
     08/10  de BAG geeft het woonoppervlak van dit verblijfsobject en het
            aantal verblijfsobjecten in het pand; dat laatste IS de grond
            waarop de dakweigering rust

   DRIE REGELS DIE HIER NIET WORDEN GEBROKEN, en alle drie staan boven in dit
   bestand:

   1 · GEEN GETAL ZONDER HERKOMST. Elk cijfer hieronder draagt zijn
       herkomstregel; waar de module er geen levert, komt het cijfer er niet.
   2 · DE TOEREKENING GELDT OOK HIER. Voor een appartement komt er GEEN
       dakcijfer bij — niet het dak van het pand, niet een deel ervan. Wat er
       bijkomt is het oppervlak van de woning zelf en het aantal woningen in
       het pand, en dat tweede getal is precies waarom er geen dakcijfer staat.
   3 · LIEVER DRIE CIJFERS DAN ZES. Deze functie VULT geen plaatsen op; zij
       levert wat de module heeft en niets meer.

   DE CIJFERS KOMEN UIT DE MODULES ZELF en niet uit een tweede lezing van de
   feiten. `gebiedModule()` en `portefeuilleModule()` zijn zuivere functies van
   `feiten` en `ctx`; ze hier aanroepen levert per definitie dezelfde getallen
   als op hun eigen blad. Dat is dezelfde keuze als bij `kansenVoorRapport()`
   — en zij is er niet voor de netheid: dit bestand draagt bovenaan het
   verslag van de keer dat blad 1 zelf rekende en 101 kWp afdrukte waar blad 4
   91,8 zei.
   ========================================================================== */

/* DE BRON REIST MEE OP HET CIJFER, en dat is geen netheid maar licentiepoort
   L4: een waarde op een blad waarvan de bron de tabel 'Gebruikte bronnen'
   niet bereikt, is precies de vorm waarvoor die regel bestaat. Het veld
   `bronnen` wordt door de kpi-renderer niet gelezen (render.mjs drukt label,
   waarde en herkomst af) en door `samenvattingModule()` opgeteld bij
   `m.bronnen`. */

/** Hoogstens `max` kerncijfers uit de kpi-blokken van een module. */
function kpisUitModule(module, max) {
  if (!module || module.status !== MODULESTATUS.GEREED) return [];
  const uit = [];
  for (const blok of module.blokken || []) {
    if (blok?.soort !== 'kpi') continue;
    for (const k of blok.kpis || []) {
      /* DEZELFDE EIS ALS HIERONDER: label, waarde én herkomst. Een module die
         een kerncijfer zonder herkomst levert, levert het hier niet. */
      if (k?.label && k.waarde != null && k.herkomst) {
        uit.push({ ...k, bronnen: [...(module.bronnen || [])] });
      }
      if (uit.length >= max) return uit;
    }
  }
  return uit;
}

/**
 * De belangrijkste feiten van het ONDERWERP, voor de routes zonder dakcijfer.
 *
 * @param {object} feiten
 * @param {object} ctx
 * @param {number} ruimte  hoeveel kerncijfers er nog bij kunnen
 */
function omgevingscijfers(feiten, ctx, ruimte) {
  if (ruimte <= 0) return [];

  if (ctx?.entiteit === 'gebied') {
    /* De gebiedsmodule levert tot drie cijfers: de pandentelling, het
       grondvlak van die panden en de bovengrens op dat grondvlak. Alle drie
       dragen hun telmethode en peildatum in de herkomstregel. */
    return kpisUitModule(gebiedModule(feiten, ctx), ruimte);
  }

  if (ctx?.entiteit === 'portefeuille') {
    const p = feiten?.portefeuille;
    const m = portefeuilleModule(feiten);
    if (!p || m.status !== MODULESTATUS.GEREED) return [];
    const uit = [];
    const bronnen = [...(m.bronnen || [])];
    const aantal = (p.panden || []).length;
    if (aantal > 0) {
      uit.push({
        label: 'Panden in uw lijst', waarde: nf(aantal),
        /* DE HERKOMST IS DE AANGELEVERDE LIJST, en dat staat er letterlijk.
           Een telling uit een eigen bestand is geen meting van ons; dat
           onderscheid is het hele voorbehoud van de portefeuillemodule. */
        herkomst: p.bestand?.naam
          ? `uit uw objectlijst ${p.bestand.naam}; niet aan de Basisregistratie getoetst`
          : 'uit uw eigen objectlijst; niet aan de Basisregistratie getoetst',
        bronnen,
      });
    }
    /* HET OPTELBARE TOTAAL UIT DE PORTEFEUILLELAAG ZELF, met de dekking die
       zij erbij levert. `toonbaar: false` betekent dat het totaal over te
       weinig panden zou gaan; dan komt het hier niet, net zoals het op het
       portefeuilleblad niet komt. */
    for (const t of Object.values(p.totalen || {})) {
      if (uit.length >= ruimte) break;
      if (!t?.toonbaar || t.optelbaar === false || !(t.som > 0)) continue;
      if (!/dak/i.test(t.naam || '')) continue;
      uit.push({
        label: `${t.naam} bij elkaar`, waarde: `${nf(Math.round(t.som))} ${t.eenheid}`,
        herkomst: `opgeteld over ${nf(t.n)} van de ${nf(t.van)} panden uit uw lijst`,
        bronnen,
      });
    }
    return uit.slice(0, ruimte);
  }

  /* ---- een verblijfsobject: de woning zelf, en waarom er geen dak staat ----
     Dit is de route van voorbeeld 08 en 10. De dakweigering staat drie bladen
     verder en in de kernzin erboven; het GETAL waarop zij rust — het aantal
     woningen in dit pand — stond nergens als kerncijfer.

     ALLEEN OP DE VERBLIJFSOBJECTROUTE, en dat is een gemeten correctie op mijn
     eerste versie. Zonder deze grens kwam 'Oppervlak van deze woning' ook op
     de pandrapportages terecht: gemeten op voorbeeld 07 stond daar
     "Oppervlak van deze woning = 11.505 m²" voor een kantoorverzamelgebouw,
     en het verdrong de netbeheerder uit de vier. Een verblijfsobjectoppervlak
     is alleen een KERNcijfer wanneer het verblijfsobject het ONDERWERP is;
     `VASTGOEDTYPEN` draagt dat als `entiteit: 'verblijfsobject'`. */
  if (ctx?.entiteit !== 'verblijfsobject') return [];
  const uit = [];
  const v = feiten?.verblijfsobject;
  if (v?.status === STATUS.GEMETEN && v.waarde?.oppervlakte_m2 > 0) {
    uit.push({
      label: 'Oppervlak van deze woning', waarde: `${nf(v.waarde.oppervlakte_m2)} m²`,
      herkomst: 'Basisregistratie Adressen en Gebouwen, bag:verblijfsobject',
      bronnen: ['Basisregistratie Adressen en Gebouwen (BAG), bag:verblijfsobject'],
    });
  }
  const p = feiten?.pand;
  const magDak = feiten?.toerekening?.dak?.magToerekenen;
  if (uit.length < ruimte && magDak === false
      && p?.status === STATUS.GEMETEN && p.waarde?.aantal_verblijfsobjecten > 1) {
    uit.push({
      label: 'Woningen in dit pand', waarde: nf(p.waarde.aantal_verblijfsobjecten),
      herkomst: 'Basisregistratie Adressen en Gebouwen, bag:pand — hierom is het dak niet aan '
        + 'deze woning alleen toe te rekenen',
      bronnen: ['Basisregistratie Adressen en Gebouwen (BAG), bag:pand'],
    });
  }
  return uit.slice(0, ruimte);
}

/**
 * De kerncijfers. Elk met een herkomstregel; wat wij niet hebben, komt er
 * niet in als streepje te staan.
 *
 * @param {object} feiten
 * @param {object} [ctx]  uit `stelSamen()`. Zonder ctx blijft het gedrag dat
 *   van vóór 5 december 2026: alleen de dakroute en de administratieve
 *   terugval. De samenvattingsmodule geeft hem altijd mee.
 */
export function kerncijfers(feiten, ctx = {}) {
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

  /* DE BELANGRIJKSTE FEITEN VAN HET ONDERWERP, voor de routes die geen dak
     hebben. Zij staan VOOR de transportcapaciteit en de netbeheerder, want
     §32 vraagt de feiten als eerste van zes punten en de slotregel sluit
     administratieve metadata op die plaats uit. Zie de toelichting bij
     `omgevingscijfers()` voor de meting die hieraan vooraf ging. */
  uit.push(...omgevingscijfers(feiten, ctx, 4 - uit.length));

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

/* ============================================================================
   DE AANBEVOLEN VERVOLGSTAP — OP ALLE VIJF DE PADEN
   ----------------------------------------------------------------------------
   §32 noemt zes dingen die op het eerste inhoudelijke blad moeten staan. Eén
   ervan is "Wat de aanbevolen vervolgstap is", en die VIEL WEG op vier van de
   vijf paden die `kernzin()` kent.

   GEMETEN OORZAAK. De drie vervolgzinnen stonden als `const vervolg` midden in
   `kernzin()` en werden alleen in de SLOTRETURN gebruikt. Die slotreturn is
   onbereikbaar via de vier vroege returns:

     entiteit 'gebied'                 een gebiedsrapportage
     entiteit 'portefeuille'           een lijst panden
     toerekeningsweigering             een object met gedeeld dak
     geen gemeten dak                  een pand waarvan wij geen dak hebben

   Juist de gebiedsrapportage — het instapproduct van de acquisitieketen — had
   daarmee geen aanbevolen vervolgstap op blad 1.

   DE VIER NIEUWE TEKSTEN ZIJN NIET BEDACHT. Elk van de vier vroege returns
   besluit al met wát er nodig is ("dat gebeurt per adres", "de meting per pand
   volgt daarna", "wat er nodig is om daarover met de andere eigenaren een
   besluit te nemen", "wat er nodig is om dat vast te stellen"). Hier wordt dat
   een BENOEMDE stap in plaats van een bijzin, in dezelfde bewoording en met
   dezelfde grens. De drie bestaande teksten voor het pandpad zijn woordelijk
   overgenomen.

   DIT IS GEEN TWEEDE STAPPENLIJST. De volledige vervolgstappen staan in de
   module `vervolgstappen` en blijven daar; dit is de ÉÉNE stap die op blad 1
   hoort, en de toets `samenvatting-paragraaf32.test.mjs` kruist hem tegen de
   eerste stap van die module, zodat de twee niet uiteen kunnen lopen.
   ========================================================================== */
/**
 * De eerste stap die de lezer zelf kan zetten, in één zin.
 *
 * @param {object} feiten
 * @param {object} ctx
 * @returns {string} altijd gevuld; er is geen pad zonder vervolgstap
 */
export function vervolgstap(feiten, ctx = {}) {
  if (ctx?.entiteit === 'gebied') {
    return 'Kies uit dit gebied de adressen waarover u verder wilt; daarop maken wij de '
      + 'rapportage per pand, met een gemeten dak en een eigen doorrekening.';
  }
  if (ctx?.entiteit === 'portefeuille') {
    return 'Wijs uit uw eigen bestand de panden aan die het eerst aandacht verdienen; op die '
      + 'adressen doen wij de meting per pand.';
  }
  const d = dakcijfers(feiten);
  if (!d && feiten?.toerekening && !feiten.toerekening.dak.magToerekenen) {
    return 'Laat vastleggen wie over het dak en de aansluiting van dit gebouw beschikt, en leg '
      + 'deze rapportage aan de andere eigenaren voor; zonder dat besluit is er geen aanvraag '
      + 'te doen.';
  }
  if (!d) {
    return 'Lever een recente jaarnota aan en laat het dak op locatie opnemen; zonder een '
      + 'gemeten dak en zonder verbruik is er geen opbrengst en dus geen terugverdientijd.';
  }
  /* De drie bestaande teksten, woordelijk. */
  if (ctx?.collectief === true) {
    return 'Omdat dit een gezamenlijk object is, is de eerste stap niet technisch maar '
      + 'bestuurlijk: een besluit van de eigenaren over wie hierover gaat.';
  }
  if (ctx?.rol === 'beheerder' || ctx?.rol === 'parkmanager') {
    return 'U beheert dit object maar beslist er niet over; deze rapportage is opgezet om aan de '
      + 'eigenaar voor te leggen.';
  }
  return 'De vervolgstap is een jaarnota en kwartierdata. Zonder uw verbruik in de tijd is er '
    + 'geen terugverdientijd, en zonder terugverdientijd is er geen besluit.';
}

/* ============================================================================
   DE VIER PUNTEN VAN §32 DIE OP BLAD 1 NIET STONDEN
   ----------------------------------------------------------------------------
   §32 vraagt zes dingen van het eerste inhoudelijke blad. Gemeten op de
   blokkenlijst van deze module, vóór deze ronde:

     de belangrijkste feiten              de kerncijfertegels      · stond er
     welke lokale energieproblematiek     kerncijfer + kernzin     · stond er
     welke commerciële kansen bestaan     —                        · ONTBRAK
     welke technische beperkingen         alleen als voorbehoud    · ONTBRAK
     welke aanvullende gegevens nodig     —                        · ONTBRAK
     wat de aanbevolen vervolgstap is     op 1 van de 5 paden      · ONTBRAK

   ÉÉN BLOK EN GEEN VIER, en dat is gemeten en geen stijlkeuze. Dit blad staat
   op 179 tot 239 mm van een bladbudget van 239, met 50 mm voorschot op blad 1;
   vier losse blokken met elk een kop kosten alleen aan koppen en marges al een
   kwart blad, en dan schuift de samenvatting van blad 1 af. Vier KENMERKREGELS
   dragen dezelfde vier antwoorden voor een fractie van die hoogte.

   ELKE REGEL HEEFT EEN ANTWOORD, OOK ALS HET ANTWOORD 'GEEN' IS. §32 vraagt
   niet "noem de kansen als er zijn" maar "maak duidelijk welke kansen
   bestaan". Een weggelaten regel leest als een vergeten regel; "geen enkele
   oplossing komt hier op een gemeten gegeven uit" is een antwoord en staat er
   dus. Dat is hetzelfde onderscheid dat `BLADSTAND.NIET_GETOETST` elders
   maakt.

   DE KANSEN KOMEN UIT `kansenVoorRapport()` en niet uit een eigen aanroep van
   de matrix; zie de toelichting daar. Zo noemt blad 1 dezelfde kansen in
   dezelfde volgorde als het kansenblad.
   ========================================================================== */

/* De bronnaam voor een regel die ONS OORDEEL draagt en geen meting. Hij valt in
   BRONSLEUTEL op `_eigen` — een onderstreepsleutel, dus L1 van de
   licentiepoort slaat hem over, en dat is juist: op een eigen beoordeling rust
   geen recht van een derde. Hij staat letterlijk gelijk aan de naam die
   `module-kansen.mjs` in zijn uitsluitblok gebruikt, zodat beide bladen in de
   tabel 'Gebruikte bronnen' op dezelfde regel uitkomen. */
const EIGEN_OORDEEL = 'eigen beoordeling van Vibe Energy';

/** Hoogstens `max` namen, de rest geteld. */
function enNogMeer(namen, max = 3) {
  if (namen.length <= max) return namen.join(', ');
  return `${namen.slice(0, max).join(', ')} en ${namen.length - max} andere`;
}

function commercieelBlok(feiten, ctx) {
  const { kansen } = kansenVoorRapport(feiten, ctx);

  /* ---- §32 · welke commerciële kansen bestaan ---- */
  const teDoen = kansen.filter(
    (k) => k.klasse === KLASSE.CONCREET || k.klasse === KLASSE.KANSRIJK
      || k.klasse === KLASSE.COLLECTIEF,
  );
  const kansregel = teDoen.length
    ? {
      label: teDoen.length === 1 ? 'De kans hier' : `Kansen hier (${teDoen.length})`,
      waarde: enNogMeer(teDoen.map((k) => k.naam)),
    }
    : {
      label: 'Kansen hier',
      waarde: 'Geen enkele oplossing rust hier op een gemeten gegeven',
    };

  /* ---- §32 · welke technische beperkingen bekend zijn ----
     EERST DE GEMETEN BEPERKING EN DAARNA DE GEBIEDSSTAND. Een oplossing die op
     de techniek strandt is een vastgestelde beperking; een knellend net is een
     beperking van het GEBIED en nooit van deze aansluiting (§11), en dat
     onderscheid staat in de tekst. Is er geen van beide, dan zeggen wij dát —
     en niet "geen beperkingen", want wat op afstand niet vast te stellen is,
     is geen afwezige beperking. */
  const geblokkeerd = kansen.filter(
    (k) => k.technisch === TECHNISCH.BELEMMERD || k.technisch === TECHNISCH.ONMOGELIJK,
  );
  const cs = machineleesbareStand(feiten.congestie);
  const netknelt = cs?.vorm === 'PER_RICHTING'
    && (cs.beperkt_afname === true || cs.beperkt_teruglevering === true);
  const beperkingen = [];
  if (geblokkeerd.length) {
    beperkingen.push(
      `${enNogMeer(geblokkeerd.map((k) => k.naam))}: ${geblokkeerd[0].uitsluitingen?.[0] || geblokkeerd[0].waarom}`,
    );
  }
  if (netknelt) {
    const welke = [
      cs.beperkt_afname === true ? 'afname' : null,
      cs.beperkt_teruglevering === true ? 'teruglevering' : null,
    ].filter(Boolean).join(' en ');
    /* §11 — het blijft een gebiedsstand. Het volledige voorbehoud staat in de
       kernzin erboven en op het infrastructuurblad; hier past het woord
       'gebied' en niet een tweede alinea. */
    beperkingen.push(`in dit gebied knelt ${welke} op het net`);
  }
  const beperkingregel = {
    label: 'Bekende technische beperking',
    waarde: beperkingen.length
      ? beperkingen.join('; ')
      /* KORT, EN DAT IS GEMETEN. De lange variant van deze zin maakte dit blok
         alleen al 12 mm hoger en schoof het van blad 1 af; §32 eist deze punten
         juist OP blad 1. Het onderscheid dat telt — niet gemeten is niet
         afwezig — staat er nog. */
      : 'Geen vastgestelde beperking; dak, obstakels en aansluiting zijn op afstand niet te meten',
  };

  /* ---- §32 · welke aanvullende gegevens nodig zijn ----
     OP DE SLEUTEL GROEPEREN EN NIET OP DE TEKST, net als het wachtblok van het
     kansenblad: twee oplossingen die beide kwartierdata nodig hebben, schreven
     dat net anders op en groepeerden dan niet.

     OP HET EERSTE BENODIGDE GEGEVEN PER OPLOSSING, net als dat wachtblok.
     Gemeten met ALLE gegevens van alle oplossingen erin: 21 verschillende
     sleutels over twaalf oplossingen, en de regel eindigde op "en 19 andere
     gegevens". Dat is een telling en geen inzicht. Het EERSTE gegeven is wat
     een oplossing blokkeert; de rest komt daarna aan de orde, en de volledige
     lijst staat per oplossing in de technische bijlage. */
  const perGegeven = new Map();
  for (const k of kansen) {
    const s = (k.vervolggegevens || [])[0];
    if (!s) continue;
    perGegeven.set(s, (perGegeven.get(s) || 0) + 1);
  }
  const gesorteerd = [...perGegeven.entries()].sort((a, b) => b[1] - a[1]);
  /* HET EERSTE GEGEVEN VOLUIT, DE REST GETELD. Twee volledige
     gegevensbeschrijvingen naast elkaar zijn samen ruim 130 tekens en kosten
     deze regel twee extra tekstregels; het EERSTE gegeven is wat de meeste
     oplossingen ontsluit en dus wat de lezer moet aanleveren. De telling
     erachter zegt dat er meer is — een afkapping zonder telling leest als een
     volledige lijst. */
  const over = Math.max(0, gesorteerd.length - 1);
  const gegevensregel = {
    label: 'Nog nodig van u',
    waarde: gesorteerd.length
      ? `${gegevenTekst(gesorteerd[0][0])} — ontsluit ${gesorteerd[0][1]} `
        + `${gesorteerd[0][1] === 1 ? 'oplossing' : 'oplossingen'}`
        + `${over ? ` (en nog ${over} ${over === 1 ? 'gegeven' : 'gegevens'})` : ''}`
      : 'Niets; wat er voor een doorrekening bij moet, staat bij de vervolgstappen',
  };

  const vervolgregel = {
    /* ---- §32 · wat de aanbevolen vervolgstap is ---- */
    label: 'Aanbevolen vervolgstap',
    waarde: vervolgstap(feiten, ctx),
  };

  /* ==========================================================================
     EEN TABEL EN GEEN KENMERKENLIJST, EN DAT IS GEMETEN
     --------------------------------------------------------------------------
     De eerste versie van dit blok was een `kenmerken`-blok met per regel een
     `herkomst` en een `bron`. Gemeten met de browsermeting over de twaalf
     commerciële voorbeelden: 110 tot 122 mm — een half blad voor vier regels.

     TWEE OORZAKEN, beide in de opmaak van een kenmerkenregel:
       · de labelkolom is 62 mm vast, dus de waarde heeft 112 mm en een zin van
         180 tekens breekt daar over drie tot vier regels;
       · `herkomst` en `bron` komen er als een eigen regel onder (`.herk`), en
         die regel was op alle vier de regels dezelfde tekst.

     GEVOLG, gemeten op de PDF's: het blok paste niet meer op blad 1 naast de
     kerncijfers en de kernzin, schoof in zijn geheel door naar een blad
     "In het kort (vervolg)", en liet gemiddeld 71 mm wit achter op blad 1. Over
     elf van de twaalf voorbeelden was dat 785 mm verspild wit — de grootste
     enkele post in de hele set — en de set werd er vijftien pagina's langer
     van. Een §32-blok dat van blad 1 AF schuift, voldoet bovendien niet aan
     §32: die eist deze zes punten op het EERSTE inhoudelijke blad.

     EEN TABEL VAN TWEE KOLOMMEN heeft geen vaste labelkolom van 62 mm en geen
     herkomstregel per rij, en hij draagt een VOET waarin de bronopgave één
     keer staat in plaats van vier keer. Dat is dezelfde bronopgave, op één
     plek — niet minder verantwoording.

     DE BRON BLIJFT OOK IN `m.bronnen` STAAN. Een tabelrij draagt haar bron
     volgens het contract op moduleniveau (zie licentiepoort L4), en de voet
     hieronder zegt het bovendien in het document dat de klant leest.
     ====================================================================== */
  return {
    soort: 'tabel',
    kop: 'Wat hier commercieel te halen valt',
    kolommen: ['Wat de vraag is', 'Wat wij ervan weten'],
    rijen: [kansregel, beperkingregel, gegevensregel, vervolgregel]
      .map((r) => [r.label, r.waarde]),
    /* ÉÉN REGEL, en dat is gemeten: elke extra regel voet is 4 mm op een blok
       dat op blad 1 moet passen. Wat erin MOET staan is dat dit ons oordeel is
       en waar de onderbouwing staat; het bedrag en de terugverdientijd staan
       al als voorbehoud in de kernzin erboven en op het financiële blad. */
    voet: `Onze ${EIGEN_OORDEEL.replace(/^eigen /, '')}; de volledige beoordeling per `
      + 'oplossing staat in de technische bijlage.',
  };
}

/** Wat deze rapportage in drie zinnen zegt. Rolafhankelijk. */
function kernzin(feiten, ctx) {
  const d = dakcijfers(feiten);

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

  /* ==========================================================================
     DE VERVOLGSTAP STOND HIER ÉN IN DE TABEL, EN DAT IS ÉÉN KEER TE VEEL
     --------------------------------------------------------------------------
     Deze zin sloot af met de vervolgstap, en het §32-blok draagt die stap nu
     onder de kop 'Aanbevolen vervolgstap'. Gemeten op blad 1 van de
     pandvoorbeelden stond dezelfde zin daardoor twee keer op één blad, en hij
     is op het pandpad 154 tekens lang: dat kostte de kernzin tien millimeter
     en het blad als geheel een regel die niets nieuws zei.

     DE ZIN IS NIET WEG. Hij staat, woordelijk gelijk, in de tabel onder een
     EIGEN KOP — en dat is wat §32 vraagt: "Wat de aanbevolen vervolgstap is"
     als een punt dat onmiddellijk duidelijk wordt, niet als slotbijzin van een
     alinea over de dakindicatie. Beide staan op hetzelfde blad, dus er is niets
     naar achteren geschoven.

     DE REST VAN DEZE ZIN IS ONAANGEROERD: de indicatie, het voorbehoud dat het
     geen aanbieding is, de bandbreedte en de netzijde. Dat zijn alle vier een
     BEPERKING bij een bewering, en die blijven staan waar de bewering staat.
     ====================================================================== */
  return (
    `Op dit dak van ${nf(Math.round(d.totaal))} m² past naar schatting ${weergave.kwp(d.kwp)} aan zonnestroom` +
    (d.kwh ? `, goed voor ongeveer ${weergave.mwh(d.kwh).replace('/jaar', ' per jaar')}` : '') +
    '. Dat is een indicatie uit openbare gegevens en geen aanbieding: obstakels, de ' +
    'dakconstructie en de capaciteit van uw aansluiting zijn op afstand niet vast te stellen.' +
    band + netzijde
  );
}

export function samenvattingModule(feiten, ctx = {}) {
  if (!feiten || feiten._blokkade) {
    return {
      naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [],
      waarom: 'Er is geen rapportage opgesteld, dus er valt niets samen te vatten.',
    };
  }

  const kpis = kerncijfers(feiten, ctx);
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

  /* ==========================================================================
     DE VOLGORDE VAN DIT BLAD IS DE SLOTREGEL VAN §32
     --------------------------------------------------------------------------
     §32 eindigt met: "Geen administratieve metadata als primaire commerciële
     inzichten." Het blok 'Waar deze rapportage over gaat' — adres, gemeente,
     BAG-herkomst — stond hier BOVENAAN, op precies de plaats die §32 voor een
     commercieel inzicht reserveert.

     EN HET HAD EEN GEMETEN GEVOLG, en dat is de echte reden dat het verschuift.
     Dit blad meet 195 tot 281 mm en het bladbudget is 239 mm, waarvan op blad 1
     al 50 mm bezet is door de voorbeeldbanner en de leadalinea — er is dus 189
     mm. Het blad PAST niet op één vel en de bladvuller zet de blokken in
     volgorde neer. Met de adresregels vooraan schoof het §32-blok daardoor naar
     een vel "In het kort (vervolg)", en dan staan die punten niet op het EERSTE
     inhoudelijke blad — wat §32 letterlijk eist.

     DE VOLGORDE NU: de kerncijfers, wat de rapportage zegt, wat er commercieel
     te halen valt, en dan het object met zijn herkomst. Alle vier staan op
     hetzelfde blad zolang het past; schuift er iets door, dan is dat de
     administratieve regel en niet het commerciële inzicht.

     ER IS NIETS WEGGEHAALD. Het adres draagt zijn bron nog, op hetzelfde blad,
     en de omslag noemt het adres al als titel.
     ====================================================================== */
  /* ==========================================================================
     DE DAKGRAFIEK IS NAAR DE TECHNISCHE BIJLAGE — §30, EN NIET GESCHRAPT
     --------------------------------------------------------------------------
     §30 vraagt letterlijk: "Verplaats uitgebreide methodologie en
     detailtabellen naar technische bijlagen", en verbiedt in dezelfde
     paragraaf om er informatie voor weg te halen. Deze grafiek is zo'n detail,
     en dit bestand zei dat zelf al: "een verdeling plat/schuin is een detail
     bij een kerncijfer."

     EN ZIJ IS EEN TWEEDE EXEMPLAAR. Gemeten op voorbeeld 13 (Kerkstraat 1
     Cuijk): de dakmodule draagt in de KERN een kenmerkenblok 'Het dak' met
     'Plat dakdeel 8,8 m²' en het schuine deel ernaast, elk met `bron: 3DBAG`
     en een bron-URL. De getallen, hun herkomst en hun bron blijven dus
     onveranderd in het kernrapport staan; wat verhuist is de staafweergave
     ervan op blad 1.

     GEMETEN WINST, over de voorbeeldenset van deze ronde: 51,0 mm op elk van
     de documenten met zowel een plat als een schuin dakdeel. Dat haalt geen
     enkel document binnen zijn band — die winst moet uit de bladvuller komen,
     zie `bandhaalbaarheid()` — maar het is de enige millimeter die §30 hier
     toestaat, en hij komt niet uit een bewering.

     WAT ER NIET MEEVERHUIST: geen bronvermelding, geen voorbehoud en geen
     beperking. De voet onder de grafiek legt uit waarom de verhouding de
     hellingshoek bepaalt; dat is een toelichting bij een figuur en verhuist
     met het figuur mee.
     ====================================================================== */
  const blokken = [
    { soort: 'kpi', kpis },
    { soort: 'voorbehoud', kop: 'Wat deze rapportage zegt', tekst: kernzin(feiten, ctx) },
    commercieelBlok(feiten, ctx),
    ...(objectregels.length ? [{ soort: 'kenmerken', kop: 'Waar deze rapportage over gaat', regels: objectregels }] : []),
  ].filter(Boolean);

  /* Alleen bronnen die hier een WAARDE hebben geleverd. */
  const bronnen = [];
  if (kpis.some((k) => k.herkomst.includes('3DBAG'))) bronnen.push('3DBAG');
  if (kpis.some((k) => k.label === 'Indicatieve opbrengst')) bronnen.push('PVGIS (JRC, European Commission)');
  if (kpis.some((k) => k.label === 'Netbeheerder')) bronnen.push('netbeheerderregister (eigen afgeleide uit mijnaansluiting open data)');
  if (kpis.some((k) => k.label === 'Bouwjaar')) bronnen.push('Basisregistratie Adressen en Gebouwen (BAG), bag:pand');
  if (kpis.some((k) => k.herkomst.includes('aanname'))) bronnen.push('aanname van Vibe Energy');
  /* DE BRONNEN DIE MET EEN OMGEVINGSCIJFER ZIJN MEEGEREISD. Zij komen van de
     gebieds- en portefeuillemodule zelf, dus blad 1 en het latere blad noemen
     dezelfde namen in de tabel 'Gebruikte bronnen'. Zonder deze regel zou een
     pandentelling van 93.277 op blad 1 staan terwijl haar bron alleen via het
     gebiedsblad in de lijst komt — en bij een rapport waarvan dat blad om een
     andere reden leeg blijft, komt zij er dan helemaal niet in. Dat is
     licentiepoort L4. */
  for (const k of kpis) for (const b of k.bronnen || []) bronnen.push(b);
  /* DE CAPACITEITSKAART HOORT IN DE LIJST ZODRA ZIJ HIER IETS LEVERT. Haar
     recht draagt een creditplicht en de voorwaarde dat de meetdatum erbij
     staat; een bron die een blad vult maar niet in de lijst staat, komt langs
     licentiepoort L1 zonder dat haar voorwaarden worden getoetst. De tekst komt
     uit het feit zelf en niet uit een literal, zodat zij niet uiteen kan lopen
     met wat de capaciteitslaag meldt. */
  if (kpis.some((k) => k.label === 'Transportcapaciteit') && feiten.congestie?.bron) {
    bronnen.push(feiten.congestie.bron);
  }
  /* DE EIGEN BEOORDELING HOORT IN DE LIJST zodra zij op dit blad een regel
     vult. Vier kenmerkregels met ONS oordeel erin zonder dat 'eigen
     beoordeling van Vibe Energy' in de tabel 'Gebruikte bronnen' staat, is
     precies de vorm waar licentiepoort L4 voor is gebouwd: een waarde die geen
     bron bereikt. De naam staat letterlijk gelijk aan die van het kansenblad,
     zodat beide bladen op één regel uitkomen. */
  bronnen.push(EIGEN_OORDEEL);

  /* HETZELFDE MACHINELEESBARE VELD ALS DE DAKMODULE, en met opzet DEZELFDE
     uitkomst: een toets kan nu afdwingen dat blad 1 en blad 4 niet alleen
     dezelfde tekst afdrukken maar ook uit dezelfde berekening komen. */
  const zon = feiten.dak?.status === STATUS.GEMETEN
    ? rekenZon({
      dak: feiten.dak, opbrengst: feiten.opbrengst, toerekening: feiten.toerekening,
      gemeten: STATUS.GEMETEN,
    })
    : null;

  return {
    naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.GEREED, blokken, bronnen, zon,
    /* De dakgrafiek; zie de toelichting bij `blokken`. Geen bijlageveld zodra
       er geen grafiek is: `heeftBijlage()` telt een module met een leeg
       bijlageveld anders als bijlagedrager. */
    ...(grafiek ? { bijlage: { blokken: [grafiek] } } : {}),
  };
}
