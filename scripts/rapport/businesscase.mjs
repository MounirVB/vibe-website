/* ============================================================================
   NIVEAU 3 — DE TECHNISCHE EN FINANCIËLE BUSINESSCASE
   ----------------------------------------------------------------------------
   §8 niveau 3 van de Final Completion-opdracht. Twintig onderwerpen, van
   PV-dimensionering tot gevoeligheidsanalyse, en één regel die alles bindt:

     "Gebruik uitsluitend goedgekeurde financiële parameters. Waar
      prijsconfiguratie ontbreekt, ondersteun berekeningen met expliciet
      ingevoerde projectprijzen of gemarkeerde testconfiguraties. Gebruik
      testprijzen nooit als publieke commerciële prijzen."

   ───────────────── WAT DEZE MODULE NIET DOET, EN DAT IS HET MEESTE ──────────
   Zij rekent GEEN GELD uit. Dat doet `financieel.mjs` al, met 1.277 regels
   prijsregister, goedkeuringsstatus per prijsversie, synthetische markering en
   een lekpoort F1–F6 die op 550 zones is gemeten. §7 van de opdracht is
   daarover expliciet: "Bouw geen parallelle componenten voor bestaande
   functionaliteit."

   Deze module doet het stuk dat ontbrak: van de GEGEVENS van niveau 2 naar de
   INVOER die `bereken()` verwacht. Dat is de technische dimensionering, en die
   bestond nergens — `bereken()` krijgt `{pv: {kwp, kwh_per_jaar}, batterij:
   {kwh}, laden: {...}, ems, verbruik: {eigengebruiksdeel}}` aangereikt, en wie
   dat moest uitrekenen was niet vastgelegd.

   ───────────────── DRIE REGELS VAN DE DIMENSIONERING ────────────────────────
   1. ELKE DIMENSIE NOEMT ZIJN GROND. Een kWp komt uit een dakoppervlak met een
      bezettingsfactor, of uit een door de klant opgegeven bestaand vermogen,
      of hij komt er niet. In de uitkomst staat welke van die drie het was.
      Een getal zonder grond is in dit document het duurste wat er is.

   2. EEN AANNAME IS EEN AANNAME. `AANNAMES` hieronder staat op één plek, met
      per waarde waar zij op rust. Zij zijn NIET gemeten aan dit object; zij
      zijn gangbare ontwerpwaarden, en dat staat erbij. Een lezer die een
      terugverdientijd ziet, hoort te kunnen zien welke aanname hem beweegt.

   3. GEEN DIMENSIE ZONDER GEGEVEN. Zonder kwartierdata is er geen piek, dus
      geen peak shaving en geen batterijdimensionering op vermogen. Dan staat
      er niet een schatting maar een WEIGERING met het gegeven dat ontbreekt —
      precies de brug terug naar niveau 2.

   ───────────────── DE SCENARIO'S EN DE GEVOELIGHEID ─────────────────────────
   §8 vraagt scenariovergelijkingen en gevoeligheidsanalyses. Beide zijn hier
   een HERHALING van dezelfde berekening met één verschoven ingang, en nooit
   een tweede rekenmodel. Dat is met opzet: twee modellen die hetzelfde zouden
   moeten uitrekenen, lopen uiteen zonder dat iemand het ziet.
   ========================================================================== */
import { bereken, vandaag } from './financieel.mjs';
import { HERKOMSTKLASSE, PRIJSSTATUS } from './contracten.mjs';
import { stand as niveaustand, NIVEAU } from './niveaus.mjs';
/* DE PV-DIMENSIONERING REKENT NIET MEER ZELF. Zij had een eigen
   `bruikbaarDeel` en `kwpPerM2`, las het dakoppervlak uit de GEDRUKTE TEKST
   van blad 4 terug en rekende daar opnieuw mee. Gevolg, gemeten: de offerte
   prijsde Kerkstraat 1 Cuijk op 13,9 kWp waar blad 4 van hetzelfde rapport
   7,5 kWp afdrukte. Wie uit tekst herrekent, erft geen enkele grens van de
   bron: niet de halvering van het schuine deel, niet de afwaardering van het
   tweede dakschild, en niet de weigering van de toerekening. */
import {
  rekenZonOpTotaal, weergave, vermogenUit,
  AANNAMES as ZONAANNAMES, BEREKENINGSVERSIE, ZONSTATUS,
} from './zon/index.mjs';

/* ============================================================================
   DE AANNAMES
   ----------------------------------------------------------------------------
   Elke waarde met de grond waarop zij rust. Zij zijn GANGBARE ONTWERPWAARDEN
   en geen meting aan dit object; dat onderscheid reist mee in de uitkomst.

   DE ZONAANNAMES STAAN HIER NIET MEER. `bruikbaarDeel` en `kwpPerM2` stonden
   hier met de toelichting "gelijk aan de aanname van de managementsamenvatting"
   — waar, maar het was een DERDE exemplaar van dezelfde twee getallen, en de
   twee andere exemplaren hadden er nog twee rekenstappen bij die hier
   ontbraken. Zij komen nu uit `zon/kern.mjs` en worden hieronder als
   `ZONAANNAMES` aangehaald, zodat een lezer van deze aannamelijst ze nog
   steeds met hun grond kan zien.
   ========================================================================== */
