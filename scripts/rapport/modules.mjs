/* ============================================================================
   REPORT ENGINE — DE ZES FASE-1-MODULES
   ----------------------------------------------------------------------------
   Elke module is een functie van (feiten, context) naar:

     { naam, sleutel, status, blokken[], bronnen[], waarom? }

   status is GEREED, LEEG of GEWEIGERD. LEEG is een GELDIGE uitkomst en krijgt
   een eerlijke lege staat met de reden erbij — nooit een schatting. Dat is
   acceptatiecriterium A1.2.

   Elke module kan afzonderlijk uit (`uit: [...]` in de context). De
   minimumset is locatieprofiel + netbeheerder; zonder die twee is er geen
   bruikbaar rapport en geeft de engine ONVOLDOENDE_DATA.

   DE TOESCHRIJVINGSREGEL (A1.7). Een dak hoort bij een PAND. Bij een
   individueel appartement in een complex met meer verblijfsobjecten is het
   pandsdak NIET aan dat ene adres toe te schrijven. Die weigering staat hier
   in de module, niet in een tekstafspraak, en `appartement_in_complex` is de
   enige plek waar de keuze valt.
   ========================================================================== */
import { STATUS, HERKOMST, RECHTEN } from './bronnen.mjs';

export const MODULESTATUS = { GEREED: 'GEREED', LEEG: 'LEEG', GEWEIGERD: 'GEWEIGERD' };

/** Eén regel in een rapport. Draagt altijd zijn eigen herkomst mee (A1.3). */
function regel(label, waarde, bron) {
  return {
    label,
    waarde,
    eenheid: bron?.eenheid || null,
    herkomst: bron?.herkomst || HERKOMST.VASTGESTELD_FEIT,
    bron: bron?.bron || null,
    bron_url: bron?.bron_url || null,
    opgehaald: bron?.opgehaald || null,
    zekerheid: bron?.matchkwaliteit || bron?.waarde?.zekerheid || null,
  };
}

function leeg(naam, sleutel, waarom, bronnen = []) {
  return { naam, sleutel, status: MODULESTATUS.LEEG, blokken: [], bronnen, waarom };
}

/* De 3DBAG geeft het daktype in het Engels. In een Nederlands klantrapport is
   'slanted' geen informatie maar een lek uit de bron. Een onbekende waarde
   laten wij staan zoals hij is — liever de ruwe term dan een verzonnen
   vertaling. */
const DAKTYPE = {
  slanted: 'schuin', horizontal: 'plat', multiple: 'samengesteld',
  'multiple horizontal': 'meerdere platte vlakken', undefined: 'niet bepaald',
};
function daktypeNl(t) {
  if (!t) return null;
  return DAKTYPE[String(t).toLowerCase()] || String(t);
}

/** `2026JJ00` is een CBS-perioderecord. Een lezer leest een jaartal. */
function cbsPeriode(p) {
  const m = String(p || '').match(/^(\d{4})JJ00$/);
  if (m) return m[1];
  const k = String(p || '').match(/^(\d{4})KW(\d{2})$/);
  if (k) return `${k[1]}, kwartaal ${Number(k[2])}`;
  return String(p || 'onbekend');
}

/** De projectdata dragen 'Juli 2024'. In het Nederlands is dat 'juli 2024'. */
const MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni',
  'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
function kleineMaand(s) {
  if (!s) return s;
  return String(s).replace(/\b([A-Z][a-z]+)\b/g, (heel, woord) => {
    const klein = woord.toLowerCase();
    return MAANDEN.includes(klein) ? klein : heel;
  });
}

function getal(n, decimalen = 0) {
  if (n === null || n === undefined) return null;
  return Number(n).toLocaleString('nl-NL', {
    minimumFractionDigits: decimalen, maximumFractionDigits: decimalen,
  });
}

/**
 * Zet de bronregel van het gemeenteregister om naar DATASET-EERST.
 * `data/geo/bron.json` noteert "PDOK Locatieserver v3_1 (bron: BZK Bestuurlijke
 * Grenzen)" — kanaal eerst, dataset tussen haakjes. In een verantwoording hoort
 * dat andersom: de Locatieserver draagt zelf geen licentie, Bestuurlijke
 * Grenzen wel. Wie de bron wil controleren, moet bij de dataset uitkomen.
 */
export function gebiedsbron(geoBron) {
  const ruw = geoBron?.bron || '';
  const m = ruw.match(/^(.*?)\s*\(bron:\s*(.+?)\)\s*$/);
  if (m) return `${m[2]} (geleverd via ${m[1]})`;
  return ruw || 'gemeenteregister';
}

