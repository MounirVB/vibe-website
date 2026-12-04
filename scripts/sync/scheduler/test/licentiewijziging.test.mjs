/* ============================================================================
   TOETS — EEN LICENTIE DIE VERANDERT IS EEN EIGEN GEVAL, GEEN ENVELOPVELD
   ----------------------------------------------------------------------------
   HET GEMETEN GAT (G-4a0ba6e7). Alleen het ONTBREKEN van een licentie werd
   afgekeurd: `taken.mjs` toetst aanwezigheid en geeft PERMANENT bij een
   ontbrekende licentieverwijzing. Een licentie die VERANDERT kwam uitsluitend
   als generiek envelopveld uit `detectie.mjs::vergelijk()` — naast
   `aantal_gemeenten` en `ophaaldatum` — en er hing geen enkel gevolg aan: geen
   journaalregel, geen ongeldig verklaard artefact, geen gesloten
   publicatiepoort.

   WAAROM DAT ERGER IS DAN EEN ONTBREKENDE LICENTIE. Een ontbrekende licentie
   valt op: de validatie keurt de bron af en de cyclus wordt rood. Een licentie
   die van CC BY naar een restrictievere voorwaarde gaat, levert een
   VOLWAARDIGE, geldige dataset op die stil in een klantdocument belandt onder
   een gebruiksrecht dat niemand heeft gelezen. De bron is dan niet kapot, maar
   het RECHT is veranderd, en dat is een besluit van een mens.

   WAT DEZE BUNDEL METEN MOET, EN WAAROM IN DEZE VORM.

     1 · `vergelijk()` geeft een eigen LICENTIE-oordeel, niet één naam in een
         lijst envelopvelden. Met de drie standen die er werkelijk zijn:
         ONGEWIJZIGD, GEWIJZIGD en VERDWENEN — plus NIEUW, want bij de eerste
         versie is er niets om mee te vergelijken en dat is géén wijziging.
     2 · De VELDNAMEN komen uit één plek. Gemeten: de registers dragen
         `licentie`, `licentie_url` en `licentie_netbeheergebieden`. Een lijst
         in deze toets zou met de lijst in de code uiteen kunnen lopen zonder
         dat iets rood wordt.
     3 · De cyclus maakt er een EIGEN GEVAL van: een journaalregel van een
         eigen soort, een veld in het verslag, en een ROOD oordeel. Dat laatste
         is de publicatiepoort: `storingen.test.mjs::'een rode poort publiceert
         niet'` legt de doctrine vast dat een rode cyclus niets uitgeeft.
     4 · En de poort BLIJFT dicht. Zonder wachtstand zou de volgende cyclus
         groen zijn — de nieuwe licentie is dan immers de bekende licentie — en
         dan heeft de wijziging precies één cyclus lang bestaan. De wachtstand
         staat op schijf en gaat alleen open met een mens.
     5 · DE KOPPELING, niet de omgeving (valkuil 10): dezelfde werkmap, zonder
         wachtstand groen en met wachtstand rood.

   GEEN VERZOEKEN NAAR BUITEN. De bronnen zijn gecommitte bestanden en
   synthetische registers; `--echt` komt hier niet voor. Elke werkmap is een
   verse `mkdtemp`, dus `.sync/` wordt niet aangeraakt.
   ========================================================================== */
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { draaiCyclus, grondleg } from '../scheduler.mjs';
import {
  opslag, journaal, REGEL,
  licentiewachtstand, zetLicentiewachtstand, wisLicentiewachtstand, LICENTIEWACHTSTAND,
} from '../opslag.mjs';
import { taakregister } from '../taken.mjs';
/* DE LICENTIELAAG STAAT IN `detectie.mjs` en niet in een eigen module. Er zijn
   in deze repository al twee bestanden `licentiepoort.mjs` — één voor het
   gerenderde rapport en één voor de Authority-producten — en een derde ernaast
   zou de zwakste van de drie worden. De licentiestand is een UITSPRAAK VAN DE
   WIJZIGINGSDETECTIE; de WACHTSTAND is persistente werkmapstaat en staat
   daarom bij de dode letters in `opslag.mjs`. */
import {
  vergelijk, LICENTIEVELDEN, licentiestand, LICENTIE,
} from '../detectie.mjs';
import { alleen } from '../proefopstelling.mjs';
import { bouwGraaf } from '../../graaf.mjs';

let GRAAF;
before(() => { GRAAF = bouwGraaf(); });

