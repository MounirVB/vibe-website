/* ============================================================================
   TOETS — HET COLLECTIEVE ENERGIEPROJECT (FA §15)
   ----------------------------------------------------------------------------
   HET GEMETEN DEFECT DAT DEZE TOETS BEWAAKT, 5 december 2026. Een collectieve
   reis (`vastgoedtype` 'gebied' of 'bedrijventerrein') kon niveau 3 NIET
   bereiken, met ALLE zeventien §8-gegevens aangeleverd. Niet door een
   ontbrekend gegeven, maar doordat `NIVEAUVEREISTEN[3]` `dakconstructie` eist
   en die vereiste alleen uit de DAKMODULE te vervullen is — een module die
   `MODULES` voor `entiteit: 'gebied'` uitsluit.

     vóór de reparatie   gebied → niveau 2, niveau 3 mist ['dakconstructie']
     na de reparatie     gebied → niveau 3

   DRIE DINGEN DIE DEZE TOETS MET OPZET NIET DOET.

   1. ZIJ PINT GEEN AANTAL. Niet het aantal collectieve gegevens, niet het
      aantal vereisten, niet het aantal voorbehouden. Acht keer heeft in deze
      boom een vastgepind getal de reparatie tegengehouden die het moest
      bewaken. Wat hier wordt getoetst is de EIGENSCHAP: elke vereiste heeft een
      vervuller, elk niveau is met de collectieve gegevens haalbaar, en geen
      enkel collectief gegeven vraagt een individuele aansluitcapaciteit.

   2. ZIJ LEEST HAAR VERWACHTING NIET UIT DE LAAG DIE ZIJ TOETST, waar dat de
      toets zinloos zou maken. `dakconstructie` staat hieronder als LITERAL:
      zou de toets de vereistenlijst uit `collectief.mjs` lezen en daarin naar
      'dak' zoeken, dan keurt zij elke lijst goed — ook een lijst die hem weer
      bevat onder een andere naam.

   3. ZIJ MEET DE GRENS VAN §15 EN NIET ALLEEN DE REPARATIE. "Verzin geen
      individuele aansluitgegevens of collectieve contractrechten" is een
      verbod, en een verbod is alleen te toetsen door te proberen het te
      overtreden: een deelnemersveld met een capaciteit erin, en een
      contractrecht dat uit stilte als 'bestaat' leest.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  COLLECTIEVE_GEGEVENS, COLLECTIEVE_NIVEAUVEREISTEN, COLLECTIEF_VERVULT,
  COLLECTIEVE_NIVEAULABEL, COLLECTIEVE_ENTITEIT, REKENKAART, ONBEKEND,
  COLLECTIEVE_VEREISTEN,
  collectiefVereistVoor, collectieveRekeninvoer, collectieveVoorbehouden,
  drietalligeKeuze, isCollectief, vastgoedtypeUit,
  sleutelsVoorVereiste, vereistenZonderVervuller, vereistenaamAlsSleutel,
} from '../collectief.mjs';
import { ONTSLUIT, VORM, stand, voortgang, valideer, gegevensVoor } from '../niveaus.mjs';
import { NIVEAU, NIVEAUVEREISTEN, beoordeelNiveau } from '../kwalificatie.mjs';
import { VASTGOEDTYPEN } from '../contracten.mjs';
import { MODULES } from '../modules.mjs';
import { businesscase } from '../businesscase.mjs';

/* ============================================================================
   DE HULPSTUKKEN
   ----------------------------------------------------------------------------
   `GEBIEDSMODULES` is de modulelijst zoals de engine haar voor een
   gebiedsrapportage oplevert: `dak` en `gebouwkenmerken` staan op
   `nietBijEntiteit: ['gebied', 'portefeuille']` en komen er dus niet in voor.
   Dat wordt hieronder ook los getoetst, zodat deze opzet niet zelf de aanname
   draagt die de toets moet bewijzen.
   ========================================================================== */
const GEBIEDSMODULES = MODULES
  .filter((m) => !(m.nietBijEntiteit || []).includes(COLLECTIEVE_ENTITEIT))
  .filter((m) => !m.alleenBijEntiteit || m.alleenBijEntiteit.includes(COLLECTIEVE_ENTITEIT))
  .map((m) => ({ sleutel: m.sleutel, status: 'GEREED' }));

const PANDMODULES = MODULES
  .filter((m) => !(m.nietBij || []).includes('industrie'))
  .filter((m) => !m.alleenBijEntiteit || m.alleenBijEntiteit.includes('pand'))
  .map((m) => ({ sleutel: m.sleutel, status: 'GEREED' }));

const rapportGebied = (type = 'bedrijventerrein') => ({
  rapport_id: 'T-COLL', vastgoedtype: type, modules: GEBIEDSMODULES,
});
const rapportPand = () => ({ rapport_id: 'T-PAND', vastgoedtype: 'industrie', modules: PANDMODULES });

