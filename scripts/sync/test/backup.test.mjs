/* ============================================================================
   TOETS — BACK-UP EN TERUGZETTEN VAN DE PLATFORMGEGEVENS (§60 / PROD-04)
   ----------------------------------------------------------------------------
   DEZE TOETS BESTOND NIET OMDAT DE VOORZIENING NIET BESTOND. Gemeten op
   3 december 2026: het enige wat op back-up of herstel leek, was
   `scripts/release/herstelproef.mjs` — een proefharnas dat zijn eigen
   wegwerpgegevens aanmaakt, rondzet en daarna weggooit. Dat bewijst dat de
   PROEF werkt; het maakt geen back-up van de echte gegevens, want die worden
   nooit gelezen.

   DRIE DINGEN DIE HIER MET OPZET WORDEN GEMETEN, en elk hoort bij een fout die
   deze repository al een keer heeft gekost:

   1. HET VERSCHIL TUSSEN LEEG, ONTBREKEND EN ONDER DE MAAT. Een proef die een
      verdwenen pad met `continue` overslaat, blijft groen op één overgebleven
      bestand. Hier is ontbreken een OORDEEL met een naam.

   2. EEN VINGERAFDRUK OP INHOUD. De toets 'de vingerafdruk ziet gewijzigde
      INHOUD bij een gelijk aantal bestanden' faalt op elke implementatie die
      bestanden telt in plaats van hasht.

   3. EEN NEGATIEVE HERSTELPROEF. Een beschadigde back-up mag NIET worden
      teruggezet, en het doel moet daarna onaangeroerd zijn. Een herstelproef
      die alleen de gelukkige weg draait, meet of kopiëren werkt.

   ER WORDT NIETS IN DE WERKBOOM GESCHREVEN. Elke boom in deze toets staat in
   een eigen wegwerpmap; de twee weigeringstoetsen gebruiken wél een pad BINNEN
   de werkboom, maar uitsluitend als ARGUMENT — er wordt daar niets aangemaakt.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync, rmSync, symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  WORTEL, ONDERDELEN, onderdeelMetNaam, bepaalBestemming, vingerafdruk,
  beoordeelOnderdeel, controleer, maakBackup, lijstBackups, pasRetentieToe,
  zetTerug, stempelVoor, voerCliUit, OORDEEL, HERSTEL, MANIFEST,
} from '../backup.mjs';

const verseMap = (naam = 'sync-backup-') => mkdtempSync(join(tmpdir(), naam));

/** Een synthetische platformboom: de drie onderdelen in hun ECHTE vorm. */
function bouwPlatform({ metSync = true, metRapporten = true, metData = true, dataPaden = null } = {}) {
  const wortel = verseMap('sync-backup-wortel-');
  if (metSync) {
    mkdirSync(join(wortel, '.sync', 'bronnen', 'bestuurlijke_gebieden', 'versies'), { recursive: true });
    writeFileSync(join(wortel, '.sync', 'journaal.ndjson'), '{"soort":"CYCLUS_GESTART"}\n');
    writeFileSync(join(wortel, '.sync', 'taakstaat.json'), '{"t1":{"status":"GEREED"}}\n');
    writeFileSync(join(wortel, '.sync', 'bronnen', 'bestuurlijke_gebieden', 'actueel.json'), '{"hash":"aa"}\n');
    writeFileSync(join(wortel, '.sync', 'bronnen', 'bestuurlijke_gebieden', 'versies', 'aa.json'), '{"waarde":{"n":1}}\n');
  }
  if (metRapporten) {
    mkdirSync(join(wortel, '.rapporten', 'abcdefghijklmnop'), { recursive: true });
    writeFileSync(join(wortel, '.rapporten', 'abcdefghijklmnop', 'meta.json'), '{"status":"GEREED"}\n');
    writeFileSync(join(wortel, '.rapporten', 'integratiestaat.json'), '{"pvgis":{"laatste_ok":1}}\n');
  }
  if (metData) {
    for (const p of dataPaden || onderdeelMetNaam('data').verwachte_paden) {
      mkdirSync(join(wortel, 'data', p), { recursive: true });
      writeFileSync(join(wortel, 'data', p, 'inhoud.json'), `{"pad":"${p}"}\n`);
    }
    /* Ruim boven elke drempel, zodat een telling een verdwenen verwacht pad
       nooit zou kunnen opmerken. */
    mkdirSync(join(wortel, 'data', 'vulling'), { recursive: true });
    for (let i = 0; i < 40; i += 1) writeFileSync(join(wortel, 'data', 'vulling', `v${i}.json`), `{"i":${i}}\n`);
  }
  return wortel;
}

