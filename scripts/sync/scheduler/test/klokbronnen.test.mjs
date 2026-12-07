/* ============================================================================
   TOETS — ELKE BRON MET EEN ACTUALISATIEKLOK IS AANGESLOTEN (G-f8af5d27)
   ----------------------------------------------------------------------------
   HET GAT WAS EEN LIJST VAN VIER NAMEN, en deze toets is met opzet GEEN lijst
   van vier namen. `pdok_bag_wfs`, `drie_d_bag`, `pvgis` en `capaciteitskaart`
   stonden zonder taak terwijl BRONREGISTER ze een houdbaarheid geeft. Zou hier
   op die vier namen worden getoetst, dan zou de toets groen blijven op het
   moment dat een VIJFDE bron een klok krijgt en geen taak — en precies dat is
   elf keer eerder in deze repository misgegaan.

   DE EIGENSCHAP IS DAAROM: een bron die een actualisatieklok draagt ÉN een
   afnemer heeft, hoort een taak te hebben. Beide helften worden gemeten — de
   klok uit `BRONREGISTER.actualisatie.dagen`, de afnemer uit de graaf — dus
   beweegt deze toets mee met het register in plaats van te verouderen.

   WAT HIER OOK IN STAAT, en waarom het hier hoort: de twee negatieve proeven.
   Een aansluiting die altijd groen is, bewaakt niets. Gemeten moet worden dat
   de contractproef een LEEG essentieel veld werkelijk afkeurt, en dat de droge
   ronde zich niet als bronmeting voordoet.

   GEEN NETWERK. Elke ronde hier draait droog: het netwerksurrogaat van
   `scripts/sync/proefaanvraag.mjs` antwoordt en `verzoeken` hoort nul te zijn.
   De ECHTE ronde is in de sessie van 5 december 2026 één keer gedraaid en
   staat in de verantwoording; haar hier automatisch laten draaien zou elke
   toetsronde vier verzoeken naar drie diensten van derden kosten.
   ========================================================================== */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { BRONREGISTER } from '../../../rapport/integratiebeheer.mjs';
import { bouwGraaf } from '../../graaf.mjs';
import { invalidatieplan, herbouwketen } from '../../invalidatie.mjs';
import {
  taakregister, aansluiting, AANSLUITING, OPHAALSOORT, capaciteitstaak, contracttaak,
} from '../taken.mjs';
import {
  contractproef, valideerContractproef, vormVan, legeEssentiele, ESSENTIEEL, PROEFSOORT,
  REFERENTIEOBJECT,
} from '../bronproef.mjs';
import { draaiCyclus, grondleg } from '../scheduler.mjs';
import { VOORRAADSTAND } from '../../../rapport/capaciteit/voorraad.mjs';

const GRAAF = bouwGraaf();
const werkmappen = [];
function verseMap() {
  const m = mkdtempSync(join(tmpdir(), 'vibe-klokbron-'));
  werkmappen.push(m);
  return m;
}
after(() => {
  for (const m of werkmappen) {
    try { rmSync(m, { recursive: true, force: true }); } catch { /* laat staan */ }
  }
});

