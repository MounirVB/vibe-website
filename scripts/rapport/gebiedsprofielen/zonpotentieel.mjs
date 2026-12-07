/* ============================================================================
   GEBIEDSPROFIELEN · DE ZONLADDER — VIJF SPORTEN DIE NIET ÉÉN GETAL ZIJN
   ----------------------------------------------------------------------------
   AREA-25. Een gebied heeft geen "zonpotentieel". Het heeft vijf getallen die
   elk iets anders betekenen, en de fout die hier gemaakt wordt is altijd
   dezelfde: de bovenste sport wordt gelezen als de onderste.

     1 THEORETISCH DAKOPPERVLAK      alle dakvlakken bij elkaar, in m². Een
                                     meetkundige bovengrens en geen plan.
     2 GEOMETRISCH BRUIKBAAR         wat er overblijft na dakranden,
                                     obstakels, schaduw en opstelling.
     3 TECHNISCH TE ONDERZOEKEN      hoeveel PANDEN het waard zijn om te
                                     bekijken. Een telling, geen vermogen.
     4 DAADWERKELIJK GEÏNSTALLEERD   wat er al staat, in kWp. Een meting.
     5 FINANCIEEL HAALBAAR           wat zich terugverdient. Hangt aan prijs,
                                     opbrengst, aansluiting en contract.

   DE REGEL DIE DEZE LAAG AFDWINGT: sport 1 mag NOOIT als realiseerbaar
   vermogen worden gepresenteerd. Daarom draagt elke sport een `leesbaarheid`:

     BOVENGRENS   dit getal kan alleen naar beneden
     MEETWAARDE   dit is geteld bij een bron
     TELLING      dit is een aantal objecten, geen vermogen
     GEEN         dit getal bestaat niet, en de reden staat erbij

   ────────────────────── WAT HIER IS GEMETEN, 30 NOVEMBER 2026 ──────────────

   HET DAKOPPERVLAK BESTAAT, EN NIET IN DE BAG. De 3DBAG draagt per pand
   `b3_opp_dak_plat` en `b3_opp_dak_schuin` in m², naast `b3_opp_grond`,
   `b3_dak_type` ('slanted' bij het gemeten pand) en `b3_n_vlakken` (2). Het
   gemeten pand: plat 0,0 m², schuin 55,87 m², grond 46,7 m². Een schuin dak is
   dus groter dan zijn projectie, en precies dát is waarom het grondvlak uit de
   BAG de ondergrens is en geen dakoppervlak.

   HET GEÏNSTALLEERDE VERMOGEN BESTAAT, EN NIET IN DE 3DBAG. CBS-tabel 85005NED
   geeft per gemeente het opgestelde vermogen in kWp. Arnhem, periode 2025JJ00:

     alles (E007161)            21.847 installaties   122.408 kWp
     woningen (E007037)         20.659 installaties    75.524 kWp
     groot op dak (A050179)        372 installaties    32.429 kWp
     groot op VELD (A050178)         4 installaties    12.898 kWp
     klein ≤15 kWp (A050176)    21.471 installaties    77.081 kWp

   DRIE VALLEN IN DIE ENE TABEL, en alle drie zijn gemeten:

     a. de negen posten van de dimensie `SectorEnVermogensklasse` zijn totalen,
        subtotalen EN vermogensklassen door elkaar. Hun som is drie keer
        hetzelfde vermogen;
     b. A050178 is vermogen OP EEN VELD. Dat staat niet op een dak en hoort
        dus niet tegen een dakpotentieel te worden afgezet. Voor Arnhem is dat
        12.898 van de 122.408 kWp — ruim een tiende;
     c. de noemer van dit getal is een INSTALLATIE en niet een pand. Eén pand
        kan meer installaties dragen en één installatie kan over meer panden
        liggen. Een "percentage van de panden met zon" is hiermee dus niet te
        maken.

   WAT DEZE LAAG DAAROM NIET DOET: sport 2 en sport 5 vullen. Voor sport 2 is
   een meting per dakvlak nodig (obstakels, randen, schaduw) en die bestaat in
   deze repo niet; voor sport 5 een opbrengst op een coördinaat en een prijs,
   en die horen bij één object en niet bij een gebied. Beide sporten staan er
   met hun reden, want een ladder met twee ontbrekende sporten die je kunt zien
   is bruikbaar, en een ladder waarin ze stil zijn weggelaten niet.
   ========================================================================== */