/* ------------------------------------------------------- 1 · locatieprofiel */
export function locatieprofiel(f) {
  const a = f.adres;
  const gem = f.gemeente;
  if (!gem) {
    return leeg('Locatieprofiel', 'locatieprofiel',
      'Zonder een vastgestelde gemeente is er geen locatieprofiel.');
  }
  /* De bron van de gemeente- en provincienaam is de DATASET, niet het kanaal.
     Hier stond 'CBS/Kadaster gemeenteregister' en dat was simpelweg onjuist:
     `data/geo/bron.json` zegt BZK Bestuurlijke Grenzen, geleverd via de PDOK
     Locatieserver. Een verkeerde bronvermelding is erger dan geen, want zij
     is niet te controleren. */
  const geoBron = {
    bron: gebiedsbron(f.geoBron),
    bron_url: f.geoBron?.endpoint || f.geoBron?.bron_url || null,
    opgehaald: f.geoBron?.ophaaldatum || null,
  };
  const regels = [
    regel('Gemeente', gem.naam, geoBron),
    regel('Provincie', gem.provincie, geoBron),
  ];
  if (a?.status === STATUS.GEMETEN) {
    /* Het adres komt uit de BAG en NIET uit de Locatieserver. Die laatste
       draagt geen licentie; zijn `weergavenaam` hoort niet in een
       klantdocument. Alleen wanneer de BAG het verblijfsobject niet geeft,
       valt dit terug op wat de aanvrager zelf heeft ingetypt — dat is diens
       eigen gegeven en geen herpublicatie. */
    const v = f.verblijfsobject;
    const uitBag = v?.status === STATUS.GEMETEN ? v.waarde.adresregel : null;
    const ingetypt = [f._aanvraag?.straat, f._aanvraag?.huisnummer, f._aanvraag?.postcode, f._aanvraag?.plaats]
      .filter(Boolean).join(' ') || null;
    if (uitBag) regels.unshift(regel('Adres', uitBag, v));
    else if (ingetypt) {
      regels.unshift(regel('Adres (zoals u het opgaf)', ingetypt, {
        herkomst: HERKOMST.DOOR_GEBRUIKER_VERSTREKT, bron: 'door u opgegeven',
      }));
    }
    if (a.waarde.vbo_id) regels.push(regel('BAG-verblijfsobject', a.waarde.vbo_id, v || a));
    const pid = v?.waarde?.pand_id;
    if (pid) regels.push(regel('BAG-pand', pid, v));
  }

  /* Bedrijvigheid uit CBS. CC BY 4.0, dus het mag in een klantrapport, met
     bronvermelding. Bij een gebiedsrapportage is dit de kern; bij een pand is
     het context. Een gemeente zonder waarde krijgt geen nul maar niets. */
  const vest = f.vestigingen;
  const bt = f.bedrijfstakken;
  const blokken = [{ soort: 'kenmerken', kop: 'Locatie', regels }];

  /* De bedrijvigheidscijfers zijn de KERN van een gebiedsrapportage en RUIS in
     een pandrapportage: wie over één pand leest, heeft niets aan het aantal
     vestigingen in de hele gemeente. Daarom alleen bij een gebiedsrapport. */
  const isGebied = f._aanvraag?.vastgoedtype === 'gebied';
  if (isGebied && vest?.status === STATUS.GEMETEN) {
    const takRegels = [regel('Vestigingen in de gemeente', getal(vest.waarde.vestigingen), vest)];
    if (bt?.status === STATUS.GEMETEN && bt.waarde.takken?.length) {
      /* Alleen takken met een publiceerbare locatiequotiënt. Het bewijsbestand
         markeert zelf welke dat zijn; een LQ op een kleine teller zegt niets. */
      const top = bt.waarde.takken.filter((t) => t.lq_publiceerbaar).slice(0, 5);
      blokken.push({
        soort: 'tabel',
        kop: 'Bedrijvigheid in deze gemeente',
        kolommen: ['Bedrijfstak', 'Vestigingen', 'Aandeel', 'T.o.v. landelijk'],
        rijen: top.map((t) => [
          t.naam, getal(t.vestigingen), `${getal(t.aandeel_pct, 1)} %`,
          t.lq >= 1.25 ? `${getal(t.lq, 2)} × (bovengemiddeld)` : t.lq <= 0.8 ? `${getal(t.lq, 2)} × (ondergemiddeld)` : `${getal(t.lq, 2)} × (gemiddeld)`,
        ]),
        voet: `Bron: ${bt.bron}, peiljaar ${cbsPeriode(bt.waarde.periode)}. Licentie CC BY 4.0. ` +
          'De verhouding tot het landelijke gemiddelde is een locatiequotiënt; alleen takken met ' +
          'voldoende vestigingen om dat betrouwbaar te berekenen staan hier.',
      });
    }
    blokken[0].regels.push(...takRegels);
  }

  return {
    naam: 'Locatieprofiel', sleutel: 'locatieprofiel', status: MODULESTATUS.GEREED,
    blokken,
    bronnen: [
      f.verblijfsobject?.status === STATUS.GEMETEN ? f.verblijfsobject.bron : null,
      gebiedsbron(f.geoBron), vest?.bron, bt?.bron,
    ].filter(Boolean),
  };
}

