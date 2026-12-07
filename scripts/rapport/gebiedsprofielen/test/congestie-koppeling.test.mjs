/* ============================================================================
   TOETS — DE CONGESTIEKOPPELING IN HET GEBIEDSPROFIEL (DATA-04 / §16-10)
   ----------------------------------------------------------------------------
   HET BEWIJSVELD VAN DATA-04 NOEMDE ÉÉN OPENSTAAND PUNT DAT ZELF UITVOERBAAR
   WAS: "congestie staat in de profielen nog niet". GEMETEN OP 5 DECEMBER 2026
   was dat op twee plekken waar, en geen van de twee was de plek die het
   bewijsveld suggereerde:

     1. `voorRapportage()` — de projectie die de KLANTRAPPORTAGE voedt — las
        `profiel.kenmerken` helemaal niet. `voorSeo()` en `voorAuthority()`
        deden dat wél. Een met `metKenmerken()` verrijkt profiel verloor dus
        al zijn acht §16-kenmerken precies op de enige plek waar de
        congestiestand mag staan: `RECHTEN.capaciteitskaart` draagt
        `klantrapport: true` en `publiek: false`;
     2. er was geen productieingang die een profiel MET zijn kenmerken las.
        `lees()` uit opslag.mjs had buiten de toetsen twee aanroepers —
        scripts/rapport/engine.mjs en scripts/seo/pseo/entiteiten.mjs — en
        beide kregen het bestand zoals het op schijf staat, dus zonder
        kenmerken. De afleiding bestond, was getoetst, en werd door geen
        productielezer gebruikt.

   DEZE TOETS MEET DE KOPPELING EN NIET DE OMGEVING. Dat onderscheid is deze
   week twaalf keer de oorzaak geweest: de capaciteitsvoorraad staat in
   `.sync/`, die map is genegeerd, en in een verse werkboom is zij AFWEZIG. Een
   toets die hem veronderstelt, is rood op elke verse checkout; een toets die
   zijn afwezigheid als uitkomst vastlegt, houdt de reparatie tegen. Daarom
   wordt hier BEIDE kanten gemeten:

     ZONDER VOORRAAD  de congestiestand ontbreekt MET de reden, en met
                      `register_niet_gelezen: true` — niet als "geen congestie"
     MET VOORRAAD     de stand staat in de rapportageprojectie, per
                      voedingsgebied en per richting

   De voorraad wordt in deze toets GEBOUWD uit de meegecommitte brondatarijen
   (scripts/rapport/capaciteit/test/data/*.fixture.csv), in een wegwerpmap. Er
   gaat geen enkel verzoek naar buiten; gemeten op 5 december 2026 gaven alle
   vier de kanalen van die bron HTTP 401.
   ========================================================================== */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

import * as PROFIEL from '../profiel.mjs';
import * as REG from '../kenmerkregisters.mjs';
import { meetScope16, toetsScope16 } from '../scope16.mjs';
import { RECHTEN } from '../../bronnen.mjs';
import { GELDT_NIET_VOOR, toetsGeenAansluituitspraak } from '../../capaciteit/model.mjs';
import { bestandenUitRijen } from '../../capaciteit/index.mjs';
import { _vergeetVoorraad } from '../../capaciteit/voorraad.mjs';
import { rijenVan, PC6, TENNET, PROJECTEN, JAREN } from '../../capaciteit/test/hulp.mjs';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const PROFIELMAP = join(WORTEL, 'data', 'gebiedsprofielen');
const profielVan = (bestand) => JSON.parse(
  readFileSync(join(PROFIELMAP, 'gemeente', bestand), 'utf8'),
);

/* De twee ingangen die deze ronde heeft gebouwd, via de naamruimte zodat een
   ontbrekende export de TOETS laat omvallen en niet het bestand. */
