/* ============================================================================
   OPPORTUNITY INTELLIGENCE — DE AFLEIDING
   ----------------------------------------------------------------------------
   Hier komen de signalen en de regels samen tot acht assen per oplossing, en
   daaruit volgt één klantgerichte klasse.

   DE AFLEIDING IS EEN BESLISBOOM EN GEEN SCORE. Dat is de hele opzet: wie
   wil weten waarom iets een concrete kans heet, leest de boom na en komt op
   dezelfde uitkomst. Een gewogen optelling zou dezelfde tabel opleveren en
   niemand zou hem kunnen controleren.

   DE VOLGORDE VAN DE BOOM IS INHOUDELIJK EN NIET TOEVALLIG:

     1. UITSLUITING WINT ALTIJD. Een gemeten gegeven dat een oplossing
        uitsluit, is sterker bewijs dan welk signaal ook dat ervoor pleit.
        Bovendien is "dit hoeft u niet" commercieel waardevol: het maakt de
        rest geloofwaardig.
     2. DAARNA HET BEWIJS. Zonder gemeten, berekend of door u aangeleverd
        bewijs bestaat er geen concrete kans. Een sectorhypothese komt nooit
        verder dan kansrijk, hoeveel hypothesen er ook samenvallen.
     3. DAARNA HET COLLECTIEVE. Een kans die een ander moet goedkeuren, is
        een andere kans. Hem als 'concreet' presenteren aan iemand die er
        niet over gaat, is de snelste manier om vertrouwen te verliezen.
     4. PAS DAARNA DE REST.
   ========================================================================== */
import {
  COMMERCIEEL, TECHNISCH, FINANCIEEL, BEWIJS, URGENTIE, COLLECTIEF,
  KLASSE, KLASSEVOLGORDE, datavolledigheid, kans,
} from './assen.mjs';
import { verzamelSignalen, bewijskracht } from './signalen.mjs';
import { niveau2signalen } from './niveau2.mjs';
import { REGELS, gegevenTekst, gegevensAanwezig, CONGESTIERICHTING } from './regels.mjs';

/* Welke herkomstklassen tellen als BEWIJS voor een concrete kans.
   SECTORHYPOTHESE staat er met opzet niet bij — zie §7 van de opdracht. */
const DRAAGT_CONCREET = new Set([BEWIJS.GEMETEN, BEWIJS.BEREKEND, BEWIJS.AANGELEVERD]);

/** Evalueert een lijst voorwaarden tegen de signalen; geeft de treffers. */
function treffers(voorwaarden, sig) {
  const uit = [];
  for (const v of voorwaarden || []) {
    const s = sig.get(v.signaal);
    if (!s) continue;
    let raak = false;
    try { raak = Boolean(v.voorwaarde(s)); } catch { raak = false; }
    if (!raak) continue;
    uit.push({ signaal: s, waarom: v.waarom(s), herkomst: s.herkomst });
  }
  return uit;
}

/** Het sterkste bewijs uit een reeks treffers. */
function besteBewijs(lijst) {
  let beste = BEWIJS.GEEN;
  for (const t of lijst) if (bewijskracht(t.herkomst) > bewijskracht(beste)) beste = t.herkomst;
  return beste;
}