/* ----------------------------------------------------- 2 · gebouwkenmerken */
export function gebouwkenmerken(f, ctx) {
  const p = f.pand;
  if (!p || p.status === STATUS.ONBEKEND) {
    return leeg('Gebouwkenmerken', 'gebouwkenmerken',
      p?.waarom || 'Er is geen pandgegeven beschikbaar. Wij vullen dat niet in met een schatting.',
      [p?.bron].filter(Boolean));
  }
  if (p.status === STATUS.FOUT) {
    return leeg('Gebouwkenmerken', 'gebouwkenmerken',
      `De Basisregistratie Adressen en Gebouwen was op het moment van opmaak niet bereikbaar (${p.waarom}). ` +
      'Deze module is leeg gelaten in plaats van gevuld met een aanname.', [p.bron]);
  }

  const w = p.waarde;
  const v = f.verblijfsobject;
  const regels = [
    regel('Bouwjaar', w.bouwjaar ?? 'niet vastgelegd in de BAG', p),
    regel('Gebruiksdoel volgens de BAG', w.gebruiksdoel || v?.waarde?.gebruiksdoel || 'niet vastgelegd', p),
    regel('Status in de BAG', w.status || 'onbekend', p),
  ];
  /* De oppervlakte van het VERBLIJFSOBJECT is wat de gebruiker ervaart; die van
     het pand is de som. Bij één verblijfsobject zijn ze gelijk en noemen wij
     het één keer. */
  /* In een rapportage over een COMPLEX heeft "deze eenheid" geen betekenis:
     de lezer is de vereniging of de verhuurder, niet de bewoner van 4A-20.
     Het oppervlak van dat ene appartement hoort daar dus niet. */
  const overHetComplex = ctx?.vastgoedtype === 'complex';
  if (!overHetComplex && v?.status === STATUS.GEMETEN && v.waarde.oppervlakte_m2 != null) {
    const zelfde = w.oppervlakte_min === v.waarde.oppervlakte_m2 && w.oppervlakte_max === v.waarde.oppervlakte_m2;
    regels.push(regel(zelfde ? 'Oppervlakte' : 'Oppervlakte van deze eenheid', `${getal(v.waarde.oppervlakte_m2)} m²`, v));
    if (!zelfde && w.oppervlakte_min != null) {
      regels.push(regel('Oppervlakte in dit pand', w.oppervlakte_min === w.oppervlakte_max
        ? `${getal(w.oppervlakte_min)} m²`
        : `${getal(w.oppervlakte_min)} tot ${getal(w.oppervlakte_max)} m² per eenheid`, p));
    }
  } else if (overHetComplex && w.oppervlakte_min != null) {
    /* Het complex krijgt de band van het hele pand, niet het getal van één
       woning. Dat is wat een vereniging of verhuurder moet weten. */
    regels.push(regel('Oppervlakte per woning', w.oppervlakte_min === w.oppervlakte_max
      ? `${getal(w.oppervlakte_min)} m²`
      : `${getal(w.oppervlakte_min)} tot ${getal(w.oppervlakte_max)} m²`, p));
  }
  if (w.aantal_verblijfsobjecten != null) {
    regels.push(regel('Verblijfsobjecten in dit pand', getal(w.aantal_verblijfsobjecten), p));
  }
  const d = f.dak;
  if (d?.status === STATUS.GEMETEN && d.waarde.bouwlagen != null) {
    regels.push(regel('Bouwlagen', getal(d.waarde.bouwlagen), d));
  }
  if (d?.status === STATUS.GEMETEN && d.waarde.hoogte_boven_maaiveld_m != null) {
    regels.push(regel('Hoogte boven maaiveld', `${getal(d.waarde.hoogte_boven_maaiveld_m, 1)} m`, d));
  }
  if (d?.status === STATUS.GEMETEN && d.waarde.opp_grondvlak_m2 != null) {
    regels.push(regel('Grondvlak', `${getal(d.waarde.opp_grondvlak_m2, 1)} m²`, d));
  }

  const blokken = [{ soort: 'kenmerken', kop: 'Het gebouw', regels }];

  /* HET ENERGIELABEL. Fase 1 heeft geen EP-Online-sleutel. Een ontbrekend
     label is GEEN slecht label — regel 1 van het datacontract. De module zegt
     dat hardop, in plaats van het onderwerp weg te laten: een kantoor dat niet
     weet of het label C heeft, heeft juist dáár een vraag. */
  blokken.push({
    soort: 'voorbehoud',
    kop: 'Energielabel',
    tekst:
      'Het energielabel van dit gebouw is in deze rapportage niet opgenomen. Wij hebben nog geen ' +
      'toegang tot het landelijke labelregister (EP-Online) voor geautomatiseerde opvraging. ' +
      'Dat het label hier ontbreekt, zegt niets over de hoogte ervan: een ontbrekend label is geen ' +
      'slecht label. U kunt het label van dit adres zelf kosteloos opzoeken.',
    verwijzing: { naam: 'EP-Online — zoek een energielabel', url: 'https://www.ep-online.nl/' },
  });
  /* De label C-context hangt aan het GEMETEN gebruiksdoel, niet aan wat de
     aanvrager invulde. Wie "bedrijfspand" kiest voor een pand dat in de BAG
     kantoorfunctie heeft, heeft juist dáár een vraag te pakken. */
  const kantoor = /kantoor/i.test(w.gebruiksdoel || v?.waarde?.gebruiksdoel || '')
    || ctx?.vastgoedtype === 'kantoorpand';
  if (kantoor) {
    blokken.push({
      soort: 'voorbehoud',
      kop: 'Label C-plicht voor kantoren',
      tekst:
        'Dit pand heeft in de Basisregistratie Adressen en Gebouwen een kantoorfunctie. ' +
        'Voor kantoorgebouwen geldt een minimumeis aan het energielabel, vastgelegd in artikel 3.87 ' +
        'van het Besluit bouwwerken leefomgeving. Er zijn uitzonderingen, onder andere voor ' +
        'monumenten en voor gebouwen waarin het kantoordeel onder een oppervlaktegrens blijft. ' +
        'Of de eis op dit pand van toepassing is, is hier NIET vastgesteld — dat vraagt het ' +
        'werkelijke label en de gebruiksindeling.',
      verwijzing: { naam: 'Bbl artikel 3.87 op wetten.overheid.nl', url: 'https://wetten.overheid.nl/BWBR0041297/' },
    });
  }

  return {
    naam: 'Gebouwkenmerken', sleutel: 'gebouwkenmerken', status: MODULESTATUS.GEREED,
    blokken, bronnen: [p.bron, d?.status === STATUS.GEMETEN ? d.bron : null].filter(Boolean),
  };
}

