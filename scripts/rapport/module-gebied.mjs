/* ============================================================================
   MODULE — HET GEBIEDSPROFIEL
   ----------------------------------------------------------------------------
   De rapportagekant van `adapters/bag-aggregatie.mjs`. Die adapter telt panden,
   bouwjaren en grondvlak in een gebied; hier wordt daarvan een blad gemaakt.

   DE ENE REGEL DIE DIT BLAD DRAAGT: ELK GETAL DRAAGT ZIJN DEKKING EN ZIJN
   METHODE. Een telling over 340 van 1.200 panden is geen uitspraak over het
   gebied, en een getal dat niet kan zeggen over hoeveel panden het gaat, komt
   hier niet op papier. Dat is geen stijlregel maar de reden dat dit blad
   bestaat: een gebiedsgetal zonder noemer is precies het getal waarmee een
   lezer de verkeerde conclusie trekt, en hij kan die fout niet terugvinden.

   GEEN KENCIJFER VAN BUITEN. Op dit blad staat niets wat niet in dít gebied is
   geteld. Waar wij een getal niet kunnen tellen, staat een streep met de reden
   erbij — géén waarde uit een andere bron, geen vuistregel, geen cijfer over
   een groter gebied dat in de kolom van dit gebied terechtkomt. Daarom staat
   er ook geen opbrengst in kWh op dit blad: die vraagt een meting op een
   coördinaat, en zonder die meting zou er een getal staan dat ergens anders is
   gemeten.

   WAT DE BRON WEL EN NIET TOELAAT, en wat dit blad daarmee doet:

     PANDEN            de BAG telt ze exact; één hits-aanroep. Toegestaan.
     BOUWJAAR          per klasse, langs twee routes die de adapter benoemt.
                       Panden zonder bouwjaar staan als eigen regel in de
                       tabel, zodat de rijen op het totaal uitkomen.
     GRONDVLAK         som van de pandcontouren, maar ALLEEN wanneer de adapter
                       de panden werkelijk heeft opgehaald. Boven zijn budget
                       levert hij het niet, en dan staat hier een streep met
                       die reden — geen steekproef die naar het gebied wordt
                       opgerekt.
     DAKOPPERVLAK      de BAG heeft het niet. Vaste lege staat met de reden.
     GEBRUIKSFUNCTIE   `bag:pand` draagt het veld `gebruiksdoel`, maar onze
                       gebiedsaggregatie telt het niet: op de telroute worden
                       de panden niet opgehaald en op de pandroute tellen wij
                       alleen bouwjaar en grondvlak. Dit blad rendert de
                       verdeling zodra zij in de aggregatie staat — zie
                       `gebruiksfunctieBlok()` voor de vorm die het verwacht —
                       en zegt tot die tijd dat zij niet is geteld.

                       GEMETEN, 30 november 2026, op het proefvierkant van
                       500 × 500 m in Arnhem (869 panden): 437 panden dragen
                       'woonfunctie', 397 dragen een LEGE tekst, 22 'overige
                       gebruiksfunctie', en de rest draagt twee tot vier
                       functies in één veld, met komma's ertussen. Wie die
                       teller bouwt, loopt dus tegen twee dingen aan: bijna de
                       helft van de panden heeft geen functie, en een pand met
                       meer functies telt in meer posten. Daarom eist dit blad
                       dat de posten op de telling uitkomen en zegt het anders
                       zelf dat de verdeling niet sluit.
     ZONPOTENTIEEL     indicatief en uitsluitend als BOVENGRENS OP HET
                       GRONDVLAK, met de ene aanname die eronder zit (m² per
                       kWp) als eigen regel in de tabel. Wat daarvan bruikbaar
                       is, staat niet in de BAG en wordt hier niet geschat.

   DEZE MODULE IS SYNCHROON, want `stelSamen()` in engine.mjs roept modules
   synchroon aan. Het netwerk wordt dus niet hier geraakt maar in
   `vulGebiedsaggregatie()`, dat in de feitenverzameling thuishoort. Daardoor
   kan deze module getoetst worden zonder bron, en kan de aggregatie getoetst
   worden zonder renderer.
   ========================================================================== */
import { MODULESTATUS } from './contracten.mjs';
import { STATUS } from './bronnen.mjs';
import { gebiedsaggregatie, METHODE } from './adapters/bag-aggregatie.mjs';
import {
  staafGrafiek, hoogteUitSvg, gebiedskaart, keurGeometrie,
} from './design/grafiek.mjs';

export const NAAM = 'Dit gebied in cijfers';
export const SLEUTEL = 'gebied';

/** Onder welke sleutel de aggregatie in de feiten staat. */
export const FEITSLEUTEL = 'gebiedsaggregatie';

/* De bronnamen zoals licentiepoort L1 ze moet herkennen (zie BRONSLEUTEL
   daar). `PDOK BAG WFS` valt onder pdok_bag_wfs; de rekenregel met de
   paneelmaat is een aanname van ons en valt onder `_eigen`. Een bron met een
   onbekend gebruiksrecht laat L1 het hele document weigeren, dus deze twee
   teksten zijn niet vrij te herschrijven. */
const BRON_BAG = 'PDOK BAG WFS (bag:pand)';
const BRON_AANNAME = 'aanname van Vibe Energy';

/* PANEELVLAK PER kWp. Een AANNAME over de maat van een module, geen meting en
   geen uitspraak over een dak: 5 m² paneelvlak per kWp. Hij staat als eigen
   regel in de tabel zodat een lezer de bovengrens kan terugrekenen, en hij
   staat hier zodat elk rapport dezelfde aanname gebruikt. Op een plat dak
   staan panelen in opgestelde rijen met tussenruimte, dus de ruimte die een
   kWp op een DAK kost is groter dan dit. Daarom heet de uitkomst een
   bovengrens en geen potentieel. */
export const M2_PER_KWP = 5;

/* Onder deze dekking opent de voet van een verdeling met LET OP. Een gekozen
   grens en geen gemeten: boven de vier vijfde leest een verdeling als een
   verdeling over het gebied, daaronder is zij een verdeling over een deel
   ervan. De noemer staat er in BEIDE gevallen bij. */
const VERDELING_LET_OP = 0.8;

const nf = new Intl.NumberFormat('nl-NL');
const getal = (n) => nf.format(n);
const isGetal = (n) => typeof n === 'number' && Number.isFinite(n);

function zonderPunt(s) {
  return String(s || '').trim().replace(/\.$/, '');
}

/**
 * Een percentage in het Nederlands.
 *
 * EEN AFRONDING MAG DE UITKOMST NIET VERANDEREN. Gemeten op de
 * gebiedsrapportage Arnhem: 93.196 van 93.276 panden is 99,914 %, en dat
 * werd afgerond "100 %" — op een blad dat er direct onder zet dat 80 panden
 * geen bouwjaar dragen. Een lezer ziet dan een tabel die zichzelf tegenspreekt
 * en gaat terecht aan de rest twijfelen.
 *
 * Twee grenzen, en beide kant op: 100 % betekent ALLES, 0 % betekent NIETS.
 * Is het dat niet, dan wordt er niet naartoe afgerond maar vanaf.
 */