/* ==========================================================================
   HET FINANCIËLE OORDEEL — DE VIER UITKOMSTEN DIE NERGENS WERDEN TOEGEKEND
   --------------------------------------------------------------------------
   GEMETEN op 5 december 2026: `FINANCIEEL.RENDABEL`, `WAARSCHIJNLIJK`,
   `MARGINAAL` en `NIET_RENDABEL` bestonden in `assen.mjs` en werden door
   `financieleAs()` nooit toegekend — die kende uitsluitend GEEN_VERBRUIK,
   GEEN_PRIJS en ONBEKEND. Vier van de zeven standen van een as die §11 en §41
   als eigen as eisen, waren dus dood.

   WAAROM ER GEEN STAFFEL NODIG IS, en dat was de grond waarop dit gat bleef
   staan ("er is geen vastgestelde rendabiliteitsstaffel"). Een staffel zou een
   nieuw besluit zijn: vanaf welke terugverdientijd heet iets rendabel? Dat
   besluit wordt hier NIET genomen. In plaats daarvan oordeelt deze functie met
   de twee grootheden die de rekenkern al oplevert en met de aanname die daar
   al is vastgesteld:

     de NETTO CONTANTE WAARDE  rekent de disconteringsvoet al mee. Is zij
                               positief, dan is de investering rendabel BIJ DIE
                               VOET — dat is geen drempel maar een rekenuitkomst.
     de TERUGVERDIENTIJD       tegen de LEVENSDUUR waarmee de kern rekent
                               (`AANNAMES.levensduurJaar`). Wordt de investering
                               niet terugverdiend binnen de levensduur van de
                               installatie, dan is zij niet rendabel — ook dat
                               is geen drempel maar een vergelijking.

   DAARTUSSEN LIGGEN DE TWEE MIDDENSTANDEN, en zij zijn niet hetzelfde:

     MARGINAAL      de investering komt binnen de levensduur terug, maar de
                    netto contante waarde is niet positief: bij de gekozen
                    disconteringsvoet levert zij niets op.
     WAARSCHIJNLIJK de terugverdientijd past binnen de levensduur en er is GEEN
                    netto contante waarde berekend. Dan is er een gunstig
                    signaal en geen oordeel — en dat is precies wat dit woord
                    zegt.

   DRIETALLIG. Zonder terugverdientijd geeft deze functie `null` en niet een
   stand: dan is er niets gemeten en houdt de as de stand die zij zonder dit
   oordeel had.
   ========================================================================== */
export function financieelOordeel({
  terugverdientijdJaar = null, nettoContanteWaarde = null, levensduurJaar = null,
} = {}) {
  const tvt = Number(terugverdientijdJaar);
  const levensduur = Number(levensduurJaar);
  if (!Number.isFinite(tvt) || tvt <= 0) return null;
  if (!Number.isFinite(levensduur) || levensduur <= 0) return null;

  /* `Number(null)` IS NUL EN NIET NaN, en dat is hier een gemeten val: met
     `Number.isFinite(Number(null))` las een niet-berekende netto contante
     waarde als nul, en nul is niet positief — dus kwam een oplossing op
     MARGINAAL terecht terwijl er niets was berekend. Het verschil tussen
     "de NCW is niet positief" en "er is geen NCW" is precies het verschil
     tussen MARGINAAL en WAARSCHIJNLIJK. */
  const heeftNcw = nettoContanteWaarde !== null && nettoContanteWaarde !== undefined
    && nettoContanteWaarde !== '' && Number.isFinite(Number(nettoContanteWaarde));
  const ncw = heeftNcw ? Number(nettoContanteWaarde) : null;

  if (tvt > levensduur) {
    return {
      status: FINANCIEEL.NIET_RENDABEL,
      waarom: `de terugverdientijd is ${tvt} jaar en de levensduur waarmee wij rekenen is `
        + `${levensduur} jaar; de investering komt binnen die levensduur niet terug`,
    };
  }
  if (heeftNcw && ncw > 0) {
    return {
      status: FINANCIEEL.RENDABEL,
      waarom: `de netto contante waarde is positief (${Math.round(ncw)} euro) en de terugverdientijd `
        + `van ${tvt} jaar past binnen de levensduur van ${levensduur} jaar`,
    };
  }
  if (heeftNcw) {
    return {
      status: FINANCIEEL.MARGINAAL,
      waarom: `de investering komt in ${tvt} jaar terug, binnen de levensduur van ${levensduur} jaar, `
        + `maar de netto contante waarde is niet positief (${Math.round(ncw)} euro): bij de gekozen `
        + 'disconteringsvoet levert zij niets op',
    };
  }
  return {
    status: FINANCIEEL.WAARSCHIJNLIJK,
    waarom: `de terugverdientijd van ${tvt} jaar past binnen de levensduur van ${levensduur} jaar. `
      + 'Er is geen netto contante waarde berekend, dus is dit een gunstig signaal en nog geen oordeel',
  };
}

/* ==========================================================================
   DE FINANCIËLE AS
   --------------------------------------------------------------------------
   Zolang de prijsstaffel ontbreekt, is deze as voor elke oplossing hetzelfde.
   Zij staat er toch, en met twee VERSCHILLENDE lege waarden, omdat het
   verschil commercieel telt: GEEN_PRIJS is een blokkade bij Vibe Energy,
   GEEN_VERBRUIK is een blokkade bij de klant. De eerste lost de directie op,
   de tweede lost een jaarnota op.

   EN ZODRA ER VOOR DEZE OPLOSSING IS GEREKEND, geldt het oordeel hierboven.
   `rendement` is per OPLOSSINGSSLEUTEL en komt van de aanroeper die de
   businesscase heeft; deze module rekent niets uit. Staat er voor deze
   oplossing niets, dan verandert er niets — de twee lege standen blijven wat
   zij waren.
   ========================================================================== */
