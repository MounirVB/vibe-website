/* ============================================================================
   HET BEHEERSCHERM — toetsen
   ----------------------------------------------------------------------------
   Twee soorten: de poort (komt er zonder sleutel werkelijk niets uit?) en de
   integratiestaat (klopt wat het scherm over de bronnen beweert?).

   De poorttoetsen zijn de belangrijkste. Dit scherm toont bedrijfsvoering, en
   een beheerscherm dat per ongeluk open staat is niet een klein lek maar een
   volledig beeld van de keten voor wie het pad raadt.
   ========================================================================== */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  sleutelKlopt, sleutelUitOmgeving, MINIMALE_SLEUTEL, maakBeheerRoutes,
} from '../rapport/beheer.js';
import {
  laad, bewaar, werkBijUitFeiten, noteer, FEITSLEUTELS, padVoor,
} from '../rapport/integratiestaat.js';
import {
  BRONREGISTER, bronsleutels, statusVan, beginstaat, DOEL,
} from '../../scripts/rapport/integratiebeheer.mjs';
/* `RECHTEN` woont in bronnen.mjs en niet in integratiebeheer.mjs — die kop
   zegt het zelf: "Geen rechten. RECHTEN in bronnen.mjs is de enige plek." */
import { RECHTEN } from '../../scripts/rapport/bronnen.mjs';
import { STATUS as BRONSTATUS } from '../../scripts/rapport/bronnen.mjs';

let werkmap;
before(() => { werkmap = mkdtempSync(join(tmpdir(), 'vibe-beheertest-')); });
after(() => { try { rmSync(werkmap, { recursive: true, force: true }); } catch { /* laat staan */ } });

/* ========================================================================== */
describe('de beheersleutel', () => {
  test('een te korte sleutel telt als GEEN sleutel', () => {
    assert.equal(sleutelUitOmgeving({ RAPPORT_BEHEER_SLEUTEL: 'kort' }), null);
    assert.equal(sleutelUitOmgeving({ RAPPORT_BEHEER_SLEUTEL: 'x'.repeat(MINIMALE_SLEUTEL - 1) }), null);
    assert.equal(sleutelUitOmgeving({ RAPPORT_BEHEER_SLEUTEL: 'x'.repeat(MINIMALE_SLEUTEL) }), 'x'.repeat(MINIMALE_SLEUTEL));
  });

  test('er is GEEN terugval op een ingebakken sleutel', () => {
    assert.equal(sleutelUitOmgeving({}), null);
    assert.equal(sleutelUitOmgeving({ RAPPORT_BEHEER_SLEUTEL: '' }), null);
    assert.equal(sleutelUitOmgeving({ RAPPORT_BEHEER_SLEUTEL: undefined }), null);
  });

  test('de vergelijking valt niet om op een ander type of een andere lengte', () => {
    const goed = 'x'.repeat(40);
    assert.equal(sleutelKlopt(goed, goed), true);
    assert.equal(sleutelKlopt(`${goed}x`, goed), false);
    assert.equal(sleutelKlopt(goed.slice(0, -1), goed), false);
    assert.equal(sleutelKlopt(null, goed), false);
    assert.equal(sleutelKlopt(undefined, goed), false);
    assert.equal(sleutelKlopt({}, goed), false);
    assert.equal(sleutelKlopt(goed, null), false);
  });

  test('een bijna goede sleutel wordt afgewezen', () => {
    const goed = `${'a'.repeat(39)}b`;
    const bijna = `${'a'.repeat(39)}c`;
    assert.equal(sleutelKlopt(bijna, goed), false);
  });
});

