/* ============================================================================
   HET ALARMPAD — §9 'Monitoring', PROD-06
   ----------------------------------------------------------------------------
   WAT DIT BEWAAKT, EN WAAROM HET DE VORM HEEFT DIE HET HEEFT.

   `scripts/release/deploymentplan.mjs` meldde van de zestien §59-onderdelen
   precies één NIET VOORBEREID: *"er is geen alarmPAD in de acquisitiemotor:
   niets in api/ verstuurt een melding wanneer de wachtrij vastloopt of een bron
   uitvalt."* Deze toets meet dat die twee bewakingen bestaan, dat zij
   MEEBEWEGEN met de werkelijke stand, en — het belangrijkste — dat er niets
   wordt verstuurd zolang er geen bestemming is.

   GEEN STOPWATCH. Er wordt nergens op een klok gewacht: `keurAlarm()` is puur
   en `mag()` krijgt `nu` als parameter. Een toets die op een demping van een
   uur wacht, meet de machine en niet de regel.

   GEEN NETWERK EN GEEN ECHTE ONTVANGER. De mailadapter wordt NAGEBOOTST met
   een object dat `stuurOpvolging()` draagt; er gaat geen verzoek naar Resend en
   er staat nergens een echt e-mailadres. §21: geen echte klantcommunicatie
   zonder productiebevoegdheid — en een alarmmail is weliswaar intern, maar een
   toets hoort hem niet te versturen.
   ========================================================================== */
import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  GRENZEN, BEWAKINGEN, ONTVANGERVARIABELE, STANDAARD_WACHT_MS,
  grenzen, keurAlarm, mag, bericht, meldAlarm, startAlarmwacht, _vergeetMeldingen,
} from '../rapport/alarm.js';
import { GEVOLG } from '../../scripts/rapport/integratiebeheer.mjs';

/** Een wachtrij met alleen wat `keurAlarm()` leest. */
const rij = (toestand) => ({ toestand: () => toestand });

/** Een mailadapter die vastlegt in plaats van verstuurt. */
function nepMail({ ok = true } = {}) {
  const verzonden = [];
  return {
    verzonden,
    async stuurOpvolging(bericht_) {
      verzonden.push(bericht_);
      return ok ? { ok: true, adapter: 'test', id: `test-${verzonden.length}` } : { ok: false, fout: 'proef' };
    },
  };
}

const GOEDE_RIJ = { diepte: 0, uitzonderingen: 0 };

beforeEach(() => { _vergeetMeldingen(); });

describe('A · de grenzen zijn een keuze MET een grond, en configureerbaar (§9)', () => {
  test('A1 · elke grens draagt een naam, een plafond, wat zij begrenst en waarom', () => {
    assert.ok(GRENZEN.length > 0);
    for (const g of GRENZEN) {
      assert.match(g.naam, /^ALARM_[A-Z0-9_]+$/, `${g.naam} is geen ALARM_-variabele`);
      assert.equal(typeof g.standaard, 'number');
      assert.ok(g.standaard > 0, `${g.naam} heeft geen positieve standaard`);
      assert.ok(g.max > g.standaard, `${g.naam} heeft geen plafond boven de standaard`);
      assert.ok(g.wat && g.wat.length > 10, `${g.naam} zegt niet wat zij begrenst`);
      /* DE GROND IS DE EIS VAN §9. Een conservatieve startwaarde zonder reden
         is een getal dat niemand kan bijstellen zonder te gokken. */
      assert.ok(g.grond && g.grond.length > 40, `${g.naam} draagt geen grond`);
    }
  });

  test('A2 · geen twee grenzen dragen dezelfde naam', () => {
    assert.equal(new Set(GRENZEN.map((g) => g.naam)).size, GRENZEN.length);
  });

  test('A3 · de omgeving verzet een grens werkelijk, en onleesbaar valt terug', () => {
    const oud = process.env.ALARM_RIJDIEPTE;
    try {
      process.env.ALARM_RIJDIEPTE = '3';
      assert.equal(grenzen().ALARM_RIJDIEPTE, 3);
      /* ONLEESBAAR IS GEEN NUL. `grensUitOmgeving()` waarschuwt en houdt de
         standaard; een grens van 0 zou elk verzoek laten alarmeren. */
      process.env.ALARM_RIJDIEPTE = 'misschien';
      const def = GRENZEN.find((g) => g.naam === 'ALARM_RIJDIEPTE');
      assert.equal(grenzen().ALARM_RIJDIEPTE, def.standaard);
    } finally {
      if (oud === undefined) delete process.env.ALARM_RIJDIEPTE; else process.env.ALARM_RIJDIEPTE = oud;
    }
  });

  test('A4 · de twee bewakingen van de deploymentmeting staan er, bij naam', () => {
    assert.deepEqual([...BEWAKINGEN].sort(), ['bronnen', 'wachtrij']);
  });
});