function financieleAs(regel, sig, prijzenBeschikbaar, rendement = null) {
  /* HET GEREKENDE OORDEEL GAAT VOOR, en wel vóór de verbruikspoort: wie een
     terugverdientijd heeft, heeft per definitie een verbruik gehad om haar uit
     te rekenen. Zou deze tak eronder staan, dan zou een doorgerekende
     oplossing nog steeds GEEN_VERBRUIK melden. */
  const gerekend = rendement?.[regel.sleutel] || null;
  if (gerekend) {
    const oordeel = financieelOordeel(gerekend);
    if (oordeel) return oordeel;
  }
  /* EEN JAARVERBRUIK VAN NUL IS GEEN VERBRUIK — en dat is met een toets
     gemeten en niet bedacht. `niveaus.valideer()` keurt een getal buiten zijn
     bandbreedte met opzet GOED en markeert het alleen (een logistiek centrum
     met 4 GWh bestaat), dus `0` komt als geldig gegeven binnen. Zou deze as
     alleen naar het BESTAAN van het signaal kijken, dan zou een opgave van
     nul kWh de as op GEEN_PRIJS zetten en daarmee beweren dat er een
     besparing te berekenen valt. Er is geen besparing op nul verbruik.
     Kwartierdata is een reeks en geen getal; daarvoor geldt deze grens niet. */
  const jaarverbruik = Number(sig.get('jaarverbruik')?.waarde);
  const heeftVerbruik = (Number.isFinite(jaarverbruik) && jaarverbruik > 0) || sig.has('kwartierdata');
  if (!heeftVerbruik) {
    return {
      status: FINANCIEEL.GEEN_VERBRUIK,
      waarom: 'zonder uw verbruik in de tijd bestaat er geen besparing om tegen een investering af te zetten',
    };
  }
  if (!prijzenBeschikbaar) {
    return {
      status: FINANCIEEL.GEEN_PRIJS,
      waarom: 'de prijsstaffel is nog niet vastgesteld; wij rekenen liever niet dan met een verzonnen bedrag',
    };
  }
  return { status: FINANCIEEL.ONBEKEND, waarom: 'nog niet doorgerekend voor deze oplossing' };
}

/* ==========================================================================
   DE URGENTIE-AS
   ========================================================================== */