const leesVerrijkt = (...a) => {
  assert.equal(typeof REG.leesVerrijkt, 'function',
    'kenmerkregisters.mjs kent geen leesVerrijkt(): er is geen productieingang die een profiel '
    + 'MET zijn §16-kenmerken leest, dus elke productielezer krijgt een profiel zonder '
    + 'congestiestand');
  return REG.leesVerrijkt(...a);
};

let WERKMAP = null;

before(() => {
  WERKMAP = mkdtempSync(join(tmpdir(), 'cap-koppeling-'));
  const bestanden = bestandenUitRijen({
    pc6: rijenVan(PC6), tennet: rijenVan(TENNET),
    projecten: rijenVan(PROJECTEN), jaren: rijenVan(JAREN),
    bronversie: 'fixture-2026-11-30',
  });
  const pad = join(WERKMAP, 'capaciteit', 'voorraad.json');
  mkdirSync(dirname(pad), { recursive: true });
  writeFileSync(pad, JSON.stringify({
    _wat: 'MEETVOORRAAD uit de meegecommitte brondatarijen; geen landelijke voorraad.',
    bronversie: bestanden.bronversie,
    gemeten_op: '2026-11-30',
    fouten: [],
    niet_opgehaald: bestanden.niet_opgehaald || [],
    bestanden: Object.fromEntries(
      Object.entries(bestanden)
        .filter(([, v]) => v && typeof v === 'object' && !Array.isArray(v) && 'status' in v)
        .map(([k, v]) => [k, v]),
    ),
  }));
  _vergeetVoorraad();
});

after(() => {
  if (WERKMAP) rmSync(WERKMAP, { recursive: true, force: true });
  _vergeetVoorraad();
});

/* ========================================================================== */
describe('de rapportageprojectie draagt de §16-kenmerken', () => {
  test('een NIET verrijkt profiel leest als NIET GELEZEN en niet als leeg', async () => {
    /* DRIETALLIG. `kenmerken: []` zonder meer zou lezen als "dit gebied heeft
       geen netbeheerder en geen congestie". */
    const r = PROFIEL.voorRapportage(profielVan('GM0202@2026.json'));
    assert.equal(r.status, 'GEMETEN');
    assert.deepEqual(r.waarde.kenmerken, []);
    assert.equal(r.waarde.kenmerken_gelezen, false);
    assert.match(r.waarde.kenmerken_waarom_leeg, /niet verrijkt/);
    assert.match(r.waarde.kenmerken_waarom_leeg, /GEEN gebied zonder/);
  });

  test('een verrijkt profiel levert zijn kenmerken in de rapportageprojectie', async () => {
    const r = await leesVerrijkt(
      { soort: 'gemeente', identificatie: 'GM0202', jaargang: 2026 },
      { wortel: PROFIELMAP, werkmap: WERKMAP },
    );
    assert.equal(r.ok, true, r.waarom);
    assert.equal(r.kenmerken_gelezen, true);
    const proj = PROFIEL.voorRapportage(r.profiel);
    assert.equal(proj.waarde.kenmerken_gelezen, true);
    assert.equal(proj.waarde.kenmerken_waarom_leeg, null);
    const nrs = proj.waarde.kenmerken.map((k) => k.veld16).sort((a, b) => a - b);
    assert.ok(nrs.includes(7), 'de sectorverdeling bereikt de rapportage niet');
    assert.ok(nrs.includes(9), 'de netbeheerder bereikt de rapportage niet');
    /* EN DE TELLINGEN STAAN ER NOG. Een projectie die kenmerken toevoegt en
       haar oude vorm verliest, is een regressie en geen uitbreiding. */
    assert.equal(typeof proj.waarde.panden_totaal, 'number');
    assert.ok(proj.waarde.gebied.uit_profiel);
  });

  test('EP-Online komt er NOOIT in, want klantrapport: false', async () => {
    const r = await leesVerrijkt(
      { soort: 'gemeente', identificatie: 'GM0202', jaargang: 2026 },
      { wortel: PROFIELMAP, werkmap: WERKMAP },
    );
    const proj = PROFIEL.voorRapportage(r.profiel);
    assert.ok(!proj.waarde.kenmerken.some((k) => k.veld16 === 8));
    /* Dit kenmerk is niet te VULLEN, dus het staat bij de niet-gemetene en
       niet bij de geweerde — en dat onderscheid moet blijven. */
    const niet = proj.waarde.kenmerken_niet_gemeten.map((x) => x.sleutel);
    assert.ok(niet.includes('energielabelverdeling'));
    assert.equal(RECHTEN.ep_online.klantrapport, false);
  });
});