/* Een VOLLEDIGE collectieve opgave: precies de gegevens die de collectieve
   vereisten vervullen, afgeleid uit de vervulkaart zodat deze opzet niet
   verouderd raakt zodra er een vereiste bijkomt. */
const COLLECTIEVE_WAARDEN = {
  deelnemers: [
    { naam: 'Bedrijf A', soort: 'logistiek', eigen_aansluiting: true, doet_mee: true },
    { naam: 'Bedrijf B', soort: 'productie', eigen_aansluiting: true, doet_mee: true },
  ],
  gezamenlijk_verbruik_kwh: 4200000,
  gezamenlijke_piek_kw: 900,
  collectief_transportvermogen_kw: 750,
  collectieve_opwek_kwp: 450,
  collectieve_batterij_kwh: 0,
  collectieve_laadinfrastructuur: [{ soort: 'ac', aantal: 8, vermogen_kw: 22, gedeeld_met: 'A en B' }],
  gezamenlijke_ems_sturing: 'niet_aanwezig',
  groepstransportovereenkomst: 'bestaat',
  collectieve_zeggenschap: 'cooperatie',
  kwartierdata: { naam: 'hub.csv', bytes: 1200000, regels: 35040 },
};

/** De opgave die precies de vereisten van `niveau` vervult, en niets meer. */
function opgaveVoor(niveau) {
  const uit = {};
  for (const vereiste of COLLECTIEVE_NIVEAUVEREISTEN[niveau]) {
    const [eerste] = COLLECTIEF_VERVULT[vereiste].gegevens;
    assert.ok(Object.hasOwn(COLLECTIEVE_WAARDEN, eerste),
      `deze toets heeft geen waarde voor '${eerste}'; vul COLLECTIEVE_WAARDEN aan`);
    uit[eerste] = COLLECTIEVE_WAARDEN[eerste];
  }
  return uit;
}

/* ==========================================================================
   1 · DE REPARATIE ZELF — EN ZIJ IS DE REGRESSIETOETS
   ========================================================================== */
describe('een collectief bereikt de collectieve businesscase', () => {
  for (const type of Object.keys(VASTGOEDTYPEN)
    .filter((t) => VASTGOEDTYPEN[t].entiteit === COLLECTIEVE_ENTITEIT)) {
    test(`'${type}' haalt niveau 3 met uitsluitend collectieve gegevens`, () => {
      const s = stand({ aangeleverd: COLLECTIEVE_WAARDEN, rapport: rapportGebied(type) });
      assert.equal(s.collectief, true, 'deze aanvraag hoort als collectief te worden gelezen');
      assert.deepEqual(s.fouten, [], 'geen van de collectieve gegevens mag een validatiefout geven');
      assert.equal(s.hoogste_niveau, NIVEAU.BUSINESSCASE,
        `niveau 3 is niet gehaald; ontbreekt nog: ${JSON.stringify(
          s.haalbaar.find((h) => h.niveau === NIVEAU.BUSINESSCASE)?.mist || [],
        )}`);
    });
  }

  test('GEEN enkele dakvereiste staat in de weg van een collectief', () => {
    /* DE LITERAL IS MET OPZET. Zou deze toets de naam uit de collectieve lijst
       lezen, dan keurt zij ook een lijst goed die hem weer bevat. */
    for (const niveau of Object.keys(COLLECTIEVE_NIVEAUVEREISTEN)) {
      assert.ok(!COLLECTIEVE_NIVEAUVEREISTEN[niveau].includes('dakconstructie'),
        `niveau ${niveau} van een collectief eist 'dakconstructie'; dat is de gebouwmodule `
        + 'waarvan §15 zegt dat een collectief er niet van mag afhangen');
    }
    /* En de individuele lijst houdt hem WEL: §15 neemt niets weg bij een pand. */
    assert.ok(NIVEAUVEREISTEN[NIVEAU.BUSINESSCASE].includes('dakconstructie'),
      'de individuele niveau-3-vereiste dakconstructie mag niet zijn verdwenen');
  });

  test('de dakmodule bestaat werkelijk niet bij de collectieve entiteit', () => {
    /* DE ANKERMETING ONDER DE HELE REPARATIE. Zou de dakmodule hier ooit WEL
       gaan draaien, dan is de collectieve vereistenlijst niet langer nodig en
       hoort deze toets om te vallen in plaats van stil groen te blijven. */
    const dak = MODULES.find((m) => m.sleutel === 'dak');
    assert.ok(dak, "de module 'dak' bestaat niet meer; deze toets heeft geen anker");
    assert.ok((dak.nietBijEntiteit || []).includes(COLLECTIEVE_ENTITEIT),
      `de dakmodule draait inmiddels wél bij entiteit '${COLLECTIEVE_ENTITEIT}'`);
    assert.ok(!GEBIEDSMODULES.some((m) => m.sleutel === 'dak'));
  });

  test('een pandaanvraag verandert niet: zelfde niveau, zelfde label, zelfde vereisten', () => {
    const PAND = {
      aansluiting: 'grootverbruik_tot_1750kVA',
      transportvermogen_kw: 1250,
      jaarverbruik_kwh: 1850000,
      bestaande_zonnepanelen: 0,
      energiefacturen: { naam: 'jaarnota.pdf', bytes: 240000 },
      kwartierdata: { naam: 'k.csv', bytes: 1200000, regels: 35040 },
    };
    const s = stand({ aangeleverd: PAND, rapport: rapportPand() });
    assert.equal(s.collectief, false);
    assert.equal(s.hoogste_niveau, NIVEAU.BUSINESSCASE);
    assert.ok(s.vervulde_vereisten.includes('dakconstructie'),
      'een pand hoort dakconstructie nog steeds uit de dakmodule te vervullen');
    assert.ok(s.voorbehouden.some((v) => v.vereiste === 'dakconstructie'),
      'het dakvoorbehoud van een pand mag niet zijn weggevallen');
  });

  test('de niveaus van een collectief hebben de namen die §15 zelf noemt', () => {
    const s = stand({ aangeleverd: COLLECTIEVE_WAARDEN, rapport: rapportGebied() });
    assert.equal(s.hoogste_label, COLLECTIEVE_NIVEAULABEL[NIVEAU.BUSINESSCASE]);
    assert.match(s.hoogste_label, /collectieve/i,
      'een collectief dossier mag zijn niveau niet "individueel" noemen');
    assert.match(COLLECTIEVE_NIVEAULABEL[NIVEAU.EERSTE_ANALYSE], /gebiedsverkenning/i);
    for (const n of Object.values(NIVEAU)) {
      assert.ok(!/individue/i.test(COLLECTIEVE_NIVEAULABEL[n] || ''),
        `het collectieve label van niveau ${n} draagt het woord 'individueel'`);
    }
  });
});