function urgentieAs(regel, sig) {
  if (typeof regel.urgentie === 'function') {
    const u = regel.urgentie(sig);
    if (u && u.status) return u;
  }
  /* Een aangeleverd plan is zelf de urgentie: wie zegt te gaan uitbreiden of
     elektrificeren, heeft een moment in gedachten. */
  if (sig.get('uitbreidingsplannen')?.waarde === true) {
    return { status: URGENTIE.KANS, reden: 'u heeft uitbreidingsplannen; dit is het moment om het mee te nemen' };
  }
  if (sig.get('elektrificatie_wagenpark')?.waarde === true) {
    return { status: URGENTIE.KANS, reden: 'u wilt het wagenpark elektrificeren; de aansluiting bepaalt hoe snel dat kan' };
  }
  if (sig.get('netbeperking')?.waarde === true) {
    return { status: URGENTIE.KNELPUNT, reden: 'u loopt nu al tegen een netbeperking aan' };
  }

  /* ==========================================================================
     DE GEMETEN CONGESTIE, per RICHTING en per oplossing
     --------------------------------------------------------------------------
     DIT ONTBRAK VOLLEDIG. Deze as kende drie bronnen van urgentie, alle drie
     uit wat de BEZOEKER opgaf: uitbreidingsplannen, elektrificatie en een
     ervaren netbeperking. Wat de NETBEHEERDER meldt, kwam er niet in voor —
     terwijl dat de enige gemeten marktomstandigheid in dit dossier is. Alleen
     de regel `aansluiting` had een eigen urgentiefunctie; alle andere
     oplossingen vielen op GEEN, ook in een gebied waar afname op ROOD staat.

     EN NIET VOOR ELKE OPLOSSING DEZELFDE. Een eerste versie liet dit blok
     voor alle twaalf regels gelden, en gaf over Westblaak 100 Rotterdam
     twaalf keer KNELPUNT — ook voor een carport, een noodstroomvoorziening en
     een klimaatinstallatie. Een urgentie die voor alles geldt, rangschikt
     niets. `CONGESTIERICHTING` in regels.mjs zegt per oplossing WELKE richting
     haar raakt, met de grond erbij.

     WAAROM ONDER `netbeperking`: wie zegt er NU tegenaan te lopen, heeft een
     probleem vandaag. De kaart zegt iets over het GEBIED en niet over zijn
     aansluiting (§11). Een eigen melding is specifieker en mag niet door een
     gebiedsgegeven worden overschreven.
     ========================================================================== */
  const richtingen = CONGESTIERICHTING[regel.sleutel] || [];
  const raaktAfname = richtingen.includes('AFNAME');
  const raaktTerug = richtingen.includes('TERUGLEVERING');

  if (raaktAfname && raaktTerug && sig.get('congestie_beide_richtingen')) {
    return {
      status: URGENTIE.KNELPUNT,
      reden: 'de netbeheerder meldt in dit gebied een beperking op zowel afname als teruglevering',
    };
  }
  if (raaktAfname && sig.get('congestie_afname_beperkt')) {
    return {
      status: URGENTIE.KNELPUNT,
      reden: 'de netbeheerder meldt in dit gebied een beperking op afname; extra vermogen van het '
        + 'net is hier niet zonder meer beschikbaar',
    };
  }
  if (raaktTerug && sig.get('congestie_teruglevering_beperkt')) {
    return {
      status: URGENTIE.KNELPUNT,
      reden: 'de netbeheerder meldt in dit gebied een beperking op teruglevering; opwek kan hier '
        + 'niet zonder meer het net op',
    };
  }
  /* ONBEKEND alleen voor een oplossing die congestie ÜBERHAUPT raakt. Een
     noodstroomvoorziening hoort geen "stand niet vastgesteld" te dragen over
     een vraag die haar niet aangaat. */
  if (richtingen.length && sig.get('congestie_meerduidig_in_gebied')) {
    return {
      status: URGENTIE.ONBEKEND,
      reden: 'dit gebied valt onder meerdere congestiegebieden; met een adres is er één aan te wijzen',
    };
  }
  if (richtingen.length && sig.get('congestie_niet_vastgesteld')) {
    return {
      status: URGENTIE.ONBEKEND,
      reden: 'de congestiestand van dit gebied is niet vastgesteld; dat is geen uitspraak dat er '
        + 'ruimte is',
    };
  }
  /* `congestie_geen_beperking` valt met opzet dóór naar GEEN. Dat is niet
     hetzelfde als ONBEKEND: hier IS gemeten, en de uitkomst is dat er geen
     knelpunt is. De rangorde hoort dan op rendement te staan.
     Een oplossing die geen richting raakt, komt hier ook uit — terecht. */
  return { status: URGENTIE.GEEN, reden: null };
}

/* ==========================================================================
   DE BESLISBOOM
   ========================================================================== */
function klasseVoor({ uitgesloten, aangetoond, plausibel, collectiefAs, bewijs, heeftEnigSignaal }) {
  /* 1 · uitsluiting wint */
  if (uitgesloten.length) return KLASSE.NIET_RELEVANT;

  /* 2 · bewijs bepaalt of 'concreet' überhaupt kan */
  const magConcreet = aangetoond.length > 0 && DRAAGT_CONCREET.has(bewijs);

  /* 3 · het collectieve haalt een kans uit de individuele kolom */
  const isCollectief = collectiefAs === COLLECTIEF.GEDEELD || collectiefAs === COLLECTIEF.GEBIED;
  if ((magConcreet || plausibel.length) && isCollectief) return KLASSE.COLLECTIEF;

  if (magConcreet) return KLASSE.CONCREET;
  if (plausibel.length) return KLASSE.KANSRIJK;

  /* 4 · de regel is bekend, het gegeven dat hem aanzet niet.
     Dit is het verschil met ONVOLDOENDE: hier weten wij WAT wij missen. */
  if (heeftEnigSignaal) return KLASSE.AFHANKELIJK;
  return KLASSE.ONVOLDOENDE;
}