function pct(deel, heel) {
  if (!isGetal(deel) || !isGetal(heel) || heel <= 0) return null;
  const p = (deel / heel) * 100;
  const volledig = deel >= heel;
  const leeg = deel <= 0;

  let dec = p > 0 && p < 1 ? 1 : 0;
  if (!volledig && Number(p.toFixed(dec)) >= 100) dec = 1;

  let toon = Number(p.toFixed(dec));
  if (!volledig && toon >= 100) toon = Math.floor(p * 10 ** dec) / 10 ** dec;
  if (!leeg && toon <= 0) { dec = 1; toon = Math.ceil(p * 10) / 10; }

  return `${toon.toLocaleString('nl-NL', { minimumFractionDigits: dec, maximumFractionDigits: dec })} %`;
}

/**
 * DE DEKKINGSREGEL, op één plek.
 *
 * `null` betekent: dit getal weet niet over hoeveel panden het gaat, en dan
 * mag het niet in een blok. Elke aanroeper laat de regel of het kerncijfer
 * weg zodra hier null uit komt — zie `metDekking()`.
 */
export function dekking(n, van) {
  if (!isGetal(n) || !isGetal(van) || van <= 0 || n < 0) return null;
  /* EEN DEEL KAN NIET GROTER ZIJN DAN HET GEHEEL. Gebeurt dat toch, dan is er
     dubbel geteld of staat de noemer verkeerd, en zou hier "over 900 van de
     869 panden (104 %)" komen te staan. Dat is geen dekking maar een storing,
     en een storing hoort het getal te laten vervallen in plaats van het op te
     maken. Dit was een gat: de drempel bestond alleen aan de onderkant. */
  if (n > van) return null;
  return `over ${getal(n)} van de ${getal(van)} panden (${pct(n, van)})`;
}

/** Een regel die alleen bestaat wanneer er een dekking én een methode bij zit. */
function metDekking(waarde, { dekkingTekst, methode }) {
  if (!dekkingTekst || !methode) return null;
  return { waarde, verantwoording: `${zonderPunt(methode)}; ${dekkingTekst}` };
}

/* ------------------------------------------------------------- DE METHODEN
   Twee keuzes van de adapter die een lezer moet kunnen zien: op welke
   geometrie is geteld, en hoe is de bouwjaarverdeling tot stand gekomen. Een
   onbekende waarde geeft hier null, en dan gaat het getal niet op papier. */
function telmethode(w) {
  const m = w?.gebied?.methode;
  if (m === METHODE.POLYGOON) {
    return 'geteld op de grens van het gebied zelf (fes:Intersects op bag:pand)';
  }
  if (m === METHODE.BBOX) {
    return 'geteld op de omhullende rechthoek om het gebied (fes:BBOX op bag:pand); '
      + 'die rechthoek bevat ook panden buiten het gebied, dus deze telling is TE HOOG';
  }
  return null;
}

function bouwjaarmethode(w) {
  const m = w?.bouwjaar?.methode;
  if (m === METHODE.UIT_FEATURES) {
    return 'pand voor pand geteld uit de opgehaalde panden';
  }
  if (m === METHODE.HITS_PER_KLASSE) {
    return 'één telling per klasse bij de bron; de panden zelf zijn niet opgehaald';
  }
  return null;
}

/** Het aantal panden plus de naam die de adapter eraan geeft. */
function telling(w) {
  const omhullend = w?.gebied?.methode === METHODE.BBOX;
  const aantal = omhullend ? w?.panden_in_omhullende : w?.panden_totaal;
  return {
    omhullend,
    aantal: isGetal(aantal) ? aantal : null,
    label: omhullend ? 'Panden in de omhullende rechthoek' : 'Panden in dit gebied',
  };
}

/* ------------------------------------------------------------ 1 · KERNCIJFERS */
function kerncijfersBlok(w, t, grond) {
  const methode = telmethode(w);
  const kpis = [];

  /* Het aantal panden IS de dekking van dit blad: het is de noemer waartegen
     alles verderop wordt afgezet. Zijn herkomstregel draagt daarom de
     telmethode en de peildatum, en bij de bbox-route het voorbehoud. */
  if (isGetal(t.aantal) && methode) {
    kpis.push({
      label: t.label,
      waarde: getal(t.aantal),
      herkomst: `${zonderPunt(methode)}; peildatum ${w.peildatum || 'onbekend'}`,
    });
  }

  if (grond.som != null) {
    kpis.push({
      label: 'Grondvlak van die panden',
      waarde: `${getal(grond.som)} m²`,
      herkomst: grond.verantwoording,
    });
  }

  if (grond.kwp != null) {
    kpis.push({
      label: 'Bovengrens op dat grondvlak',
      waarde: `${getal(grond.kwp)} kWp`,
      herkomst: `het volledige grondvlak vol panelen bij ${getal(M2_PER_KWP)} m² per kWp — een aanname, geen dakmeting`,
    });
  }

  /* EEN KERNCIJFER ZONDER HERKOMSTREGEL BESTAAT NIET. De renderer drukt die
     regel af als zij er is; hier wordt afgedwongen dat zij er is, want een
     groot getal zonder noemer is het enige getal op dit blad dat een lezer
     zonder meer overneemt. */
  const met = kpis.filter((k) => k.label && k.waarde != null && k.herkomst);
  if (!met.length) return null;
  return { soort: 'kpi', kop: 'Wat wij in dit gebied hebben geteld', kpis: met };
}

/* ------------------------------------------------- 2 · DE BOUWJAARVERDELING */
function bouwjaarRijen(w, t) {
  const klassen = Array.isArray(w?.bouwjaar?.klassen) ? w.bouwjaar.klassen : [];
  const bruikbaar = klassen.filter((k) => k && k.label && isGetal(k.panden));
  if (!bruikbaar.length) return null;

  const na = isGetal(w.bouwjaar.na_peiljaar) ? w.bouwjaar.na_peiljaar : null;
  const onbekend = isGetal(w.bouwjaar.onbekend) ? w.bouwjaar.onbekend : null;
  const gedateerd = bruikbaar.reduce((s, k) => s + k.panden, 0) + (na || 0);

  const rijen = bruikbaar.map((k) => [k.label, getal(k.panden), pct(k.panden, t.aantal) || '—']);
  /* De registratiejaren NA het peiljaar krijgen alleen een regel wanneer zij
     er zijn. Een regel 'bouwjaar na 2026: 0' vult de tabel met een uitkomst
     die niets uitlegt; de restpost hieronder krijgt die regel juist wél, ook
     bij nul, want dáárop rust de dekking van de verdeling. */
  if (na) {
    rijen.push([`bouwjaar na ${w.peiljaar}`, getal(na), pct(na, t.aantal) || '—']);
  }
  if (onbekend !== null) {
    /* DE RESTPOST HOORT IN DE TABEL. Zonder deze regel tellen de rijen niet op
       tot het totaal en lijkt de verdeling het hele gebied te dekken. */
    rijen.push(['bouwjaar niet in de BAG', getal(onbekend), pct(onbekend, t.aantal) || '—']);
  }
  return { rijen, gedateerd, onbekend, na };
}

