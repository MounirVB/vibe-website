/* ============================================================================
   WETGEVING EN VERPLICHTINGEN — TESTS
   ----------------------------------------------------------------------------
   Dit is het enige blad in de rapportage waar een fout juridische gevolgen
   heeft. De toetsen hieronder zijn daarom overwegend NEGATIEF: zij proberen de
   module een uitspraak te laten doen die hij niet mag doen.

   De vijf die de opdracht expliciet eist, staan in de blokken W1 tot en met W5.
   De rest dekt de randen waar zo'n module in de praktijk onderuit gaat: een
   waarde die uit het formulier komt in plaats van uit een register, een pand
   met meer verblijfsobjecten, een verplichting zonder ingangsdatum.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  VERPLICHTINGSTATUS, SOORTEN, STATUSVOLGORDE, CRITERIUMUITKOMST,
  VERBODEN_BEWERINGEN, WETGEVINGSPAD,
  laadVerplichtingen, valideerVerplichtingenregister, beoordeelVerplichtingen,
  weigerComplianceClaim, scanVerbodenBeweringen, leesFeit,
  GEEN_PRODUCTBELOFTE,
} from '../wetgeving.mjs';
/* HET BLAD KOMT UIT `module-wetgeving.mjs`, EN SINDS 4 DECEMBER 2026 ALLEEN
   DAARUIT. `wetgeving.mjs` droeg een TWEEDE export met dezelfde naam en
   dezelfde sleutel 'wetgeving', in een afwijkende vorm (eigen kpi, eigen
   voorbehoudstekst, één tabel per verplichting), zonder enige
   productieaanroeper: deze bundel was zijn enige lezer. Twee implementaties
   met één naam is de val waar deze repository al drie keer op is gestruikeld
   — de tweede erft geen verbetering en wordt de zwakste. De dode vorm is
   verwijderd; deze bundel meet nu het blad dat de klant werkelijk leest. */
import { wetgevingModule } from '../module-wetgeving.mjs';
import { STATUS, HERKOMST } from '../bronnen.mjs';
import { OPLOSSINGEN } from '../contracten.mjs';
import { MODULESTATUS } from '../modules.mjs';
import { zonderCommentaar } from '../../qa/statisch.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const MODULEBRON = join(HIER, '..', 'wetgeving.mjs');

const REGISTER = laadVerplichtingen();
const VANDAAG = '2026-11-30';

/* --------------------------------------------------------------- bouwstenen */

/** Een BAG-pand zoals `bronnen.pand()` het teruggeeft. */
function bagPand(waarde, { status = STATUS.GEMETEN } = {}) {
  return {
    status, waarde, opgehaald: '2026-11-30',
    bron: 'PDOK BAG WFS (bag:pand)', bron_url: 'https://api.pdok.nl/lv/bag/ogc/v1',
    herkomst: HERKOMST.VASTGESTELD_FEIT,
  };
}

function bagVbo(waarde, { status = STATUS.GEMETEN } = {}) {
  return {
    status, waarde, opgehaald: '2026-11-30',
    bron: 'PDOK BAG WFS (bag:verblijfsobject)', bron_url: 'https://api.pdok.nl/lv/bag/ogc/v1',
    herkomst: HERKOMST.VASTGESTELD_FEIT,
  };
}

/** Een kantoorpand met één verblijfsobject van 400 m2 — alles gemeten. */
function kantoorFeiten({ oppervlakte = 400, aantal = 1 } = {}) {
  return {
    pand: bagPand({
      identificatie: '0363100012345678', bouwjaar: 1998, status: 'Pand in gebruik',
      gebruiksdoel: 'kantoorfunctie', oppervlakte_min: oppervlakte,
      oppervlakte_max: oppervlakte, aantal_verblijfsobjecten: aantal,
    }),
    verblijfsobject: bagVbo({
      identificatie: '0363010000000001', pand_id: '0363100012345678',
      oppervlakte_m2: oppervlakte, gebruiksdoel: 'kantoorfunctie', bouwjaar: 1998,
    }),
  };
}

/** Een minimaal geldig register met één verplichting, naar wens aangepast. */
function proefregister(overrides = {}) {
  const reg = {
    versie: 'proef-1',
    opgesteld: '2026-11-30',
    criteriavocabulaire: {
      gebruiksdoel: { feit: 'gebruiksdoel_bag', vergelijking: 'een_van', omschrijving: 'BAG-gebruiksdoel' },
      gebruiksdoel_niet: { feit: 'gebruiksdoel_bag', vergelijking: 'geen_van', omschrijving: 'BAG-gebruiksdoel' },
      oppervlakte_min_m2: { feit: 'gebruiksoppervlakte_m2', vergelijking: 'minimaal', omschrijving: 'gebruiksoppervlakte' },
      bouwjaar_voor: { feit: 'bouwjaar', vergelijking: 'voor', omschrijving: 'bouwjaar' },
      energieverbruik_min_kwh: { feit: 'jaarverbruik_elektriciteit_kwh', vergelijking: 'minimaal', omschrijving: 'jaarverbruik' },
    },
    verplichtingen: [{
      sleutel: 'proef',
      naam: 'Proefverplichting',
      korte_omschrijving: 'Een verplichting die alleen in deze toets bestaat.',
      soort: 'energielabel',
      grondslag: {
        regeling: 'Proefregeling', artikel: 'artikel 1',
        url: 'https://repository.officiele-overheidspublicaties.nl/proef',
        opgehaald: '2026-11-30', http_status: 200,
      },
      toepassingscriteria: { gebruiksdoel: ['kantoorfunctie'] },
      niet_vastgesteld: [],
      ingangsdatum: '2020-01-01',
      einddatum: null,
      relevante_oplossingen: ['zon'],
      benodigde_gegevens: ['het gebruiksdoel uit de BAG'],
      ...(overrides.verplichting || {}),
    }],
  };
  if (overrides.register) Object.assign(reg, overrides.register);
  return valideerVerplichtingenregister(reg, 'proefregister');
}

function beoordeelProef(verplichting, feiten = {}, generatiedatum = VANDAAG) {
  const reg = proefregister({ verplichting });
  const b = beoordeelVerplichtingen(feiten, { generatiedatum }, { register: reg });
  return b.uitkomsten[0];
}