describe('B · het oordeel is drietallig, en `null` is nooit "geen alarm"', () => {
  test('B1 · zonder wachtrij en zonder bronnen is er NIETS gemeten', () => {
    const u = keurAlarm({});
    assert.equal(u.alarm, null, 'een laag die niets kan zien, hoort geen "geen alarm" te melden');
    assert.deepEqual([...u.niet_gemeten].sort(), ['bronnen', 'wachtrij']);
  });

  test('B2 · een toestand ZONDER diepte en zonder uitzonderingen is NIET GEMETEN en geen lege rij', () => {
    const u = keurAlarm({ toestand: { volhardt: true }, bronnen: [] });
    const w = u.bewakingen.find((b) => b.bewaking === 'wachtrij');
    assert.equal(w.alarm, null, 'een toestand zonder getallen las als een lege rij');
  });

  test('B3 · een rustige rij en geen omvallende bron: gemeten, en geen alarm', () => {
    const u = keurAlarm({ toestand: GOEDE_RIJ, bronnen: [] });
    assert.equal(u.alarm, false);
    assert.deepEqual(u.niet_gemeten, []);
  });

  test('B4 · een volle rij geeft alarm, met het getal EN de grens in de reden', () => {
    const g = grenzen();
    const u = keurAlarm({ toestand: { diepte: g.ALARM_RIJDIEPTE, uitzonderingen: 0 }, bronnen: [] });
    assert.equal(u.alarm, true);
    assert.match(u.redenen.join(' '), new RegExp(String(g.ALARM_RIJDIEPTE)));
  });

  test('B5 · net ONDER de grens is geen alarm — de grens is een grens', () => {
    const g = grenzen();
    const u = keurAlarm({ toestand: { diepte: g.ALARM_RIJDIEPTE - 1, uitzonderingen: 0 }, bronnen: [] });
    assert.equal(u.alarm, false, 'de bewaking ging af onder haar eigen grens');
  });

  test('B6 · ALLEEN het zwaarste brongevolg alarmeert', () => {
    /* EEN VERSE WERKBOOM HEEFT HET HALVE BRONREGISTER OP NOOIT STAAN. Zou een
       lichter gevolg alarmeren, dan gaat dit alarm elke dag af en wordt het
       binnen een week weggefilterd. */
    const licht = keurAlarm({
      toestand: GOEDE_RIJ,
      bronnen: [
        { bron: 'ibis', status: 'NOOIT', gevolg: GEVOLG.MODULE_LEEG },
        { bron: 'cbs', status: 'NOOIT', gevolg: GEVOLG.DEGRADEERT },
      ],
    });
    assert.equal(licht.alarm, false, 'een bron die een blad kost, alarmeerde als een storing');

    const zwaar = keurAlarm({
      toestand: GOEDE_RIJ,
      bronnen: [{ bron: 'bag', status: 'NOOIT', gevolg: GEVOLG.RAPPORT_VALT_OM }],
    });
    assert.equal(zwaar.alarm, true);
    assert.match(zwaar.redenen.join(' '), /bag/);
    assert.match(zwaar.redenen.join(' '), /ONVOLDOENDE_DATA/);
  });

  test('B7 · een onleesbare integratiestaat is NIET GEMETEN en geen "geen bron valt om"', () => {
    const u = keurAlarm({ toestand: GOEDE_RIJ, bronnen: null });
    const b = u.bewakingen.find((x) => x.bewaking === 'bronnen');
    assert.equal(b.alarm, null);
    /* en het samenvattende oordeel is dan nog wél gemeten, want de rij is dat */
    assert.equal(u.alarm, false);
  });
});