/* ========================================================================== */
describe('de congestiestand: zonder voorraad en met voorraad', () => {
  test('ZONDER voorraad ontbreekt de stand MET de reden, drietallig', async () => {
    const r = await leesVerrijkt(
      { soort: 'gemeente', identificatie: 'GM0153', jaargang: 2026 },
      { wortel: PROFIELMAP, werkmap: join(WERKMAP, 'bestaat-niet') },
    );
    assert.equal(r.ok, true, r.waarom);
    const proj = PROFIEL.voorRapportage(r.profiel);
    assert.ok(!proj.waarde.kenmerken.some((k) => k.veld16 === 10),
      'er stond een congestiestand in terwijl er geen voorraad is');
    const vervallen = proj.waarde.kenmerken_niet_gemeten.find((x) => x.sleutel === 'netcongestie');
    assert.ok(vervallen, 'de ontbrekende congestiestand is niet gemeld');
    /* DE DERDE STAND, en zij is het hele punt: NIET GEMETEN is niet 'geen
       congestie' en ook niet 'dit gebied staat niet in de bron'. */
    assert.equal(vervallen.register_niet_gelezen, true);
    assert.match(vervallen.waarom, /capaciteitsvoorraad/);
    assert.match(vervallen.waarom, /GEEN gebied zonder congestie/);
    assert.ok(r.niet_gelezen.some((x) => x.register === 'capaciteitsvoorraad'));
  });

  test('MET voorraad staat de stand in de rapportageprojectie, per gebied', async () => {
    const r = await leesVerrijkt(
      { soort: 'gemeente', identificatie: 'GM0153', jaargang: 2026 },
      { wortel: PROFIELMAP, werkmap: WERKMAP },
    );
    assert.equal(r.ok, true, r.waarom);
    const proj = PROFIEL.voorRapportage(r.profiel);
    const k = proj.waarde.kenmerken.find((x) => x.veld16 === 10);
    assert.ok(k, 'de congestiestand bereikt de rapportageprojectie niet');
    assert.equal(k.sleutel, 'netcongestie');
    assert.equal(k.bron, 'Capaciteitskaart elektriciteitsnet, Netbeheer Nederland');
    assert.equal(k.geldt_voor, 'GEBIED');
    assert.deepEqual(k.geldt_niet_voor, GELDT_NIET_VOOR);

    const gebieden = k.waarde.voedingsgebieden;
    assert.ok(Array.isArray(gebieden) && gebieden.length > 0);
    for (const v of gebieden) {
      assert.ok(v.identificatie, 'een voedingsgebied zonder identificatie');
      assert.ok(Array.isArray(v.kleurcodes_afname));
      assert.ok(Array.isArray(v.kleurcodes_teruglevering));
    }
    /* DE TWEE RICHTINGEN BLIJVEN APART. Eén samengevoegde kleur is wat §17
       verbiedt, en daarom staat er geen gemeentekleur in. */
    assert.ok(!('kleur' in k.waarde));
    assert.ok(!('congestiekleur' in k.waarde));
  });

  test('een gemeente die MEER DAN ÉÉN gebied raakt, krijgt geen samenvatting', async () => {
    /* GEMETEN IN DE BRONDATARIJEN: Hof van Twente (1735) ligt over
       voedingsgebied GO (Coteq) en AMLU (Enexis), met verschillende
       kleurcodes. Eén kleur maken zou voor een van de twee onjuist zijn. */
    const r = await leesVerrijkt(
      { soort: 'gemeente', identificatie: 'GM1735', jaargang: 2026 },
      { wortel: PROFIELMAP, werkmap: WERKMAP },
    );
    const proj = PROFIEL.voorRapportage(r.profiel);
    const k = proj.waarde.kenmerken.find((x) => x.veld16 === 10);
    assert.ok(k);
    assert.equal(k.waarde.een_gebied, false);
    assert.ok(k.waarde.voedingsgebieden.length >= 2,
      `gemeten ${k.waarde.voedingsgebieden.length} voedingsgebied(en)`);
    assert.match(k.let_op, /er wordt er geen gekozen/);
  });

  test('een gemeente die de voorraad niet kent, is GEEN gebied en niet NIET GEMETEN', async () => {
    /* HET DERDE ANTWOORD, en het is door de CLI-route gevonden: met een
       voorraad die Arnhem niet dekt, is de voorraad WEL gelezen. Dat is iets
       anders dan geen voorraad hebben, en het vraagt een andere vervolgstap. */
    const r = await leesVerrijkt(
      { soort: 'gemeente', identificatie: 'GM0202', jaargang: 2026 },
      { wortel: PROFIELMAP, werkmap: WERKMAP },
    );
    const proj = PROFIEL.voorRapportage(r.profiel);
    assert.ok(!proj.waarde.kenmerken.some((x) => x.veld16 === 10));
    const vervallen = proj.waarde.kenmerken_niet_gemeten.find((x) => x.sleutel === 'netcongestie');
    assert.ok(vervallen);
    assert.equal(vervallen.register_niet_gelezen, false,
      'de voorraad is gelezen; dit gebied staat er alleen niet in');
  });

  test('de stand draagt geen verboden aansluituitspraak', async () => {
    const r = await leesVerrijkt(
      { soort: 'gemeente', identificatie: 'GM0153', jaargang: 2026 },
      { wortel: PROFIELMAP, werkmap: WERKMAP },
    );
    const proj = PROFIEL.voorRapportage(r.profiel);
    const grens = toetsGeenAansluituitspraak(proj.waarde, 'voorRapportage');
    assert.equal(grens.ok, true, JSON.stringify(grens.bevindingen));
  });
});

