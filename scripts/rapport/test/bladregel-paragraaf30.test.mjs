/* ============================================================================
   §30 NOEMT ZES TYPEN, EN DE CODE KENDE ER VIER
   ----------------------------------------------------------------------------
   §30 luidt letterlijk:

     Gebiedsrapportage: 5–8 pagina's.
     Bedrijfspand: 6–9 pagina's.
     Individueel appartement: 4–6 pagina's.
     Appartementencomplex: 6–9 pagina's.
     VvE: compact en contextafhankelijk.
     Portefeuille: dynamisch.

   `BLADGRENZEN` draagt de vier met een getal — alle vier, gemeten. Voor VvE en
   Portefeuille gaf `binnenBladgrens()` dezelfde melding als voor een type dat
   §30 NIET NOEMT:

     "§30 noemt geen paginabereik voor 'portefeuille'"

   Dat is onjuist. §30 noemt portefeuille wél; hij noemt er geen GETAL bij. Het
   verschil is niet woordspel: bij de zeven typen die §30 niet noemt is er
   niets te doen, en bij deze twee staat er een EIS zonder getal. Wie de
   melding leest, concludeert dat §30 over een portefeuille zwijgt en stopt
   met zoeken.

   WAT HIER NIET GEBEURT. Er wordt geen getal verzonnen. §30 geeft er geen, en
   een band bedenken zou precies de overtreding van §5 zijn waar dat artikel
   voor is. Wat erbij komt is (a) het onderscheid tussen "niet genoemd" en
   "genoemd zonder getal", met §30's eigen woorden erin, en (b) de regel die
   het woord "dynamisch" wél afdwingbaar maakt zonder één getal te noemen.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  binnenBladgrens, BLADGRENZEN, BLADSTAND, BLADREGEL_ZONDER_GETAL, PARAGRAAF30,
  dynamischeBladregel, VASTGOEDTYPEN,
} from '../contracten.mjs';

/* ==========================================================================
   DEEL 1 · de drie groepen typen, en de telling erachter
   ========================================================================== */
describe('§30 verdeelt de dertien vastgoedtypen in drie groepen', () => {
  test('vier typen met een getal, drie zonder getal, zes niet genoemd', () => {
    const alle = Object.keys(VASTGOEDTYPEN);
    assert.equal(alle.length, 13, `er zijn ${alle.length} vastgoedtypen`);
    const metGetal = alle.filter((t) => BLADGRENZEN[t]);
    const zonderGetal = alle.filter((t) => !BLADGRENZEN[t] && BLADREGEL_ZONDER_GETAL[t]);
    const nietGenoemd = alle.filter((t) => !BLADGRENZEN[t] && !BLADREGEL_ZONDER_GETAL[t]);
    assert.deepEqual(metGetal.sort(), ['appartement', 'bedrijfspand', 'complex', 'gebied']);
    /* DRIE EN NIET TWEE, en `corporatiebezit` is de derde. §30 noemt
       rapportagesoorten en geen sleutels uit deze tabel; `corporatiebezit`
       draagt entiteit 'portefeuille' en is dus een portefeuillerapportage
       onder een tweede naam. Zie de poort hieronder. */
    assert.deepEqual(zonderGetal.sort(), ['corporatiebezit', 'portefeuille', 'vve']);
    assert.equal(nietGenoemd.length, 6, `gemeten ${nietGenoemd.length}: ${nietGenoemd.join(', ')}`);
    /* De drie groepen samen zijn alle dertien; zonder deze regel zou een type
       uit de telling kunnen vallen zonder dat iets het meldt. */
    assert.equal(metGetal.length + zonderGetal.length + nietGenoemd.length, 13);
  });

  test('de woorden komen letterlijk uit §30', () => {
    assert.equal(BLADREGEL_ZONDER_GETAL.vve, 'compact en contextafhankelijk');
    assert.equal(BLADREGEL_ZONDER_GETAL.portefeuille, 'dynamisch');
    assert.equal(BLADREGEL_ZONDER_GETAL.corporatiebezit, 'dynamisch');
  });

  /* ==========================================================================
     DE POORT DIE EEN VEERTIENDE PORTEFEUILLETYPE NIET LAAT WEGGLIPPEN
     --------------------------------------------------------------------------
     `corporatiebezit` stond bij de typen die §30 NIET noemt, terwijl hij
     entiteit 'portefeuille' draagt, langs dezelfde objectlijsteis komt en door
     dezelfde portefeuillemodule wordt gerenderd. Zonder deze poort is dat
     opnieuw te doen met één regel in VASTGOEDTYPEN, en dan belooft het
     commentaar bij BLADREGEL_ZONDER_GETAL iets anders dan de tabel doet.

     DE POORT MOET RAKEN. Zonder de onderste regel zou hij groen staan op een
     lege verzameling, en dan meet hij niets. */
  test('elk type met entiteit portefeuille staat in de groep ZONDER getal', () => {
    const portefeuilletypen = Object.entries(VASTGOEDTYPEN)
      .filter(([, d]) => d.entiteit === 'portefeuille').map(([t]) => t);
    for (const t of portefeuilletypen) {
      assert.ok(BLADREGEL_ZONDER_GETAL[t],
        `'${t}' draagt entiteit 'portefeuille' en is dus een portefeuillerapportage, maar staat `
        + 'niet in BLADREGEL_ZONDER_GETAL; §30 zegt over die rapportage "dynamisch"');
      assert.equal(BLADREGEL_ZONDER_GETAL[t], 'dynamisch', t);
    }
    assert.ok(portefeuilletypen.length >= 2,
      `deze poort raakt ${portefeuilletypen.length} typen; bij minder dan twee meet hij niets`);
  });

  test('BLADREGEL_ZONDER_GETAL is een witte lijst', () => {
    assert.equal(BLADREGEL_ZONDER_GETAL.constructor, undefined);
    assert.equal(BLADREGEL_ZONDER_GETAL.__proto__, undefined);
    assert.equal(BLADREGEL_ZONDER_GETAL.toString, undefined);
  });
});

