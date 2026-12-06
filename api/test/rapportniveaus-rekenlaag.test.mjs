/* ============================================================================
   TOETS — DE REKENLAAG VAN NIVEAU 3: CONFIGURATIE, DEKKING EN TWEE GATEN
   ----------------------------------------------------------------------------
   §55 van de opdracht: "Maak alle relevante financiële parameters
   configureerbaar", met Rendementsparameters, Scenario's en
   Gevoeligheidsanalyses er met naam bij. §8 niveau 3 noemt twintig onderwerpen
   en één bindende regel: "Gebruik uitsluitend goedgekeurde financiële
   parameters."

   WAT ER OP 3 EN 4 DECEMBER 2026 IS GEMETEN, en wat elke toets hieronder
   afdwingt:

   1. DE RENDEMENTSPARAMETERS WAREN CONSTANTEN. Levensduur 15 jaar en
      disconteringsvoet 0,06 stonden bevroren in de module, terwijl de netto
      contante waarde volledig op die twee beweegt.
   2. DE SCENARIO'S EN DE GEVOELIGHEIDSASSEN WAREN LITERALS: drie scenario's,
      vier eigengebruikspunten en drie disconteringsvoeten, alle als lijst in
      de code.
   3. SUBSIDIES WAREN ONBEREIKBAAR. `subsidiebedrag()` weigert zonder
      `bedrijfsgrootte`; het woord kwam buiten `financieel.mjs` en zijn eigen
      toetsen in de HELE keten niet voor. De SPRILA-posten staan wél op
      GOEDGEKEURD. Er was dus geen weg waarlangs een subsidiebedrag in een
      businesscase kon komen.
   4. FINANCIERING BESTOND NIET. Geen prijspost, geen rekenlaag, geen veld.
   5. DE DEKKING VAN DE TWINTIG ONDERWERPEN WAS NIET TE LEZEN. Twee lezers van
      de opdracht kwamen op een ANDER getal — 'tien van de twintig' tegenover
      'negen van de twintig'. Zonder een dekkingsveld in de uitkomst is dat
      niet na te meten.

   DE BEDRAGEN ZIJN TOETSWAARDEN, geen prijslijst van Vibe Energy.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

const bc = await import('../../scripts/rapport/businesscase.mjs');
const {
  businesscase, rendementsparameters, keurScenarios, keurGevoeligheid,
  financiering, waardeerVermogensbesparing, onderwerpdekking,
  ONDERWERPEN_NIVEAU3, ONDERWERPSTATUS, AANNAMES, SCENARIOS_STANDAARD,
  GEVOELIGHEID_STANDAARD,
} = bc;
const { projectregister } = await import('../../scripts/rapport/financieel/projectprijzen.mjs');
const { vandaag } = await import('../../scripts/rapport/financieel.mjs');

const OP = vandaag();

const RAPPORT = {
  modules: [{
    sleutel: 'dak', status: 'GEREED',
    blokken: [{ soort: 'kenmerken', regels: [{ label: 'Dakoppervlak', waarde: '800 m²' }] }],
  }],
};

const PRIJZEN = {
  pv_investering_per_kwp: 620,
  onderhoud_pv_per_kwp_per_jaar: 9,
  verzekering_deel_van_investering_per_jaar: 0.004,
  elektriciteitstarief_afname_per_kwh: 0.19,
  teruglevertarief_per_kwh: 0.05,
  batterij_investering_per_kwh: 410,
  ems_investering_per_locatie: 8500,
  monitoring_per_locatie_per_jaar: 480,
  laadstation_ac_investering_per_stuk: 2400,
  laadstation_dc_investering_per_kw: 700,
};

const GEGEVENS = {
  aansluiting: '3x80A', transportvermogen_kw: 250, jaarverbruik_kwh: 480000,
  teruglevering_kwh: 12000,
  energiefacturen: { naam: 'jaarnota.pdf', bytes: 220000 },
  kwartierdata: { naam: 'kwartier.csv', bytes: 1800000, regels: 35040 },
  bestaande_zonnepanelen: 0, bestaande_batterij_kwh: 0, ems_aanwezig: false,
  laadinfrastructuur: [{ soort: 'AC 22 kW', aantal: 2, vermogen_kw: 22 }],
  klimaatinstallaties: [{ soort: 'luchtbehandeling', bouwjaar: 2015, vermogen_kw: 40 }],
};

function register() {
  const r = projectregister({ prijzen: PRIJZEN, project: 'toets', door: 'de toetssuite', op: OP });
  assert.ok(r.ok, `het proefregister kon niet worden gebouwd: ${r.waarom}`);
  return r.register;
}

function geval(extra = {}) {
  return businesscase({
    rapport: RAPPORT, gegevens: GEGEVENS, analyse: { piek_kw: 310 },
    opbrengstPerKwp: 950, register: register(), op: OP, ...extra,
  });
}

/* ============================================================================
   1 · DE RENDEMENTSPARAMETERS
   ========================================================================== */
