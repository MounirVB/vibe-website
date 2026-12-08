/* ============================================================================
   POORT — DE NALEVINGSSTAND VAN §10 (A8), MET EEN NEGATIEVE PROEF PER EINDSTAND
   ----------------------------------------------------------------------------
   WAT DEZE POORT MEET. §10 maakt van "alle 25 bronnen aangesloten" een vraag
   met drie geldige antwoorden: een bron MET afnemer moet automatisch kunnen
   worden geactualiseerd, een ongebruikte bron hoeft niet te synchroniseren, en
   een bron zonder toegang blijft voorbereid en gedeactiveerd. Gemeten worden
   daarom vier EIGENSCHAPPEN en geen aantallen:

     1. elke bron draagt een eindstand ÉN een leesbare grond;
     2. geen enkele bron staat op NALEEFT NIET;
     3. geen enkele bron staat op NIET GEMETEN — "ik kon het niet lezen" is geen
        geldige eindstand, en zonder deze eis zou de poort groen worden door een
        bron die niet beoordeeld is;
     4. elke eindstand die als GELDIG wordt geboekt, is ook werkelijk te
        bereiken EN te verlaten.

   ER STAAT HIER GEEN 25, GEEN 8 EN GEEN BRONSLEUTEL IN EEN EIS. Acht keer heeft
   een toets in deze boom de reparatie tegengehouden die hij moest bewaken,
   telkens omdat er een aantal of een vindplaats in stond. De bronnen in de
   gemeten gevallen hieronder worden gezocht op EIGENSCHAP.

   EN ELKE GELDIGE EINDSTAND HEEFT EEN NEGATIEVE PROEF. Dat is de les van deze
   ronde: §10 maakt vier standen die eerst "geen taak, en hier is waarom"
   betekenden tot GELDIGE EINDSTAND. Een laag die een bron in zo'n stand duwt,
   maakt de poort groen zonder iets te repareren. Daarom wordt per stand
   gemeten dat hij vuurt wanneer hij hoort te vuren en zwijgt wanneer de
   voorwaarde wegvalt.
   ========================================================================== */
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';

import { naleving, NALEVING, dossierVolledig, viaAfgeleide, veertien, VEERTIEN } from '../naleving.mjs';
import { aansluiting, taakregister, AANSLUITING } from '../taken.mjs';
import { BRONREGISTER } from '../../../rapport/integratiebeheer.mjs';
import { bouwGraaf } from '../../graaf.mjs';

let GRAAF;
before(() => { GRAAF = bouwGraaf(); });

const stand = (opties = {}) => naleving({ register: BRONREGISTER, graaf: GRAAF, ...opties });

/**
 * Een graaf met één verzonnen bron erbij, bovenop de echte.
 *
 * DE ECHTE GRAAF WORDT NIET VERVANGEN MAAR UITGEBREID, zodat de 24 andere
 * bronnen in deze proeven hun gemeten stand houden. Een volledig verzonnen
 * graaf zou elke stand verzinnen en dan meet de proef zichzelf.
 */
function graafMet(sleutel, { modules = [], datasets = [], adapters = [] } = {}) {
  const bronnen = new Map(GRAAF.bronnen);
  bronnen.set(sleutel, { modules, datasets, adapters });
  const ds = new Map(GRAAF.datasets);
  for (const p of datasets) if (!ds.has(p)) ds.set(p, { dataset: p, gelezen_door: [], geschreven_door: [], bestaat: true });
  return { ...GRAAF, bronnen, datasets: ds };
}