/* --------------------------------------------- 3 · dak en opbrengstindicatie
   Hier zit de toeschrijvingsregel. Drie gevallen:

     a. één verblijfsobject in het pand        → het dak hoort bij dit adres
     b. complex, rapport over het COMPLEX      → het dak hoort bij het complex
     c. complex, rapport over ÉÉN appartement  → GEWEIGERD

   Geval c is geen tekortkoming maar de juiste uitkomst: een bewoner van één
   appartement beschikt niet over het dak van het complex. */
export function dakEnOpbrengst(f, ctx) {
  const d = f.dak;
  const p = f.pand;
  const NAAM = 'Dak en opbrengstindicatie';

  /* De complexvraag wordt UITSLUITEND op `bag:pand.aantal_verblijfsobjecten`
     beantwoord. Niet op het aantal zoektreffers van de Locatieserver: dat
     telde op Utrechtseweg 310 Arnhem twintig adressen terwijl het gevonden
     pand er één heeft, en dan zou een dak onterecht geweigerd worden.
     Is het pand onbekend, dan weten wij het niet — en bij een aanvraag over
     één appartement is "niet weten" een reden om te weigeren, niet om aan te
     nemen dat het dak van die ene bewoner is. */
  const aantalVbo = p?.waarde?.aantal_verblijfsobjecten ?? null;
  const overEenAppartement = ctx?.vastgoedtype === 'appartement';
  const isComplex = aantalVbo === null ? overEenAppartement : aantalVbo > 1;

  if (isComplex && overEenAppartement) {
    /* Het dakoppervlak van het GEBOUW, afgerond op tientallen: precies genoeg
       om het gesprek met de vereniging te openen, en grof genoeg om niet als
       een toezegging per woning te lezen. */
    const oppG = d?.status === STATUS.GEMETEN ? d.waarde.opp_dak_totaal_m2 : null;
    const complexDak = oppG != null && oppG > 0
      ? `${getal(Math.round(oppG / 10) * 10)} m² dak.`
      : null;
    return {
      naam: NAAM, sleutel: 'dak', status: MODULESTATUS.GEWEIGERD,
      blokken: [{
        soort: 'voorbehoud',
        kop: 'Dit dak is van het hele gebouw',
        tekst:
          (aantalVbo === null
            ? 'Wij hebben niet kunnen vaststellen hoeveel woningen er in dit pand zitten. '
            : `Uw woning ligt in een pand met ${getal(aantalVbo)} woningen. `) +
          'Het dak hoort bij het gebouw en niet bij één woning, dus een opbrengst "voor uw ' +
          'woning" bestaat niet — die zou een eigen dak suggereren dat er niet is.' +
          /* HET GETAL DAT WIJ TOCH AL HEBBEN. Het achterhouden maakt het rapport
             niet zorgvuldiger maar alleen onbruikbaar: dit is openbare
             3DBAG-data over een gebouw, geen gegeven van een bewoner. Wat niet
             mag is het aan ÉÉN adres toeschrijven, en dat doen wij ook niet. */
          (complexDak
            ? `\n\nWat wij voor dit gebouw wél zien: ongeveer ${complexDak} ` +
              'Dat is een zaak van de vereniging van eigenaars of de verhuurder, niet van één bewoner.'
            : '') +
          '\n\nWat u nu kunt doen: stuur deze rapportage door naar uw bestuur of verhuurder. ' +
          'Wij maken kosteloos de rapportage op complexniveau, met het volledige dak en het ' +
          'besluittraject dat erbij hoort. Bel +31 85 060 0489 of mail info@vibeenergy.nl, en ' +
          'noem daarbij het rapportnummer op de voorkant.',
      }],
      bronnen: complexDak ? [d.bron] : [],
      waarom: 'het dak is niet aan één verblijfsobject in een complex toe te schrijven',
    };
  }

  if (!d || d.status !== STATUS.GEMETEN) {
    return leeg(NAAM, 'dak',
      d?.waarom || 'Er is geen dakgeometrie beschikbaar. Dat betekent niet dat er geen dak is.',
      [d?.bron].filter(Boolean));
  }

  /* DE GETOONDE DELEN MOETEN OPTELLEN TOT HET GETOONDE TOTAAL. Eerder werd het
     totaal uit de ONAFGERONDE waarden berekend en daarna afgerond: 657,6 +
     142,7 stond dan naast een totaal van 800,4. Een lezer die optelt, vindt
     een fout van 0,1 — en gaat de rest ook natellen. */
  const plat = d.waarde.opp_dak_plat_m2;
  const schuin = d.waarde.opp_dak_schuin_m2;
  const platA = plat == null ? null : Math.round(plat * 10) / 10;
  const schuinA = schuin == null ? null : Math.round(schuin * 10) / 10;
  /* Een dakdeel onder een vierkante meter is modelruis, geen dakdeel. Het
     afdrukken van 'Schuin dakdeel — 0,1 m²' maakt het rapport niet
     nauwkeuriger maar machinaler.

     EN: een onderdrukt deel telt ook NIET mee in het getoonde totaal. Anders
     staat er 758,6 plat naast een totaal van 758,7 — dezelfde optelfout als
     hierboven, in spiegelvorm. Het verschil blijft per definitie onder de
     vierkante meter en is dus zonder betekenis; wat telt is dat de lezer kan
     natellen. */
  const NOEMENSWAARD = 1;
  const toonPlat = platA != null && platA >= NOEMENSWAARD;
  const toonSchuin = schuinA != null && schuinA >= NOEMENSWAARD;
  const opp = !toonPlat && !toonSchuin
    ? (platA === null && schuinA === null ? d.waarde.opp_dak_totaal_m2 : Math.round(((platA || 0) + (schuinA || 0)) * 10) / 10)
    : Math.round(((toonPlat ? platA : 0) + (toonSchuin ? schuinA : 0)) * 10) / 10;

  const regels = [];
  if (toonPlat) regels.push(regel('Plat dakdeel', `${getal(platA, 1)} m²`, d));
  if (toonSchuin) regels.push(regel('Schuin dakdeel', `${getal(schuinA, 1)} m²`, d));
  /* Bij één dakdeel is 'totaal' een herhaling van de regel erboven. */
  if (opp != null && (toonPlat ? 1 : 0) + (toonSchuin ? 1 : 0) !== 1) {
    regels.push(regel('Dakoppervlak totaal', `${getal(opp, 1)} m²`, d));
  }

  /* HET DAKTYPE UIT DE EIGEN CIJFERS, niet uit het etiket van de bron. De
     3DBAG noemde een dak 'slanted' terwijl 657,6 van de 800,4 m² plat was —
     82 procent. Iedere installateur ziet dat in drie seconden, en dan is de
     rest van het rapport ook verdacht. De classificatie van de bron blijft
     staan als die niet met de oppervlakken in tegenspraak is. */
  if (opp != null && opp > 0 && (platA != null || schuinA != null)) {
    const pct = Math.round(((platA || 0) / opp) * 100);
    regels.push(regel('Daktype',
      pct >= 90 ? 'plat'
        : pct >= 60 ? `overwegend plat (${pct} % plat, ${100 - pct} % schuin)`
          : pct > 40 ? `gemengd (${pct} % plat, ${100 - pct} % schuin)`
            : pct > 10 ? `overwegend schuin (${100 - pct} % schuin, ${pct} % plat)`
              : 'schuin', d));
  } else if (d.waarde.dak_type) {
    regels.push(regel('Daktype', daktypeNl(d.waarde.dak_type), d));
  }

  const blokken = [{
    soort: 'kenmerken',
    kop: isComplex ? 'Het dak van het complex' : 'Het dak',
    regels,
  }];

  /* De opbrengstindicatie. Van oppervlak naar kWh zijn twee stappen die beide
     een aanname zijn, en beide staan in de tekst: hoeveel kWp op een vierkante
     meter past, en hoeveel kWh een kWp levert. Zonder die twee is het getal
     niet navolgbaar. */
  /* Een glasdak is geen draagvlak voor panelen. Het 3D-model markeert het zelf,
     en dan is een opbrengstindicatie niet behoedzaam maar onjuist. */
  if (d.waarde.glasdak) {
    blokken.push({
      soort: 'voorbehoud', kop: 'Dit is een glasdak',
      tekst:
        'Het 3D-model merkt dit dak aan als glasdak. Daarop leggen wij geen panelen, en een ' +
        'opbrengstindicatie zou hier dus een oplossing suggereren die niet bestaat. Een glasdak ' +
        'kan wel aanleiding zijn voor een ander gesprek: over koellast, zonwering en de ' +
        'piekvraag die daaruit volgt.',
    });
    blokken.push({ soort: 'credit', tekst: RECHTEN.drie_d_bag.credit_print });
    return {
      naam: NAAM, sleutel: 'dak', status: MODULESTATUS.GEREED, blokken,
      bronnen: [d.bron],
    };
  }

  const o = f.opbrengst;
  if (o?.status === STATUS.GEMETEN && opp != null && opp > 0) {
    const BENUTTING = 0.6;     // deel van het dak dat na obstakels, randen en onderhoudspad resteert
    const KWP_PER_M2 = 0.21;   // vlakke opstelling, modules van circa 430 Wp
    const kwp = Math.round(opp * BENUTTING * KWP_PER_M2 * 10) / 10;
    const kwh = Math.round(kwp * o.waarde.kwh_per_kwp_per_jaar);
    blokken.push({
      soort: 'rekenstap',
      kop: 'Wat dit dak zou kunnen opwekken',
      stappen: [
        { wat: 'Dakoppervlak uit het 3D-model', getal: `${getal(opp, 1)} m²`, bron: d.bron },
        { wat: `Bruikbaar deel na obstakels en randen (aanname ${Math.round(BENUTTING * 100)} %)`, getal: `${getal(opp * BENUTTING, 1)} m²`, bron: 'aanname van Vibe Energy' },
        { wat: `Vermogen bij ${getal(KWP_PER_M2, 2)} kWp per m²`, getal: `${getal(kwp, 1)} kWp`, bron: 'aanname van Vibe Energy' },
        { wat: `Opbrengst bij ${o.waarde.aannames.hellingshoek_graden}° helling, ${o.waarde.aannames.azimut_graden}° azimut, ${o.waarde.aannames.systeemverlies_procent} % verlies`, getal: `${getal(o.waarde.kwh_per_kwp_per_jaar)}\u00a0kWh per\u00a0kWp per\u00a0jaar`, bron: o.bron },
        { wat: 'Indicatieve jaaropbrengst', getal: `${getal(kwh)}\u00a0kWh per\u00a0jaar`, bron: 'berekend uit de stappen hierboven', nadruk: true },
      ],
      voet:
        'Dit is een indicatie en geen ontwerp. Twee van de vijf stappen zijn een aanname van Vibe ' +
        'Energy; de twee bronstappen komen uit een landelijk 3D-model en een Europees ' +
        'stralingsmodel, niet uit een opmeting van dit dak.',
    });
    blokken.push({
      soort: 'voorbehoud',
      kop: 'Wat een dakoppervlak niet zegt',
      tekst:
        'Een dakoppervlak betekent niet dat het dak geschikt is voor zonnepanelen. De ' +
        'dakconstructie moet het gewicht dragen, obstakels en schaduw verkleinen het bruikbare ' +
        'vlak, de dakbedekking heeft een restlevensduur, en de aansluiting moet de teruglevering ' +
        'aankunnen. Die vier punten zijn in deze rapportage NIET onderzocht; een opname op locatie ' +
        'stelt ze vast.',
    });
  } else if (opp != null) {
    blokken.push({
      soort: 'voorbehoud', kop: 'Geen opbrengstindicatie',
      tekst: `Het dakoppervlak is bekend, maar de opbrengstindicatie is niet opgenomen: ${o?.waarom || 'het stralingsmodel was niet bereikbaar'}. Wij vullen dat niet met een vuistregel.`,
    });
  }

  /* DE VERPLICHTE 3DBAG-CREDIT. De CC BY 4.0-voorwaarden van de 3DBAG eisen
     deze regel letterlijk, en in gedrukte media de uitgebreide variant met een
     verwijzing naar 3dbag.nl. Hij staat daarom in de module die de dakdata
     gebruikt — niet in een colofon dat iemand later kan weglaten. */
  blokken.push({
    soort: 'credit',
    tekst: RECHTEN.drie_d_bag.credit_print,
  });

  return {
    naam: NAAM, sleutel: 'dak', status: MODULESTATUS.GEREED, blokken,
    bronnen: [d.bron, o?.status === STATUS.GEMETEN ? o.bron : null].filter(Boolean),
  };
}