/* ========================================================================== */
describe('de poort voor de beheerroutes', () => {
  /* Een minimale nabootsing van express: genoeg om de middleware te draaien
     zonder een server te starten. */
  function draai(routes, { kop = {}, pad = '/overzicht' } = {}) {
    const lagen = routes.stack.filter((l) => !l.route);
    const req = { method: 'GET', url: pad, get: (n) => kop[n.toLowerCase()] || '' };
    let uitkomst = null;
    const res = {
      _kop: {},
      setHeader(n, v) { this._kop[n.toLowerCase()] = v; },
      status(c) { this._status = c; return this; },
      json(b) { uitkomst = { status: this._status || 200, body: b, kop: this._kop }; return this; },
    };
    let door = false;
    for (const laag of lagen) {
      door = false;
      laag.handle(req, res, () => { door = true; });
      if (!door) break;
    }
    return { uitkomst, door, res };
  }

  test('zonder sleutel in de omgeving is elke route 503 met de reden', () => {
    const r = maakBeheerRoutes({ sleutel: null });
    const { uitkomst } = draai(r);
    assert.equal(uitkomst.status, 503);
    assert.match(uitkomst.body.waarom, /RAPPORT_BEHEER_SLEUTEL/);
    assert.equal(uitkomst.body.ok, false);
  });

  test('503 en niet 401: er is niets mis met het verzoek maar met de server', () => {
    const { uitkomst } = draai(maakBeheerRoutes({ sleutel: null }), {
      kop: { authorization: `Bearer ${'x'.repeat(40)}` },
    });
    assert.equal(uitkomst.status, 503, 'met een geldige sleutel in de kop blijft het 503 zolang de server er geen kent');
  });

  test('met sleutel maar zonder kop is het 401', () => {
    const { uitkomst } = draai(maakBeheerRoutes({ sleutel: 'x'.repeat(40) }));
    assert.equal(uitkomst.status, 401);
  });

  test('een verkeerde sleutel is 401 en verraadt niets over de goede', () => {
    const { uitkomst } = draai(maakBeheerRoutes({ sleutel: 'x'.repeat(40) }), {
      kop: { authorization: `Bearer ${'y'.repeat(40)}` },
    });
    assert.equal(uitkomst.status, 401);
    assert.equal(uitkomst.body.waarom, 'geen geldige beheersleutel');
    assert.ok(!JSON.stringify(uitkomst.body).includes('x'.repeat(10)));
  });

  test('de juiste sleutel komt erdoor, via Bearer én via de eigen kop', () => {
    const s = 'x'.repeat(40);
    for (const kop of [{ authorization: `Bearer ${s}` }, { 'x-beheer-sleutel': s }]) {
      const { door, res } = draai(maakBeheerRoutes({ sleutel: s }), { kop });
      assert.equal(door, true);
      assert.equal(res._kop['cache-control'], 'no-store');
      assert.match(res._kop['x-robots-tag'], /noindex/);
    }
  });
});

