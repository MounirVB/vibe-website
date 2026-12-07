/* ============================================================================
   TOETS — DE BACK-UP-EN-HERSTELKETEN VAN DE RAPPORTAGEOPSLAG
   ----------------------------------------------------------------------------
   Deze toets bewaakt vier dingen, en de eerste twee zijn er omdat zij in dit
   project werkelijk zijn misgegaan:

     1 · EEN NEGATIEVE PROEF DIE KAN FALEN. In `herstelproef.mjs:416-441` liep
         de negatieve proef langs de eigenlijke proeffunctie heen: eigen
         `cpSync`, eigen vergelijking. Een mutatie op de vingerafdrukvergelijking
         van de ECHTE proef liet 7/7 HERSTELD staan mét NEGATIEVE PROEF GOED.
         Hier lopen de positieve en de negatieve ronde door dezelfde functie, en
         de toets hieronder meet dat ook: een saboteur die NIETS doet, hoort de
         ronde te laten SLAGEN. Faalt die toets, dan faalt de negatieve ronde om
         de verkeerde reden.

     2 · EEN VERGELIJKING OP INHOUD EN NIET OP NAMEN. Er is een toets die één
         byte kantelt zonder de bestandsnamen of de omvang te veranderen, en die
         expliciet vastlegt dat de BESTANDSLIJST identiek blijft. Een
         vergelijking op namen zou daar niets zien.

     3 · DE BEWAARTERMIJN. Een back-up van persoonsgegevens draagt dezelfde
         termijn als het origineel, anders is de back-up een omweg om die termijn
         heen. Drie toetsen: het herstel slaat een verlopen rapportage over, het
         bewaarbeleid ruimt haar uit de back-up, en een geruimde rapportage laat
         de keten heel.

     4 · DE EXTERNE BESTEMMING WEIGERT, en haar uitkomst draagt geen sleutel.

   Alles draait in wegwerpmappen onder de tijdelijke map van het besturings-
   systeem. De echte rapportageopslag wordt niet gelezen en niet aangeraakt.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync, mkdirSync, rmSync, readFileSync, writeFileSync, existsSync, readdirSync,
} from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

import {
  SOORT, PAYLOAD, RONDES, proef, bewaartermijnproef, maakBackup, herstel, controleer,
  pasBewaartermijnToe, keurBestemming, leesManifest, ketenVan, inventariseer,
  vingerafdruk, bestandenVan, maakProefRapportage, externeBestemming, idVan, termijnVan,
} from '../opslagbackup.mjs';

const REPOWORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const NU = Date.parse('2026-12-03T12:00:00.000Z');

/** Een wegwerpopstelling: een bron met drie rapportages en een tweede bestemming. */
function opstelling({ termijnen = null } = {}) {
  const werk = mkdtempSync(join(tmpdir(), 'vibe-opslagbackup-toets-'));
  const bron = join(werk, 'opslag');
  const bestemming = join(werk, 'tweede-bestemming');
  mkdirSync(bron, { recursive: true });
  mkdirSync(bestemming, { recursive: true });
  const t = termijnen || {
    aaaaaaaaaaaaaaaaaaaaaa: '2027-01-05T09:00:00.000Z',
    bbbbbbbbbbbbbbbbbbbbbb: '2027-01-06T09:00:00.000Z',
    cccccccccccccccccccccc: '2027-01-07T09:00:00.000Z',
  };
  for (const [id, vervalt] of Object.entries(t)) {
    maakProefRapportage(bron, id, { bytesPdf: 8192, vervalt });
  }
  return { werk, bron, bestemming, opruimen: () => rmSync(werk, { recursive: true, force: true }) };
}

const ronde = (naam) => RONDES.find((r) => r.naam === naam);