describe('de rendementsparameters zijn configureerbaar, met een naam erop', () => {
  test('zonder opgaaf rekent de businesscase met de ontwerpwaarden', () => {
    const uit = geval();
    assert.equal(uit.ok, true, uit.waarom);
    assert.equal(uit.aannames.levensduurJaar.waarde, AANNAMES.levensduurJaar.waarde);
    assert.equal(uit.aannames.disconteringsvoet.waarde, AANNAMES.disconteringsvoet.waarde);
    assert.deepEqual(uit.parameterafwijkingen.gewijzigd, []);
    assert.equal(uit.parameterafwijkingen.vastgesteld_door, null);
  });

  test('MET opgaaf beweegt de netto contante waarde werkelijk mee', () => {
    /* DE HAAK DIE AANTOONT DAT DE PARAMETER AANKOMT. Een parameter die wordt
       aangenomen maar niet gebruikt, leest als configuratie en is er geen.
       Een hogere disconteringsvoet en een langere periode geven een ANDERE
       NCW; blijft hij gelijk, dan is de waarde ergens blijven liggen. */
    const standaard = geval();
    const anders = geval({
      parameters: { levensduurJaar: 20, disconteringsvoet: 0.08 },
      parameters_door: 'D. Directie',
    });
    assert.equal(anders.ok, true, anders.waarom);
    assert.equal(anders.aannames.levensduurJaar.waarde, 20);
    assert.equal(anders.aannames.disconteringsvoet.waarde, 0.08);
    assert.deepEqual(anders.parameterafwijkingen.gewijzigd.sort(), ['disconteringsvoet', 'levensduurJaar']);
    assert.equal(anders.parameterafwijkingen.vastgesteld_door, 'D. Directie');
    assert.notEqual(anders.netto_contante_waarde.bedrag, standaard.netto_contante_waarde.bedrag,
      'de netto contante waarde veranderde niet; dan is de parameter niet aangekomen');
    const stap = anders.netto_contante_waarde.stappen.find((s) => s.wat === 'Disconteringsvoet');
    assert.equal(stap.waarde, 0.08);
    assert.match(stap.bron, /D\. Directie/,
      'de grond van de parameter noemt niet wie hem heeft vastgesteld');
  });

  test('ZONDER naam wordt een afwijkende parameter geweigerd', () => {
    const uit = geval({ parameters: { disconteringsvoet: 0.02 } });
    assert.equal(uit.ok, false,
      'een afwijkende disconteringsvoet kwam door zonder dat iemand hem vaststelde; dan is niet na '
      + 'te gaan wie de uitkomst gunstiger heeft gezet');
    assert.match(uit.waarom, /`door` is verplicht/);
  });

  test('een waarde buiten zijn grens en een onbekende sleutel zijn FOUTEN', () => {
    for (const waarden of [
      { disconteringsvoet: 0 }, { disconteringsvoet: 0.9 },
      { levensduurJaar: 400 }, { levensduurJaar: 0 },
      { rentevoet: 0.05 }, { afbouwPiekDeel: 2 },
    ]) {
      const uit = rendementsparameters({ waarden, door: 'D. Directie', op: OP });
      assert.equal(uit.ok, false, `${JSON.stringify(waarden)} werd aangenomen`);
    }
    /* EEN GENEGEERDE PARAMETER LEEST ALS EEN AFDWINGING EN IS ER GEEN: een
       onbekende sleutel hoort een fout te zijn en geen stilte. */
    const typefout = rendementsparameters({ waarden: { disconteringvoet: 0.08 }, door: 'D. Directie' });
    assert.equal(typefout.ok, false);
    assert.match(typefout.waarom, /geen rendementsparameter/);
  });

  test('dezelfde waarde als de ontwerpwaarde is geen afwijking', () => {
    /* HET VERSCHIL TUSSEN 'GELIJK' EN 'VERSCHOVEN'. Wie de ontwerpwaarde
       opnieuw opgeeft, verschuift niets, en dan hoort er ook geen afwijking in
       de uitkomst te staan. */
    const uit = rendementsparameters({
      waarden: { disconteringsvoet: AANNAMES.disconteringsvoet.waarde }, door: 'D. Directie',
    });
    assert.equal(uit.ok, true);
    assert.deepEqual(uit.gewijzigd, []);
    assert.equal(uit.vastgesteld_door, null);
  });
});