/* ========================================================================== */
describe('de integratiestaat', () => {
  const feit = (status, extra = {}) => ({ status, waarde: {}, ...extra });

  test('elke sleutel in FEITSLEUTELS wijst naar een bestaande bron', () => {
    const bekend = new Set(bronsleutels());
    for (const [feitsleutel, bron] of Object.entries(FEITSLEUTELS)) {
      assert.ok(bekend.has(bron), `${feitsleutel} wijst naar '${bron}', en die staat niet in het register`);
    }
  });

  test('een GEMETEN bron wordt ACTIEF, en dat overleeft een herstart', () => {
    const map = join(werkmap, 'staat1');
    mkdirSync(map, { recursive: true });
    const staat = beginstaat();
    werkBijUitFeiten(staat, { dak: feit(BRONSTATUS.GEMETEN) }, { nu: Date.now(), dataversie: 'dv1-test' });
    bewaar(staat, map);
    const opnieuw = laad(map);
    assert.equal(statusVan('drie_d_bag', opnieuw), 'ACTIEF');
  });

  test('ONBEKEND en GEWEIGERD zijn GEEN storing', () => {
    const staat = beginstaat();
    werkBijUitFeiten(staat, {
      dak: feit(BRONSTATUS.ONBEKEND),
      opbrengst: feit(BRONSTATUS.GEWEIGERD),
    }, { nu: Date.now(), dataversie: 'dv1-test' });
    /* `beginstaat()` zet `laatste_fout` op null; de toets is dus dat het null
       BLIJFT en niet dat de sleutel ontbreekt. */
    assert.equal(staat.drie_d_bag.laatste_fout, null, 'ONBEKEND mag geen fout vastleggen');
    assert.equal(staat.pvgis.laatste_fout, null, 'GEWEIGERD mag geen fout vastleggen');
    assert.equal(staat.drie_d_bag.laatste_ok, null, 'ONBEKEND is ook geen geslaagde synchronisatie');
  });

  test('een FOUT wordt vastgelegd met de reden, als TIJDELIJK', () => {
    const staat = beginstaat();
    werkBijUitFeiten(staat, { dak: feit(BRONSTATUS.FOUT, { waarom: 'HTTP 503' }) }, { nu: Date.now(), dataversie: 'dv1-test' });
    assert.match(staat.drie_d_bag.laatste_fout.waarom, /503/);
    assert.equal(staat.drie_d_bag.laatste_fout.soort, 'TIJDELIJK');
    assert.equal(statusVan('drie_d_bag', staat), 'TIJDELIJK_ONBEREIKBAAR');
  });

  test('een 401 of 403 is PERMANENT en geen tijdelijke storing', () => {
    /* Het verschil is niet cosmetisch: TIJDELIJK_ONBEREIKBAAR nodigt uit tot
       wachten, FOUT tot handelen. Een verlopen sleutel herstelt zich niet
       vanzelf. */
    for (const tekst of ['HTTP 401 ongeldige sleutel', 'HTTP 403 geen toegang', 'HTTP 404 niet gevonden']) {
      const staat = beginstaat();
      werkBijUitFeiten(staat, { dak: feit(BRONSTATUS.FOUT, { waarom: tekst }) }, { nu: Date.now(), dataversie: 'dv1-test' });
      assert.equal(staat.drie_d_bag.laatste_fout.soort, 'PERMANENT', tekst);
      assert.equal(statusVan('drie_d_bag', staat), 'FOUT', tekst);
    }
  });

  test('een geslaagde synchronisatie NA een fout maakt de bron weer ACTIEF', () => {
    const staat = beginstaat();
    werkBijUitFeiten(staat, { dak: feit(BRONSTATUS.FOUT, { waarom: 'HTTP 503' }) }, { nu: 1000, dataversie: 'dv1-a' });
    assert.equal(statusVan('drie_d_bag', staat, { nu: 2000 }), 'TIJDELIJK_ONBEREIKBAAR');
    werkBijUitFeiten(staat, { dak: feit(BRONSTATUS.GEMETEN) }, { nu: 2000, dataversie: 'dv1-b' });
    assert.equal(statusVan('drie_d_bag', staat, { nu: 2001 }), 'ACTIEF');
  });

  test('een gebiedsrapportage raakt de 3DBAG NIET', () => {
    const staat = beginstaat();
    const geraakt = werkBijUitFeiten(staat, {
      netbeheerder: feit(BRONSTATUS.GEMETEN),
      gemeenteNaamGelicentieerd: true,
    }, { nu: Date.now(), dataversie: 'dv1-test' });
    assert.ok(!geraakt.some((g) => g.bron === 'drie_d_bag'));
    assert.ok(geraakt.some((g) => g.bron === 'bestuurlijke_gebieden'));
  });

  test('een bron die uit het register is gehaald, komt niet via een oud bestand terug', () => {
    const map = join(werkmap, 'staat2');
    mkdirSync(map, { recursive: true });
    writeFileSync(padVoor(map), JSON.stringify({
      drie_d_bag: { laatste_ok: Date.now() },
      bron_die_niet_bestaat: { laatste_ok: Date.now() },
    }));
    const staat = laad(map);
    assert.ok(staat.drie_d_bag);
    assert.equal(staat.bron_die_niet_bestaat, undefined);
  });

  test('een kapot staatsbestand levert een koude start en geen uitzondering', () => {
    const map = join(werkmap, 'staat3');
    mkdirSync(map, { recursive: true });
    writeFileSync(padVoor(map), '{dit is geen json');
    const staat = laad(map);
    assert.equal(typeof staat, 'object');
    assert.equal(statusVan('drie_d_bag', staat), 'GECONFIGUREERD');
  });

  test('zonder dataversie wordt er NIETS vastgelegd, en dat gaat niet stil', () => {
    /* `meldGeslaagd()` gooit zonder dataversie — zonder inhoudshash is niet
       vast te stellen of een bron iets anders teruggaf. `noteer()` vangt dat
       af zodat een rapportage er niet op omvalt, maar het moet wel GEMELD
       worden: anders blijft het hele scherm stil op oude standen staan. */
    const meldingen = [];
    const staat = beginstaat();
    assert.throws(() => werkBijUitFeiten(staat, { dak: feit(BRONSTATUS.GEMETEN) }, { nu: Date.now() }),
      /dataversie/);
    noteer({ dak: feit(BRONSTATUS.GEMETEN) }, {
      wortel: join(werkmap, 'staat4'), log: (b) => meldingen.push(b),
    });
    assert.equal(meldingen.length, 1, 'een mislukte staatsbijwerking hoort gemeld te worden');
    assert.match(meldingen[0], /integratiestaat/i);
  });

  test('noteer() laat een rapportage NOOIT omvallen', () => {
    /* Een onbeschrijfbaar pad. De rapportage is het product; de staat is
       bedrijfsinformatie en mag hem niet meeslepen. */
    assert.doesNotThrow(() => noteer({ dak: feit(BRONSTATUS.GEMETEN) }, { wortel: '/bestaat/niet/en/mag/niet' }));
  });

  test('de subsidiebron telt pas mee als de module GEREED is', () => {
    const staat = beginstaat();
    werkBijUitFeiten(staat, {}, { dataversie: 'dv1-test', rapport: { modules: [{ sleutel: 'subsidies', status: 'LEEG' }] } });
    assert.equal(staat.rvo_subsidies.laatste_ok, null);
    werkBijUitFeiten(staat, {}, { dataversie: 'dv1-test', rapport: { modules: [{ sleutel: 'subsidies', status: 'GEREED' }] } });
    assert.ok(staat.rvo_subsidies?.laatste_ok);
  });

  /* ════════════════════════════════════════════════════════════════════════
     DEZE TOETS NOEMDE IBIS BIJ NAAM, EN DAARDOOR HIELD ZIJ EEN REPARATIE TEGEN
     ------------------------------------------------------------------------
     Hier stond `assert.notEqual(BRONREGISTER.ibis.levert_uit_bestand, true)`
     met als grond: "IBIS ligt óók in de repository maar wordt door geen module
     gelezen." Dat was waar tot 8 december 2026 en is het sindsdien niet meer:
     `BRONREGISTER.ibis` voedt module `terrein`, en de toets viel — niet op een
     fout, maar op het verdwijnen van de toestand die zij als voorbeeld had
     gekozen.

     WAT ZIJ BEDOELDE, MEET ZIJ NU RECHTSTREEKS: een bron die GEEN module voedt
     hoort op NIET_GECONFIGUREERD te blijven, want een scherm dat "ingericht"
     zegt over een bron die niets doet, stuurt de beheerder naar de verkeerde
     regel. Het VOORBEELD komt uit het register zelf, dus kan de volgende
     reparatie deze toets niet meer breken — zij verschuift mee.
     ══════════════════════════════════════════════════════════════════════ */
  test('alleen een bron die werkelijk levert kan uit NIET_GECONFIGUREERD komen', () => {
    assert.equal(BRONREGISTER.bestuurlijke_gebieden.levert_uit_bestand, true);

    const levert = (b) => Boolean(b.adapter) || b.levert_uit_bestand === true;
    /* DRIE GRENDELS KOMEN IN `statusVan()` VÓÓR DE LEVERINGSVRAAG, en een bron
       die daar al blijft hangen zegt niets over deze poort. Gemeten: `gsc`
       draagt `secretnaam: RAPPORT_GSC_SLEUTEL` en levert WACHT_OP_SLEUTEL —
       een juiste uitkomst, en niet de uitkomst die hier wordt getoetst. */
    /* DE VOORWAARDEN ZIJN LETTERLIJK DIE VAN `statusVan()`, inclusief hun
       WAARHEIDSVORM: `licentie_onbevestigd` draagt daar een REDEN als tekst en
       geen `true`, en een vergelijking met `=== true` laat zo'n bron dus door.
       Gemeten: `verrijkte_bag_utiliteit` draagt "license_id =
       owms/terms/licentieonbekend, authority TNO" en levert WACHT_OP_LICENTIE. */
    const rechtGeweigerd = (s, b) => b.doel === DOEL.KLANTRAPPORT
      && RECHTEN[s] && RECHTEN[s].klantrapport === false;
    const eerdereGrendel = (s, b) => Boolean(b.vaste_status) || Boolean(b.secretnaam)
      || Boolean(b.licentie_onbevestigd) || rechtGeweigerd(s, b);
    const zonderLevering = Object.entries(BRONREGISTER)
      .filter(([s, b]) => !levert(b) && !eerdereGrendel(s, b));
    assert.ok(zonderLevering.length > 0,
      'zonder één bron zonder levering toetst deze poort niets; kies dan een ander voorbeeld '
      + 'in plaats van deze regel weg te halen');

    for (const [sleutel] of zonderLevering) {
      const staat = beginstaat();
      staat[sleutel] = { laatste_ok: Date.now() };
      assert.equal(statusVan(sleutel, staat, { omgeving: {} }), 'NIET_GECONFIGUREERD',
        `${sleutel} levert niets en hoort dus NIET_GECONFIGUREERD te blijven, ook met een laatste_ok`);
    }

    /* EN DE KEERZIJDE, want zonder haar zou de hele toets ook groen blijven
       wanneer `statusVan()` iedereen NIET_GECONFIGUREERD noemt: een bron die
       WEL levert moet er juist uit kunnen komen. */
    const metLevering = Object.entries(BRONREGISTER)
      .filter(([s, b]) => levert(b) && !eerdereGrendel(s, b));
    assert.ok(metLevering.length > 0);
    for (const [sleutel] of metLevering) {
      assert.notEqual(statusVan(sleutel, {}, { omgeving: {} }), 'NIET_GECONFIGUREERD',
        `${sleutel} levert wel, en hoort dus niet als niet-ingericht te lezen`);
    }

    /* IBIS STAAT HIER NOG, maar als de GEMETEN kant van de streep en niet als
       een vastgepinde toestand: hij levert sinds 8 december 2026 module
       `terrein` uit een bestand in de repository. */
    assert.equal(BRONREGISTER.ibis.levert_uit_bestand, true);
    assert.deepEqual(Object.keys(BRONREGISTER.ibis.modules), ['terrein']);
  });
});

