/* ============================================================================
   TOETS — DE ADAPTER EN DE VIJF GEMETEN VALLEN VAN HET KANAAL
   ----------------------------------------------------------------------------
   Elke val hieronder is in deze sessie op het echte endpoint gemeten; de
   antwoorden die de vervanger teruggeeft zijn de antwoorden die het kanaal
   werkelijk gaf, inclusief de S3-foutdocumenten.
   ========================================================================== */
import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { STATUS } from '../../bronnen.mjs';
import {
  BESTANDEN, haalBestand, parseerCsv, splitsRegel, foutcodeUitS3, _zetHaalVoorTests,
} from '../adapter.mjs';
import { KANALEN } from '../bron.mjs';
import { leesFixture, PC6, TENNET } from './hulp.mjs';

afterEach(() => _zetHaalVoorTests(null));

/* De S3-foutbody zoals hij op 30 november 2026 werkelijk terugkwam voor
   voedingsgebieden.csv, drie keer achter elkaar. */
const S3_EXPIRED =
  '<?xml version="1.0" encoding="UTF-8"?>\n'
  + '<Error><Code>ExpiredToken</Code><Message>The provided token has expired.</Message>'
  + '<Token-0>IQoJb3JpZ2luX2VjEFoaDGV1…</Token-0>'
  + '<RequestId>EDXW68V9X2XYTDWJ</RequestId><HostId>qYP4QJXRgmuE7faQ</HostId></Error>';

function vervang(antwoord) {
  _zetHaalVoorTests(async () => antwoord);
}

describe('het splitsen van een regel', () => {
  test('gewone velden', () => {
    assert.deepEqual(splitsRegel('7471AA;1;1;GO'), ['7471AA', '1', '1', 'GO']);
  });

  test('DE GEMETEN VAL: een veld tussen aanhalingstekens met puntkomma\'s erin', () => {
    /* 330 rijen in congestie_pc6.csv dragen zo'n veld. Een kale split(";")
       geeft hier twaalf velden in plaats van tien. */
    const regel = '2651VK;3;3;CM19/30;"Berkel en Rodenrijs; Kleihoogt; Centrum Noord";'
      + 'Station Delft 150 kV;Stedin;1621,0;Lansingerland;Zuid-Holland';
    const velden = splitsRegel(regel);
    assert.equal(velden.length, 10);
    assert.equal(velden[4], 'Berkel en Rodenrijs; Kleihoogt; Centrum Noord');
    assert.equal(velden[7], '1621,0', 'de gemeentecode mag niet opschuiven');
    assert.equal(velden[9], 'Zuid-Holland');
    assert.equal(regel.split(';').length, 12, 'een kale split geeft inderdaad twaalf velden');
  });

  test('een dubbel aanhalingsteken binnen een veld', () => {
    assert.deepEqual(splitsRegel('a;"zeg ""ja"" tegen b";c'), ['a', 'zeg "ja" tegen b', 'c']);
  });

  test('een leeg veld blijft een leeg veld en verdwijnt niet', () => {
    assert.deepEqual(splitsRegel('a;;c'), ['a', '', 'c']);
    assert.deepEqual(splitsRegel(';;'), ['', '', '']);
  });
});

describe('het parseren van de echte fixture', () => {
  test('alle rijen hebben het juiste aantal velden; niets misvormd', () => {
    const p = parseerCsv(leesFixture(PC6));
    assert.equal(p.kolommen.length, 10);
    assert.deepEqual(p.kolommen.slice(0, 3), ['postcode', 'afname', 'opwek']);
    assert.deepEqual(p.misvormd, [], 'met de aanhalingstekens meegerekend is geen rij misvormd');
    assert.ok(p.rijen.length > 100);
  });

  test('de rij met puntkomma\'s in de gebiedsnaam komt heel door de parser', () => {
    const p = parseerCsv(leesFixture(PC6));
    const r = p.rijen.find((x) => x.postcode === '2651VK');
    assert.equal(r.voedingsgebied_naam, 'Berkel en Rodenrijs; Kleihoogt; Centrum Noord');
    assert.equal(r.Gemeentecode, '1621,0');
    assert.equal(r.provincie, 'Zuid-Holland');
  });

  test('een misvormde rij wordt GEMELD en niet stil overgeslagen', () => {
    const p = parseerCsv('a;b;c\n1;2;3\n1;2;3;4\n');
    assert.equal(p.rijen.length, 1);
    assert.deepEqual(p.misvormd, [{ regelnummer: 3, velden: 4 }]);
  });

  test('het filter bewaart alleen wat gevraagd is, en telt wél alles', () => {
    const p = parseerCsv(leesFixture(PC6), { filter: (r) => r.postcode === '6441CV' });
    assert.equal(p.rijen.length, 1);
    assert.ok(p.gelezen > 100, 'gelezen telt de hele stroom, bewaard alleen het filter');
    assert.equal(p.bewaard, 1);
  });
});