describe('C · de demping staat per AANLEIDING en niet per melding', () => {
  test('C1 · dezelfde aanleiding mag niet twee keer binnen de demping', () => {
    const nu = 1_700_000_000_000;
    assert.equal(mag('bronnen:bag', { nu, demping: 1000 }).mag, true);
    /* `mag()` zet niets; de demping wordt pas gezet bij een geslaagde
       aanbieding in `meldAlarm()`. Dat is met opzet: een mislukte verzending
       mag het alarm niet een uur het zwijgen opleggen. */
    assert.equal(mag('bronnen:bag', { nu, demping: 1000 }).mag, true);
  });

  test('C2 · een ANDERE aanleiding wordt niet gedempt, want dat is nieuw nieuws', async () => {
    const nu = 1_700_000_000_000;
    const mail = nepMail();
    const omgeving = { [ONTVANGERVARIABELE]: 'intern@proef.invalid', ALARM_DEMPING_MS: '3600000' };

    const een = await meldAlarm({
      wachtrij: rij({ diepte: 9999, uitzonderingen: 0 }), mail, omgeving, nu, staat: null,
    });
    assert.equal(een.verstuurd, true, een.waarom);

    /* dezelfde aanleiding, binnen de demping: niet opnieuw */
    const twee = await meldAlarm({
      wachtrij: rij({ diepte: 9999, uitzonderingen: 0 }), mail, omgeving, nu: nu + 1000, staat: null,
    });
    assert.equal(twee.verstuurd, false);
    assert.match(twee.waarom, /demping/);

    /* een andere aanleiding (nu ook de uitzonderingen) komt er direct door */
    const drie = await meldAlarm({
      wachtrij: rij({ diepte: 9999, uitzonderingen: 9999 }), mail, omgeving, nu: nu + 2000, staat: null,
    });
    assert.equal(drie.verstuurd, true, drie.waarom);
    assert.equal(mail.verzonden.length, 2);
  });

  test('C3 · na de demping mag dezelfde aanleiding weer', async () => {
    const nu = 1_700_000_000_000;
    const mail = nepMail();
    const omgeving = { [ONTVANGERVARIABELE]: 'intern@proef.invalid', ALARM_DEMPING_MS: '1000' };
    const toestand = { diepte: 9999, uitzonderingen: 0 };
    assert.equal((await meldAlarm({ wachtrij: rij(toestand), mail, omgeving, nu, staat: null })).verstuurd, true);
    assert.equal((await meldAlarm({ wachtrij: rij(toestand), mail, omgeving, nu: nu + 500, staat: null })).verstuurd, false);
    assert.equal((await meldAlarm({ wachtrij: rij(toestand), mail, omgeving, nu: nu + 1500, staat: null })).verstuurd, true);
  });

  test('C4 · een MISLUKTE verzending zet de demping NIET', async () => {
    /* ANDERS ZWIJGT DE MONITORING precies wanneer er iets mis is: een kapotte
       verzendweg zou het alarm een uur lang dempen. */
    const nu = 1_700_000_000_000;
    const mail = nepMail({ ok: false });
    const omgeving = { [ONTVANGERVARIABELE]: 'intern@proef.invalid', ALARM_DEMPING_MS: '3600000' };
    const toestand = { diepte: 9999, uitzonderingen: 0 };
    const een = await meldAlarm({ wachtrij: rij(toestand), mail, omgeving, nu, staat: null });
    assert.equal(een.verstuurd, false);
    const twee = await meldAlarm({ wachtrij: rij(toestand), mail, omgeving, nu: nu + 10, staat: null });
    assert.equal(twee.verstuurd, false);
    /* de tweede poging is WEL gedaan — de weigering kwam van de adapter en
       niet van de demping */
    assert.equal(twee.waarom, null, `de tweede poging werd gedempt: ${twee.waarom}`);
    assert.equal(mail.verzonden.length, 2);
  });
});