describe('de bestemming', () => {
  test('zonder opgave is er GEEN standaard, en de weigering noemt de reden', () => {
    const b = bepaalBestemming(null, {});
    assert.equal(b.ok, false);
    assert.match(b.waarom, /geen bestemming opgegeven/);
    assert.match(b.waarom, /BACKUP_BESTEMMING/);
  });

  test('een bestemming BINNEN de repowortel wordt geweigerd om de adressen in de rapportopslag', () => {
    const b = bepaalBestemming(join(WORTEL, 'uitvoer', 'backups'), {});
    assert.equal(b.ok, false);
    assert.match(b.waarom, /BINNEN de repowortel/);
    assert.equal(existsSync(join(WORTEL, 'uitvoer', 'backups')), false, 'een geweigerde bestemming wordt niet aangemaakt');
  });

  test('de repowortel ZELF wordt geweigerd en een map die alleen met de naam begint niet', () => {
    assert.equal(bepaalBestemming(WORTEL, {}).ok, false);
    assert.equal(bepaalBestemming(`${WORTEL}-backups`, {}).ok, true,
      'de vergelijking moet op een padscheider staan; anders weigert hij een broermap met een gelijke naamstam');
  });

  test('BACKUP_BESTEMMING uit de omgeving werkt, en het argument gaat voor', () => {
    const a = verseMap(); const b = verseMap();
    assert.equal(bepaalBestemming(null, { BACKUP_BESTEMMING: a }).pad, a);
    assert.equal(bepaalBestemming(b, { BACKUP_BESTEMMING: a }).pad, b);
  });
});

describe('de vingerafdruk', () => {
  test('een ONTBREKENDE map en een LEGE map zijn niet dezelfde uitkomst', () => {
    const map = verseMap();
    const ontbreekt = vingerafdruk(join(map, 'is-er-niet'));
    assert.equal(ontbreekt.bestaat, false);
    assert.equal(ontbreekt.hash, null, 'een ontbrekende boom heeft geen vingerafdruk, en zeker niet die van een lege');

    mkdirSync(join(map, 'leeg'));
    const leeg = vingerafdruk(join(map, 'leeg'));
    assert.equal(leeg.bestaat, true);
    assert.equal(leeg.bestanden, 0);
    assert.notEqual(leeg.hash, null);
  });

  test('een LEGE submap staat in de vingerafdruk, dus zij verdwijnt niet stil', () => {
    const map = verseMap();
    mkdirSync(join(map, 'a', 'leeg'), { recursive: true });
    writeFileSync(join(map, 'a', 'x.json'), '{}\n');
    const met = vingerafdruk(map);
    rmSync(join(map, 'a', 'leeg'), { recursive: true });
    const zonder = vingerafdruk(map);
    assert.notEqual(met.hash, zonder.hash, 'een verdwenen lege map moet de vingerafdruk veranderen');
    assert.equal(met.bestanden, zonder.bestanden, 'en wel zonder dat het aantal bestanden verandert');
  });

  test('de vingerafdruk ziet gewijzigde INHOUD bij een gelijk aantal bestanden', () => {
    const map = verseMap();
    writeFileSync(join(map, 'a.json'), '{"n":1}\n');
    const voor = vingerafdruk(map);
    writeFileSync(join(map, 'a.json'), '{"n":2}\n');
    const na = vingerafdruk(map);
    assert.equal(voor.bestanden, na.bestanden);
    assert.notEqual(voor.hash, na.hash, 'een telling van bestanden zou hier gelijk blijven; dat is het hele punt');
  });

  test('een symbolische koppeling wordt NIET gevolgd maar wel vastgelegd', () => {
    const map = verseMap();
    const buiten = verseMap();
    writeFileSync(join(buiten, 'groot.json'), '{"veel":true}\n');
    symlinkSync(buiten, join(map, 'koppeling'));
    const a = vingerafdruk(map);
    assert.equal(a.koppelingen, 1);
    assert.equal(a.bestanden, 0, 'de koppeling is niet gevolgd; anders stond het bestand erachter hier mee te tellen');
    assert.ok(a.regels.some((r) => r.startsWith('L koppeling ')), 'het doel van de koppeling hoort in de regel te staan');
  });
});