/* ========================================================================== */
describe('de proef zelf kan falen, en faalt om de juiste reden', () => {
  test('de positieve ronde slaagt: volledig, incrementeel, stukmaken, bit voor bit terug', () => {
    const r = proef({ ...ronde('positief'), nu: NU });
    assert.equal(r.ok, true, `de positieve ronde mislukte: ${JSON.stringify(r.stappen, null, 2)}`);
    assert.equal(r.na.hash, r.doel.hash, 'de teruggezette opslag wijkt af van de gemeten bron');
    assert.equal(r.herstel.overgeslagen_verlopen.length, 0);
    /* De incrementele ronde moet MINDER dragen dan het geheel, anders is zij
       geen incrementele ronde maar een tweede volledige. */
    assert.ok(r.incrementeel.payload_bestanden < r.incrementeel.van_totaal,
      'de incrementele back-up draagt alles; dan is het geen incrementele back-up');
    assert.equal(r.incrementeel.gewijzigd, 1,
      'de PDF die met GELIJKE OMVANG is herschreven, is niet als gewijzigd gezien — dan kijkt '
      + 'de incrementele ronde naar omvang of tijdstempel in plaats van naar de inhoud');
  });

  test('een saboteur die NIETS doet laat de ronde slagen', () => {
    /* DIT IS DE ANTI-SCHIJNTOETS. Zou de negatieve ronde falen door het enkele
       FEIT dat er een saboteur is meegegeven — een vlag, een extra stap, een
       andere tak — dan meet zij de vergelijking niet. Een saboteur die niets
       verandert, hoort dus net zo goed te slagen als de positieve ronde. */
    const r = proef({
      ...ronde('positief'),
      naam: 'saboteur die niets doet',
      saboteer: () => 'niets veranderd',
      nu: NU,
    });
    assert.equal(r.ok, true,
      'de ronde faalt al door de aanwezigheid van een saboteur; dan bewijst de negatieve '
      + `ronde niets: ${JSON.stringify(r.stappen, null, 2)}`);
  });

  test('een gekantelde byte in de payload MOET de ronde laten mislukken', () => {
    const r = proef({ ...ronde('negatief · één gekantelde byte in de payload'), nu: NU });
    assert.equal(r.ok, false, 'een beschadigde back-up kwam er als HERSTELD door');
    assert.equal(r.herstel.ok, false);
    const a = r.herstel.afwijkingen;
    assert.ok(a.some((x) => x.soort === 'INHOUD_WIJKT_AF'),
      `de afwijking is niet op INHOUD gevonden: ${JSON.stringify(a)}`);
    assert.equal(r.herstel.teruggezet, 0,
      'er is tóch iets teruggezet uit een beschadigde back-up; een half herstel is erger dan geen');
  });

  test('een byte MÉT een kloppend bijgewerkt manifest MOET de ronde óók laten mislukken', () => {
    /* Deze ronde bestaat omdat de vorige door `controleer()` wordt gevangen.
       Zou alleen díe controle werken en de eindvergelijking niet, dan bleef de
       poort groen terwijl het herstel een andere opslag oplevert dan de bron.
       Hier rijmt het manifest volledig, dus de controle vindt niets en
       uitsluitend de onafhankelijk gemeten vingerafdruk van de bron kan het
       verschil nog zien. */
    const r = proef({ ...ronde('negatief · byte én manifest samenhangend gesaboteerd'), nu: NU });
    assert.equal(r.ok, false, 'een samenhangend gesaboteerde back-up kwam er als HERSTELD door');
    assert.equal(r.herstel.ok, true,
      'de integriteitscontrole hoorde hier NIETS te vinden; vindt zij wél iets, dan meet deze '
      + 'ronde de eindvergelijking niet meer');
    assert.notEqual(r.na.hash, r.doel.hash,
      'de teruggezette opslag is gelijk aan de bron verklaard terwijl er een byte is veranderd');
    assert.equal(r.na.bestanden, r.doel.bestanden,
      'het aantal bestanden verschilt; dan had een telling dit ook gezien en meet deze ronde '
      + 'niet wat zij hoort te meten');
  });

  test('de ingebouwde proefronde van het script geeft hetzelfde oordeel', () => {
    const uitkomsten = RONDES.map((o) => {
      const r = proef({ ...o, nu: NU });
      return { naam: o.naam, hoort_te_mislukken: Boolean(o.saboteer), gemeten: r.ok };
    });
    for (const u of uitkomsten) {
      assert.equal(u.gemeten, !u.hoort_te_mislukken, `ronde "${u.naam}" gaf het verkeerde oordeel`);
    }
  });
});

