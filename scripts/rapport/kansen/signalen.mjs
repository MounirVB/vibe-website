/* ============================================================================
   OPPORTUNITY INTELLIGENCE — DE SIGNAALBIBLIOTHEEK
   ----------------------------------------------------------------------------
   Een SIGNAAL is één waarneembaar gegeven dat iets zegt over een mogelijke
   energiekans. Niet een conclusie, niet een aanbeveling: een gegeven, met de
   herkomst erbij.

   WAAROM SIGNALEN EN NIET DIRECT OORDELEN.
   `oplossingen.mjs` leidt vandaag per oplossing rechtstreeks een oordeel af
   uit de feiten. Dat werkt, maar het maakt twee dingen onmogelijk. Ten eerste
   kun je niet zien WELK gegeven een oordeel droeg — de redenering zit in de
   functie. Ten tweede kan hetzelfde gegeven niet aan meerdere oplossingen
   bijdragen zonder dat de logica wordt gekopieerd, en gekopieerde logica
   loopt uiteen.

   DE HERKOMSTKLASSE BEPAALT WAT EEN SIGNAAL MAG DRAGEN.
   Dat is de belangrijkste regel van dit bestand. Een sectorhypothese —
   "logistiek heeft doorgaans een wagenpark" — is bruikbaar om een gesprek te
   openen en volstrekt ontoereikend om een concrete kans op te bouwen. De
   poort daarvoor staat in `matrix.mjs` en leunt op het veld `herkomst` dat
   hier gezet wordt.

   WAT HIER NIET IN ZIT.
   Geen enkel signaal wordt verzonnen uit een gemiddelde. Als de BAG geen
   oppervlakte geeft, is er geen oppervlaktesignaal — en niet een signaal met
   een landelijk gemiddelde erin.
   ========================================================================== */
import { STATUS } from '../bronnen.mjs';
import { BEWIJS } from './assen.mjs';

/* ==========================================================================
   DE DRIE FAMILIES
   ========================================================================== */
export const FAMILIE = {
  VASTGOED: 'VASTGOED',
  GEBIED: 'GEBIED',
  COMMERCIEEL: 'COMMERCIEEL',
};

/**
 * Eén signaal.
 *
 * `waarde` mag alles zijn — een getal, een tekst, een lijst — maar `tekst` is
 * wat een lezer te zien krijgt, en die moet zonder context te begrijpen zijn.
 * "1.741 m² vloeroppervlak" en niet "oppervlakte: 1741".
 */
export function signaal({ sleutel, familie, waarde, tekst, herkomst, bron = null, bron_url = null }) {
  if (!Object.hasOwn(FAMILIE, familie)) {
    throw new TypeError(`signaal(${sleutel}): '${familie}' is geen familie`);
  }
  if (!Object.hasOwn(BEWIJS, herkomst)) {
    throw new TypeError(`signaal(${sleutel}): '${herkomst}' is geen herkomstklasse`);
  }
  if (!tekst) throw new TypeError(`signaal(${sleutel}): zonder leesbare tekst is een signaal onbruikbaar`);
  /* EEN GEMETEN SIGNAAL ZONDER BRON BESTAAT NIET. Zonder deze regel kan een
     afleiding zich als meting voordoen door alleen het veld te zetten. */
  if (herkomst === BEWIJS.GEMETEN && !bron) {
    throw new TypeError(`signaal(${sleutel}): herkomst GEMETEN zonder bron`);
  }
  return Object.freeze({ sleutel, familie, waarde, tekst, herkomst, bron, bron_url });
}

const nf = (n, d = 0) => new Intl.NumberFormat('nl-NL', {
  minimumFractionDigits: d, maximumFractionDigits: d,
}).format(n);

const gemeten = (f) => (f && f.status === STATUS.GEMETEN ? f : null);

/* ==========================================================================
   1 · VASTGOEDSIGNALEN
   ========================================================================== */