describe('D · er gaat niets naar buiten zonder bestemming en zonder verzendweg', () => {
  test('D1 · ZONDER bestemming is de melding VOORBEREID en niet verstuurd', async () => {
    const mail = nepMail();
    const u = await meldAlarm({
      wachtrij: rij({ diepte: 9999, uitzonderingen: 0 }), mail, omgeving: {}, staat: null,
    });
    assert.equal(u.verstuurd, false);
    assert.match(u.waarom, new RegExp(ONTVANGERVARIABELE));
    assert.equal(mail.verzonden.length, 0, 'er is toch een bericht aangeboden');
    /* HET ALARM ZELF IS WEL GEMETEN. Geen bestemming is geen reden om de
       meting te laten vervallen; dat is het verschil tussen een voorbereide
       activering en een stille mislukking. */
    assert.equal(u.uitslag.alarm, true);
  });

  test('D2 · ZONDER mailadapter idem, met die reden', async () => {
    const u = await meldAlarm({
      wachtrij: rij({ diepte: 9999, uitzonderingen: 0 }),
      mail: null,
      omgeving: { [ONTVANGERVARIABELE]: 'intern@proef.invalid' },
      staat: null,
    });
    assert.equal(u.verstuurd, false);
    assert.match(u.waarom, /geen verzendweg/);
  });

  test('D3 · zonder alarm wordt er NIETS aangeboden, ook met bestemming en adapter', async () => {
    const mail = nepMail();
    const u = await meldAlarm({
      wachtrij: rij(GOEDE_RIJ), mail,
      omgeving: { [ONTVANGERVARIABELE]: 'intern@proef.invalid' },
      staat: null,
    });
    assert.equal(u.verstuurd, false);
    assert.equal(u.waarom, 'geen alarm');
    assert.equal(mail.verzonden.length, 0);
  });

  test('D4 · met NIETS gemeten wordt er ook niets verstuurd', async () => {
    const mail = nepMail();
    const u = await meldAlarm({
      wachtrij: null, mail, omgeving: { [ONTVANGERVARIABELE]: 'intern@proef.invalid' }, staat: null,
    });
    assert.equal(u.verstuurd, false);
    assert.equal(u.waarom, 'niets gemeten');
  });

  test('D5 · het bericht draagt de bewakingen, de grenzen en GEEN klantgegeven', () => {
    const u = keurAlarm({ toestand: { diepte: 9999, uitzonderingen: 9999 }, bronnen: [] });
    const b = bericht(u, { omgeving: { PUBLIEKE_BASIS: 'https://proef.invalid' } });
    assert.match(b.onderwerp, /acquisitiemotor/);
    for (const naam of GRENZEN.map((g) => g.naam)) {
      assert.ok(b.tekst.includes(naam), `de grens ${naam} staat niet in het bericht`);
    }
    assert.match(b.tekst, /WACHTRIJ/);
    assert.match(b.tekst, /BRONNEN/);
    /* GEEN RAPPORT-ID EN GEEN ADRES. Dit gaat over de motor. */
    assert.ok(!/rapport_id|@/.test(b.tekst.replace('https://proef.invalid', '')),
      `het bericht draagt een identificatie of een adres: ${b.tekst}`);
  });

  test('D6 · de wacht geeft zijn interval terug, laat het proces niet open en is te stoppen', () => {
    const w = startAlarmwacht({ wachtrij: rij(GOEDE_RIJ), mail: nepMail(), intervalMs: 50 });
    try {
      assert.equal(w.intervalMs, 50);
      assert.equal(typeof w.stop, 'function');
    } finally {
      w.stop();
    }
    /* en de standaard komt uit de module en niet uit een getal in server.js */
    assert.ok(STANDAARD_WACHT_MS >= 60000, 'een wacht die vaker dan per minuut meet, is ruis');
  });

  test('D7 · een gooiende mailadapter legt de wacht niet om', async () => {
    const kapot = { async stuurOpvolging() { throw new Error('de verzendweg is weg'); } };
    const u = await meldAlarm({
      wachtrij: rij({ diepte: 9999, uitzonderingen: 0 }),
      mail: kapot,
      omgeving: { [ONTVANGERVARIABELE]: 'intern@proef.invalid' },
      staat: null,
    }).catch((e) => ({ gegooid: e.message }));
    /* `meldAlarm()` hoort niet te gooien: zij wordt uit een interval
       aangeroepen. De fout van de adapter komt als uitkomst terug. */
    assert.ok(!u.gegooid, `meldAlarm gooide: ${u.gegooid}`);
    assert.equal(u.verstuurd, false);
    assert.match(u.waarom, /gooide/);
    /* EN DE DEMPING IS NIET GEZET, zodat de volgende cyclus het opnieuw
       probeert in plaats van een uur te zwijgen over een kapotte verzendweg. */
    assert.equal(mag(u.aanleiding, { demping: 3600000 }).mag, true);
  });
});