const verseMap = () => mkdtempSync(join(tmpdir(), 'sync-licentie-'));
let teller = 0;
const cyclusnaam = () => `li${process.pid}x${(teller += 1)}`;

/** Het netbeheerderregister met een gewijzigde licentie als bron. */
function metAndereLicentie(register, sleutel, wijzig) {
  const reg = alleen(register, sleutel);
  const oorspronkelijk = reg[sleutel].ophalen;
  reg[sleutel] = {
    ...reg[sleutel],
    ophalen: async (opties) => {
      const op = await oorspronkelijk(opties);
      return { ...op, waarde: wijzig(op.waarde) };
    },
  };
  return reg;
}

/* ==========================================================================
   1 · DE VELDNAMEN KOMEN UIT ÉÉN PLEK
   ========================================================================== */
describe('de licentievelden van de registers', () => {
  test('LICENTIEVELDEN bestaat en dekt de velden die de registers werkelijk dragen', () => {
    assert.ok(Array.isArray(LICENTIEVELDEN) && LICENTIEVELDEN.length > 0,
      'er is geen lijst licentievelden; dan moet elke laag zelf een naam verzinnen');
    /* De drie namen worden hier NIET opgeschreven als verwachting maar
       GEMETEN op de gecommitte registers, zodat deze toets rood wordt als een
       register een licentieveld krijgt dat de lijst niet kent. */
    const registers = ['data/geo/bestuurlijke-gebieden.json', 'data/bewijs/netbeheerders.json',
      'data/bewijs/vestigingen.json', 'data/bewijs/bedrijfstakken.json'];
    const onbekend = [];
    for (const rel of registers) {
      const j = JSON.parse(readFileSync(rel, 'utf8'));
      for (const veld of Object.keys(j)) {
        if (!/licenti/i.test(veld)) continue;
        if (!LICENTIEVELDEN.includes(veld)) onbekend.push(`${rel}: ${veld}`);
      }
    }
    assert.deepEqual(onbekend, [],
      `deze registers dragen een licentieveld dat LICENTIEVELDEN niet kent: ${onbekend.join(', ')}`);
  });

  test('licentiestand() leest de licentie van een waarde', () => {
    const s = licentiestand({ licentie: 'CC BY 4.0', licentie_url: 'https://voorbeeld.invalid/cc-by' });
    assert.equal(s.licentie, 'CC BY 4.0');
    assert.equal(s.aanwezig, true);
    const leeg = licentiestand({ per_gemeente: {} });
    assert.equal(leeg.aanwezig, false,
      'een waarde zonder licentieveld heet aanwezig; dan leest een afwezige waarde als waarde');
  });
});

/* ==========================================================================
   2 · DE DETECTIE GEEFT EEN EIGEN OORDEEL
   ========================================================================== */
describe('vergelijk() behandelt de licentie als eigen geval', () => {
  const entiteiten = { entiteiten: { pad: 'per_gemeente' } };
  const lijf = { per_gemeente: { 1507: { naam: 'Cuijk' } } };

  test('een GEWIJZIGDE licentie heet GEWIJZIGD en noemt beide waarden', () => {
    const v = vergelijk(
      { ...lijf, licentie: 'CC BY 4.0' },
      { ...lijf, licentie: 'ODbL 1.0' },
      entiteiten,
    );
    assert.ok(v.licentie, 'de uitkomst draagt geen licentieoordeel');
    assert.equal(v.licentie.stand, LICENTIE.GEWIJZIGD,
      `de stand is ${v.licentie.stand}; een gewijzigde licentie hoort GEWIJZIGD te heten`);
    assert.equal(v.licentie.was, 'CC BY 4.0');
    assert.equal(v.licentie.nu, 'ODbL 1.0');
  });

  test('een VERDWENEN licentie is een eigen stand en niet hetzelfde als gewijzigd', () => {
    const v = vergelijk({ ...lijf, licentie: 'CC BY 4.0' }, { ...lijf }, entiteiten);
    assert.equal(v.licentie.stand, LICENTIE.VERDWENEN,
      'een verdwenen licentie hoort niet als gewone wijziging te lezen: dan mag geen enkel veld van '
      + 'deze bron nog in een klantdocument');
  });

  test('een ONGEWIJZIGDE licentie bij een gewijzigde dataset blijft ONGEWIJZIGD', () => {
    /* VALKUIL 3: een toets die een fictie meet. Zonder dit geval zou een
       implementatie die ALTIJD 'GEWIJZIGD' zegt ook groen staan. */
    const v = vergelijk(
      { ...lijf, licentie: 'CC BY 4.0' },
      { per_gemeente: { 1507: { naam: 'Land van Cuijk' } }, licentie: 'CC BY 4.0' },
      entiteiten,
    );
    assert.equal(v.gewijzigd, true, 'de dataset hoort gewijzigd te zijn; anders meet dit geval niets');
    assert.equal(v.licentie.stand, LICENTIE.ONGEWIJZIGD);
  });

  test('de EERSTE versie is NIEUW en geen wijziging', () => {
    const v = vergelijk(null, { ...lijf, licentie: 'CC BY 4.0' }, entiteiten);
    assert.equal(v.licentie.stand, LICENTIE.NIEUW,
      'de eerste versie van een bron leest als licentiewijziging; dan is elke grondlegging rood');
  });
});

