/* ============================================================================
   POORT — EEN DIRECTIEBESLUIT OVERRULET EEN ADVIES, NOOIT EEN METING
   ----------------------------------------------------------------------------
   WAT DEZE POORT BEWAAKT, en waarom hij er is.

   `entiteitregister.json` vermengde twee dingen: een MEtING
   (`zoekvraag_oordeel`, `commercieel`) en een BESLUIT (`advies`). Op
   7 december 2026 draaide §1 van de negende directieopdracht twee van die
   besluiten om. Er waren twee manieren om dat te doen:

     1 het advies in het register wijzigen. Dan liegt een bestand dat zichzelf
       een KOPIE van een meting uit een andere werkboom noemt over zijn bron, en
       `test/entiteitregister.test.mjs` wordt terecht rood.
     2 het besluit apart vastleggen en de meting laten staan.

   Het is 2 geworden. Deze toets houdt vast dat die scheiding ook blijft, en
   bewaakt vier dingen die elk een eigen faalscenario hebben:

     · DE METING BLIJFT ZICHTBAAR. `adviesVoor()` geeft naast het geldende
       advies ook de oorspronkelijke rij terug. Zonder die eis kan een latere
       versie het besluit doorgeven en de meting weglaten, en dan is de
       nulmeting die §1 juist wil behouden onvindbaar geworden.
     · EEN BESLUIT ZONDER HERKOMST WORDT GEWEIGERD. Een override zonder
       opdracht, datum en oorspronkelijk advies is niet na te rekenen en ziet
       er precies zo uit als een stille verzwakking van een poort.
     · EEN BESLUIT OVER EEN ANDERE STAND WORDT GEWEIGERD. Wijzigt de meting ná
       het besluit, dan is het besluit over iets anders genomen.
     · ER WORDT GEEN POORT UITGEZET. Het besluit raakt uitsluitend P1, de
       poort die het register leest. P2 tot P8 blijven staan — §5 van de
       opdracht zegt met zoveel woorden: "Behoud de kwaliteitscriteria".
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import {
  ADVIES, adviesVoor, directiebesluiten, DIRECTIEBESLUITENPAD, ENTITEITREGISTERPAD, FAMILIES,
} from '../entiteiten.mjs';
import { p1Vraagbewijs } from '../besluit.mjs';

const besluitenJson = () => JSON.parse(readFileSync(DIRECTIEBESLUITENPAD, 'utf8'));
const registerJson = () => JSON.parse(readFileSync(ENTITEITREGISTERPAD, 'utf8'));

test('het besluitenbestand staat op schijf en elk besluit draagt zijn herkomst', () => {
  const j = besluitenJson();
  assert.ok(Array.isArray(j.besluiten), 'geen `besluiten`-lijst');
  assert.ok(j.besluiten.length > 0, 'een leeg besluitenbestand hoort er niet te staan');

  for (const b of j.besluiten) {
    for (const veld of ['registerrij', 'advies_was', 'advies_wordt', 'opdracht', 'datum', 'waarom']) {
      assert.ok(b[veld], `besluit over '${b.registerrij}': veld '${veld}' ontbreekt`);
    }
    assert.match(b.datum, /^\d{4}-\d{2}-\d{2}$/, `${b.registerrij}: '${b.datum}' is geen ISO-datum`);
    assert.ok(
      b.opdracht.startsWith('docs/'),
      `${b.registerrij}: 'opdracht' hoort naar een vastgelegd opdrachtdocument te wijzen, niet naar `
      + `'${b.opdracht}'. Een besluit waarvan de opdracht niet op schijf staat, is niet narekenbaar.`
    );
    assert.ok(Object.hasOwn(ADVIES, b.advies_wordt), `${b.registerrij}: onbekend advies '${b.advies_wordt}'`);
    assert.ok(Object.hasOwn(ADVIES, b.advies_was), `${b.registerrij}: onbekend advies_was '${b.advies_was}'`);
    assert.notEqual(b.advies_was, b.advies_wordt,
      `${b.registerrij}: een besluit dat niets verandert hoort er niet te staan`);
  }
});

test('het opdrachtdocument waarnaar elk besluit wijst, bestaat werkelijk', () => {
  /* GEMETEN EN NIET GELEZEN. Een verwijzing naar een document dat er niet is,
     leest als een onderbouwing en is er geen. */
  const wortel = join(ENTITEITREGISTERPAD, '..', '..', '..', '..', '..');
  for (const b of besluitenJson().besluiten) {
    const pad = join(wortel, b.opdracht);
    let tekst;
    assert.doesNotThrow(() => { tekst = readFileSync(pad, 'utf8'); },
      `${b.registerrij}: ${b.opdracht} staat niet op schijf`);
    assert.ok(tekst.length > 500, `${b.opdracht} is te kort om een opdracht te zijn`);
  }
});

