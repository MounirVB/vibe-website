/* ============================================================================
   TOETS — HET MANIFEST WORDT IN BEIDE RICHTINGEN NAGEREKEND
   ----------------------------------------------------------------------------
   §20 vraagt een opleverpakket met een SHA-256-manifest dat in BEIDE richtingen
   is nagerekend. `scripts/pakket.mjs` deed er tot 5 december 2026 één: een lus
   over de eigen manifestregels.

   HET GAT DAT DAT LAAT, is de enige die ertoe doet. Een lus over `regels` kan
   niets zien wat buiten die lijst in de ZIP is beland — en wat het manifest niet
   noemt, heeft ook de geheimen-, adres- en persoonsgegevenscontrole van
   `pakket.mjs` niet gezien.

   DE EERSTE TOETS HIERONDER IS DE REGRESSIETOETS. Hij geeft een manifest dat
   één kant op volledig sluit — elke regel staat in de ZIP, elke hash klopt — en
   een ZIP met één bestand extra. De oude controle keurt dat goed, want zij komt
   dat bestand nooit tegen.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { controleerManifest, AFWIJKING } from '../lib/manifestcontrole.mjs';
import { zonderCommentaar, zonderTekenreeksen } from '../../qa/statisch.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

/* Een hulpje dat een echte ZIP-inhoud nabootst: pad → hash. De controle krijgt
   geen bestandssysteem, dus is dit genoeg om haar volledig te meten. */
function maakZip(inhoud) {
  return {
    inZip: [...Object.keys(inhoud), 'MANIFEST.txt'].sort(),
    hashVan: (pad) => (pad in inhoud ? inhoud[pad] : null),
  };
}

describe('richting 2 · de ZIP draagt niets dat het manifest niet noemt', () => {
  test('REGRESSIE · een manifest dat één kant op sluit, maar een bestand te veel in de ZIP', () => {
    /* Dit is het geval dat de oude eenrichtingscontrole goedkeurde. Alle drie de
       manifestregels staan in de ZIP met de juiste hash — richting 1 is dus
       smetteloos — en er zit een vierde bestand in dat nergens is aangemeld. */
    const regels = [
      { pad: 'INHOUD.md', sha256: 'aa1' },
      { pad: 'oplevering.json', sha256: 'bb2' },
      { pad: 'metingen/suite.txt', sha256: 'cc3' },
    ];
    const { inZip, hashVan } = maakZip({
      'INHOUD.md': 'aa1',
      'oplevering.json': 'bb2',
      'metingen/suite.txt': 'cc3',
      '.env.productie': 'dd4', // nooit aangemeld, dus ook nooit gekeurd
    });

    const r = controleerManifest({ regels, inZip, hashVan });

    /* Richting 1 sluit volledig — en dat hoort hier expliciet te staan, want het
       is precies de reden dat de oude controle niets zag. */
    const richting1 = r.afwijkingen.filter((a) => a.soort === AFWIJKING.ONTBREEKT_IN_ZIP
      || a.soort === AFWIJKING.HASH_WIJKT_AF);
    assert.deepEqual(richting1, [],
      'richting 1 meldt iets; dan meet deze toets niet wat zij wil meten');

    const gevonden = r.afwijkingen.filter((a) => a.soort === AFWIJKING.NIET_IN_HET_MANIFEST);
    assert.equal(gevonden.length, 1,
      'het niet-aangemelde bestand is niet gevonden. Een manifest dat alleen van manifest naar ZIP '
      + 'wordt nagerekend, kan per definitie niets zien wat buiten de eigen lijst in de ZIP zit — '
      + 'en dat is de kant waarlangs ongekeurd materiaal binnenkomt.');
    assert.equal(gevonden[0].pad, '.env.productie');
    assert.equal(r.sluit, false, 'de controle sluit terwijl er ongekeurd materiaal in de ZIP zit');
  });

  test('het manifest zelf staat niet in zichzelf en is geen afwijking', () => {
    const regels = [{ pad: 'INHOUD.md', sha256: 'aa1' }];
    const { inZip, hashVan } = maakZip({ 'INHOUD.md': 'aa1' });
    const r = controleerManifest({ regels, inZip, hashVan });
    assert.deepEqual(r.afwijkingen, [], `MANIFEST.txt wordt als afwijking gelezen: `
      + JSON.stringify(r.afwijkingen));
    assert.equal(r.sluit, true);
  });

  test('een eigen manifestnaam wordt gerespecteerd', () => {
    const regels = [{ pad: 'INHOUD.md', sha256: 'aa1' }];
    const r = controleerManifest({
      regels,
      inZip: ['INHOUD.md', 'INVENTARIS.txt'],
      hashVan: (p) => (p === 'INHOUD.md' ? 'aa1' : 'zz9'),
      manifestnaam: 'INVENTARIS.txt',
    });
    assert.deepEqual(r.afwijkingen, []);
  });
});