/* ==========================================================================
   2 · EEN VEREISTE ZONDER VERVULLER IS DE DEFECTKLASSE ZELF
   ========================================================================== */
describe('geen vereiste zonder vervuller, geen gegeven zonder plaats', () => {
  test('elke collectieve vereiste is door minstens één collectief gegeven te vervullen', () => {
    const sleutels = new Set([
      ...COLLECTIEVE_GEGEVENS.map((g) => g.sleutel),
      ...gegevensVoor(true).map((g) => g.sleutel),
    ]);
    for (const [niveau, lijst] of Object.entries(COLLECTIEVE_NIVEAUVEREISTEN)) {
      for (const vereiste of lijst) {
        const regel = COLLECTIEF_VERVULT[vereiste];
        assert.ok(regel, `vereiste '${vereiste}' (niveau ${niveau}) staat niet in COLLECTIEF_VERVULT`);
        assert.ok(regel.gegevens.length > 0,
          `vereiste '${vereiste}' heeft een LEGE vervullerslijst — precies de vorm van het defect `
          + 'dat §15 beschrijft');
        for (const s of regel.gegevens) {
          assert.ok(sleutels.has(s),
            `'${vereiste}' wijst naar gegeven '${s}', dat niet in de collectieve gegevensset staat`);
        }
      }
    }
  });

  test('elk niveau is met de vervullers van dat niveau werkelijk haalbaar', () => {
    /* NIET DE TELLING MAAR DE UITKOMST. Per niveau precies de eerste vervuller
       van elke vereiste aanleveren, en dan moet dat niveau halen. */
    for (const niveau of [NIVEAU.VERDIEPING, NIVEAU.BUSINESSCASE]) {
      const s = stand({ aangeleverd: opgaveVoor(niveau), rapport: rapportGebied() });
      const b = s.haalbaar.find((h) => h.niveau === niveau);
      assert.equal(b.ok, true,
        `niveau ${niveau} is niet haalbaar met zijn eigen vervullers; mist ${JSON.stringify(b.mist)}`);
    }
  });

  test('`vereist_voor` is afgeleid en kan niet van de vervulkaart afwijken', () => {
    for (const g of COLLECTIEVE_GEGEVENS) {
      assert.deepEqual([...g.vereist_voor], collectiefVereistVoor(g.sleutel),
        `'${g.sleutel}' draagt een vereist_voor die niet uit COLLECTIEF_VERVULT volgt`);
    }
  });

  test('elk collectief gegeven draagt een vorm, een reden en bestaande ontsluitsleutels', () => {
    const vormen = new Set(Object.values(VORM));
    const ontsluitbaar = new Set(Object.values(ONTSLUIT));
    for (const g of COLLECTIEVE_GEGEVENS) {
      assert.ok(vormen.has(g.vorm), `'${g.sleutel}' draagt vorm '${g.vorm}', die niet in VORM staat`);
      assert.ok(String(g.waarom || '').length > 20, `'${g.sleutel}' draagt geen bruikbare reden`);
      assert.ok((g.ontsluit || []).length > 0, `'${g.sleutel}' ontsluit niets`);
      for (const o of g.ontsluit) {
        assert.ok(ontsluitbaar.has(o),
          `'${g.sleutel}' ontsluit '${o}', dat niet in ONTSLUIT van niveaus.mjs staat`);
      }
      assert.equal(valideer(g.sleutel, undefined).ok, true,
        `'${g.sleutel}' is niet door valideer() te lezen`);
    }
  });

  test('de collectieve gegevensset dringt zich NIET op aan een pandaanvraag', () => {
    const pand = new Set(gegevensVoor(false).map((g) => g.sleutel));
    for (const g of COLLECTIEVE_GEGEVENS) {
      assert.ok(!pand.has(g.sleutel),
        `'${g.sleutel}' staat in de vraaglijst van een pand; dat is een collectieve vraag`);
    }
  });

  /* ========================================================================
     DE AFBEELDING VAN GROEP NAAR VELD — ÉÉN PLEK EN DRIETALLIG
     ------------------------------------------------------------------------
     De vereistentabel noemt GROEPEN en de schrijfroutes nemen VELDEN aan; die
     afbeelding staat uitsluitend in `COLLECTIEF_VERVULT` en wordt door de drie
     functies hieronder GELEZEN, nooit herhaald. Wat hier wordt getoetst is dat
     zij niets eigen toevoegt — een resolver met een eigen lijstje erin is de
     tweede waarheid die deze naad veroorzaakte.
     ====================================================================== */
  test('COLLECTIEVE_VEREISTEN is de tabel zelf en geen tweede lijst', () => {
    assert.deepEqual(
      [...COLLECTIEVE_VEREISTEN].sort(),
      [...new Set(Object.values(COLLECTIEVE_NIVEAUVEREISTEN).flat())].sort(),
      'COLLECTIEVE_VEREISTEN wijkt af van de namen die de vereistentabel noemt',
    );
  });

  test('sleutelsVoorVereiste() geeft precies de vervulkaart terug', () => {
    for (const naam of COLLECTIEVE_VEREISTEN) {
      assert.deepEqual(sleutelsVoorVereiste(naam), [...COLLECTIEF_VERVULT[naam].gegevens],
        `'${naam}' krijgt andere velden dan COLLECTIEF_VERVULT noemt`);
    }
  });

  test('DRIETALLIG: een naam die geen vereiste is, geeft null en niet een lege lijst', () => {
    /* `null` is 'dit is GEEN vereiste'; een lege lijst zou 'deze vereiste heeft
       geen vervuller' betekenen, en dat is een heel ander bericht. Een aanroeper
       die de twee door elkaar haalt, maakt van elke tikfout een defect. */
    /* DE PROTOTYPESLEUTELS STAAN ERBIJ. Deze resolver leest een naam die uit
       een HTTP-lichaam komt; met `naam in COLLECTIEF_VERVULT` zou `__proto__`
       of `constructor` een vervullerslijst opleveren die niemand heeft
       opgeschreven. Dezelfde wacht die deze boom op zijn opzoektabellen heeft. */
    for (const niet of ['deelnemers', 'jaarnota', 'ditbestaatniet', '', null, undefined, 7,
      '__proto__', 'constructor', 'toString', 'hasOwnProperty', 'DEELNEMERSOPGAVE']) {
      assert.equal(sleutelsVoorVereiste(niet), null,
        `'${String(niet)}' is geen collectieve vereiste en hoort null te geven`);
      assert.equal(vereistenaamAlsSleutel(niet), null,
        `'${String(niet)}' is geen collectieve vereiste en hoort geen wegwijzer te geven`);
    }
  });

  test('geen enkele vereiste is onbereikbaar: vereistenZonderVervuller() is leeg', () => {
    assert.deepEqual(vereistenZonderVervuller(), [],
      'er staat een vereiste in de tabel die langs geen enkele opgave te vervullen is — '
      + 'precies de vorm waarmee dakconstructie niveau 3 blokkeerde');
  });

  test('de wegwijzer noemt de vereiste ÉN de velden, en uit één bron', () => {
    for (const naam of COLLECTIEVE_VEREISTEN) {
      const w = vereistenaamAlsSleutel(naam);
      assert.ok(w, `'${naam}' levert geen wegwijzer op`);
      assert.equal(w.vereiste, naam);
      assert.deepEqual(w.lever_in_plaats_daarvan, sleutelsVoorVereiste(naam));
      assert.ok(w.waarom.includes(naam), `de reden van '${naam}' noemt de vereiste niet`);
      for (const veld of w.lever_in_plaats_daarvan) {
        assert.ok(w.waarom.includes(veld),
          `de reden van '${naam}' noemt het veld '${veld}' niet dat zij wel aanraadt`);
        assert.equal(valideer(veld, undefined).ok, true,
          `de wegwijzer van '${naam}' raadt '${veld}' aan, en valideer() kent dat veld niet`);
      }
    }
  });
});