test('de METING in het register is NIET gewijzigd door een besluit', () => {
  /* De kern. Het besluit mag het advies veranderen dat GELDT, niet het advies
     dat GEMETEN is — anders verdwijnt de historische nulmeting die §1 juist
     wil behouden. */
  const reg = registerJson();
  for (const b of besluitenJson().besluiten) {
    const rij = reg.adviezen.find((a) => a.naam === b.registerrij);
    assert.ok(rij, `${b.registerrij}: staat niet in het entiteitregister`);
    assert.equal(
      rij.advies, b.advies_was,
      `${b.registerrij}: het register zegt '${rij.advies}' en het besluit ging uit van `
      + `'${b.advies_was}'. Of het register is gewijzigd — dan liegt de kopie over haar bron — of `
      + 'het besluit is over een andere stand genomen. Beide moeten opnieuw langs een mens.'
    );
  }
});

test('adviesVoor() geeft het BESLUIT als advies en de METING als rij', () => {
  for (const b of besluitenJson().besluiten) {
    const uit = adviesVoor(b.registerrij);
    assert.equal(uit.advies, b.advies_wordt, `${b.registerrij}: het besluit werkt niet door`);
    assert.ok(uit.rij, `${b.registerrij}: de oorspronkelijke rij ontbreekt in het antwoord`);
    assert.equal(uit.rij.advies, b.advies_was,
      `${b.registerrij}: de rij in het antwoord draagt niet meer de oorspronkelijke meting`);
    assert.ok(uit.besluit, `${b.registerrij}: het antwoord zegt niet dat er iets is overruled`);
    assert.equal(uit.besluit.opdracht, b.opdracht);
    /* En de meting die ONDER het besluit lag, is nog te lezen. Dat is wat §1
       bedoelt met "Behoud deze resultaten als historische nulmeting". */
    assert.ok(uit.rij.zoekvraag_oordeel, `${b.registerrij}: de zoekvraagmeting is niet meer leesbaar`);
    assert.ok(uit.rij.commercieel, `${b.registerrij}: de commerciële meting is niet meer leesbaar`);
  }
});

test('ZONDER vastgelegd besluit blijft elke rij onveranderd, en dat is de tegenproef', () => {
  /* DIT IS DE KANT DIE HET VERSCHIL MEET tussen een lezer die een besluit
     UITVOERT en een lezer die altijd BOUWEN teruggeeft. Die twee zijn van
     buiten niet te onderscheiden zolang het echte bestand het overkoepelende
     besluit draagt — dus krijgt `adviesVoor()` hier een bestand ZONDER dat
     besluit mee. Valt hij dan terug op de meting, dan voert hij uit; geeft hij
     ook dan BOUWEN, dan is het register uitgezet in plaats van overruled.

     Tot 8 december 2026 stond hier geen pad en mat deze toets het echte
     bestand. §1 van de elfde opdracht zette daarna ALLE rijen op BOUWEN, en de
     toets werd rood op precies de eigenschap die hij moest bewaken. Het
     antwoord is niet de eis laten vallen maar de invoer beheersen. */
  const map = mkdtempSync(join(tmpdir(), 'vibe-tegenproef-'));
  try {
    const schoon = join(map, 'directiebesluiten.json');
    const j = besluitenJson();
    delete j._overkoepelend;
    writeFileSync(schoon, JSON.stringify(j));

    const reg = registerJson();
    const metBesluit = new Set(j.besluiten.map((b) => b.registerrij));
    const zonder = reg.adviezen.filter((a) => !metBesluit.has(a.naam));
    assert.ok(zonder.length > 40, `maar ${zonder.length} rijen zonder besluit; dat kan niet kloppen`);

    const afwijkend = [];
    for (const a of zonder) {
      const uit = adviesVoor(a.naam, schoon);
      if (uit.advies !== a.advies) afwijkend.push(`${a.naam}: ${a.advies} -> ${uit.advies}`);
      if (uit.besluit !== null) afwijkend.push(`${a.naam}: draagt een besluit dat niet is vastgelegd`);
    }
    assert.deepEqual(afwijkend.slice(0, 5), [],
      `${afwijkend.length} rij(en) zonder besluit zijn tóch veranderd`);

    /* En een rij die niet bestaat blijft dan ONGEMETEN; zonder besluit maakt
       deze lezer daar geen standaardadvies van. */
    const onbekend = adviesVoor('Deze rij bestaat niet in enig register', schoon);
    assert.equal(onbekend.advies, ADVIES.ONGEMETEN);
    assert.equal(onbekend.besluit, null);
    assert.equal(adviesVoor(null, schoon).advies, ADVIES.ONGEMETEN);

    /* Eén stap verder: `van_kracht: false` moet net zo werken als afwezig.
       Anders is het veld een vorm zonder werking. */
    const uit = join(map, 'uit.json');
    writeFileSync(uit, JSON.stringify({
      ...j,
      _overkoepelend: { van_kracht: false, advies_wordt: 'BOUWEN', opdracht: 'docs/x.md', datum: '2026-12-08' },
    }));
    assert.equal(adviesVoor('Deze rij bestaat niet in enig register', uit).advies, ADVIES.ONGEMETEN);
    const eersteZonder = zonder[0];
    assert.equal(adviesVoor(eersteZonder.naam, uit).advies, eersteZonder.advies);
  } finally {
    rmSync(map, { recursive: true, force: true });
  }
});