/** Alle uitkomsten over het ECHTE register voor een reeks feitencombinaties. */
function alleUitkomsten() {
  const combinaties = [
    [{}, {}],
    [{}, { generatiedatum: '2026-11-30', vastgoedtype: 'kantoorpand', rol: 'eigenaar' }],
    [kantoorFeiten(), { generatiedatum: '2026-11-30', vastgoedtype: 'kantoorpand' }],
    [kantoorFeiten({ aantal: 24 }), { generatiedatum: '2026-11-30', vastgoedtype: 'complex' }],
    [kantoorFeiten({ oppervlakte: 40 }), { generatiedatum: '2051-01-01' }],
    [{ pand: bagPand({ gebruiksdoel: 'industriefunctie', aantal_verblijfsobjecten: 1 }), verblijfsobject: bagVbo({ oppervlakte_m2: 9000, gebruiksdoel: 'industriefunctie' }) }, { generatiedatum: '2026-11-30' }],
    [{ pand: bagPand(null, { status: STATUS.FOUT }) }, { generatiedatum: '2026-11-30' }],
    [{ pand: bagPand(null, { status: STATUS.ONBEKEND }) }, { generatiedatum: '2026-11-30' }],
  ];
  return combinaties.flatMap(([f, c]) => beoordeelVerplichtingen(f, c).uitkomsten);
}

/* ======================================================================== W1
   Een verplichting met een onbekend oppervlak komt NOOIT op VASTGESTELD. */
describe('W1 · een onbekend oppervlak levert nooit VASTGESTELD', () => {
  const metOppervlakte = {
    toepassingscriteria: { gebruiksdoel: ['kantoorfunctie'], oppervlakte_min_m2: 100 },
    benodigde_gegevens: ['de gebruiksoppervlakte in m2'],
  };

  test('zonder enig BAG-gegeven over oppervlakte is de uitkomst MOGELIJK, niet VASTGESTELD', () => {
    const u = beoordeelProef(metOppervlakte, {
      pand: bagPand({ gebruiksdoel: 'kantoorfunctie', aantal_verblijfsobjecten: 1 }),
    });
    assert.equal(u.status, VERPLICHTINGSTATUS.MOGELIJK);
    const opp = u.getoetst.find((g) => g.criterium === 'oppervlakte_min_m2');
    assert.equal(opp.uitkomst, CRITERIUMUITKOMST.ONBEKEND);
    assert.ok(opp.waarom, 'een onbekend criterium draagt de reden');
  });

  test('een pand met meer verblijfsobjecten levert geen gebouwoppervlakte', () => {
    /* De toerekeningsregel: 400 m2 is de maat van ÉÉN appartement, niet van
       het gebouw. Wie dat getal toch voor de wettelijke grens gebruikt, toetst
       de verkeerde grootheid. */
    const u = beoordeelProef(metOppervlakte, kantoorFeiten({ oppervlakte: 400, aantal: 24 }));
    assert.equal(u.status, VERPLICHTINGSTATUS.MOGELIJK);
    const opp = u.getoetst.find((g) => g.criterium === 'oppervlakte_min_m2');
    assert.equal(opp.uitkomst, CRITERIUMUITKOMST.ONBEKEND);
    assert.match(opp.waarom, /verblijfsobjecten/);
  });

  test('met één verblijfsobject mag de oppervlakte wel meetellen', () => {
    const u = beoordeelProef(metOppervlakte, kantoorFeiten({ oppervlakte: 400, aantal: 1 }));
    assert.equal(u.status, VERPLICHTINGSTATUS.VASTGESTELD);
  });

  test('de echte labelverplichting voor kantoren komt onder geen enkele feitencombinatie op VASTGESTELD', () => {
    /* Fase 1 heeft geen EP-Online en geen gebruiksindeling. De eis kan dus
       nooit worden vastgesteld, hoe compleet de BAG ook is. */
    const uitkomsten = alleUitkomsten().filter((u) => u.sleutel === 'label_c_kantoor');
    assert.ok(uitkomsten.length >= 8);
    for (const u of uitkomsten) {
      assert.notEqual(u.status, VERPLICHTINGSTATUS.VASTGESTELD,
        `label_c_kantoor kwam op VASTGESTELD: ${u.waarom}`);
    }
  });

  test('geen enkele verplichting in het echte register komt vandaag op VASTGESTELD', () => {
    for (const u of alleUitkomsten()) {
      assert.notEqual(u.status, VERPLICHTINGSTATUS.VASTGESTELD,
        `${u.sleutel} kwam op VASTGESTELD terwijl er open punten zijn`);
    }
  });
});

/* ======================================================================== W2
   Een toekomstige ingangsdatum gaat voor de criteria. */