function bouwjaarBlok(w, t) {
  const methode = bouwjaarmethode(w);
  const uit = bouwjaarRijen(w, t);
  if (!uit || !methode || !isGetal(t.aantal)) {
    return {
      soort: 'voorbehoud',
      kop: 'De bouwjaren hebben wij niet verdeeld',
      tekst:
        'De aggregatie levert voor dit gebied geen bouwjaarverdeling die wij kunnen verantwoorden: '
        + `${zonderPunt(uit ? 'de telmethode staat er niet bij' : 'de klassen ontbreken of dragen geen aantal')}. `
        + 'Een verdeling zonder methode of zonder noemer zegt niet waarover zij gaat, en dan zetten '
        + 'wij haar niet op papier.',
    };
  }

  if (uit.gedateerd === 0) {
    /* GEEN TABEL VAN NULLEN. Zes klassen met nul panden is geen verdeling maar
       een lege staat met een kader eromheen, en hij leest als een gebied
       zonder oude panden in plaats van als een gebied zonder bouwjaren. */
    return {
      soort: 'voorbehoud',
      kop: 'De bouwjaren staan niet in de bron',
      tekst:
        `Van geen van de ${getal(t.aantal)} panden in dit gebied draagt de BAG een bouwjaar, dus er `
        + 'is niets te verdelen. Dat is geen gebied zonder oude panden: het is een gebied waarvan '
        + 'wij de bouwjaren niet kennen.',
    };
  }

  const dek = dekking(uit.gedateerd, t.aantal);
  const laag = uit.gedateerd / t.aantal < VERDELING_LET_OP;
  const voet =
    (laag ? 'LET OP: ' : '')
    + `deze verdeling gaat ${dek}`
    + (uit.onbekend ? `; bij ${getal(uit.onbekend)} panden draagt de BAG geen bouwjaar en die kunnen wij niet indelen` : '')
    + '. '
    + (laag
      ? 'Een verdeling over een deel van de panden is géén verdeling over dit gebied: wat u hier '
        + 'ziet, is de verdeling van de panden met een bouwjaar, en de rest kan er anders uitzien. '
      : 'De drie kolommen tellen op tot het getal uit de kerncijfers hierboven, dus u kunt de '
        + 'verdeling zelf narekenen. ')
    + `Methode: ${zonderPunt(methode)}. `
    + 'De klassegrenzen zijn onze eigen indeling en niet die van de BAG of het CBS; een bouwjaar '
    + 'zegt bovendien niets over wat er sindsdien aan een pand is verbeterd.'
    + (t.omhullend
      ? ' De percentages staan tegen de telling op de omhullende rechthoek, en die is te hoog.'
      : '');

  return {
    soort: 'tabel',
    kop: laag ? 'Naar bouwjaar — over een deel van de panden' : 'Naar bouwjaar',
    kolommen: ['Bouwjaarklasse', 'Panden', 'Aandeel'],
    rijen: uit.rijen,
    voet,
  };
}

/* ============================================================================
   DE KAART — DE GRENS WAARBINNEN ALLES OP DIT BLAD IS GETELD
   ----------------------------------------------------------------------------
   §29 noemt "Geografische visualisaties" als te verbeteren onderdeel. Gemeten:
   deze module beschreef een gebied met zeven getallen, twee tabellen en één
   staafgrafiek, en tekende het nergens. Elk van die getallen gaat over de
   panden BINNEN één polygoon — de gemeentegrens uit CBS Gebiedsindelingen — en
   die polygoon is de enige geografische uitspraak die dit blad doet.

   DE GRENS IS EEN BRON EN GEEN ILLUSTRATIE. Dat staat al in de toelichting bij
   `feiten.gebiedsgrens` in de engine: een andere grens levert andere getallen.
   De voet onder de kaart noemt daarom de bron en de ophaaldatum, want CBS
   Gebiedsindelingen staat onder CC BY 4.0 en die licentie verplicht tot
   naamsvermelding. De bron stond al in `bronnen`; hier staat zij NAAST de
   bewering, zoals render.mjs zelf voorschrijft.

   WAT HIER NOG ONTBREEKT, en dat hoort in deze toelichting en niet in een
   stille terugval: `feiten.gebiedsgrens.waarde` draagt vandaag `statcode`,
   `naam` en `jaarcode` en GEEN `geometrie`. De polygoon wordt in
   `verzamelFeiten()` wél opgehaald — hij gaat als `polygoon` naar
   `vulGebiedsaggregatie()` — maar hij wordt daarna niet in de feiten gezet.
   Zolang dat zo is, geeft dit blok `null` en staat er geen kaart. Er wordt
   GEEN vervangende vorm getekend: een kaart uit een centroïde en een
   oppervlakte is een verzonnen contour, en dat is precies wat een
   rapportage die zich op meetbaarheid beroept niet mag doen.
   ========================================================================== */
function kaartBlok(feiten) {
  const g = feiten?.gebiedsgrens;
  if (g?.status !== STATUS.GEMETEN) return null;
  const geo = g.waarde?.geometrie || null;
  if (!geo) return null;
  /* Dezelfde keuring als de tekenfunctie, zodat deze module niet iets anders
     kan zeggen dan waarop is geweigerd. */
  if (!keurGeometrie(geo).ok) return null;

  let svg;
  try {
    svg = gebiedskaart({
      titel: `De grens van ${g.waarde?.naam || 'dit gebied'}`,
      geometrie: geo,
      voet: [
        g.bron || 'CBS Gebiedsindelingen (PDOK OGC API Features)',
        g.waarde?.jaarcode ? `jaargang ${g.waarde.jaarcode}` : null,
        g.opgehaald ? `opgehaald ${g.opgehaald}` : null,
      ].filter(Boolean).join(' · ')
        + '. Elk getal op dit blad gaat over de panden binnen deze lijn; een andere grens levert '
        + 'andere getallen.',
    });
  } catch {
    /* Past de kaart niet op de kolombreedte, dan slaan wij hem over — dezelfde
       keuze als bij de tijdlijn in modules.mjs. Een rapportage zonder kaart is
       minder; een rapportage met een stukgelopen kaart is kapot. */
    return null;
  }
  if (!svg) return null;
  return { soort: 'grafiek', svg, hoogteMm: hoogteUitSvg(svg) };
}