import { HERKOMST } from '../bronnen.mjs';
import { OBJECTSOORT, NOEMERWOORD, ROUTES } from './bronmeting.mjs';
import { dekkingMetSoort, M2_PER_KWP } from './velden.mjs';

/** De vijf sporten, in de enige volgorde waarin zij betekenis hebben. */
export const TRAP = Object.freeze({
  THEORETISCH_DAKOPPERVLAK: 'THEORETISCH_DAKOPPERVLAK',
  GEOMETRISCH_BRUIKBAAR: 'GEOMETRISCH_BRUIKBAAR',
  TECHNISCH_TE_ONDERZOEKEN: 'TECHNISCH_TE_ONDERZOEKEN',
  DAADWERKELIJK_GEINSTALLEERD: 'DAADWERKELIJK_GEINSTALLEERD',
  FINANCIEEL_HAALBAAR: 'FINANCIEEL_HAALBAAR',
});

export const TRAPORDE = [
  TRAP.THEORETISCH_DAKOPPERVLAK,
  TRAP.GEOMETRISCH_BRUIKBAAR,
  TRAP.TECHNISCH_TE_ONDERZOEKEN,
  TRAP.DAADWERKELIJK_GEINSTALLEERD,
  TRAP.FINANCIEEL_HAALBAAR,
];

export const LEESBAARHEID = Object.freeze({
  BOVENGRENS: 'BOVENGRENS',
  MEETWAARDE: 'MEETWAARDE',
  TELLING: 'TELLING',
  GEEN: 'GEEN',
});

const isGetal = (n) => typeof n === 'number' && Number.isFinite(n);

function geenSport(trap, titel, waarom) {
  return Object.freeze({
    trap, titel, waarde: null, eenheid: null, leesbaarheid: LEESBAARHEID.GEEN,
    noemer: null, dekking: null, route: null, methode: null, waarom: String(waarom),
  });
}

function sport({ trap, titel, waarde, eenheid, leesbaarheid, noemer, route, methode, herkomst, let_op = null }) {
  if (!isGetal(waarde)) return geenSport(trap, titel, `er is geen getal (${JSON.stringify(waarde)})`);
  if (!route || !ROUTES[route]) return geenSport(trap, titel, `'${route}' is geen gemeten route uit bronmeting.mjs`);
  if (!methode) return geenSport(trap, titel, 'er staat geen methode bij');
  if (!noemer) return geenSport(trap, titel, 'er is geen noemer; zonder noemer vervalt het getal');
  const dek = dekkingMetSoort(noemer.geteld, noemer.van, noemer.soort);
  if (!dek.ok) return geenSport(trap, titel, dek.waarom);
  return Object.freeze({
    trap, titel, waarde, eenheid, leesbaarheid,
    noemer: Object.freeze({ ...noemer }),
    dekking: dek.tekst,
    aandeel: dek.aandeel,
    route,
    bron: ROUTES[route].bronnaam,
    methode,
    herkomst: herkomst || HERKOMST.BEREKEND,
    let_op,
    waarom: null,
  });
}

/* ================================================= SPORT 1 · THEORETISCH */
/**
 * Het theoretische dakoppervlak uit de 3DBAG.
 *
 * @param {object} m
 * @param {number} m.plat_m2       som van b3_opp_dak_plat
 * @param {number} m.schuin_m2     som van b3_opp_dak_schuin
 * @param {number} m.panden_met_dakmeting
 * @param {number} m.panden_totaal
 * @param {string} m.route         'drie_d_bag_tegels' of 'drie_d_bag_api'
 */
