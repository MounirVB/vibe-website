/* ============================================================================
   TOETS — DE PUBLICATIEBATCH, HERBEOORDEELD OP DE NIEUWE GEBIEDSPROFIELEN
   ----------------------------------------------------------------------------
   SEO-04 (FC §24) vroeg: herbeoordeel alle bestaande publicatiekandidaten. Het
   bewijsveld noemde als openstaand punt dat die herbeoordeling nog niet op de
   NIEUWE gebiedsprofielen was gedaan.

   WAT DEZE TOETS BEWAAKT, en het is in alle drie de punten een EIS:

     1. de twaalf provincies halen SEVEN van de acht poorten en vallen om op
        precies één: P3_KANNIBALISATIE. Vóór deze ronde vielen zij om op
        P2_EIGEN_INHOUD, en dan is niet te zien dat hun DATA klopt;
     2. de reden van die ene weigering is dat de URL al bestaat, en niet dat
        er iets aan het gegeven mankeert. Dat verschil bepaalt de
        vervolgstap: de profielgegevens horen op de BESTAANDE pagina;
     3. er is NIETS gepubliceerd. Geen enkele kandidaat bereikt GEPUBLICEERD,
        en de drempel van §24 blijft staan.

   DE GETALLEN WORDEN HIER OPNIEUW BEREKEND en niet uit een verslag gelezen.
   `HERBEOORDELING_PROFIELEN` in pilot.mjs draagt ze als constante; wijkt de
   meting af, dan is deze toets rood en moet dat blok worden bijgewerkt — in
   plaats van dat een lezer een getal naleest dat niet meer klopt. Dat is
   dezelfde reden waarom BATCHSTAND bestaat.

   WAAROM DE VOLLEDIGE RUN HIER NIET DRAAIT. `--volledig` beoordeelt 1.465
   kandidaten en kost in de meting ruim twintig seconden; deze toets beoordeelt
   de TWAALF PROVINCIES voluit en de steekproef voor de rest. Dat is precies
   wat zij moet meten: de verschuiving zit in die twaalf.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { beslisAlles, telling, STATUS, POORTEN } from '../besluit.mjs';
import { alleKandidaten } from '../kandidaten.mjs';
import { ADVIES, adviesVoor, FAMILIES } from '../entiteiten.mjs';
/* EEN NAAMRUIMTE-IMPORT VOOR DE NIEUWE INGANG, en dat is geen stijlkeuze.
   `import { gebiedsprofielVoorGebied }` laat dit bestand op een entiteiten.mjs
   ZONDER die export al bij het LADEN stranden met een SyntaxError, en dan is de
   uitslag "het bestand bestaat niet" in plaats van "de provinciekandidaat
   draagt geen profiel". Gemeten met de versie van vóór deze ronde: met de
   naamsimport 1 toets en 0 groen; met deze vorm 14 toetsen waarvan 5 rood op
   GEDRAG. */
import * as E from '../entiteiten.mjs';
import { BATCHSTAND, HERBEOORDELING_PROFIELEN, GEEN_GRENS } from '../pilot.mjs';

const gebiedsprofielVoorGebied = (...a) => {
  assert.equal(typeof E.gebiedsprofielVoorGebied, 'function',
    'entiteiten.mjs kent geen gebiedsprofielVoorGebied(): de leeslaag is op de GEMEENTE '
    + 'vastgelegd en kan een provincie- of netgebiedprofiel niet bereiken');
  return E.gebiedsprofielVoorGebied(...a);
};

const NU = '2026-12-05';

/* ============================================================================
   DE TWAALF PROVINCIES, MAAR VIA DE VOLLEDIGE KANDIDATENLIJST
   ----------------------------------------------------------------------------
   EEN GEMETEN VAL, EN ZIJ KOSTTE DEZE TOETS EEN RONDE. De eerste versie riep
   `FAMILIEBOUWERS.provincie()` aan en gaf die twaalf LOS aan `beslisAlles()`.
   Dat gaf een ANDERE uitslag dan de productieroute: P1_VRAAGBEWIJS werd rood
   (het registeradvies PROEF laat precies één pagina toe, en zonder de andere
   families is die telling anders) en P3_KANNIBALISATIE werd juist GROEN.

   DRIE VAN DE ACHT POORTEN KIJKEN NAAR DE HELE LIJST: P1 telt hoe vaak een
   registerrij al is gebruikt, P3 vergelijkt met de eerder goedgekeurde
   kandidaten, en P6 meet overlap tegen het hele corpus. Een familie los
   beoordelen meet dus iets anders dan de pilot doet — en een toets die dat
   doet, meet zijn eigen opstelling.

   Daarom loopt deze toets door `alleKandidaten()` met de grens van ALLEEN de
   provinciefamilie weggehaald, precies zoals `pilot.mjs --volledig` het doet.
   ========================================================================== */