function vastgoedsignalen(feiten, ctx) {
  const uit = [];
  const vbo = gemeten(feiten.verblijfsobject);
  const pand = gemeten(feiten.pand);
  const dak = gemeten(feiten.dak);
  const type = ctx?.vastgoedtype || feiten?._aanvraag?.vastgoedtype || null;

  if (type) {
    uit.push(signaal({
      sleutel: 'vastgoedtype', familie: FAMILIE.VASTGOED, waarde: type,
      tekst: `u vraagt dit aan voor een ${type}`,
      herkomst: BEWIJS.AANGELEVERD,
    }));
  }

  const doel = vbo?.waarde?.gebruiksdoel ?? pand?.waarde?.gebruiksdoel ?? null;
  if (doel) {
    uit.push(signaal({
      sleutel: 'gebruiksdoel', familie: FAMILIE.VASTGOED, waarde: doel,
      tekst: `de Basisregistratie noteert ${doel}`,
      herkomst: BEWIJS.GEMETEN, bron: 'Basisregistratie Adressen en Gebouwen (BAG)',
      bron_url: vbo?.bron_url || pand?.bron_url || null,
    }));
  }

  const bouwjaar = pand?.waarde?.bouwjaar ?? vbo?.waarde?.bouwjaar ?? null;
  if (bouwjaar) {
    uit.push(signaal({
      sleutel: 'bouwjaar', familie: FAMILIE.VASTGOED, waarde: bouwjaar,
      tekst: `bouwjaar ${bouwjaar}`,
      herkomst: BEWIJS.GEMETEN, bron: 'Basisregistratie Adressen en Gebouwen (BAG)',
    }));
  }

  const opp = vbo?.waarde?.oppervlakte_m2 ?? pand?.waarde?.oppervlakte_min ?? null;
  if (opp) {
    uit.push(signaal({
      sleutel: 'vloeroppervlak', familie: FAMILIE.VASTGOED, waarde: opp,
      tekst: `${nf(opp)} m² vloeroppervlak`,
      herkomst: BEWIJS.GEMETEN, bron: 'Basisregistratie Adressen en Gebouwen (BAG)',
    }));
  }

  const aantalVbo = pand?.waarde?.aantal_verblijfsobjecten ?? null;
  if (aantalVbo != null) {
    uit.push(signaal({
      sleutel: 'aantal_verblijfsobjecten', familie: FAMILIE.VASTGOED, waarde: aantalVbo,
      tekst: aantalVbo === 1
        ? 'dit pand telt één verblijfsobject'
        : `dit pand telt ${nf(aantalVbo)} verblijfsobjecten`,
      herkomst: BEWIJS.GEMETEN, bron: 'Basisregistratie Adressen en Gebouwen (BAG)',
    }));
  }

  if (dak) {
    const w = dak.waarde;
    const totaal = w.opp_dak_totaal_m2;
    /* HET DAKSIGNAAL VOLGT DE TOEREKENING. Mag het dak niet aan deze aanvraag
       worden toegeschreven, dan is er geen daksignaal voor DEZE aanvrager —
       wel een gebouwsignaal. Dat onderscheid is precies wat A1.7 afdwingt. */
    const mag = feiten.toerekening ? feiten.toerekening.dak.magToerekenen : true;
    if (totaal > 0) {
      uit.push(signaal({
        sleutel: mag ? 'dakoppervlak' : 'dakoppervlak_gebouw',
        familie: FAMILIE.VASTGOED, waarde: totaal,
        tekst: mag
          ? `${nf(Math.round(totaal))} m² dakoppervlak`
          : `${nf(Math.round(totaal))} m² dakoppervlak op het GEBOUW, niet toe te rekenen aan dit object`,
        herkomst: BEWIJS.GEMETEN, bron: '3DBAG', bron_url: dak.bron_url || null,
      }));
    }
    if (w.opp_dak_plat_m2 > 0 && w.opp_dak_schuin_m2 >= 0) {
      const aandeelPlat = w.opp_dak_plat_m2 / (w.opp_dak_plat_m2 + w.opp_dak_schuin_m2);
      uit.push(signaal({
        sleutel: 'dakvorm', familie: FAMILIE.VASTGOED,
        waarde: { plat: w.opp_dak_plat_m2, schuin: w.opp_dak_schuin_m2, aandeel_plat: aandeelPlat },
        tekst: aandeelPlat >= 0.6
          ? `overwegend plat dak (${Math.round(aandeelPlat * 100)} %)`
          : `overwegend schuin dak (${Math.round((1 - aandeelPlat) * 100)} %)`,
        herkomst: BEWIJS.GEMETEN, bron: '3DBAG',
      }));
    }
    if (w.hoogte_boven_maaiveld_m) {
      uit.push(signaal({
        sleutel: 'gebouwhoogte', familie: FAMILIE.VASTGOED, waarde: w.hoogte_boven_maaiveld_m,
        tekst: `${nf(w.hoogte_boven_maaiveld_m, 1)} m hoog`,
        herkomst: BEWIJS.GEMETEN, bron: '3DBAG',
      }));
    }
    if (w.opp_grondvlak_m2 && opp) {
      /* TERREINOPPERVLAK IS NIET GEMETEN. De 3DBAG geeft het grondvlak van het
         PAND, niet van het perceel. Het verschil tussen perceel en grondvlak
         is waar een carport of een laadplein komt, en dat verschil kennen wij
         niet. Hier staat daarom geen terreinsignaal — ook niet afgeleid. */
    }
  }

  /* HET ENERGIELABEL ONTBREEKT OP LICENTIE, niet uit vergeetachtigheid. Dat
     is zelf een signaal: het vertelt de leesmodule dat zij niet moet doen
     alsof zij het niet nodig had. */
  const labelWeigering = (feiten._geweigerd || []).find(
    (g) => /label/i.test(g.veld || '') || /ep-online/i.test(g.bron || '')
  );
  if (labelWeigering) {
    uit.push(signaal({
      sleutel: 'energielabel_geweigerd', familie: FAMILIE.VASTGOED, waarde: null,
      tekst: 'het energielabel is niet opgehaald omdat het gebruiksrecht ontbreekt',
      herkomst: BEWIJS.GEEN,
    }));
  }

  return uit;
}