export function sportTheoretisch({ plat_m2, schuin_m2, panden_met_dakmeting, panden_totaal, route = 'drie_d_bag_tegels' } = {}) {
  if (!isGetal(plat_m2) || !isGetal(schuin_m2)) {
    return geenSport(
      TRAP.THEORETISCH_DAKOPPERVLAK, 'Theoretisch dakoppervlak',
      'de som van het platte en het schuine dakvlak is niet gemeten. De BAG draagt dit gegeven ' +
      'niet — die levert de pandcontour, en dat is de projectie van het dak op de grond.'
    );
  }
  return sport({
    trap: TRAP.THEORETISCH_DAKOPPERVLAK,
    titel: 'Theoretisch dakoppervlak',
    waarde: Math.round(plat_m2 + schuin_m2),
    eenheid: 'm²',
    leesbaarheid: LEESBAARHEID.BOVENGRENS,
    noemer: { geteld: panden_met_dakmeting, van: panden_totaal, soort: OBJECTSOORT.PAND },
    route,
    methode: 'som van b3_opp_dak_plat en b3_opp_dak_schuin per pand uit de 3DBAG',
    herkomst: HERKOMST.BEREKEND,
    let_op:
      'dit is het HELE dakvlak, inclusief noordzijden, dakranden, schoorstenen, lichtkoepels en ' +
      'installaties. Er staat geen paneel op een dakrand.',
  });
}

/**
 * De bovengrens in kWp op een dakoppervlak.
 *
 * Dit is GEEN zesde sport maar een omrekening van sport 1, en zij draagt de
 * aanname die eronder zit bij naam. `M2_PER_KWP` komt uit `module-gebied.mjs`
 * en wordt hier niet opnieuw gekozen: het blad en het profiel moeten dezelfde
 * aanname gebruiken, anders geeft hetzelfde gebied twee bovengrenzen.
 */
export function bovengrensKwp(sportOppervlak) {
  if (!sportOppervlak || sportOppervlak.leesbaarheid === LEESBAARHEID.GEEN) {
    return {
      waarde: null,
      waarom: `zonder dakoppervlak is er geen bovengrens: ${sportOppervlak?.waarom || 'geen sport meegegeven'}`,
    };
  }
  if (sportOppervlak.eenheid !== 'm²') {
    return { waarde: null, waarom: `een bovengrens in kWp volgt uit m² en niet uit '${sportOppervlak.eenheid}'` };
  }
  return {
    waarde: Math.round(sportOppervlak.waarde / M2_PER_KWP),
    eenheid: 'kWp',
    leesbaarheid: LEESBAARHEID.BOVENGRENS,
    aanname: `${M2_PER_KWP} m² paneelvlak per kWp`,
    aanname_bron: 'aanname van Vibe Energy',
    dekking: sportOppervlak.dekking,
    let_op:
      'dit is de bovengrens wanneer het HELE dakvlak vol panelen zou liggen. Op een plat dak ' +
      'staan panelen in opgestelde rijen met tussenruimte, dus daar kost een kWp meer ruimte dan ' +
      `${M2_PER_KWP} m². Lees dit nooit als realiseerbaar vermogen.`,
  };
}

/* =============================================== SPORT 2 · GEOMETRISCH */
/**
 * Geometrisch bruikbaar dakvlak.
 *
 * Deze sport bestaat alleen wanneer de aanroeper een EIGEN METING per dakvlak
 * meelevert. Er is in deze repo geen gemeten aftrek voor dakranden, obstakels
 * en schaduw, en een vuistregel zou hier als meting in een profiel komen te
 * staan dat voor SEO en voor een Authority-product wordt gebruikt.
 */