describe('§10 · elke bron draagt een eindstand en een grond', () => {
  test('geen enkele bron zonder grond, en elke eindstand is er een die deze laag kent', () => {
    const n = stand();
    assert.equal(n.zonder_grond, 0);
    assert.equal(n.rijen.length, Object.keys(BRONREGISTER).length,
      'elke bron uit het bronregister hoort precies één keer in de nalevingsstand te staan');
    for (const r of n.rijen) {
      assert.ok(Object.values(NALEVING).includes(r.eindstand), `${r.bron} draagt eindstand '${r.eindstand}'`);
      assert.ok(r.grond && r.grond.length >= 20, `${r.bron} draagt geen bruikbare grond`);
      assert.ok([true, false, null].includes(r.naleeft), `${r.bron} draagt naleeft '${r.naleeft}'`);
    }
  });

  test('geen enkele bron staat op NALEEFT NIET', () => {
    const open = stand().rijen.filter((r) => r.naleeft === false);
    assert.deepEqual(open.map((r) => `${r.bron} (${r.eindstand})`), [],
      'deze bronnen hebben een afnemer en toegang en toch geen actualisatieroute');
  });

  test('geen enkele bron staat op NIET GEMETEN', () => {
    /* DEZE EIS IS DE HELFT VAN DE WAARDE VAN DEZE POORT. Zonder haar is elke
       bron waarvan de ophaalroute niet is gemeten, stil als "in orde" te
       boeken — en dat is precies het defect dat deze laag heeft gevonden. */
    const blind = stand().rijen.filter((r) => r.naleeft === null);
    assert.deepEqual(blind.map((r) => `${r.bron}: ${r.grond.slice(0, 70)}`), [],
      'van deze bronnen is niet gemeten hoe zij zouden worden geactualiseerd');
  });

  test('`eis_gehaald` is waar en wordt onwaar zodra één bron niet naleeft', () => {
    assert.equal(stand().eis_gehaald, true);
    /* DE NEGATIEVE PROEF OP HET SAMENVATTENDE VELD ZELF. Een bron met twee
       afnemers, geen register, geen adapter en geen gedekte dataset hoort
       NIET_GEMETEN te zijn, en dan hoort `eis_gehaald` om te vallen. Zonder
       deze proef kan dat veld een constante `true` zijn. */
    const verzonnen = { ...BRONREGISTER, proefbron_zonder_route: { naam: 'Proefbron (toets)' } };
    const n = naleving({
      register: verzonnen,
      graaf: graafMet('proefbron_zonder_route', {
        modules: [{ module: 'samenvatting', via_datasets: ['data/nergens/niet-ververst.json'] }],
      }),
    });
    const r = n.rijen.find((x) => x.bron === 'proefbron_zonder_route');
    assert.equal(r.eindstand, NALEVING.NIET_GEMETEN);
    assert.equal(r.naleeft, null);
    assert.equal(n.eis_gehaald, false, '`eis_gehaald` hoort om te vallen op een bron die niet is gemeten');
    assert.equal(n.niet_gemeten, 1);
  });
});

