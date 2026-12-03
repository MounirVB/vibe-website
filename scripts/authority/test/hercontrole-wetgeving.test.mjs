/* ============================================================================
   TOETS — DE HERCONTROLE OP HET VERPLICHTINGENREGISTER
   ----------------------------------------------------------------------------
   DEZE BUNDEL RAAKT HET NETWERK NIET. De fixture
   `fixtures/bwb-sru-BWBR0041330.xml` is een ECHT antwoord van de
   BWB-zoekdienst, opgehaald op 4 december 2026 (HTTP 200, 87.081 bytes, 28
   records), waaruit drie van de 28 records zijn bewaard: de oudste toestand,
   de voorlaatste en de open toestand. Vorm en waarden zijn dus van de bron en
   niet verzonnen — dat onderscheid heeft deze repository al een keer gekost
   toen een toets een kleur gebruikte die de bron niet kent.

   De online meting zelf staat in de kop van `hercontrole-wetgeving.mjs`, met
   de uitkomst van die dag: drie keer GELIJK en één keer NIET_GEMETEN.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  hercontroleer, ontleedToestanden, kiesOpenToestand, regelingenUit, vraagVoor,
  HERCONTROLE, OPEN_EINDDATUM, BWB_SRU,
} from '../hercontrole-wetgeving.mjs';
import { laadVerplichtingen } from '../../rapport/wetgeving.mjs';

const FIXTURE = readFileSync(fileURLToPath(new URL('./fixtures/bwb-sru-BWBR0041330.xml', import.meta.url)), 'utf8');
const REGISTER = laadVerplichtingen();

/** Een haler die altijd hetzelfde echte antwoord teruggeeft, en de vragen bijhoudt. */
function haler(body = FIXTURE, http = 200) {
  const gevraagd = [];
  const haal = async (url) => {
    gevraagd.push(url);
    return { http_status: http, bytes: body.length, body };
  };
  return { haal, gevraagd };
}