describe('W2 · een ingangsdatum in de toekomst levert TOEKOMSTIG', () => {
  test('ook wanneer elk criterium is voldaan', () => {
    const u = beoordeelProef({ ingangsdatum: '2099-01-01' }, kantoorFeiten());
    assert.equal(u.status, VERPLICHTINGSTATUS.TOEKOMSTIG);
    assert.ok(u.getoetst.every((g) => g.uitkomst === CRITERIUMUITKOMST.VOLDAAN),
      'de criteria zijn wel degelijk voldaan; de status is TOEKOMSTIG om de datum');
    assert.match(u.waarom, /2099-01-01/);
  });

  test('dezelfde verplichting met een verstreken ingangsdatum is wel VASTGESTELD', () => {
    const u = beoordeelProef({ ingangsdatum: '2020-01-01' }, kantoorFeiten());
    assert.equal(u.status, VERPLICHTINGSTATUS.VASTGESTELD);
  });

  test('de grens ligt op de generatiedatum zelf: dezelfde dag is niet toekomstig', () => {
    const u = beoordeelProef({ ingangsdatum: VANDAAG }, kantoorFeiten(), VANDAAG);
    assert.equal(u.status, VERPLICHTINGSTATUS.VASTGESTELD);
  });

  test('een ontbrekende ingangsdatum is ONVOLDOENDE_GEGEVENS, niet TOEKOMSTIG en niet geldend', () => {
    const u = beoordeelProef({ ingangsdatum: null }, kantoorFeiten());
    assert.equal(u.status, VERPLICHTINGSTATUS.ONVOLDOENDE_GEGEVENS);
    assert.match(u.waarom, /ingangsdatum/);
  });

  test('een verstreken einddatum is NIET_VAN_TOEPASSING', () => {
    const u = beoordeelProef({ ingangsdatum: '2020-01-01', einddatum: '2024-12-31' }, kantoorFeiten());
    assert.equal(u.status, VERPLICHTINGSTATUS.NIET_VAN_TOEPASSING);
    assert.match(u.waarom, /vervallen/);
  });

  test('het echte register zet de EU-energiebeheerseis en de 2050-grenswaarde op TOEKOMSTIG', () => {
    const b = beoordeelVerplichtingen({}, { generatiedatum: VANDAAG });
    const op = (s) => b.uitkomsten.find((u) => u.sleutel === s);
    assert.equal(op('energiebeheersysteem_herziene_eed').status, VERPLICHTINGSTATUS.TOEKOMSTIG);
    assert.equal(op('co2_grenswaarde_werkgebonden_mobiliteit').status, VERPLICHTINGSTATUS.TOEKOMSTIG);
  });

  test('met een generatiedatum na 2050 is de CO2-grenswaarde niet langer toekomstig', () => {
    const b = beoordeelVerplichtingen({}, { generatiedatum: '2051-06-01' });
    const u = b.uitkomsten.find((x) => x.sleutel === 'co2_grenswaarde_werkgebonden_mobiliteit');
    assert.notEqual(u.status, VERPLICHTINGSTATUS.TOEKOMSTIG);
  });
});

/* ======================================================================== W3
   Elke grondslag draagt een URL en een ophaaldatum. */