export const AANNAMES = Object.freeze({
  eigengebruikZonderData: {
    waarde: 0.35,
    waarom: 'een gangbaar eigengebruiksdeel voor een bedrijfspand zonder opslag en zonder sturing. '
      + 'MET kwartierdata wordt dit gerekend in plaats van aangenomen',
  },
  batterijUrenPiek: {
    waarde: 2,
    waarom: 'twee uur op het afgetopte vermogen is de gangbare ontwerpkeuze voor peak shaving; '
      + 'met kwartierdata is de werkelijke piekduur te meten',
  },
  afbouwPiekDeel: {
    waarde: 0.20,
    waarom: 'hoeveel van de gemeten piek met opslag en sturing is af te toppen zonder het proces te raken',
  },
  levensduurJaar: {
    waarde: 15,
    waarom: 'de gangbare beschouwingsperiode voor een zonnestroominstallatie; de netto contante waarde rekent hiermee',
  },
  disconteringsvoet: {
    waarde: 0.06,
    waarom: 'een gangbare disconteringsvoet voor vastgoedgebonden investeringen; '
      + 'de gevoeligheidsanalyse varieert hem',
  },
});

/* ============================================================================
   DE DIMENSIONERING
   ----------------------------------------------------------------------------
   Per oplossing: een maat, de grond waarop zij rust, en wat er ontbreekt
   wanneer zij niet te bepalen is.
   ========================================================================== */

const getal = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);

/* ============================================================================
   DE ZONUITKOMST UIT DE NIVEAU-1 RAPPORTAGE
   ----------------------------------------------------------------------------
   DRIE DINGEN DIE HIER EERDER MISGINGEN, en alle drie zijn gemeten.

   1. ZIJ LAS GEDRUKTE TEKST. `dakUit()` zocht met een regex op het LABEL
      'dakoppervlak' en parseerde de opgemaakte waarde terug naar een getal.
      Daarmee vond zij uitsluitend het TOTALE oppervlak — niet het door blad 4
      berekende vermogen, niet de bandbreedte en niet de oriëntatieafwaardering.

   2. EEN WEERGAVEKEUZE SCHAKELDE DE HELE KETEN UIT. De dakmodule drukt de
      regel 'Dakoppervlak totaal' niet af bij één dakdeel — een juiste keuze,
      want dan is 'totaal' een herhaling van de regel erboven. Gevolg: drie van
      de negen uitgeleverde voorbeelden weigerden met "geen leesbaar
      dakoppervlak" terwijl het dak 758,6 respectievelijk 234,2 m² was en beide
      bladen er een vermogen op afdrukten.

   3. DE WEIGERING VAN DE TOEREKENING REISDE NIET MEE. Die staat in de feiten en
      niet in de kenmerkregels; op een pand met vier woningen gaf dat 23,9 kWp
      en drie offerteregels onder een rapport dat de opbrengst uitdrukkelijk
      weigerde.

   Zij LEEST nu het machineleesbare veld `zon` van de dakmodule. Alleen als dat
   veld ontbreekt — een handmatig samengestelde rapportage, of een rapport van
   vóór deze berekeningsversie — valt zij terug op het oppervlak uit de tekst,
   en dan gaat dat oppervlak alsnog door DEZELFDE kern. Er wordt dus nergens
   meer met een eigen factor gerekend.
   ========================================================================== */
function zonUit(rapport, opbrengstPerKwp) {
  const m = (rapport?.modules || []).find((x) => x.sleutel === 'dak');
  if (!m || m.status !== 'GEREED') {
    return {
      ok: false,
      waarom: m?.zon?.waarom
        || 'de dakmodule van uw eerste rapportage is niet gereed; zonder dakoppervlak is er geen bovengrens voor zonnestroom',
    };
  }

  if (m.zon) {
    if (m.zon.status !== ZONSTATUS.GEREED && m.zon.status !== ZONSTATUS.GEEN_OPBRENGST) {
      return { ok: false, waarom: m.zon.waarom, zon: m.zon };
    }
    return { ok: true, zon: m.zon, uit: 'de rekenkern van uw eerste rapportage' };
  }

  /* DE TERUGVAL, en zij is uitdrukkelijk geen tweede berekening. Zonder
     machineleesbaar veld is alleen het totale oppervlak te vinden; de
     splitsing plat/schuin is dan onbekend en de kern markeert dat zelf als
     `ALLEEN_TOTAAL`. Wat hier NIET gebeurt, is zelf een bezettingsfactor of
     een moduledichtheid kiezen. */
  for (const b of m.blokken || []) {
    for (const r of b.regels || []) {
      if (/dakoppervlak/i.test(String(r.label || ''))) {
        const n = Number(String(r.waarde || '').replace(/[^0-9,.]/g, '').replace(/\./g, '').replace(',', '.'));
        if (Number.isFinite(n) && n > 0) {
          return {
            ok: true,
            zon: rekenZonOpTotaal({ totaal_m2: n, kwh_per_kwp_per_jaar: opbrengstPerKwp }),
            uit: `de dakmodule, regel '${r.label}' — deze rapportage draagt nog geen rekenkernveld, `
              + 'dus de verdeling tussen plat en schuin dakvlak is hier onbekend',
          };
        }
      }
    }
  }
  return {
    ok: false,
    waarom: 'de dakmodule draagt geen rekenkernveld en geen leesbaar dakoppervlak',
  };
}