describe('het antwoord van de BWB-zoekdienst wordt gelezen zoals de bron het geeft', () => {
  test('de drie bewaarde records komen eruit, met hun geldigheidsperiode', () => {
    const u = ontleedToestanden(FIXTURE);
    assert.equal(u.totaal, 28, 'numberOfRecords staat in het antwoord en is het totaal bij de bron');
    assert.equal(u.teruggegeven, 3, 'in deze fixture staan drie van die 28 records');
    assert.deepEqual(u.toestanden.map((t) => [t.startdatum, t.einddatum]), [
      ['2023-01-01', '2023-12-31'],
      ['2026-11-14', '2026-11-19'],
      ['2026-11-20', '9999-12-31'],
    ]);
  });

  test('elke toestand draagt de locatie van het XML-bestand', () => {
    const u = ontleedToestanden(FIXTURE);
    for (const t of u.toestanden) {
      assert.match(t.locatie_toestand, /^https:\/\/repository\.officiele-overheidspublicaties\.nl\/bwb\//);
      assert.match(t.toestand_url, /wetten\.overheid\.nl\/id\/BWBR0041330\//);
    }
  });

  test('de open toestand komt uit de einddatum van de bron en niet uit de volgorde', () => {
    const u = ontleedToestanden(FIXTURE);
    const keuze = kiesOpenToestand(u.toestanden);
    assert.equal(keuze.ok, true);
    assert.equal(keuze.toestand.startdatum, '2026-11-20');
    assert.equal(keuze.toestand.einddatum, OPEN_EINDDATUM);
  });

  test('nul open toestanden is geen keuze maar een bevinding', () => {
    const keuze = kiesOpenToestand([{ startdatum: '2020-01-01', einddatum: '2021-01-01' }]);
    assert.equal(keuze.ok, false);
    assert.equal(keuze.aantal_open, 0);
    assert.match(keuze.waarom, /geen enkele toestand/);
  });

  test('twee open toestanden is dat ook', () => {
    const keuze = kiesOpenToestand([
      { startdatum: '2026-01-01', einddatum: OPEN_EINDDATUM },
      { startdatum: '2026-06-01', einddatum: OPEN_EINDDATUM },
    ]);
    assert.equal(keuze.ok, false);
    assert.equal(keuze.aantal_open, 2);
  });

  test('een leeg of onbruikbaar antwoord levert geen toestanden en geen uitzondering', () => {
    for (const ruw of [null, '', '<searchRetrieveResponse/>']) {
      const u = ontleedToestanden(ruw);
      assert.equal(u.teruggegeven, 0);
      assert.equal(u.totaal, null, 'zonder numberOfRecords is het totaal null en niet nul');
    }
  });
});

describe('de regelingen komen uit het register en worden niet opgesomd', () => {
  test('het echte register levert vier grondslagen, waarvan één zonder BWB-id', () => {
    const r = regelingenUit(REGISTER);
    assert.equal(r.length, 4);
    assert.deepEqual(r.map((x) => x.bwb_id), ['BWBR0041330', 'BWBR0041297', 'BWBR0029672', null]);
    const zonder = r.find((x) => x.bwb_id === null);
    assert.match(zonder.regeling, /Richtlijn \(EU\) 2023\/1791/);
  });

  test('elke grondslag weet welke verplichtingen eraan hangen', () => {
    const r = regelingenUit(REGISTER);
    const totaal = r.reduce((n, x) => n + x.verplichtingen.length, 0);
    assert.equal(totaal, REGISTER.verplichtingen.length, 'elke verplichting hoort bij precies één grondslag');
    const bal = r.find((x) => x.bwb_id === 'BWBR0041330');
    assert.ok(bal.verplichtingen.includes('energiebesparingsplicht_activiteit'));
  });

  test('de vraag is de vraag die het register in zijn eigen meting noemt', () => {
    const v = vraagVoor('BWBR0041330');
    assert.ok(v.startsWith(BWB_SRU));
    assert.match(v, /x-connection=BWB/);
    assert.match(v, /operation=searchRetrieve/);
    assert.match(v, /dcterms\.identifier%3DBWBR0041330/);
  });
});

describe('de hercontrole vergelijkt en past niets aan', () => {
  test('zonder --online gaat er geen verzoek uit en heet elke regel NIET_GEMETEN', async () => {
    const { haal, gevraagd } = haler();
    const u = await hercontroleer({ register: REGISTER, online: false, haal });
    assert.deepEqual(gevraagd, [], 'er is een verzoek gedaan zonder --online');
    assert.equal(u.aantallen[HERCONTROLE.NIET_GEMETEN], 4);
    assert.equal(u.aantallen[HERCONTROLE.GELIJK], 0);
    for (const r of u.regelingen) {
      assert.equal(r.bron_toestand, null, 'er staat een brontoestand in een droge run');
    }
  });

  test('dezelfde toestand bij de bron en in het register geeft GELIJK', async () => {
    const { haal } = haler();
    const u = await hercontroleer({
      register: { ...REGISTER, verplichtingen: REGISTER.verplichtingen.filter((v) => v.grondslag.bwb_id === 'BWBR0041330') },
      online: true,
      haal,
    });
    assert.equal(u.regelingen.length, 1);
    assert.equal(u.regelingen[0].stand, HERCONTROLE.GELIJK);
    assert.equal(u.regelingen[0].bron_toestand, '2026-11-20');
    assert.equal(u.regelingen[0].toestanden_in_bron, 28);
    assert.equal(u.regelingen[0].http_status, 200);
  });

  test('een nieuwere toestand bij de bron noemt de verplichtingen die moeten worden teruggelezen', async () => {
    /* HET REGISTER WORDT HIER OUDER GEMAAKT EN DE BRON NIET AANGEPAST: zo
       meet deze toets de vergelijking en niet een verzonnen antwoord. */
    const ouder = {
      ...REGISTER,
      verplichtingen: REGISTER.verplichtingen
        .filter((v) => v.grondslag.bwb_id === 'BWBR0041330')
        .map((v) => ({ ...v, grondslag: { ...v.grondslag, toestand: '2026-11-14' } })),
    };
    const { haal } = haler();
    const u = await hercontroleer({ register: ouder, online: true, haal });
    const r = u.regelingen[0];
    assert.equal(r.stand, HERCONTROLE.NIEUWERE_TOESTAND);
    assert.match(r.waarom, /toestand 2026-11-20 als geldend/);
    assert.match(r.waarom, /energiebesparingsplicht_activiteit/);
    assert.equal(u.aantallen[HERCONTROLE.NIEUWERE_TOESTAND], 1);
  });

  test('een register dat op een LATERE toestand rust dan de bron, is AFWIJKEND en niet GELIJK', async () => {
    const vooruit = {
      ...REGISTER,
      verplichtingen: REGISTER.verplichtingen
        .filter((v) => v.grondslag.bwb_id === 'BWBR0041330')
        .map((v) => ({ ...v, grondslag: { ...v.grondslag, toestand: '2027-01-01' } })),
    };
    const { haal } = haler();
    const u = await hercontroleer({ register: vooruit, online: true, haal });
    assert.equal(u.regelingen[0].stand, HERCONTROLE.AFWIJKEND);
    assert.match(u.regelingen[0].waarom, /LATERE toestand/);
  });

  test('een bron die geen HTTP 200 geeft, levert NIET_GEMETEN en geen vergelijking', async () => {
    const { haal } = haler('<html>gateway</html>', 503);
    const u = await hercontroleer({
      register: { ...REGISTER, verplichtingen: REGISTER.verplichtingen.filter((v) => v.grondslag.bwb_id === 'BWBR0041330') },
      online: true,
      haal,
    });
    assert.equal(u.regelingen[0].stand, HERCONTROLE.NIET_GEMETEN);
    assert.equal(u.regelingen[0].http_status, 503);
    assert.equal(u.regelingen[0].bron_toestand, null);
  });

  test('een verzoek dat mislukt, is geen GELIJK en geen uitzondering', async () => {
    const haal = async () => { throw new Error('getaddrinfo ENOTFOUND'); };
    const u = await hercontroleer({
      register: { ...REGISTER, verplichtingen: REGISTER.verplichtingen.filter((v) => v.grondslag.bwb_id === 'BWBR0041330') },
      online: true,
      haal,
    });
    assert.equal(u.regelingen[0].stand, HERCONTROLE.NIET_GEMETEN);
    assert.match(u.regelingen[0].waarom, /het verzoek mislukte/);
  });

  test('een grondslag zonder BWB-id wordt niet bij de BWB-dienst opgevraagd', async () => {
    const { haal, gevraagd } = haler();
    const u = await hercontroleer({
      register: { ...REGISTER, verplichtingen: REGISTER.verplichtingen.filter((v) => !v.grondslag.bwb_id) },
      online: true,
      haal,
    });
    assert.deepEqual(gevraagd, []);
    assert.equal(u.regelingen[0].stand, HERCONTROLE.NIET_GEMETEN);
    assert.match(u.regelingen[0].waarom, /draagt geen BWB-id/);
  });

  test('één verzoek per regeling en niet per verplichting', async () => {
    /* Dertien verplichtingen op vier grondslagen: drie verzoeken. Een
       hercontrole per verplichting zou de bron dertien keer dezelfde vraag
       stellen. */
    const { haal, gevraagd } = haler();
    await hercontroleer({ register: REGISTER, online: true, haal });
    assert.equal(gevraagd.length, 3);
    assert.equal(new Set(gevraagd).size, 3);
  });
});