/* ==========================================================================
   3 · DE GRENS VAN §15 — HET VERBOD, GETOETST DOOR HET TE OVERTREDEN
   ========================================================================== */
describe('verzin geen individuele aansluitgegevens', () => {
  test('geen enkel collectief gegeven vraagt een aansluitCAPACITEIT per deelnemer', () => {
    /* HET PATROON EN NIET DE NAAM. Een veld `aansluiting_kva`,
       `aansluitcapaciteit` of `aansluitwaarde_kw` per deelnemer zou precies de
       opgave zijn die §15 verbiedt: een parkmanager vult die in met een
       schatting over het contract van iemand anders. */
    const verboden = /aansluit\w*[_ ]?(kva|kw|capaciteit|waarde|vermogen)|(capaciteit|vermogen)[_ ]?aansluit/i;
    for (const g of COLLECTIEVE_GEGEVENS) {
      for (const veld of g.velden || []) {
        assert.ok(!verboden.test(veld),
          `'${g.sleutel}' vraagt per regel '${veld}' — dat is een individueel aansluitgegeven`);
      }
      if (g.sleutel !== 'collectief_transportvermogen_kw') {
        assert.ok(!verboden.test(g.sleutel),
          `'${g.sleutel}' leest als een individueel aansluitgegeven`);
      }
    }
  });

  test('een deelnemerslijst levert altijd het voorbehoud over de individuele aansluitingen', () => {
    const v = collectieveVoorbehouden({ deelnemers: { waarde: COLLECTIEVE_WAARDEN.deelnemers } });
    const post = v.find((x) => x.vereiste === 'individuele_aansluitgegevens');
    assert.ok(post, 'er reist geen voorbehoud mee over wat per deelnemer NIET bekend is');
    assert.match(post.voorbehoud, /gezamenlijke/i);
    assert.equal(post.stand, null, 'de individuele capaciteit is NIET GEMETEN en niet "afwezig"');
  });

  test('de rekenkaart deelt geen gezamenlijk getal door het aantal deelnemers', () => {
    /* GEEN AFGELEIDE INDIVIDUELE WAARDE. De kaart mag uitsluitend HERNOEMEN;
       zodra zij zou rekenen, is er een aansluitwaarde per deelnemer verzonnen. */
    const { gegevens } = collectieveRekeninvoer({
      gezamenlijk_verbruik_kwh: { waarde: 4200000 },
      collectief_transportvermogen_kw: { waarde: 750 },
      deelnemers: { waarde: COLLECTIEVE_WAARDEN.deelnemers },
    });
    assert.equal(gegevens.jaarverbruik_kwh.waarde, 4200000,
      'het gezamenlijke verbruik is onderweg veranderd');
    assert.equal(gegevens.transportvermogen_kw.waarde, 750);
    assert.equal(gegevens.aansluiting, undefined,
      'er is een individuele aansluiting afgeleid uit collectieve gegevens');
  });
});