/* ========================================================================== */
describe('de vergelijking gaat over inhoud, niet over namen', () => {
  test('één gekantelde byte wordt gezien terwijl de bestandslijst identiek blijft', () => {
    const o = opstelling();
    try {
      const v1 = maakBackup({
        bron: o.bron, bestemming: o.bestemming, nu: NU, stempel: '0001-volledig',
      });
      assert.equal(v1.ok, true, v1.waarom);
      const map = join(o.bestemming, v1.naam);
      const rel = 'bbbbbbbbbbbbbbbbbbbbbb/rapport.pdf';
      const pad = join(map, PAYLOAD, rel);

      const lijstVoor = bestandenVan(join(map, PAYLOAD));
      const bytesVoor = readFileSync(pad).length;

      const b = readFileSync(pad);
      b[4096] = (b[4096] + 1) % 256;
      writeFileSync(pad, b);

      const lijstNa = bestandenVan(join(map, PAYLOAD));
      assert.deepEqual(lijstNa, lijstVoor,
        'de bestandslijst is veranderd; dan meet deze toets niet wat zij hoort te meten');
      assert.equal(readFileSync(pad).length, bytesVoor, 'de omvang is veranderd');

      const c = controleer(map);
      assert.equal(c.ok, false, 'één gekantelde byte in de back-up bleef onopgemerkt');
      const a = c.afwijkingen.find((x) => x.pad === rel);
      assert.equal(a.soort, 'INHOUD_WIJKT_AF');
      assert.equal(a.bytes_verwacht, a.bytes_gemeten,
        'de afwijking is op OMVANG gevonden; dan zegt deze toets niets over de inhoud');
    } finally { o.opruimen(); }
  });

  test('de vingerafdruk neemt het pad mee: dezelfde bytes onder een andere naam is een andere map', () => {
    const werk = mkdtempSync(join(tmpdir(), 'vibe-opslagbackup-pad-'));
    try {
      const a = join(werk, 'a');
      const b = join(werk, 'b');
      mkdirSync(a, { recursive: true });
      mkdirSync(b, { recursive: true });
      writeFileSync(join(a, 'rapport.pdf'), Buffer.alloc(64, 7));
      writeFileSync(join(b, 'verslag.pdf'), Buffer.alloc(64, 7));
      assert.notEqual(vingerafdruk(a).hash, vingerafdruk(b).hash);
      assert.equal(vingerafdruk(a).bytes, vingerafdruk(b).bytes,
        'de bytes verschillen; dan gaat deze toets niet meer over het pad');
    } finally { rmSync(werk, { recursive: true, force: true }); }
  });

  test('een ONVERWACHT bestand in de payload is net zo verdacht als een ontbrekend', () => {
    const o = opstelling();
    try {
      const v1 = maakBackup({
        bron: o.bron, bestemming: o.bestemming, nu: NU, stempel: '0001-volledig',
      });
      const map = join(o.bestemming, v1.naam);
      writeFileSync(join(map, PAYLOAD, 'aaaaaaaaaaaaaaaaaaaaaa', 'bijlage.pdf'), 'x');
      const c = controleer(map);
      assert.equal(c.ok, false);
      assert.ok(c.afwijkingen.some((x) => x.soort === 'ONVERWACHT_BESTAND'));

      rmSync(join(map, PAYLOAD, 'aaaaaaaaaaaaaaaaaaaaaa', 'bijlage.pdf'));
      rmSync(join(map, PAYLOAD, 'cccccccccccccccccccccc', 'rapport.pdf'));
      const c2 = controleer(map);
      assert.ok(c2.afwijkingen.some((x) => x.soort === 'ONTBREEKT'));
    } finally { o.opruimen(); }
  });
});