/* ==========================================================================
   2 · GEBIEDSSIGNALEN
   ========================================================================== */
function gebiedssignalen(feiten) {
  const uit = [];
  const nb = gemeten(feiten.netbeheerder);
  if (nb?.waarde?.netbeheerder) {
    uit.push(signaal({
      sleutel: 'netbeheerder', familie: FAMILIE.GEBIED, waarde: nb.waarde.netbeheerder,
      tekst: nb.waarde.zekerheid === 'EENDUIDIG'
        ? `${nb.waarde.netbeheerder} beheert het net in deze gemeente`
        : `${nb.waarde.netbeheerder} beheert ${nb.waarde.aandeel_grootste} % van deze gemeente`,
      herkomst: BEWIJS.GEMETEN, bron: 'netbeheerderregister (eigen afgeleide uit mijnaansluiting open data)',
    }));
  }

  /* ==========================================================================
     CONGESTIE ALS COMMERCIEEL SIGNAAL
     --------------------------------------------------------------------------
     DIT ONTBRAK, en het was het grootste gat in deze laag. Er stond precies
     één congestiesignaal: `congestie_geweigerd`, dat afgaat bij
     `status === GEWEIGERD`. Sinds de Capaciteitskaart is vrijgegeven komt die
     status er niet meer uit, dus dat signaal vuurde nooit meer — en er was
     GEEN signaal voor een gemeten status. De kansenmatrix kon congestie dus
     niet gebruiken, terwijl het de sterkste commerciële aanleiding is die dit
     dossier heeft.

     VIER SIGNALEN EN NIET ÉÉN, en de reden is de bron zelf. Afname en
     teruglevering zijn twee verschillende vragen, en het middenspanningsnet
     van de regionale netbeheerder en het hoogspanningsnet van TenneT zijn twee
     verschillende netten. §13 van de opdracht verbiedt ze samen te voegen, en
     commercieel zijn het ook echt verschillende gesprekken:

       afname beperkt        -> uitbreiden kan niet; peakshaving, batterij, EMS
                                en slim laden maken ruimte binnen wat er is
       teruglevering beperkt -> opwek kan niet weg; opslag, eigen verbruik
                                verschuiven, flexibiliteit
       beide beperkt         -> de zwaarste aanleiding, en de enige waarin een
                                collectieve oplossing vaak de enige weg is
       geen beperking        -> OOK een signaal: dan is er geen knelpunt om op
                                te sturen en hoort de rangorde op rendement te
                                staan en niet op urgentie

     WAT HIER MET OPZET NIET GEBEURT: een uitspraak over de AANSLUITING van de
     lezer. §11 verbiedt dat, en de tekst zegt daarom "in dit gebied". Ook geen
     MW-getal in de signaaltekst: dat is een bronwaarde en hoort in het
     document, waar de bronvermelding en de meetdatum erbij staan.
     ========================================================================== */
  const cong = feiten.congestie;
  if (cong && cong.status === STATUS.GEMETEN && cong.waarde?.per_richting) {
    const kleurVan = (richting) => {
      const r = cong.waarde.per_richting[richting];
      const vlakken = r?.netvlakken || [];
      /* ROOD op ÉÉN netvlak is beperkend: wie op het hoogspanningsnet niet
         door kan, heeft er niets aan dat het middenspanningsnet ruimte heeft. */
      const kleuren = vlakken.map((v) => v.status?.kleur).filter(Boolean);
      if (!kleuren.length) return null;
      if (kleuren.includes('ROOD')) return 'ROOD';
      if (kleuren.includes('ORANJE')) return 'ORANJE';
      if (kleuren.includes('GEEL')) return 'GEEL';
      return kleuren.includes('TRANSPARANT') ? 'TRANSPARANT' : kleuren[0];
    };
    const beperkt = (k) => k === 'ROOD' || k === 'ORANJE' || k === 'GEEL';
    const afname = kleurVan('AFNAME');
    const teruglevering = kleurVan('TERUGLEVERING');
    const BRON = cong.bron || 'Capaciteitskaart elektriciteitsnet, Netbeheer Nederland';

    if (beperkt(afname)) {
      uit.push(signaal({
        sleutel: 'congestie_afname_beperkt', familie: FAMILIE.GEBIED, waarde: afname,
        tekst: 'de netbeheerder meldt voor dit gebied een beperking op AFNAME: '
          + 'extra vermogen van het net is hier niet zonder meer beschikbaar',
        herkomst: BEWIJS.GEMETEN, bron: BRON,
      }));
    }
    if (beperkt(teruglevering)) {
      uit.push(signaal({
        sleutel: 'congestie_teruglevering_beperkt', familie: FAMILIE.GEBIED, waarde: teruglevering,
        tekst: 'de netbeheerder meldt voor dit gebied een beperking op TERUGLEVERING: '
          + 'opwek kan hier niet zonder meer het net op',
        herkomst: BEWIJS.GEMETEN, bron: BRON,
      }));
    }
    if (beperkt(afname) && beperkt(teruglevering)) {
      uit.push(signaal({
        sleutel: 'congestie_beide_richtingen', familie: FAMILIE.GEBIED,
        waarde: { afname, teruglevering },
        tekst: 'in dit gebied is zowel afname als teruglevering beperkt',
        herkomst: BEWIJS.GEMETEN, bron: BRON,
      }));
    }
    if (afname && teruglevering && !beperkt(afname) && !beperkt(teruglevering)) {
      /* DE LEGE UITKOMST IS EEN UITKOMST. Zonder dit signaal is "geen
         congestie gemeten" niet te onderscheiden van "niet gekeken", en dan
         kan de urgentie-as het verschil niet maken. */
      uit.push(signaal({
        sleutel: 'congestie_geen_beperking', familie: FAMILIE.GEBIED,
        waarde: { afname, teruglevering },
        tekst: 'de netbeheerder meldt voor dit gebied geen beperking op afname en geen op teruglevering',
        herkomst: BEWIJS.GEMETEN, bron: BRON,
      }));
    }
  }

  /* EEN GEBIEDSRAPPORTAGE KRIJGT DE MEERDUIDIGE VORM: een lijst gebieden
     zonder `per_richting`. Dan is er met opzet GEEN status, en dat is zelf een
     signaal — het zegt dat er een adres nodig is. */
  if (cong && cong.status === STATUS.GEMETEN && !cong.waarde?.per_richting
      && Array.isArray(cong.waarde?.gebieden)) {
    uit.push(signaal({
      sleutel: 'congestie_meerduidig_in_gebied', familie: FAMILIE.GEBIED,
      waarde: cong.waarde.gebieden.length,
      tekst: `dit gebied valt onder ${cong.waarde.gebieden.length} congestiegebieden, `
        + 'die onderling kunnen verschillen; met een adres is er één aan te wijzen',
      herkomst: BEWIJS.GEMETEN,
      bron: cong.bron || 'Capaciteitskaart elektriciteitsnet, Netbeheer Nederland',
    }));
  }

  /* EN DE ONBEKENDE STAND. Geen voorraad opgehaald, of een postcode die niet
     in de bron staat: dan is er niets gemeten en dat mag niet als "geen
     congestie" lezen. */
  if (cong && (cong.status === STATUS.ONBEKEND || cong.status === STATUS.FOUT)) {
    uit.push(signaal({
      sleutel: 'congestie_niet_vastgesteld', familie: FAMILIE.GEBIED, waarde: null,
      tekst: 'de congestiegegevens voor dit gebied zijn niet vastgesteld; dit is GEEN uitspraak '
        + 'dat er geen beperking is',
      herkomst: BEWIJS.GEEN,
    }));
  }

  /* CONGESTIE IS GEWEIGERD OP LICENTIE. Ook dat is een signaal: het zegt dat
     de belangrijkste gebiedsvraag onbeantwoord is, en dat hoort door te
     werken in de urgentie-as in plaats van stil te verdwijnen.

     DEZE TAK BLIJFT STAAN, en met opzet. `capaciteitskaart()` in bronnen.mjs
     geeft nog steeds GEWEIGERD — dat is de PUBLIEKE poort, die de SEO-keten
     leest. Zou de klantrapportweg ooit terugvallen op die functie, dan hoort
     dit signaal er weer te zijn in plaats van stil te verdwijnen. */
  if (feiten.congestie && feiten.congestie.status === STATUS.GEWEIGERD) {
    uit.push(signaal({
      sleutel: 'congestie_geweigerd', familie: FAMILIE.GEBIED, waarde: null,
      /* NIET "de congestiestatus is ..." — de licentiepoort zoekt op dat
         patroon om te voorkomen dat er een congestiewaarde in een
         klantdocument komt. Hier lekt niets, maar een poort die op een
         onschuldige zin vuurt, wordt uitgezet, en een uitgezette poort vindt
         de volgende keer het echte lek niet. Liever de zin aanpassen. */
      tekst: 'wij hebben de actuele congestiegegevens niet opgehaald omdat het gebruiksrecht ontbreekt',
      herkomst: BEWIJS.GEEN,
    }));
  }

  const vest = gemeten(feiten.vestigingen);
  if (vest?.waarde?.vestigingen) {
    uit.push(signaal({
      sleutel: 'bedrijvendichtheid', familie: FAMILIE.GEBIED, waarde: vest.waarde.vestigingen,
      tekst: `${nf(vest.waarde.vestigingen)} vestigingen in deze gemeente`,
      herkomst: BEWIJS.GEMETEN, bron: 'CBS',
    }));
  }

  const bt = gemeten(feiten.bedrijfstakken);
  if (bt?.waarde) {
    const top = Object.entries(bt.waarde)
      .filter(([k, v]) => typeof v === 'number' && k !== 'periode')
      .sort((a, b) => b[1] - a[1])[0];
    if (top) {
      uit.push(signaal({
        sleutel: 'grootste_bedrijfstak', familie: FAMILIE.GEBIED, waarde: top[0],
        tekst: `${top[0]} is hier de grootste bedrijfstak`,
        herkomst: BEWIJS.GEMETEN, bron: 'CBS',
      }));
    }
  }

  const proj = feiten.projecten;
  if (Array.isArray(proj?.waarde) && proj.waarde.length) {
    uit.push(signaal({
      sleutel: 'eigen_projecten_nabij', familie: FAMILIE.GEBIED, waarde: proj.waarde.length,
      tekst: `Vibe Energy heeft ${proj.waarde.length} project(en) in deze omgeving opgeleverd`,
      herkomst: BEWIJS.GEMETEN, bron: 'eigen projectregister',
    }));
  }

  return uit;
}