/* --------------------------------------------------------- 4 · netbeheerder */
export function netbeheerderModule(f) {
  const n = f.netbeheerder;
  const NAAM = 'Netbeheerder en transportcapaciteit';
  if (!n || n.status !== STATUS.GEMETEN) {
    return leeg(NAAM, 'netbeheerder', n?.waarom || 'De netbeheerder van dit gebied is niet vastgesteld.',
      [n?.bron].filter(Boolean));
  }
  const w = n.waarde;
  const blokken = [];

  if (w.zekerheid === 'EENDUIDIG') {
    blokken.push({
      soort: 'kenmerken', kop: 'Uw netbeheerder',
      regels: [regel('Netbeheerder elektriciteit', w.netbeheerder, n)],
    });
  } else {
    /* VERDEELD of OVERWEGEND: beide noemen en GEEN keuze maken. Dat staat in de
       fase-1-specificatie als de lege staat van deze module, en het is de
       enige eerlijke uitkomst — een aansluiting hangt aan een adres, niet aan
       een gemeente. */
    const alle = [w.netbeheerder, ...(w.alternatieven || []).map((a) => a.label || a)].filter(Boolean);
    blokken.push({
      soort: 'kenmerken', kop: 'Uw netbeheerder',
      regels: [regel('Netbeheerders in deze gemeente', [...new Set(alle)].join(' of '), n)],
    });
    blokken.push({
      soort: 'voorbehoud', kop: 'Waarom hier meer dan één netbeheerder staat',
      tekst:
        'Deze gemeente wordt door meer dan één netbeheerder bediend. Welke van hen uw aansluiting ' +
        'beheert, hangt af van het adres en niet van de gemeente. Wij kiezen er daarom geen voor. ' +
        'Op uw energierekening of via het landelijke aansluitingenregister staat het exact.',
      verwijzing: { naam: 'Wie is mijn netbeheerder?', url: 'https://www.mijnaansluiting.nl/' },
    });
  }

  /* Netcongestie. De capaciteitskaart is GEWEIGERD op licentie, en dat staat
     in het rapport in plaats van dat het onderwerp verdwijnt. Met regel 2 van
     het datacontract erbij: gebiedscongestie is geen uitspraak over één
     aansluiting. */
  const c = f.congestie;
  blokken.push({
    soort: 'voorbehoud', kop: 'Transportcapaciteit in dit gebied',
    tekst:
      (c?.status === STATUS.GEWEIGERD
        ? 'De landelijke congestiekaart is in deze rapportage niet verwerkt: wij hebben voor het ' +
          'gebruik ervan in een klantrapport nog geen schriftelijke bevestiging van de ' +
          'rechthebbende. Liever geen cijfer dan een cijfer dat wij niet mogen gebruiken.\n\n'
        : '') +
      'En los daarvan geldt iets wat vaak verkeerd wordt gelezen: dat een gebied als congestiegebied ' +
      'is aangewezen, betekent NIET dat uw aansluiting geen transportcapaciteit heeft. Congestie ' +
      'geldt voor een netvlak en een richting — afname of teruglevering — en bestaande ' +
      'aansluitingen behouden hun contractvermogen. Omgekeerd betekent een gebied zonder ' +
      'congestiemelding niet dat een verzwaring zonder meer mogelijk is. Alleen een ' +
      'capaciteitstoets van uw netbeheerder op uw EAN geeft daar antwoord op.',
    verwijzing: c?.verwijzing || null,
  });

  return {
    naam: NAAM, sleutel: 'netbeheerder', status: MODULESTATUS.GEREED, blokken,
    bronnen: [n.bron].filter(Boolean),
  };
}