/** De verdeling als staafgrafiek. Alleen de klassen, en de voet zegt dat. */
function bouwjaarGrafiek(w, t) {
  const klassen = (w?.bouwjaar?.klassen || []).filter((k) => k && k.label && isGetal(k.panden));
  if (klassen.length < 2 || !bouwjaarmethode(w) || !isGetal(t.aantal)) return null;

  const svg = staafGrafiek({
    titel: 'Panden per bouwjaarklasse',
    reeksen: klassen.map((k) => ({ label: k.label, waarde: k.panden })),
    eenheid: 'panden',
  });
  /* `staafGrafiek` geeft null bij een reeks die niets toont — alles nul, een
     ontbrekende waarde. Dan laat dit blad de grafiek weg; de tabel draagt de
     getallen toch al. */
  if (!svg) return null;

  const gedateerd = klassen.reduce((s, k) => s + k.panden, 0);
  return {
    soort: 'grafiek',
    svg,
    hoogteMm: hoogteUitSvg(svg),
    voet:
      `De staven dekken ${dekking(gedateerd, t.aantal)} — alleen de panden met een bouwjaar in de `
      + 'BAG. Panden zonder bouwjaar staan niet in deze grafiek maar wél in de tabel, zodat daar '
      + 'niets wegvalt.',
  };
}

/* ------------------------------------------------------- 3 · GEBRUIKSFUNCTIE
   De vorm die dit blad verwacht zodra de aggregatie haar levert:

     gebruiksdoel: {
       methode: 'UIT_FEATURES' | 'HITS_PER_KLASSE',
       posten: [{ label: 'woonfunctie', panden: 612 }, …],
       onbekend: 7,
     }

   Eén pand kan in de BAG meer dan één gebruiksdoel dragen. Een verdeling die
   daarop optelt, telt panden dubbel; daarom eist dit blad dat de posten op het
   aantal panden uitkomen (posten + onbekend = totaal) en zegt het anders
   zelf dat zij niet sluit. */
function gebruiksfunctieBlok(w, t) {
  const g = w?.gebruiksdoel;
  const posten = Array.isArray(g?.posten) ? g.posten.filter((p) => p && p.label && isGetal(p.panden)) : [];

  if (!posten.length) {
    return {
      soort: 'voorbehoud',
      kop: 'Naar gebruiksfunctie hebben wij niet geteld',
      tekst:
        zonderPunt(g?.waarom
          || 'onze gebiedsaggregatie telt het veld `gebruiksdoel` van `bag:pand` niet mee: op de '
            + 'telroute worden de panden zelf niet opgehaald, en op de pandroute tellen wij alleen '
            + 'bouwjaar en grondvlak')
        + '. Het veld bestaat in de bron, dus deze verdeling is te maken — wij hebben haar voor dit '
        + 'gebied alleen niet gemeten. Haar afleiden uit een deel van de panden zou een '
        + 'extrapolatie zijn, en die geven wij niet.',
    };
  }

  const onbekend = isGetal(g.onbekend) ? g.onbekend : null;
  const som = posten.reduce((s, p) => s + p.panden, 0);
  const geteld = som + (onbekend || 0);
  const sluit = isGetal(t.aantal) && geteld === t.aantal;
  /* DIT BLOK LEENT DE DEKKINGSREGEL NIET.
     `dekking()` weigert sinds de opmaakronde een deel dat groter is dan het
     geheel, omdat zoiets bij een TELLING een storing is. Hier is het dat
     juist niet: één pand kan twee gebruiksdoelen dragen, dus kunnen de posten
     bij elkaar hoger uitkomen dan het aantal panden. Die uitkomst is echt en
     wordt daarom getoond — met het voorbehoud eronder dat de rijen niet bij
     elkaar opgeteld mogen worden.

     Wat dit blok wél nodig heeft, is een NOEMER. Zonder aantal panden is een
     verdeling geen verdeling, en dat is de enige weigering die hier past. */
  if (!isGetal(t.aantal) || t.aantal <= 0) {
    return {
      soort: 'voorbehoud',
      kop: 'Naar gebruiksfunctie hebben wij niet geteld',
      tekst:
        'De aggregatie levert wel posten per gebruiksfunctie, maar niet het aantal panden waarover '
        + 'zij gaan. Zonder die noemer is een verdeling geen verdeling.',
    };
  }
  const dek = dekking(som, t.aantal)
    || `over een verdeling die ${getal(som)} keer een functie telt bij ${getal(t.aantal)} panden`;

  return {
    soort: 'tabel',
    kop: 'Naar gebruiksfunctie',
    kolommen: ['Gebruiksfunctie', 'Panden', 'Aandeel'],
    rijen: [
      ...posten
        .slice()
        .sort((a, b) => b.panden - a.panden)
        .slice(0, 12)
        .map((p) => [String(p.label), getal(p.panden), pct(p.panden, t.aantal) || '—']),
      ...(onbekend ? [['gebruiksdoel niet in de BAG', getal(onbekend), pct(onbekend, t.aantal) || '—']] : []),
    ],
    voet:
      `Deze verdeling gaat ${dek}. `
      + (sluit
        ? 'De posten en de restpost tellen op tot de telling uit de kerncijfers hierboven. '
        : 'LET OP: de posten tellen NIET op tot de telling uit de kerncijfers hierboven '
          + `(${getal(geteld)} tegen ${getal(t.aantal)}). Een pand met twee gebruiksdoelen staat dan `
          + 'in twee rijen; lees de rijen dus los van elkaar en niet als delen van één geheel. ')
      + (g.methode === METHODE.HITS_PER_KLASSE
        ? 'Geteld met één telling per functie bij de bron.'
        : 'Geteld uit de opgehaalde panden.'),
  };
}

/* ------------------------------------------------- 4 · GRONDVLAK EN DAKVLAK */
/** Het grondvlak met zijn dekking, of null met de reden van de adapter. */
function grondvlak(w, t) {
  const g = w?.grondvlak;
  const som = isGetal(g?.som_m2) && g.som_m2 > 0 ? g.som_m2 : null;
  /* NUL GEMETEN PANDEN IS GEEN DEKKING. Zou de dekking hier '0 van de 8
     panden' mogen zijn, dan stond er een som van 0 m² op het blad met een
     verantwoording eronder, en dat leest als een meting. */
  const gemeten = isGetal(g?.panden_gemeten) && g.panden_gemeten > 0 ? g.panden_gemeten : null;
  const dek = dekking(gemeten, t.aantal);
  const methode = g?.methode || null;

  /* DRIE VOORWAARDEN, EN ALLE DRIE MOETEN KLOPPEN. Een som zonder het aantal
     panden waarover hij loopt, is een getal zonder noemer; een som zonder
     methode is een getal zonder herkomst. In beide gevallen staat hier een
     streep met de reden en geen m². */
  const rij = som === null ? null : metDekking(som, { dekkingTekst: dek, methode });
  const kwp = rij ? Math.round(rij.waarde / M2_PER_KWP) : null;

  return {
    som: rij ? rij.waarde : null,
    verantwoording: rij ? rij.verantwoording : null,
    kwp,
    zonderGeometrie: isGetal(g?.panden_zonder_geometrie) ? g.panden_zonder_geometrie : null,
    waarom: zonderPunt(
      g?.waarom
      || (som !== null
        ? 'de aggregatie noemt wel een som maar niet over hoeveel panden zij loopt, of niet met '
          + 'welke methode; een som zonder noemer drukken wij niet af'
        : isGetal(g?.som_m2)
          ? 'de aggregatie komt op nul vierkante meter uit terwijl het gebied panden heeft; dat is '
            + 'geen oppervlak maar een telling die niet is gelukt'
          : 'de aggregatie levert voor dit gebied geen som van de pandcontouren'),
    ),
  };
}