/* ==========================================================================
   WAT DE MUTATIEPROEF NIET VING
   --------------------------------------------------------------------------
   scripts/mutatieproef.mjs brak deze regels met opzet en de suite bleef
   groen. Elke toets hieronder sluit precies één van die gaten.
   ========================================================================== */
describe('gaten die de mutatieproef vond', () => {
  test('K19 · de sleutelvergelijking gebruikt timingSafeEqual, en geen ===', async () => {
    /* Een FUNCTIONELE toets kan dit niet vangen: `a === b` en
       `timingSafeEqual(a,b)` geven hetzelfde antwoord, alleen niet in
       dezelfde tijd. Daarom toetsen wij de CODE. Dat is geen armoede maar de
       enige manier: het verschil zit in iets wat de uitkomst niet laat zien.

       `a === b` stopt bij het eerste afwijkende teken. Bij een sleutel van 48
       tekens is dat het verschil tussen 48 x 64 pogingen en 64^48. */
    const { readFileSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const { dirname, join } = await import('node:path');
    const hier = dirname(fileURLToPath(import.meta.url));
    const bron = readFileSync(join(hier, '..', 'rapport', 'beheer.js'), 'utf8');
    const fn = bron.slice(bron.indexOf('export function sleutelKlopt'), bron.indexOf('function leesSleutel'));
    assert.match(fn, /timingSafeEqual\(/, 'sleutelKlopt gebruikt geen timingSafeEqual');
    assert.ok(!/\bgegeven\s*===\s*verwacht\b/.test(fn),
      'sleutelKlopt vergelijkt de sleutels met === en lekt daarmee hoeveel tekens klopten');
  });
});