/** PV-dimensionering: hoeveel kWp past er, en wat levert dat op. */
export function dimensioneerPv({ rapport, gegevens, opbrengstPerKwp = null }) {
  const dak = zonUit(rapport, opbrengstPerKwp);
  const bestaand = getal(gegevens.bestaande_zonnepanelen?.waarde);

  if (!dak.ok) {
    return {
      ok: false, oplossing: 'zon', waarom: dak.waarom,
      ontbreekt: ['dakoppervlak uit niveau 1'],
      berekeningsversie: BEREKENINGSVERSIE,
    };
  }
  const zon = dak.zon;
  /* HET GETAL IS DE ONDERGRENS, hetzelfde getal dat op blad 1 en blad 4 staat.
     Een offerte op de bovengrens is een offerte op het gunstigste geval dat de
     bron toestaat, en dat is precies wat deze keten niet hoort te doen. */
  const kwpTotaal = weergave.kwpGetal(vermogenUit(zon));
  const kwpNieuw = bestaand === null
    ? kwpTotaal
    : Math.max(0, Number((kwpTotaal - bestaand).toFixed(1)));

  const uit = {
    ok: true, oplossing: 'zon',
    kwp_totaal: kwpTotaal,
    kwp_bestaand: bestaand,
    kwp_nieuw: kwpNieuw,
    kwp_bovengrens: weergave.kwpGetal(zon.kwp_boven),
    bandbreedte: zon.bandbreedte,
    /* DE VERSIE REIST MEE TOT IN DE OFFERTEREGEL. Zonder dit veld is van een
       uitgegeven offerte niet na te gaan onder welke rekenversie haar vermogen
       is bepaald; `grep` naar een versieveld gaf in de hele repository nul
       treffers. */
    berekeningsversie: zon.berekeningsversie,
    grond: [
      `${Math.round(zon.totaal_m2)} m² dakoppervlak uit ${dak.uit}`,
      `${Math.round(ZONAANNAMES.bruikbaarDeel.waarde * 100)} % bruikbaar — ${ZONAANNAMES.bruikbaarDeel.waarom}`,
      `${ZONAANNAMES.kwpPerM2.waarde} kWp/m² — ${ZONAANNAMES.kwpPerM2.waarom}`,
      `rekenversie ${zon.berekeningsversie}, dezelfde als op blad 1 en blad 4 van uw rapportage`,
    ],
    herkomst: HERKOMSTKLASSE.BEREKEND,
  };
  if (zon.bandbreedte) {
    uit.grond.push(
      `de ondergrens van de bandbreedte: ${ZONAANNAMES.oostWestFactor.waarom.split('.')[0]}. `
      + `De bovengrens is ${weergave.kwp(zon.kwp_boven)}`,
    );
  }
  if (bestaand !== null) {
    uit.grond.push(`${bestaand} kWp ligt er al, door u opgegeven`);
  } else {
    uit.voorbehoud = 'Hoeveel vermogen er al op dit dak ligt, staat in geen openbaar register. '
      + 'Deze maat gaat uit van een leeg dak; geef het bestaande vermogen op om hem te verfijnen.';
  }
  /* DE OPBRENGST PER kWp KOMT UIT DE KERN ALS DIE HAAR HEEFT. De meegegeven
     `opbrengstPerKwp` is zelf uit de gedrukte rekenstap geparseerd; zolang
     beide bestaan, gaat het veld voor. */
  const perKwp = zon.kwh_per_kwp_per_jaar ?? (opbrengstPerKwp || null);
  if (perKwp) {
    uit.kwh_per_jaar = Math.round(kwpNieuw * perKwp);
    uit.grond.push(`${perKwp} kWh per kWp per jaar uit het opbrengstmodel van uw eerste rapportage`);
  } else {
    uit.ontbreekt = ['jaaropbrengst per kWp uit niveau 1'];
  }
  return uit;
}

/**
 * De PIEK, en of hij gemeten of aangenomen is.
 *
 * DIT IS DE SCHEIDSLIJN VAN NIVEAU 3. Met kwartierdata is de piek een MEETBAAR
 * gegeven en zijn peak shaving en batterijdimensionering een berekening. Zonder
 * kwartierdata is er geen piek, en dan is de eerlijke uitkomst een weigering
 * met het ontbrekende gegeven erbij — niet een schatting die als berekening
 * leest.
 */