export function sportGeometrisch({ bruikbaar_m2 = null, dakvlakken_beoordeeld = null, dakvlakken_totaal = null, route = null, methode = null } = {}) {
  if (!isGetal(bruikbaar_m2)) {
    return geenSport(
      TRAP.GEOMETRISCH_BRUIKBAAR, 'Geometrisch bruikbaar dakvlak',
      'niet vastgesteld. Wat van een dak bruikbaar is, volgt uit dakranden, obstakels, ' +
      'lichtstraten, schaduw en de opstelling van de rijen, en dat is een meting PER DAKVLAK. ' +
      'Deze repo heeft die meting niet voor een gebied, en een aftrekpercentage zou hier een ' +
      'aanname als meting presenteren.'
    );
  }
  return sport({
    trap: TRAP.GEOMETRISCH_BRUIKBAAR,
    titel: 'Geometrisch bruikbaar dakvlak',
    waarde: Math.round(bruikbaar_m2),
    eenheid: 'm²',
    leesbaarheid: LEESBAARHEID.BOVENGRENS,
    noemer: { geteld: dakvlakken_beoordeeld, van: dakvlakken_totaal, soort: OBJECTSOORT.DAKVLAK },
    route,
    methode,
    herkomst: HERKOMST.BEREKEND,
  });
}

/* ========================================== SPORT 3 · TE ONDERZOEKEN */
/**
 * Hoeveel panden het waard zijn om te bekijken.
 *
 * EEN TELLING EN GEEN VERMOGEN. Dat is het hele punt van deze sport: zij is de
 * enige die zonder nieuwe aannames uit de 3DBAG volgt, en zij is daarom ook de
 * enige die een verkoper eerlijk kan gebruiken. `drempel_m2` staat in de
 * uitkomst, zodat niemand hem later anders leest.
 */
export function sportTeOnderzoeken({ panden = null, panden_met_dakmeting = null, drempel_m2 = null, route = 'drie_d_bag_tegels', toelichting = null } = {}) {
  if (!isGetal(panden) || !isGetal(drempel_m2)) {
    return geenSport(
      TRAP.TECHNISCH_TE_ONDERZOEKEN, 'Panden die het onderzoeken waard zijn',
      'niet geteld: hiervoor is per pand een dakoppervlak nodig én een drempel die expliciet is ' +
      'gekozen. Zonder drempel is "te onderzoeken" geen telling maar een mening.'
    );
  }
  return sport({
    trap: TRAP.TECHNISCH_TE_ONDERZOEKEN,
    titel: 'Panden die het onderzoeken waard zijn',
    waarde: panden,
    eenheid: 'panden',
    leesbaarheid: LEESBAARHEID.TELLING,
    noemer: { geteld: panden, van: panden_met_dakmeting, soort: OBJECTSOORT.PAND },
    route,
    methode:
      toelichting
      || `panden met een dakoppervlak van ${drempel_m2} m² of meer uit de 3DBAG; de drempel is een ` +
         'keuze van Vibe Energy en geen eigenschap van de bron',
    herkomst: HERKOMST.BEREKEND,
    let_op:
      'dit is een aantal panden en geen vermogen. Of er op zo\'n dak iets kan, blijkt uit de ' +
      'constructie, de oriëntatie, de aansluiting en de eigenaar — niet uit het oppervlak.',
  });
}

/* ========================================= SPORT 4 · GEÏNSTALLEERD */
/**
 * Wat er al staat, uit CBS 85005NED.
 *
 * `veld_kwp` is het vermogen OP EEN VELD en wordt afgetrokken: dat staat niet
 * op een dak. Zonder dat getal komt het totaal er wél, maar MET de waarschuwing
 * erbij dat er veldvermogen in zit — niet stil, want voor Arnhem is dat
 * gemeten 12.898 van 122.408 kWp.
 */
