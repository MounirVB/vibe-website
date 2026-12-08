/* ============================================================================
   TOETS — DE KANALEN EN DE RECHTEN PER GEBRUIKSVORM
   ----------------------------------------------------------------------------
   Deze toetsen bewaken geen gedrag maar een POSITIE: wat mag er met deze bron,
   en wat staat er gemeten over de kanalen. Dat hoort in een toets omdat een
   vlag die stil omklapt een rapport verandert zonder dat iemand het ziet —
   precies wat er bij `ep_online` en `ibis` is gebeurd.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  KANALEN, NIET_GEBRUIKTE_KANALEN, GEBRUIKSVORM, TOESTEMMING, PER_GEBRUIKSVORM,
  RECHTEN_CAPACITEITSKAART, DISCLAIMER_BRON, AFRADING_BRON, VERNIEUWD_OP,
  VERNIEUWINGSBELOFTE, mag,
} from '../bron.mjs';
import { BRON_TELLING, FASE_UIT_BRON } from '../netuitbreidingen.mjs';

describe('de rechten per gebruiksvorm', () => {
  test('elke gebruiksvorm die de opdracht noemt, heeft een gemeten uitkomst', () => {
    for (const vorm of Object.keys(GEBRUIKSVORM)) {
      const m = mag(vorm);
      assert.ok(Object.values(TOESTEMMING).includes(m.uitkomst), `${vorm} heeft geen geldige uitkomst`);
      assert.ok(m.grond && m.grond.length > 20, `${vorm} draagt geen grond`);
    }
  });

  test('ophalen, interne verwerking, klantrapport, visualisatie en afgeleide analyse mogen', () => {
    for (const v of ['OPVRAGING', 'INTERNE_VERWERKING', 'KLANTRAPPORT', 'DATAVISUALISATIE', 'AFGELEIDE_ANALYSE']) {
      assert.equal(mag(v).uitkomst, TOESTEMMING.TOEGESTAAN, v);
    }
  });

  test('een SEO-pagina en commerciële herpublicatie mogen NIET', () => {
    /* DIT IS DE KERN VAN DE UITKOMST VAN DEZE RONDE. Het directiebesluit heft
       ONS voorbehoud op; het verleent geen recht dat de bronhouder niet heeft
       gegeven. Wie deze toets groen wil krijgen door de waarde te wijzigen,
       moet eerst een licentie meten. */
    assert.equal(mag('SEO_PAGINA').uitkomst, TOESTEMMING.GEWEIGERD);
    assert.equal(mag('COMMERCIELE_HERPUBLICATIE').uitkomst, TOESTEMMING.GEWEIGERD);
    assert.match(mag('SEO_PAGINA').voorwaarde, /netcongestieanalyse/);
  });

  test('AI-training is uitdrukkelijk geweigerd, met de grond uit robots.txt', () => {
    const m = mag('AI_TRAINING');
    assert.equal(m.uitkomst, TOESTEMMING.GEWEIGERD);
    assert.match(m.grond, /ai-train=no/);
    assert.match(m.grond, /2019\/790/);
  });

  test('opslag en historische momentopnamen zijn ONBEVESTIGD en niet stil toegestaan', () => {
    for (const v of ['OPSLAG', 'HISTORISCHE_MOMENTOPNAME']) {
      assert.equal(mag(v).uitkomst, TOESTEMMING.ONBEVESTIGD, v);
      assert.ok(mag(v).voorwaarde, `${v} hoort een voorwaarde te dragen`);
    }
  });

  test('een onbekende gebruiksvorm is geen toestemming', () => {
    const m = mag('PUBLICEER_ALLES');
    assert.equal(m.uitkomst, TOESTEMMING.ONBEVESTIGD);
    assert.match(m.grond, /geen gemeten gebruiksvorm/);
  });

  test('de post voor bronnen.mjs staat op klantrapport TRUE en publiek FALSE', () => {
    assert.equal(RECHTEN_CAPACITEITSKAART.intern, true);
    assert.equal(RECHTEN_CAPACITEITSKAART.klantrapport, true);
    assert.equal(RECHTEN_CAPACITEITSKAART.publiek, false,
      'publiek mag niet aan: er is geen licentie gemeten voor herpublicatie');
    assert.ok(RECHTEN_CAPACITEITSKAART.credit, 'CC-achtige naamsvermelding is hier beleid, niet optioneel');
    assert.match(RECHTEN_CAPACITEITSKAART.voorwaarde, /ai-train=no/);
  });

  test('de post heeft dezelfde vorm als de posten in RECHTEN in bronnen.mjs', async () => {
    /* Zodat naad 1 een regel vervangen is en geen verbouwing. */
    const { RECHTEN } = await import('../../bronnen.mjs');
    for (const sleutel of ['intern', 'klantrapport', 'publiek', 'licentie']) {
      assert.ok(sleutel in RECHTEN_CAPACITEITSKAART, `${sleutel} ontbreekt`);
      assert.equal(typeof RECHTEN_CAPACITEITSKAART[sleutel], typeof RECHTEN.pdok_bag_wfs[sleutel] ?? 'string');
    }
  });

  test('de disclaimer en de afrading van de bron staan er letterlijk', () => {
    assert.match(DISCLAIMER_BRON, /U kunt hier geen rechten aan ontlenen/);
    assert.match(AFRADING_BRON, /afgeraden om puur op basis van de capaciteitskaart investeringen te doen/);
  });

  test('PER_GEBRUIKSVORM is bevroren; een module kan de rechten niet omzetten', () => {
    assert.throws(() => { PER_GEBRUIKSVORM.SEO_PAGINA = { uitkomst: 'TOEGESTAAN' }; });
    assert.equal(PER_GEBRUIKSVORM.SEO_PAGINA.uitkomst, TOESTEMMING.GEWEIGERD);
  });
});