/* ============================================================================
   DRAAGT DE OPPERVLAKTABEL EEN GEMETEN WAARDE, OF ALLEEN DE REDEN WAAROM NIET?
   ----------------------------------------------------------------------------
   DIT ONDERSCHEID BEPAALT WAAR DE TABEL HOORT, en het is een vraag over de
   INHOUD en niet over de lengte. §8 houdt "Belangrijkste kerncijfers" in de
   kern en laat "Technische detailtabellen" en "Uitgebreide technische
   beperkingen" naar de technische bijlage. Een oppervlaktabel met twee gemeten
   sommen erin is het eerste; een oppervlaktabel met twee streepjes en een
   technische uitleg erbij is het tweede.

   GEMETEN op de vier gebiedsrapportages van 5 december 2026: in alle vier
   staan beide regels op een streep, en de derde kolom draagt de reden —
   inclusief "het budget staat op 0", "555 kB per 869 panden", "4.905 B per
   pand" en "1.061 B per pand gezipt". Dat is onze eigen uitvoeringstoestand en
   onze eigen byteboekhouding, in een document dat een prospect leest.

   EN DIE REDEN STAAT DAARMEE DRIE KEER OP DEZELFDE SPREAD, woordelijk: in de
   regel 'Grondvlak van de panden', in de voet van dezelfde tabel, en in het
   blok eronder — "Een zonpotentieel voor dit gebied kunnen wij nog niet geven:
   dit gebied heeft 93.277 panden en het budget staat op 0 …". Het KERNrapport
   verliest met deze verhuizing dus geen enkele mededeling: de reden blijft
   voluit staan in dat voorbehoud, dat in de kern blijft omdat het een
   beperking bij een bewering is.

   ZODRA ER WÉL EEN SOM IS, BLIJFT DE TABEL IN DE KERN. Dan draagt zij
   kerncijfers — het grondvlak van de panden en het dakoppervlak, met hun
   dekking en hun methode — en die horen voorin. De regel hangt dus aan de
   gegevens en niet aan een paginagetal.
   ========================================================================== */
function oppervlakHeeftWaarde(w, grond) {
  if (grond?.som != null) return true;
  const dak = w?.dakoppervlak || {};
  return isGetal(dak.som_m2) && isGetal(dak.panden_gemeten) && dak.panden_gemeten > 0;
}