/* ========================================================================== */
describe('de §16-poort meet de koppeling en niet de omgeving', () => {
  test('zonder voorraad is §16-10 NIET GEMETEN en niet leeg', async () => {
    const p = profielVan('GM0153@2026.json');
    const { kenmerken } = await REG.kenmerkenUitRegisters('0153', { werkmap: join(WERKMAP, 'bestaat-niet') });
    const meting = meetScope16({ profielen: [p], kenmerken: [kenmerken] });
    const g10 = meting.groepen.find((g) => g.nr === 10);
    assert.equal(g10.gemeten, false, 'een niet-gelezen register leest als een gemeten nul');
    assert.equal(g10.niet_gelezen, 1);
    /* EN DIE STAND LEVERT S5 EN NIET S1. S5 is de enige niet-blokkerende code,
       want een ontbrekende werkkopie is een operationele toestand en geen gat
       in de §16-scope.

       DE POORTUITSLAG ZELF WORDT HIER NIET GEMETEN, en dat is met opzet: over
       ÉÉN gemeente vuurt zij S1 op de groepen 13 en 14, omdat deze gemeente
       geen bekendmaking heeft. Dat is een juiste bevinding over een steekproef
       van één en geen uitspraak over de koppeling. De poort over alle 342
       profielen draait in de CLI (`--scope16`) en is daar GOED. */
    const uit = toetsScope16(meting);
    assert.ok(uit.bevindingen.some((b) => b.code === 'S5' && b.groep === 10));
    assert.ok(!uit.bevindingen.some((b) => b.code === 'S1' && b.groep === 10),
      'een niet-gelezen register werd als een stil ontstaan gat gemeld');
  });

  test('MET voorraad is §16-10 gevuld, en levert geen enkele bevinding op groep 10', async () => {
    const p = profielVan('GM0153@2026.json');
    const { kenmerken } = await REG.kenmerkenUitRegisters('0153', { werkmap: WERKMAP });
    const meting = meetScope16({ profielen: [p], kenmerken: [kenmerken] });
    const g10 = meting.groepen.find((g) => g.nr === 10);
    assert.equal(g10.gemeten, true);
    assert.equal(g10.gevuld, 1, 'de congestiestand is met een voorraad nog niet gevuld');
    const uit = toetsScope16(meting);
    /* GEEN ENKELE CODE OP GROEP 10: niet S1 (leeg zonder reden), niet S2 (een
       gedicht gat dat nog als gat staat aangemeld) en niet S5 (niet gemeten).
       Dat is de enige uitslag die zegt dat deze groep gewoon klaar is. */
    assert.deepEqual(uit.bevindingen.filter((b) => b.groep === 10), []);
  });

  test('de koppeling verschuift de §16-dekking van zes naar acht groepen', async () => {
    /* DE METING DIE HET VERSLAG NOEMT, hier als toets zodat zij niet alleen in
       een verslag staat. Twee profielen volstaan: de dekking per groep is een
       telling, en wat deze toets meet is de VERSCHUIVING. */
    const profielen = [profielVan('GM0153@2026.json'), profielVan('GM1735@2026.json')];
    const codes = ['0153', '1735'];
    const zonder = [];
    const met = [];
    for (const c of codes) {
      /* eslint-disable no-await-in-loop */
      zonder.push((await REG.kenmerkenUitRegisters(c, { werkmap: join(WERKMAP, 'bestaat-niet') })).kenmerken);
      met.push((await REG.kenmerkenUitRegisters(c, { werkmap: WERKMAP })).kenmerken);
      /* eslint-enable no-await-in-loop */
    }
    const a = meetScope16({ profielen, kenmerken: zonder });
    const b = meetScope16({ profielen, kenmerken: met });
    assert.equal(a.groepen_niet_gemeten, 2, 'zonder voorraad horen 10 en 11 niet gemeten te zijn');
    assert.equal(b.groepen_niet_gemeten, 0, 'met voorraad hoort niets meer niet-gemeten te zijn');
    assert.ok(b.groepen_gevuld > a.groepen_gevuld,
      `zonder ${a.groepen_gevuld} gevuld, met ${b.groepen_gevuld} gevuld — de koppeling levert niets op`);
  });
});