/* ==========================================================================
   3 · COMMERCIËLE SIGNALEN — uit de optionele kwalificatie
   --------------------------------------------------------------------------
   Deze komen NOOIT uit een register. Zij komen uit wat de aanvrager zelf
   heeft geantwoord op de optionele vragen, en dragen daarom zonder
   uitzondering `AANGELEVERD`. Dat is geen mindere klasse: wat een ondernemer
   over zijn eigen plannen zegt, is beter bewijs dan welke afleiding ook.
   Het is alleen een ANDERE klasse, en dat moet zichtbaar blijven.
   ========================================================================== */

/** De sleutels die de kwalificatielaag mag aanleveren, met hun betekenis. */
export const KWALIFICATIEVELDEN = {
  heeft_zonnepanelen: 'er liggen al zonnepanelen',
  netbeperking: 'er zijn beperkingen vanuit het elektriciteitsnet',
  uitbreidingsplannen: 'er zijn uitbreidingsplannen',
  elektrificatie_wagenpark: 'het wagenpark wordt geëlektrificeerd',
  energiekosten_verlagen: 'de energiekosten moeten omlaag',
  meer_eigen_opwek: 'er moet meer eigen opgewekte stroom gebruikt worden',
  minder_netafhankelijk: 'de afhankelijkheid van het net moet omlaag',
  collectief_onderzoeken: 'collectieve mogelijkheden mogen onderzocht worden',
  continuiteit_belangrijk: 'bedrijfscontinuïteit is een doelstelling',
};