/* ============================================================================
   2 · DE SCENARIO'S EN DE GEVOELIGHEIDSASSEN
   ========================================================================== */
describe("de scenario's en de gevoeligheidsassen zijn configuratie", () => {
  test('zonder opgaaf blijven de drie scenario\'s en de zeven punten staan', () => {
    const uit = geval();
    assert.equal(uit.scenarios.length, SCENARIOS_STANDAARD.length);
    assert.deepEqual(uit.scenarios.map((s) => s.naam), SCENARIOS_STANDAARD.map((s) => s.naam));
    assert.deepEqual(uit.configuratie.gevoeligheid.eigengebruiksdeel, [...GEVOELIGHEID_STANDAARD.eigengebruiksdeel]);
    assert.equal(uit.configuratie.standaard, true);
  });

  test('een EIGEN scenario wordt doorgerekend en levert een ander getal', () => {
    const uit = geval({
      scenarios: [{ naam: 'kwart dak', pv_deel: 0.25 }, { naam: 'zonder batterij', batterij: false }],
    });
    assert.equal(uit.ok, true, uit.waarom);
    assert.deepEqual(uit.scenarios.map((s) => s.naam), ['kwart dak', 'zonder batterij']);
    for (const s of uit.scenarios) {
      assert.equal(typeof s.terugverdientijd_jaar, 'number', `scenario '${s.naam}' draagt geen getal`);
    }
    const uniek = new Set(uit.scenarios.map((s) => s.investering));
    assert.equal(uniek.size, 2, 'de twee scenario\'s leveren dezelfde investering; de mutatie kwam niet aan');
    assert.equal(uit.configuratie.standaard, false);
  });

  test('een EIGEN gevoeligheidsas verschuift de punten werkelijk', () => {
    const uit = geval({ gevoeligheid: { disconteringsvoet: [0.04, 0.08, 0.12] } });
    const dv = uit.gevoeligheid.filter((g) => g.aanname === 'disconteringsvoet').map((g) => g.waarde);
    assert.deepEqual(dv, [0.04, 0.08, 0.12]);
    /* En de eigen as vervangt alleen zichzelf; de andere blijft staan. */
    const eg = uit.gevoeligheid.filter((g) => g.aanname === 'eigengebruiksdeel').map((g) => g.waarde);
    assert.deepEqual(eg, [...GEVOELIGHEID_STANDAARD.eigengebruiksdeel]);
  });

  test('een onbekende as of een onbekende scenario-as is een FOUT', () => {
    assert.equal(keurGevoeligheid({ rentevoet: [0.05] }).ok, false);
    assert.equal(keurScenarios([{ naam: 'raar', dakoppervlak: 2 }]).ok, false);
    assert.equal(keurScenarios([{ naam: 'leeg' }]).ok, false, 'een scenario dat niets verschuift is geen scenario');
    assert.equal(keurScenarios([{ pv_deel: 0.5 }]).ok, false, 'een scenario zonder naam');
    assert.equal(keurScenarios([{ naam: 'buiten', pv_deel: 50 }]).ok, false);
    const uit = geval({ scenarios: [{ naam: 'raar', dakoppervlak: 2 }] });
    assert.equal(uit.ok, false, 'een onbekende scenario-as werd stil genegeerd');
  });

  test('een LEGE scenariolijst is een keuze en geen ontbrekende opgaaf', () => {
    /* HET VERSCHIL TUSSEN NIETS OPGEVEN EN UITDRUKKELIJK GEEN. `null` geeft de
       standaard; `[]` geeft er geen. Zou `[]` als 'niets opgegeven' lezen, dan
       is de keuze niet te maken. */
    assert.equal(keurScenarios(null).scenarios.length, SCENARIOS_STANDAARD.length);
    assert.deepEqual(keurScenarios([]).scenarios, []);
    const uit = geval({ scenarios: [] });
    assert.deepEqual(uit.scenarios, []);
  });
});

