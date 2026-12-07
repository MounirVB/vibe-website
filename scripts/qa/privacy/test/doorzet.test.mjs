/* ============================================================================
   TOETSEN OP DE MEETLAT ZELF (QA-04)
   ----------------------------------------------------------------------------
   node --test "scripts/qa/privacy/test/doorzet.test.mjs"

   Een belastingproef die zijn eigen vangrails niet toetst, levert een mooi
   getal op dat niets betekent. Twee keer eerder gebeurde dat in dit project:
   één meting mat de tempobegrenzer, een andere het idempotentieslot en kwam
   uit op 109.000 rapportages per minuut.

   `telVerschillende()` en `beoordeelMeting()` zijn de vangrails. Deze toetsen
   bewijzen dat zij WEIGEREN — niet dat zij goedkeuren.

   GEEN NETWERK, GEEN SERVER, GEEN BROWSER: dit bestand importeert alleen de
   rekenfuncties en de synthetische bronlaag.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  telVerschillende, beoordeelMeting, kwantielen, PROEVEN,
  doorzetPerMinuut, narekenbaar, herkomst, boomstaat,
} from '../doorzet.mjs';
import {
  maakSynthetischeBronnen, synthetischeAanvraag, profiel, merkerUitLon,
  MAX_MERKER, GEMEENTE,
} from '../synthetische-bronnen.mjs';

const rij = (n) => ({
  id: `id-${n}`, dataversie: `dv1-${n}`, documenthash: `doc-${n}`, aanvraaghash: `aan-${n}`,
});

/* ===================================================================== 1 */
describe('de meting weigert wat geen werk was', () => {
  test('vier verschillende rapportages uit vier aanvragen is geldig', () => {
    const t = telVerschillende([rij(1), rij(2), rij(3), rij(4)]);
    assert.deepEqual(t, { rapportages: 4, ids: 4, dataversies: 4, documenten: 4, aanvragen: 4 });
    assert.equal(beoordeelMeting(t, 4).geldig, true);
  });

  test('VAL 2 · twee keer dezelfde dataversie is ONGELDIG, ook met unieke id\'s', () => {
    /* Dit is precies wat het idempotentieslot deed: nieuwe id's, hetzelfde
       werk. Het rapport-id is altijd uniek (128 bits toeval), dus daarop
       controleren meet niets. */
    const zelfde = { ...rij(2), dataversie: 'dv1-1' };
    const t = telVerschillende([rij(1), zelfde]);
    assert.equal(t.ids, 2);
    assert.equal(t.dataversies, 1);
    const u = beoordeelMeting(t, 2);
    assert.equal(u.geldig, false);
    assert.ok(u.waarom.some((w) => /dataversie/.test(w)));
  });

  test('een renderer die de verschillen weggooit wordt betrapt', () => {
    const t = telVerschillende([rij(1), { ...rij(2), documenthash: 'doc-1' }]);
    assert.equal(t.documenten, 1);
    assert.equal(beoordeelMeting(t, 2).geldig, false);
  });

  test('een proef die twee keer dezelfde aanvraag stuurde wordt betrapt', () => {
    const t = telVerschillende([rij(1), { ...rij(2), aanvraaghash: 'aan-1' }]);
    assert.equal(t.aanvragen, 1);
    assert.equal(beoordeelMeting(t, 2).geldig, false);
  });

  test('minder rapportages dan aanvragen is ONGELDIG, ook als ze onderling verschillen', () => {
    const t = telVerschillende([rij(1), rij(2)]);
    const u = beoordeelMeting(t, 10);
    assert.equal(u.geldig, false);
    assert.ok(u.waarom.some((w) => /2 rapportages .*10 aanvragen|van 10 aanvragen/.test(w)));
  });

  test('nul rapportages is nooit geldig — een lege proef mag niet groen zijn', () => {
    const t = telVerschillende([]);
    assert.equal(beoordeelMeting(t, 5).geldig, false);
    assert.equal(beoordeelMeting(t, 0).geldig, true, 'nul van nul is wel consistent');
  });

  test('een ontbrekende dataversie telt niet mee als waarde', () => {
    const t = telVerschillende([rij(1), { ...rij(2), dataversie: null }]);
    assert.equal(t.dataversies, 1);
    assert.equal(beoordeelMeting(t, 2).geldig, false);
  });
});