describe('de ondergrens per onderdeel', () => {
  test('een verdwenen VERWACHT pad is een bevinding, ook als de telling ruim boven de drempel blijft', () => {
    const wortel = bouwPlatform();
    rmSync(join(wortel, 'data', 'prijzen'), { recursive: true });
    const o = onderdeelMetNaam('data');
    const afdruk = vingerafdruk(join(wortel, 'data'));
    assert.ok(afdruk.bestanden > 20, `er staan nog ${afdruk.bestanden} bestanden; een drempelcontrole zou hier niets melden`);
    const b = beoordeelOnderdeel(o, afdruk);
    assert.equal(b.oordeel, OORDEEL.PAD_ONTBREEKT);
    assert.deepEqual(b.ontbrekende_paden, ['prijzen']);
  });

  test('ONTBREEKT, LEEG en ONDER_DE_ONDERGRENS zijn drie verschillende uitkomsten', () => {
    const o = { naam: 'x', verplicht: true, ondergrens: { bestanden: 3 }, verwachte_paden: [] };
    const map = verseMap();
    assert.equal(beoordeelOnderdeel(o, vingerafdruk(join(map, 'nee'))).oordeel, OORDEEL.ONTBREEKT);
    mkdirSync(join(map, 'leeg'));
    assert.equal(beoordeelOnderdeel(o, vingerafdruk(join(map, 'leeg'))).oordeel, OORDEEL.LEEG);
    mkdirSync(join(map, 'karig'));
    writeFileSync(join(map, 'karig', 'a.json'), '{}\n');
    assert.equal(beoordeelOnderdeel(o, vingerafdruk(join(map, 'karig'))).oordeel, OORDEEL.ONDER_DE_ONDERGRENS);
  });

  test('controleer() schrijft niets en noemt per onderdeel het oordeel', () => {
    const wortel = bouwPlatform();
    const voor = readdirSync(wortel).sort();
    const u = controleer({ omgeving: {}, wortel });
    assert.deepEqual(readdirSync(wortel).sort(), voor, 'de controle mag niets aanmaken');
    assert.equal(u.oordeel, 'VOLLEDIG');
    assert.deepEqual(u.onderdelen.map((o) => o.naam), ONDERDELEN.map((o) => o.naam));
    assert.equal(u.onderdelen.find((o) => o.naam === 'rapportopslag').persoonsgegevens, true,
      'wie een bestemming kiest, moet weten dat dit onderdeel adressen draagt');
  });

  test('geen enkel pad in de uitvoer van controleer() is een absoluut machinepad', () => {
    const wortel = bouwPlatform();
    const u = controleer({ omgeving: {}, wortel });
    for (const o of u.onderdelen) {
      assert.doesNotMatch(o.pad, /^\//, `het pad van ${o.naam} is absoluut: ${o.pad}`);
    }
  });
});

describe('een back-up maken', () => {
  test('alle drie de onderdelen gaan mee, met een vingerafdruk per onderdeel', () => {
    const wortel = bouwPlatform();
    const bestemming = verseMap();
    const r = maakBackup({ bestemming, omgeving: {}, wortel, nu: Date.parse('2026-12-03T10:00:00Z') });
    assert.equal(r.ok, true, r.waarom);
    assert.equal(r.manifest.oordeel, 'VOLLEDIG', JSON.stringify(r.manifest.bezwaren));
    assert.equal(r.stempel, '20261203T100000Z');

    for (const naam of ['sync', 'rapportopslag', 'data']) {
      const regel = r.manifest.onderdelen.find((o) => o.naam === naam);
      assert.equal(regel.aanwezig, true, `${naam} hoort aanwezig te zijn`);
      assert.ok(regel.vingerafdruk, `${naam} hoort een vingerafdruk te hebben`);
      assert.equal(regel.kopie_gelijk, true, `de kopie van ${naam} moet byte-gelijk zijn aan de bron`);
      assert.equal(regel.oordeel, OORDEEL.VOLLEDIG);
    }
    assert.ok(existsSync(join(r.map, MANIFEST)));
    assert.equal(readdirSync(join(r.map, 'onderdelen')).sort().join(','), 'data,rapportopslag,sync');
    assert.equal(existsSync(join(r.map, `${MANIFEST}.nieuw`)), false, 'het tijdelijke manifest mag niet blijven staan');
  });

  test('een ONTBREKEND onderdeel staat in het manifest, en wordt niet stil overgeslagen', () => {
    const wortel = bouwPlatform({ metRapporten: false });
    const r = maakBackup({ bestemming: verseMap(), omgeving: {}, wortel });
    const regel = r.manifest.onderdelen.find((o) => o.naam === 'rapportopslag');
    assert.equal(regel.aanwezig, false);
    assert.equal(regel.oordeel, OORDEEL.ONTBREEKT);
    assert.match(regel.waarom, /niet verplicht/, 'een niet-verplicht onderdeel hoort dat te zeggen in plaats van te zwijgen');
    assert.equal(r.manifest.oordeel, 'VOLLEDIG', 'een niet-verplicht onderdeel maakt de back-up niet incompleet');
  });

  test('een ontbrekend VERPLICHT onderdeel maakt de back-up INCOMPLEET met de reden', () => {
    const wortel = bouwPlatform({ metData: false });
    const r = maakBackup({ bestemming: verseMap(), omgeving: {}, wortel });
    assert.equal(r.ok, true, 'de back-up wordt wél gemaakt — van wat er is');
    assert.equal(r.manifest.oordeel, 'INCOMPLEET');
    assert.equal(r.manifest.bezwaren.length, 1);
    assert.match(r.manifest.bezwaren[0], /^data: ONTBREEKT/);
  });

  test('een verdwenen VERWACHT pad maakt de back-up INCOMPLEET — dit is de ondergrens die een telling mist', () => {
    const wortel = bouwPlatform();
    rmSync(join(wortel, 'data', 'netbeheerders'), { recursive: true });
    const r = maakBackup({ bestemming: verseMap(), omgeving: {}, wortel });
    assert.equal(r.manifest.oordeel, 'INCOMPLEET');
    assert.match(r.manifest.bezwaren.join(' '), /data: PAD_ONTBREEKT.*netbeheerders/);
  });

  test('een bestaande back-up wordt nooit overschreven', () => {
    const wortel = bouwPlatform();
    const bestemming = verseMap();
    const nu = Date.parse('2026-12-03T10:00:00Z');
    assert.equal(maakBackup({ bestemming, omgeving: {}, wortel, nu }).ok, true);
    const tweede = maakBackup({ bestemming, omgeving: {}, wortel, nu });
    assert.equal(tweede.ok, false);
    assert.match(tweede.waarom, /nooit overschreven/);
  });

  test('een back-up naar een bestemming in de werkboom wordt geweigerd en schrijft niets', () => {
    const wortel = bouwPlatform();
    const doel = join(WORTEL, 'uitvoer', 'niet-hier');
    const r = maakBackup({ bestemming: doel, omgeving: {}, wortel });
    assert.equal(r.ok, false);
    assert.match(r.waarom, /BINNEN de repowortel/);
    assert.equal(existsSync(doel), false);
  });

  test('het label staat in de stempel en vreemde tekens komen er niet in', () => {
    assert.equal(stempelVoor(Date.parse('2026-12-03T10:00:00Z'), 'voor release'), '20261203T100000Z-voor-release');
    assert.equal(stempelVoor(Date.parse('2026-12-03T10:00:00Z'), '../ontsnapping'), '20261203T100000Z----ontsnapping');
    assert.equal(stempelVoor(Date.parse('2026-12-03T10:00:00Z')), '20261203T100000Z');
  });
});

describe('terugzetten — de herstelproef', () => {
  test('heen en terug: na het terugzetten is de vingerafdruk gelijk aan die in het manifest', () => {
    const wortel = bouwPlatform();
    const bestemming = verseMap();
    const r = maakBackup({ bestemming, omgeving: {}, wortel });
    const voor = vingerafdruk(join(wortel, '.sync')).hash;

    /* DE STUKMAAK-STAP. Zonder haar vergelijkt de proef een boom met zichzelf. */
    rmSync(join(wortel, '.sync'), { recursive: true });
    const doel = join(verseMap(), 'teruggezet-sync');

    const t = zetTerug({ bestemming, stempel: r.stempel, doelen: { sync: doel }, omgeving: {} });
    assert.equal(t.ok, true, JSON.stringify(t.mislukt));
    const regel = t.onderdelen.find((o) => o.naam === 'sync');
    assert.equal(regel.staat, HERSTEL.HERSTELD);
    assert.equal(regel.gemeten, voor, 'de teruggezette boom moet exact de vingerafdruk van vóór de schade dragen');
    assert.equal(readFileSync(join(doel, 'taakstaat.json'), 'utf8'), '{"t1":{"status":"GEREED"}}\n');
  });

  test('NEGATIEVE PROEF: een beschadigde back-up wordt NIET teruggezet en het doel blijft onaangeroerd', () => {
    const wortel = bouwPlatform();
    const bestemming = verseMap();
    const r = maakBackup({ bestemming, omgeving: {}, wortel });

    /* Eén byte in de bewaarde boom veranderen. */
    writeFileSync(join(r.map, 'onderdelen', 'sync', 'taakstaat.json'), '{"t1":{"status":"BESCHADIGD"}}\n');

    const doelmap = verseMap();
    const doel = join(doelmap, 'teruggezet');
    mkdirSync(doel);
    writeFileSync(join(doel, 'bestaand.json'), '{"blijf":true}\n');

    const t = zetTerug({ bestemming, stempel: r.stempel, doelen: { sync: doel }, omgeving: {}, leeg_eerst: true });
    assert.equal(t.ok, false);
    const regel = t.onderdelen.find((o) => o.naam === 'sync');
    assert.equal(regel.staat, HERSTEL.BACKUP_BESCHADIGD);
    assert.notEqual(regel.gemeten, regel.verwacht);
    assert.deepEqual(readdirSync(doel), ['bestaand.json'],
      'een beschadigde back-up mag het doel niet vervangen door iets slechters dan wat er stond');
  });

  test('een doel BINNEN de repowortel wordt geweigerd', () => {
    const wortel = bouwPlatform();
    const bestemming = verseMap();
    const r = maakBackup({ bestemming, omgeving: {}, wortel });
    const t = zetTerug({
      bestemming, stempel: r.stempel, omgeving: {},
      doelen: { sync: join(WORTEL, 'uitvoer', 'niet-hier-terugzetten') },
    });
    assert.equal(t.onderdelen.find((o) => o.naam === 'sync').staat, HERSTEL.OVERGESLAGEN);
    assert.match(t.onderdelen.find((o) => o.naam === 'sync').waarom, /BINNEN de repowortel/);
    assert.equal(existsSync(join(WORTEL, 'uitvoer', 'niet-hier-terugzetten')), false);
  });

  test('een niet-leeg doel wordt zonder leeg_eerst geweigerd in plaats van er overheen gekopieerd', () => {
    const wortel = bouwPlatform();
    const bestemming = verseMap();
    const r = maakBackup({ bestemming, omgeving: {}, wortel });
    const doel = join(verseMap(), 'vol');
    mkdirSync(doel);
    writeFileSync(join(doel, 'vreemd.json'), '{}\n');

    const t = zetTerug({ bestemming, stempel: r.stempel, doelen: { sync: doel }, omgeving: {} });
    assert.equal(t.onderdelen.find((o) => o.naam === 'sync').staat, HERSTEL.OVERGESLAGEN);
    assert.deepEqual(readdirSync(doel), ['vreemd.json']);

    /* MET leeg_eerst verdwijnt het vreemde bestand, want anders is de nameting
       per definitie afwijkend zonder dat iemand weet waarom. */
    const tweede = zetTerug({ bestemming, stempel: r.stempel, doelen: { sync: doel }, omgeving: {}, leeg_eerst: true });
    assert.equal(tweede.onderdelen.find((o) => o.naam === 'sync').staat, HERSTEL.HERSTELD);
    assert.equal(existsSync(join(doel, 'vreemd.json')), false);
  });

  test('een onderdeel zonder doel wordt OVERGESLAGEN en telt niet als hersteld', () => {
    const wortel = bouwPlatform();
    const bestemming = verseMap();
    const r = maakBackup({ bestemming, omgeving: {}, wortel });
    const t = zetTerug({ bestemming, stempel: r.stempel, doelen: { sync: join(verseMap(), 'enkel') }, omgeving: {} });
    assert.equal(t.hersteld, 1);
    assert.equal(t.gevraagd, 1, 'de noemer is wat er gevraagd is, niet wat er in het manifest staat');
    assert.equal(t.onderdelen.filter((o) => o.staat === HERSTEL.OVERGESLAGEN).length, 2);
  });

  test('een onbekende stempel levert een weigering met de aanwezige stempels erbij', () => {
    const bestemming = verseMap();
    const t = zetTerug({ bestemming, stempel: 'bestaat-niet', doelen: {}, omgeving: {} });
    assert.equal(t.ok, false);
    assert.match(t.waarom, /geen back-up met stempel bestaat-niet/);
    assert.match(t.waarom, /aanwezig: geen/);
  });
});

describe('de ECHTE rapportopslag heen en terug — niet een nabootsing', () => {
  /* WAAROM DEZE TOETS APART STAAT. Het bestaande proefharnas van §60 schrijft
     `meta.json`, `rapport.html` en een gevulde `rapport.pdf` ZELF en zet die
     rond. Dat meet of kopiëren werkt. Het meet niet of de artefactenset die
     `api/rapport/opslag.js` werkelijk wegschrijft — vijf bestanden per
     rapportage, waaronder `rapport.json` en `momentopname.json` — heen en terug
     kan, en of de opslaglaag haar eigen rapportage daarna nog kan LEZEN.

     RAPPORT_OPSLAG WORDT GEZET VÓÓR DE IMPORT. `opslag.js` leest die variabele
     op moduleniveau; wie hem daarna zet, schrijft in de standaardmap. Daarom
     een dynamische import, en daarom een wegwerpmap buiten de werkboom. */
  test('vijf artefacten door de echte opslaglaag, kapot, terug, en weer leesbaar', async () => {
    const opslagmap = join(verseMap('sync-backup-rapporten-'), 'rapporten');
    process.env.RAPPORT_OPSLAG = opslagmap;
    const opslag = await import('../../../api/rapport/opslag.js');
    assert.equal(opslag.WORTEL, opslagmap, 'de opslaglaag moet in de wegwerpmap schrijven en niet in de standaard');

    const id = opslag.nieuwId();
    opslag.maakAan(id, { postcode: '6811 AA', huisnummer: '1', plaats: 'Arnhem', synthetisch: true });
    opslag.bewaarResultaat(id, {
      rapport: { titel: 'Proefrapportage', status: 'GEREED', dataversie: 'dv-1', modules: [{ sleutel: 'dak', naam: 'Dak', status: 'GEREED' }] },
      html: '<h1>Proefrapportage</h1>',
      pdf: Buffer.alloc(4096, 0x25),
      momentopname: { bron: 'proef', gemeten_op: '2026-12-04T12:00:00.000Z' },
      duurMs: 1234,
    });
    const artefacten = readdirSync(join(opslagmap, id)).sort();
    assert.deepEqual(artefacten, ['meta.json', 'momentopname.json', 'rapport.html', 'rapport.json', 'rapport.pdf'],
      'dit is de ECHTE artefactenset; een proef op drie zelfgemaakte bestanden mist er twee');

    const bestemming = verseMap();
    const r = maakBackup({ bestemming, omgeving: { RAPPORT_OPSLAG: opslagmap }, onderdelen: ['rapportopslag'] });
    assert.equal(r.ok, true, r.waarom);
    const regel = r.manifest.onderdelen.find((o) => o.naam === 'rapportopslag');
    assert.equal(regel.oordeel, OORDEEL.VOLLEDIG);
    assert.equal(regel.bestanden, 5);
    assert.equal(regel.persoonsgegevens, true);

    /* DE STUKMAAK-STAP: de hele opslag weg. */
    rmSync(opslagmap, { recursive: true, force: true });
    assert.equal(opslag.lees(id), null, 'zonder schade meet de proef een map tegen zichzelf');

    const t = zetTerug({
      bestemming, stempel: r.stempel, omgeving: { RAPPORT_OPSLAG: opslagmap },
      doelen: { rapportopslag: opslagmap },
    });
    assert.equal(t.ok, true, JSON.stringify(t.mislukt));
    assert.equal(t.onderdelen.find((o) => o.naam === 'rapportopslag').staat, HERSTEL.HERSTELD);

    /* HET BEWIJS DAT HET OM MEER GAAT DAN BYTES: de opslaglaag leest haar eigen
       rapportage weer, met status, met PDF en met het volle rapport. */
    const meta = opslag.lees(id);
    assert.ok(meta, 'de echte opslaglaag moet haar rapportage na het terugzetten weer kunnen lezen');
    assert.equal(meta.status, opslag.STATUS.GEREED);
    assert.equal(meta.titel, 'Proefrapportage');
    assert.equal(meta.pdf_bytes, 4096);
    assert.equal(opslag.leesPdf(id).length, 4096);
    assert.equal(opslag.leesRapport(id).dataversie, 'dv-1');
    assert.equal(opslag.lijst().rapportages.length, 1);

    delete process.env.RAPPORT_OPSLAG;
  });
});

describe('retentie', () => {
  function drieBackups(bestemming, wortel, aantal = 5) {
    const stempels = [];
    for (let i = 0; i < aantal; i += 1) {
      const r = maakBackup({ bestemming, omgeving: {}, wortel, nu: Date.parse(`2026-12-0${i + 1}T10:00:00Z`) });
      stempels.push(r.stempel);
    }
    return stempels;
  }

  test('de bewaar nieuwste blijven staan, op orde van gemaakt_op en niet van mtime', () => {
    const wortel = bouwPlatform();
    const bestemming = verseMap();
    const stempels = drieBackups(bestemming, wortel);
    const r = pasRetentieToe({ bestemming, bewaar: 2, omgeving: {} });
    assert.equal(r.ok, true);
    assert.deepEqual(r.verwijderd, stempels.slice(0, 3));
    assert.deepEqual(lijstBackups(bestemming, {}).backups.map((b) => b.stempel), stempels.slice(3));
  });

  test('de nieuwste VOLLEDIGE back-up wordt gespaard, ook als hij buiten het venster valt', () => {
    const wortel = bouwPlatform();
    const bestemming = verseMap();
    /* Eerst een volledige, daarna drie incomplete (data weggehaald). */
    const goed = maakBackup({ bestemming, omgeving: {}, wortel, nu: Date.parse('2026-12-01T10:00:00Z') });
    assert.equal(goed.manifest.oordeel, 'VOLLEDIG');
    rmSync(join(wortel, 'data'), { recursive: true });
    const slecht = [];
    for (let i = 2; i <= 4; i += 1) {
      const r = maakBackup({ bestemming, omgeving: {}, wortel, nu: Date.parse(`2026-12-0${i}T10:00:00Z`) });
      assert.equal(r.manifest.oordeel, 'INCOMPLEET');
      slecht.push(r.stempel);
    }
    const r = pasRetentieToe({ bestemming, bewaar: 2, omgeving: {} });
    assert.equal(r.gespaard_want_nieuwste_volledige, goed.stempel,
      'zonder deze regel wist een reeks incomplete back-ups de laatste goede');
    assert.deepEqual(r.verwijderd, [slecht[0]]);
    assert.ok(existsSync(goed.map));
  });

  test('een map ZONDER manifest wordt niet verwijderd en wel gemeld', () => {
    const wortel = bouwPlatform();
    const bestemming = verseMap();
    drieBackups(bestemming, wortel, 3);
    mkdirSync(join(bestemming, 'iets-anders'));
    writeFileSync(join(bestemming, 'iets-anders', 'x.txt'), 'van iemand anders\n');

    const r = pasRetentieToe({ bestemming, bewaar: 1, omgeving: {} });
    assert.deepEqual(r.niet_aangeraakt_zonder_manifest, ['iets-anders']);
    assert.equal(existsSync(join(bestemming, 'iets-anders', 'x.txt')), true,
      'een retentie die opruimt wat zij niet begrijpt, is een wisfunctie');
  });

  test('droog draaien verwijdert niets maar noemt wel wat er zou verdwijnen', () => {
    const wortel = bouwPlatform();
    const bestemming = verseMap();
    const stempels = drieBackups(bestemming, wortel, 3);
    const r = pasRetentieToe({ bestemming, bewaar: 1, omgeving: {}, droog: true });
    assert.deepEqual(r.verwijderd, stempels.slice(0, 2));
    assert.equal(lijstBackups(bestemming, {}).backups.length, 3);
  });

  test('bewaar 0 of een niet-getal wordt geweigerd in plaats van als "bewaar niets" gelezen', () => {
    const bestemming = verseMap();
    assert.match(pasRetentieToe({ bestemming, bewaar: 0, omgeving: {} }).waarom, /minstens 1/);
    assert.match(pasRetentieToe({ bestemming, bewaar: '3', omgeving: {} }).waarom, /geheel getal/);
    assert.match(pasRetentieToe({ bestemming, bewaar: null, omgeving: {} }).waarom, /geheel getal/);
  });
});

describe('de lijst', () => {
  test('een afgebroken back-up zonder manifest komt als onbekend terug en niet als back-up', () => {
    const bestemming = verseMap();
    mkdirSync(join(bestemming, '20261203T100000Z'));
    const l = lijstBackups(bestemming, {});
    assert.deepEqual(l.backups, []);
    assert.equal(l.onbekend.length, 1);
    assert.match(l.onbekend[0].waarom, /geen manifest/);
  });

  test('een onleesbaar manifest komt als onbekend terug met de ontleedfout erbij', () => {
    const bestemming = verseMap();
    mkdirSync(join(bestemming, '20261203T100000Z'));
    writeFileSync(join(bestemming, '20261203T100000Z', MANIFEST), 'dit is geen json');
    const l = lijstBackups(bestemming, {});
    assert.deepEqual(l.backups, []);
    assert.match(l.onbekend[0].waarom, /geen geldige JSON/);
  });

  test('een nog niet bestaande bestemming is geen fout maar een lege lijst', () => {
    const l = lijstBackups(join(verseMap(), 'nog-niet'), {});
    assert.equal(l.ok, true);
    assert.deepEqual(l.backups, []);
  });
});

describe('de cli', () => {
  test('--controleer werkt zonder bestemming; --maak zonder bestemming weigert', () => {
    const c = voerCliUit(['--controleer'], { omgeving: {} });
    assert.equal(c.soort, 'controleer');
    assert.ok(Array.isArray(c.onderdelen));

    const m = voerCliUit(['--maak'], { omgeving: {} });
    assert.equal(m.ok, false);
    assert.match(m.waarom, /geen bestemming opgegeven/);
  });

  test('--doel verwacht naam=pad en weigert een losse waarde', () => {
    const u = voerCliUit(['--zet-terug', '--bestemming', verseMap(), '--stempel', 'x', '--doel', 'alleen-een-pad'], { omgeving: {} });
    assert.equal(u.ok, false);
    assert.match(u.waarom, /--doel verwacht/);
  });

  test('zonder opdracht komt er een hulpregel en geen stille nul', () => {
    const u = voerCliUit([], { omgeving: {} });
    assert.equal(u.soort, 'hulp');
    assert.equal(u.ok, false);
  });

  test('--maak en --lijst over de cli leveren dezelfde stempel', () => {
    const wortel = bouwPlatform();
    const bestemming = verseMap();
    /* DE WORTEL GAAT MEE EN IS NIET DE ECHTE. Zou deze toets de echte wortel
       gebruiken, dan kopieert hij 419 bestanden en 19 MB `data/` om de
       doorgifte van twee argumenten te meten — en wordt hij rood zodra een
       andere sessie in dezelfde seconde iets in `data/` wijzigt. */
    const m = voerCliUit(['--maak', '--bestemming', bestemming, '--label', 'cli'],
      { omgeving: {}, nu: Date.parse('2026-12-03T11:00:00Z'), wortel });
    assert.equal(m.ok, true, m.waarom);
    assert.equal(m.stempel, '20261203T110000Z-cli');
    const l = voerCliUit(['--lijst', '--bestemming', bestemming], { omgeving: {} });
    assert.deepEqual(l.backups.map((b) => b.stempel), [m.stempel]);
    rmSync(bestemming, { recursive: true, force: true });
    rmSync(wortel, { recursive: true, force: true });
  });
});
