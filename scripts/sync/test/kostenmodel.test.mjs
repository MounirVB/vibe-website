/* ============================================================================
   TOETS — HET KOSTENMODEL (§38): DE SOMMEN EN DE MARKERINGEN
   ----------------------------------------------------------------------------
   §38 eindigt met twee regels, en die twee zijn wat deze toets bewaakt:

       "Markeer onbevestigde kosten als schattingen."
       "Geen fictieve nauwkeurigheid."

   DE SOMMEN WORDEN GEPIND omdat een kostenmodel een document is dat verder
   wordt gelezen dan het wordt nagerekend. Verandert iemand de bewaartermijn van
   zeven dagen, dan hoort het getal "wat er op schijf staat" mee te schuiven en
   niet stil hetzelfde te blijven. Dat is precies het soort stille afwijking
   waarvoor hier een getal staat.

   DE MARKERINGEN WORDEN GEPIND omdat de poort erin zit. `invoer()` weigert een
   waarde zonder herkomst, een SCHATTING zonder reden, een NIET_GEMETEN mét een
   waarde, en een GEMETEN zonder waarde. Haal een van die vier weigeringen weg
   en deze toets wordt rood — en dat is de bedoeling: zonder die poort kan een
   verzonnen tarief er ongemerkt in.

   WAT DEZE TOETS NIET DOET: beweren dat de bedragen juist zijn. Er staan geen
   bedragen in dit model behalve één nul, en die nul is gelezen uit
   `docs/implementatie-fase1/register-a-fase1.md`. Een toets kan niet nameten of
   Railway geld kost; hij kan wel nameten dat het model geen getal invult dat
   niemand heeft gemeten.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  INVOER, VOLUMES, ZEKERHEID, invoer, perVolume, kostenmodel, telling,
} from '../kostenmodel.mjs';

describe('de poort op elke invoerwaarde', () => {
  test('een waarde zonder herkomst wordt geweigerd', () => {
    assert.throws(() => invoer({
      sleutel: 'x', waarde: 1, eenheid: 's', zekerheid: ZEKERHEID.GEMETEN,
    }), /geen `bron`/);
  });

  test('een SCHATTING zonder reden wordt geweigerd', () => {
    assert.throws(() => invoer({
      sleutel: 'x', waarde: 1, eenheid: 's', zekerheid: ZEKERHEID.SCHATTING, bron: 'ergens',
    }), /SCHATTING zonder `waarom`/);
  });

  test('een NIET_GEMETEN waarde die tóch een getal draagt, wordt geweigerd', () => {
    assert.throws(() => invoer({
      sleutel: 'x', waarde: 42, eenheid: '€', zekerheid: ZEKERHEID.NIET_GEMETEN, bron: 'ergens', waarom: 'omdat',
    }), /draagt wél een waarde/);
  });

  test('een GEMETEN waarde zonder getal wordt geweigerd', () => {
    assert.throws(() => invoer({
      sleutel: 'x', waarde: null, eenheid: 's', zekerheid: ZEKERHEID.GEMETEN, bron: 'ergens',
    }), /heeft geen waarde/);
  });

  test('een onbekende zekerheidsklasse wordt geweigerd', () => {
    assert.throws(() => invoer({
      sleutel: 'x', waarde: 1, eenheid: 's', zekerheid: 'ONGEVEER', bron: 'ergens',
    }), /geen ZEKERHEID/);
  });

  test('elke invoerwaarde van het model draagt een herkomst', () => {
    for (const [sleutel, i] of Object.entries(INVOER)) {
      assert.ok(i.bron && i.bron.length > 20,
        `${sleutel} heeft geen bruikbare herkomst. Zet er het pad en het regelnummer bij waar het getal `
        + 'staat, of de opdracht waarmee het is gemeten.');
      assert.equal(i.sleutel, sleutel, 'de sleutel in het object en de sleutel van de ingang moeten gelijk zijn');
    }
  });
});

describe('geen enkel bedrag is verzonnen (§38 en §5)', () => {
  test('elke post in euro\'s staat op NIET_GEMETEN met een reden', () => {
    const inEuro = Object.values(INVOER).filter((i) => i.eenheid?.startsWith('€'));
    assert.ok(inEuro.length >= 6, `er horen minstens zes europosten te zijn; gemeten ${inEuro.length}`);
    for (const i of inEuro) {
      assert.equal(i.zekerheid, ZEKERHEID.NIET_GEMETEN,
        `${i.sleutel} draagt een bedrag. In deze repository staat geen enkel extern tarief; een bedrag `
        + 'hier is dus niet gemeten. Zet hem op NIET_GEMETEN met de reden, of noem het pad waar het '
        + 'tarief werkelijk staat.');
      assert.equal(i.waarde, null);
      assert.ok(i.waarom && i.waarom.length > 30, `${i.sleutel} mist de reden waarom het bedrag leeg is`);
    }
  });

  test('de enige bevestigde bedragspost is de nul van de externe bronnen', () => {
    const m = kostenmodel();
    assert.equal(m.externe_bronkosten.waarde, 0);
    assert.equal(m.externe_bronkosten.zekerheid, ZEKERHEID.GEMETEN);
    assert.match(m.externe_bronkosten.bron, /register-a-fase1\.md/);
  });

  test('geen enkele invoerwaarde noemt een interne verkoopprijs', () => {
    /* §5 verbiedt publicatie van interne prijzen. De zes INTERNE posten in
       `data/prijzen/prijsstaffels.json` staan alle op ONTBREEKT, en ook als zij
       gevuld waren, mogen hun sleutels hier niet als bedrag opduiken. */
    const verboden = [
      'pv_investering_per_kwp', 'batterij_investering_per_kwh',
      'monitoring_per_locatie_per_jaar', 'brutomarge_doel_deel',
    ];
    const tekst = JSON.stringify(INVOER);
    for (const v of verboden) {
      /* `montage_uurtarief_intern` mag WEL genoemd worden: hij staat in
         `onderhoud_uurtarief.waarom` als de reden waarom er geen uurtarief in
         dit model staat. Dat is het tegenovergestelde van publiceren. */
      assert.ok(!tekst.includes(`"${v}"`), `${v} hoort niet als sleutel in het kostenmodel te staan`);
    }
    for (const i of Object.values(INVOER)) {
      assert.ok(!(i.eenheid?.startsWith('€') && typeof i.waarde === 'number' && i.waarde > 0),
        `${i.sleutel} draagt een bedrag groter dan nul; controleer of dat geen interne prijs is`);
    }
  });
});