/* ============================================================================
   3 · SUBSIDIES — HET GAT DAT NIEMAND ZAG
   ========================================================================== */
describe('het subsidiebedrag is bereikbaar vanuit een businesscase', () => {
  test('zonder bedrijfsgrootte is er geen bedrag, MET bedrijfsgrootte wel', () => {
    /* GEMETEN GAT. De SPRILA-posten staan op GOEDGEKEURD, maar
       `subsidiebedrag()` weigert zonder bedrijfsgrootte — en geen enkele laag
       in de keten gaf die mee. Een onderwerp van §8 was dus onbereikbaar
       terwijl de prijzen er al stonden. */
    const zonder = geval();
    assert.equal(zonder.financieel.subsidiebedrag.toonbaar, false);
    assert.match(zonder.financieel.subsidiebedrag.waarom, /mkb/);

    const met = geval({ bedrijfsgrootte: 'mkb' });
    assert.equal(met.financieel.subsidiebedrag.toonbaar, true,
      `het subsidiebedrag blijft onbereikbaar: ${met.financieel.subsidiebedrag.waarom}`);
    assert.ok(met.financieel.subsidiebedrag.bedrag > 0);
    assert.equal(met.invoer.bedrijfsgrootte, 'mkb');
  });

  test('mkb en grootbedrijf geven een VERSCHILLEND bedrag', () => {
    /* De staffel verschilt tussen de twee; waren de bedragen gelijk, dan kwam
       de opgaaf niet aan. */
    const a = geval({ bedrijfsgrootte: 'mkb' }).financieel.subsidiebedrag.bedrag;
    const b = geval({ bedrijfsgrootte: 'grootbedrijf' }).financieel.subsidiebedrag.bedrag;
    assert.notEqual(a, b);
  });

  test('een onbekende bedrijfsgrootte wordt geweigerd en niet stil weggelaten', () => {
    const uit = geval({ bedrijfsgrootte: 'middelgroot' });
    assert.equal(uit.ok, false,
      'een typefout in de bedrijfsgrootte kwam als "geen subsidie" aan; dat is commercieel het '
      + 'duurste foute antwoord dat deze laag kan geven');
    assert.match(uit.waarom, /geen bedrijfsgrootte/);
  });
});

/* ============================================================================
   4 · FINANCIERING
   ========================================================================== */
describe('de financieringslaag rekent, maar verzint geen rentevoet', () => {
  const investering = { toonbaar: true, bedrag: 100000, eenheid: 'euro' };
  const besparing = { toonbaar: true, bedrag: 12000, eenheid: 'euro per jaar' };

  test('zonder voorwaarden is er geen jaarlast, met de reden en de benodigde post', () => {
    const g = financiering({ investering, besparing, voorwaarden: null });
    assert.equal(g.toonbaar, false);
    assert.ok(g.ontbreekt.length);
    assert.ok(g.benodigde_post, 'de weigering hoort te zeggen WAT er nodig is');
  });

  test('een annuïteit van tien jaar bij 5 % is met de hand na te rekenen', () => {
    /* MET DE HAND: 100.000 × 0,05 ÷ (1 − 1,05^−10) = 12.950,46 → 12.950.
       Schuift de formule, dan valt deze haak om. */
    const g = financiering({
      investering, besparing,
      voorwaarden: { rentevoet: 0.05, looptijd_jaar: 10, door: 'D. Directie' },
    });
    assert.equal(g.toonbaar, true, g.waarom);
    assert.equal(g.bedrag, 12950);
    assert.equal(g.looptijd_jaar, 10);
    assert.equal(g.rentelast_totaal, 29505);
    assert.equal(g.dekking.sluitend, false, '12.000 besparing dekt 12.950 jaarlast niet');
    assert.equal(g.dekking.saldo_per_jaar, -950);
    assert.equal(g.vastgesteld_door, 'D. Directie');
    assert.match(g.grondslag, /ZONDER fiscale aftrekbaarheid/,
      'wat er NIET in zit hoort erbij te staan');
  });

  test('bij een rentevoet van nul deelt de formule niet door nul', () => {
    const g = financiering({
      investering, besparing,
      voorwaarden: { rentevoet: 0, looptijd_jaar: 10, door: 'D. Directie' },
    });
    assert.equal(g.toonbaar, true, g.waarom);
    assert.equal(g.bedrag, 10000, '100.000 over tien jaar zonder rente is 10.000 per jaar');
    assert.equal(g.rentelast_totaal, 0);
  });

  test('voorwaarden zonder naam, met een onmogelijke looptijd of vorm worden geweigerd', () => {
    for (const voorwaarden of [
      { rentevoet: 0.05, looptijd_jaar: 10 },
      { rentevoet: 0.05, looptijd_jaar: 0, door: 'D' },
      { rentevoet: 0.05, looptijd_jaar: 99, door: 'D. Directie' },
      { rentevoet: 2, looptijd_jaar: 10, door: 'D. Directie' },
      { rentevoet: 0.05, looptijd_jaar: 10, door: 'D. Directie', vorm: 'crowdfunding' },
    ]) {
      const g = financiering({ investering, besparing, voorwaarden });
      assert.equal(g.toonbaar, false, `${JSON.stringify(voorwaarden)} werd aangenomen`);
    }
  });

  test('de businesscase draagt de financiering, en zonder voorwaarden met de reden', () => {
    const zonder = geval();
    assert.equal(zonder.financiering.toonbaar, false);
    const met = geval({
      bedrijfsgrootte: 'mkb',
      financieringsvoorwaarden: { rentevoet: 0.055, looptijd_jaar: 10, door: 'D. Directie' },
    });
    assert.equal(met.financiering.toonbaar, true, met.financiering.waarom);
    assert.ok(met.financiering.bedrag > 0);
  });
});