/* ========================================================================== */
describe('de incrementele ronde en de keten', () => {
  test('de incrementele back-up draagt alleen het verschil en is tóch volledig terug te zetten', () => {
    const o = opstelling();
    try {
      const v1 = maakBackup({
        bron: o.bron, bestemming: o.bestemming, nu: NU, stempel: '0001-volledig',
      });
      assert.equal(v1.soort, SOORT.VOLLEDIG);
      assert.equal(v1.payload_bestanden, 12, 'drie rapportages van vier bestanden');

      /* Eén nieuwe rapportage en één herschreven PDF met GELIJKE OMVANG. */
      maakProefRapportage(o.bron, 'dddddddddddddddddddddd', {
        bytesPdf: 8192, vervalt: '2027-01-08T09:00:00.000Z',
      });
      writeFileSync(join(o.bron, 'aaaaaaaaaaaaaaaaaaaaaa', 'rapport.pdf'), Buffer.alloc(8192, 0x26));
      const verwacht = vingerafdruk(o.bron);

      const v2 = maakBackup({
        bron: o.bron, bestemming: o.bestemming, basis: v1.naam, nu: NU, stempel: '0002-incrementeel',
      });
      assert.equal(v2.soort, SOORT.INCREMENTEEL);
      assert.equal(v2.nieuw, 4);
      assert.equal(v2.gewijzigd, 1);
      assert.equal(v2.ongewijzigd, 11);
      assert.equal(v2.payload_bestanden, 5,
        'de incrementele back-up draagt meer dan het verschil');

      const doel = join(o.werk, 'herstel');
      const h = herstel({ bestemming: o.bestemming, naam: v2.naam, doel, nu: NU });
      assert.equal(h.ok, true, h.waarom);
      assert.deepEqual(h.keten, [v1.naam, v2.naam]);
      assert.equal(h.teruggezet, 16);
      assert.equal(vingerafdruk(doel).hash, verwacht.hash,
        'het herstel uit de keten levert een andere opslag dan de bron');
      assert.equal(h.gelijk_aan_manifest, true);
    } finally { o.opruimen(); }
  });

  test('de GEWIJZIGDE versie wint, niet de oudste in de keten', () => {
    const o = opstelling();
    try {
      const v1 = maakBackup({ bron: o.bron, bestemming: o.bestemming, nu: NU, stempel: '0001-volledig' });
      writeFileSync(join(o.bron, 'aaaaaaaaaaaaaaaaaaaaaa', 'rapport.pdf'), Buffer.alloc(8192, 0x5a));
      const v2 = maakBackup({
        bron: o.bron, bestemming: o.bestemming, basis: v1.naam, nu: NU, stempel: '0002-incrementeel',
      });
      const doel = join(o.werk, 'herstel');
      const h = herstel({ bestemming: o.bestemming, naam: v2.naam, doel, nu: NU });
      assert.equal(h.ok, true, h.waarom);
      const terug = readFileSync(join(doel, 'aaaaaaaaaaaaaaaaaaaaaa', 'rapport.pdf'));
      assert.equal(terug[0], 0x5a, 'de OUDE versie uit de volledige back-up is teruggezet');
    } finally { o.opruimen(); }
  });

  test('een verwijderde rapportage komt niet terug uit de keten', () => {
    const o = opstelling();
    try {
      const v1 = maakBackup({ bron: o.bron, bestemming: o.bestemming, nu: NU, stempel: '0001-volledig' });
      rmSync(join(o.bron, 'bbbbbbbbbbbbbbbbbbbbbb'), { recursive: true, force: true });
      const v2 = maakBackup({
        bron: o.bron, bestemming: o.bestemming, basis: v1.naam, nu: NU, stempel: '0002-incrementeel',
      });
      assert.equal(v2.verwijderd.length, 4, 'de verwijdering is niet in het manifest vastgelegd');
      const doel = join(o.werk, 'herstel');
      const h = herstel({ bestemming: o.bestemming, naam: v2.naam, doel, nu: NU });
      assert.equal(h.ok, true, h.waarom);
      assert.equal(existsSync(join(doel, 'bbbbbbbbbbbbbbbbbbbbbb')), false,
        'een in de bron verwijderde rapportage is uit de keten teruggezet');
    } finally { o.opruimen(); }
  });

  test('een keten die niet bij een volledige back-up begint wordt geweigerd', () => {
    const o = opstelling();
    try {
      const v1 = maakBackup({ bron: o.bron, bestemming: o.bestemming, nu: NU, stempel: '0001-volledig' });
      const v2 = maakBackup({
        bron: o.bron, bestemming: o.bestemming, basis: v1.naam, nu: NU, stempel: '0002-incrementeel',
      });
      rmSync(join(o.bestemming, v1.naam), { recursive: true, force: true });
      const k = ketenVan(o.bestemming, v2.naam);
      assert.equal(k.ok, false);
      const h = herstel({
        bestemming: o.bestemming, naam: v2.naam, doel: join(o.werk, 'herstel'), nu: NU,
      });
      assert.equal(h.ok, false, 'er is hersteld uit een gebroken keten');
      assert.equal(existsSync(join(o.werk, 'herstel')), false,
        'er is een doelmap aangemaakt terwijl de keten al gebroken was');
    } finally { o.opruimen(); }
  });

  test('een incrementele back-up op een onbruikbare basis wordt geweigerd', () => {
    const o = opstelling();
    try {
      const v1 = maakBackup({ bron: o.bron, bestemming: o.bestemming, nu: NU, stempel: '0001-volledig' });
      writeFileSync(join(o.bestemming, v1.naam, 'manifest.json'), '{ niet eens json');
      const v2 = maakBackup({
        bron: o.bron, bestemming: o.bestemming, basis: v1.naam, nu: NU, stempel: '0002-incrementeel',
      });
      assert.equal(v2.ok, false);
      assert.match(v2.waarom, /basis/);
      assert.equal(existsSync(join(o.bestemming, '0002-incrementeel')), false,
        'er staat een back-upmap zonder manifest; die zou later als geldige schakel lezen');
    } finally { o.opruimen(); }
  });
});