export function piek({ gegevens, analyse = null }) {
  const kd = gegevens.kwartierdata;
  const tv = getal(gegevens.transportvermogen_kw?.waarde);

  if (!kd) {
    return {
      ok: false,
      waarom: 'zonder kwartierdata is uw piekvermogen niet vast te stellen. Een piek schatten uit een '
        + 'jaarverbruik kan alleen met een profiel uit een ander pand, en dat is precies de soort '
        + 'aanname die deze rapportage nergens maakt.',
      ontbreekt: ['kwartierdata'],
      transportvermogen_kw: tv,
    };
  }
  /* DE PIEK KOMT UIT DE ANALYSE EN NIET UIT DE GEGEVENS, en dat onderscheid
     is door de validator afgedwongen.
                                                                     ·
     GEMETEN: een eerste versie gaf de piek mee als `gegevens.gemeten_piek_kw`,
     en `valideer()` weigerde hem met "'gemeten_piek_kw' is geen bekend gegeven
     van niveau 2". Dat is de juiste weigering: de zeventien posten van §8 zijn
     wat de KLANT aanlevert, en een piek is wat WIJ uit zijn bestand lezen.
                                                                     ·
     Daarom een eigen ingang `analyse`. Zij draagt de uitkomst van de
     verwerkingsstap die het kwartierbestand inleest — een stap die met opzet
     niet in niveaus.mjs staat, want een module die een door een gebruiker
     aangeleverd bestand parseert is een aanvalsoppervlak en hoort op één
     plek. Het verschil reist mee in de herkomst: AFGELEID uit het bestand van
     de klant, en nooit VASTGESTELD_FEIT. */
  const gemeten = getal(analyse?.piek_kw);
  if (gemeten === null) {
    return {
      ok: false,
      waarom: 'er is kwartierdata aangeleverd maar de piek is er nog niet uit gelezen. Dat is een '
        + 'verwerkingsstap en geen ontbrekend gegeven van de klant.',
      ontbreekt: ['analyse van de aangeleverde kwartierdata'],
      transportvermogen_kw: tv,
      kwartierdata: kd.waarde,
      deeljaar: kd.deeljaar || false,
    };
  }
  return {
    ok: true,
    piek_kw: gemeten,
    transportvermogen_kw: tv,
    boven_contract_kw: tv === null ? null : Number((gemeten - tv).toFixed(1)),
    grond: [
      `${gemeten} kW gelezen uit uw kwartierdata (${kd.waarde?.naam || 'aangeleverd bestand'})`,
      tv === null ? 'gecontracteerd transportvermogen niet opgegeven' : `${tv} kW gecontracteerd, door u opgegeven`,
    ],
    voorbehoud: kd.deeljaar
      ? 'De aangeleverde reeks is geen volledig jaar; de piek van het ontbrekende deel is niet gemeten.'
      : undefined,
    /* AFGELEID en niet DOOR_GEBRUIKER_VERSTREKT: het bestand is van de klant,
       de piek is onze lezing ervan. Dat verschil bepaalt of een lezer het
       getal aan ons of aan zichzelf mag toerekenen. */
    herkomst: HERKOMSTKLASSE.AFGELEID,
  };
}

/** Batterijdimensionering, uit de piek of uit de terugleverklem. */
export function dimensioneerBatterij({ gegevens, piekuitkomst, pvuitkomst }) {
  const bestaand = getal(gegevens.bestaande_batterij_kwh?.waarde);

  if (piekuitkomst.ok) {
    const afTeToppen = piekuitkomst.piek_kw * AANNAMES.afbouwPiekDeel.waarde;
    const kwh = afTeToppen * AANNAMES.batterijUrenPiek.waarde;
    return {
      ok: true, oplossing: 'batterij',
      kw: Number(afTeToppen.toFixed(1)),
      kwh: Number(kwh.toFixed(1)),
      kwh_bestaand: bestaand,
      grondslag: 'PIEKAFTOPPING',
      grond: [
        `${piekuitkomst.piek_kw} kW gemeten piek`,
        `${Math.round(AANNAMES.afbouwPiekDeel.waarde * 100)} % af te toppen — ${AANNAMES.afbouwPiekDeel.waarom}`,
        `${AANNAMES.batterijUrenPiek.waarde} uur op dat vermogen — ${AANNAMES.batterijUrenPiek.waarom}`,
      ],
      herkomst: HERKOMSTKLASSE.BEREKEND,
    };
  }

  /* GEEN PIEK, MAAR MISSCHIEN WEL EEN TERUGLEVERPROBLEEM. Wie meer teruglevert
     dan hij zelf gebruikt, heeft een opslagvraag die niets met de piek te
     maken heeft. Dat is een tweede, zelfstandige grondslag. */
  const terug = getal(gegevens.teruglevering_kwh?.waarde);
  if (terug !== null && terug > 0 && pvuitkomst?.ok) {
    const perDag = terug / 365;
    return {
      ok: true, oplossing: 'batterij',
      kwh: Number((perDag * 0.5).toFixed(1)),
      kwh_bestaand: bestaand,
      grondslag: 'TERUGLEVERING',
      grond: [
        `${Math.round(terug)} kWh teruglevering per jaar, door u opgegeven`,
        `${Math.round(perDag)} kWh per dag gemiddeld, waarvan de helft als opslagmaat`,
      ],
      voorbehoud: 'Deze maat rust op een JAARtotaal en niet op een profiel. Met kwartierdata is de '
        + 'werkelijke terugleverpiek te meten, en dan verandert deze maat.',
      herkomst: HERKOMSTKLASSE.AFGELEID,
    };
  }

  return {
    ok: false, oplossing: 'batterij',
    waarom: 'zonder gemeten piek en zonder terugleverhoeveelheid is er geen grondslag om een batterij op te dimensioneren',
    ontbreekt: piekuitkomst.ontbreekt || ['kwartierdata of jaarlijkse teruglevering'],
  };
}