function commerciëlesignalen(feiten) {
  const uit = [];
  const k = feiten._kwalificatie || feiten._aanvraag?.kwalificatie || null;
  if (!k || typeof k !== 'object') return uit;

  for (const [veld, betekenis] of Object.entries(KWALIFICATIEVELDEN)) {
    const antwoord = k[veld];
    /* Alleen een EXPLICIET antwoord telt. `undefined` betekent overgeslagen,
       en overgeslagen is iets anders dan 'nee'. */
    if (antwoord !== true && antwoord !== false) continue;
    uit.push(signaal({
      sleutel: veld, familie: FAMILIE.COMMERCIEEL, waarde: antwoord,
      tekst: antwoord ? `u gaf aan: ${betekenis}` : `u gaf aan dat dit niet speelt: ${betekenis}`,
      herkomst: BEWIJS.AANGELEVERD,
    }));
  }

  const doel = feiten._aanvraag?.doelstelling;
  if (typeof doel === 'string' && doel.trim()) {
    uit.push(signaal({
      sleutel: 'doelstelling', familie: FAMILIE.COMMERCIEEL, waarde: doel.trim(),
      tekst: 'u heeft zelf omschreven waar het u om gaat',
      herkomst: BEWIJS.AANGELEVERD,
    }));
  }
  return uit;
}

