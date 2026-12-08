/* ============================================================================
   POORT — DE AANSLUITSTAND PER BRON, MET EEN GROND DIE MEEBEWEEGT
   ----------------------------------------------------------------------------
   GEMETEN GAT (§35, regel 11). §35 vraagt ALLE operationele databronnen op het
   centrale synchronisatiemodel. De stand was 5 van de 25 bronnen met een taak,
   en wat erbij stond was een NAMENLIJST. Een namenlijst is geen reden: hij zegt
   niet of een bron niet kan, niet mag of niet hoeft, en hij veroudert zonder
   dat iemand het merkt.

   WAT DEZE POORT MEET, en wat zij met opzet niet meet:

   NIET HET AANTAL. Er staat hier geen 7 en geen 18. Zeven keer deze week hield
   een toets met een vastgepind aantal de reparatie tegen die hij moest
   bewaken. Gemeten worden drie EIGENSCHAPPEN:

     1. elke bron uit het register draagt een stand ÉN een leesbare grond;
     2. geen enkele bron staat op AAN_TE_SLUITEN — dat is de stand voor een bron
        die een module raakt én een gecommit register heeft én geen taak, en dat
        is precies het gat dat §35 verbiedt;
     3. elke taak leest zijn eigen gecommitte register zonder fout, want een
        taak die zijn eigen bestand afkeurt is geen aansluiting maar een rode
        ronde per nacht.

   EN DE GROND IS AFGELEID EN NIET OPGESCHREVEN. Dat wordt gemeten door de
   OMGEVING te vervangen: een bron die op GEEN_SLEUTEL staat omdat zijn geheim
   ontbreekt, moet van stand veranderen zodra dat geheim er is. Staat die reden
   als tekst in een tabel, dan beweegt hij niet mee en valt deze toets om.
   ========================================================================== */
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  aansluiting, taakregister, AANSLUITING, OPHAALSOORT,
  valideerRegelingen, valideerPrijsstaffels, valideerTerreinen,
} from '../taken.mjs';
import { WORTEL } from '../opslag.mjs';
import { draaiCyclus, grondleg } from '../scheduler.mjs';
import { alleen } from '../proefopstelling.mjs';
import { BRONREGISTER } from '../../../rapport/integratiebeheer.mjs';
import { bouwGraaf } from '../../graaf.mjs';

let GRAAF;
before(() => { GRAAF = bouwGraaf(); });

const stand = () => aansluiting({ register: BRONREGISTER, graaf: GRAAF });