describe('de gemeten kanalen', () => {
  test('alle zeven exportbestanden staan erin, met status en meetdatum', () => {
    const sleutels = Object.keys(KANALEN);
    assert.equal(sleutels.length, 7, 'de bron biedt zeven bestanden aan');
    for (const s of sleutels) {
      assert.match(KANALEN[s].pad, /^\/api\/download\//, `${s} moet via het aangeboden kanaal gaan`);
      assert.equal(KANALEN[s].gemeten, '2026-11-30');
      assert.ok(Number.isInteger(KANALEN[s].status), `${s} draagt geen HTTP-status`);
    }
  });

  test('ALLE ZEVEN bestanden staan uiteindelijk op 200', () => {
    /* DE LES VAN DEZE RONDE: ExpiredToken is herhaalbaar, en met een unieke
       queryparameter zelfs meteen. Wie de eerste meting als eindstand had
       vastgelegd, had twee bereikbare bestanden als onbereikbaar in het
       register gezet — en dan was het hele hoogspanningsnet cijferloos
       gebleven. */
    for (const s of Object.keys(KANALEN)) {
      assert.equal(KANALEN[s].status, 200, s);
    }
  });

  test('de twee bestanden die eerst faalden, dragen hun eerste meting erbij', () => {
    for (const s of ['voedingsgebieden', 'tennetgebieden']) {
      assert.match(KANALEN[s].eerste_meting, /ExpiredToken/, s);
    }
    assert.match(KANALEN.tennetgebieden.eerste_meting, /cf-cache-status MISS/,
      'de oplossing hoort naast de val te staan');
  });

  test('de vijf bereikbare bestanden dragen hun gemeten rijaantal', () => {
    assert.equal(KANALEN.congestie_pc6.rijen, 462935);
    assert.equal(KANALEN.tennetcongestie.rijen, 271);
    assert.equal(KANALEN.projecten.rijen, 937);
    assert.equal(KANALEN.voedingsgebieden_year_granularity.rijen, 1701);
    assert.equal(KANALEN.voedingsgebieden.rijen, 605,
      'precies het aantal unieke voedingsgebieden in congestie_pc6.csv');
  });

  test('DE TELLINGEN OVER projecten.csv MOETEN OPTELLEN TOT 937', () => {
    /* HIER GING HET MIS. De oplevering noemde de bronverdeling als
       "Investeringsplan 527 + 'Laatste Inzichten' 302 + 'Laatste inzichten'
       107" en presenteerde dat als de hele 937. Het is 936: één rij draagt
       geen bron. Dezelfde fout is bij de fases niet gemaakt (247 + 319 + 224
       + 147 = 937), maar niets hield dat vast.

       Vanaf nu wel. Een verdeling die niet optelt tot het gemeten rijaantal,
       dekt het bestand niet en valt hier om. */
    const uitBron = Object.values(BRON_TELLING).reduce((a, b) => a + b, 0);
    assert.equal(uitBron, KANALEN.projecten.rijen,
      `de bronverdeling telt op tot ${uitBron} en het bestand heeft ${KANALEN.projecten.rijen} rijen`);

    /* En de lege categorie staat er met naam en al in, niet weggelaten. */
    assert.equal(BRON_TELLING[''], 1, 'de ene rij zonder bron hoort in de telling te staan');
    assert.equal(BRON_TELLING.Investeringsplan, 527);

    const uitFase = Object.values(FASE_UIT_BRON).reduce((a, b) => a + b.gemeten_aantal, 0);
    assert.equal(uitFase + 147, KANALEN.projecten.rijen,
      'de drie gepubliceerde fases plus de 147 rijen zonder fase horen 937 te zijn');
  });

  test('de jaargranulariteitstabel staat gemarkeerd als niet-gedocumenteerd', () => {
    assert.match(KANALEN.voedingsgebieden_year_granularity.documentatie, /ONTBREEKT/);
  });

  test('de niet-gebruikte kanalen noemen alle vier een reden', () => {
    assert.ok(NIET_GEBRUIKTE_KANALEN.length >= 4);
    for (const k of NIET_GEBRUIKTE_KANALEN) {
      assert.ok(k.kanaal && k.gemeten && k.reden, `${k.kanaal} is niet volledig verantwoord`);
    }
    const esri = NIET_GEBRUIKTE_KANALEN.find((k) => /Esri/.test(k.kanaal));
    assert.equal(esri.gemeten, 'NIET OPGEVRAAGD',
      'een verboden kanaal wordt niet "even" gemeten om te kijken of het open staat');
    assert.match(esri.reden, /kanaalgebonden/);
  });
});

describe('de actualiteit', () => {
  test('alleen vier netbeheerders hebben een gepubliceerde vernieuwingsdatum', () => {
    const met = Object.entries(VERNIEUWD_OP).filter(([, d]) => d !== null).map(([s]) => s);
    assert.deepEqual(met.sort(), ['enexis', 'liander', 'stedin', 'tennet']);
  });

  test('de drie netbeheerders zonder datum staan er expliciet op null', () => {
    /* NULL EN NIET WEGGELATEN. Een ontbrekende sleutel zou undefined geven en
       undefined leest in een template als leeg; null met een toets erop is een
       bewering: wij weten het niet. */
    for (const s of ['westland_infra', 'coteq', 'rendo']) {
      assert.ok(s in VERNIEUWD_OP, `${s} hoort in de tabel te staan`);
      assert.equal(VERNIEUWD_OP[s], null, s);
    }
  });

  test('de twee vernieuwingsbeloftes van de bron staan er beide, met de afwijking erbij', () => {
    assert.match(VERNIEUWINGSBELOFTE.kleur_capaciteit_netuitbreiding, /kwartaal/);
    assert.equal(VERNIEUWINGSBELOFTE.wachtrij, 'maandelijks');
    assert.match(VERNIEUWINGSBELOFTE.afwijkende_uitspraak_faq, /strengste/);
  });
});