describe('verzin geen collectieve contractrechten', () => {
  test('stilte over de groepstransportovereenkomst leest NOOIT als "bestaat"', () => {
    for (const opgave of [{}, { groepstransportovereenkomst: { waarde: ONBEKEND } }]) {
      const v = collectieveVoorbehouden(opgave);
      const post = v.find((x) => x.vereiste === 'groepstransportovereenkomst');
      assert.ok(post, `zonder opgave reist er geen voorbehoud mee: ${JSON.stringify(opgave)}`);
      assert.equal(post.stand, null, 'niet gemeten hoort null te zijn en niet false');
      assert.match(post.voorbehoud, /NIET VASTGESTELD/);
    }
  });

  test('de drie standen van een contractrecht dragen DRIE verschillende teksten', () => {
    const tekst = (waarde) => collectieveVoorbehouden(
      waarde === undefined ? {} : { groepstransportovereenkomst: { waarde } },
    ).find((x) => x.vereiste === 'groepstransportovereenkomst')?.voorbehoud ?? null;

    const nietGemeten = tekst(undefined);
    const afwezig = tekst('niet_aanwezig');
    const aangevraagd = tekst('in_aanvraag');
    assert.ok(nietGemeten && afwezig && aangevraagd);
    assert.notEqual(nietGemeten, afwezig,
      '"wij weten het niet" en "er is er geen" krijgen dezelfde tekst; dat is het tweetallige gat');
    assert.notEqual(afwezig, aangevraagd);
    assert.notEqual(nietGemeten, aangevraagd);
  });

  test('een BESTAAND recht levert geen voorbehoud', () => {
    const v = collectieveVoorbehouden({
      groepstransportovereenkomst: { waarde: 'bestaat' },
      collectieve_zeggenschap: { waarde: 'parkmanagement_met_mandaat' },
    });
    assert.ok(!v.some((x) => x.vereiste === 'groepstransportovereenkomst'));
    assert.ok(!v.some((x) => x.vereiste === 'collectieve_zeggenschap'));
  });

  test('losse partijen zonder mandaat blokkeren niet, maar reizen mee als stand false', () => {
    const v = collectieveVoorbehouden({
      collectieve_zeggenschap: { waarde: 'losse_partijen_zonder_mandaat' },
    });
    const post = v.find((x) => x.vereiste === 'collectieve_zeggenschap');
    assert.equal(post.stand, false);
    assert.match(post.voorbehoud, /geen partij die/i);

    /* EN HET BLOKKEERT NIET. §15 verbiedt het VERZINNEN van een contractrecht,
       niet het rekenen zonder: de businesscase is juist het stuk waarmee het
       mandaat wordt georganiseerd. */
    const s = stand({
      aangeleverd: { ...COLLECTIEVE_WAARDEN, collectieve_zeggenschap: 'losse_partijen_zonder_mandaat' },
      rapport: rapportGebied(),
    });
    assert.equal(s.hoogste_niveau, NIVEAU.BUSINESSCASE);
  });

  test('de contractrechten zijn GEEN vereiste van enig niveau', () => {
    for (const sleutel of ['groepstransportovereenkomst', 'collectieve_zeggenschap']) {
      assert.deepEqual(collectiefVereistVoor(sleutel), [],
        `'${sleutel}' is een vereiste geworden; dan kan een collectief dat het recht nog moet `
        + 'aanvragen geen businesscase krijgen');
    }
  });

  test('de collectieve voorbehouden reizen tot IN de businesscase', () => {
    const bc = businesscase({ rapport: rapportGebied(), gegevens: COLLECTIEVE_WAARDEN });
    assert.equal(bc.ok, true);
    assert.ok((bc.voorbehouden || []).some((v) => v.vereiste === 'individuele_aansluitgegevens'),
      'de businesscase is stiller dan de stand waarop hij rust');
  });

  test('drietalligeKeuze geeft null bij elke niet-gemeten vorm', () => {
    const regels = { bevestigend: ['ja'], ontkennend: ['nee'] };
    for (const leeg of [undefined, null, '', ONBEKEND, 'iets anders']) {
      assert.equal(drietalligeKeuze(leeg, regels), null, `'${String(leeg)}' hoort null te geven`);
    }
    assert.equal(drietalligeKeuze('ja', regels), true);
    assert.equal(drietalligeKeuze('nee', regels), false);
  });
});