/* ==========================================================================
   3 · DE CYCLUS MAAKT ER EEN EIGEN GEVAL VAN
   ========================================================================== */
describe('een licentiewijziging in een cyclus', () => {
  test('eigen journaalsoort, eigen verslagveld, en de cyclus wordt ROOD', async () => {
    const werkmap = verseMap();
    await grondleg({ werkmap });
    const o = opslag({ werkmap });

    const r = await draaiCyclus({
      werkmap,
      graaf: GRAAF,
      cyclusId: cyclusnaam(),
      register: metAndereLicentie(taakregister(), 'bestuurlijke_gebieden',
        (w) => ({ ...w, licentie: 'ANDERE-VOORWAARDE 1.0' })),
      afgeleideLagen: false,
      herberekenProfielen: false,
    });

    assert.ok(Array.isArray(r.licentiewijzigingen),
      'het verslag draagt geen lijst licentiewijzigingen; dan is de wijziging niet te vinden');
    assert.equal(r.licentiewijzigingen.length, 1,
      `er zijn ${r.licentiewijzigingen.length} licentiewijzigingen gemeld; verwacht één`);
    assert.equal(r.licentiewijzigingen[0].stand, LICENTIE.GEWIJZIGD);
    assert.equal(r.licentiewijzigingen[0].nu, 'ANDERE-VOORWAARDE 1.0');

    const regels = journaal(o, { soort: REGEL.LICENTIE_GEWIJZIGD }).regels;
    assert.equal(regels.length, 1,
      'er staat geen LICENTIE_GEWIJZIGD in het journaal; een licentiewijziging die alleen als '
      + 'envelopveld langskomt, laat geen spoor na');

    assert.equal(r.oordeel, 'FAIL',
      'een cyclus met een gewijzigde licentie heet PASS. Dan gaat de nieuwe dataset onder een '
      + `onbekend gebruiksrecht door naar de afgeleide lagen. Redenen: ${JSON.stringify(r.oordeel_waarom)}`);
    assert.ok(r.oordeel_waarom.some((x) => /licentie/i.test(x)),
      `geen van de redenen noemt de licentie: ${JSON.stringify(r.oordeel_waarom)}`);
  });

  test('ZONDER licentiewijziging is dezelfde cyclus groen — de koppeling', async () => {
    /* VALKUIL 10. Zonder deze kant zou de bundel ook groen staan als elke
       cyclus rood was. */
    const werkmap = verseMap();
    await grondleg({ werkmap });
    const r = await draaiCyclus({
      werkmap,
      graaf: GRAAF,
      cyclusId: cyclusnaam(),
      register: alleen(taakregister(), 'bestuurlijke_gebieden'),
      afgeleideLagen: false,
      herberekenProfielen: false,
    });
    assert.deepEqual(r.licentiewijzigingen, []);
    assert.equal(r.oordeel, 'PASS', `redenen: ${JSON.stringify(r.oordeel_waarom)}`);
  });
});

/* ==========================================================================
   4 · DE PUBLICATIEPOORT BLIJFT DICHT TOT EEN MENS HAAR OPENT
   ========================================================================== */