/* --------------------------------------------------------- 5 · praktijkcases */
export function praktijkcases(f) {
  const p = f.projecten;
  const NAAM = 'Wat wij in de buurt hebben opgeleverd';
  if (!p || p.status !== STATUS.GEMETEN) {
    return leeg(NAAM, 'praktijkcases',
      p?.waarom || 'Vibe Energy heeft in dit gebied nog geen opgeleverd project om te laten zien. ' +
      'Wij voeren hier geen project uit een andere regio op als lokale ervaring.',
      [p?.bron].filter(Boolean));
  }
  const lijst = p.waarde.projecten.slice(0, 4);
  return {
    naam: NAAM, sleutel: 'praktijkcases', status: MODULESTATUS.GEREED,
    blokken: [{
      soort: 'cases',
      kop: p.waarde.niveau === 'gemeente' ? 'Opgeleverd in deze gemeente' : 'Opgeleverd in deze provincie',
      toelichting: p.voorbehoud || null,
      cases: lijst.map((c) => ({
        titel: c.titel, plaats: c.plaats, sector: c.sector || null,
        opgeleverd: kleineMaand(c.opgeleverd) || null,
        assets: (c.assetlijst || '').split('|').map((s) => s.trim()).filter(Boolean).slice(0, 4),
        route: c.route ? `https://www.vibeenergy.nl/${c.route}` : null,
      })),
    }],
    bronnen: [p.bron],
  };
}