/* ========================================================================== */
describe('leesVerrijkt is eerlijk over wat zij niet kan', () => {
  test('een provincieprofiel krijgt geen §16-kenmerken, met de reden', async () => {
    /* ALLE VIJF DE REGISTERS ZIJN OP GEMEENTECODE GESLEUTELD. Een stille lege
       kenmerkenlijst zou lezen als "deze provincie heeft geen netbeheerder". */
    const r = await leesVerrijkt(
      { soort: 'provincie', identificatie: 'PV25', jaargang: 2026 },
      { wortel: PROFIELMAP, werkmap: WERKMAP },
    );
    assert.equal(r.ok, true, r.waarom);
    assert.equal(r.kenmerken_gelezen, false);
    assert.match(r.niet_gelezen[0].waarom, /op gemeentecode gesleuteld/);
    assert.match(r.niet_gelezen[0].waarom, /Dit is geen gebied zonder/);
  });

  test('een ontbrekend profiel is een uitkomst en geen worp', async () => {
    const r = await leesVerrijkt(
      { soort: 'gemeente', identificatie: 'GM9999', jaargang: 2026 },
      { wortel: PROFIELMAP, werkmap: WERKMAP },
    );
    assert.equal(r.ok, false);
    assert.equal(r.ontbreekt, true);
    assert.match(r.waarom, /geen leeg gebied/);
  });
});