describe('de sommen per volume', () => {
  test('de drie volumes die §38 letterlijk noemt', () => {
    assert.deepEqual(VOLUMES, [100, 1000, 10000]);
  });

  test('de rekenlast is lineair in het aantal rapportages', () => {
    const a = perVolume(100);
    const b = perVolume(1000);
    assert.equal(a.rekenseconden, 200, '100 × 2 s gemeten verwerkingstijd');
    assert.equal(b.rekenseconden, 2000);
    assert.equal(b.rekenseconden, a.rekenseconden * 10,
      'de rekenlast moet lineair zijn; is zij dat niet, dan zit er een drempel in de som die niet is gemeten');
  });

  test('de externe verzoeken zijn vijf per rapportage, met een bovengrens van tien', () => {
    const v = perVolume(1000);
    assert.equal(v.externe_verzoeken, 5000);
    assert.equal(v.externe_verzoeken_bovengrens, 10000,
      'register-a-fase1.md noemt één herhaling per bron bij een storing; die bovengrens hoort erbij');
  });

  test('bytes per rapportage: PDF + bijlage + HTML + momentopname, uit vier metingen', () => {
    const v = perVolume(100);
    assert.equal(v.bytes_per_rapportage, 152201 + 368451 + 77259 + 16620);
    assert.equal(v.bytes_per_rapportage, 614531);
  });

  test('WAT ER STAAT is kleiner dan WAT ER WORDT GESCHREVEN, en wel met de bewaartermijn', () => {
    const v = perVolume(10000);
    assert.ok(v.opslag_maand_mb > v.opslag_gelijktijdig_mb,
      'bij een bewaartermijn korter dan een maand hoort de schijfbehoefte kleiner te zijn dan de '
      + 'maandelijkse schrijflast. Zijn ze gelijk, dan rekent het model de bewaartermijn niet mee en '
      + 'leest een inkoper een vier keer te grote schijf.');
    /* 7/30 van de maandschrijflast, op een decimaal afgerond. */
    const verwacht = Math.round(v.opslag_maand_mb * (7 / 30) * 10) / 10;
    assert.ok(Math.abs(v.opslag_gelijktijdig_mb - verwacht) <= 0.2,
      `de gelijktijdige opslag (${v.opslag_gelijktijdig_mb} MB) hoort 7/30 van de maandlast `
      + `(${verwacht} MB) te zijn`);
  });

  test('de bewaartermijn werkt door in de som', () => {
    const korter = { ...INVOER, bewaartermijn_dagen: invoer({
      sleutel: 'bewaartermijn_dagen', waarde: 1, eenheid: 'dagen', zekerheid: ZEKERHEID.GEMETEN,
      bron: 'toets: een kortere termijn om de doorwerking te meten',
    }) };
    const zeven = perVolume(10000);
    const een = perVolume(10000, korter);
    assert.equal(een.bewaartermijn_dagen, 1);
    assert.ok(een.opslag_gelijktijdig_mb < zeven.opslag_gelijktijdig_mb / 5,
      'een zeven keer kortere bewaartermijn hoort de schijfbehoefte ongeveer zeven keer kleiner te maken. '
      + 'Schuift dit getal niet mee, dan is de termijn in de som een decoratie.');
  });

  test('de wandkloktijd gebruikt de GEMETEN gelijktijdigheidsgrens van twee', () => {
    const v = perVolume(10000);
    assert.equal(v.wandkloktijd_uren_bij_grens, Math.round((v.rekenseconden / 2 / 3600) * 100) / 100);
  });
});