/* ===================================================================== 2 */
describe('kwantielen', () => {
  test('rekent over gesorteerde waarden en negeert wat geen getal is', () => {
    const k = kwantielen([5, 1, 3, null, undefined, NaN, 'x', 2, 4]);
    assert.equal(k.n, 5);
    assert.equal(k.laagste, 1);
    assert.equal(k.hoogste, 5);
    /* p50 is de waarde op index floor(n × 0,5): van [1,2,3,4,5] is dat index 2
       en dus 3. Geen interpolatie — een gemeten waarde uit de reeks is
       eerlijker dan een getal dat niemand heeft gemeten. */
    assert.equal(k.p50, 3);
    assert.equal(k.gemiddeld, 3);
  });

  test('een lege lijst geeft null en niet nul', () => {
    assert.equal(kwantielen([]), null);
    assert.equal(kwantielen([null, 'x']), null);
  });
});

/* ===================================================================== 3 */
describe('de synthetische bronlaag', () => {
  test('elke merker levert een ander pand', () => {
    const a = profiel(1001);
    const b = profiel(1002);
    assert.notEqual(a.pand_id, b.pand_id);
    assert.notEqual(a.oppervlakte_m2, b.oppervlakte_m2);
    assert.notEqual(a.coordinaat, b.coordinaat);
    assert.match(a.vbo_id, /^\d{16}$/);
    assert.match(a.pand_id, /^\d{16}$/);
  });

  test('de merker is uit het coördinaat terug te rekenen', () => {
    for (const m of [1, 17, 1234, 99_999]) {
      const p = profiel(m);
      const lon = p.coordinaat.match(/POINT\(([\d.]+)/)[1];
      assert.equal(merkerUitLon(lon), m);
    }
  });

  test('een merker van zes cijfers wordt GEWEIGERD met de reden erbij', () => {
    /* GEMETEN: met zes cijfers kapt `huisnummers()` in adresmatch.mjs het
       huisnummer af, wordt de adrestreffer afgewezen en levert ELKE
       rapportage ONVOLDOENDE_DATA. Alle eisen stonden toen op PASS. */
    assert.throws(() => profiel(MAX_MERKER + 1), /vijf cijfers|groter dan/);
    assert.doesNotThrow(() => profiel(MAX_MERKER));
  });

  test('een url die de laag niet kent is een FOUT en geen stille 404', async () => {
    const laag = maakSynthetischeBronnen();
    await assert.rejects(
      () => laag.antwoord('https://iets.anders.nl/wat'),
      /kent deze url niet/
    );
    assert.equal(laag.telling.onbekend, 1);
  });

  test('de Locatieserver geeft een treffer die bij de vraag past', async () => {
    const laag = maakSynthetischeBronnen();
    const r = await laag.antwoord(
      'https://api.pdok.nl/bzk/locatieserver/search/v3_1/free?q=Synthetischelaan%201234%20Arnhem&fq=type:adres'
    );
    assert.equal(r.ok, true);
    const doc = r.body.response.docs[0];
    assert.equal(doc.gemeentecode, GEMEENTE.gemeentecode);
    assert.match(doc.weergavenaam, /Synthetischelaan 1234, .* Arnhem/);
    assert.equal(doc.huisnummer, 1234);
  });

  test('het verblijfsobject en het pand komen uit dezelfde merker', async () => {
    const laag = maakSynthetischeBronnen();
    const filter = encodeURIComponent('<fes:Literal>0202010000001234</fes:Literal>');
    const v = await laag.antwoord(`https://service.pdok.nl/lv/bag/wfs/v2_0?typeNames=bag:verblijfsobject&filter=${filter}`);
    const p = profiel(1234);
    assert.equal(v.body.features[0].properties.pandidentificatie, p.pand_id);
    assert.equal(v.body.features[0].properties.oppervlakte, p.oppervlakte_m2);
  });

  test('de 3DBAG antwoordt in CityJSON en niet in GeoJSON', async () => {
    const laag = maakSynthetischeBronnen();
    const r = await laag.antwoord('https://api.3dbag.nl/collections/pand/items/NL.IMBAG.Pand.0202100000001234');
    assert.ok(r.body.feature.CityObjects, 'de attributen horen op feature.CityObjects te staan');
    assert.equal(r.body.features, undefined, 'een GeoJSON-vorm hoort hier niet te bestaan');
  });

  test('de telling houdt per bron bij hoe vaak hij is geraakt', async () => {
    const laag = maakSynthetischeBronnen();
    await laag.antwoord('https://api.pdok.nl/bzk/locatieserver/search/v3_1/free?q=Synthetischelaan%2012%20Arnhem');
    await laag.antwoord('https://re.jrc.ec.europa.eu/api/v5_3/PVcalc?lat=52&lon=5.890012&outputformat=json');
    assert.equal(laag.telling.locatieserver, 1);
    assert.equal(laag.telling.pvgis, 1);
    assert.equal(laag.aanroepen.length, 2);
    laag.reset();
    assert.equal(laag.aanroepen.length, 0);
    assert.equal(laag.telling.locatieserver, 0);
  });
});

/* ===================================================================== 4 */
describe('de aanvraag die de proef instuurt', () => {
  test('het e-mailadres staat in een gereserveerd domein en kan nooit van iemand zijn', () => {
    const a = synthetischeAanvraag(1234, 'toets');
    assert.match(a.email, /@synthetisch\.invalid$/);
    assert.match(a.naam, /Synthetische Aanvrager/);
  });

  test('het telefoonveld is geen cijferreeks — die wordt in een PDF teruggevonden', () => {
    /* GEMETEN: '0000000000' zit in de xref-tabel van elke PDF. */
    const a = synthetischeAanvraag(1234, 'toets');
    assert.ok(!/^\d+$/.test(a.telefoon), `'${a.telefoon}' is een cijferreeks en geeft valse treffers`);
  });

  test('de aanvraag draagt GEEN verboden veld', async () => {
    const { VERBODEN_AANVRAAGVELDEN } = await import('../../../rapport/contracten.mjs');
    const a = synthetischeAanvraag(1234, 'toets');
    for (const v of VERBODEN_AANVRAAGVELDEN) assert.equal(a[v], undefined);
  });

  test('twee merkers geven twee verschillende aanvragen én adressen', () => {
    const a = synthetischeAanvraag(1001, 'toets');
    const b = synthetischeAanvraag(1002, 'toets');
    assert.notEqual(a.email, b.email);
    assert.notEqual(a.huisnummer, b.huisnummer);
  });
});

/* ===================================================================== 5 */
describe('het doorzetgetal is na te meten of het bestaat niet', () => {
  /* WAAROM DEZE GROEP BESTAAT. In het verslag van deze oplevering stond
     '104,1 per minuut bij 6 aanvragen'. Dat getal hoort bij geen enkel
     artefact: het bestand met zes aanvragen zegt 96, en een herhaling nu zegt
     weer iets anders, want de doorzet is machinegebonden. De oorzaak was niet
     de tikfout maar de VORM: een los getal zonder zijn telling, zijn tijd en
     zijn commando is niet te weerleggen. Deze toetsen houden die vorm vast. */

  test('het getal volgt uit de telling en de tijd, met de formule erbij', () => {
    const h = doorzetPerMinuut(40, 22_504);
    /* 40 / 22,504 s * 60 = 106,6 — hetzelfde getal als in doorzet-40.json. */
    assert.equal(h.per_minuut, 106.6);
    assert.equal(h.gereed, 40);
    assert.equal(h.verwerken_ms, 22_504);
    assert.equal(h.formule, 'gereed / (verwerken_ms / 1000) * 60');
    assert.equal(narekenbaar(h), true);
  });

  test('de zes-aanvragenmeting van ronde 1 is terug te rekenen op 96', () => {
    /* Uit doorzet-klein.json: 6 GEREED in 3751 ms. 6 / 3,751 * 60 = 95,97 ->
       96,0. Een verslag dat hier 104,1 van maakt, wordt door deze toets
       tegengesproken. */
    assert.equal(doorzetPerMinuut(6, 3751).per_minuut, 96);
    assert.notEqual(doorzetPerMinuut(6, 3751).per_minuut, 104.1);
  });

  test('een overgetypt getal is NIET narekenbaar', () => {
    const vals = { per_minuut: 104.1, gereed: 6, verwerken_ms: 3751, formule: 'x' };
    assert.equal(narekenbaar(vals), false);
    assert.equal(narekenbaar(null), false);
    assert.equal(narekenbaar({ gereed: 6, verwerken_ms: 3751 }), false);
  });

  test('zonder werk of zonder tijd is de doorzet nul en niet oneindig', () => {
    for (const [n, ms] of [[0, 1000], [6, 0], [6, -1], [NaN, 1000], [6, NaN]]) {
      const h = doorzetPerMinuut(n, ms);
      assert.equal(h.per_minuut, 0, `${n}/${ms} hoort 0 te geven`);
      assert.equal(Number.isFinite(h.per_minuut), true);
    }
  });

  test('de herkomst draagt een commando dat de meting herhaalt', () => {
    const b = herkomst({
      proefnaam: 'doorzet', aantal: 6, gelijktijdig: 6, merkerBasis: 1234,
      nu: Date.UTC(2026, 10, 30, 12, 0, 0),
      boom: { sha: 'abc1234', afwijkingen: 3 },
      node: 'v22.0.0', platform: 'darwin-arm64',
    });
    assert.equal(
      b.commando,
      'node scripts/qa/privacy/doorzet.mjs --proef doorzet --aantal 6 --gelijktijdig 6 --merker 1234',
    );
    /* DE MERKER MOET IN HET COMMANDO STAAN: zijn standaardwaarde komt uit de
       klok, dus zonder die vlag levert een herhaling andere adressen op. */
    assert.match(b.commando, /--merker 1234/);
    assert.equal(b.gemeten_op, '2026-11-30T12:00:00.000Z');
    assert.deepEqual(b.boom, { sha: 'abc1234', afwijkingen: 3 });
    assert.equal(b.node, 'v22.0.0');
    /* En de meting moet zeggen dat zij machinegebonden en een bovengrens is. */
    assert.match(b.let_op, /BOVENGRENS/);
  });

  test('een stukke git geeft null en niet een gok', () => {
    const b = boomstaat('/bestaat/niet', {
      lezer: () => { throw new Error('geen git'); },
    });
    assert.deepEqual(b, { sha: null, afwijkingen: null });
  });

  test('boomstaat telt de afwijkende paden uit porcelain', () => {
    const b = boomstaat('.', {
      lezer: (args) => (args[0] === 'rev-parse' ? 'deadbeef\n' : ' M a.js\n?? b/\n'),
    });
    assert.deepEqual(b, { sha: 'deadbeef', afwijkingen: 2 });
    const schoon = boomstaat('.', {
      lezer: (args) => (args[0] === 'rev-parse' ? 'deadbeef\n' : '\n'),
    });
    assert.equal(schoon.afwijkingen, 0);
  });
});

/* ===================================================================== 6 */
describe('de proefopzetten', () => {
  test('de doorzetproef zet de tempogrens hoog en de grensproef de rijlengte laag', () => {
    assert.equal(Number(PROEVEN.doorzet.env.RAPPORT_MAX_PER_IP) > 100, true);
    assert.equal(Number(PROEVEN.grens.env.RAPPORT_RIJLENGTE) < 10, true);
    /* De tempoproef MOET op de standaardwaarden draaien, anders meet zij de
       begrenzer niet die in productie staat. */
    assert.deepEqual(PROEVEN.tempo.env, {});
  });
});