export function sportGeinstalleerd({ totaal_kwp = null, veld_kwp = null, installaties = null, periode = null } = {}) {
  if (!isGetal(totaal_kwp)) {
    return geenSport(
      TRAP.DAADWERKELIJK_GEINSTALLEERD, 'Opgesteld zonvermogen',
      'niet gemeten voor dit gebied. CBS-tabel 85005NED geeft dit per gemeente, provincie, ' +
      'landsdeel en land; voor een wijk, een buurt, een woonplaats, een postcodegebied of een ' +
      'bedrijventerrein kent die tabel geen regio.'
    );
  }
  const opDak = isGetal(veld_kwp) ? totaal_kwp - veld_kwp : null;
  const waarde = opDak === null ? totaal_kwp : opDak;
  if (opDak !== null && opDak < 0) {
    return geenSport(
      TRAP.DAADWERKELIJK_GEINSTALLEERD, 'Opgesteld zonvermogen',
      `het veldvermogen (${veld_kwp} kWp) is groter dan het totaal (${totaal_kwp} kWp). Dat kan ` +
      'niet, dus hier staan twee posten uit de tabel die niet bij elkaar horen — bijvoorbeeld een ' +
      'subtotaal tegen een vermogensklasse.'
    );
  }
  return sport({
    trap: TRAP.DAADWERKELIJK_GEINSTALLEERD,
    titel: opDak === null ? 'Opgesteld zonvermogen (inclusief veldopstellingen)' : 'Opgesteld zonvermogen op daken',
    waarde: Math.round(waarde),
    eenheid: 'kWp',
    leesbaarheid: LEESBAARHEID.MEETWAARDE,
    noemer: { geteld: installaties, van: installaties, soort: OBJECTSOORT.INSTALLATIE },
    route: 'cbs_zonnestroom',
    methode:
      opDak === null
        ? `post E007161 (alle economische activiteit en woningen) van CBS 85005NED${periode ? `, periode ${periode}` : ''}`
        : `post E007161 minus post A050178 (groot op veld) van CBS 85005NED${periode ? `, periode ${periode}` : ''}`,
    herkomst: HERKOMST.VASTGESTELD_FEIT,
    let_op:
      opDak === null
        ? 'LET OP: hier zit vermogen op VELDEN in. Gemeten voor Arnhem 2025: 12.898 van de ' +
          '122.408 kWp stond op een veld. Zet dit getal dus niet tegen een dakpotentieel af.'
        : 'de noemer is een INSTALLATIE en geen pand: één pand kan meer installaties dragen en één ' +
          'installatie kan over meer panden liggen. Een aandeel "panden met zon" volgt hier niet uit.',
  });
}

/* ========================================= SPORT 5 · FINANCIEEL */
export function sportFinancieel({ haalbaar_kwp = null, objecten_beoordeeld = null, objecten_totaal = null, route = null, methode = null } = {}) {
  if (!isGetal(haalbaar_kwp)) {
    return geenSport(
      TRAP.FINANCIEEL_HAALBAAR, 'Financieel haalbaar vermogen',
      'niet berekend. Wat zich terugverdient hangt af van de opbrengst op het coördinaat, de ' +
      'aansluiting, het verbruikspatroon, de prijs van het moment en het contract. Dat zijn ' +
      'gegevens van één object en van één eigenaar; over een gebied bestaan ze niet. De ' +
      'financiële engine van deze repo rekent daarom per object en niet per gebied.'
    );
  }
  return sport({
    trap: TRAP.FINANCIEEL_HAALBAAR,
    titel: 'Financieel haalbaar vermogen',
    waarde: Math.round(haalbaar_kwp),
    eenheid: 'kWp',
    leesbaarheid: LEESBAARHEID.BOVENGRENS,
    noemer: { geteld: objecten_beoordeeld, van: objecten_totaal, soort: OBJECTSOORT.PAND },
    route,
    methode,
    herkomst: HERKOMST.BEREKEND,
  });
}