/** De tekst die de lezer ziet, opgebouwd uit de treffers. */
function waaromTekst({ klasse, uitgesloten, aangetoond, plausibel, regel }) {
  const zin = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  if (klasse === KLASSE.NIET_RELEVANT) {
    return `${zin(uitgesloten[0].waarom)}.`;
  }
  if (klasse === KLASSE.CONCREET || klasse === KLASSE.COLLECTIEF) {
    const kern = aangetoond.length ? aangetoond : plausibel;
    if (kern.length) return `${zin(kern.map((t) => t.waarom).join('; '))}.`;
  }
  if (klasse === KLASSE.KANSRIJK) {
    return `${zin(plausibel.map((t) => t.waarom).join('; '))}.`;
  }
  if (klasse === KLASSE.AFHANKELIJK) {
    return 'Wij weten welk gegeven hier de doorslag geeft en dat gegeven hebben wij niet: '
      + `${gegevenTekst(regel.nodig[0])}.`;
  }
  return 'Er is over dit object geen enkel gegeven dat deze oplossing aanwijst of uitsluit.';
}

/* ==========================================================================
   DE KANSENMATRIX
   ========================================================================== */

/**
 * @param {object} feiten  het feitenobject van de engine
 * @param {object} ctx     { vastgoedtype, rol, entiteit, collectief, intentie }
 * @param {object} opties  { prijzenBeschikbaar, rendement }
 *   `rendement` is per oplossingssleutel `{terugverdientijdJaar,
 *   nettoContanteWaarde, levensduurJaar}` — de uitkomst van een doorrekening
 *   die de AANROEPER heeft gemaakt. Deze module rekent niets.
 */
export function kansenmatrix(feiten, ctx = {}, opties = {}) {
  if (!feiten || typeof feiten !== 'object') {
    throw new TypeError('kansenmatrix() kreeg geen feitenobject; zonder feiten is er niets te beoordelen');
  }
  /* DE NIVEAU-2-GEGEVENS KOMEN HIER BINNEN EN NIET IN signalen.mjs. Zie de
     kop van `niveau2.mjs`: een import daar sluit een kring met
     kwalificatie.mjs. Dit bestand leest beide en is zelf door geen van beide
     nodig, dus hier komen de twee lijsten samen. */
  const sig = verzamelSignalen(feiten, ctx, niveau2signalen(feiten, ctx));
  const prijzenBeschikbaar = Boolean(opties.prijzenBeschikbaar);
  const rendement = opties.rendement && typeof opties.rendement === 'object' && !Array.isArray(opties.rendement)
    ? opties.rendement : null;

  const kansen = REGELS.map((regel) => {
    const uitgesloten = treffers(regel.sluitUit, sig);
    const aangetoond = treffers(regel.aantoont, sig);
    const plausibel = treffers(regel.wijstAan, sig);

    const tech = regel.technisch(sig);
    const coll = regel.collectief(sig, ctx);
    const fin = financieleAs(regel, sig, prijzenBeschikbaar, rendement);
    const urg = urgentieAs(regel, sig);

    const bewijs = besteBewijs([...aangetoond, ...plausibel, ...uitgesloten]);

    /* Welke van de benodigde gegevens hebben wij al? Dit is de teller van de
       datavolledigheid.

       HIER STOND `sig.has(`${regel.sleutel}_gegeven_${i}`)`, EN DIE NAAM
       BESTOND NERGENS. Repobreed kwam hij op precies één regel voor: deze. De
       teller stond daardoor voor elke oplossing van elk dossier op nul, en
       de as las als leeg terwijl §11 en §41 haar als EIGEN as eisen. De
       koppeling staat nu waar zij hoort — bij het gegeven, in
       `SIGNAAL_VOOR_GEGEVEN` in regels.mjs — en `keurRegels()` weigert een
       vervolggegeven dat daar niet in staat. */
    const heeft = gegevensAanwezig(regel, sig);

    /* De commerciële as volgt uit dezelfde treffers als de klasse, maar is
       een EIGEN as: hij zegt iets over het gesprek, niet over het document. */
    let commercieel = COMMERCIEEL.ONBEKEND;
    if (uitgesloten.length) commercieel = COMMERCIEEL.GEEN;
    else if (aangetoond.length && DRAAGT_CONCREET.has(bewijs)) commercieel = COMMERCIEEL.AANGETOOND;
    else if (plausibel.length || aangetoond.length) commercieel = COMMERCIEEL.PLAUSIBEL;
    else if (sig.size > 0) commercieel = COMMERCIEEL.AFHANKELIJK;

    const klasse = klasseVoor({
      uitgesloten, aangetoond, plausibel,
      collectiefAs: coll.status, bewijs, heeftEnigSignaal: sig.size > 0,
    });

    return kans({
      sleutel: regel.sleutel, naam: regel.naam,
      commercieel,
      technisch: tech.status,
      financieel: fin.status,
      bewijs,
      data: datavolledigheid(heeft, regel.nodig.length),
      vervolggegevens: regel.nodig,
      urgentie: urg.status, urgentieReden: urg.reden,
      collectief: coll.status,
      klasse,
      waarom: waaromTekst({ klasse, uitgesloten, aangetoond, plausibel, regel }),
      signalen: [...aangetoond, ...plausibel].map((t) => ({
        tekst: t.signaal.tekst, herkomst: t.herkomst, bron: t.signaal.bron,
      })),
      uitsluitingen: uitgesloten.map((t) => t.waarom),
    });
  });

  return {
    kansen: sorteer(kansen),
    signalen: [...sig.values()],
    /* De tellingen, zodat een vergelijking met een vorige ronde geen
       hertelling vraagt. */
    telling: tel(kansen),
  };
}