function oppervlakBlok(w, grond) {
  const dak = w?.dakoppervlak || {};
  /* BACKTICKS HOREN NIET OP EEN BLAD. De reden komt uit de adapterlaag en
     noemt daar veldnamen met accenten erom: "`bag:pand` levert de
     pandcontour". Dat is juist in code en leest op papier als een typefout.
     Een lezer ziet de naam liever zonder opmaakteken dan met. */
  const reden = zonderPunt(String(dak.waarom
    || 'de BAG draagt geen dakoppervlak; dat staat in de 3DBAG en is daar per pand opvraagbaar')
    .replace(/`/g, ''));
  const rijen = [];

  if (grond.som != null) {
    rijen.push(['Grondvlak van de panden', `${getal(grond.som)} m²`, grond.verantwoording]);
  } else {
    rijen.push(['Grondvlak van de panden', '—', grond.waarom]);
  }
  /* ==========================================================================
     NAAD 1 — HET DAKOPPERVLAK, VOORWAARDELIJK
     --------------------------------------------------------------------------
     Hier stond een ONVOORWAARDELIJKE streep met de tekst "de BAG draagt dit
     gegeven niet". Dat is waar over de BAG en niet over dit rapport: een
     vooraf berekend gebiedsprofiel kan het dakoppervlak WEL dragen, uit de
     3DBAG. Gemeten in de bronmeting van die laag: `bag:pand` draagt de
     pandcontour en geen dakvlak, en `wfs:PropertyName` maakt het antwoord 41 %
     kleiner maar laat de geometrie erin (869 van 869 features hielden hun
     contour). Het dakoppervlak staat per pand in de 3DBAG als
     `b3_opp_dak_plat` en `b3_opp_dak_schuin`.

     `voorRapportage()` levert daarom `waarde.dakoppervlak` met
     `{som_m2, panden_gemeten, methode, dekking}` zodra een profiel het draagt.
     Zonder profiel, of met een profiel dat de 3DBAG-tegels niet had, blijft de
     streep staan MET de reden die de laag zelf meegeeft — er wordt niets
     geschat.

     DE NOEMER HOORT ERBIJ, net als bij het grondvlak hierboven: een som over
     een onbekend aantal panden is geen meting. Daarom alleen afdrukken wanneer
     `panden_gemeten` er ook is. */
  const dakSom = isGetal(dak.som_m2) ? dak.som_m2 : null;
  if (dakSom != null && isGetal(dak.panden_gemeten) && dak.panden_gemeten > 0) {
    const dekking = isGetal(dak.dekking)
      ? ` Dat is ${getal(Math.round(dak.dekking * 1000) / 10, 1)} % van de panden in dit gebied.`
      : '';
    rijen.push([
      'Dakoppervlak',
      `${getal(dakSom)} m²`,
      `gemeten over ${getal(dak.panden_gemeten)} panden${dak.methode ? ` — ${zonderPunt(dak.methode)}` : ''}.`
        + dekking,
    ]);
  } else {
    rijen.push(['Dakoppervlak', '—', reden]);
  }

  /* ==========================================================================
     DE VOET HERHAALDE DE REGEL DIE ER TWEE LIJNEN BOVEN STOND, WOORDELIJK
     --------------------------------------------------------------------------
     GEMETEN op de gebiedsrapportage Arnhem van 5 december 2026: de regel
     'Dakoppervlak' droeg in haar derde kolom "de BAG draagt geen dakoppervlak.
     Het staat in de 3DBAG … 1.061 B per pand gezipt. Voor dit gebied is die
     route niet gedraaid", en de voet onder diezelfde tabel opende met exact
     diezelfde zin. Een lezer die twee keer hetzelfde leest, zoekt het verschil
     en vindt het niet.

     `reden` STAAT IN DE VOET ALLEEN NOG WANNEER GEEN REGEL HEM AL DRAAGT, en
     dat is een toets op de tekst die werkelijk meekomt — niet op een vaste
     aanname over welke tak is gelopen. Draagt een regel hem wel, dan begint de
     voet bij de toelichting die er WEL bij hoort. */
  const redenStaatAlInEenRij = rijen.some((r) => String(r[2] || '').includes(reden));
  const ondergrens = /ondergrens/i.test(reden)
    ? ''
    : 'Het grondvlak is meetkundig de ondergrens van het dakvlak: een schuin dak is groter dan '
      + 'zijn projectie, en wij hogen het niet op met een dakhellingsfactor.';

  return {
    soort: 'tabel',
    kop: 'Oppervlak: wat wij hebben, en wat de bron niet heeft',
    kolommen: ['Gegeven', 'Waarde', 'Waarop dit rust'],
    rijen,
    voet: `${redenStaatAlInEenRij ? '' : `${reden}. `}${ondergrens}`
      + (grond.zonderGeometrie
        ? (grond.zonderGeometrie === 1
          ? ' Eén pand droeg geen bruikbare contour en zit niet in de som.'
          : ` ${getal(grond.zonderGeometrie)} panden droegen geen bruikbare contour en zitten niet in de som.`)
        : ''),
  };
}

/* ------------------------------------------------------- 5 · ZONPOTENTIEEL */
function zonBlok(grond) {
  if (grond.som == null || grond.kwp == null) {
    return {
      soort: 'voorbehoud',
      kop: 'Een zonpotentieel voor dit gebied kunnen wij nog niet geven',
      tekst:
        `Zonder som van de pandcontouren is er geen oppervlak om mee te rekenen: ${grond.waarom}. `
        + 'Wij zetten hier geen getal neer dat ergens anders is gemeten; dan zou op dit blad een '
        + 'uitkomst staan die niet over dit gebied gaat.',
    };
  }

  const rijen = [
    ['Gemeten grondvlak', `${getal(grond.som)} m²`, grond.verantwoording],
    [
      'Paneelvlak per kWp',
      `${getal(M2_PER_KWP)} m² per kWp`,
      'aanname van Vibe Energy over de maat van een module; geen meting aan een dak in dit gebied',
    ],
    [
      'Bovengrens op het grondvlak',
      `${getal(grond.kwp)} kWp`,
      'eigen berekening uit de twee regels hierboven: het volledige grondvlak vol panelen',
    ],
    [
      'Wat daarvan bruikbaar is',
      '—',
      'niet vastgesteld: obstakels, dakranden, schaduw en de constructie bepalen dat, en die meten '
      + 'wij per pand en niet per gebied',
    ],
    [
      'Opbrengst per jaar',
      '—',
      'niet berekend: een opbrengst in kWh vraagt een stralingsmeting op een coördinaat, en die '
      + 'hebben wij voor dit gebied niet gedaan',
    ],
  ];

  return {
    soort: 'tabel',
    kop: 'Zonpotentieel, indicatief en als bovengrens',
    kolommen: ['Stap', 'Uitkomst', 'Waarop dit rust'],
    rijen,
    voet:
      'Dit is GEEN prognose en geen dimensionering. De bovengrens volgt uit twee dingen: een '
      + `gemeten grondvlak (${grond.verantwoording}) en één aanname over de maat van een module. `
      + 'Zij is bovendien de bovengrens op het GRONDVLAK en niet op de daken: op een plat dak staan '
      + 'panelen in opgestelde rijen met tussenruimte, dus daar kost een kWp meer ruimte dan de '
      + `${getal(M2_PER_KWP)} m² paneelvlak uit de tabel. Wat werkelijk haalbaar is, volgt uit een `
      + 'meting per pand — dak, obstakels, oriëntatie, constructie en aansluiting.',
  };
}

/* ---------------------------------------------------------- 6 · VERVOLGSTAP */
function stappenBlok(grond) {
  return {
    soort: 'stappen',
    kop: 'Wat er nodig is om hier scherpere getallen van te maken',
    stappen: [
      {
        wie: 'u',
        wat: 'Kies uit dit gebied de panden waar het om gaat, of lever uw objectlijst aan.',
        waarom:
          'Dakoppervlak, oriëntatie en opbrengst zijn pandgegevens. Over een gebied zijn zij niet '
          + 'te meten, en een getal over het hele gebied zegt over úw pand niets.',
      },
      {
        wie: 'Vibe Energy',
        wat: 'Wij meten per gekozen pand het dakvlak en rekenen de opbrengst op het coördinaat.',
        waarom:
          grond.som == null
            ? 'Voor dit gebied hebben wij alleen kunnen tellen, niet kunnen meten; per pand kan dat wel.'
            : 'Dan vervalt de bovengrens op het grondvlak en komt er een uitkomst per dak in de plaats.',
      },
    ],
  };
}

/* ----------------------------------------------------------- 7 · VOORBEHOUD */
function voorbehoudBlok(t, voorbehoudVanDeAdapter) {
  /* HET VOORBEHOUD VAN DE ADAPTER REIST MEE en wordt hier niet herschreven:
     daar staat wat de bron zelf niet waarmaakt, en dat hoort op het blad waar
     zijn getallen staan. */
  const eigen = zonderPunt(voorbehoudVanDeAdapter || '');
  /* ==========================================================================
     DIT BLOK ZEI DRIE DINGEN TWEE KEER, WOORDELIJK
     --------------------------------------------------------------------------
     DE GRENDEL BESTOND AL, maar hij stond op één van de drie zinnen. Gemeten
     op de gebiedsrapportage Arnhem van 5 december 2026 stond er letterlijk,
     binnen één voorbehoud van 51 mm:

       "Elk getal in dit profiel is in dít gebied geteld en draagt erbij over
        hoeveel objecten het gaat. Waar wij niet konden tellen, staat de reden
        — geen kencijfer uit een ander gebied en geen steekproef die naar dit
        gebied is opgerekt. Een gebiedstelling is nooit een uitspraak over een
        afzonderlijk pand. Elk getal op dit blad is in dít gebied geteld, en
        elk getal draagt erbij over hoeveel panden het gaat. Waar wij niet
        konden tellen, staat een streep met de reden — geen kencijfer uit een
        andere bron en geen uitkomst van een groter gebied."

     De eerste helft komt uit de adapter, de tweede uit dit bestand, en zij
     zeggen hetzelfde. Alleen de slotzin over het afzonderlijke pand werd al
     overgeslagen; de twee andere niet.

     DE GRENDEL STAAT NU PER ZIN, en hij toetst de EIGENSCHAP en niet een vaste
     formulering: zegt het voorbehoud van de adapter al dat er in dít gebied is
     geteld, dan voegt dit bestand die zin niet toe; zegt het al wat er staat
     waar niet geteld kon worden, dan evenmin. Zwijgt de adapter, dan staat
     alles er nog — er verdwijnt dus geen mededeling, alleen een herhaling.
     ====================================================================== */
  const zegtAlGeteld = /in d[íi]t gebied (is |zijn )?geteld|in dit profiel is/i.test(eigen);
  const zegtAlOnteld = /konden tellen|niet geteld|staat de reden|staat een streep/i.test(eigen);
  return {
    soort: 'voorbehoud',
    kop: 'Waar dit blad op rust',
    tekst:
      (eigen ? `${eigen}. ` : '')
      + (zegtAlGeteld
        ? ''
        : 'Elk getal op dit blad is in dít gebied geteld, en elk getal draagt erbij over hoeveel '
          + 'panden het gaat. ')
      + (zegtAlOnteld
        ? ''
        : 'Waar wij niet konden tellen, staat een streep met de reden — geen kencijfer uit een '
          + 'andere bron en geen uitkomst van een groter gebied. ')
      + (t.omhullend
        ? 'LET OP: deze telling loopt over de omhullende rechthoek om het gebied en bevat daardoor '
          + 'panden die erbuiten liggen. De getallen zijn dus te hoog, en hoeveel te hoog weten wij '
          + 'niet: dat hangt af van de vorm van het gebied. '
        : '')
      /* Staat deze zin al in het voorbehoud van de adapter, dan niet nog een
         keer: een voet die zich herhaalt, wordt niet gelezen. */
      + (/afzonderlijk pand|individueel pand/i.test(eigen)
        ? ''
        : 'Een gebiedstelling is nooit een uitspraak over een afzonderlijk pand.'),
  };
}

/* -------------------------------------------------------------- 8 · BIJLAGE */
function bijlage(w, t, grond, verhuisd = []) {
  const rijen = [
    ['Laag', String(w.laag || 'bag:pand')],
    ['Telmethode', zonderPunt(telmethode(w) || 'onbekend')],
    /* AFGEROND OP HELE METERS. De CBS-grens levert coördinaten met veertien
       decimalen; die staan in een klantbijlage als ruis en wekken een precisie
       die een gegeneraliseerde gemeentegrens niet heeft. */
    [
      'Omhullende rechthoek (RD, hele meters)',
      Array.isArray(w.gebied?.bbox_rd) ? w.gebied.bbox_rd.map((x) => Math.round(x)).join(', ') : '—',
    ],
    [t.label, isGetal(t.aantal) ? getal(t.aantal) : '—'],
    ['Peildatum', String(w.peildatum || '—')],
    ['Peiljaar voor de bouwjaarklassen', isGetal(w.peiljaar) ? String(w.peiljaar) : '—'],
    ['Methode bouwjaarverdeling', zonderPunt(bouwjaarmethode(w) || 'geen')],
    ['Herkomst van de klassegrenzen', String(w.bouwjaar?.klassen_bron || '—')],
    /* GEEN LOS AANTAL PANDEN_GEMETEN IN DEZE TABEL. Dat getal is de TELLER van
       de dekking van de som; los afgedrukt, naast een som die wij hebben
       geweigerd, zou het als een eigen meting lezen. Daarom staat hier de
       dekkingsregel zelf, of de reden dat er geen som is. */
    ['Som van de contouren', grond.som == null ? '—' : `${getal(grond.som)} m²`],
    ['Dekking van die som', grond.verantwoording || `geen som: ${grond.waarom}`],
    ['Panden zonder bruikbare contour', isGetal(grond.zonderGeometrie) ? getal(grond.zonderGeometrie) : '—'],
    /* DE AANNAME STAAT HIER ALLEEN WANNEER ZIJ IS GEBRUIKT. Een vastgelegde
       aanname in de verantwoording bij een getal dat niet op het blad staat,
       laat de bijlage iets verantwoorden wat er niet is. */
    ...(grond.kwp != null ? [['Aanname paneelvlak', `${getal(M2_PER_KWP)} m² per kWp`]] : []),
  ];
  return {
    /* De verhuisde kernblokken staan VOOR de verantwoording: een lezer die de
       bijlage opent, zoekt eerst het detail en daarna de methode. */
    blokken: [...verhuisd, {
      soort: 'tabel',
      kop: 'Hoe de gebiedstelling tot stand is gekomen',
      kolommen: ['Gegeven', 'Waarde'],
      rijen,
      voet:
        'Deze regels staan hier zodat de telling navolgbaar is: wie dezelfde geometrie op dezelfde '
        + 'laag met dezelfde methode opvraagt, hoort hetzelfde aantal te krijgen. De BAG is een '
        + 'dagactueel register, dus de peildatum hoort bij het getal.',
    }],
  };
}

/* ============================================================== DE MODULE */
function leeg(waarom) {
  return { naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [], waarom };
}

/**
 * Het gebiedsprofiel als module.
 *
 * @param {object} feiten  met `feiten[FEITSLEUTEL]` = het omhulsel van `gebiedsaggregatie()`
 * @param {object} ctx     uit `stelSamen()`; `ctx.entiteit` moet 'gebied' zijn
 */
export function gebiedModule(feiten, ctx = {}) {
  /* ---- 1 · dit blad bestaat alleen bij een gebiedsrapportage ---- */
  const entiteit = ctx?.entiteit || null;
  if (entiteit !== 'gebied') {
    return leeg(
      entiteit
        ? `Deze rapportage gaat over ${entiteit === 'pand' ? 'één pand' : entiteit === 'verblijfsobject' ? 'één verblijfsobject' : 'een portefeuille'} `
          + 'en niet over een gebied. Een gebiedstelling zou hier naast het onderwerp staan: zij zegt '
          + 'iets over de omgeving en niets over dit object, en op één blad door elkaar heen leest dat '
          + 'als één uitspraak.'
        : 'Er is geen vastgoedtype vastgesteld, dus niet dat dit een gebiedsrapportage is. Zonder dat '
          + 'is niet te zeggen waarover een gebiedstelling zou gaan.',
    );
  }

  if (!feiten || typeof feiten !== 'object' || feiten._blokkade) {
    return leeg(
      feiten?._blokkade
        ? `Er is geen gebied vastgesteld: ${zonderPunt(feiten._blokkade)}.`
        : 'Er zijn geen feiten verzameld, dus er is geen gebied om te tellen.',
    );
  }

  /* ---- 2 · de aggregatie, of de reden dat zij er niet is ---- */
  const a = feiten[FEITSLEUTEL];
  if (!a || typeof a !== 'object') {
    return leeg(
      'Voor dit gebied is geen BAG-telling uitgevoerd. `bag:pand` draagt geen gemeentecode, dus een '
      + 'telling vraagt de grens van het gebied als geometrie; die is hier niet meegegeven.',
    );
  }
  if (a.status !== STATUS.GEMETEN || !a.waarde) {
    /* DE LEGE STAAT DRAAGT DE REDEN VAN DE ADAPTER EN GEEN NULLEN. Nul panden,
       een geweigerde bbox en een onbereikbare bron zien er in een tabel
       hetzelfde uit; alleen de reden onderscheidt ze. */
    return leeg(
      `Wij hebben voor dit gebied geen telling kunnen doen: ${zonderPunt(a.waarom) || 'de aggregatie noemt geen reden'}.`
      + (a.status === STATUS.ONBEKEND ? ' Dat is geen nul: het is een telling die er niet is.' : ''),
    );
  }

  const w = a.waarde;
  const t = telling(w);
  if (!isGetal(t.aantal) || !telmethode(w)) {
    return leeg(
      'De aggregatie levert geen telling die wij kunnen verantwoorden: er is geen aantal panden of '
      + 'geen telmethode. Een getal zonder methode zegt niet waarover het gaat, en dan zetten wij '
      + 'het niet in een rapport.',
    );
  }
  if (t.aantal === 0) {
    return leeg(
      'De BAG kent in dit gebied geen panden. Dat is een uitkomst, maar geen profiel: een '
      + 'bouwjaarverdeling en een oppervlak van nul panden zijn geen informatie.',
    );
  }

  const grond = grondvlak(w, t);

  /* ==========================================================================
     WAT IN DE KERN STAAT EN WAT NAAR DE BIJLAGE GAAT — §49
     --------------------------------------------------------------------------
     GEMETEN LENGTE VÓÓR DEZE WIJZIGING. De gebiedsrapportage voor Groningen
     was 12 bladen met een bijlage van 18; §49 vraagt 5 tot 8. Deze module was
     de grootste post: vier van die twaalf bladen, onder één kop met drie keer
     "(vervolg)".

     TWEE BLOKKEN VERHUIZEN, en de keuze volgt de regel die render.mjs zelf
     stelt: naar de bijlage mag een detailtabel en een methodologische stap,
     maar NOOIT een bronvermelding, een voorbehoud of een beperking. Die horen
     bij de bewering en niet bij de verantwoording achteraf.

       bouwjaarBlok     een tabel van zeven klassen. De kerncijfers dragen het
                        TOTAAL al, en de grafiek eronder laat de verdeling
                        zien. De tabel is de derde weergave van hetzelfde en
                        de enige die een blad kost.
       stappenBlok      "Wat er nodig is om hier scherpere getallen van te
                        maken" — dat gaat over de DATAKWALITEIT en niet over
                        de lezer. De vervolgstappenmodule draagt al "Wat er nu
                        nodig is" met drie stappen voor de klant; twee lijsten
                        met bijna dezelfde kop op één document is geen
                        informatiedichtheid maar ruis.

     WAT MET OPZET BLIJFT: de kerncijfers, de grafiek, de oppervlaktabel (twee
     regels, en zij draagt de dakoppervlakbevinding), en alle drie de
     voorbehouden. Een kernrapport dat een getal noemt en de beperking naar
     een apart document verwijst, is precies het document waar deze motor zich
     van probeert te onderscheiden. */
  /* ALLEEN DE TABEL VERHUIST, HET VOORBEHOUD NOOIT.

     `bouwjaarBlok()` geeft twee heel verschillende dingen terug: bij een
     bruikbare verdeling een TABEL (detail, mag naar de bijlage), en anders een
     VOORBEHOUD — "De bouwjaren hebben wij niet verdeeld" of "De bouwjaren
     staan niet in de bron". Mijn eerste versie verhuisde het blok als geheel,
     en daarmee ging dat voorbehoud mee naar de bijlage. Dat is dezelfde fout
     die ik een paar regels hoger bij de bronnentabel maakte, en de toets
     'zonder enig bouwjaar komt er geen tabel met zes nullen' vond hem: zij
     eiste het voorbehoud in de kern en kreeg niets.

     Een lezer die geen bouwjaarverdeling krijgt, hoort in het KERNrapport te
     lezen waarom. Dat is de bewering, niet de verantwoording. */
  const bouwjaarUit = bouwjaarBlok(w, t);
  const bouwjaartabel = bouwjaarUit?.soort === 'tabel' ? bouwjaarUit : null;
  const bouwjaarvoorbehoud = bouwjaarUit && bouwjaarUit.soort !== 'tabel' ? bouwjaarUit : null;
  const datakwaliteitsstappen = stappenBlok(grond);

  /* DE OPPERVLAKTABEL VOLGT HAAR EIGEN INHOUD. Zie de toelichting bij
     `oppervlakHeeftWaarde()`: met een gemeten som draagt zij kerncijfers en
     blijft zij in de kern; zonder som draagt zij uitsluitend de technische
     reden waarom er niets staat, en die staat voluit in het voorbehoud
     eronder. */
  const oppervlak = oppervlakBlok(w, grond);
  const oppervlakInKern = oppervlakHeeftWaarde(w, grond);

  const blokken = [
    kerncijfersBlok(w, t, grond),
    kaartBlok(feiten),
    bouwjaarvoorbehoud,
    bouwjaarGrafiek(w, t),
    gebruiksfunctieBlok(w, t),
    oppervlakInKern ? oppervlak : null,
    zonBlok(grond),
    voorbehoudBlok(t, a.voorbehoud),
  ].filter(Boolean);

  /* De aanname-bron reist alleen mee wanneer zij werkelijk in een blok staat.
     Een bronregel in het colofon bij een getal dat er niet is, maakt het
     colofon onbetrouwbaar. */
  /* DE GRENS HOORT IN DE BRONNENLIJST. Zij bepaalt welke panden zijn geteld,
     staat onder CC BY 4.0 en verplicht dus tot naamsvermelding. Zonder deze
     regel noemde het blad alleen de BAG — de bron van de pandgegevens — en
     niet de bron van de afbakening waarbinnen zij zijn opgeteld. */
  const grensBron = feiten.gebiedsgrens?.bron || null;
  const bronnen = [
    BRON_BAG,
    ...(grensBron ? [grensBron] : []),
    ...(grond.kwp != null ? [BRON_AANNAME] : []),
  ];

  return {
    naam: NAAM,
    sleutel: SLEUTEL,
    status: MODULESTATUS.GEREED,
    blokken,
    bronnen,
    bijlage: bijlage(w, t, grond, [
      bouwjaartabel,
      /* VOORAAN IN DE BIJLAGE WANNEER ZIJ DE KERN HEEFT VERLATEN: zij hoort
         bij de twee cijfers die zij had moeten dragen, en niet achter de
         bouwjaarverdeling. */
      oppervlakInKern ? null : oppervlak,
      datakwaliteitsstappen,
    ].filter(Boolean)),
  };
}

/* ======================================================== DE FEITENSTAP
   De enige plek in dit bestand die het netwerk raakt. Hij staat hier en niet
   in de module, omdat `stelSamen()` modules synchroon aanroept; en hij staat
   in dít bestand en niet in de engine, zodat de sleutel waaronder de
   aggregatie in de feiten komt op één plek is afgesproken. */
export async function vulGebiedsaggregatie(feiten, opties = {}) {
  if (!feiten || typeof feiten !== 'object') return feiten;
  feiten[FEITSLEUTEL] = await gebiedsaggregatie(opties);
  return feiten;
}

/* Alleen voor de opmaakregressietoetsen; `pct` is bewust niet openbaar. */
export { pct as _pctVoorTests };