/* ==========================================================================
   DEEL 2 · de uitkomst onderscheidt de drie groepen
   ========================================================================== */
describe('binnenBladgrens zegt WELKE van de drie gevallen het is', () => {
  test('een type met een getal draagt MET_GETAL en wordt echt getoetst', () => {
    const r = binnenBladgrens('bedrijfspand', 8);
    assert.equal(r.paragraaf30, PARAGRAAF30.MET_GETAL);
    assert.equal(r.stand, BLADSTAND.BINNEN);
    assert.deepEqual({ ...r.grens }, { min: 6, max: 9 });
  });

  test('een type dat §30 ZONDER getal noemt, citeert §30 en verzint geen band', () => {
    for (const [type, woorden] of [['vve', 'compact en contextafhankelijk'], ['portefeuille', 'dynamisch']]) {
      const r = binnenBladgrens(type, 11);
      assert.equal(r.paragraaf30, PARAGRAAF30.ZONDER_GETAL, type);
      assert.equal(r.stand, BLADSTAND.NIET_GETOETST, type);
      assert.equal(r.grens, null, type);
      assert.equal(r.blokkerend, false, type);
      assert.ok(r.waarom.includes(woorden), `'${type}' citeert §30 niet: ${r.waarom}`);
      assert.match(r.waarom, /§30/, type);
      /* En de melding mag NIET meer zeggen dat §30 dit type niet noemt. Dat was
         de onjuiste bewering. */
      assert.equal(/noemt geen paginabereik/.test(r.waarom), false,
        `'${type}' zegt nog dat §30 geen bereik noemt: ${r.waarom}`);
    }
  });

  test('een type dat §30 ZONDER getal noemt onder een tweede naam, citeert §30 ook', () => {
    const r = binnenBladgrens('corporatiebezit', 11);
    assert.equal(r.paragraaf30, PARAGRAAF30.ZONDER_GETAL);
    assert.equal(r.stand, BLADSTAND.NIET_GETOETST);
    assert.equal(r.grens, null);
    assert.ok(r.waarom.includes('dynamisch'), r.waarom);
  });

  /* ==========================================================================
     OMGEDRAAID OP 5 DECEMBER 2026 — EN DIT IS DE TOETS DIE DE REPARATIE
     TEGENHIELD
     --------------------------------------------------------------------------
     Hij eiste NIET_GENOEMD voor zes pandtypen, en daarmee legde hij vast dat
     zeven van de twaalf commerciële voorbeelden tegen geen enkele band werden
     gelegd. De redenering die deze toets voor `corporatiebezit` wél al volgde
     — "§30 noemt rapportagesoorten, geen sleutels uit deze tabel" — geldt
     woordelijk voor deze zes. Zie `BLADSOORT` in contracten.mjs.

     DE DRIE GROEPEN VAN §30 BLIJVEN DRIE. Wat verandert is in welke groep deze
     zes vallen: MET_GETAL via de soort, in plaats van NIET_GENOEMD.
     ====================================================================== */
  test('vijf pandtypen vallen onder "Bedrijfspand" van §30 en worden echt getoetst', () => {
    for (const type of ['kantoorpand', 'winkelcentrum', 'industrie', 'logistiek', 'supermarkt']) {
      assert.ok(VASTGOEDTYPEN[type], `'${type}' is geen vastgoedtype`);
      assert.equal(VASTGOEDTYPEN[type].entiteit, 'pand', `'${type}' is geen pandtype`);
      const r = binnenBladgrens(type, 11);
      assert.equal(r.paragraaf30, PARAGRAAF30.MET_GETAL, type);
      assert.equal(r.stand, BLADSTAND.BOVEN_STREEF, type);
      assert.deepEqual({ ...r.grens }, { min: 6, max: 9 }, type);
      assert.match(r.waarom, /§30/, type);
      /* DE SOORT STAAT IN DE MELDING. Zonder dat zoekt een lezer "kantoorpand"
         in §30 en vindt het woord daar niet. */
      assert.match(r.waarom, /bedrijfspand/, type);
    }
  });

  test('een bedrijventerrein is een gebiedsrapportage en krijgt die band', () => {
    const r = binnenBladgrens('bedrijventerrein', 11);
    assert.equal(VASTGOEDTYPEN.bedrijventerrein.entiteit, 'gebied');
    assert.equal(r.paragraaf30, PARAGRAAF30.MET_GETAL);
    assert.deepEqual({ ...r.grens }, { min: 5, max: 8 });
    assert.match(r.waarom, /gebied/);
  });

  test('elk pandtype valt onder een soort die §30 noemt', () => {
    /* DE POORT DIE ONTBRAK. Zonder deze test valt een vijftiende pandtype
       stil terug op NIET_GENOEMD en wordt het nooit tegen een band gelegd —
       precies het gat dat hierboven is gedicht. */
    const zonder = Object.entries(VASTGOEDTYPEN)
      .filter(([, v]) => v.entiteit === 'pand')
      .map(([s]) => s)
      .filter((s) => binnenBladgrens(s, 11).paragraaf30 === PARAGRAAF30.NIET_GENOEMD);
    assert.deepEqual(zonder, [], 'deze pandtypen vallen onder geen enkele soort van §30');
  });

  test('een geërfde sleutel is geen van de drie gevallen en wordt niet getoetst', () => {
    for (const sleutel of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
      const r = binnenBladgrens(sleutel, 11);
      assert.equal(r.paragraaf30, PARAGRAAF30.NIET_GENOEMD, sleutel);
      assert.equal(r.stand, BLADSTAND.NIET_GETOETST, sleutel);
      assert.equal(r.grens, null, sleutel);
    }
  });

  test('een ontbrekend of onmogelijk bladaantal gaat vóór de groepsvraag', () => {
    /* Zonder bladaantal is er niets gemeten, en dan is de groep van het type
       niet het antwoord dat de lezer nodig heeft. */
    for (const n of [0, -1, 1.5, NaN, null, undefined]) {
      const r = binnenBladgrens('portefeuille', n);
      assert.equal(r.stand, BLADSTAND.NIET_GETOETST, `bij ${JSON.stringify(n)}`);
      assert.equal(r.inhoud, null, `bij ${JSON.stringify(n)}`);
    }
    const leeg = binnenBladgrens('', 8);
    assert.equal(leeg.stand, BLADSTAND.NIET_GETOETST);
  });

  test('de vier standen zijn onveranderd; er is geen vijfde stand bijgekomen', () => {
    /* §5: geen bestaande afspraak omgooien om een eis eenvoudiger te halen.
       Het onderscheid zit in een EIGEN veld en niet in de standenlijst, want
       die wordt elders tegen precies vier namen gelegd. */
    assert.deepEqual(Object.keys(BLADSTAND).sort(),
      ['BINNEN', 'BOVEN_STREEF', 'NIET_GETOETST', 'ONDER_STREEF']);
  });
});