/** Peak shaving: kan het, en wat scheelt het aan vermogen. */
export function dimensioneerPeakshaving({ piekuitkomst, batterij }) {
  if (!piekuitkomst.ok) {
    return {
      ok: false, oplossing: 'peakshaving',
      waarom: piekuitkomst.waarom,
      ontbreekt: piekuitkomst.ontbreekt,
    };
  }
  if (!batterij.ok || batterij.grondslag !== 'PIEKAFTOPPING') {
    return {
      ok: false, oplossing: 'peakshaving',
      waarom: 'peak shaving vraagt een batterij die op de PIEK is gedimensioneerd',
      ontbreekt: batterij.ontbreekt || [],
    };
  }
  const nieuw = piekuitkomst.piek_kw - batterij.kw;
  return {
    ok: true, oplossing: 'peakshaving',
    piek_nu_kw: piekuitkomst.piek_kw,
    piek_na_kw: Number(nieuw.toFixed(1)),
    vermogensbesparing_kw: batterij.kw,
    onder_contract: piekuitkomst.transportvermogen_kw === null
      ? null : nieuw <= piekuitkomst.transportvermogen_kw,
    grond: [
      `${piekuitkomst.piek_kw} kW gemeten piek`,
      `${batterij.kw} kW af te toppen met ${batterij.kwh} kWh opslag`,
    ],
    herkomst: HERKOMSTKLASSE.BEREKEND,
  };
}

/* ============================================================================
   HET EIGENGEBRUIKSDEEL
   ----------------------------------------------------------------------------
   `bereken()` neemt `verbruik.eigengebruiksdeel` als fractie tussen 0 en 1.
   Met kwartierdata is dat te RÉKENEN; zonder is het een aanname. Het verschil
   staat in de uitkomst, want het verschuift de hele terugverdientijd.
   ========================================================================== */
export function eigengebruik({ gegevens, pvuitkomst }) {
  const verbruik = getal(gegevens.jaarverbruik_kwh?.waarde);
  const opwek = pvuitkomst?.kwh_per_jaar || null;

  if (verbruik === null || !opwek) {
    return {
      deel: AANNAMES.eigengebruikZonderData.waarde,
      gemeten: false,
      waarom: AANNAMES.eigengebruikZonderData.waarom,
      ontbreekt: [verbruik === null ? 'jaarverbruik' : null, !opwek ? 'jaaropbrengst' : null].filter(Boolean),
    };
  }
  /* EEN BOVENGRENS UIT TWEE JAARTOTALEN, en niets meer. Wie 100 MWh verbruikt
     en 80 MWh opwekt, kan hoogstens 80 MWh zelf gebruiken — maar alleen als
     opwek en verbruik op hetzelfde moment vallen, en dat doen zij niet. Daarom
     heet dit een bovengrens en wordt zij met de aanname gecombineerd. */
  const bovengrens = Math.min(1, verbruik / opwek);
  const deel = Math.min(bovengrens, AANNAMES.eigengebruikZonderData.waarde);
  return {
    deel: Number(deel.toFixed(3)),
    gemeten: false,
    bovengrens_uit_jaartotalen: Number(bovengrens.toFixed(3)),
    waarom: `uw jaarverbruik (${Math.round(verbruik)} kWh) tegen de opwek (${opwek} kWh) geeft een `
      + `bovengrens van ${Math.round(bovengrens * 100)} %; zonder kwartierdata rekenen wij met de `
      + `lagere van die bovengrens en de ontwerpaanname van ${Math.round(AANNAMES.eigengebruikZonderData.waarde * 100)} %`,
    voorbehoud: 'Twee jaartotalen zeggen niets over gelijktijdigheid. Met kwartierdata wordt dit '
      + 'gerekend in plaats van aangenomen.',
  };
}

/* ============================================================================
   DE BUSINESSCASE
   ========================================================================== */
