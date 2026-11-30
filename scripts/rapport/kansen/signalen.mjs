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

  /* CONGESTIE IS GEWEIGERD OP LICENTIE. Ook dat is een signaal: het zegt dat
     de belangrijkste gebiedsvraag onbeantwoord is, en dat hoort door te
     werken in de urgentie-as in plaats van stil te verdwijnen. */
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
   DE VERZAMELING
   ========================================================================== */

/**
 * Alle signalen voor deze aanvraag, als een `Map` op sleutel.
 *
 * Een Map en geen lijst: de regels in `regels.mjs` vragen om een signaal bij
 * naam, en dan is zoeken in een lijst van dertig elementen per regel per
 * oplossing zonde. De volgorde van toevoegen blijft behouden.
 */
export function verzamelSignalen(feiten, ctx = {}) {
  if (!feiten || typeof feiten !== 'object') {
    throw new TypeError('verzamelSignalen() kreeg geen feitenobject');
  }
  const alle = [
    ...vastgoedsignalen(feiten, ctx),
    ...gebiedssignalen(feiten),
    ...commerciëlesignalen(feiten),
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