function provinciebesluiten() {
  const uit = beslisAlles(alleKandidaten({ steekproef: { provincie: { max: GEEN_GRENS } } }), { nu: NU })
    .filter((x) => x.kandidaat.familie === 'provincie');
  assert.equal(uit.length, 12, `gemeten ${uit.length} provinciekandidaten`);
  return uit;
}

/** Alleen de kandidaten, zonder de besluiten. */
function provinciekandidaten() {
  return alleKandidaten({ steekproef: { provincie: { max: GEEN_GRENS } } })
    .filter((x) => x.familie === 'provincie');
}

/* ========================================================================== */
describe('de twaalf provincies dragen hun samengestelde profiel', () => {
  test('alle twaalf hebben een gebiedsprofiel, en dat is nieuw', () => {
    /* VÓÓR DEZE RONDE BESTOND ER GEEN PROVINCIEPROFIEL. De familiebouwer droeg
       een VASTE waarschuwing met die grond ("alle 342 zijn van de soort
       gemeente"), en die zin is sinds 5 december 2026 onwaar. */
    const k = provinciekandidaten();
    assert.equal(k.length, 12);
    for (const x of k) {
      assert.ok(x.gebiedsprofiel, `${x.sleutel || x.route} draagt geen gebiedsprofiel`);
      assert.ok(x.gebiedsprofiel.velden >= 3,
        `${x.sleutel || x.route}: ${x.gebiedsprofiel.velden} velden uit het profiel`);
      assert.ok(x.gebiedsprofiel.leden_meegeteld > 0);
      assert.equal(x.gebiedsprofiel.leden_meegeteld, x.gebiedsprofiel.leden_aangeboden,
        `${x.sleutel || x.route}: de som loopt niet over alle gemeenten van deze provincie`);
    }
  });

  test('de oude vaste waarschuwing is weg, en geen enkele kandidaat draagt haar nog', () => {
    /* EEN VASTE WAARSCHUWING DIE EEN GEMETEN STAND VASTLEGT, WORDT EEN ONWARE
       ZIN. Deze toets is de spiegel: zij valt om zodra die zin terugkomt. */
    for (const x of provinciekandidaten()) {
      for (const w of x.waarschuwingen || []) {
        assert.ok(!/de profielenlaag draagt uitsluitend gemeenten/.test(w),
          `${x.sleutel || x.route} draagt nog de verjaarde waarschuwing: ${w}`);
      }
    }
  });

  test('de bouwjaarverdeling is NIET opgeteld, en dat staat als waarschuwing', () => {
    /* `voegProfielenSamen()` weigert een verdeling op te tellen omdat het
       verschil stil in de som schuift zodra één gemeente een restpost mist.
       Die weigering hoort zichtbaar te zijn en niet stil. */
    for (const x of provinciekandidaten()) {
      assert.ok((x.waarschuwingen || []).some((w) => /Niet opgeteld over de gemeenten: bouwjaar_klassen/.test(w)),
        `${x.sleutel || x.route} meldt niet dat de bouwjaarverdeling niet is opgeteld`);
    }
  });

  test('elke bron van een provinciekandidaat is naspeurbaar', () => {
    /* P2_EIGEN_INHOUD eist ten minste één bron met zowel een url als een
       ophaaldatum. Dat was de weigeringsgrond ná het profiel en vóór
       `bron_url`; deze toets meet de reparatie bij de BRON en niet bij de
       poort. */
    for (const x of provinciekandidaten()) {
      const naspeurbaar = (x.bronnen || []).filter((b) => b.url && b.opgehaald);
      assert.ok(naspeurbaar.length >= 1,
        `${x.sleutel || x.route}: geen enkele bron draagt zowel een url als een ophaaldatum`);
      for (const b of naspeurbaar) {
        assert.match(b.url, /^https?:\/\//, `${x.sleutel || x.route}: '${b.url}' is geen URL`);
      }
    }
  });

  test('een provincieprofiel draagt geen capaciteitsgegeven', () => {
    /* `PER_GEBRUIKSVORM.SEO_PAGINA` = GEWEIGERD. De projectie houdt dat tegen,
       en deze toets meet dat de nieuwe lezer daar geen gat in maakt. */
    for (const x of provinciekandidaten()) {
      const tekst = JSON.stringify({ feiten: x.feiten, bronnen: x.bronnen });
      for (const w of ['Capaciteitskaart', 'kleurcode', 'voedingsgebied_id', 'netvlak']) {
        assert.ok(!tekst.includes(w), `${x.sleutel || x.route} draagt '${w}'`);
      }
    }
  });
});

/* ========================================================================== */
describe('de poorten over de twaalf provincies', () => {
  test('zeven van de acht poorten zijn groen; de achtste is P3_KANNIBALISATIE', () => {
    const besluiten = provinciebesluiten();
    for (const { kandidaat, besluit: b } of besluiten) {
      const rood = b.poorten.filter((p) => !p.ok).map((p) => p.poort);
      assert.deepEqual(rood, [HERBEOORDELING_PROFIELEN.provincie_enige_rode_poort],
        `${kandidaat.route}: rode poorten ${JSON.stringify(rood)}`);
      assert.equal(b.poorten.filter((p) => p.ok).length,
        HERBEOORDELING_PROFIELEN.provincie_poorten_gehaald);
    }
  });

  test('de reden is dat de URL al bestaat, en niet dat het gegeven mankeert', () => {
    /* DIT IS HET ANTWOORD VAN DE HERBEOORDELING. Een weigering op "de URL
       bestaat al" zegt: zet het gegeven op de bestaande pagina. Een weigering
       op "geen eigen inhoud" zou zeggen: er is geen gegeven. Die twee vragen
       een tegengestelde vervolgstap, en daarom mag deze toets niet op de
       status alleen meten. */
    const besluiten = provinciebesluiten();
    for (const { kandidaat, besluit: b } of besluiten) {
      const p3 = b.poorten.find((p) => p.poort === 'P3_KANNIBALISATIE');
      /* OP DE METING EN NIET OP DE SAMENVATTING. `p3.waarom` noemt de eerste
         drie botsingen en daarna "en 2 meer"; bij vier van de twaalf
         provincies staat URL_BESTAAT niet in die eerste drie. Een toets die op
         de tekst matcht, meet dus de afkapping en niet de botsing. */
      /* DE BOTSING DRAAGT EEN PAD MET EEN VOORLOOPSTREEP ('/regios/drenthe') en
         de kandidaat een route zonder ('regios/drenthe'). Dat verschil is
         gemeten en niet aangenomen; vergelijken zonder die normalisatie geeft
         twaalf keer 'geen botsing' bij twaalf echte botsingen. */
      const eigenUrl = `/${String(kandidaat.route).replace(/^\//, '')}`;
      const eigen = (p3.meting?.botsingen || [])
        .find((x) => x.regel === 'URL_BESTAAT' && x.url === eigenUrl);
      assert.ok(eigen,
        `${kandidaat.route}: geen URL_BESTAAT-botsing met de eigen route — ${p3.waarom}`);
      assert.match(eigen.waarom, /is al een bestaande pagina/);
      const p2 = b.poorten.find((p) => p.poort === 'P2_EIGEN_INHOUD');
      assert.equal(p2.ok, true, `${kandidaat.route}: P2 is rood — ${p2.waarom}`);
    }
  });

  test('geen enkele provincie bereikt KANDIDAAT of GEPUBLICEERD', () => {
    const besluiten = provinciebesluiten();
    for (const { kandidaat, besluit: b } of besluiten) {
      assert.equal(b.status, STATUS.GEWEIGERD_KANNIBALISEERT, `${kandidaat.route}: ${b.status}`);
      assert.notEqual(b.status, STATUS.GEPUBLICEERD);
      assert.notEqual(b.status, STATUS.WACHT_OP_VRIJGAVE);
    }
  });
});

/* ========================================================================== */
describe('de batch zelf is niet verschoven, en dat is de eerlijke uitkomst', () => {
  test('BATCHSTAND reproduceert nog steeds op de nieuwe profielen', () => {
    /* HET TOTAAL IS NIET GEGROEID, en dat hoort in een toets te staan en niet
       alleen in een verslag: rijkere gegevens leveren GEEN extra publiceerbare
       pagina's op, want de blokkerende poort is een andere. */
    const t = telling(beslisAlles(alleKandidaten(), { nu: NU }));
    assert.equal(t.kandidaten, BATCHSTAND.kandidaten);
    assert.equal(t.door, BATCHSTAND.door_alle_poorten);
  });

  test('de verschuiving is twaalf kandidaten van P2 naar P3', () => {
    const v = HERBEOORDELING_PROFIELEN;
    assert.equal(v.verschoven, 12);
    assert.equal(v.eerste_weigering_voor.P2_EIGEN_INHOUD - v.eerste_weigering_na.P2_EIGEN_INHOUD, 12);
    assert.equal(v.eerste_weigering_na.P3_KANNIBALISATIE - v.eerste_weigering_voor.P3_KANNIBALISATIE, 12);
    /* En de twee andere poorten bewogen niet. */
    assert.equal(v.eerste_weigering_na.P1_VRAAGBEWIJS, v.eerste_weigering_voor.P1_VRAAGBEWIJS);
    assert.equal(v.eerste_weigering_na.P6_UNICITEIT, v.eerste_weigering_voor.P6_UNICITEIT);
    /* De som over de poorten plus de doorgelatenen is het totaal. */
    const som = Object.values(v.eerste_weigering_na).reduce((a, b) => a + b, 0);
    assert.equal(som + v.door_alle_poorten, v.kandidaten);
  });

  test('het entiteitregister blijft de poort, en een afwijking komt uit een VASTGELEGD besluit', () => {
    /* GEEN DREMPEL VERLAGEN OM AAN EEN GETAL TE KOMEN. Dat blijft de eis. Maar
       hier stond `adviesVoor(FAMILIES.gemeente.registerrij).advies ===
       ADVIES.UITSTELLEN` als letterlijke waarde, en op 7 december 2026 heeft de
       directie dat advies omgedraaid (§1 van
       docs/strategisch-dossier/12-opdracht-strategische-correctie.md). De toets
       werd daardoor rood zonder dat er een drempel was verlaagd — hij pinde de
       BESLISSING in plaats van de eigenschap.

       De eigenschap die telt, en die hier nu wordt gemeten, is scherper dan het
       oude getal: het geldende advies mag ALLEEN afwijken van de meting wanneer
       er een vastgelegd directiebesluit onder ligt, mét opdracht en datum. Een
       stille verzwakking van de poort — iemand die het register aanpast of
       `adviesVoor()` laat doorlaten — valt daar nog steeds door, want dan is er
       een afwijking zonder besluit. */
    for (const familie of ['gemeente', 'provincie', 'bedrijventerrein', 'woonplaats']) {
      const rij = FAMILIES[familie] && FAMILIES[familie].registerrij;
      if (!rij) continue;
      const uit = adviesVoor(rij);
      assert.ok(uit.rij, `${familie}: '${rij}' heeft geen rij in het entiteitregister`);

      if (uit.advies === uit.rij.advies) {
        assert.equal(uit.besluit, null,
          `${familie}: het advies is gelijk aan de meting maar er staat tóch een besluit`);
        continue;
      }
      assert.ok(uit.besluit,
        `${familie}: het geldende advies is '${uit.advies}' en de meting '${uit.rij.advies}', `
        + 'zonder vastgelegd directiebesluit. Dat is een stille verzwakking van de poort.');
      assert.equal(uit.besluit.advies_was, uit.rij.advies);
      assert.equal(uit.besluit.advies_wordt, uit.advies);
      assert.ok(uit.besluit.opdracht.startsWith('docs/'),
        `${familie}: het besluit wijst niet naar een vastgelegd opdrachtdocument`);
      assert.match(uit.besluit.datum, /^\d{4}-\d{2}-\d{2}$/);
    }

    /* En de meting zelf is niet aangeraakt — dat is wat §1 bedoelt met
       "Behoud deze resultaten als historische nulmeting". */
    assert.equal(adviesVoor(FAMILIES.gemeente.registerrij).rij.advies, ADVIES.UITSTELLEN);
    assert.equal(adviesVoor(FAMILIES.provincie.registerrij).rij.advies, ADVIES.PROEF);
  });

  test('de acht poorten van het besluit zijn nog steeds acht', () => {
    /* Een poort die stil verdwijnt, maakt elke telling hierboven onvergelijkbaar. */
    assert.equal(Object.keys(POORTEN).length, 8);
  });
});

/* ========================================================================== */
describe('de leeslaag van de profielen kan nu elke soort bereiken', () => {
  test('gebiedsprofielVoorGebied leest gemeente, provincie en netgebied', () => {
    const gem = gebiedsprofielVoorGebied({ soort: 'gemeente', identificatie: 'GM0202' });
    assert.equal(gem.ok, true, gem.waarom);
    const prov = gebiedsprofielVoorGebied({ soort: 'provincie', identificatie: 'PV25' });
    assert.equal(prov.ok, true, prov.waarom);
    assert.ok(prov.samenstelling, 'een samengesteld profiel draagt zijn samenstelling niet');
    /* Een netgebiedprofiel draagt GEEN jaargang; de bestandsnaam is 'ENX.json'. */
    const net = gebiedsprofielVoorGebied({ soort: 'netgebied', identificatie: 'ENX', jaargang: null });
    assert.equal(net.ok, true, net.waarom);
    assert.match(net.samenstelling.waarschuwing, /ONDERGRENS/,
      'een netgebiedprofiel loopt over een deel van zijn gemeenten en moet dat zeggen');
  });

  test('een soort zonder profielen geeft een REDEN en geen lege velden', () => {
    const uit = gebiedsprofielVoorGebied({ soort: 'woonplaats', identificatie: '1296', jaargang: null });
    assert.equal(uit.ok, false);
    assert.match(uit.waarom, /geen profiel/);
    assert.deepEqual(uit.velden, []);
  });
});