/* ==========================================================================
   SECTORHYPOTHESEN — apart, en met opzet zwak
   --------------------------------------------------------------------------
   §7: "Gebruik sectorindicatoren uitsluitend als hypothese. Een
   sectorclassificatie bewijst geen individuele energiebehoefte."
   Daarom staan zij in een eigen functie, dragen zij SECTORHYPOTHESE, en
   weigert `matrix.mjs` er een concrete kans op te bouwen.
   ========================================================================== */
const SECTORVERWACHTING = {
  'industriefunctie': [
    ['proceswarmte_waarschijnlijk', 'bij een industriefunctie is er doorgaans een warmtevraag in het proces'],
    ['continuiteit_waarschijnlijk', 'een productieproces is doorgaans gevoelig voor uitval'],
  ],
  'logiesfunctie': [
    ['continubedrijf_waarschijnlijk', 'een logiesfunctie draait doorgaans dag en nacht'],
  ],
  'winkelfunctie': [
    ['koeling_waarschijnlijk', 'bij een winkelfunctie is er vaak koeling'],
    ['bezoekersstroom_waarschijnlijk', 'een winkelfunctie trekt bezoekers, en bezoekers parkeren'],
  ],
  'kantoorfunctie': [
    ['wagenpark_waarschijnlijk', 'bij een kantoorfunctie staan er doorgaans auto’s van personeel'],
    ['daggebruik_waarschijnlijk', 'een kantoor gebruikt stroom overdag, wanneer de zon schijnt'],
  ],
  'onderwijsfunctie': [
    ['daggebruik_waarschijnlijk', 'onderwijs gebruikt stroom overdag'],
    ['zomerleegstand_waarschijnlijk', 'in de zomervakantie is het verbruik laag terwijl de opbrengst hoog is'],
  ],
  'bijeenkomstfunctie': [
    ['piekgebruik_waarschijnlijk', 'een bijeenkomstfunctie heeft doorgaans pieken in plaats van een vlak verbruik'],
  ],
  'gezondheidszorgfunctie': [
    ['continuiteit_waarschijnlijk', 'in de zorg is uitval doorgaans onaanvaardbaar'],
  ],
  'sportfunctie': [
    ['warmtevraag_waarschijnlijk', 'een sportfunctie heeft doorgaans een warmwatervraag'],
  ],
};