describe('richting 1 · het manifest belooft niets dat er niet is', () => {
  test('een ontbrekend bestand wordt gemeld', () => {
    const r = controleerManifest({
      regels: [{ pad: 'INHOUD.md', sha256: 'aa1' }, { pad: 'weg.txt', sha256: 'bb2' }],
      inZip: ['INHOUD.md', 'MANIFEST.txt'],
      hashVan: (p) => (p === 'INHOUD.md' ? 'aa1' : null),
    });
    const s = r.afwijkingen.map((a) => a.soort);
    assert.ok(s.includes(AFWIJKING.ONTBREEKT_IN_ZIP), `verwacht ONTBREEKT_IN_ZIP, kreeg ${s}`);
  });

  test('een afwijkende hash wordt gemeld, niet als ontbrekend', () => {
    const { inZip, hashVan } = maakZip({ 'INHOUD.md': 'VERANDERD' });
    const r = controleerManifest({
      regels: [{ pad: 'INHOUD.md', sha256: 'aa1' }], inZip, hashVan,
    });
    assert.equal(r.afwijkingen.length, 1);
    assert.equal(r.afwijkingen[0].soort, AFWIJKING.HASH_WIJKT_AF,
      'een veranderd bestand wordt als ontbrekend gelezen; dan verdwijnt het onderscheid tussen '
      + 'wegvallen en wijzigen');
  });

  test('een lege ZIP met een leeg manifest sluit, en dat is geen bewijs', () => {
    /* De spiegel op dit instrument zelf: nul tegen nul sluit, en dat MOET zo —
       maar het betekent niet dat er iets is gecontroleerd. Daarom meldt de
       uitslag de twee aantallen, zodat een lezer ziet dat ze nul zijn. */
    const r = controleerManifest({ regels: [], inZip: [], hashVan: () => null });
    assert.equal(r.sluit, true);
    assert.equal(r.richting1, 0);
    assert.equal(r.richting2, 0);
  });
});

describe('de sluitpost', () => {
  test('een dubbele manifestregel laat de telling niet sluiten', () => {
    /* Twee lijsten kunnen elkaar dekken en toch verschillend lang zijn. Zonder
       de telling zou dit geval door beide lussen heen glippen: elk pad staat in
       beide lijsten. */
    const { inZip, hashVan } = maakZip({ 'INHOUD.md': 'aa1' });
    const r = controleerManifest({
      regels: [{ pad: 'INHOUD.md', sha256: 'aa1' }, { pad: 'INHOUD.md', sha256: 'aa1' }],
      inZip,
      hashVan,
    });
    const s = r.afwijkingen.map((a) => a.soort);
    assert.ok(s.includes(AFWIJKING.TELLING_SLUIT_NIET),
      `een dubbele manifestregel wordt niet gezien; beide lussen keuren hem goed. Kreeg: ${s}`);
  });

  test('zonder manifest in de ZIP telt de sluitpost niet één te veel', () => {
    /* De val: een vaste `+ 1` zou hier afgaan terwijl er niets mis is. Dat zou
       een poort zijn die een valse bevinding meldt, en dat is in deze repository
       een eigen categorie. */
    const r = controleerManifest({
      regels: [{ pad: 'INHOUD.md', sha256: 'aa1' }],
      inZip: ['INHOUD.md'],
      hashVan: () => 'aa1',
    });
    assert.deepEqual(r.afwijkingen, [],
      'de sluitpost rekent een manifest mee dat niet in de ZIP zit');
  });
});

describe('pakket.mjs gebruikt deze controle werkelijk', () => {
  /* TWEE NIVEAUS, en het verschil kostte deze toets zijn eerste run.

     `zonderCommentaar` haalt de toelichting weg. Dat is nodig, want de
     toelichting in `pakket.mjs` noemt de oude eenrichtingsvorm als uitleg van
     wat er fout was, en een controle op de ruwe bron zou dat als herintroductie
     lezen — in deze repository de meest voorkomende vorm van een poort die niets
     meet.

     `zonderTekenreeksen` haalt daarnaast de tekenreeksen weg. Dat is nodig voor
     een CODEVORM, maar fataal voor een IMPORTPAD: een modulepad ís een
     tekenreeks, dus na die stap is `manifestcontrole.mjs` per definitie
     verdwenen en zou de controle altijd falen. Dat gebeurde hier letterlijk. */
  const bron = readFileSync(resolve(WORTEL, 'scripts/pakket.mjs'), 'utf8');
  const zonderUitleg = zonderCommentaar(bron);
  const code = zonderTekenreeksen(zonderUitleg);

  test('de controle wordt aangeroepen in plaats van nagebouwd', () => {
    assert.match(code, /controleerManifest\(/,
      'pakket.mjs roept de manifestcontrole niet meer aan; dan is deze toets zijn grond kwijt');
    /* Op het niveau MET tekenreeksen, want een importpad is er een. Wel zonder
       commentaar, zodat een modulenaam in een toelichting niet meetelt. */
    assert.match(zonderUitleg, /from '.*manifestcontrole\.mjs'/,
      'de module wordt niet geïmporteerd');
  });

  test('de uitslag van pakket.mjs hangt aan ALLE afwijkingen', () => {
    /* De exitcode mag niet aan één soort hangen: dan sluit het pakket toch nog
       met ongekeurd materiaal erin. */
    assert.match(code, /controle\.afwijkingen\.length/,
      'de foutentelling van pakket.mjs leest niet meer alle afwijkingen');
    assert.match(code, /process\.exit\(fout \? 1 : 0\)/,
      'pakket.mjs geeft geen niet-nul exitcode meer bij een afwijking');
  });

  test('pakket.mjs leest de werkelijke ZIP-inhoud, niet zijn eigen lijst', () => {
    /* De kern van richting 2: `inZip` moet uit de UITGEPAKTE ZIP komen. Zou het
       uit `regels` worden afgeleid, dan is de tweede richting een spiegel van de
       eerste en meet zij niets. */
    assert.match(code, /alleBestanden\(terug\)/,
      'de padenlijst voor richting 2 komt niet uit de uitgepakte ZIP. Een lijst die uit het '
      + 'manifest zelf is afgeleid, maakt richting 2 een spiegel van richting 1.');
  });
});