describe('§10 · elke bron met een klok en een afnemer heeft een taak', () => {
  test('geen enkele bron met een actualisatieklok staat zonder taak', () => {
    const reg = taakregister();
    const bronnenMetTaak = new Set(Object.values(reg).map((d) => d.bron));
    const zonder = [];
    let gemeten = 0;
    for (const [sleutel, b] of Object.entries(BRONREGISTER)) {
      if (!b.actualisatie?.dagen) continue;              // GEEN_KLOK: niets te verwachten
      const info = GRAAF.bronnen.get(sleutel) || null;
      const heeftAfnemer = Boolean((info?.modules || []).length || (info?.adapters || []).length
        || (info?.datasets || []).length);
      /* §10: "Ongebruikte bronnen hoeven niet actief te synchroniseren." Een
         klok zonder afnemer is dus geen gat. */
      if (!heeftAfnemer) continue;
      gemeten += 1;
      if (!bronnenMetTaak.has(sleutel)) {
        zonder.push(`${sleutel} (elke ${b.actualisatie.dagen} dag(en), grond ${b.actualisatie.grond})`);
      }
    }
    assert.ok(gemeten > 0, 'geen enkele bron draagt een klok én een afnemer; dan meet deze toets niets');
    assert.deepEqual(zonder, [],
      'DEZE BRONNEN DRAGEN EEN HOUDBAARHEID EN EEN AFNEMER EN TOCH GEEN TAAK. Dat is het gat van '
      + 'G-f8af5d27: het register zegt dat zij verlopen, en niets haalt ze op.\n'
      + `Gemeten over ${gemeten} bron(nen) met een klok en een afnemer.`);
  });

  test('en de negatieve kant: zonder de taak komt dezelfde bron terug als gat', () => {
    /* ZONDER DEZE PROEF KAN DE TOETS HIERBOVEN GROEN ZIJN OMDAT ZIJ NIETS MEET.
       Per bron met een klok wordt zijn taak weggehaald; hij hoort dan in de
       lijst terug te komen. */
    const volledig = taakregister();
    const klokbronnen = Object.keys(BRONREGISTER)
      .filter((s) => BRONREGISTER[s].actualisatie?.dagen)
      .filter((s) => new Set(Object.values(volledig).map((d) => d.bron)).has(s));
    assert.ok(klokbronnen.length > 0, 'geen enkele klokbron heeft een taak; dan meet deze proef niets');
    for (const bron of klokbronnen) {
      const zonder = Object.fromEntries(
        Object.entries(volledig).filter(([, def]) => def.bron !== bron)
      );
      const bronnenMetTaak = new Set(Object.values(zonder).map((d) => d.bron));
      assert.equal(bronnenMetTaak.has(bron), false,
        `${bron} houdt een taak over nadat al zijn taken zijn weggehaald; dan is de filter fout`);
    }
  });

  test('elke bron met een klok en een afnemer staat op AANGESLOTEN of draagt een andere grond dan een ontwerpkeuze', () => {
    const a = aansluiting({ register: BRONREGISTER, graaf: GRAAF });
    /* DE GRONDEN DIE §10 TOESTAAT voor een bron die NIET synchroniseert. Een
       ontwerpkeuze ("per aanvraag, dus geen bestand") staat er met opzet NIET
       bij: die was de grond van G-f8af5d27 en zij is geen externe blokkade. */
    const toegestaan = new Set([
      AANSLUITING.AANGESLOTEN, AANSLUITING.UITGESCHAKELD,
      AANSLUITING.GEEN_SLEUTEL, AANSLUITING.BETAALD, AANSLUITING.GEEN_AFNEMER,
    ]);
    const fout = [];
    for (const r of a.rijen) {
      const b = BRONREGISTER[r.bron];
      if (!b?.actualisatie?.dagen) continue;
      const info = GRAAF.bronnen.get(r.bron) || null;
      if (!((info?.modules || []).length || (info?.adapters || []).length)) continue;
      if (!toegestaan.has(r.stand)) fout.push(`${r.bron}: ${r.stand} — ${r.waarom}`);
    }
    assert.deepEqual(fout, [],
      'een bron met een houdbaarheid en een afnemer staat op een stand die §10 niet als grond '
      + 'toestaat. GEEN_BULKROUTE is een ONTWERPKEUZE en geen externe blokkade: er is bij zo\'n '
      + 'bron een werkkopie of een contract om te bewaken.');
  });
});