/* ============================================================ DE LADDER */
/**
 * De vijf sporten als één ladder, met de controles die eroverheen gaan.
 *
 * TWEE INVARIANTEN, en beide laten liever een getal vervallen dan dat zij een
 * onmogelijke uitkomst doorlaten:
 *
 *   I. EEN SPORT KAN NIET BOVEN ZIJN BOVENGRENS UITKOMEN. Komt het
 *      geïnstalleerde vermogen boven de bovengrens op het dakoppervlak, dan
 *      is er iets fout met het gebied of met de posten uit de tabel — een
 *      gemeentegrens tegen een woonplaatstelling, of veldvermogen dat niet is
 *      afgetrokken. Dan vervalt de VERGELIJKING, niet alleen de nette tekst.
 *  II. DE BENUTTING IS GEEN AANDEEL VAN OBJECTEN. Zij vergelijkt twee
 *      vermogens, en de noemers eronder zijn verschillende objectsoorten.
 *      Daarom draagt zij beide dekkingen en heet zij geen percentage van de
 *      panden.
 */
export function zonladder(sporten = {}) {
  /* De lege sporten komen uit DEZELFDE functies als de gevulde, zodat een
     ontbrekende sport de echte reden draagt en niet 'niet meegegeven'. Dat was
     het verschil tussen een ladder die uitlegt wat er mist en een ladder waar
     een lezer niets aan heeft. */
  const theoretisch = sporten.theoretisch || sportTheoretisch({});
  const geometrisch = sporten.geometrisch || sportGeometrisch({});
  const teOnderzoeken = sporten.te_onderzoeken || sportTeOnderzoeken({});
  const geinstalleerd = sporten.geinstalleerd || sportGeinstalleerd({});
  const financieel = sporten.financieel || sportFinancieel({});

  const grens = bovengrensKwp(theoretisch);

  let benutting = null;
  if (grens.waarde != null && geinstalleerd.leesbaarheid === LEESBAARHEID.MEETWAARDE) {
    if (geinstalleerd.waarde > grens.waarde) {
      benutting = {
        waarde: null,
        waarom:
          `het gemeten vermogen (${geinstalleerd.waarde} kWp) ligt boven de bovengrens op het ` +
          `dakoppervlak (${grens.waarde} kWp). Dat kan niet, dus de twee getallen gaan niet over ` +
          'hetzelfde gebied of er zit veldvermogen in het gemeten getal. Deze vergelijking vervalt.',
      };
    } else {
      benutting = {
        waarde: geinstalleerd.waarde / grens.waarde,
        eenheid: 'verhouding',
        teller: { waarde: geinstalleerd.waarde, eenheid: 'kWp', dekking: geinstalleerd.dekking, soort: geinstalleerd.noemer.soort },
        noemer: { waarde: grens.waarde, eenheid: 'kWp', dekking: grens.dekking, soort: OBJECTSOORT.PAND },
        let_op:
          'DIT IS GEEN PERCENTAGE VAN DE PANDEN. De teller is gemeten per installatie en de noemer ' +
          'is een bovengrens per pand, dus de twee noemers tellen verschillende objectsoorten ' +
          `(${NOEMERWOORD[geinstalleerd.noemer.soort]} tegen ${NOEMERWOORD[OBJECTSOORT.PAND]}). ` +
          'Lees het als: hoeveel van een meetkundige bovengrens is al bezet.',
      };
    }
  }

  const sportenLijst = [theoretisch, geometrisch, teOnderzoeken, geinstalleerd, financieel];
  const gevuld = sportenLijst.filter((s) => s.leesbaarheid !== LEESBAARHEID.GEEN);

  return Object.freeze({
    sporten: Object.freeze(sportenLijst),
    bovengrens_kwp: grens,
    benutting,
    gevuld: gevuld.length,
    van: sportenLijst.length,
    voorbehoud:
      'Een gebied heeft geen zonpotentieel maar vijf verschillende getallen. Het theoretische ' +
      'dakoppervlak is een meetkundige bovengrens: het telt elke noordzijde, elke dakrand en elke ' +
      'lichtkoepel mee. Het is nooit realiseerbaar vermogen, en wij presenteren het ook niet zo. ' +
      'Wat werkelijk kan, blijkt uit een meting per dak en per aansluiting.',
  });
}