/* ========================================================================== */
describe('de bewaartermijn — de back-up draagt de termijn van het origineel', () => {
  test('de drie uitspraken van de bewaartermijnproef kloppen', () => {
    const r = bewaartermijnproef({ nu: NU });
    for (const u of r.uitspraken) assert.equal(u.ok, true, `${u.wat}: ${u.toelichting}`);
    assert.equal(r.ok, true);
  });

  test('de termijn in het manifest komt uit de meta.json van het origineel', () => {
    const o = opstelling();
    try {
      const v1 = maakBackup({ bron: o.bron, bestemming: o.bestemming, nu: NU, stempel: '0001-volledig' });
      const m = leesManifest(join(o.bestemming, v1.naam));
      assert.equal(m.ok, true, m.waarom);
      for (const id of ['aaaaaaaaaaaaaaaaaaaaaa', 'bbbbbbbbbbbbbbbbbbbbbb', 'cccccccccccccccccccccc']) {
        assert.equal(m.manifest.bewaartermijn[id], termijnVan(o.bron, id),
          `de termijn van ${id} in de back-up wijkt af van die van het origineel`);
      }
      assert.equal(m.manifest.bewaren_tot, '2027-01-07T09:00:00.000Z',
        'bewaren_tot is niet de laatste vervaldatum in de back-up');
    } finally { o.opruimen(); }
  });

  test('een herstel ná de termijn zet de verlopen rapportage NIET terug', () => {
    const o = opstelling({
      termijnen: {
        aaaaaaaaaaaaaaaaaaaaaa: '2027-01-05T09:00:00.000Z',
        bbbbbbbbbbbbbbbbbbbbbb: '2026-12-03T13:00:00.000Z',
      },
    });
    try {
      const v1 = maakBackup({ bron: o.bron, bestemming: o.bestemming, nu: NU, stempel: '0001-volledig' });
      assert.equal(v1.rapportages, 2);
      const doel = join(o.werk, 'herstel');
      const later = NU + (2 * 3600 * 1000);
      const h = herstel({ bestemming: o.bestemming, naam: v1.naam, doel, nu: later });
      assert.equal(h.ok, true, h.waarom);
      assert.deepEqual(h.overgeslagen_verlopen, ['bbbbbbbbbbbbbbbbbbbbbb']);
      assert.equal(existsSync(join(doel, 'bbbbbbbbbbbbbbbbbbbbbb')), false,
        'een rapportage waarvan de bewaartermijn is verlopen is teruggezet; dan is de back-up '
        + 'een omweg om de bewaartermijn heen');
      assert.equal(existsSync(join(doel, 'aaaaaaaaaaaaaaaaaaaaaa')), true);
      assert.equal(h.gelijk_aan_manifest, false,
        'een herstel dat iets heeft overgeslagen mag niet als volledig gelijk gelden');
    } finally { o.opruimen(); }
  });

  test('het bewaarbeleid ruimt de verlopen rapportage uit de back-up en laat de keten heel', () => {
    const o = opstelling({
      termijnen: {
        aaaaaaaaaaaaaaaaaaaaaa: '2027-01-05T09:00:00.000Z',
        bbbbbbbbbbbbbbbbbbbbbb: '2026-12-03T13:00:00.000Z',
      },
    });
    try {
      const v1 = maakBackup({ bron: o.bron, bestemming: o.bestemming, nu: NU, stempel: '0001-volledig' });
      maakProefRapportage(o.bron, 'cccccccccccccccccccccc', {
        bytesPdf: 8192, vervalt: '2027-01-09T09:00:00.000Z',
      });
      const v2 = maakBackup({
        bron: o.bron, bestemming: o.bestemming, basis: v1.naam, nu: NU, stempel: '0002-incrementeel',
      });

      const later = NU + (2 * 3600 * 1000);
      const r = pasBewaartermijnToe({ bestemming: o.bestemming, nu: later });
      assert.equal(r.geruimde_rapportages, 2,
        'de verlopen rapportage is niet uit BEIDE schakels geruimd');
      assert.equal(r.geruimde_bestanden, 4, 'alleen de schakel met de bytes hoort te ruimen');
      assert.equal(existsSync(join(o.bestemming, v1.naam, PAYLOAD, 'bbbbbbbbbbbbbbbbbbbbbb')), false);

      for (const naam of [v1.naam, v2.naam]) {
        const c = controleer(join(o.bestemming, naam));
        assert.equal(c.ok, true, `${naam} is na het ruimen niet meer integer: ${JSON.stringify(c.afwijkingen)}`);
      }

      /* DE NAAD DIE HIER MIS KAN GAAN: na het ruimen staat het id nog in de
         bewaartermijn maar niet meer in de payload. Een herstel moet dat als
         VERLOPEN overslaan en niet als ONTBREKENDE PAYLOAD falen. */
      const doel = join(o.werk, 'herstel');
      const h = herstel({ bestemming: o.bestemming, naam: v2.naam, doel, nu: later });
      assert.equal(h.ok, true, `het herstel faalde na een ruimronde: ${h.waarom}`);
      assert.equal(existsSync(join(doel, 'bbbbbbbbbbbbbbbbbbbbbb')), false);
      assert.equal(existsSync(join(doel, 'aaaaaaaaaaaaaaaaaaaaaa')), true);
      assert.equal(existsSync(join(doel, 'cccccccccccccccccccccc')), true);
    } finally { o.opruimen(); }
  });

  test('een rapportage zonder leesbare meta blijft staan en wordt geteld', () => {
    const o = opstelling();
    try {
      mkdirSync(join(o.bron, 'gggggggggggggggggggggg'), { recursive: true });
      writeFileSync(join(o.bron, 'gggggggggggggggggggggg', 'rapport.pdf'), Buffer.alloc(16, 1));
      const inv = inventariseer(o.bron, { nu: NU });
      assert.deepEqual(inv.zonder_termijn, ['gggggggggggggggggggggg'],
        'een map zonder leesbare meta wordt niet als onbepaalbare termijn gemeld');
      const v1 = maakBackup({ bron: o.bron, bestemming: o.bestemming, nu: NU, stempel: '0001-volledig' });
      assert.deepEqual(v1.zonder_termijn, ['gggggggggggggggggggggg']);
      const r = pasBewaartermijnToe({
        bestemming: o.bestemming, nu: Date.parse('2030-01-01T00:00:00.000Z'),
      });
      assert.equal(existsSync(join(o.bestemming, v1.naam, PAYLOAD, 'gggggggggggggggggggggg')), true,
        'een map waarvan de termijn niet te bepalen is, is stilzwijgend verwijderd');
      assert.equal(r.geruimde_rapportages, 3);
    } finally { o.opruimen(); }
  });
});