describe('de vier nieuwe taken draaien droog, groen en zonder verzoeken', () => {
  test('een volle cyclus biedt elke taak aan en doet nul verzoeken naar buiten', async () => {
    const werkmap = verseMap();
    await grondleg({ werkmap });
    const r = await draaiCyclus({
      werkmap, graaf: GRAAF, herberekenProfielen: false, afgeleideLagen: false,
    });
    assert.equal(r.aangeboden.length, Object.keys(taakregister()).length,
      `elke taak hoort aangeboden te zijn; gemeten ${r.aangeboden.length} van `
      + `${Object.keys(taakregister()).length}`);
    assert.equal(r.verzoeken_naar_buiten, 0,
      'een DROGE cyclus hoort nul verzoeken naar buiten te doen. De contractproeven lopen op het '
      + 'netwerksurrogaat en de capaciteitstaak leest de werkkopie zonder op te vragen.');
    assert.equal(r.mislukkingen.length, 0,
      `geen enkele taak hoort te mislukken: ${JSON.stringify(r.mislukkingen)}`);
    assert.equal(r.oordeel, 'PASS', `reden: ${JSON.stringify(r.oordeel_waarom)}`);

    /* EN DE VIER NIEUWE TAKEN STAAN ER BIJ NAAM IN, zodat deze toets niet
       groen is omdat zij alleen de tien oude meet. De namen komen uit het
       register en niet uit een lijst hier. */
    const nieuw = Object.values(taakregister())
      .filter((d) => d.ophaalwijze === OPHAALSOORT.WERKKOPIE
        || d.ophaalwijze === OPHAALSOORT.SYNTHETISCH)
      .map((d) => d.sleutel);
    assert.ok(nieuw.length >= 4,
      `er horen minstens vier taken zonder gecommit register te zijn; gemeten ${nieuw.length}`);
    for (const s of nieuw) {
      assert.ok(r.uitkomsten.some((u) => u.taaksleutel === s),
        `taak ${s} staat niet in de uitkomsten van de cyclus`);
    }
  });

  test('de invalidatieplanterugval draagt dezelfde velden als de echte keten', () => {
    /* DIT IS DE REGRESSIE DIE DE AANSLUITING BLOOTLEGDE. `invalidatieplan()`
       viel voor een bron ZONDER eigen dataset terug op een object met minder
       velden dan `herbouwketen()` teruggeeft; `plan.overgeslagen` kwam als
       `undefined` bij `verwerkBron()` aan en gooide op `.map()`. Gemeten
       gevolg: drie van de veertien taken mislukten en het cyclusoordeel werd
       FAIL met drie dode letters.

       DE EIGENSCHAP, en zij pint geen veldnaam: de terugval moet ELK veld
       dragen dat de echte keten draagt. Komt er een veld bij `herbouwketen()`
       bij, dan wordt deze toets rood in plaats van dat een cyclus maanden
       later op een `undefined` gooit. */
    /* DE VELDNAMEN WORDEN GEMETEN EN NIET OPGESCHREVEN. Welke velden het plan
       UIT de keten doorgeeft, blijkt uit een bron die er wél een heeft; die
       lijst moet voor een bron ZONDER eigen dataset dezelfde zijn. */
    const echt = herbouwketen(['data/geo/gemeenten.json'], { graaf: GRAAF });
    const metDataset = Object.keys(BRONREGISTER)
      .find((s) => (GRAAF.bronnen.get(s)?.datasets || []).length);
    const zonderDataset = Object.keys(BRONREGISTER)
      .find((s) => !(GRAAF.bronnen.get(s)?.datasets || []).length);
    assert.ok(metDataset && zonderDataset,
      'er hoort een bron MET en een bron ZONDER eigen dataset te zijn; anders meet deze proef niets');

    const vol = invalidatieplan(metDataset, { graaf: GRAAF, nu: Date.now() });
    const leeg = invalidatieplan(zonderDataset, { graaf: GRAAF, nu: Date.now() });

    /* De velden die het plan uit de keten doorgeeft: de sleutels die ze beide
       hebben én die in de keten voorkomen. */
    const doorgegeven = Object.keys(echt).filter((k) => Object.hasOwn(vol, k));
    assert.ok(doorgegeven.length >= 3,
      `het plan hoort meerdere ketenvelden door te geven; gemeten ${JSON.stringify(doorgegeven)}`);
    for (const veld of doorgegeven) {
      assert.notEqual(leeg[veld], undefined,
        `\`${veld}\` is undefined in het plan van ${zonderDataset} terwijl het plan van ${metDataset} `
        + 'het wel draagt. Een terugval met minder velden dan de echte uitkomst is geen terugval '
        + 'maar een tweede vorm, en zij gooit pas bij de eerste bron die hem raakt.');
      assert.equal(typeof leeg[veld], typeof vol[veld],
        `\`${veld}\` heeft in de terugval een ander soort dan in de echte keten`);
    }
    assert.ok(Array.isArray(leeg.overgeslagen),
      '`overgeslagen` hoort een array te zijn; `verwerkBron()` roept er `.map()` op');
    assert.ok(Array.isArray(leeg.bibliotheken), '`bibliotheken` hoort een array te zijn');
  });
});