describe('de S3-fout achter de redirect', () => {
  test('foutcodeUitS3 haalt de code uit het echte foutdocument', () => {
    const f = foutcodeUitS3(S3_EXPIRED);
    assert.equal(f.code, 'ExpiredToken');
    assert.equal(f.bericht, 'The provided token has expired.');
  });

  test('een gewone CSV levert geen foutcode op', () => {
    assert.equal(foutcodeUitS3(leesFixture(TENNET)), null);
  });

  test('ONBEREIKBARE BRON: HTTP 400 met ExpiredToken wordt FOUT en nooit een lege staat', () => {
    vervang({ ok: false, status: 400, ct: 'application/xml', tekst: S3_EXPIRED, bytes: 1056 });
    return haalBestand('voedingsgebieden').then((r) => {
      assert.equal(r.status, STATUS.FOUT);
      assert.equal(r.waarde, null);
      assert.equal(r.foutcode, 'ExpiredToken');
      assert.equal(r.herhaalbaar, true);
      assert.match(r.waarom, /GEEN uitspraak over de inhoud/);
      assert.match(r.waarom, /geen gebied zonder congestie/);
    });
  });

  test('zelfs met HTTP 200 wordt een XML-foutdocument als FOUT behandeld', () => {
    /* De eerste hop geeft 302 en `fetch` volgt die; een cache of proxy kan de
       foutbody met een 200 teruggeven. De body is bindend, niet de code. */
    vervang({ ok: true, status: 200, ct: 'application/xml', tekst: S3_EXPIRED, bytes: 1056 });
    return haalBestand('tennetgebieden').then((r) => {
      assert.equal(r.status, STATUS.FOUT);
      assert.equal(r.foutcode, 'ExpiredToken');
    });
  });

  test('een netwerkfout zonder respons is ook FOUT met de reden', () => {
    vervang({ ok: false, status: 0, fout: 'timeout' });
    return haalBestand('congestie_pc6').then((r) => {
      assert.equal(r.status, STATUS.FOUT);
      assert.match(r.waarom, /timeout/);
    });
  });

  test('HTTP 200 met HTML is een storing en geen leeg bestand', () => {
    vervang({ ok: true, status: 200, ct: 'text/html', tekst: '<html><body>Onderhoud</body></html>', bytes: 35 });
    return haalBestand('projecten').then((r) => {
      assert.equal(r.status, STATUS.FOUT);
      assert.match(r.waarom, /text\/html/);
    });
  });
});