function sectorhypothesen(feiten, ctx) {
  const vbo = gemeten(feiten.verblijfsobject);
  const pand = gemeten(feiten.pand);
  const doel = String(vbo?.waarde?.gebruiksdoel ?? pand?.waarde?.gebruiksdoel ?? '');
  const uit = [];
  for (const [functie, verwachtingen] of Object.entries(SECTORVERWACHTING)) {
    if (!doel.includes(functie)) continue;
    for (const [sleutel, tekst] of verwachtingen) {
      uit.push(signaal({
        sleutel, familie: FAMILIE.VASTGOED, waarde: functie,
        tekst, herkomst: BEWIJS.SECTORHYPOTHESE,
      }));
    }
  }
  return uit;
}

/* ==========================================================================
   DE TERREINSIGNALEN — DE GEBIEDSKANSEN VAN BEDRIJVENTERREINEN (G-87978fa9)
   --------------------------------------------------------------------------
   De gebiedskansen van bedrijventerreinen en deze objectkansen waren twee
   registers zonder verbinding. `engine.mjs` zet het terreinfeit nu onder
   `feiten.bedrijventerreinkansen`; deze functie maakt er signalen van, zodat de
   regels in `regels.mjs` ze bij naam kunnen vragen — dezelfde weg als elk ander
   gebiedssignaal, geen tweede mechaniek.

   DE FEITSLEUTEL STAAT HIER ALS TEKENREEKS EN NIET ALS IMPORT. `engine.mjs`
   leest `modules.mjs`, en `modules.mjs` leest deze kansenlaag; een import van
   de engine hierheen is dus een kring. Dezelfde reden als bij de extra
   signalen van niveau 2, en de naam staat in `engine.mjs` als `TERREINKANSEN`
   geëxporteerd zodat een toets de twee naast elkaar kan leggen.

   DRIE SOORTEN SIGNAAL, en de derde is er met opzet:

     terrein_parkmanagement        minstens één terrein in deze gemeente draagt
                                   PARK_MGT = JA. Dit is het signaal dat de
                                   objectregel `collectief` als VERVOLGGEGEVEN
                                   `parkmanagement` nodig had; dat stond op "dit
                                   gegeven hebben wij nooit".
     terreinkans_<sleutel>         één signaal per kansregel die in deze
                                   gemeente op minstens één terrein geldt.
     terreinkansen_niet_gemeten    er is geen terreinstand. Zonder dit signaal
                                   is "geen kans" niet te onderscheiden van
                                   "niet gekeken".

   DE WAARDE DRAAGT ALTIJD DE TELLING, en de tekst noemt haar. "op 1 van de 11
   bedrijventerreinen in deze gemeente" is een ander getal dan "in deze
   gemeente", en het verschil is precies wat de kans bruikbaar maakt.
   ========================================================================== */
export const TERREINKANSEN_FEIT = 'bedrijventerreinkansen';

function terreinsignalen(feiten) {
  const uit = [];
  const f = feiten[TERREINKANSEN_FEIT];
  if (!f) return uit;

  if (f.status !== STATUS.GEMETEN || !f.waarde) {
    uit.push(signaal({
      sleutel: 'terreinkansen_niet_gemeten', familie: FAMILIE.GEBIED, waarde: null,
      tekst: 'de bedrijventerreinen van dit gebied zijn niet vastgesteld; dit is GEEN uitspraak '
        + 'dat er geen terrein ligt of dat er geen collectieve kans is',
      herkomst: BEWIJS.GEEN,
    }));
    return uit;
  }

  const w = f.waarde;
  const BRON = f.bron || 'IBIS Bedrijventerreinen (Interprovinciaal Overleg)';
  const noemer = Number(w.terreinen) || 0;
  const pm = w.parkmanagement || {};

  if (Number(pm.ja) > 0) {
    uit.push(signaal({
      sleutel: 'terrein_parkmanagement', familie: FAMILIE.GEBIED,
      waarde: { terreinen_met_parkmanagement: Number(pm.ja), terreinen: noemer },
      tekst: `op ${pm.ja} van de ${noemer} bedrijventerreinen in deze gemeente is al een `
        + 'ondernemersvereniging of parkmanagement geregistreerd; dat is de organisatievorm '
        + 'waar een collectief project aan gehangen kan worden',
      herkomst: BEWIJS.GEMETEN, bron: BRON, bron_url: f.bron_url || null,
    }));
  }

  for (const k of w.kansen || []) {
    uit.push(signaal({
      sleutel: `terreinkans_${k.sleutel}`, familie: FAMILIE.GEBIED,
      waarde: { terreinen: Number(k.terreinen) || 0, terreinen_totaal: noemer, oplossingen: k.oplossingen },
      tekst: `op ${k.terreinen} van de ${noemer} bedrijventerreinen in deze gemeente: ${k.wat}`,
      herkomst: BEWIJS.GEMETEN, bron: BRON, bron_url: f.bron_url || null,
    }));
  }

  return uit;
}