/* ========================================================================== */
describe('de bestemming', () => {
  test('een bestemming binnen de bron wordt geweigerd', () => {
    const o = opstelling();
    try {
      const k = keurBestemming(join(o.bron, 'backup'), o.bron);
      assert.equal(k.ok, false);
      assert.match(k.waarom, /BINNEN de bron/);
      const r = maakBackup({ bron: o.bron, bestemming: join(o.bron, 'backup'), nu: NU });
      assert.equal(r.ok, false);
    } finally { o.opruimen(); }
  });

  test('een bestemming binnen de repository wordt geweigerd', () => {
    /* Rapportinhoud in de werkboom is in commit 23def60 één keer in de
       geschiedenis beland, en in git geldt geen bewaartermijn. */
    const k = keurBestemming(join(REPOWORTEL, 'uitvoer', 'backup'), null);
    assert.equal(k.ok, false);
    assert.match(k.waarom, /repository/);
    const o = opstelling();
    try {
      const r = maakBackup({
        bron: o.bron, bestemming: join(REPOWORTEL, 'uitvoer', 'backup-proef'), nu: NU,
      });
      assert.equal(r.ok, false, 'er mag geen back-up in de werkboom worden gemaakt');
      assert.equal(existsSync(join(REPOWORTEL, 'uitvoer', 'backup-proef')), false,
        'de map is tóch aangemaakt');
    } finally { o.opruimen(); }
  });

  test('een bestaande back-upnaam wordt niet overschreven', () => {
    const o = opstelling();
    try {
      const v1 = maakBackup({ bron: o.bron, bestemming: o.bestemming, nu: NU, stempel: '0001-volledig' });
      assert.equal(v1.ok, true);
      const v2 = maakBackup({ bron: o.bron, bestemming: o.bestemming, nu: NU, stempel: '0001-volledig' });
      assert.equal(v2.ok, false, 'een tweede back-up met dezelfde naam overschreef de eerste');
    } finally { o.opruimen(); }
  });

  test('de back-up telt zichzelf niet mee: een tweede ronde vindt even veel bestanden', () => {
    const o = opstelling();
    try {
      const v1 = maakBackup({ bron: o.bron, bestemming: o.bestemming, nu: NU, stempel: '0001-volledig' });
      const v2 = maakBackup({ bron: o.bron, bestemming: o.bestemming, nu: NU, stempel: '0002-volledig' });
      assert.equal(v2.payload_bestanden, v1.payload_bestanden,
        'de tweede volledige back-up is groter; dan loopt de bestemming in de bron mee');
    } finally { o.opruimen(); }
  });
});