export function businesscase({
  rapport = null,
  gegevens: ruw = {},
  analyse = null,
  kwalificatie = null,
  opbrengstPerKwp = null,
  op = vandaag(),
  register = null,
  testcontext = false,
} = {}) {
  /* EERST DE POORT VAN NIVEAU 2. Een businesscase op onvoldoende gegevens is
     geen businesscase; de weigering noemt wat er ontbreekt en is daarmee de
     brug terug. */
  const ns = niveaustand({ aangeleverd: ruw, rapport, kwalificatie, doelniveau: NIVEAU.BUSINESSCASE });
  if (ns.fouten.length) {
    return { ok: false, waarom: 'een of meer aangeleverde gegevens zijn onbruikbaar', fouten: ns.fouten, niveaustand: ns };
  }
  const gegevens = ns.geldig;

  const pv = dimensioneerPv({ rapport, gegevens, opbrengstPerKwp });
  const pk = piek({ gegevens, analyse });
  const bat = dimensioneerBatterij({ gegevens, piekuitkomst: pk, pvuitkomst: pv });
  const peak = dimensioneerPeakshaving({ piekuitkomst: pk, batterij: bat });
  const eg = eigengebruik({ gegevens, pvuitkomst: pv });

  const dimensies = { pv, piek: pk, batterij: bat, peakshaving: peak, eigengebruik: eg };

  /* DE INVOER VOOR DE BESTAANDE REKENKERN. Alleen wat werkelijk is
     gedimensioneerd gaat mee; een maat die niet te bepalen was, komt niet als
     nul mee, want nul is een getal en 'onbekend' is dat niet. */
  const invoer = {};
  if (pv.ok && pv.kwp_nieuw > 0) {
    invoer.pv = { kwp: pv.kwp_nieuw };
    if (pv.kwh_per_jaar) invoer.pv.kwh_per_jaar = pv.kwh_per_jaar;
  }
  if (bat.ok && bat.kwh > 0) invoer.batterij = { kwh: bat.kwh };
  if (gegevens.ems_aanwezig?.waarde === false) invoer.ems = true;
  if (gegevens.laadinfrastructuur?.waarde?.length) {
    /* De vorm die `bereken()` verwacht: AC-posten per sleutel en DC als lijst.
       Een laadpunt dat al staat, is geen investering; alleen een UITBREIDING
       hoort in de businesscase. Daarom gaat de bestaande infrastructuur hier
       niet als investering mee en wel als grond voor de dimensionering. */
    invoer.laden = { bestaand: gegevens.laadinfrastructuur.waarde.length };
  }
  if (eg.deel !== null) invoer.verbruik = { eigengebruiksdeel: eg.deel };

  const financieel = Object.keys(invoer).length
    ? bereken(invoer, { op, register, testcontext })
    : { toonbaar: false, status: PRIJSSTATUS.ONTBREEKT, waarom: 'er is geen enkele oplossing gedimensioneerd, dus er is niets om te berekenen' };

  /* ---- scenario's: dezelfde berekening met één verschoven ingang ---- */
  const scenarios = [];
  if (financieel.toonbaar && invoer.pv) {
    for (const [naam, mut] of [
      ['zonder batterij', (i) => ({ ...i, batterij: undefined })],
      ['half dak', (i) => ({ ...i, pv: { ...i.pv, kwp: Number((i.pv.kwp / 2).toFixed(1)), kwh_per_jaar: i.pv.kwh_per_jaar ? Math.round(i.pv.kwh_per_jaar / 2) : undefined } })],
      ['met EMS', (i) => ({ ...i, ems: true })],
    ]) {
      const i2 = mut(JSON.parse(JSON.stringify(invoer)));
      try {
        const r = bereken(i2, { op, register, testcontext });
        /* HET VELD HEET `bedrag` EN NIET `jaren`, en dat is gemeten: een eerste
           versie las `r.terugverdientijd?.jaren` en kreeg bij elk scenario
           `null`, terwijl de rekenkern 21,8 / 16,0 / 12,7 / 9,9 jaar opleverde.
           De uitkomstvorm van de kern is overal dezelfde — `{toonbaar, bedrag,
           eenheid, stappen, grondslag}` — en een scenario dat stil `null`
           afdrukt, leest als "niet te berekenen" terwijl het getal er was. */
        scenarios.push({
          naam, toonbaar: r.toonbaar, status: r.status,
          terugverdientijd_jaar: r.terugverdientijd?.toonbaar ? r.terugverdientijd.bedrag : null,
          investering: r.investeringsindicatie?.toonbaar ? r.investeringsindicatie.bedrag : null,
          besparing_per_jaar: r.besparing?.toonbaar ? r.besparing.bedrag : null,
          waarom: r.terugverdientijd?.toonbaar ? null : (r.terugverdientijd?.waarom || r.waarom || null),
        });
      } catch (e) {
        scenarios.push({ naam, toonbaar: false, waarom: e.message });
      }
    }
  }

  /* ---- gevoeligheid: één aanname per keer verschoven ---- */
  const gevoeligheid = [];
  if (financieel.toonbaar && invoer.verbruik) {
    for (const deel of [0.2, 0.35, 0.5, 0.7]) {
      try {
        const r = bereken({ ...invoer, verbruik: { eigengebruiksdeel: deel } }, { op, register, testcontext });
        gevoeligheid.push({
          aanname: 'eigengebruiksdeel', waarde: deel,
          terugverdientijd_jaar: r.terugverdientijd?.toonbaar ? r.terugverdientijd.bedrag : null,
          besparing_per_jaar: r.besparing?.toonbaar ? r.besparing.bedrag : null,
          toonbaar: r.toonbaar,
        });
      } catch (e) {
        gevoeligheid.push({ aanname: 'eigengebruiksdeel', waarde: deel, toonbaar: false, waarom: e.message });
      }
    }
  }

  /* ============================================================================
     DE NETTO CONTANTE WAARDE
     ----------------------------------------------------------------------------
     §8 vraagt haar expliciet, en de rekenkern levert haar met opzet NIET. Dat
     staat daar letterlijk in de grondslag van de terugverdientijd: "Geen
     rente, geen inflatie, geen degradatie, geen fiscale regelingen en geen
     restwaarde — dit is een terugverdientijd, geen netto contante waarde."

     Zij hoort dus hier, en zij rust op TWEE AANNAMES die de kern niet maakt:
     de beschouwingsperiode en de disconteringsvoet. Beide staan in `AANNAMES`
     met hun grond, en beide reizen mee in de uitkomst — want een netto
     contante waarde zonder disconteringsvoet is een getal zonder betekenis.

     WAT ZIJ NIET MEENEEMT, en dat staat erbij in plaats van weggelaten: geen
     degradatie van de installatie, geen prijsstijging van elektriciteit, geen
     restwaarde en geen fiscale regelingen. Elk van die vier verschuift de
     uitkomst, en drie ervan zouden hem gunstiger maken. Een NCW die de
     gunstige aannames wél meeneemt en de ongunstige niet, is een
     verkoopargument en geen berekening.
     ========================================================================== */
  const ncw = (() => {
    const inv = financieel.investeringsindicatie;
    const besp = financieel.besparing;
    if (!financieel.toonbaar || !inv?.toonbaar || !besp?.toonbaar) {
      return {
        toonbaar: false,
        waarom: 'een netto contante waarde vraagt een investering EN een jaarlijkse besparing; '
          + (inv?.waarom || besp?.waarom || 'die zijn hier niet beide vastgesteld'),
      };
    }
    const n = AANNAMES.levensduurJaar.waarde;
    const i = AANNAMES.disconteringsvoet.waarde;
    /* De contante waarde van een gelijke jaarlijkse stroom: de
       annuïteitenfactor. Uitgeschreven in plaats van als formule, zodat een
       lezer hem kan narekenen. */
    const factor = (1 - (1 + i) ** -n) / i;
    const contant = besp.bedrag * factor;
    return {
      toonbaar: true,
      bedrag: Math.round(contant - inv.bedrag),
      eenheid: 'euro',
      stappen: [
        { wat: 'Investering', waarde: inv.bedrag, eenheid: 'euro' },
        { wat: 'Besparing per jaar', waarde: besp.bedrag, eenheid: 'euro' },
        { wat: `Beschouwingsperiode`, waarde: n, eenheid: 'jaar', bron: AANNAMES.levensduurJaar.waarom },
        { wat: 'Disconteringsvoet', waarde: i, eenheid: 'deel per jaar', bron: AANNAMES.disconteringsvoet.waarom },
        { wat: 'Annuïteitenfactor', waarde: Number(factor.toFixed(3)), bron: `(1 − (1 + ${i})^−${n}) ÷ ${i}` },
        { wat: 'Netto contante waarde', waarde: Math.round(contant - inv.bedrag), eenheid: 'euro', nadruk: true },
      ],
      prijsversie: financieel.prijsversie,
      herkomst: HERKOMSTKLASSE.BEREKEND,
      grondslag: `De contante waarde van ${n} jaar besparing bij ${Math.round(i * 100)} % disconteringsvoet, `
        + 'minus de investering. ZONDER degradatie van de installatie, zonder prijsstijging van '
        + 'elektriciteit, zonder restwaarde en zonder fiscale regelingen. Drie van die vier zouden '
        + 'de uitkomst gunstiger maken; zij staan er niet in omdat zij niet zijn vastgesteld.',
    };
  })();

  /* En de gevoeligheid van de NCW voor de disconteringsvoet zelf, want dat is
     de aanname waar zij het hardst op reageert. */
  if (ncw.toonbaar) {
    for (const i of [0.03, 0.06, 0.09]) {
      const n = AANNAMES.levensduurJaar.waarde;
      const factor = (1 - (1 + i) ** -n) / i;
      gevoeligheid.push({
        aanname: 'disconteringsvoet', waarde: i,
        netto_contante_waarde: Math.round(financieel.besparing.bedrag * factor - financieel.investeringsindicatie.bedrag),
        toonbaar: true,
      });
    }
  }

  /* ============================================================================
     DE VERMOGENSBESPARING IS NIET TE WAARDEREN, EN DAT IS EEN GEMETEN GAT
     ----------------------------------------------------------------------------
     §8 noemt "Vermogensbesparing" als een van de twintig onderwerpen van een
     businesscase. De dimensionering levert hem: bij het kantoorpand van
     Utrechtseweg 310 tipt de batterij 62 kW van de piek af, en dat brengt de
     piek van 310 kW terug tot 248 kW — onder het gecontracteerde vermogen van
     250 kW.

     WAT HET IN EURO'S SCHEELT, IS NIET VAST TE STELLEN. Gemeten over alle 32
     posten van `data/prijzen/prijsstaffels.json`: er is GEEN post die een kW
     gecontracteerd transportvermogen een prijs geeft. De veertien posten die
     een kW of een vermogen noemen gaan over investeringen (per kWp, per kW
     laadvermogen) of over SPRILA-subsidie per station.

     DAARDOOR LEEST DE UITKOMST SCHEEF, en dat is zichtbaar in de scenario's:
     zonder batterij daalt de terugverdientijd van 16,0 naar 9,1 jaar, omdat de
     batterij € 50.840 kost en in dit model niets opbrengt. De batterij
     verdient zich terug op de netbeheerkosten die zij uitspaart, en precies
     dat bedrag kent het register niet.

     DIT STAAT HIER ALS GAT EN NIET ALS AANNAME. Een tarief per kW verzinnen
     zou de batterij rendabel maken met een getal dat niemand heeft
     vastgesteld, en dat is het enige wat deze laag nergens doet. Wat er wél
     staat is de FYSIEKE besparing, met de vermelding dat de waardering
     ontbreekt en welke post daarvoor nodig is. */
  const vermogensbesparing = (() => {
    if (!peak.ok) {
      return { toonbaar: false, waarom: peak.waarom, ontbreekt: peak.ontbreekt || [] };
    }
    return {
      toonbaar: true,
      kw: peak.vermogensbesparing_kw,
      piek_nu_kw: peak.piek_nu_kw,
      piek_na_kw: peak.piek_na_kw,
      onder_contract: peak.onder_contract,
      /* Geen bedrag. Met de reden, en met de post die ervoor nodig is. */
      bedrag: null,
      waarom_geen_bedrag:
        'Het register kent geen prijs per kW gecontracteerd transportvermogen. Gemeten over alle 32 '
        + 'posten: geen enkele waardeert een vermogensbesparing. Daardoor telt deze besparing niet mee '
        + 'in de terugverdientijd, en leest een batterij in dit model ongunstiger dan zij is.',
      benodigde_post: 'een post `netbeheerkosten_per_kw_per_jaar` (euro per kW per jaar), '
        + 'of de werkelijke tariefstructuur van de netbeheerder van deze locatie',
      herkomst: HERKOMSTKLASSE.BEREKEND,
    };
  })();

  const ontbreekt = [...new Set([
    ...(pv.ontbreekt || []), ...(pk.ontbreekt || []), ...(bat.ontbreekt || []),
    ...(peak.ontbreekt || []), ...(eg.ontbreekt || []),
  ])];

  return {
    ok: true,
    niveau: ns.hoogste_niveau,
    niveaulabel: ns.hoogste_label,
    dimensies,
    invoer,
    financieel,
    netto_contante_waarde: ncw,
    vermogensbesparing,
    scenarios,
    gevoeligheid,
    aannames: AANNAMES,
    /* ======================================================================
       DE VOORBEHOUDEN DIE UIT DE NIVEAUSTAND KOMEN
       ----------------------------------------------------------------------
       Niet elke vereiste van niveau 3 wordt door de aanvrager aangeleverd.
       `dakconstructie` komt uit de DAKMODULE van de eerste rapportage: die
       meet het oppervlak, niet de draagkracht. Zo'n vereiste reist met zijn
       grens mee, en die grens hoort in de uitkomst te staan en niet alleen in
       de laag waar hij is vastgesteld.

       HET VERSCHIL MET `ontbreekt`: wat ontbreekt, blokkeert; een voorbehoud
       reist mee. Een businesscase die zijn voorbehouden laat vallen, is
       stiller dan de rapportage waarop hij rust — en dat is precies het
       omgekeerde van wat deze architectuur belooft.
       ==================================================================== */
    voorbehouden: ns.voorbehouden || [],
    ontbreekt,
    /* DE BRUG TERUG. Wat er nog nodig is om deze businesscase te verbeteren,
       met het gevolg erbij. Dit is dezelfde lijst die niveau 2 toont. */
    nog_nodig: ns.nog_nodig,
    ontsluit_nog: ns.ontsluit_nog,
    niveaustand: ns,
  };
}