/* ============================================================================
   5 · DE WAARDERING VAN DE VERMOGENSBESPARING
   ========================================================================== */
describe('de vermogensbesparing krijgt een bedrag of een reden', () => {
  test('zonder tarief blijft het bedrag null, met de post die ervoor nodig is', () => {
    const uit = geval();
    const v = uit.vermogensbesparing;
    assert.equal(v.toonbaar, true);
    assert.equal(v.kw, 62);
    assert.equal(v.bedrag, null, 'een bedrag zonder tarief zou verzonnen zijn');
    assert.match(v.waarom_geen_bedrag, /geen prijs per kW/);
    assert.ok(v.benodigde_post);
  });

  test('MET een opgegeven tarief komt er een bedrag, met markering en bron', () => {
    const uit = geval({
      netbeheertarief: { euro_per_kw_per_jaar: 42, door: 'D. Directie', bron: 'tariefblad netbeheerder 2026' },
    });
    const v = uit.vermogensbesparing;
    assert.equal(v.bedrag, 62 * 42, '62 kW à 42 euro is met de hand 2.604 euro per jaar');
    assert.ok(v.markering, 'een bedrag op een eigen opgaaf hoort zijn markering te dragen');
    assert.equal(v.vastgesteld_door, 'D. Directie');
    assert.match(v.bron, /tariefblad/);
    assert.match(v.grondslag, /NIET in het prijsregister/,
      'de grondslag hoort te zeggen dat dit geen prijs van Vibe Energy is');
  });

  test('een tarief zonder naam, zonder bron of met een onmogelijk bedrag levert GEEN bedrag', () => {
    for (const tarief of [
      { euro_per_kw_per_jaar: 42 },
      { euro_per_kw_per_jaar: 42, door: 'D. Directie' },
      { euro_per_kw_per_jaar: 42, bron: 'tariefblad' },
      { euro_per_kw_per_jaar: 0, door: 'D. Directie', bron: 'tariefblad' },
      { euro_per_kw_per_jaar: -5, door: 'D. Directie', bron: 'tariefblad' },
      { euro_per_kw_per_jaar: 50000, door: 'D. Directie', bron: 'tariefblad' },
      { euro_per_kw_per_jaar: 'tweeënveertig', door: 'D. Directie', bron: 'tariefblad' },
    ]) {
      const w = waardeerVermogensbesparing({ kw: 62, tarief, op: OP });
      assert.equal(w.bedrag, null, `${JSON.stringify(tarief)} leverde toch een bedrag op`);
      assert.ok(w.waarom_geen_bedrag && w.benodigde_post);
    }
  });
});

/* ============================================================================
   6 · DE DEKKING VAN DE TWINTIG ONDERWERPEN
   ========================================================================== */