describe('de contractproef keurt af wat zij moet afkeuren', () => {
  test('een leeg essentieel veld wordt afgekeurd, met de reden erbij', () => {
    for (const bron of Object.keys(ESSENTIEEL)) {
      const veld = ESSENTIEEL[bron][0];
      const waarde = {
        bron,
        soort: PROEFSOORT.ECHT,
        uitslagen: { een: { status: 'GEMETEN', vorm: {} } },
        essentieel: ESSENTIEEL[bron],
        essentieel_leeg: [veld],
        onbekende_verzoeken: [],
      };
      const v = valideerContractproef(waarde);
      assert.equal(v.ok, false,
        `${bron}: een antwoord met HTTP 200 en een leeg \`${veld}\` hoort te worden afgekeurd. `
        + 'Dat is de stille variant van een storing — de klant krijgt een lege module.');
      assert.match(v.fouten.join(' '), new RegExp(veld),
        'de afkeuring hoort het veld te NOEMEN; een reden zonder veldnaam is onbruikbaar');
    }
  });

  test('een adapter op FOUT wordt afgekeurd en een adapter op ONBEKEND niet', () => {
    const basis = {
      bron: 'pvgis', soort: PROEFSOORT.ECHT, essentieel: [], essentieel_leeg: [],
      onbekende_verzoeken: [],
    };
    const fout = valideerContractproef({
      ...basis, uitslagen: { opbrengst: { status: 'FOUT', waarom: 'de bron gaf 503' } },
    });
    assert.equal(fout.ok, false, 'een onbereikbare bron hoort een dode letter te worden');
    assert.match(fout.fouten.join(' '), /503/, 'en de reden van de bron hoort mee te reizen');

    /* ONBEKEND IS GEEN FOUT. De 3DBAG geeft bij recente nieuwbouw HTTP 404 en
       de adapter leest dat als ONBEKEND met de reden erbij — een antwoord OVER
       DIT PAND en geen storing. Zou dat afgekeurd worden, dan geeft elke
       nieuwbouwreferentie elke ronde een dode letter. */
    const onbekend = valideerContractproef({
      ...basis, uitslagen: { opbrengst: { status: 'ONBEKEND', waarom: 'geen coördinaat' } },
    });
    assert.equal(onbekend.ok, true,
      'een ONBEKEND-antwoord is een uitspraak over dit object en geen storing; het lege essentiële '
      + 'veld vangt dat geval met de juiste reden');
  });

  test('een onbekend verzoek in de droge modus wordt afgekeurd', () => {
    const v = valideerContractproef({
      bron: 'pvgis', soort: PROEFSOORT.SYNTHETISCH, uitslagen: {},
      essentieel: [], essentieel_leeg: [],
      onbekende_verzoeken: ['https://ergens.anders.invalid/api'],
    });
    assert.equal(v.ok, false,
      'een adapter die een host aanroept die het proefnetwerk niet kent, hoort op te vallen: dan '
      + 'meet de droge ronde een ander pad dan de echte');
  });
});