describe('§35 · elke bron heeft een stand en een grond', () => {
  test('geen enkele bron zonder grond, en elke grond is leesbaar', () => {
    const a = stand();
    assert.equal(a.zonder_grond, 0);
    assert.equal(a.rijen.length, Object.keys(BRONREGISTER).length,
      'elke bron uit het register hoort precies één keer in de stand te staan');
    for (const r of a.rijen) {
      assert.ok(Object.values(AANSLUITING).includes(r.stand), `${r.bron} draagt stand '${r.stand}'`);
      assert.ok(r.waarom && r.waarom.length >= 10, `${r.bron} draagt geen bruikbare grond`);
    }
  });

  test('geen enkele bron staat op AAN_TE_SLUITEN', () => {
    /* DIT IS DE EIS VAN §35 IN DE VORM VAN EEN EIGENSCHAP. Een bron met een
       module én een gecommit register én geen taak is een gat; welke bronnen
       dat zijn mag veranderen, dat het er nul zijn niet. */
    const open = stand().rijen.filter((r) => r.stand === AANSLUITING.AAN_TE_SLUITEN);
    assert.deepEqual(open.map((r) => r.bron), [],
      'deze bronnen raken een module en hebben een gecommit register, en toch geen taak');
  });

  test('zonder de taak komt dezelfde bron WEL op AAN_TE_SLUITEN', () => {
    /* DE NEGATIEVE PROEF VAN DE EIS HIERBOVEN, en zij staat hier zodat die eis
       niet groen kan zijn omdat de stand AAN_TE_SLUITEN nooit wordt bereikt.
       Per aangesloten bron worden al zijn taken weggehaald; draagt die bron een
       module én een gecommit register, dan MOET hij als gat terugkomen. Dit is
       letterlijk de stand van vóór deze ronde voor de bronnen waarvoor hier een
       taak is bijgekomen. */
    const volledig = taakregister();
    const a = stand();
    let gemeten = 0;
    for (const r of a.rijen.filter((x) => x.stand === AANSLUITING.AANGESLOTEN)) {
      /* `registers` EN NIET `datasets`, en dat is de reparatie van 5 december
         2026. AAN_TE_SLUITEN vraagt een module ÉN een REGISTER VAN DE BRON
         ZELF; `aansluiting()` test daar ook op. `datasets` telt daarnaast onze
         eigen gebiedsprofielen die een bron bij naam NOEMEN — bij
         `pdok_bag_wfs` zijn dat alle 358 — en die zijn geen register. Met
         `datasets` in de filter eiste deze proef AAN_TE_SLUITEN van een bron
         die met recht op GEEN_BULKROUTE hoort te komen, en werd zij rood zodra
         die bron een taak kreeg. Een toets die de aansluiting tegenhoudt die
         hij moet bewaken, meet de verkeerde eigenschap. */
      if (!r.modules || !r.registers) continue;
      const zonder = Object.fromEntries(
        Object.entries(volledig).filter(([, def]) => def.bron !== r.bron)
      );
      const uit = aansluiting({ register: BRONREGISTER, graaf: GRAAF, taken: zonder });
      const nu = uit.rijen.find((x) => x.bron === r.bron);
      assert.equal(nu.stand, AANSLUITING.AAN_TE_SLUITEN,
        `${r.bron} raakt ${r.modules} module(s) en heeft ${r.datasets} register(s); zonder taak `
        + `hoort hij als gat terug te komen en hij komt op '${nu.stand}'`);
      assert.match(nu.waarom, /gat/);
      gemeten += 1;
    }
    assert.ok(gemeten > 0, 'geen enkele aangesloten bron heeft een module én een register; '
      + 'dan meet deze proef niets');
  });

  test('de grond beweegt mee met de omgeving in plaats van in een tabel te staan', () => {
    const zonder = aansluiting({ register: BRONREGISTER, graaf: GRAAF, omgeving: {} });
    const geheim = zonder.rijen.filter((r) => r.stand === AANSLUITING.GEEN_SLEUTEL);
    assert.ok(geheim.length > 0, 'geen enkele bron vraagt een geheim; dan meet deze toets niets');
    /* dezelfde bronnen, nu MET hun geheimen in de omgeving */
    const omgeving = {};
    for (const r of geheim) omgeving[BRONREGISTER[r.bron].secretnaam] = 'proefsleutel-van-deze-toets';
    const met = aansluiting({ register: BRONREGISTER, graaf: GRAAF, omgeving });
    for (const r of geheim) {
      const nu = met.rijen.find((x) => x.bron === r.bron);
      assert.notEqual(nu.stand, AANSLUITING.GEEN_SLEUTEL,
        `${r.bron} blijft op GEEN_SLEUTEL staan terwijl het geheim in de omgeving staat; `
        + 'dan is die grond opgeschreven en niet gemeten');
    }
  });

  test('elke taak hangt aan een bron die het BRONREGISTER kent', () => {
    for (const [sleutel, def] of Object.entries(taakregister())) {
      assert.ok(Object.hasOwn(BRONREGISTER, def.bron),
        `taak ${sleutel} noemt bron '${def.bron}' en die staat niet in BRONREGISTER`);
    }
  });
});