describe('de uitkomst zegt zelf welk onderwerp van §8 niveau 3 er in staat', () => {
  test('alle twintig onderwerpen staan erin, precies één keer', () => {
    const uit = geval();
    assert.ok(uit.onderwerpen, 'de uitkomst draagt geen dekkingsveld; dan is de dekking niet te meten');
    assert.equal(uit.onderwerpen.van, 20);
    assert.equal(uit.onderwerpen.regels.length, 20);
    assert.deepEqual(uit.onderwerpen.regels.map((r) => r.onderwerp), [...ONDERWERPEN_NIVEAU3]);
    assert.equal(new Set(uit.onderwerpen.regels.map((r) => r.onderwerp)).size, 20);
  });

  test('elke status is een status die de bron kent', () => {
    const toegestaan = new Set(Object.values(ONDERWERPSTATUS));
    for (const r of geval().onderwerpen.regels) {
      assert.ok(toegestaan.has(r.status), `'${r.onderwerp}' draagt status '${r.status}'`);
    }
  });

  test('een GEWAARDEERD onderwerp draagt werkelijk een bedrag in de uitkomst', () => {
    /* DE ANTI-FICTIEHAAK. Een dekkingstabel die een status OPSCHRIJFT in plaats
       van hem te MÉTEN, is een toelichting die iets anders belooft dan de code
       doet. Daarom wordt elke GEWAARDEERD-regel hier tegen de uitkomst zelf
       gelegd. */
    const uit = geval({
      bedrijfsgrootte: 'mkb',
      netbeheertarief: { euro_per_kw_per_jaar: 42, door: 'D. Directie', bron: 'tariefblad 2026' },
      financieringsvoorwaarden: { rentevoet: 0.05, looptijd_jaar: 10, door: 'D. Directie' },
    });
    const bedrag = {
      Investeringskosten: () => uit.financieel.investeringsindicatie.bedrag,
      'Operationele kosten': () => uit.financieel.exploitatiekosten.bedrag,
      Energiebesparing: () => uit.financieel.besparing.bedrag,
      Vermogensbesparing: () => uit.vermogensbesparing.bedrag,
      Subsidies: () => uit.financieel.subsidiebedrag.bedrag,
      Financiering: () => uit.financiering.bedrag,
      Terugverdientijd: () => uit.financieel.terugverdientijd.bedrag,
      'Netto contante waarde': () => uit.netto_contante_waarde.bedrag,
    };
    let gemeten = 0;
    for (const r of uit.onderwerpen.regels) {
      if (r.status !== ONDERWERPSTATUS.GEWAARDEERD) continue;
      if (!bedrag[r.onderwerp]) continue;
      assert.equal(typeof bedrag[r.onderwerp](), 'number',
        `'${r.onderwerp}' leest als GEWAARDEERD maar draagt geen getal in de uitkomst`);
      gemeten += 1;
    }
    assert.ok(gemeten >= 6, `er zijn maar ${gemeten} gewaardeerde onderwerpen nagemeten; dan meet deze haak te weinig`);
  });

  test('ONTBREEKT en NIET_VAN_TOEPASSING zijn niet hetzelfde', () => {
    /* HET VERSCHIL BEPAALT OF IEMAND ER IETS MEE MOET. Een oplossing waarvoor
       de klant gegevens heeft aangeleverd en waar niets uitkomt, ONTBREEKT.
       Een oplossing waar geen enkel gegeven naar wijst, is niet aan de orde.
       Door elkaar halen is precies hoe een gat uit een telling verdwijnt. */
    const met = geval();
    const klimaat = met.onderwerpen.regels.find((r) => r.onderwerp === 'Klimaatoplossingen');
    assert.equal(klimaat.status, ONDERWERPSTATUS.ONTBREEKT,
      'er zijn klimaatinstallaties opgegeven; dan is dit onderwerp aan de orde en ONTBREEKT het');
    assert.ok(klimaat.ontbreekt.length, 'een ontbrekend onderwerp hoort te zeggen wat er nodig is');

    const zonderKlimaat = { ...GEGEVENS };
    delete zonderKlimaat.klimaatinstallaties;
    const zonder = businesscase({
      rapport: RAPPORT, gegevens: zonderKlimaat, analyse: { piek_kw: 310 },
      opbrengstPerKwp: 950, register: register(), op: OP,
    });
    const k2 = zonder.onderwerpen.regels.find((r) => r.onderwerp === 'Klimaatoplossingen');
    assert.equal(k2.status, ONDERWERPSTATUS.NIET_VAN_TOEPASSING,
      'zonder klimaatgegevens is dit onderwerp niet aan de orde en dus geen gat');
  });

  test('elk ONTBREKEND onderwerp zegt wat er nodig is', () => {
    const uit = geval();
    for (const r of uit.onderwerpen.regels) {
      if (r.status !== ONDERWERPSTATUS.ONTBREEKT) continue;
      assert.ok(r.waarom, `'${r.onderwerp}' ontbreekt zonder reden`);
    }
  });

  test('laadpleinontwerp is gedekt zodra er een laadplan is', () => {
    const zonder = geval();
    const een = zonder.onderwerpen.regels.find((r) => r.onderwerp === 'Laadpleinontwerp');
    assert.equal(een.status, ONDERWERPSTATUS.ONTBREEKT,
      'er is laadinfrastructuur opgegeven en geen plan; dan ontbreekt het ontwerp');

    const met = geval({ laadplan: { ac_11kw_duo: 3, dc: [{ vermogen_kw: 60, aantal: 1 }] } });
    const twee = met.onderwerpen.regels.find((r) => r.onderwerp === 'Laadpleinontwerp');
    /* DE EIGENSCHAP EN NIET DE KLASSE. Hier stond `GEDIMENSIONEERD` vastgepind,
       en dat was precies het GEBREK dat deze haak moest bewaken: §8 vraagt
       dimensionering ÉN waardering, en de dimensionering alleen was het halve
       antwoord. Sinds `investeringsindicatie()` haar bedragen per §8-onderwerp
       teruggeeft, is dit onderwerp GEWAARDEERD — en dan hield deze haak de
       reparatie tegen die zij bewaakte.
       Wat zij wél hoort te toetsen: met een plan is het onderwerp niet langer
       ONTBREEKT, en er staat een maat bij. */
    assert.notEqual(twee.status, ONDERWERPSTATUS.ONTBREEKT,
      'met een laadplan hoort dit onderwerp gedekt te zijn');
    assert.notEqual(twee.status, ONDERWERPSTATUS.NIET_VAN_TOEPASSING);
    assert.match(String(twee.bewijs), /station/, 'de dekking hoort het aantal stations te noemen');
    assert.equal(met.dimensies.laden.stations, 4, 'drie duopalen zijn drie stations, plus één DC-station');
    /* EN DE INVESTERING BEWEEGT MEE: `{bestaand: n}` leverde nul laadstappen op
       omdat de rekenkern `ac_*` en `dc` leest en niet `bestaand`. */
    const stappen = met.financieel.investeringsindicatie.stappen.map((s) => s.wat).join(' | ');
    assert.match(stappen, /AC-laadstations/, 'het laadplan komt niet in de investeringsindicatie');
    assert.match(stappen, /DC-laden/);
  });

  test('onderwerpdekking() meet aan de uitkomst en niet aan een vaste tabel', () => {
    /* Dezelfde functie op een KALE uitkomst hoort andere statussen te geven.
       Levert zij twee keer hetzelfde, dan leest zij haar eigen tabel. */
    const vol = geval({ bedrijfsgrootte: 'mkb' });
    const kaal = businesscase({ rapport: { modules: [] }, gegevens: { aansluiting: '3x80A' } });
    assert.equal(kaal.ok, true, kaal.waarom);
    const a = onderwerpdekking(vol);
    const b = onderwerpdekking(kaal);
    assert.notDeepEqual(a.telling, b.telling,
      'de dekking is voor een volledige en een lege businesscase gelijk; dan wordt zij niet gemeten');
    assert.equal(b.regels.length, 20);
  });

  test('een onbruikbaar laadplan is een weigering met de reden', () => {
    for (const laadplan of [
      { ac_22kw: 2 },
      { ac_11kw_duo: -1 },
      { ac_11kw_duo: 1.5 },
      { dc: [{ aantal: 2 }] },
      { ac_11kw_duo: 0 },
    ]) {
      const uit = geval({ laadplan });
      assert.equal(uit.ok, true, uit.waarom);
      assert.equal(uit.dimensies.laden.ok, false, `laadplan ${JSON.stringify(laadplan)} werd aangenomen`);
      assert.ok(uit.dimensies.laden.waarom);
    }
  });
});