test('het OVERKOEPELENDE besluit werkt door op elke rij, ook op een rij die niet bestaat', () => {
  /* §1 van docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md:
     "Alle relevante entiteitstypen en paginafamilies vallen vanaf nu onder
     ACTIEF ONTWIKKELEN" en "Een ontbrekende registerrij is geen reden om een
     relevante categorie niet te onderzoeken of ontwikkelen."

     Deze toets meet drie dingen die elk een eigen faalscenario hebben: het
     besluit staat met zijn herkomst op schijf, het werkt door op ELKE rij in
     het register, en het werkt ook door op een rij die er niet in staat. Bij
     dat laatste blijft `rij` null — het besluit mag geen meting voorwenden
     die niet bestaat. */
  const o = besluitenJson()._overkoepelend;
  assert.ok(o, '_overkoepelend staat niet in het besluitenbestand');
  assert.equal(o.van_kracht, true);
  for (const veld of ['advies_wordt', 'opdracht', 'opdrachtregel', 'datum', 'wat_het_doet', 'wat_het_NIET_doet']) {
    assert.ok(o[veld], `_overkoepelend: veld '${veld}' ontbreekt`);
  }
  assert.ok(o.opdracht.startsWith('docs/'));
  assert.match(o.datum, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(Object.hasOwn(ADVIES, o.advies_wordt), `onbekend advies '${o.advies_wordt}'`);

  /* Het opdrachtdocument bestaat werkelijk — net als bij een rijbesluit. */
  const wortel = join(ENTITEITREGISTERPAD, '..', '..', '..', '..', '..');
  const tekst = readFileSync(join(wortel, o.opdracht), 'utf8');
  assert.ok(tekst.length > 500, `${o.opdracht} is te kort om een opdracht te zijn`);

  const afwijkend = [];
  for (const a of registerJson().adviezen) {
    const uit = adviesVoor(a.naam);
    if (uit.advies !== o.advies_wordt) afwijkend.push(`${a.naam}: ${uit.advies}`);
    /* De METING blijft onverkort leesbaar; dat is wat §1 bedoelt met "Behoud
       de historische metingen en adviezen intact als onderzoeksbewijs". */
    assert.equal(uit.rij.advies, a.advies, `${a.naam}: de meting in het antwoord is veranderd`);
    assert.ok(uit.rij.zoekvraag_oordeel, `${a.naam}: de zoekvraagmeting is niet meer leesbaar`);
  }
  assert.deepEqual(afwijkend.slice(0, 5), [],
    `${afwijkend.length} rij(en) volgen het overkoepelende besluit niet`);

  const onbekend = adviesVoor('Deze rij bestaat niet in enig register');
  assert.equal(onbekend.advies, o.advies_wordt);
  assert.equal(onbekend.rij, null, 'het besluit wendt een meting voor die niet bestaat');
  assert.equal(onbekend.besluit.advies_was, ADVIES.ONGEMETEN);

  /* EN EEN OVERKOEPELEND BESLUIT ZONDER HERKOMST WORDT GEWEIGERD. Het raakt
     méér rijen dan een rijbesluit, dus de eis is niet lichter. */
  const map = mkdtempSync(join(tmpdir(), 'vibe-overkoepelend-'));
  try {
    const pad = join(map, 'directiebesluiten.json');
    writeFileSync(pad, JSON.stringify({ besluiten: [], _overkoepelend: { van_kracht: true, advies_wordt: 'BOUWEN' } }));
    assert.throws(() => adviesVoor('Gemeente', pad), /mist .*opdracht|opdracht, datum/,
      'een overkoepelend besluit zonder opdracht en datum hoort geweigerd te worden');

    const pad2 = join(map, 'tweede.json');
    writeFileSync(pad2, JSON.stringify({
      besluiten: [],
      _overkoepelend: { van_kracht: true, advies_wordt: 'DOORLATEN', opdracht: 'docs/x.md', datum: '2026-12-08' },
    }));
    assert.throws(() => adviesVoor('Gemeente', pad2), /geen advies dat de poort kent/,
      'een advies dat de poort niet kent hoort geweigerd te worden');
  } finally {
    rmSync(map, { recursive: true, force: true });
  }
});

test('een besluit zonder herkomst wordt GEWEIGERD, met een reden', () => {
  /* De enige manier om dit te bewijzen is het PROBEREN. */
  const map = mkdtempSync(join(tmpdir(), 'vibe-besluit-'));
  try {
    const pad = join(map, 'directiebesluiten.json');

    writeFileSync(pad, JSON.stringify({
      besluiten: [{ registerrij: 'Gemeente', advies_wordt: 'BOUWEN' }],
    }));
    assert.throws(() => directiebesluiten(pad), /mist .*advies_was|advies_was/,
      'een besluit zonder advies_was, opdracht en datum hoort geweigerd te worden');

    writeFileSync(pad, JSON.stringify({
      besluiten: [{
        registerrij: 'Gemeente', advies_was: 'UITSTELLEN', advies_wordt: 'DOORLATEN',
        opdracht: 'docs/x.md', datum: '2026-12-07',
      }],
    }));
    assert.throws(() => directiebesluiten(pad), /geen advies dat de poort kent/,
      'een advies dat de poort niet kent hoort geweigerd te worden');
  } finally {
    rmSync(map, { recursive: true, force: true });
  }
});

test('het besluit raakt ALLEEN de registerpoort en zet geen andere poort uit', () => {
  /* §5 van de opdracht: "Behoud de kwaliteitscriteria, maar verwijder
     categorische uitsluitingen die uitsluitend op historische prestaties van de
     oude website zijn gebaseerd." Dit meet de tweede helft van die zin: er is
     precies één poort geraakt.

     HIER STOND EEN AANNAME EN ZIJ WAS MIS. De eerste versie zocht naar
     `adviesVoor(` in besluit.mjs en eiste dat elke treffer binnen `p1...` lag.
     Die functie wordt daar niet aangeroepen: `alleEntiteiten()` in
     entiteiten.mjs hangt het advies aan de kandidaat en de poorten lezen
     `k.advies`. De toets was dus rood om de verkeerde reden.

     De eigenschap die WEL telt, en die hier gemeten wordt: van de acht poorten
     leest alleen P1 het veld `advies` of `adviesbesluit`. Zodra een andere
     poort dat ook doet, werkt een directiebesluit door in een poort die niet
     over zoekvraag gaat, en dat is geen overrule maar een verzwakking. */
  const bron = readFileSync(join(ENTITEITREGISTERPAD, '..', '..', 'besluit.mjs'), 'utf8');

  /* DE SNEDE LOOPT TOT DE VOLGENDE `export function` VAN WELKE NAAM OOK, en
     niet tot de volgende `pN`. Dat is met deze toets gevonden: de eerste
     versie sneed van `pN` naar `pN+1` en gaf p8Actualiteit daarmee alles mee
     wat eronder staat, inclusief `beslisAlles()`. Die functie leest
     `k.advies === ADVIES.PROEF` om de PROEF-plek per registerrij te bewaren,
     en dat is ORKESTRATIE en geen poort: hij beslist niets over deze kandidaat
     maar houdt bij dat de ene toegestane proefpagina bezet is. De toets wees
     dus een poort aan die het advies niet leest. */
  const alle = [...bron.matchAll(/export function ([A-Za-z0-9_]+)\s*\(/g)]
    .map((m) => ({ naam: m[1], index: m.index }));
  const poorten = alle.filter((f) => /^p\d/.test(f.naam));
  assert.ok(poorten.length >= 6, `maar ${poorten.length} poortfuncties gevonden in besluit.mjs`);

  const leest = [];
  for (const p of poorten) {
    const volgende = alle.find((f) => f.index > p.index);
    const stuk = bron.slice(p.index, volgende ? volgende.index : bron.length)
      .replace(/\/\*[\s\S]*?\*\//g, '');
    if (/\bk\.(advies|adviesbesluit|adviesrij)\b/.test(stuk)) leest.push(p.naam);
  }
  const buitenP1 = leest.filter((n) => !n.startsWith('p1'));
  assert.deepEqual(buitenP1, [],
    `${buitenP1.join(', ')} leest het advies van het entiteitregister. Alleen P1 hoort dat te doen; `
    + 'anders werkt een directiebesluit door in een poort die niet over zoekvraag gaat.');
  assert.ok(leest.some((n) => n.startsWith('p1')),
    'GEEN enkele poort leest het advies meer. Dan is P1 stil geworden en laat hij alles door.');

  /* EN DE ORKESTRATIE MAG HET WÉL LEZEN, maar alleen voor de PROEF-plek. Zou
     `beslisAlles()` het advies voor iets anders gaan gebruiken, dan kan een
     besluit daar stil doorwerken zonder dat een poort het meldt. */
  const orkestratie = bron.slice(bron.indexOf('export function beslisAlles'))
    .replace(/\/\*[\s\S]*?\*\//g, '');
  const treffers = [...orkestratie.matchAll(/\bk\.advies\b[^\n]*/g)].map((m) => m[0].trim());
  for (const t of treffers) {
    assert.match(t, /ADVIES\.PROEF/,
      `beslisAlles() leest k.advies voor iets anders dan de PROEF-plek: "${t}". Een besluit zou `
      + 'daar dan doorwerken buiten elke poort om.');
  }
});

test('P1 rapporteert bij een besluit de METING en het BESLUIT apart', () => {
  /* De scherpste controle op de eerlijkheid van het verslag. P1 geeft zijn
     uitkomst terug onder de sleutel `meting`. Zou daar het besluit in staan,
     dan leest het besluitverslag van elke bedrijventerreinkandidaat als "het
     entiteitregister adviseert BOUWEN" terwijl dat register AFWIJZEN meet — en
     dan is de historische nulmeting uit het verslag verdwenen. */
  const b = besluitenJson().besluiten[0];
  const uit = p1Vraagbewijs({
    familie: 'proef',
    registerrij: b.registerrij,
    advies: b.advies_wordt,
    adviesrij: { advies: b.advies_was, zoekvraag_oordeel: 'AANGETOOND_STERK', commercieel: 'LAAG' },
    adviesbesluit: b,
  });

  assert.equal(uit.ok, true, 'een besluit dat BOUWEN zegt hoort P1 te halen');
  assert.equal(uit.meting.advies, b.advies_was,
    `P1 rapporteert '${uit.meting.advies}' als meting, maar de meting is '${b.advies_was}'`);
  assert.ok(uit.besluit, 'P1 noemt het besluit niet apart');
  assert.equal(uit.besluit.advies, b.advies_wordt);
  assert.equal(uit.besluit.opdracht, b.opdracht);
  assert.match(uit.waarom, /DIRECTIEBESLUIT/, 'de reden zegt niet dat dit een besluit is');
  assert.match(uit.waarom, /nulmeting/, 'de reden benoemt de rol van de oude meting niet');
  assert.match(uit.waarom, new RegExp(b.advies_was), 'de reden noemt de oorspronkelijke meting niet');

  /* En de tegenproef: ZONDER besluit blijft het verslag precies zoals het was,
     anders zou elke rij voortaan over een besluit praten dat er niet is. */
  const zonder = p1Vraagbewijs({
    familie: 'proef', registerrij: 'Gemeente', advies: ADVIES.BOUWEN,
    adviesrij: { advies: ADVIES.BOUWEN }, adviesbesluit: null,
  });
  assert.equal(zonder.ok, true);
  assert.equal(zonder.besluit, undefined, 'zonder besluit hoort er geen besluitveld te staan');
  assert.match(zonder.waarom, /het entiteitregister adviseert BOUWEN/);
});

test('de families die een besluit raakt, hangen werkelijk aan die registerrij', () => {
  /* Een besluit over een registerrij die geen enkele familie leest, doet niets
     en wekt de schijn van wél. `_niet_overruled_en_waarom` in het
     besluitenbestand noemt precies zo'n rij; deze toets houdt vast dat de
     besluiten die er WEL staan, een familie raken. */
  const families = Object.values(FAMILIES).map((f) => f.registerrij).filter(Boolean);
  const extra = ['Gemeente']; // de gemeentefamilie en gemeente×product hangen hier beide aan
  for (const b of besluitenJson().besluiten) {
    assert.ok(
      families.includes(b.registerrij) || extra.includes(b.registerrij),
      `het besluit over '${b.registerrij}' raakt geen enkele familie in FAMILIES. Dan verandert het `
      + 'niets en wekt het de schijn van wel. Zet het bij `_niet_overruled_en_waarom` of laat een '
      + 'familie eraan hangen.'
    );
  }
});