describe('§35 · elke taak leest zijn eigen register zonder fout', () => {
  test('elk gecommit register van een BESTAND-taak bestaat en wordt goedgekeurd', async () => {
    const reg = taakregister();
    let gemeten = 0;
    for (const [sleutel, def] of Object.entries(reg)) {
      if (def.ophaalwijze !== OPHAALSOORT.BESTAND) continue;
      assert.ok(existsSync(join(WORTEL, def.dataset)), `${sleutel}: ${def.dataset} bestaat niet`);
      const op = await def.ophalen();
      assert.equal(op.verzoeken, 0, `${sleutel} doet verzoeken naar buiten voor een bestandslezing`);
      const v = def.valideren(op.waarde);
      assert.equal(v.ok, true,
        `${sleutel} keurt zijn eigen gecommitte register af: ${JSON.stringify(v.fouten)}. `
        + 'Een taak die elke nacht op zijn eigen bestand rood gaat, is geen aansluiting.');
      gemeten += 1;
    }
    assert.ok(gemeten > 0, 'er is geen enkele BESTAND-taak gemeten');
  });

  test('de drie nieuwe validaties keuren een KAPOTTE waarde af', () => {
    /* DE NEGATIEVE PROEF. Een validatie die alles goedkeurt, laat een halve
       dataset de actuele versie worden. */
    assert.equal(valideerRegelingen({}).ok, false);
    assert.equal(valideerRegelingen({ regelingen: [{ naam: 'zonder sleutel' }] }).ok, false);
    assert.equal(valideerPrijsstaffels({ posten: [], groepen: {} }).ok, false);
    assert.equal(
      valideerPrijsstaffels({ groepen: { a: {} }, posten: [{ sleutel: 'x', groep: 'bestaat-niet' }] }).ok,
      false,
    );
    assert.equal(valideerTerreinen({ per_gemeente: {} }).ok, false);
    assert.equal(
      valideerTerreinen({ per_gemeente: { 1507: [{ rin: 1 }] }, licentie: 'CC0', peiljaren: {} }).ok,
      false,
      'een register zonder peiljaren hoort te worden afgekeurd: deze bron mengt peiljaren',
    );
  });

  test('een cyclus over de nieuwe taken draait groen en zonder verzoeken naar buiten', async () => {
    const werkmap = mkdtempSync(join(tmpdir(), 'aansluiting-'));
    await grondleg({ werkmap });
    /* DE NIEUWE TAKEN WORDEN GEZOCHT OP EIGENSCHAP en niet bij naam genoemd:
       elke BESTAND-taak van een bron die vóór deze ronde geen taak had. */
    const reg = taakregister();
    const nieuw = Object.keys(reg).filter((s) => ['koop_sru', 'rvo_subsidies'].includes(reg[s].bron));
    assert.ok(nieuw.length > 0);
    const r = await draaiCyclus({
      werkmap, graaf: GRAAF, cyclusId: `as${process.pid}`,
      register: alleen(reg, nieuw), afgeleideLagen: false,
    });
    assert.equal(r.oordeel, 'PASS', JSON.stringify(r.mislukkingen || r.waarom || ''));
    assert.equal(r.uitkomsten.length, nieuw.length);
    assert.equal(r.verzoeken_naar_buiten, 0, 'een bestandslezing hoort nul verzoeken naar buiten te kosten');
    for (const u of r.uitkomsten) assert.ok(u.hash, `${u.taaksleutel} kreeg geen bronversie`);
  });
});

describe('§35 · wat er NIET is aangesloten, is per bron verklaard', () => {
  test('elke niet-aangesloten bron draagt een van de zes gronden, en de grond past bij de meting', () => {
    for (const r of stand().rijen) {
      if (r.stand === AANSLUITING.AANGESLOTEN) {
        assert.ok(r.taaksleutels.length > 0, `${r.bron} heet aangesloten zonder taak`);
        continue;
      }
      assert.equal(r.taaksleutels.length, 0, `${r.bron} heeft een taak en heet niet aangesloten`);
      if (r.stand === AANSLUITING.GEEN_SLEUTEL) {
        assert.ok(BRONREGISTER[r.bron].secretnaam,
          `${r.bron} staat op GEEN_SLEUTEL en vraagt geen geheim`);
      }
      if (r.stand === AANSLUITING.UITGESCHAKELD) {
        assert.equal(BRONREGISTER[r.bron].vaste_status, 'UITGESCHAKELD',
          `${r.bron} heet uitgeschakeld en het register zegt dat niet`);
      }
      if (r.stand === AANSLUITING.GEEN_AFNEMER) {
        assert.equal(r.modules, 0, `${r.bron} heet zonder afnemer en raakt ${r.modules} module(s)`);
      }
    }
  });

  test('een bron die het register op UITGESCHAKELD zet, wordt niet aangesloten', () => {
    /* GEMETEN GEVAL: `capaciteitskaart` mag volgens RECHTEN wél worden
       OPGEVRAAGD (per_gebruiksvorm.OPVRAGING staat op TOEGESTAAN via
       /api/download/), en `tennet` staat in het register vast op UITGESCHAKELD
       met "alle rechten voorbehouden" als grond. Die twee mogen niet door
       elkaar lopen: een vaste status in het register weegt zwaarder dan een
       route die technisch bestaat. */
    const uit = Object.entries(BRONREGISTER).filter(([, b]) => b.vaste_status === 'UITGESCHAKELD');
    assert.ok(uit.length > 0, 'geen enkele bron staat vast op UITGESCHAKELD; dan meet deze toets niets');
    const a = stand();
    for (const [sleutel] of uit) {
      const r = a.rijen.find((x) => x.bron === sleutel);
      assert.equal(r.stand, AANSLUITING.UITGESCHAKELD);
      assert.match(r.waarom, /UITGESCHAKELD/);
    }
  });
});