describe('de licentiewachtstand', () => {
  test('een licentiewijziging laat een wachtstand op schijf achter', async () => {
    const werkmap = verseMap();
    await grondleg({ werkmap });
    await draaiCyclus({
      werkmap,
      graaf: GRAAF,
      cyclusId: cyclusnaam(),
      register: metAndereLicentie(taakregister(), 'bestuurlijke_gebieden',
        (w) => ({ ...w, licentie: 'ANDERE-VOORWAARDE 1.0' })),
      afgeleideLagen: false,
      herberekenProfielen: false,
    });
    const o = opslag({ werkmap });
    assert.ok(existsSync(join(werkmap, LICENTIEWACHTSTAND)),
      `er staat geen ${LICENTIEWACHTSTAND} in de werkmap; dan is de volgende cyclus weer groen en `
      + 'heeft de wijziging één cyclus lang bestaan');
    const w = licentiewachtstand(o);
    assert.equal(w.length, 1, `de wachtstand draagt ${w.length} ingangen; verwacht één`);
    assert.equal(w[0].taaksleutel, 'bestuurlijke_gebieden');
  });

  test('de VOLGENDE cyclus blijft rood zolang de wachtstand open staat', async () => {
    const werkmap = verseMap();
    await grondleg({ werkmap });
    const reg = metAndereLicentie(taakregister(), 'bestuurlijke_gebieden',
      (w) => ({ ...w, licentie: 'ANDERE-VOORWAARDE 1.0' }));
    await draaiCyclus({
      werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: reg,
      afgeleideLagen: false, herberekenProfielen: false,
    });

    /* DE TWEEDE CYCLUS ZIET GEEN WIJZIGING MEER — de nieuwe licentie is nu de
       bekende licentie. Zonder wachtstand zou hij daarom groen zijn. */
    const tweede = await draaiCyclus({
      werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: reg,
      afgeleideLagen: false, herberekenProfielen: false,
    });
    assert.deepEqual(tweede.licentiewijzigingen, [],
      'de tweede cyclus ziet opnieuw een wijziging; dan meet deze toets de wachtstand niet');
    assert.equal(tweede.oordeel, 'FAIL',
      'de tweede cyclus is groen terwijl de licentiewachtstand open staat. Dan heeft de wijziging '
      + `precies één cyclus lang bestaan. Redenen: ${JSON.stringify(tweede.oordeel_waarom)}`);
    assert.ok(tweede.oordeel_waarom.some((x) => /wachtstand/i.test(x)),
      `geen van de redenen noemt de wachtstand: ${JSON.stringify(tweede.oordeel_waarom)}`);
  });

  test('een akkoord opent de poort, en pas dan is de cyclus weer groen', async () => {
    const werkmap = verseMap();
    await grondleg({ werkmap });
    const o = opslag({ werkmap });
    const reg = metAndereLicentie(taakregister(), 'bestuurlijke_gebieden',
      (w) => ({ ...w, licentie: 'ANDERE-VOORWAARDE 1.0' }));
    await draaiCyclus({
      werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: reg,
      afgeleideLagen: false, herberekenProfielen: false,
    });
    assert.equal(licentiewachtstand(o).length, 1, 'er is geen wachtstand om te openen');

    const over = wisLicentiewachtstand(o, 'bestuurlijke_gebieden', {
      door: 'de toets licentiewijziging.test.mjs',
      grond: 'synthetische licentie van een proefopstelling; geen echt gebruiksrecht gewijzigd',
    });
    assert.deepEqual(over, [], `na het akkoord staat er nog een wachtstand: ${JSON.stringify(over)}`);

    const derde = await draaiCyclus({
      werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: reg,
      afgeleideLagen: false, herberekenProfielen: false,
    });
    assert.equal(derde.oordeel, 'PASS',
      `na een akkoord hoort de cyclus weer groen te zijn; redenen: ${JSON.stringify(derde.oordeel_waarom)}`);
  });

  test('een akkoord ZONDER grond wordt geweigerd', () => {
    /* Een poort die opengaat zonder dat iemand zegt waarom, is geen poort. */
    const werkmap = verseMap();
    const o = opslag({ werkmap });
    zetLicentiewachtstand(o, {
      taaksleutel: 'bestuurlijke_gebieden', bron: 'bestuurlijke_gebieden',
      stand: LICENTIE.GEWIJZIGD, was: 'CC BY 4.0', nu: 'ANDERE-VOORWAARDE 1.0',
    });
    assert.throws(() => wisLicentiewachtstand(o, 'bestuurlijke_gebieden', { door: 'niemand' }),
      /grond/i,
      'een akkoord zonder grond ging door; dan is de wachtstand een formaliteit');
    assert.equal(licentiewachtstand(o).length, 1, 'de wachtstand is tóch weg');
  });
});