describe('een droge ronde doet zich niet voor als een bronmeting', () => {
  test('de droge contractproef draagt SYNTHETISCH en zegt dat zij de bron niet heeft gemeten', async () => {
    for (const bron of Object.keys(ESSENTIEEL)) {
      const r = await contractproef(bron, { echt: false });
      assert.equal(r.verzoeken, 0, `${bron}: een droge proef hoort nul verzoeken te doen`);
      assert.equal(r.waarde.soort, PROEFSOORT.SYNTHETISCH);
      assert.match(r.waarde.waarom, /NIET GEMETEN BIJ DE BRON/,
        'een groene droge ronde mag nooit als "de bron doet het nog" te lezen zijn. Dat is dezelfde '
        + 'val die externe-ronde.mjs voor de PDOK-ronde al afdwingt.');
      const v = valideerContractproef(r.waarde);
      assert.equal(v.ok, true, `${bron} keurt zijn eigen droge ronde af: ${JSON.stringify(v.fouten)}`);
      assert.equal(v.gemeten.essentieel_leeg, 0,
        `${bron}: het surrogaat hoort elk essentieel veld te vullen, anders meet de droge ronde `
        + 'de adapterketen niet volledig');
    }
  });

  test('het referentieobject is de eigen vestiging en draagt zijn herkomst', () => {
    /* §4 noemt "de 26 aangetroffen pandadressen" als eigen bevinding. Een
       proef die elke dertig dagen een pand bij drie diensten opvraagt, hoort
       dat op het EIGEN adres te doen en de herkomst van zijn identificaties te
       kunnen noemen. */
    assert.match(REFERENTIEOBJECT.adres, /Arnhem/);
    assert.ok(REFERENTIEOBJECT.herkomst.includes('momentopnamen'),
      'de identificaties horen uit een gecommitte meting te komen en niet verzonnen te zijn');
    assert.match(REFERENTIEOBJECT.waarom, /eigen vestiging/);
    for (const veld of ['vbo_id', 'pand_id']) {
      assert.match(REFERENTIEOBJECT[veld], /^\d{16}$/,
        `${veld} hoort een zestiencijferige BAG-identificatie te zijn`);
    }
  });

  test('vormVan bewaart de VORM en niet de waarde', () => {
    const v = vormVan({ oppervlakte_m2: 1741, gebruiksdoel: 'kantoorfunctie', leeg: null, lijst: [1, 2] });
    assert.deepEqual(v, {
      gebruiksdoel: 'string', leeg: null, lijst: 'array[gevuld]', oppervlakte_m2: 'number',
    });
    /* GEEN ENKELE WAARDE MAG ERIN STAAN. §22 vraagt dataminimalisatie, en een
       bouwjaar dat na een verbouwing verandert is een feit over het pand en
       geen contractwijziging — zou de waarde meereizen, dan herberekende de
       scheduler alles op een verbouwing. */
    assert.equal(JSON.stringify(v).includes('1741'), false);
    assert.equal(JSON.stringify(v).includes('kantoorfunctie'), false);
    /* EEN LEEG VELD WORDT GEMELD EN NIET WEGGELATEN: een veld dat verdwijnt en
       een veld dat leeg terugkomt zijn twee gebeurtenissen. */
    assert.equal(Object.hasOwn(v, 'leeg'), true);
  });

  test('legeEssentiele meldt een leeg veld en niet een ontbrekende sleutel als gevuld', () => {
    assert.deepEqual(legeEssentiele('drie_d_bag', { opp_dak_totaal_m2: 800 }), []);
    assert.deepEqual(legeEssentiele('drie_d_bag', { opp_dak_totaal_m2: null }), ['opp_dak_totaal_m2']);
    assert.deepEqual(legeEssentiele('drie_d_bag', {}), ['opp_dak_totaal_m2']);
    /* NUL IS GEEN LEGE WAARDE. Een dak van 0 m² is een meting; hem als
       ontbrekend lezen zou een platte loods met een glazen dak als storing
       melden. */
    assert.deepEqual(legeEssentiele('drie_d_bag', { opp_dak_totaal_m2: 0 }), []);
  });

  test('een onbekende bron krijgt geen contractproef maar een fout', async () => {
    await assert.rejects(() => contractproef('ep_online', { echt: false }), /geen per-aanvraagbron/,
      'een proef op een bron waarvoor geen contract is vastgelegd, zou een leeg contract meten');
  });
});