/* ==========================================================================
   DE VERZAMELING
   ========================================================================== */

/**
 * Alle signalen voor deze aanvraag, als een `Map` op sleutel.
 *
 * Een Map en geen lijst: de regels in `regels.mjs` vragen om een signaal bij
 * naam, en dan is zoeken in een lijst van dertig elementen per regel per
 * oplossing zonde. De volgorde van toevoegen blijft behouden.
 *
 * @param {object} feiten
 * @param {object} ctx
 * @param {Array} extra  signalen van buiten deze module, met dezelfde vorm.
 *   WAAROM DIT EEN PARAMETER IS EN GEEN IMPORT. De signalen van niveau 2
 *   worden gebouwd in `niveau2.mjs`, en dat bestand leest `niveaus.mjs`.
 *   `niveaus.mjs` leest `kwalificatie.mjs`, en `kwalificatie.mjs` leest
 *   `KWALIFICATIEVELDEN` uit DIT bestand. Een import hier maakt daar dus een
 *   kring van, en die kring is GEMETEN: zij gaf
 *   "ReferenceError: Cannot access 'NIVEAU' before initialization" in
 *   niveaus.mjs:107 en sloopte twee hele toetsbundels. De aanroeper geeft de
 *   extra signalen daarom mee; de botsingsregel hieronder geldt er net zo
 *   goed voor.
 */
export function verzamelSignalen(feiten, ctx = {}, extra = []) {
  if (!feiten || typeof feiten !== 'object') {
    throw new TypeError('verzamelSignalen() kreeg geen feitenobject');
  }
  const alle = [
    ...vastgoedsignalen(feiten, ctx),
    ...gebiedssignalen(feiten),
    /* DE TERREINSIGNALEN BIJ DE GEBIEDSSIGNALEN, want dat zijn zij: zij gaan
       over de bedrijventerreinen van dit gebied en niet over het object. */
    ...terreinsignalen(feiten),
    ...commerciëlesignalen(feiten),
    /* DE EXTRA SIGNALEN NA DE KWALIFICATIE. Beide dragen doorgaans
       AANGELEVERD, en `sterker()` eist STRIKT meer bewijskracht om te
       overschrijven — de volgorde beslist dus niets bij een gelijke sleutel.
       Dat botsende namen uit elkaar zijn gehaald (zie NIVEAU2_SIGNAAL in
       niveau2.mjs, regel 2) is de echte bescherming, niet deze plaats. */
    ...(Array.isArray(extra) ? extra : []),
    ...sectorhypothesen(feiten, ctx),
  ];
  const kaart = new Map();
  for (const s of alle) {
    /* Bij een botsing wint het STERKSTE bewijs. Zonder deze regel zou een
       sectorhypothese een gemeten signaal met dezelfde sleutel kunnen
       overschrijven, puur door de volgorde van toevoegen. */
    const bestaand = kaart.get(s.sleutel);
    if (!bestaand || sterker(s.herkomst, bestaand.herkomst)) kaart.set(s.sleutel, s);
  }
  return kaart;
}

const BEWIJSKRACHT = {
  GEMETEN: 5, BEREKEND: 4, AANGELEVERD: 4, AFGELEID: 2, SECTORHYPOTHESE: 1, GEEN: 0,
};
export const sterker = (a, b) => (BEWIJSKRACHT[a] || 0) > (BEWIJSKRACHT[b] || 0);
export const bewijskracht = (h) => BEWIJSKRACHT[h] || 0;