describe('W3 · elke grondslag is navolgbaar', () => {
  test('elke verplichting draagt een https-URL, een ophaaldatum en een HTTP-status', () => {
    for (const v of REGISTER.verplichtingen) {
      const g = v.grondslag;
      assert.match(g.url, /^https:\/\//, `${v.sleutel} mist een https-URL`);
      assert.match(g.opgehaald, /^\d{4}-\d{2}-\d{2}$/, `${v.sleutel} mist een ophaaldatum`);
      assert.ok(Number.isInteger(g.http_status), `${v.sleutel} mist een http_status`);
      assert.ok(g.regeling && g.artikel, `${v.sleutel} mist regeling of artikel`);
    }
  });

  test('de uitkomst draagt die grondslag mee naar het rapport', () => {
    for (const u of beoordeelVerplichtingen({}, { generatiedatum: VANDAAG }).uitkomsten) {
      assert.match(u.grondslag.url, /^https:\/\//);
      assert.ok(u.grondslag.opgehaald);
    }
  });

  test('ook elke aanvullende bron draagt URL, datum en status', () => {
    for (const v of REGISTER.verplichtingen) {
      for (const b of v.aanvullende_bronnen || []) {
        assert.match(b.url, /^https:\/\//, `${v.sleutel}: aanvullende bron zonder URL`);
        assert.match(b.opgehaald, /^\d{4}-\d{2}-\d{2}$/, `${v.sleutel}: aanvullende bron zonder datum`);
        assert.ok(Number.isInteger(b.http_status), `${v.sleutel}: aanvullende bron zonder http_status`);
      }
    }
  });

  test('een grondslag zonder URL wordt bij het laden geweigerd', () => {
    assert.throws(
      () => proefregister({ verplichting: { grondslag: { regeling: 'X', artikel: 'art 1', opgehaald: '2026-11-30', http_status: 200 } } }),
      /https-URL/);
  });

  test('een grondslag zonder ophaaldatum wordt geweigerd', () => {
    assert.throws(
      () => proefregister({ verplichting: { grondslag: { regeling: 'X', artikel: 'art 1', url: 'https://x.nl', http_status: 200 } } }),
      /ophaaldatum/);
  });

  test('een grondslag zonder gemeten http_status wordt geweigerd', () => {
    assert.throws(
      () => proefregister({ verplichting: { grondslag: { regeling: 'X', artikel: 'art 1', url: 'https://x.nl', opgehaald: '2026-11-30' } } }),
      /http_status/);
  });

  test('een http-URL is geen bron: alleen https telt', () => {
    assert.throws(
      () => proefregister({ verplichting: { grondslag: { regeling: 'X', artikel: 'art 1', url: 'http://x.nl', opgehaald: '2026-11-30', http_status: 200 } } }),
      /https-URL/);
  });

  test('de leesbare URL naar de wettenbank is gemarkeerd als NIET gemeten', () => {
    /* wetten.overheid.nl antwoordde met een browsercontrole in plaats van
       wettekst. Die URL staat in het register voor de lezer, niet als bewijs,
       en dat onderscheid moet zichtbaar blijven. */
    const metLeesbaar = REGISTER.verplichtingen.filter((v) => v.grondslag.leesbare_url);
    assert.ok(metLeesbaar.length >= 10);
    for (const v of metLeesbaar) {
      assert.equal(v.grondslag.leesbare_url_gemeten, false, `${v.sleutel} doet alsof de leesbare URL is gemeten`);
    }
  });

  test('het register legt vast wat NIET bereikbaar was, met status en reden', () => {
    const niet = REGISTER.meting?.niet_bereikbaar || [];
    assert.ok(niet.length >= 3, 'een meting zonder mislukkingen is geen meting');
    for (const n of niet) {
      assert.match(n.url, /^https:\/\//);
      assert.ok(Number.isInteger(n.http_status));
      assert.ok(n.waarom && n.waarom.length > 20, 'elke mislukking draagt een reden');
    }
    assert.ok(niet.some((n) => /wetten\.overheid\.nl/.test(n.url) && n.http_status === 200),
      'de browsercontrole op wetten.overheid.nl gaf HTTP 200 en moet als mislukking zijn vastgelegd');
  });
});

/* ======================================================================== W4
   Elke oplossingsleutel bestaat echt. */
describe('W4 · relevante_oplossingen verwijst alleen naar bestaande oplossingen', () => {
  const geldig = new Set(OPLOSSINGEN.map((o) => o.sleutel));

  test('elke sleutel in het register staat in OPLOSSINGEN', () => {
    for (const v of REGISTER.verplichtingen) {
      assert.ok(Array.isArray(v.relevante_oplossingen), `${v.sleutel} mist relevante_oplossingen`);
      for (const s of v.relevante_oplossingen) {
        assert.ok(geldig.has(s), `${v.sleutel} verwijst naar onbekende oplossing '${s}'`);
      }
    }
  });

  test('elke sleutel in elke uitkomst staat in OPLOSSINGEN', () => {
    for (const u of alleUitkomsten()) {
      for (const s of u.relevante_oplossingen) {
        assert.ok(geldig.has(s), `${u.sleutel} droeg onbekende oplossing '${s}' naar de uitkomst`);
      }
    }
  });

  test('een verzonnen oplossingsleutel wordt bij het laden geweigerd', () => {
    assert.throws(
      () => proefregister({ verplichting: { relevante_oplossingen: ['zonneboiler'] } }),
      /zonneboiler/);
  });

  test('een oplossing wordt op het blad nooit als antwoord op de eis gepresenteerd', () => {
    /* DEZE TOETS MAT TOT 4 DECEMBER 2026 DE DODE VORM. Zij eiste minstens
       vijf blokken met de kop 'oplossingen die hiermee te maken hebben', en
       dat waren blokken van de verwijderde `wetgevingModule` in wetgeving.mjs.
       Het blad dat de klant werkelijk leest, noemt GEEN ENKELE oplossing — en
       dat is de sterkere vorm van dezelfde eis: wat er niet staat, kan niet
       als antwoord op een wettelijke eis worden gelezen.

       `relevante_oplossingen` blijft in het register staan en wordt daar nog
       steeds op bestaande sleutels gekeurd (de drie toetsen hierboven). Dat
       het veld geen klantdocument bereikt, is een eigen bevinding en geen
       reden om deze toets zwakker te maken. */
    const m = wetgevingModule(kantoorFeiten(), { generatiedatum: VANDAAG });
    const oplossingsblokken = m.blokken.filter((b) => /oplossing/i.test(b.kop || ''));
    assert.deepEqual(oplossingsblokken.map((b) => b.kop), [],
      'het blad draagt een oplossingsblok; dan hoort elk blok het voorbehoud '
      + `'${GEEN_PRODUCTBELOFTE.slice(0, 40)}…' te dragen en hoort deze toets dat te eisen`);

    /* EN HET VOORBEHOUD ZELF BESTAAT NOG, zodat deze toets niet stil groen
       staat omdat de constante is verdwenen. */
    assert.ok(GEEN_PRODUCTBELOFTE.length > 40, 'GEEN_PRODUCTBELOFTE is leeg geraakt');
    const alleTekst = JSON.stringify(m.blokken);
    for (const o of OPLOSSINGEN) {
      assert.ok(!new RegExp(`${o.naam}[^"]{0,60}(voldoet|naleving|verplicht)`, 'i').test(alleTekst),
        `'${o.naam}' staat op het blad naast een nalevingswoord`);
    }
  });
});

/* ======================================================================== W5
   Geen codepad zet een nalevingsbewering in een uitkomst. */
describe('W5 · geen enkele uitkomst beweert naleving', () => {
  test('de zes patronen vuren op de formuleringen die zij moeten vangen', () => {
    const moet = [
      ['W1', 'Dit pand voldoet aan de wet.'],
      ['W2', 'Het systeem is gecertificeerd.'],
      ['W3', 'U bent compliant met de EED.'],
      ['W4', 'Deze opstelling garandeert naleving van artikel 3.87.'],
      ['W5', 'Daarmee bent u juridisch in orde.'],
      ['W6', 'Uw kantoorgebouw voldoet aan label C.'],
    ];
    for (const [code, tekst] of moet) {
      const bev = scanVerbodenBeweringen({ tekst });
      assert.ok(bev.some((b) => b.code === code), `${code} vuurde niet op: ${tekst}`);
    }
  });

  test('de scanner vindt niets in het register zelf', () => {
    assert.deepEqual(scanVerbodenBeweringen(REGISTER, 'register'), []);
  });

  test('de scanner vindt niets in enige uitkomst, voor geen enkele feitencombinatie', () => {
    const bev = scanVerbodenBeweringen(alleUitkomsten(), 'uitkomsten');
    assert.deepEqual(bev, [], JSON.stringify(bev.slice(0, 3), null, 2));
  });

  test('de scanner vindt niets in de vijf statussen van een proefregister', () => {
    const gevallen = [
      beoordeelProef({ ingangsdatum: '2020-01-01' }, kantoorFeiten()),
      beoordeelProef({ ingangsdatum: '2099-01-01' }, kantoorFeiten()),
      beoordeelProef({ toepassingscriteria: { gebruiksdoel: ['kantoorfunctie'], oppervlakte_min_m2: 100 } }, { pand: bagPand({ gebruiksdoel: 'kantoorfunctie', aantal_verblijfsobjecten: 1 }) }),
      beoordeelProef({}, {}),
      beoordeelProef({}, { pand: bagPand({ gebruiksdoel: 'industriefunctie', aantal_verblijfsobjecten: 1 }) }),
    ];
    const statussen = new Set(gevallen.map((g) => g.status));
    assert.equal(statussen.size, 5, `niet alle vijf statussen bereikt: ${[...statussen].join(', ')}`);
    assert.deepEqual(scanVerbodenBeweringen(gevallen, 'proef'), []);
  });

  test('de scanner vindt niets in het gerenderde blad', () => {
    const m = wetgevingModule(kantoorFeiten(), { generatiedatum: VANDAAG });
    assert.deepEqual(scanVerbodenBeweringen(m.blokken, 'blokken'), []);
  });

  test('de broncode bevat de verboden formuleringen alleen in de patroondefinitie', () => {
    /* De sterkste variant van deze toets: niet alleen de uitkomst, maar het
       bestand zelf mag de zinsnede niet dragen. Zou iemand ooit een
       hulptekst met 'voldoet aan de wet' toevoegen, dan vuurt dit. */
    const bron = readFileSync(MODULEBRON, 'utf8');
    const van = bron.indexOf('export const VERBODEN_BEWERINGEN');
    const tot = bron.indexOf('\n];', van);
    assert.ok(van > 0 && tot > van, 'de patroondefinitie is niet te vinden');
    const zonderPatronen = bron.slice(0, van) + bron.slice(tot);
    for (const woord of ['voldoet aan de wet', 'gecertificeerd', 'compliant']) {
      assert.ok(!zonderPatronen.toLowerCase().includes(woord),
        `de broncode bevat '${woord}' buiten de patroondefinitie`);
    }
  });

  test('het register bevat de verboden formuleringen nergens, ook niet in een citaat', () => {
    const ruw = readFileSync(WETGEVINGSPAD, 'utf8').toLowerCase();
    for (const woord of ['voldoet aan de wet', 'gecertificeerd', 'compliant', 'garandeert']) {
      assert.ok(!ruw.includes(woord), `het register bevat '${woord}'`);
    }
  });

  test('een register met een nalevingsbewering wordt bij het laden geweigerd', () => {
    assert.throws(
      () => proefregister({ verplichting: { korte_omschrijving: 'Met een laadplein voldoet u aan de wet.' } }),
      /verboden bewering/);
  });

  test('de weigering heeft geen achterdeur: geen enkele parameter levert een ja op', () => {
    const varianten = [
      weigerComplianceClaim(),
      weigerComplianceClaim('maakt een batterij ons in orde?'),
      weigerComplianceClaim('en met een EMS erbij?', { oplossing: 'ems' }),
      weigerComplianceClaim(null, { oplossing: 'laden' }),
    ];
    for (const v of varianten) {
      assert.equal(v.toegestaan, false);
      assert.equal(v.status, 'GEWEIGERD');
      assert.match(v.antwoord, /^Nee\./);
      assert.ok(v.waarom.length >= 3, 'een weigering zonder reden is een afwijzing');
      assert.deepEqual(scanVerbodenBeweringen(v, 'weigering'), []);
    }
  });

  test('VERBODEN_BEWERINGEN draagt per patroon een code en een reden', () => {
    assert.ok(VERBODEN_BEWERINGEN.length >= 6);
    for (const b of VERBODEN_BEWERINGEN) {
      assert.match(b.code, /^W\d$/);
      assert.ok(b.patroon instanceof RegExp);
      assert.ok(b.waarom.length > 20);
    }
  });
});

/* ========================================================== REGISTERDISCIPLINE */
describe('het register zelf', () => {
  test('dertien verplichtingen, elk met een unieke sleutel', () => {
    const sleutels = REGISTER.verplichtingen.map((v) => v.sleutel);
    assert.equal(new Set(sleutels).size, sleutels.length);
    assert.ok(sleutels.length >= 13, `er staan ${sleutels.length} verplichtingen in het register`);
  });

  test('elke soort komt uit de vastgelegde lijst, en alle zes soorten zijn gedekt', () => {
    const soorten = new Set(REGISTER.verplichtingen.map((v) => v.soort));
    for (const s of soorten) assert.ok(SOORTEN.includes(s), `onbekende soort '${s}'`);
    for (const s of SOORTEN) assert.ok(soorten.has(s), `geen enkele verplichting met soort '${s}'`);
  });

  test('een onbekende soort wordt geweigerd', () => {
    assert.throws(() => proefregister({ verplichting: { soort: 'energietransitie' } }), /onbekende soort/);
  });

  test('elke verplichting zegt wat zij NIET heeft vastgesteld', () => {
    for (const v of REGISTER.verplichtingen) {
      assert.ok(v.niet_vastgesteld.length >= 1,
        `${v.sleutel} beweert alles te hebben vastgesteld — dat is bij wetgeving onwaarschijnlijk`);
      for (const n of v.niet_vastgesteld) {
        assert.ok(n.length > 25, `${v.sleutel}: een open punt zonder uitleg`);
      }
    }
  });

  test('elke verplichting zegt welke gegevens de klant moet aanleveren', () => {
    for (const v of REGISTER.verplichtingen) {
      assert.ok(v.benodigde_gegevens.length >= 1, `${v.sleutel} mist benodigde_gegevens`);
    }
  });

  test('een gevolg bij niet voldoen staat er alleen als het is gemeten', () => {
    for (const v of REGISTER.verplichtingen) {
      if (v.gevolg_bij_niet_voldoen === null) {
        assert.ok(v.gevolg_niet_gemeten, `${v.sleutel} laat het gevolg leeg zonder te zeggen waarom`);
      } else {
        assert.ok(v.gevolg_bij_niet_voldoen.length > 40, `${v.sleutel}: een gevolg zonder onderbouwing`);
      }
    }
  });

  test('alleen de labelverplichting voor kantoren heeft een gemeten gevolg', () => {
    /* Gemeten: artikel 3.87, eerste lid, is zelf een gebruiksverbod, en RVO
       schrijft op dat gemeenten en omgevingsdiensten daarop handhaven. Bij de
       andere twaalf is geen sanctie gemeten en staat er dus geen. */
    const met = REGISTER.verplichtingen.filter((v) => v.gevolg_bij_niet_voldoen);
    assert.deepEqual(met.map((v) => v.sleutel), ['label_c_kantoor']);
  });

  test('elk criterium staat in het criteriavocabulaire en elke vergelijking is bekend', () => {
    for (const v of REGISTER.verplichtingen) {
      for (const s of Object.keys(v.toepassingscriteria)) {
        assert.ok(REGISTER.criteriavocabulaire[s], `${v.sleutel} gebruikt onbekend criterium '${s}'`);
      }
    }
  });

  test('een criterium buiten het vocabulaire wordt geweigerd', () => {
    assert.throws(
      () => proefregister({ verplichting: { toepassingscriteria: { dakhelling_min_graden: 15 } } }),
      /criteriavocabulaire/);
  });

  test('criteria_logica mag alleen criteria noemen die bestaan', () => {
    assert.throws(
      () => proefregister({ verplichting: { criteria_logica: { of: [['bouwjaar_voor']] } } }),
      /staat niet in toepassingscriteria/);
  });

  test('de drempels van de energiebesparingsplicht staan op de gemeten waarden', () => {
    const v = REGISTER.verplichtingen.find((x) => x.sleutel === 'energiebesparingsplicht_activiteit');
    assert.equal(v.toepassingscriteria.energieverbruik_min_kwh, 50000);
    assert.equal(v.toepassingscriteria.aardgasequivalent_min_m3, 25000);
    assert.match(v.grondslag.artikel, /5\.15/);
  });

  test('de onderzoeksplicht staat op de gemeten grootverbruikdrempels', () => {
    const v = REGISTER.verplichtingen.find((x) => x.sleutel === 'onderzoeksplicht_energiebesparing');
    assert.equal(v.toepassingscriteria.energieverbruik_min_kwh, 10000000);
    assert.equal(v.toepassingscriteria.aardgasequivalent_min_m3, 170000);
  });

  test('de labelverplichting kantoren draagt de vier gemeten uitzonderingen als criteria', () => {
    const v = REGISTER.verplichtingen.find((x) => x.sleutel === 'label_c_kantoor');
    assert.deepEqual(Object.keys(v.toepassingscriteria).sort(), [
      'aandeel_kantoorfuncties_min_pct', 'gebruiksdoel', 'monument', 'oppervlakte_kantoorfuncties_min_m2',
    ]);
    assert.equal(v.ingangsdatum, '2023-01-01');
    assert.match(v.ingangsdatum_grondslag, /Bouwbesluit 2012/);
  });

  test('de laadpuntdrempel is MEER DAN 20 en staat dus machineleesbaar op 21', () => {
    const v = REGISTER.verplichtingen.find((x) => x.sleutel === 'laadpunt_bestaand_gebouw');
    assert.equal(v.toepassingscriteria.aantal_parkeerplaatsen_min, 21);
    assert.match(v.criteria_toelichting.aantal_parkeerplaatsen_min, /meer dan 20/i);
  });

  test('de EED-drempels zijn een OF van twee groepen, niet een EN van drie getallen', () => {
    const v = REGISTER.verplichtingen.find((x) => x.sleutel === 'eed_energie_audit');
    assert.deepEqual(v.criteria_logica.of, [['fte_min'], ['jaaromzet_min_eur', 'balanstotaal_min_eur']]);
    assert.equal(v.toepassingscriteria.fte_min, 250);
  });

  test('de EU-energiebeheerseis zegt hardop dat de Nederlandse regeling nog niet bestaat', () => {
    const v = REGISTER.verplichtingen.find((x) => x.sleutel === 'energiebeheersysteem_herziene_eed');
    assert.equal(v.toepassingscriteria.energiegebruik_min_tj, 85);
    assert.equal(v.ingangsdatum, '2027-10-11');
    assert.ok(v.niet_vastgesteld.some((n) => /NEDERLANDSE REGELING BESTAAT NOG NIET/.test(n)));
  });

  test('het register noemt per meting de URL, de status en het aantal bytes', () => {
    const m = REGISTER.meting?.opgehaald || [];
    assert.ok(m.length >= 10, `er staan ${m.length} metingen in het register`);
    for (const x of m) {
      assert.match(x.url, /^https:\/\//);
      assert.match(x.opgehaald, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(Number.isInteger(x.http_status));
    }
  });
});

/* ================================================================== FEITEN */
describe('de brug naar de feiten van de engine', () => {
  test('een feit zonder lezer is ONBEKEND met die reden, geen stille null', () => {
    const f = leesFeit('dakhelling_graden', {});
    assert.equal(f.waarde, null);
    assert.equal(f.gemeten, false);
    assert.match(f.waarom, /geen feitlezer/);
  });

  test('elk feit uit het vocabulaire heeft een lezer', () => {
    for (const [sleutel, def] of Object.entries(REGISTER.criteriavocabulaire)) {
      const f = leesFeit(def.feit, {});
      assert.ok(!/geen feitlezer/.test(f.waarom || ''), `'${sleutel}' verwijst naar feit '${def.feit}' zonder lezer`);
    }
  });

  test('een feit zonder bron zegt waar de klant het wel vindt', () => {
    const f = leesFeit('jaarverbruik_elektriciteit_kwh', {});
    assert.equal(f.gemeten, false);
    assert.match(f.waarom, /jaarnota|klantportaal/);
  });

  test('het gebruiksdoel komt uit de BAG en niet uit het aanvraagformulier', () => {
    /* Wie 'kantoorpand' aanvinkt voor een pand met industriefunctie, krijgt de
       industriefunctie te zien. Een formulierkeuze toetst hier geen wettelijke
       eis — dezelfde regel als in `gebouwkenmerken`. */
    const f = leesFeit('gebruiksdoel_bag',
      { pand: bagPand({ gebruiksdoel: 'industriefunctie', aantal_verblijfsobjecten: 1 }) },
      { vastgoedtype: 'kantoorpand' });
    assert.equal(f.waarde, 'industriefunctie');
    assert.equal(f.gemeten, true);
  });

  test('zonder BAG-gebruiksdoel telt het aangevinkte type niet mee als meting', () => {
    const f = leesFeit('gebruiksdoel_bag', {}, { vastgoedtype: 'kantoorpand' });
    assert.equal(f.gemeten, false);
    assert.equal(f.aangeleverd, 'kantoorpand');
    assert.match(f.waarom, /opgave en geen meting/);
  });

  test('een BAG-fout levert geen waarde en geen aanname', () => {
    const f = leesFeit('gebruiksdoel_bag', { pand: bagPand(null, { status: STATUS.FOUT }) });
    assert.equal(f.gemeten, false);
    assert.equal(f.waarde, null);
  });

  test('een gebruiksdoel met meer termen wordt per term getoetst', () => {
    const u = beoordeelProef(
      { toepassingscriteria: { gebruiksdoel: ['kantoorfunctie'] } },
      { pand: bagPand({ gebruiksdoel: 'winkelfunctie, kantoorfunctie', aantal_verblijfsobjecten: 1 }) });
    assert.equal(u.status, VERPLICHTINGSTATUS.VASTGESTELD);
  });

  test('geen_van weigert wanneer een van de termen in de uitsluitingslijst staat', () => {
    const u = beoordeelProef(
      { toepassingscriteria: { gebruiksdoel_niet: ['industriefunctie'] }, benodigde_gegevens: ['het gebruiksdoel'] },
      { pand: bagPand({ gebruiksdoel: 'industriefunctie, kantoorfunctie', aantal_verblijfsobjecten: 1 }) });
    assert.equal(u.status, VERPLICHTINGSTATUS.NIET_VAN_TOEPASSING);
  });
});

/* ============================================================== UITSPRAKEN */
describe('de weging van de criteria', () => {
  test('NIET_VAN_TOEPASSING valt alleen op gemeten gegevens', () => {
    const u = beoordeelProef({}, { pand: bagPand({ gebruiksdoel: 'woonfunctie', aantal_verblijfsobjecten: 1 }) });
    assert.equal(u.status, VERPLICHTINGSTATUS.NIET_VAN_TOEPASSING);
    assert.match(u.waarom, /gemeten/);
    assert.match(u.waarom, /woonfunctie/);
  });

  test('een onbekend criterium levert nooit NIET_VAN_TOEPASSING', () => {
    const u = beoordeelProef({}, {});
    assert.equal(u.status, VERPLICHTINGSTATUS.ONVOLDOENDE_GEGEVENS);
  });

  test('bij een OF-groep volstaat één gehaalde drempel', () => {
    const u = beoordeelProef({
      toepassingscriteria: { gebruiksdoel: ['kantoorfunctie'], bouwjaar_voor: 2000 },
      criteria_logica: { of: [['gebruiksdoel'], ['bouwjaar_voor']] },
      benodigde_gegevens: ['het bouwjaar'],
    }, kantoorFeiten());
    assert.equal(u.status, VERPLICHTINGSTATUS.VASTGESTELD);
  });

  test('bij een OF-groep met één onbekende en één voldane tak is de uitkomst niet onbekend', () => {
    const u = beoordeelProef({
      toepassingscriteria: { gebruiksdoel: ['kantoorfunctie'], energieverbruik_min_kwh: 50000 },
      criteria_logica: { of: [['gebruiksdoel'], ['energieverbruik_min_kwh']] },
      benodigde_gegevens: ['het jaarverbruik'],
    }, kantoorFeiten());
    assert.equal(u.status, VERPLICHTINGSTATUS.VASTGESTELD);
  });

  test('een OF-groep waarvan elke tak aantoonbaar faalt, is NIET_VAN_TOEPASSING', () => {
    const u = beoordeelProef({
      toepassingscriteria: { gebruiksdoel: ['logiesfunctie'], bouwjaar_voor: 1900 },
      criteria_logica: { of: [['gebruiksdoel'], ['bouwjaar_voor']] },
      benodigde_gegevens: ['het bouwjaar'],
    }, kantoorFeiten());
    assert.equal(u.status, VERPLICHTINGSTATUS.NIET_VAN_TOEPASSING);
  });

  test('een verplichting zonder criteria komt nooit op VASTGESTELD', () => {
    const u = beoordeelProef({ toepassingscriteria: {} }, kantoorFeiten());
    assert.equal(u.status, VERPLICHTINGSTATUS.ONVOLDOENDE_GEGEVENS);
    assert.match(u.waarom, /geen machineleesbare/);
  });

  test('een open punt in niet_vastgesteld haalt VASTGESTELD omlaag naar MOGELIJK', () => {
    const u = beoordeelProef({
      niet_vastgesteld: ['de monumentstatus is niet opgehaald en kan de eis uitsluiten'],
    }, kantoorFeiten());
    assert.equal(u.status, VERPLICHTINGSTATUS.MOGELIJK);
    assert.match(u.waarom, /open/);
  });

  test('elke getoetste regel draagt criterium, eis, waarde, bron en herkomst', () => {
    const u = beoordeelProef({}, kantoorFeiten());
    const g = u.getoetst[0];
    assert.equal(g.criterium, 'gebruiksdoel');
    assert.ok(g.eis_tekst);
    assert.equal(g.waarde, 'kantoorfunctie');
    assert.equal(g.herkomst, HERKOMST.VASTGESTELD_FEIT);
    assert.match(g.bron, /BAG/);
    assert.match(g.bron_url, /^https:\/\//);
    assert.equal(g.opgehaald, '2026-11-30');
  });

  test('elke uitkomst draagt een reden, ook de vijf verschillende statussen', () => {
    for (const u of alleUitkomsten()) {
      assert.ok(STATUSVOLGORDE.includes(u.status), `onbekende status ${u.status}`);
      assert.ok(u.waarom && u.waarom.length > 30, `${u.sleutel} (${u.status}) mist een reden`);
      assert.ok(Array.isArray(u.nog_nodig));
    }
  });

  test('zonder generatiedatum valt de module terug op vandaag en niet op een lege datum', () => {
    const b = beoordeelVerplichtingen({}, {});
    assert.match(b.generatiedatum, /^\d{4}-\d{2}-\d{2}$/);
  });

  test('de generatiedatum uit de feiten wordt gebruikt wanneer de context er geen heeft', () => {
    const b = beoordeelVerplichtingen({ _generatiedatum: '2030-01-01' }, {});
    assert.equal(b.generatiedatum, '2030-01-01');
    const u = b.uitkomsten.find((x) => x.sleutel === 'energiebeheersysteem_herziene_eed');
    assert.notEqual(u.status, VERPLICHTINGSTATUS.TOEKOMSTIG, 'in 2030 is 11 oktober 2027 geen toekomst');
  });

  test('de aantallen tellen op tot het aantal verplichtingen', () => {
    const b = beoordeelVerplichtingen({}, { generatiedatum: VANDAAG });
    const som = Object.values(b.aantallen).reduce((a, x) => a + x, 0);
    assert.equal(som, b.uitkomsten.length);
  });
});

/* ================================================================== MODULE */
describe('het blad', () => {
  test('zonder rapportage is het blad leeg met een reden', () => {
    for (const feiten of [null, { _blokkade: 'geen gemeente vastgesteld' }]) {
      const m = wetgevingModule(feiten, {});
      assert.equal(m.status, MODULESTATUS.LEEG);
      assert.ok(m.waarom);
      assert.deepEqual(m.blokken, []);
    }
  });

  test('een onbruikbaar register maakt het blad leeg, niet stil', () => {
    const m = wetgevingModule(kantoorFeiten(), {}, { pad: '/bestaat/niet/verplichtingen.json' });
    assert.equal(m.status, MODULESTATUS.LEEG);
    /* HET ECHTE BLAD ZEGT 'niet te lezen' EN HET PAD ERBIJ. De dode vorm zei
       'niet bruikbaar'. Beide zijn een reden en geen stilte; deze eist de
       formulering van het blad dat werkelijk wordt gerenderd, mét het pad —
       zonder pad is een leesfout niet na te trekken. */
    assert.match(m.waarom, /niet te lezen/);
    assert.match(m.waarom, /\/bestaat\/niet\/verplichtingen\.json/);
  });

  test('het blad draagt per verplichting een rij en noemt zijn bronnen', () => {
    /* DE VORM IS DIE VAN HET ECHTE BLAD. De dode vorm zette één TABEL per
       verplichting met de kolommen Criterium/Eis/Gemeten/Uitkomst; dat werd
       bij dertien verplichtingen ruim acht bladen tabel. Het blad dat de
       klant leest, telt in ÉÉN tabel met één RIJ per verplichting en zet de
       open punten eronder als lijst — zie de toelichting in
       module-wetgeving.mjs. Deze toets meet die vorm en niet de oude. */
    const m = wetgevingModule(kantoorFeiten(), { generatiedatum: VANDAAG });
    assert.equal(m.status, MODULESTATUS.GEREED);
    assert.ok(m.bronnen.length >= 4, `${m.bronnen.length} bronnen op het blad; verwacht minstens vier`);
    const tabellen = m.blokken.filter((b) => b.soort === 'tabel');
    assert.equal(tabellen.length, 1, `${tabellen.length} tabellen op het blad; het echte blad heeft er één`);
    assert.equal(tabellen[0].rijen.length, REGISTER.verplichtingen.length,
      'de tabel telt niet elke verplichting; dan verdwijnt er een verplichting uit het zicht');
    for (const rij of tabellen[0].rijen) {
      assert.equal(rij.length, tabellen[0].kolommen.length, `rij met ${rij.length} cellen bij ${tabellen[0].kolommen.length} kolommen`);
    }
  });

  test('elke kenmerkregel op het blad draagt een herkomst', () => {
    const m = wetgevingModule(kantoorFeiten(), { generatiedatum: VANDAAG });
    for (const b of m.blokken.filter((x) => x.soort === 'kenmerken')) {
      for (const r of b.regels) {
        assert.ok(r.herkomst, `regel '${r.label}' zonder herkomst`);
      }
    }
  });

  test('het blad gebruikt alleen bloksoorten die de renderer kent', () => {
    const m = wetgevingModule(kantoorFeiten(), { generatiedatum: VANDAAG });
    for (const b of m.blokken) {
      assert.ok(['kenmerken', 'voorbehoud', 'tabel', 'stappen'].includes(b.soort), `onbekende bloksoort ${b.soort}`);
    }
  });

  test('het blad draagt GEEN kpi, en de telling blijft wel beschikbaar', () => {
    /* HIER STOND EEN TOETS OP EEN KPI DIE ALLEEN DE DODE VORM HAD:
       `kpi.waarde === aantallen.VASTGESTELD + aantallen.MOGELIJK`. Het blad
       dat de klant leest, heeft geen kpi — gemeten 4 december 2026: `kpi` is
       undefined — en dat is een keuze: 'nul van de dertien vastgesteld' leest
       als een uitslag terwijl het een gegevenstekort is.

       DIT IS GEEN VERLIES VAN DE TELLING. `beoordeelVerplichtingen()` geeft
       `aantallen` nog steeds, de bijlagetabel telt per verplichting GETOETST
       en OPEN, en beide worden hier nagemeten. Zou er ooit alsnog een kpi op
       dit blad komen, dan gaat deze toets rood en hoort hij de regel van die
       kpi te bewaken in plaats van zijn afwezigheid. */
    const m = wetgevingModule(kantoorFeiten(), { generatiedatum: VANDAAG });
    assert.equal(m.kpi, undefined,
      'het blad draagt een kpi; leg dan hier vast welke telling die kpi hoort te zijn');
    const b = beoordeelVerplichtingen(kantoorFeiten(), { generatiedatum: VANDAAG });
    const som = Object.values(b.aantallen).reduce((a, x) => a + x, 0);
    assert.equal(som, b.uitkomsten.length, 'de aantallen tellen niet op tot het aantal verplichtingen');
    assert.equal(
      b.aantallen.VASTGESTELD + b.aantallen.MOGELIJK,
      b.uitkomsten.filter((u) => u.status === VERPLICHTINGSTATUS.VASTGESTELD
        || u.status === VERPLICHTINGSTATUS.MOGELIJK).length,
      'de telling van wat dit object raakt wijkt af van de uitkomsten zelf',
    );
  });

  test('er is precies ÉÉN export wetgevingModule in de boom', () => {
    /* HET CLUSTERDEFECT, als poort. Twee exports met dezelfde naam en
       dezelfde sleutel 'wetgeving' betekent dat niemand aan de naam kan zien
       welke de engine rendert. Gemeten op de oude code: twee
       (wetgeving.mjs:934 en module-wetgeving.mjs:134).

       VALKUIL 1: dit is een regel op CODE, dus de toelichting gaat eraf
       voordat er wordt geteld — anders telt deze toets haar eigen tekst mee. */
    const treffers = [];
    for (const bestand of ['wetgeving.mjs', 'module-wetgeving.mjs', 'modules.mjs']) {
      const code = zonderCommentaar(readFileSync(join(HIER, '..', bestand), 'utf8'));
      const n = (code.match(/export\s+function\s+wetgevingModule\b/g) || []).length;
      if (n) treffers.push(`${bestand}: ${n}`);
    }
    assert.deepEqual(treffers, ['module-wetgeving.mjs: 1'],
      `exports van wetgevingModule gevonden in ${treffers.join(', ') || 'geen bestand'}; `
      + 'het blad hoort alleen uit module-wetgeving.mjs te komen');
  });
});
