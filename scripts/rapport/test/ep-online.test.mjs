/* ============================================================================
   TOETSEN · DE EP-ONLINE-ADAPTER (§52, G-13e0d5a5)
   ----------------------------------------------------------------------------
   HET GAT. *"De lokale EP-Online-adapter bestaat niet … `adapter: null` in
   scripts/rapport/integratiebeheer.mjs; geen energielabel-functie; geen enkele
   aanroep van een EP-Online-endpoint. Van de tien punten van §52 bestaan alleen
   de licentiepoort en het voorbehoudblok."*

   WAT HIER WORDT GETOETST, EN WAT MET OPZET NIET.

   NIET GETOETST: een echt antwoord van RVO. Er is geen sleutel, dus er is geen
   200 op een labelroute. Elke toets hieronder draait op de testadapter, en die
   bouwt zijn rijen uit `VERWACHTE_VORM` — de veldnamen die op 6 december 2026
   uit het swaggerdocument zijn gelezen. Dat is de hele reden dat die tabel
   bestaat: een toets die op een zelfbedachte vorm groen wordt, bewijst niets
   over de dienst.

   GEEN ENKELE TOETS RAAKT HET NETWERK. `maakHttpAdapter()` krijgt zijn
   `ophalen` als parameter mee en die wordt hier door een functie vervangen.

   EN ER STAAT GEEN SLEUTELWAARDE IN DIT BESTAND, ook geen verzonnen. §18
   verbiedt een secret in een rapportage; een toetsbestand is er een.
   ========================================================================== */