describe('de onvolledige respons', () => {
  test('minder dan de helft van de gemeten rijen is FOUT en geen krimpende dataset', () => {
    /* De fixture draagt ruim honderd van de 462.935 gemeten rijen. Dat is
       precies het signaal van een afgebroken antwoord. */
    vervang({
      ok: true, status: 200, ct: 'binary/octet-stream',
      tekst: leesFixture(PC6), bytes: 9259, bronversie: 'abc123',
    });
    return haalBestand('congestie_pc6').then((r) => {
      assert.equal(r.status, STATUS.FOUT);
      assert.match(r.waarom, /afgebroken/);
      assert.equal(r.rijen_verwacht, KANALEN.congestie_pc6.rijen);
      assert.ok(r.rijen_gelezen < r.rijen_verwacht / 2);
    });
  });

  test('een volledig antwoord komt er wel door, met de afwijking als getal', () => {
    const tennet = leesFixture(TENNET);
    /* 8 van de 271 rijen zou ook afgekeurd worden — dus hier een antwoord dat
       de gemeten omvang haalt, opgebouwd uit de echte fixturerijen. */
    const regels = tennet.trim().split('\n');
    const kop = regels[0];
    const body = [];
    for (let i = 0; body.length < 280; i += 1) {
      const r = regels[1 + (i % (regels.length - 1))];
      body.push(r.replace(/^Station /, `Station ${i} `));
    }
    vervang({
      ok: true, status: 200, ct: 'binary/octet-stream',
      tekst: `${kop}\n${body.join('\n')}\n`, bytes: 20000, bronversie: 'def456',
    });
    return haalBestand('tennetcongestie').then((r) => {
      assert.equal(r.status, STATUS.GEMETEN);
      assert.equal(r.waarde.gelezen, 280);
      assert.equal(r.afwijking_van_meting.rijen_bij_meting, 271);
      assert.equal(r.afwijking_van_meting.gemeten_op, '2026-11-30');
    });
  });

  test('een antwoord zonder kopregel is FOUT', () => {
    vervang({ ok: true, status: 200, ct: 'text/csv', tekst: '', bytes: 0 });
    return haalBestand('tennetcongestie').then((r) => {
      assert.equal(r.status, STATUS.FOUT);
      assert.match(r.waarom, /geen kopregel/);
    });
  });
});

describe('de bronversie', () => {
  test('de bronversie reist mee en wisselt met de inhoud', async () => {
    vervang({
      ok: true, status: 200, ct: 'binary/octet-stream',
      tekst: leesFixture(TENNET), bytes: 540, bronversie: 'versie-een',
    });
    /* Met acht rijen valt tennetcongestie op de omvangstoets; daarom hier het
       documentatiebestand, dat geen rijverwachting draagt. */
    vervang({
      ok: true, status: 200, ct: 'application/octet-stream',
      tekst: 'versie 2.0\n2024-11-20\n\nDe .csv bestanden bevatten de brondata.',
      bytes: 60, bronversie: 'versie-een',
    });
    const a = await haalBestand('brondata_documentatie');
    assert.equal(a.status, STATUS.GEMETEN);
    assert.equal(a.waarde.versie, '2.0');
    assert.equal(a.waarde.datum, '2024-11-20');
    assert.equal(a.bronversie, 'versie-een');

    vervang({
      ok: true, status: 200, ct: 'application/octet-stream',
      tekst: 'versie 3.0\n2027-01-05\n\nGewijzigd.',
      bytes: 40, bronversie: 'versie-twee',
    });
    const b = await haalBestand('brondata_documentatie');
    assert.equal(b.waarde.versie, '3.0');
    assert.notEqual(b.bronversie, a.bronversie,
      'een gewijzigde bron moet een andere bronversie opleveren, anders is een momentopname waardeloos');
  });
});

describe('de bestandenlijst', () => {
  test('de adapter kent precies de zeven aangeboden bestanden', () => {
    assert.deepEqual(Object.keys(BESTANDEN).sort(), Object.keys(KANALEN).sort());
  });

  test('een onbekend bestand wordt geweigerd en niet opgevraagd', async () => {
    let geroepen = false;
    _zetHaalVoorTests(async () => { geroepen = true; return { ok: true, status: 200, ct: 'text/csv', tekst: 'a\n1\n' }; });
    const r = await haalBestand('alles_graag');
    assert.equal(r.status, STATUS.ONBEKEND);
    assert.equal(geroepen, false, 'een onbekende sleutel mag geen verzoek opleveren');
  });

  test('elk antwoord draagt de rechtenpost en de disclaimer van de bron', async () => {
    vervang({ ok: true, status: 200, ct: 'application/octet-stream', tekst: 'versie 2.0\n', bytes: 12 });
    const r = await haalBestand('brondata_documentatie');
    assert.equal(r.mag.publiek, false);
    assert.match(r.disclaimer_bron, /geen rechten aan ontlenen/);
  });
});