describe('§10 · elke geldige eindstand is te bereiken én te verlaten', () => {
  test('AUTOMATISCH valt om tot AAN_TE_SLUITEN zodra de taak weg is', () => {
    /* DE NEGATIEVE PROEF VAN DE BELANGRIJKSTE STAND, en zij is dezelfde proef
       als in aansluiting.test.mjs maar op het §10-oordeel: een bron met een
       afnemer en een gecommit register die zijn taak verliest, hoort NIET in
       een geldige eindstand terug te komen. Zonder deze proef zou een laag die
       alles op NIET_SYNCHRONISEREND zet, groen zijn. */
    const volledig = taakregister();
    const n = stand();
    let gemeten = 0;
    for (const r of n.rijen.filter((x) => x.eindstand === NALEVING.AUTOMATISCH)) {
      const a = aansluiting({ register: BRONREGISTER, graaf: GRAAF, taken: volledig })
        .rijen.find((x) => x.bron === r.bron);
      if (!a.modules || !a.registers) continue;
      const zonder = Object.fromEntries(
        Object.entries(volledig).filter(([, def]) => def.bron !== r.bron)
      );
      const uit = naleving({ register: BRONREGISTER, graaf: GRAAF, taken: zonder });
      const nu = uit.rijen.find((x) => x.bron === r.bron);
      assert.equal(nu.eindstand, NALEVING.AAN_TE_SLUITEN,
        `${r.bron} raakt ${a.modules} module(s) en heeft ${a.registers} eigen register(s); zonder taak `
        + `hoort hij als gat terug te komen en hij komt op '${nu.eindstand}'`);
      assert.equal(nu.naleeft, false);
      assert.equal(uit.eis_gehaald, false);
      gemeten += 1;
    }
    assert.ok(gemeten > 0, 'geen enkele automatisch geactualiseerde bron heeft een afnemer én een eigen '
      + 'register; dan meet deze proef niets');
  });

  test('NIET_SYNCHRONISEREND vuurt alleen zonder afnemer, en draagt de voorwaarde die daarna geldt', () => {
    const n = stand();
    const ongebruikt = n.rijen.filter((r) => r.eindstand === NALEVING.NIET_SYNCHRONISEREND);
    assert.ok(ongebruikt.length > 0, 'geen enkele ongebruikte bron; dan meet deze proef niets');
    for (const r of ongebruikt) {
      assert.equal(r.afnemers, 0, `${r.bron} heet ongebruikt en draagt ${r.afnemers} afnemer(s)`);
      assert.equal(r.adapters, 0, `${r.bron} heet ongebruikt en draagt ${r.adapters} adapter(s)`);
      assert.equal(r.naleeft, true);
    }
    /* DE BEVINDING VAN DEZE RONDE, ALS EIGENSCHAP. Een ongebruikte bron die een
       geheim VRAAGT, mag niet als openstaande externe toegang lezen — §19 wil
       geen toegangsvraag die niet aantoonbaar noodzakelijk is — maar het geheim
       mag ook niet verdwijnen. Het hoort dus in `voorwaarde_bij_afnemer`. */
    const metGeheim = ongebruikt.filter((r) => BRONREGISTER[r.bron].secretnaam);
    assert.ok(metGeheim.length > 0,
      'geen enkele ongebruikte bron vraagt een geheim; dan meet deze proef de volgorde niet');
    for (const r of metGeheim) {
      assert.notEqual(r.eindstand, NALEVING.VOORBEREID_GEDEACTIVEERD,
        `${r.bron} heeft geen afnemer; dan is het ontbrekende geheim niet de bindende grond`);
      assert.ok(r.voorwaarde_bij_afnemer && r.voorwaarde_bij_afnemer.includes(BRONREGISTER[r.bron].secretnaam),
        `${r.bron} verliest zijn voorwaarde uit het dossier; dan stuit een afnemer die er later bijkomt `
        + 'op een onbekende drempel');
    }
  });

  test('een ongebruikte bron MET afnemer en zonder sleutel komt op VOORBEREID_GEDEACTIVEERD', () => {
    /* DE NEGATIEVE PROEF VAN DE VOLGORDE HIERBOVEN. Zij staat hier omdat de
       afnemervraag vóór de sleutelvraag is gezet: dat mag de sleutelvraag niet
       onbereikbaar maken. Gemeten op een bron die een afnemer KRIJGT. */
    const metGeheim = Object.entries(BRONREGISTER).find(([, b]) => b.secretnaam);
    assert.ok(metGeheim, 'geen enkele bron in het register vraagt een geheim');
    const [sleutel, b] = metGeheim;
    const graaf = graafMet(sleutel, {
      modules: [{ module: 'samenvatting', via_datasets: [] }],
      datasets: ['data/proef/eigen-register-van-deze-toets.json'],
    });
    const uit = naleving({ register: BRONREGISTER, graaf, omgeving: {} });
    const r = uit.rijen.find((x) => x.bron === sleutel);
    assert.equal(r.eindstand, NALEVING.VOORBEREID_GEDEACTIVEERD,
      `${sleutel} heeft nu een afnemer en een register en geen sleutel; dat is de gedeactiveerde stand`);
    assert.ok(r.dossier, 'de gedeactiveerde stand hoort zijn dossier mee te dragen');
    assert.ok(r.dossier.voorwaarde.includes(b.secretnaam));

    /* EN HIJ VERLAAT DIE STAND ZODRA HET GEHEIM ER IS. Staat die grond als
       tekst in een tabel, dan beweegt hij niet mee en valt dit om. */
    const met = naleving({ register: BRONREGISTER, graaf, omgeving: { [b.secretnaam]: 'proefsleutel' } });
    const na = met.rijen.find((x) => x.bron === sleutel);
    assert.notEqual(na.eindstand, NALEVING.VOORBEREID_GEDEACTIVEERD,
      `${sleutel} blijft gedeactiveerd terwijl het geheim in de omgeving staat`);
    assert.equal(na.eindstand, NALEVING.AAN_TE_SLUITEN,
      'met afnemer, register en sleutel is dit een gat en geen eindstand');
  });

  test('UITGESCHAKELD_RECHTEN eist een rechtengrond en geen activeringsopbrengst', () => {
    const uit = Object.entries(BRONREGISTER).filter(([, b]) => b.vaste_status === 'UITGESCHAKELD');
    assert.ok(uit.length > 0, 'geen enkele bron staat vast op UITGESCHAKELD; dan meet deze proef niets');
    const n = stand();
    for (const [sleutel] of uit) {
      const r = n.rijen.find((x) => x.bron === sleutel);
      assert.equal(r.eindstand, NALEVING.UITGESCHAKELD_RECHTEN);
      assert.equal(r.naleeft, true, `${sleutel} draagt een rechtengrond en hoort daarmee na te leven`);
      assert.ok(r.rechtengrond, `${sleutel} staat dicht zonder dat de grond in de rij staat`);
    }
    /* DE NEGATIEVE PROEF: zonder grond is hij niet gedeactiveerd maar vergeten.
       GEMETEN OP HET REGISTER ZELF en niet op een verzonnen bron, zodat deze
       proef dezelfde weg aflegt als de echte. */
    const [sleutel] = uit[0];
    const zonderGrond = { ...BRONREGISTER, [sleutel]: { ...BRONREGISTER[sleutel], vaste_reden: null } };
    const r2 = naleving({ register: zonderGrond, graaf: GRAAF }).rijen.find((x) => x.bron === sleutel);
    assert.equal(r2.eindstand, NALEVING.UITGESCHAKELD_RECHTEN);
    assert.equal(r2.naleeft, false, 'een bron die zonder grond dicht staat, hoort niet na te leven');
  });

  test('PER_AANVRAAG vuurt op een GEMETEN adapter en niet op het ontbreken van een register', () => {
    /* DEZE PROEF STOND OP DE LEVENDE STAND EN DAT KON NIET BLIJVEN. Zij eiste
       `perAanvraag.length > 0` uit de werkelijke nalevingsstand, en werd daarmee
       rood op 5 december 2026 toen de vier per-aanvraagbronnen een eigen taak
       kregen (G-f8af5d27): zij zijn nu AUTOMATISCH, en die stand komt vóór
       PER_AANVRAAG. Een toets die een categorie LEEG verbiedt, houdt precies de
       aansluiting tegen die hij hoort te bewaken.

       HET MECHANISME WORDT WEL GEMETEN, en nu op een geconstrueerd geval in
       plaats van op de populatie: een bron met een gemeten adapter en zonder
       eigen register, zonder taak. Dat is per definitie de PER_AANVRAAG-stand,
       en de stand blijft zo bereikbaar zodra een nieuwe adapterbron wordt
       gebouwd. */
    const bron = 'pdok_bag_wfs';
    assert.ok(BRONREGISTER[bron]?.adapter,
      `${bron} hoort een adapter in het bronregister te dragen; anders meet deze proef iets anders`);

    /* ZONDER TAAK EN ZONDER EIGEN REGISTER, en die tweede helft is op
       8 december 2026 nodig geworden.

       WAT ER VERANDERDE. De premisse hier was: "de 358 datasets die de graaf
       aan deze bron hangt zijn alle 358 onze eigen gebiedsprofielen, dus
       `registers` is nul". Dat was waar tot `scripts/seo/haal-panden.mjs`
       `data/bedrijventerreinen/panden.json` schreef — een EIGEN register van
       deze bron. Daarmee werd de stand AAN_TE_SLUITEN ("er is iets te
       synchroniseren én iets dat omvalt als het niet gebeurt"), en die stand
       is juist: de poort heeft het gat gevonden en de taak `terreinpanden` is
       er daarop gekomen.

       DE PROEF MEET NOG HETZELFDE MECHANISME, maar nu op een geconstrueerd
       geval dat de werkelijkheid niet meer tegenspreekt: dezelfde bron, zonder
       taak EN met een graaf waarin zij geen eigen register draagt. Dat is per
       definitie PER_AANVRAAG, en de stand blijft zo bereikbaar zodra er een
       nieuwe adapterbron wordt gebouwd. */
    const zonderTaak = Object.fromEntries(
      Object.entries(taakregister()).filter(([, def]) => def.bron !== bron)
    );
    const info = GRAAF.bronnen.get(bron);
    const graafZonderRegister = {
      ...GRAAF,
      bronnen: new Map([
        ...GRAAF.bronnen,
        [bron, { ...info, datasets: (info.datasets || []).filter((d) => !d.startsWith('data/bedrijventerreinen/')) }],
      ]),
    };
    const metAdapter = naleving({ register: BRONREGISTER, graaf: graafZonderRegister, taken: zonderTaak })
      .rijen.find((x) => x.bron === bron);
    assert.equal(metAdapter.eindstand, NALEVING.PER_AANVRAAG,
      `${bron} draagt een gemeten adapter en geen register van zichzelf; zonder taak hoort dat `
      + `PER_AANVRAAG te zijn en het is '${metAdapter.eindstand}' — ${metAdapter.grond}`);
    assert.equal(metAdapter.naleeft, true);
    assert.ok(metAdapter.adapters > 0 || BRONREGISTER[bron].adapter,
      'per aanvraag bevraagd zonder adapter is geen gemeten route');

    /* DE NEGATIEVE PROEF, EN ZIJ MEET HET DEFECT DAT DEZE LAAG MOEST VOORKOMEN:
       zonder adapter is "geen register" géén eindstand. Dezelfde bron, met zijn
       adapters weggehaald, hoort op NIET_GEMETEN te komen. */
    const zonderAdapter = graafMet(bron, { modules: [{ module: 'samenvatting', via_datasets: [] }] });
    const register = { ...BRONREGISTER, [bron]: { ...BRONREGISTER[bron], adapter: null } };
    const r = naleving({ register, graaf: zonderAdapter, taken: zonderTaak })
      .rijen.find((x) => x.bron === bron);
    assert.equal(r.eindstand, NALEVING.NIET_GEMETEN,
      'zonder gemeten adapter is "geen register" geen geldige eindstand maar een niet-meting');
    assert.equal(r.naleeft, null);
  });

  test('VIA_AFGELEIDE eist dat ELKE dataset van de afnemer door een taak wordt ververst', () => {
    const n = stand();
    const via = n.rijen.filter((r) => r.eindstand === NALEVING.VIA_AFGELEIDE);
    assert.ok(via.length > 0, 'geen enkele bron loopt via een afgeleide; dan meet deze proef niets');
    const ververst = new Set(Object.values(taakregister()).map((d) => d.dataset));
    for (const r of via) {
      const paden = (GRAAF.bronnen.get(r.bron)?.modules || []).flatMap((m) => m.via_datasets || []);
      assert.ok(paden.length > 0, `${r.bron} heet via een afgeleide gedekt en draagt geen via_datasets`);
      for (const p of paden) {
        assert.ok(ververst.has(p), `${r.bron} bereikt zijn afnemer via ${p} en geen taak ververst dat bestand`);
      }
    }
    /* DE NEGATIEVE PROEF OP DE STRENGHEID: één ongedekte dataset erbij en deze
       stand hoort te verdwijnen. Een `some` in plaats van een `every` zou hier
       groen blijven, en dan verouderd precies dat ene deel stil. */
    const extra = graafMet(via[0].bron, {
      modules: [
        ...(GRAAF.bronnen.get(via[0].bron)?.modules || []),
        { module: 'kansen', via_datasets: ['data/nergens/niet-ververst.json'] },
      ],
    });
    const r = naleving({ register: BRONREGISTER, graaf: extra }).rijen.find((x) => x.bron === via[0].bron);
    assert.equal(r.eindstand, NALEVING.NIET_GEMETEN,
      'één dataset zonder taak en deze bron is niet meer via een afgeleide gedekt');
  });
});