describe('de vaste posten', () => {
  test('de landelijke gebiedsaggregatie is een SCHATTING met de afleiding erbij', () => {
    const g = kostenmodel().landelijke_gebiedsaggregatie;
    assert.equal(g.zekerheid, ZEKERHEID.SCHATTING,
      'opschalen van 30 gemeten gemeenten naar 342 is een schatting en geen meting');
    assert.match(g.waarom, /bovengrens/,
      'de reden moet zeggen WELKE kant de schatting op afwijkt; een schatting zonder richting is een gok');
    assert.equal(g.per_gemeente_s, Math.round((3546.4 / 30) * 10) / 10);
    assert.equal(g.landelijk_s, Math.round((3546.4 / 30) * 342));
    assert.equal(g.dekking, '341 van 342 gemeenten',
      'de dekking hoort erbij: één gemeente (Rotterdam) heeft geen profiel en dat is gemeten');
  });

  test('de SEO-herbouwduur blijft LEEG met de reden', () => {
    const s = kostenmodel().seo_herbouw;
    assert.equal(s.duur_s, null,
      'er is geen gemeten generatieduur in deze repository; een getal hier zou verzonnen zijn');
    assert.equal(s.zekerheid, ZEKERHEID.NIET_GEMETEN);
    assert.match(s.waarom, /NIET GEMETEN|niet gedraaid|geen meetartefact/i);
    /* De aantallen die er WEL zijn, staan er wel. Een lege post is niet hetzelfde
       als een onbekende post. */
    assert.equal(s.bestanden, 397);
    assert.equal(s.canonieke_urls, 431);
  });

  test('de Authority-post rekent de uurlijkse last uit de gemeten bouwduur', () => {
    const a = kostenmodel().authority_producten;
    assert.equal(a.producten, 4);
    assert.equal(a.bestanden, 459);
    assert.equal(a.verzoeken, 0, 'de Authority-producten staan op eigen registers en doen geen verzoek');
    assert.equal(a.per_maand_uurlijks_minuten, Math.round((24 * 30 * 258 / 60000) * 10) / 10);
  });

  test('de synchronisatiepost noemt beide verzoektellingen', () => {
    const s = kostenmodel().synchronisatie;
    assert.equal(s.verzoeken_per_echte_cyclus, 2);
    assert.equal(s.verzoeken_per_maand_uurlijks, 1440,
      '24 × 30 × 2 — dit is de BOVENGRENS en niet de planning');
    assert.equal(s.verzoeken_per_jaar_volgens_houdbaarheid, 2,
      'het register geeft bestuurlijke_gebieden 365 dagen houdbaarheid; dan hoort die bron één keer per '
      + 'jaar te worden gehaald en niet elk uur. Dat verschil is het hele antwoord op "voorkom onnodige '
      + 'API-aanroepen".');
  });

  test('de databasepost zegt dat er geen database is', () => {
    const d = INVOER.database_tarief;
    assert.equal(d.zekerheid, ZEKERHEID.NIET_GEMETEN);
    assert.match(d.waarom, /GEEN DATABASE/,
      'een lege databasepost leest als "nog niet gemeten". Hier is de reden dat de component niet bestaat, '
      + 'en dat is iets anders.');
    assert.match(d.waarom, /bestandssysteem/);
  });
});

describe('de telling die onder het model staat', () => {
  test('elke invoerwaarde valt in precies één zekerheidsklasse', () => {
    const t = telling();
    assert.equal(t.GEMETEN + t.SCHATTING + t.NIET_GEMETEN, t.totaal);
    assert.ok(t.totaal >= 30, `het model hoort minstens dertig invoerwaarden te hebben; gemeten ${t.totaal}`);
  });

  test('er zijn meer gemeten waarden dan lege', () => {
    const t = telling();
    assert.ok(t.GEMETEN > t.NIET_GEMETEN,
      `een kostenmodel met meer lege dan gemeten posten is geen model. Gemeten ${t.GEMETEN}, `
      + `leeg ${t.NIET_GEMETEN}.`);
  });
});