import { describe, test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { STATUS, RECHTEN } from '../bronnen.mjs';
import * as EP from '../adapters/ep-online.mjs';

const VBO = '0202010000123456';
const ANDER_VBO = '0202010000999999';

beforeEach(() => { EP.leegCache(); });

describe('§52 · de tien punten dragen allemaal een plaats in de code', () => {
  test('elke post van DEKKING_52 wijst naar een export die werkelijk bestaat', () => {
    const posten = Object.entries(EP.DEKKING_52);
    const ontbreekt = posten.filter(([, v]) => typeof EP[v.waar] !== 'function');
    assert.deepEqual(ontbreekt.map(([k, v]) => `${k} → ${v.waar}`), []);
    console.log(`      ${posten.length} posten van §52, elk met een bestaande functie: `
      + `${posten.map(([k, v]) => `${k}=${v.waar}`).join(', ')}`);
  });
});

describe('1 · configuratie', () => {
  test('de sleutelWAARDE komt er niet uit, alleen haar aanwezigheid', () => {
    const cfg = EP.configuratie({ omgeving: { [EP.SLEUTELNAAM]: 'geheim-niet-afdrukken' } });
    assert.equal(cfg.sleutel_aanwezig, true);
    const plat = JSON.stringify(cfg);
    assert.equal(plat.includes('geheim-niet-afdrukken'), false,
      'de configuratie mag de sleutelwaarde niet dragen');
  });

  test('een lege variabele telt als afwezig', () => {
    assert.equal(EP.configuratie({ omgeving: { [EP.SLEUTELNAAM]: '   ' } }).sleutel_aanwezig, false);
    assert.equal(EP.configuratie({ omgeving: {} }).sleutel_aanwezig, false);
  });

  test('de licentiepositie komt uit RECHTEN en wordt niet herhaald', () => {
    const cfg = EP.configuratie({ omgeving: {} });
    assert.equal(cfg.mag_in_klantrapport, RECHTEN.ep_online.klantrapport === true);
    assert.equal(cfg.licentie, RECHTEN.ep_online.licentie);
  });

  test('de basis-URL is configureerbaar en draagt geen dubbele schuine streep', () => {
    const cfg = EP.configuratie({ omgeving: {}, basis: 'https://voorbeeld.test/' });
    assert.equal(cfg.basis, 'https://voorbeeld.test');
  });
});

describe('2 · authenticatie', () => {
  test('de kop heet Authorization en draagt de sleutel ZONDER schemawoord', () => {
    const uit = EP.authenticatie('abc');
    assert.equal(uit.ok, true);
    assert.equal(uit.koppen.Authorization, 'abc');
    assert.equal(/bearer/i.test(uit.koppen.Authorization), false,
      'het swaggerdocument noemt type apiKey in de Authorization-kop, geen Bearer-schema');
    assert.match(uit.koppen.Accept, /x-api-version=v5/);
  });

  test('zonder sleutel weigert zij met een reden en niet met een lege kop', () => {
    for (const leeg of [undefined, null, '', '  ', 42]) {
      const uit = EP.authenticatie(leeg);
      assert.equal(uit.ok, false);
      assert.match(uit.waarom, new RegExp(EP.SLEUTELNAAM));
    }
  });
});

describe('3 · de vormcontrole weigert een afwijkend antwoord', () => {
  test('een lijst van correcte rijen komt erdoor', () => {
    const uit = EP.keurAntwoordvorm([EP.maakTestrij(), EP.maakTestrij()]);
    assert.equal(uit.ok, true);
    assert.equal(uit.rijen.length, 2);
  });

  test('geen lijst is een afwijking, want het schema geeft een lijst', () => {
    for (const fout of [null, {}, 'C', 7]) {
      assert.equal(EP.keurAntwoordvorm(fout).ok, false);
    }
  });

  test('een veld van het verkeerde type is een afwijking, en zij wordt benoemd', () => {
    const uit = EP.keurAntwoordvorm([EP.maakTestrij({ Bouwjaar: '1987' })]);
    assert.equal(uit.ok, false);
    assert.match(uit.waarom, /Bouwjaar is string en niet number/);
  });

  test('een LEGE waarde is geen afwijking: elk veld is nullable in het schema', () => {
    const uit = EP.keurAntwoordvorm([EP.maakTestrij({ Bouwjaar: null, BAGPandIDs: null })]);
    assert.equal(uit.ok, true);
  });

  test('elk veld van VERWACHTE_VORM wordt werkelijk gecontroleerd', () => {
    /* DE TEGENPROEF OP DE VORMCONTROLE. Zonder deze zou een veld uit de tabel
       kunnen verdwijnen zonder dat één toets rood wordt. Per veld wordt hier een
       waarde van het VERKEERDE type gezet; elk daarvan moet een afwijking geven. */
    const ongemerkt = [];
    for (const [veld, soort] of Object.entries(EP.VERWACHTE_VORM)) {
      const fout = soort === 'string' ? 123 : 'tekst';
      if (EP.keurAntwoordvorm([EP.maakTestrij({ [veld]: fout })]).ok) ongemerkt.push(veld);
    }
    assert.deepEqual(ongemerkt, []);
    console.log(`      ${Object.keys(EP.VERWACHTE_VORM).length} gecontroleerde velden van de `
      + `${EP.SCHEMAVELDEN} die PandEnergielabelV5 draagt`);
  });
});

describe('4 · exacte objectmatching op de BAG-identificatie', () => {
  test('een match op het verblijfsobject is een bevestiging', () => {
    const uit = EP.keurObjectmatching(EP.maakTestrij({ BAGVerblijfsobjectID: VBO }), { vbo_id: VBO });
    assert.deepEqual(uit, { ok: true, op: 'BAGVerblijfsobjectID' });
  });

  test('een ander verblijfsobject wordt geweigerd', () => {
    const uit = EP.keurObjectmatching(
      EP.maakTestrij({ BAGVerblijfsobjectID: ANDER_VBO }), { vbo_id: VBO },
    );
    assert.equal(uit.ok, false);
    assert.match(uit.waarom, /ander verblijfsobject/);
  });

  test('een PANDlabel bevestigt GEEN enkel verblijfsobject binnen dat pand', () => {
    const rij = EP.maakTestrij({ BAGVerblijfsobjectID: null, BAGPandIDs: ['0202100000001'] });
    const uit = EP.keurObjectmatching(rij, { vbo_id: VBO, pand_id: '0202100000001' });
    assert.equal(uit.ok, false);
    assert.match(uit.waarom, /pandlabel/);
  });

  test('gaat de rapportage over het pand, dan is een pandmatch wel een bevestiging', () => {
    const rij = EP.maakTestrij({ BAGVerblijfsobjectID: null, BAGPandIDs: ['0202100000001'] });
    assert.deepEqual(
      EP.keurObjectmatching(rij, { pand_id: '0202100000001' }),
      { ok: true, op: 'BAGPandIDs' },
    );
  });

  test('zonder identificatie is er niets te matchen, en dat is een eigen uitkomst', () => {
    const uit = EP.keurObjectmatching(EP.maakTestrij(), {});
    assert.equal(uit.ok, false);
    assert.match(uit.waarom, /geen BAG-identificatie/);
  });
});

describe('5 · geen onbevestigde energielabels', () => {
  test('een geldig label komt erdoor, met zijn grootheden', () => {
    const uit = EP.labelUitRij(EP.maakTestrij({ Energieklasse: 'A++' }), { peildatum: '2026-12-06' });
    assert.equal(uit.ok, true);
    assert.equal(uit.label.energieklasse, 'A++');
    assert.equal(uit.label.geldig_op_peildatum, true);
  });

  test('een labelklasse die niet bestaat, wordt geweigerd en niet afgedrukt', () => {
    /* `Energieklasse` is in het schema VRIJE TEKST en geen enum — gemeten. */
    for (const onzin of ['', '  ', 'onbekend', 'H', 'A+++++++']) {
      const uit = EP.labelUitRij(EP.maakTestrij({ Energieklasse: onzin }));
      assert.equal(uit.ok, false, `'${onzin}' hoort geweigerd te worden`);
      assert.equal(uit.soort, EP.WAAROM_NIET.ONBEVESTIGD);
    }
  });

  test('een label op basis van een referentiegebouw is geen opname van dit gebouw', () => {
    const uit = EP.labelUitRij(EP.maakTestrij({ Op_basis_van_referentiegebouw: true }));
    assert.equal(uit.ok, false);
    assert.match(uit.waarom, /referentiegebouw/);
  });

  test('een verlopen label is geen huidig label', () => {
    const uit = EP.labelUitRij(
      EP.maakTestrij({ Geldig_tot: '2020-01-01T00:00:00' }), { peildatum: '2026-12-06' },
    );
    assert.equal(uit.ok, false);
    assert.match(uit.waarom, /verlopen/);
  });

  test('zonder peildatum wordt de geldigheid NIET beoordeeld — null en geen stilzwijgend ja', () => {
    const uit = EP.labelUitRij(EP.maakTestrij({ Geldig_tot: '2020-01-01T00:00:00' }));
    assert.equal(uit.ok, true);
    assert.equal(uit.label.geldig_op_peildatum, null);
    assert.ok(uit.let_op.some((x) => /geldigheid is niet beoordeeld/.test(x)));
  });

  test('een vereenvoudigd label wordt NIET geweigerd maar draagt een voorbehoud', () => {
    const uit = EP.labelUitRij(
      EP.maakTestrij({ IsVereenvoudigdLabel: true }), { peildatum: '2026-12-06' },
    );
    assert.equal(uit.ok, true);
    assert.equal(uit.label.vereenvoudigd, true);
    assert.ok(uit.let_op.some((x) => /Vereenvoudigd Energielabel/.test(x)));
  });
});

describe('6 · dataversies', () => {
  test('de oudste en de nieuwste registratie komen uit de rijen zelf', () => {
    const dv = EP.dataversieVan([
      EP.maakTestrij({ Registratiedatum: '2024-03-11T00:00:00' }),
      EP.maakTestrij({ Registratiedatum: '2019-07-02T00:00:00' }),
    ]);
    assert.equal(dv.oudste_registratie, '2019-07-02T00:00:00');
    assert.equal(dv.nieuwste_registratie, '2024-03-11T00:00:00');
    assert.equal(dv.registraties, 2);
  });

  test('zonder datum is er geen dataversie, en null is geen datum', () => {
    assert.equal(EP.dataversieVan([]), null);
    assert.equal(EP.dataversieVan([EP.maakTestrij({ Registratiedatum: null, Opnamedatum: null })]), null);
    assert.equal(EP.dataversieVan(null), null);
  });
});

describe('7 · foutafhandeling, en de 401 is permanent', () => {
  test('de drietallige indeling klopt per status', () => {
    assert.equal(EP.foutsoortVan(200), null);
    assert.equal(EP.foutsoortVan(204), null);
    assert.equal(EP.foutsoortVan(401), EP.FOUTSOORT.PERMANENT);
    assert.equal(EP.foutsoortVan(403), EP.FOUTSOORT.PERMANENT);
    assert.equal(EP.foutsoortVan(404), EP.FOUTSOORT.PERMANENT);
    assert.equal(EP.foutsoortVan(429), EP.FOUTSOORT.TIJDELIJK);
    assert.equal(EP.foutsoortVan(503), EP.FOUTSOORT.TIJDELIJK);
    assert.equal(EP.foutsoortVan('geen getal'), null);
  });

  test('een dienstfout komt als FOUT terug met de foutsoort en het retryadvies', async () => {
    const uit = await EP.energielabel({
      vbo_id: VBO, doel: 'INTERN',
      cfg: intern(),
      adapter: EP.maakEpOnlineAdapter({ status: 503 }),
    });
    assert.equal(uit.status, STATUS.FOUT);
    assert.equal(uit.foutsoort, EP.FOUTSOORT.TIJDELIJK);
    assert.equal(uit.opnieuw_proberen_heeft_zin, true);

    const permanent = await EP.energielabel({
      vbo_id: VBO, doel: 'INTERN', cfg: intern(),
      adapter: EP.maakEpOnlineAdapter({ status: 401 }),
    });
    assert.equal(permanent.foutsoort, EP.FOUTSOORT.PERMANENT);
    assert.equal(permanent.opnieuw_proberen_heeft_zin, false);
  });
});

describe('8 · de licentiepoort staat VÓÓR de opvraging', () => {
  test('een klantrapport krijgt GEWEIGERD met de licentiegrond', async () => {
    const adapter = EP.maakEpOnlineAdapter({ perVbo: { [VBO]: [EP.maakTestrij({ BAGVerblijfsobjectID: VBO })] } });
    const uit = await EP.energielabel({ vbo_id: VBO, adapter });
    assert.equal(uit.status, STATUS.GEWEIGERD);
    assert.equal(uit.soort, EP.WAAROM_NIET.LICENTIE);
    assert.equal(uit.waarde, null);
    /* DE KERN VAN DEZE TOETS: er is geen verzoek gedaan. Een niet-gedane
       aanroep kan niet lekken. */
    assert.equal(adapter.aanroepen, 0,
      'de adapter is aangeroepen voor een document waarin het label niet mag staan');
  });

  test('er staat geen enkele labelwaarde in een geweigerd antwoord', async () => {
    const uit = await EP.energielabel({ vbo_id: VBO, adapter: EP.maakEpOnlineAdapter() });
    assert.equal(/[A-G]\+*"/.test(JSON.stringify(uit.waarde)), false);
  });
});

describe('9 · de weg naar een gemeten label, met toestemming', () => {
  test('met een exacte match en een geldig label is de uitkomst GEMETEN', async () => {
    const uit = await EP.energielabel({
      vbo_id: VBO, doel: 'INTERN', peildatum: '2026-12-06', cfg: intern(),
      adapter: EP.maakEpOnlineAdapter({
        perVbo: { [VBO]: [EP.maakTestrij({ BAGVerblijfsobjectID: VBO, Energieklasse: 'B' })] },
      }),
    });
    assert.equal(uit.status, STATUS.GEMETEN);
    assert.equal(uit.waarde.energieklasse, 'B');
    assert.equal(uit.waarde.gematcht_op, 'BAGVerblijfsobjectID');
    assert.ok(uit.dataversie);
  });

  test('registraties die dit object niet bevestigen, geven ONBEKEND met de redenen', async () => {
    const uit = await EP.energielabel({
      vbo_id: VBO, doel: 'INTERN', peildatum: '2026-12-06', cfg: intern(),
      adapter: EP.maakEpOnlineAdapter({
        perVbo: {
          [VBO]: [
            EP.maakTestrij({ BAGVerblijfsobjectID: ANDER_VBO }),
            EP.maakTestrij({ BAGVerblijfsobjectID: VBO, Op_basis_van_referentiegebouw: true }),
          ],
        },
      }),
    });
    assert.equal(uit.status, STATUS.ONBEKEND);
    assert.equal(uit.soort, EP.WAAROM_NIET.ONBEVESTIGD);
    assert.match(uit.waarom, /ander verblijfsobject/);
    assert.match(uit.waarom, /referentiegebouw/);
  });

  test('een leeg antwoord is NIET GEVONDEN en zegt dat een ontbrekend label geen slecht label is', async () => {
    const uit = await EP.energielabel({
      vbo_id: VBO, doel: 'INTERN', cfg: intern(),
      adapter: EP.maakEpOnlineAdapter({ perVbo: {} }),
    });
    assert.equal(uit.status, STATUS.ONBEKEND);
    assert.equal(uit.soort, EP.WAAROM_NIET.NIET_GEVONDEN);
    assert.match(uit.wat_dit_niet_betekent, /geen slecht label/);
  });

  test('een afwijkende vorm wordt FOUT en geen half gelezen label', async () => {
    const uit = await EP.energielabel({
      vbo_id: VBO, doel: 'INTERN', cfg: intern(),
      adapter: EP.maakEpOnlineAdapter({ rauw: { Energieklasse: 'C' } }),
    });
    assert.equal(uit.status, STATUS.FOUT);
    assert.equal(uit.soort, EP.WAAROM_NIET.VORM);
  });

  test('een identificatie die niet op de vorm van de dienst past, wordt niet opgevraagd', async () => {
    const adapter = EP.maakEpOnlineAdapter();
    for (const slecht of [null, '', '123', 'abcdefghijklmnop', `${VBO}7`]) {
      const uit = await EP.energielabel({ vbo_id: slecht, doel: 'INTERN', cfg: intern(), adapter });
      assert.equal(uit.status, STATUS.ONBEKEND);
      assert.equal(uit.soort, EP.WAAROM_NIET.GEEN_OBJECT);
    }
    assert.equal(adapter.aanroepen, 0);
  });

  test('zonder sleutel en zonder adapter is de uitkomst de SLEUTEL en niet de dienst', async () => {
    const uit = await EP.energielabel({
      vbo_id: VBO, doel: 'INTERN',
      cfg: EP.configuratie({ omgeving: { /* leeg */ } }),
    });
    /* De licentie gaat voor; met doel INTERN mag het wel, dus dan komt de
       sleutel bovendrijven. */
    assert.equal(uit.soort, RECHTEN.ep_online.intern ? EP.WAAROM_NIET.SLEUTEL : EP.WAAROM_NIET.LICENTIE);
  });
});

describe('10 · caching binnen één proces, en niets op schijf', () => {
  test('dezelfde vraag wordt binnen één proces één keer gesteld', async () => {
    const adapter = EP.maakEpOnlineAdapter({
      perVbo: { [VBO]: [EP.maakTestrij({ BAGVerblijfsobjectID: VBO })] },
    });
    const opties = { vbo_id: VBO, doel: 'INTERN', peildatum: '2026-12-06', cfg: intern(), adapter };
    await EP.energielabel(opties);
    await EP.energielabel(opties);
    assert.equal(adapter.aanroepen, 1);
    assert.equal(EP.cacheOmvang(), 1);
  });

  test('de adapter schrijft niets naar schijf', () => {
    /* Commentaar en tekenreeksen eruit: anders leest deze toelichting zijn
       eigen bewijs. */
    const bron = zonderCommentaarEnTekst(leesAdapter());
    for (const verboden of ['writeFileSync', 'createWriteStream', 'appendFileSync', 'mkdirSync']) {
      assert.equal(bron.includes(verboden), false,
        `de adapter gebruikt ${verboden}; een gesloten licentie staat geen kopie op schijf toe`);
    }
  });

  test('gebiedsaggregatie is niet toegestaan, met de grond en de handeling erbij', () => {
    const uit = EP.gebiedsaggregatie();
    assert.equal(uit.toegestaan, false);
    assert.equal(uit.waarom, RECHTEN.ep_online.licentie);
    assert.match(uit.wat_er_nodig_is, /toestemming van RVO/);
    assert.match(uit.wat_dit_niet_betekent, /niet opgevraagd/);
  });
});

describe('de HTTP-adapter raakt het netwerk alleen via zijn parameter', () => {
  test('hij gebruikt de Authorization-kop en de route uit ROUTES', async () => {
    let gezien = null;
    const adapter = EP.maakHttpAdapter({
      sleutel: 'abc',
      cfg: EP.configuratie({ omgeving: {}, basis: 'https://voorbeeld.test' }),
      ophalen: async (url, opties) => {
        gezien = { url, koppen: opties.headers };
        return { ok: true, status: 200, json: async () => [] };
      },
    });
    const uit = await adapter.haal(VBO);
    assert.equal(uit.ok, true);
    assert.equal(gezien.url, `https://voorbeeld.test/api/v5/PandEnergielabel/AdresseerbaarObject/${VBO}`);
    assert.equal(gezien.koppen.Authorization, 'abc');
  });

  test('een verzoek dat niet uitgevoerd kan worden, is geen 200 met leeg antwoord', async () => {
    const adapter = EP.maakHttpAdapter({
      sleutel: 'abc',
      ophalen: async () => { throw new Error('ECONNRESET'); },
    });
    const uit = await adapter.haal(VBO);
    assert.equal(uit.ok, false);
    assert.equal(uit.status, 0);
    assert.match(uit.waarom, /ECONNRESET/);
  });

  test('zonder sleutel wordt er niets opgehaald', async () => {
    let aangeroepen = 0;
    const adapter = EP.maakHttpAdapter({
      sleutel: '', ophalen: async () => { aangeroepen += 1; return { ok: true, status: 200, json: async () => [] }; },
    });
    const uit = await adapter.haal(VBO);
    assert.equal(uit.ok, false);
    assert.equal(aangeroepen, 0);
  });
});

/* ------------------------------------------------------------------ hulp ---- */

/** Een configuratie met een sleutel, voor de interne weg. */
function intern() {
  return EP.configuratie({ omgeving: { [EP.SLEUTELNAAM]: 'x' } });
}

function leesAdapter() {
  return readFileSync(new URL('../adapters/ep-online.mjs', import.meta.url), 'utf8');
}

function zonderCommentaarEnTekst(bron) {
  return bron
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1 ')
    .replace(/'(?:[^'\\\n]|\\.)*'/g, "''")
    .replace(/"(?:[^"\\\n]|\\.)*"/g, '""')
    .replace(/`(?:[^`\\]|\\.)*`/g, '``');
}