describe('§10 · de twee hulpfuncties dragen hun eigen grens', () => {
  test('`dossierVolledig` eist een voorwaarde EN een opbrengst', () => {
    assert.equal(dossierVolledig({ secretnaam: 'X', bij_activering: 'iets' }).volledig, true);
    assert.equal(dossierVolledig({ secretnaam: 'X' }).volledig, false, 'zonder opbrengst is het geen dossier');
    assert.equal(dossierVolledig({ bij_activering: 'iets' }).volledig, false, 'zonder voorwaarde is er geen handeling');
    assert.equal(dossierVolledig({}).volledig, false);
    assert.equal(dossierVolledig({ secretnaam: 'X', bij_activering: '   ' }).volledig, false,
      'witruimte is geen opbrengst');
    assert.equal(dossierVolledig({ secretnaam: 'X' }).ontbreekt.length, 1);
  });

  test('`viaAfgeleide` is een `every` en geen `some`, en een lege lijst dekt niets', () => {
    const ververst = new Set(['a.json', 'b.json']);
    assert.equal(viaAfgeleide(['a.json'], ververst).ok, true);
    assert.equal(viaAfgeleide(['a.json', 'b.json'], ververst).ok, true);
    assert.equal(viaAfgeleide(['a.json', 'c.json'], ververst).ok, false);
    assert.deepEqual(viaAfgeleide(['a.json', 'c.json'], ververst).mist, ['c.json']);
    assert.equal(viaAfgeleide([], ververst).ok, false, 'geen dataset is geen dekking');
    assert.equal(viaAfgeleide(null, ververst).ok, false);
  });
});