/* ==========================================================================
   4 · DE BRUG NAAR DE BESTAANDE REKENKERN
   ========================================================================== */
describe('de collectieve invoer gaat door de bestaande rekenkern', () => {
  test('elke rekenkaartsleutel bestaat aan beide kanten', () => {
    const collectief = new Set(COLLECTIEVE_GEGEVENS.map((g) => g.sleutel));
    const individueel = new Set(gegevensVoor(false).map((g) => g.sleutel));
    for (const [van, naar] of Object.entries(REKENKAART)) {
      assert.ok(collectief.has(van), `'${van}' is geen collectief gegeven`);
      assert.ok(individueel.has(naar), `'${naar}' is geen individueel gegeven`);
    }
  });

  test('een bestaande individuele opgave wordt NIET overschreven', () => {
    const { gegevens, botsingen } = collectieveRekeninvoer({
      gezamenlijk_verbruik_kwh: { waarde: 4200000 },
      jaarverbruik_kwh: { waarde: 480000 },
    });
    assert.equal(gegevens.jaarverbruik_kwh.waarde, 480000,
      'de collectieve waarde is over een met opzet gegeven individuele waarde heen gezet');
    assert.ok(botsingen.some((b) => b.van === 'gezamenlijk_verbruik_kwh'),
      'de botsing is weggerekend in plaats van gemeld');
  });

  test("'in_aanbouw' en 'onbekend' worden GEEN ems_aanwezig", () => {
    for (const waarde of ['in_aanbouw', ONBEKEND]) {
      const { gegevens } = collectieveRekeninvoer({ gezamenlijke_ems_sturing: { waarde } });
      assert.equal(gegevens.ems_aanwezig, undefined,
        `'${waarde}' is als tweetallige EMS-stand doorgegeven`);
    }
    const aan = collectieveRekeninvoer({ gezamenlijke_ems_sturing: { waarde: 'aanwezig' } });
    assert.equal(aan.gegevens.ems_aanwezig.waarde, true);
    const uit = collectieveRekeninvoer({ gezamenlijke_ems_sturing: { waarde: 'niet_aanwezig' } });
    assert.equal(uit.gegevens.ems_aanwezig.waarde, false);
  });

  test('de opgegeven gezamenlijke piek levert een gedimensioneerde peak shaving', () => {
    const bc = businesscase({ rapport: rapportGebied(), gegevens: COLLECTIEVE_WAARDEN });
    const p = bc.dimensies.peakshaving;
    assert.equal(p.ok, true, `peak shaving is niet gedimensioneerd: ${p.waarom}`);
    assert.ok(p.piek_na_kw < p.piek_nu_kw, 'de piek is niet gedaald');
    assert.equal(bc.dimensies.batterij.ok, true);
  });

  test('zonder gezamenlijke piek weigert de piek met de COLLECTIEVE reden', () => {
    const zonder = { ...COLLECTIEVE_WAARDEN };
    delete zonder.gezamenlijke_piek_kw;
    delete zonder.kwartierdata;
    const bc = businesscase({ rapport: rapportGebied(), gegevens: zonder });
    assert.equal(bc.dimensies.piek.ok, false);
    assert.match(bc.dimensies.piek.waarom, /gelijktijdigheid/i,
      'de weigering noemt niet waarom een som van aansluitingen geen gezamenlijke piek is');
  });

  test('een opgegeven piek is DOOR_GEBRUIKER_VERSTREKT en geen meting van ons', () => {
    const bc = businesscase({ rapport: rapportGebied(), gegevens: COLLECTIEVE_WAARDEN });
    const p = bc.dimensies.piek;
    assert.equal(p.grondslag, 'OPGEGEVEN_GEZAMENLIJKE_PIEK');
    assert.equal(p.herkomst, 'DOOR_GEBRUIKER_VERSTREKT');
    assert.ok(String(p.voorbehoud || '').length > 20,
      'een opgegeven piek reist zonder voorbehoud mee en leest dan als een meting');
  });

  test('de zonweigering van een gebiedsrapportage noemt geen ontbrekende dakmodule als storing', () => {
    const bc = businesscase({ rapport: rapportGebied(), gegevens: COLLECTIEVE_WAARDEN });
    const pv = bc.dimensies.pv;
    assert.equal(pv.ok, false, 'er is een collectieve dakmaat verzonnen');
    assert.match(pv.waarom, /gebied/i);
    assert.ok(!/niet gereed/i.test(pv.waarom),
      'de weigering leest als een storing in een rapportage die niets mankeert');
  });

  test('de businesscase legt vast WELKE collectieve opgave welke rekensleutel vulde', () => {
    const bc = businesscase({ rapport: rapportGebied(), gegevens: COLLECTIEVE_WAARDEN });
    assert.ok(bc.collectief, 'de collectieve herkomst van de rekeninvoer staat niet in de uitkomst');
    assert.ok(bc.collectief.omgezet.some((o) => o.naar === 'jaarverbruik_kwh'));
    const pand = businesscase({
      rapport: rapportPand(),
      gegevens: { transportvermogen_kw: 250, kwartierdata: { naam: 'k.csv', bytes: 10, regels: 35040 } },
    });
    assert.equal(pand.collectief, null, 'een pandbusinesscase draagt een collectief veld');
  });
});