/* ========================================================================== */
describe('de externe bestemming is voorbereid, niet uitgevoerd', () => {
  test('zonder de drie variabelen weigert zij, met grond', () => {
    const e = externeBestemming({ omgeving: {} });
    assert.equal(e.uitkomst, 'GEWEIGERD');
    assert.equal(e.uitvoer, 'NIET_UITGEVOERD');
    assert.equal(e.ontbreekt.length, 3);
    assert.ok(e.grond.includes('§5'), 'de weigering noemt haar grond niet');
    assert.ok(e.terugval.length > 0, 'er staat geen terugval');
  });

  test('met alle drie is zij GEREED maar voert zij nog steeds niets uit', () => {
    const e = externeBestemming({
      omgeving: {
        RAPPORT_BACKUP_EXTERN_URI: 's3://een-emmer/rapportages',
        RAPPORT_BACKUP_EXTERN_SLEUTELNAAM: 'EEN_SLEUTELVARIABELE',
        EEN_SLEUTELVARIABELE: 'dit-is-de-waarde-die-nooit-mag-lekken',
        RAPPORT_BACKUP_EXTERN_AAN: 'ja',
      },
    });
    assert.equal(e.uitkomst, 'GEREED_VOOR_ACTIVERING');
    assert.equal(e.uitvoer, 'NIET_UITGEVOERD');
    assert.equal(e.sleutel_gezet, true);
    assert.equal(e.uri_schema, 's3');
  });

  test('de uitkomst draagt de sleutelwaarde niet, en ook niet de volledige URI', () => {
    const geheim = 'dit-is-de-waarde-die-nooit-mag-lekken';
    const e = externeBestemming({
      omgeving: {
        RAPPORT_BACKUP_EXTERN_URI: 's3://een-emmer/rapportages',
        RAPPORT_BACKUP_EXTERN_SLEUTELNAAM: 'EEN_SLEUTELVARIABELE',
        EEN_SLEUTELVARIABELE: geheim,
        RAPPORT_BACKUP_EXTERN_AAN: 'ja',
      },
    });
    const tekst = JSON.stringify(e);
    assert.equal(tekst.includes(geheim), false,
      'de sleutelwaarde staat in de uitkomst; een logregel zou haar dan lekken');
    assert.equal(tekst.includes('een-emmer'), false,
      'de volledige URI staat in de uitkomst; een bucketnaam hoort niet in een artefact');
  });

  test('dit bestand draagt geen netwerkcliënt', () => {
    const bron = readFileSync(join(REPOWORTEL, 'scripts', 'release', 'opslagbackup.mjs'), 'utf8');
    /* Niet "er staat nergens het woord fetch" — de toelichting mag erover
       praten — maar: er wordt niets aangeroepen en niets geïmporteerd. */
    for (const patroon of [
      /\bfetch\s*\(/, /\bimport\s+.*\bnode:https?\b/, /require\(['"]node:https?['"]\)/,
      /\bnew\s+WebSocket\b/, /\bexeca?\b.*curl/,
    ]) {
      assert.equal(patroon.test(bron), false, `er staat een uitgaande aanroep: ${patroon}`);
    }
  });
});

/* ========================================================================== */
describe('de kleine onderdelen', () => {
  test('idVan geeft de rapportage van een pad, en null voor een los bestand', () => {
    assert.equal(idVan('aaaa/meta.json'), 'aaaa');
    assert.equal(idVan('aaaa/sub/x.bin'), 'aaaa');
    assert.equal(idVan('losbestand.json'), null);
  });

  test('een lege bestemming levert een lege ruimronde zonder fout', () => {
    const werk = mkdtempSync(join(tmpdir(), 'vibe-opslagbackup-leeg-'));
    try {
      const r = pasBewaartermijnToe({ bestemming: join(werk, 'bestaat-niet'), nu: NU });
      assert.equal(r.ok, true);
      assert.equal(r.bekeken, 0);
    } finally { rmSync(werk, { recursive: true, force: true }); }
  });

  test('een back-upmap zonder manifest wordt als onbruikbaar gemeld en niet verwijderd', () => {
    const o = opstelling();
    try {
      mkdirSync(join(o.bestemming, 'rommel'), { recursive: true });
      const r = pasBewaartermijnToe({ bestemming: o.bestemming, nu: NU });
      assert.equal(r.onbruikbaar.length, 1);
      assert.equal(r.onbruikbaar[0].naam, 'rommel');
      assert.equal(existsSync(join(o.bestemming, 'rommel')), true,
        'een map die niet begrepen wordt, is verwijderd');
    } finally { o.opruimen(); }
  });

  test('de inventarisatie meldt verlopen rapportages zonder iets te wijzigen', () => {
    const o = opstelling({
      termijnen: {
        aaaaaaaaaaaaaaaaaaaaaa: '2026-01-01T00:00:00.000Z',
        bbbbbbbbbbbbbbbbbbbbbb: '2027-01-06T09:00:00.000Z',
      },
    });
    try {
      const voor = vingerafdruk(o.bron);
      const inv = inventariseer(o.bron, { nu: NU });
      assert.deepEqual(inv.verlopen, ['aaaaaaaaaaaaaaaaaaaaaa']);
      assert.equal(inv.bewaren_tot, '2027-01-06T09:00:00.000Z');
      assert.equal(readdirSync(o.bron).length, 2);
      assert.equal(vingerafdruk(o.bron).hash, voor.hash, 'de inventarisatie heeft de bron gewijzigd');
    } finally { o.opruimen(); }
  });
});
