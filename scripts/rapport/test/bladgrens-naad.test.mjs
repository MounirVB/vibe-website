/* ============================================================================
   TOETS — DE BLADGRENS VAN §30 WORDT WERKELIJK TEGEN EEN DOCUMENT GELEGD
   ----------------------------------------------------------------------------
   WAT HIER WERD GEMETEN, vóór deze ronde, op de ongewijzigde code:

     functionele aanroepers van `binnenBladgrens()`   0
     functionele consumenten van `MODULEVOLGORDE`     0
     namen in MODULEVOLGORDE die geen module zijn     7 van 16
     modules die niet in MODULEVOLGORDE stonden       5 van 14

   Een streefwaarde die geen enkele poort ooit tegen een document legt, en een
   volgordecontract dat de helft van de modules niet kent, zijn beide dood
   gewicht dat als waarheid leest. `bladgrens.test.mjs` toetst sinds 3 december
   dat de FUNCTIE juist antwoordt; dit bestand toetst dat zij ook wordt
   GEBRUIKT, en dat is een ander gat.

   DRIE DINGEN DIE DEZE TOETS AFDWINGT, en alle drie zijn ergens al een keer
   fout gegaan in deze laag:

     1 · De aanroeper bestaat in CODE en niet in een toelichting. Daarom wordt
         de bron gelezen met `zonderCommentaar()`: negen poorten in deze
         repository hebben eerder hun eigen beschrijving gelezen en zichzelf
         daarmee groen gegeven.
     2 · NIET_GETOETST blijft te onderscheiden van GEHAALD. §30 noemt voor
         zeven van de dertien vastgoedtypen geen getal; zonder aparte telling
         leest "er is geen band" als "de band is gehaald".
     3 · De melding is LET_OP en nooit FOUT. §30 verbiedt in dezelfde paragraaf
         om voor een paginalimiet informatie weg te halen; een poort die hierop
         blokkeert, dwingt af wat de eis uitsluit.

   DE OMSLAGTEKSTEN HIERONDER ZIJN GEMETEN EN NIET BEDACHT. Zij komen uit
   `pdftotext -f 1 -l 1` over de voorbeeldenset van deze ronde. Een fixture met
   een vlag die de renderer nooit afdrukt, zou een fictie meten.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { zonderCommentaar } from '../../qa/statisch.mjs';
import {
  MODULEVOLGORDE, ordenNaarVolgorde, BLADSTAND, VASTGOEDTYPEN,
} from '../contracten.mjs';
import { MODULES } from '../modules.mjs';
import {
  typeUitOmslag, bladgrensVan, bladgrensBevinding, keurPdf, keurAlles, ERNST,
} from '../bladkeuring.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const RAPPORT = join(HIER, '..');

/* ==========================================================================
   1 · DE AANROEPER BESTAAT, IN CODE
   ========================================================================== */

/** Elk .mjs onder scripts/rapport dat GEEN toets is. */
function productiebestanden(map = RAPPORT, uit = []) {
  for (const naam of readdirSync(map)) {
    const pad = join(map, naam);
    if (statSync(pad).isDirectory()) {
      if (naam === 'test' || naam === 'node_modules' || naam === 'fonts') continue;
      productiebestanden(pad, uit);
      continue;
    }
    if (naam.endsWith('.mjs')) uit.push(pad);
  }
  return uit;
}