describe('§10 · de veertien onderdelen die de paragraaf met naam noemt', () => {
  test('alle veertien staan er, elk één keer, en elk met een vindplaats of null', () => {
    assert.equal(VEERTIEN.length, 14, '§10 noemt veertien onderdelen');
    const namen = VEERTIEN.map((v) => v.wat);
    assert.equal(new Set(namen).size, namen.length, 'een onderdeel staat twee keer in de lijst');
    assert.deepEqual(VEERTIEN.map((v) => v.nr), [...Array(14)].map((_, i) => i + 1));
  });

  test('een onderdeel zonder meegegeven uitslag is NIET GEMETEN en niet false', () => {
    /* DRIETALLIG, EN DIT IS DE PROEF DAT HET DAT WERKELIJK IS. Een lege meting
       die alles op `false` zet, leest als "veertien gaten"; een lege meting die
       alles op `true` zet, leest als een afgeronde paragraaf. Beide zijn
       onwaar. */
    const leeg = veertien({});
    assert.equal(leeg.onderdelen, 14);
    assert.equal(leeg.niet_gemeten, 14);
    assert.equal(leeg.draait, 0);
    assert.equal(leeg.draait_niet, 0);
    assert.equal(leeg.alles_draait, false);
    for (const r of leeg.rijen) assert.equal(r.draait, null);
  });

  test('de stand komt uit de meegegeven uitslag en niet uit een verwachting', () => {
    const s34 = VEERTIEN.filter((v) => v.bron === 's34').map((v) => ({ nr: v.punt, wat: v.wat, stand: 'DRAAIT' }));
    const s35 = VEERTIEN.filter((v) => v.bron === 's35').map((v) => ({ nr: v.punt, wat: v.wat, toestand: 'DRAAIT' }));
    const vol = veertien({ s34, s35, monitoring: true });
    assert.equal(vol.alles_draait, true);
    assert.equal(vol.niet_gemeten, 0);
    /* EN ÉÉN PUNT OP DRAAIT_NIET SLAAT DOOR NAAR HET GEHEEL. Zonder deze proef
       kan `alles_draait` een constante zijn. */
    const kapot = veertien({
      s34: s34.map((p, i) => (i === 0 ? { ...p, stand: 'DRAAIT_NIET' } : p)), s35, monitoring: true,
    });
    assert.equal(kapot.alles_draait, false);
    assert.equal(kapot.draait_niet, 1);
    /* en monitoring zonder laag is NIET GEMETEN, niet "draait niet" */
    const zonder = veertien({ s34, s35 });
    assert.equal(zonder.niet_gemeten, 1);
    assert.equal(zonder.rijen.find((r) => r.wat === 'Monitoring').draait, null);
  });
});

describe('§10 · de nalevingsstand hangt aan de aansluitstand en loopt er niet van weg', () => {
  test('elke bron met een taak is AUTOMATISCH, en elke AUTOMATISCH heeft een taak', () => {
    const a = aansluiting({ register: BRONREGISTER, graaf: GRAAF });
    const n = stand();
    for (const r of a.rijen) {
      const m = n.rijen.find((x) => x.bron === r.bron);
      if (r.stand === AANSLUITING.AANGESLOTEN) {
        assert.equal(m.eindstand, NALEVING.AUTOMATISCH, `${r.bron} heeft een taak en heet niet automatisch`);
      }
      if (m.eindstand === NALEVING.AUTOMATISCH) {
        assert.ok(m.taaksleutels.length > 0, `${r.bron} heet automatisch zonder taak`);
      }
    }
  });
});