/* ==========================================================================
   5 · DE ENTITEITSBEPALING IS DRIETALLIG
   ========================================================================== */
describe('wie collectief is, en wie niet', () => {
  test('de gebiedstypen zijn collectief, de panden met een dak niet', () => {
    for (const [type, def] of Object.entries(VASTGOEDTYPEN)) {
      const verwacht = def.entiteit === COLLECTIEVE_ENTITEIT;
      assert.equal(isCollectief(type), verwacht,
        `'${type}' (entiteit ${def.entiteit}) wordt verkeerd geclassificeerd`);
    }
  });

  test('een VvE en een complex blijven individueel: zij hebben één dak', () => {
    /* GEMETEN GROND. Beide dragen `collectief: true`, en zouden deze laag op die
       vlag kiezen, dan verloren zij hun dakvereiste — terwijl het dak van het
       complex juist DE collectieve voorziening is. */
    for (const type of ['vve', 'complex', 'winkelcentrum']) {
      assert.equal(VASTGOEDTYPEN[type].collectief, true, `'${type}' draagt geen collectief-vlag meer`);
      assert.equal(isCollectief(type), false, `'${type}' is op de verkeerde vlag geclassificeerd`);
    }
  });

  test('een onbekend of ontbrekend type is NIET GEMETEN en verandert niets', () => {
    for (const type of [null, undefined, '', 'bestaat-niet']) {
      assert.equal(isCollectief(type), null, `'${String(type)}' hoort null te geven`);
    }
    /* En de keten valt dan terug op de INDIVIDUELE vereisten, onveranderd. */
    const s = stand({ aangeleverd: {}, rapport: { modules: [] } });
    assert.equal(s.collectief, null);
    assert.deepEqual(
      s.haalbaar.find((h) => h.niveau === NIVEAU.BUSINESSCASE).mist,
      NIVEAUVEREISTEN[NIVEAU.BUSINESSCASE],
    );
  });

  test('het vastgoedtype wordt uit BEIDE vormen van het rapportobject gelezen', () => {
    /* GEMETEN NAAD: `stelSamen()` zet het op het topniveau, de terugvalvorm van
       `rapportUit(meta)` in `api/rapport/intern-niveaus.js` onder `aanvraag`.
       Wie één van de twee aanneemt, leest bij de helft van de aanroepers niets. */
    assert.equal(vastgoedtypeUit({ vastgoedtype: 'gebied' }), 'gebied');
    assert.equal(vastgoedtypeUit({ aanvraag: { vastgoedtype: 'bedrijventerrein' } }), 'bedrijventerrein');
    assert.equal(vastgoedtypeUit({}), null);
    assert.equal(vastgoedtypeUit(null), null);

    const uitMeta = stand({
      aangeleverd: COLLECTIEVE_WAARDEN,
      rapport: { aanvraag: { vastgoedtype: 'gebied' }, modules: GEBIEDSMODULES },
    });
    assert.equal(uitMeta.collectief, true, 'de meta-vorm van het rapportobject wordt niet gelezen');
    assert.equal(uitMeta.hoogste_niveau, NIVEAU.BUSINESSCASE);
  });

  test('een opgegeven vastgoedtype weegt zwaarder dan het rapportobject', () => {
    const s = stand({
      aangeleverd: COLLECTIEVE_WAARDEN, vastgoedtype: 'bedrijventerrein', rapport: null,
    });
    assert.equal(s.collectief, true);
    assert.equal(s.hoogste_niveau, NIVEAU.BUSINESSCASE);
  });

  test('beoordeelNiveau zonder vereistenopgave blijft de individuele lijst gebruiken', () => {
    const zonder = beoordeelNiveau(NIVEAU.BUSINESSCASE, { aangeleverd: [] });
    assert.deepEqual(zonder.mist, NIVEAUVEREISTEN[NIVEAU.BUSINESSCASE]);
    /* EEN LEGE LIJST IS EEN GELDIGE LIJST en betekent 'eist niets' — niet
       'gebruik de standaard'. Met `vereisten || …` zou dit omvallen. */
    const leeg = beoordeelNiveau(NIVEAU.BUSINESSCASE, { aangeleverd: [], vereisten: [] });
    assert.equal(leeg.ok, true);
    assert.deepEqual(leeg.mist, []);
  });
});