describe('binnenBladgrens() heeft een functionele aanroeper', () => {
  const bestanden = productiebestanden();

  test('er is minstens één productiebestand dat hem in CODE aanroept', () => {
    const roepers = bestanden.filter((p) => {
      const code = zonderCommentaar(readFileSync(p, 'utf8'));
      /* De DECLARATIE in contracten.mjs telt niet als aanroep. */
      if (/export\s+function\s+binnenBladgrens/.test(code)) return false;
      return /binnenBladgrens\s*\(/.test(code);
    });
    assert.ok(
      roepers.length >= 1,
      'geen enkel productiebestand roept binnenBladgrens() aan; de bladgrens van §30 wordt '
      + 'dan nergens tegen een document gelegd',
    );
  });

  test('de bladkeuring is die aanroeper', () => {
    const code = zonderCommentaar(readFileSync(join(RAPPORT, 'bladkeuring.mjs'), 'utf8'));
    assert.match(code, /binnenBladgrens\s*\(/);
  });

  test('de meldingen van de bladkeuring noemen §30 en niet §49', () => {
    const code = zonderCommentaar(readFileSync(join(RAPPORT, 'bladkeuring.mjs'), 'utf8'));
    assert.equal(/§49/.test(code), false, '§49 gaat over ontbrekende API-sleutels');
    assert.match(code, /§30/);
  });
});

describe('MODULEVOLGORDE heeft een functionele consument', () => {
  test('er is minstens één productiebestand dat hem leest', () => {
    const lezers = productiebestanden().filter((p) => {
      const code = zonderCommentaar(readFileSync(p, 'utf8'));
      if (/export\s+const\s+MODULEVOLGORDE/.test(code)) return false;
      return /MODULEVOLGORDE/.test(code) || /ordenNaarVolgorde/.test(code);
    });
    assert.ok(lezers.length >= 1, 'MODULEVOLGORDE wordt door geen enkel productiebestand gelezen');
  });

  test('elke module staat in het volgordecontract', () => {
    const ontbreekt = MODULES.map((m) => m.sleutel).filter((s) => !MODULEVOLGORDE.includes(s));
    assert.deepEqual(ontbreekt, [], 'deze modules staan niet in MODULEVOLGORDE');
  });

  test('elke naam in het volgordecontract is een module', () => {
    const sleutels = new Set(MODULES.map((m) => m.sleutel));
    const wezen = MODULEVOLGORDE.filter((s) => !sleutels.has(s));
    assert.deepEqual(wezen, [], 'deze namen in MODULEVOLGORDE horen bij geen enkele module');
  });

  test('MODULES staat in de volgorde van het contract', () => {
    const rangen = MODULES.map((m) => MODULEVOLGORDE.indexOf(m.sleutel));
    assert.deepEqual([...rangen].sort((a, b) => a - b), rangen);
  });

  test('een onbekende modulesleutel WERPT en verdwijnt niet stil', () => {
    assert.throws(
      () => ordenNaarVolgorde([{ sleutel: 'samenvatting' }, { sleutel: 'bestaat_niet' }]),
      /bestaat_niet/,
    );
  });

  test('ordenen is stabiel op een lijst die al goed staat', () => {
    const lijst = MODULEVOLGORDE.map((s) => ({ sleutel: s }));
    assert.deepEqual(ordenNaarVolgorde(lijst).map((m) => m.sleutel), MODULEVOLGORDE);
  });
});

/* ==========================================================================
   2 · HET TYPE KOMT UIT DE OMSLAG
   --------------------------------------------------------------------------
   Vijf gemeten omslagteksten, letterlijk zoals `pdftotext` ze geeft.
   ========================================================================== */
const OMSLAG = {
  gebied: 'Vibe Energy\nGEBIEDSRAPPORTAGE\nEnergie-inzicht Arnhem\n'
    + 'Gebiedsrapportage · gemeente Arnhem, provincie Gelderland\nOPGEMAAKT\nGELDIG TOT\n',
  complex: 'Vibe Energy\nAPPARTEMENTENCOMPLEX\nvan Beethovenstraat 4A-20\n'
    + 'Appartementencomplex · 6521EN Nijmegen\nOPGEMAAKT\nGELDIG TOT\n',
  bedrijfspand: 'Vibe Energy\nBEDRIJFSPAND\nKerkstraat 1\nBedrijfspand · 5431DS Cuijk\n'
    + 'OPGEMAAKT\nGELDIG TOT\n',
  appartement: 'Vibe Energy\nINDIVIDUEEL APPARTEMENT\nvan Beethovenstraat 4A-20\n'
    + 'Individueel appartement · 6521EN Nijmegen\nOPGEMAAKT\nGELDIG TOT\n',
  vve: 'Vibe Energy\nVERENIGING VAN EIGENAARS\nvan Beethovenstraat 4A-20\n'
    + 'Vereniging van eigenaars · 6521EN Nijmegen\nOPGEMAAKT\nGELDIG TOT\n',
};
const BIJLAGE = 'Vibe Energy\nTECHNISCHE BIJLAGE\nEnergie-inzicht Arnhem\n'
  + 'Technische bijlage bij Energie-inzicht Arnhem · Gebiedsrapportage · gemeente Arnhem,\n'
  + 'provincie Gelderland\nOPGEMAAKT\n';

describe('het vastgoedtype uit de omslag', () => {
  for (const [sleutel, tekst] of Object.entries(OMSLAG)) {
    test(`'${VASTGOEDTYPEN[sleutel].label}' leest als type '${sleutel}'`, () => {
      assert.deepEqual(typeUitOmslag(tekst).type, sleutel);
      assert.equal(typeUitOmslag(tekst).bijlage, false);
    });
  }

  test('een technische bijlage is geen vastgoedtype', () => {
    const u = typeUitOmslag(BIJLAGE);
    assert.equal(u.type, null);
    assert.equal(u.bijlage, true);
  });

  test('een lege, afwezige of onbekende omslag levert geen type en geen fout', () => {
    for (const ruw of ['', null, undefined, 'Vibe Energy\nIETS ANDERS\n']) {
      const u = typeUitOmslag(ruw);
      assert.equal(u.type, null);
      assert.equal(u.bijlage, false);
    }
  });

  test('de ondertitel onder de vlag wordt niet als vlag gelezen', () => {
    /* Alleen de ondertitelregel, zonder de kapitale vlag erboven. De
       ondertitel BEGINT met hetzelfde label — 'Gebiedsrapportage · gemeente
       Arnhem' — en op een gedeeltelijke match zou die regel als vlag lezen.
       De match is op de HELE regel, dus hier komt geen type uit, en dat is de
       bedoeling: het type staat op de vlag en nergens anders. */
    const u = typeUitOmslag('Vibe Energy\nGebiedsrapportage · gemeente Arnhem\n');
    assert.equal(u.type, null);
    assert.equal(u.bijlage, false);
  });

  test('de vlag wint van een ondertitel die een ander type noemt', () => {
    const u = typeUitOmslag('Vibe Energy\nBEDRIJFSPAND\nGebiedsrapportage\n');
    assert.equal(u.type, 'bedrijfspand');
  });
});

/* ==========================================================================
   3 · DE STAND PER DOCUMENT
   ========================================================================== */
describe('de bladgrens van een document', () => {
  test('de gebiedsrapportage van 10 pagina\'s staat boven de streefwaarde', () => {
    const u = bladgrensVan(OMSLAG.gebied, 10);
    assert.equal(u.stand, BLADSTAND.BOVEN_STREEF);
    assert.equal(u.inhoud, 9);
    assert.deepEqual({ ...u.grens }, { min: 5, max: 8 });
    assert.equal(u.blokkerend, false);
  });

  test('het appartementencomplex van 10 pagina\'s valt binnen zijn band', () => {
    const u = bladgrensVan(OMSLAG.complex, 10);
    assert.equal(u.stand, BLADSTAND.BINNEN);
    assert.equal(u.inhoud, 9);
  });

  test('een type zonder getal in §30 is NIET_GETOETST en niet BINNEN', () => {
    const u = bladgrensVan(OMSLAG.vve, 10);
    assert.equal(u.stand, BLADSTAND.NIET_GETOETST);
    assert.equal(u.grens, null);
    assert.match(u.waarom, /§30/);
  });

  test('een technische bijlage krijgt geen band en zegt waarom', () => {
    const u = bladgrensVan(BIJLAGE, 23);
    assert.equal(u.stand, BLADSTAND.NIET_GETOETST);
    assert.equal(u.bijlage, true);
    assert.match(u.waarom, /bijlage/);
  });

  test('een onmogelijk bladaantal is NIET_GETOETST en niet BINNEN', () => {
    for (const n of [0, -1, 1.5, NaN, null, undefined]) {
      const u = bladgrensVan(OMSLAG.gebied, n);
      assert.equal(u.stand, BLADSTAND.NIET_GETOETST, `bij ${JSON.stringify(n)}`);
    }
  });
});

/* ==========================================================================
   4 · DE KEURING DRAAGT DE STAND
   ========================================================================== */
describe('de keuring draagt de stand van §30', () => {
  test('keurPdf draagt een bladgrens, ook als het bestand niet bestaat', () => {
    const r = keurPdf(join(HIER, 'bestaat-niet-xyz.pdf'));
    assert.ok(r.bladgrens, 'de uitkomst van keurPdf hoort een bladgrens te dragen');
    assert.equal(r.bladgrens.stand, BLADSTAND.NIET_GETOETST);
  });

  test('keurAlles telt alle vier de standen, ook de standen op nul', () => {
    const uit = keurAlles([join(HIER, 'bestaat-niet-xyz.pdf')]);
    assert.ok(uit.bladgrenzen, 'keurAlles hoort de standen te tellen');
    assert.deepEqual(
      Object.keys(uit.bladgrenzen).sort(),
      [...Object.keys(BLADSTAND)].sort(),
    );
    assert.equal(uit.bladgrenzen[BLADSTAND.NIET_GETOETST], 1);
    assert.equal(uit.bladgrenzen[BLADSTAND.BINNEN], 0);
  });

  /* OP DE UITKOMST EN NIET OP DE BRONTEKST. Een eerdere versie van deze toets
     las de bron van bladkeuring.mjs en zocht daar het patroon 'ERNST.LET_OP …
     bladgrens'. Een gerichte mutatieproef bewees dat dat niets meet: met de
     voorwaarde vervangen door `|| false` bleven alle toetsen groen, want het
     patroon stond er nog. `bladgrensBevinding()` is daarom een eigen functie,
     en hieronder wordt haar UITKOMST gevraagd. */
  test('BOVEN_STREEF levert een bevinding met ernst LET_OP', () => {
    const b = bladgrensBevinding(bladgrensVan(OMSLAG.gebied, 10), 10);
    assert.ok(b, 'een document boven zijn band hoort een bevinding op te leveren');
    assert.equal(b.ernst, ERNST.LET_OP, 'FOUT hierop dwingt af wat §30 verbiedt');
    assert.equal(b.sleutel, 'bladgrens');
    assert.equal(b.blad, 10);
    assert.match(b.wat, /§30/);
    assert.match(b.wat, /gebied/);
  });

  test('ONDER_STREEF levert óók een bevinding', () => {
    const b = bladgrensBevinding(bladgrensVan(OMSLAG.appartement, 3), 3);
    assert.ok(b, 'een rapport dat te kort is, mist waarschijnlijk een module');
    assert.equal(b.ernst, ERNST.LET_OP);
  });

  test('BINNEN en NIET_GETOETST leveren GEEN bevinding', () => {
    assert.equal(bladgrensBevinding(bladgrensVan(OMSLAG.complex, 10), 10), null);
    assert.equal(bladgrensBevinding(bladgrensVan(OMSLAG.vve, 10), 10), null);
    assert.equal(bladgrensBevinding(bladgrensVan(BIJLAGE, 23), 23), null);
  });

  test('een afwezige of onbekende stand levert geen bevinding en geen fout', () => {
    for (const ruw of [null, undefined, {}, { stand: 'IETS_ANDERS' }]) {
      assert.equal(bladgrensBevinding(ruw, 10), null, JSON.stringify(ruw));
    }
  });

  test('de bladkeuring bouwt die bevinding niet een tweede keer zelf', () => {
    const code = zonderCommentaar(readFileSync(join(RAPPORT, 'bladkeuring.mjs'), 'utf8'));
    const bij = code.split('bladgrens')
      .filter((_, i) => i > 0)
      .some((stuk) => /^[^\n]{0,400}ERNST\.FOUT/s.test(stuk));
    assert.equal(bij, false, 'een bladgrensbevinding met ernst FOUT dwingt af wat §30 verbiedt');
    assert.match(code, /bladgrensBevinding\s*\(/);
  });
});