/* ==========================================================================
   DEEL 3 · "dynamisch" als REGEL en niet als afwezigheid van een regel
   --------------------------------------------------------------------------
   Dit is de kern van het gat. §30 zegt over een portefeuillerapportage één
   woord: "dynamisch". Dat woord geeft geen getal, dus er valt geen band te
   toetsen — maar het sluit wel iets UIT: een portefeuillerapportage die voor
   één object even lang is als voor veertig, is niet dynamisch. Die uitspraak
   is te meten zonder één pagina-aantal te verzinnen.
   ========================================================================== */
describe('dynamischeBladregel meet of de lengte met de omvang meebeweegt', () => {
  test('een lengte die meebeweegt, haalt de regel', () => {
    const r = dynamischeBladregel([{ omvang: 1, bladen: 7 }, { omvang: 40, bladen: 19 }]);
    assert.equal(r.ok, true, r.waarom);
    assert.match(r.waarom, /7/);
    assert.match(r.waarom, /19/);
  });

  test('een lengte die NIET meebeweegt, haalt de regel niet', () => {
    const r = dynamischeBladregel([{ omvang: 1, bladen: 11 }, { omvang: 40, bladen: 11 }]);
    assert.equal(r.ok, false);
    assert.match(r.waarom, /dynamisch/);
    assert.match(r.waarom, /11/);
    /* En de regel MELDT; zij blokkeert niet. §30 verbiedt in dezelfde
       paragraaf om voor een paginagetal informatie weg te halen, en dat geldt
       ook voor informatie TOEVOEGEN om een regel te halen. */
    assert.equal(r.blokkerend, false);
  });

  test('krimpen mag ook — dynamisch zegt niets over de richting', () => {
    const r = dynamischeBladregel([{ omvang: 1, bladen: 12 }, { omvang: 40, bladen: 9 }]);
    assert.equal(r.ok, true, r.waarom);
  });

  test('minder dan twee verschillende omvangen meet niets, en zegt dat', () => {
    for (const metingen of [[], [{ omvang: 3, bladen: 9 }],
      [{ omvang: 3, bladen: 9 }, { omvang: 3, bladen: 11 }]]) {
      const r = dynamischeBladregel(metingen);
      assert.equal(r.ok, true, JSON.stringify(metingen));
      assert.equal(r.gemeten, false, JSON.stringify(metingen));
      assert.match(r.waarom, /twee verschillende omvangen|niet gemeten/, JSON.stringify(metingen));
    }
  });

  test('een meting zonder bruikbaar getal is GEEN meting en geen stille nul', () => {
    /* `omvang: 0` en `bladen: 0` zijn waarheidsonwaar en zouden als
       "ontbreekt" kunnen lezen; `NaN` glipt door elke vergelijking. Alle drie
       horen eruit te vallen in plaats van de uitkomst te bepalen. */
    for (const slecht of [
      [{ omvang: 0, bladen: 9 }, { omvang: 40, bladen: 9 }],
      [{ omvang: 1, bladen: 0 }, { omvang: 40, bladen: 0 }],
      [{ omvang: 1, bladen: NaN }, { omvang: 40, bladen: NaN }],
      [{ omvang: null, bladen: null }, { omvang: undefined, bladen: undefined }],
      [null, undefined, 'nee'],
    ]) {
      const r = dynamischeBladregel(slecht);
      assert.equal(r.gemeten, false, JSON.stringify(slecht));
      assert.equal(r.ok, true, JSON.stringify(slecht));
    }
  });

  test('de regel noemt de omvangen die zij heeft gebruikt', () => {
    const r = dynamischeBladregel([
      { omvang: 1, bladen: 11 }, { omvang: 3, bladen: 11 }, { omvang: 40, bladen: 11 },
    ]);
    assert.deepEqual(r.omvangen, [1, 3, 40]);
    assert.deepEqual(r.bladen, [11]);
    assert.equal(r.gemeten, true);
    assert.equal(r.ok, false);
  });
});