/* ==========================================================================
   6 · GEEN KUNSTMATIGE VERPLICHTING (FA §29)
   ========================================================================== */
describe('een collectief wordt niet om irrelevante gegevens gevraagd', () => {
  test('de vraaglijst van een collectief bevat geen individuele pandvragen', () => {
    const s = stand({ aangeleverd: {}, rapport: rapportGebied() });
    const gevraagd = [...s.nog_nodig, ...s.aanvullend].map((v) => v.sleutel);
    for (const verboden of ['aansluiting', 'transportvermogen_kw', 'jaarverbruik_kwh',
      'bestaande_zonnepanelen', 'klimaatinstallaties', 'wagenpark']) {
      assert.ok(!gevraagd.includes(verboden),
        `een collectief wordt om '${verboden}' gevraagd; dat is een vraag over één pand`);
    }
  });

  test('geen VEREIST gegeven dat niets kan vervullen', () => {
    /* DE DEFECTKLASSE AAN DE ANDERE KANT: een verplichting die geen niveau
       opent. `energiefacturen` droeg individueel vereist_voor [2, 3] en vervult
       collectief niets; bleef die vlag staan, dan stond hij voor altijd in
       `nog_nodig` zonder dat hij iets ontsluit. */
    const s = stand({ aangeleverd: {}, rapport: rapportGebied() });
    for (const v of s.nog_nodig) {
      assert.ok(collectiefVereistVoor(v.sleutel).length > 0,
        `'${v.sleutel}' staat als VEREIST in de collectieve vraaglijst en vervult geen enkele `
        + 'collectieve vereiste');
    }
  });

  test('de voortgang van een collectief heeft een BEREIKBARE noemer', () => {
    const vol = stand({ aangeleverd: COLLECTIEVE_WAARDEN, rapport: rapportGebied() });
    const v = voortgang(vol);
    assert.ok(v.van > 0, 'de noemer is nul');
    assert.ok(v.gereed > 0, 'een volledig ingevuld collectief dossier staat op nul');
    assert.match(v.tekst, /collectieve analyse/,
      'de voortgangstekst van een collectief noemt een individuele analyse');

    const pand = voortgang(stand({ aangeleverd: {}, rapport: rapportPand() }));
    assert.match(pand.tekst, /individuele analyse/, 'de pandtekst is meeverschoven');
  });
});