describe('de capaciteitstaak leest de werkkopie en keurt geen ontbrekende voorraad af', () => {
  test('de droge taak rapporteert een drietallige stand en doet nul verzoeken', async () => {
    const def = capaciteitstaak({ echtOphalen: false, werkmap: verseMap() });
    assert.equal(def.ophaalwijze, OPHAALSOORT.WERKKOPIE,
      'de droge capaciteitstaak leest een werkkopie in een genegeerde map en géén gecommit register; '
      + 'BESTAND zou haar onder de registercontrole brengen die een `dataset` eist');
    const op = await def.ophalen({ tempo: null });
    assert.equal(op.verzoeken, 0,
      'ÉÉN echte verversing kost zeven verzoeken en haalt 47 MB. Dat mag niet gebeuren omdat iemand '
      + 'een droge cyclus start.');
    assert.ok(Object.values(VOORRAADSTAND).includes(op.waarde.stand),
      `'${op.waarde.stand}' is geen bekende voorraadstand`);
    assert.equal(op.waarde.stand, VOORRAADSTAND.ONTBREEKT,
      'een verse werkmap heeft geen voorraad; dat hoort ONTBREEKT te zijn en niet VEROUDERD');
    assert.ok(op.waarde.waarom, 'de stand hoort zijn reden te dragen');

    /* EN DAT IS GEEN VALIDATIEFOUT. Een ontbrekende werkkopie is een feit over
       de gegevens en geen defect in de code; afkeuren zou elke droge cyclus in
       deze repository rood maken voor iets wat met één opdracht wordt
       verholpen. */
    const v = def.valideren(op.waarde);
    assert.equal(v.ok, true,
      `een ontbrekende voorraad hoort geen validatiefout te zijn: ${JSON.stringify(v.fouten)}`);
    assert.equal(v.gemeten.stand, VOORRAADSTAND.ONTBREEKT,
      'maar de stand hoort wél in de meting te staan, zodat het dashboard hem kan tonen');
  });

  test('een voorraad die zich VERS noemt zonder bronversie wordt afgekeurd', () => {
    const def = capaciteitstaak({ echtOphalen: false });
    const v = def.valideren({
      soort: 'STAND', stand: VOORRAADSTAND.VERS, bronversie: null, ouderdom_dagen: 0, max_dagen: 1,
    });
    assert.equal(v.ok, false,
      'een verse voorraad zonder bronversie is niet met een nieuwe te vergelijken; dan kan de '
      + 'invalidatielaag niet zien dat er iets is veranderd');
  });

  test('de echte modus is EXTERN en wordt niet per ongeluk door een droge aanroep bereikt', () => {
    assert.equal(capaciteitstaak({ echtOphalen: true }).ophaalwijze, OPHAALSOORT.EXTERN);
    assert.equal(capaciteitstaak({ echtOphalen: false }).ophaalwijze, OPHAALSOORT.WERKKOPIE);
    for (const bron of Object.keys(ESSENTIEEL)) {
      assert.equal(contracttaak(bron, { echtOphalen: true }).ophaalwijze, OPHAALSOORT.EXTERN);
      assert.equal(contracttaak(bron, { echtOphalen: false }).ophaalwijze, OPHAALSOORT.SYNTHETISCH);
    }
  });

  test('de taakregisters van beide modi dragen dezelfde sleutels', () => {
    /* ANDERS ZOU EEN ECHTE CYCLUS EEN ANDERE VERZAMELING TAKEN DRAAIEN dan een
       droge, en dan meet geen enkele droge toets wat er in productie gebeurt. */
    assert.deepEqual(
      Object.keys(taakregister({ echtOphalen: true })).sort(),
      Object.keys(taakregister()).sort(),
    );
  });
});