/* -------------------------------------------------------- 6 · vervolgstappen
   Vast, en met opzet zonder belofte die wij niet kunnen nakomen. Elke stap
   zegt wie hem zet en wat hij oplevert. */
export function vervolgstappen(f, ctx) {
  const stappen = [];
  const a = f.adres;

  /* Alleen vragen om een adres als er ÉÉN GEVRAAGD IS. Bij een
     gebiedsrapportage is er nooit een adres opgegeven, en dan opende het
     rapport met "Wij hebben dit adres niet eenduidig kunnen vaststellen" — de
     interne faalmodus van de engine, als eerste actiepunt op een klantblad. */
  if (ctx?.vastgoedtype !== 'gebied' && a?.status !== STATUS.GEMETEN) {
    stappen.push({
      wie: 'u', wat: 'Het adres bevestigen',
      waarom: 'Wij hebben dit adres niet eenduidig kunnen vaststellen. Zonder een vastgesteld adres blijven de gebouwgegevens leeg.',
    });
  }
  const isWoning = ctx?.vastgoedtype === 'appartement';
  stappen.push({
    wie: 'u',
    wat: isWoning ? 'Een recente jaarafrekening aanleveren' : 'Een recente jaarnota of kwartierdata aanleveren',
    waarom:
      'Deze rapportage is opgesteld zonder uw verbruiksgegevens — dat is met opzet, zodat u geen ' +
      'gegevens hoeft aan te leveren voordat u iets terugkrijgt. Maar zonder verbruik is er geen ' +
      'terugverdientijd en geen dimensionering. Met een jaarafrekening kunnen wij de eerste ' +
      'doorrekening maken.',
  });
  if (isWoning) {
    /* Een bewoner van 46 m² vraagt geen capaciteitstoets aan en heeft geen
       kwartierdata. De stappen die daarna volgden waren voor een
       grootverbruiker geschreven en lazen voor deze lezer als onzin. */
    stappen.push({
      wie: 'u', wat: 'Uw vereniging of verhuurder benaderen',
      waarom:
        'Het dak, de aansluiting en de meterkast van het gebouw zijn van de vereniging van ' +
        'eigenaars of de verhuurder. Zij beslissen; u kunt het op de agenda zetten.',
    });
    stappen.push({
      wie: 'Vibe Energy', wat: 'De rapportage op complexniveau opmaken',
      waarom:
        'Zodra wij weten om welk complex het gaat, maken wij kosteloos de rapportage met het ' +
        'volledige dak en het besluittraject erbij. Die kunt u meenemen naar de vergadering.',
    });
    return {
      naam: 'Vervolgstappen', sleutel: 'vervolgstappen', status: MODULESTATUS.GEREED,
      blokken: [{ soort: 'stappen', kop: 'Wat er nu nodig is', stappen }],
      bronnen: [],
    };
  }
  if (ctx?.vastgoedtype === 'complex') {
    stappen.push({
      wie: 'u', wat: 'Nagaan wie over het dak en de aansluiting beschikt',
      waarom:
        'Bij een appartementencomplex is dat meestal de vereniging van eigenaars of de verhuurder, ' +
        'en een investering vraagt een besluit van de vergadering. Dat traject duurt langer dan de ' +
        'techniek en bepaalt daarom de planning.',
    });
  }
  stappen.push({
    wie: 'Vibe Energy', wat: 'Een capaciteitstoets bij uw netbeheerder voorbereiden',
    waarom: 'Alleen uw netbeheerder kan op uw EAN zeggen wat er aan transportvermogen beschikbaar is. Wij stellen de aanvraag op.',
  });
  stappen.push({
    wie: 'Vibe Energy', wat: 'Een opname op locatie inplannen',
    waarom: 'Dakconstructie, obstakels, schaduw, meterkast en kabeltracé zijn op afstand niet vast te stellen. Die opname maakt van een indicatie een ontwerp.',
  });

  return {
    naam: 'Vervolgstappen', sleutel: 'vervolgstappen', status: MODULESTATUS.GEREED,
    blokken: [{ soort: 'stappen', kop: 'Wat er nu nodig is', stappen }],
    bronnen: [],
  };
}

/** De moduleregistratie. De sleutel is wat `uit: [...]` uitschakelt. */
export const MODULES = [
  { sleutel: 'locatieprofiel', fn: locatieprofiel, minimumset: true },
  { sleutel: 'gebouwkenmerken', fn: gebouwkenmerken, minimumset: false, nietBij: ['gebied'] },
  { sleutel: 'dak', fn: dakEnOpbrengst, minimumset: false, nietBij: ['gebied'] },
  { sleutel: 'netbeheerder', fn: netbeheerderModule, minimumset: true },
  { sleutel: 'praktijkcases', fn: praktijkcases, minimumset: false },
  { sleutel: 'vervolgstappen', fn: vervolgstappen, minimumset: false },
];