/** Sorteert op klasse, en binnen een klasse op bewijskracht. */
export function sorteer(kansen) {
  return [...kansen].sort((a, b) => {
    const v = KLASSEVOLGORDE.indexOf(a.klasse) - KLASSEVOLGORDE.indexOf(b.klasse);
    if (v !== 0) return v;
    const bw = bewijskracht(b.bewijs) - bewijskracht(a.bewijs);
    if (bw !== 0) return bw;
    return a.naam.localeCompare(b.naam, 'nl');
  });
}

export function tel(kansen) {
  /* ==========================================================================
     ALLE ZES ASSEN WORDEN GETELD, en niet alleen twee.
     --------------------------------------------------------------------------
     Hier stonden `perKlasse` en `perCommercieel`. De andere assen bestonden
     wél per kans — `kans()` valideert ze alle zeven — maar werden nergens
     geteld, en daarmee waren zij buiten de kansenmatrix onzichtbaar.

     GEMETEN GEVOLG: §11 eist zes GESCHEIDEN assen in de commerciële
     kwalificatie, en de lead (`api/rapport/leadmapping.js`) kon er maar twee
     uit de telling halen. De andere vier stonden op ONBEKEND met de reden
     "de kansenmodule draagt geen telling 'perTechnisch'" — een eerlijke
     melding over een gat dat hier zat.

     ER KOMT GEEN SAMENGESTELDE WAARDE BIJ. Elke as houdt haar eigen
     verdeling; er wordt niet gewogen, niet gemiddeld en niet gesorteerd. De
     kop van dit bestand legt uit waarom: een gewogen optelling zou dezelfde
     tabel opleveren en een getal suggereren dat er niet is.
     ======================================================================== */
  const leeg = () => ({});
  const uit = {
    totaal: kansen.length,
    perKlasse: leeg(),
    perCommercieel: leeg(),
    perTechnisch: leeg(),
    perFinancieel: leeg(),
    perUrgentie: leeg(),
    perCollectief: leeg(),
    perBewijs: leeg(),
  };
  for (const k of kansen) {
    uit.perKlasse[k.klasse] = (uit.perKlasse[k.klasse] || 0) + 1;
    uit.perCommercieel[k.commercieel] = (uit.perCommercieel[k.commercieel] || 0) + 1;
    uit.perTechnisch[k.technisch] = (uit.perTechnisch[k.technisch] || 0) + 1;
    uit.perFinancieel[k.financieel] = (uit.perFinancieel[k.financieel] || 0) + 1;
    uit.perUrgentie[k.urgentie] = (uit.perUrgentie[k.urgentie] || 0) + 1;
    uit.perCollectief[k.collectief] = (uit.perCollectief[k.collectief] || 0) + 1;
    uit.perBewijs[k.bewijs] = (uit.perBewijs[k.bewijs] || 0) + 1;
  }
  /* DE REDENEN BIJ URGENTIE REIZEN MEE. Een urgentieniveau zonder reden is een
     verkooptruc — dat staat zo bij de as zelf — en een TELLING per
     urgentieniveau zou die reden kwijtraken. Daarom staat hij erbij, per
     niveau, ontdubbeld. */
  uit.urgentieredenen = [...new Set(
    kansen.filter((k) => k.urgentieReden).map((k) => `${k.urgentie}: ${k.urgentieReden}`),
  )];
  return uit;
}

export { KLASSE, KLASSEVOLGORDE, COMMERCIEEL, TECHNISCH, FINANCIEEL, BEWIJS, URGENTIE, COLLECTIEF };
