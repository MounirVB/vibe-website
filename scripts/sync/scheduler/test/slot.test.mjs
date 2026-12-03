/* ============================================================================
   TOETS — HET SLOT OP DE WERKMAP (§12): GELIJKTIJDIGHEID, ONDERBREKING EN
   EEN OVERNAME DIE NIET BLOKKEERT
   ----------------------------------------------------------------------------
   WAT HIER WERKELIJK WORDT GEMETEN, en waarom het niet in één proces kan.

   Uitsluiting TUSSEN PROCESSEN is niet in één proces te bewijzen. Twee
   `draaiCyclus()`-aanroepen in dezelfde Node-instantie delen de
   gebeurtenislus, de modulestaat en de hartslagtimer; dat zij elkaar niet in
   de weg zitten, zegt niets over twee losse processen die hetzelfde
   bestandssysteem delen. Daarom draaien de scherpste toetsen hier in
   KINDPROCESSEN, elk met hun eigen werkmap in de systeemtijdelijke map.

   DE VIER EIGENSCHAPPEN DIE §12 EIST, en waar zij hier staan:

     twee gelijktijdige workers      'twee processen, één werkmap'
     procesonderbreking tijdens
       een actieve taak              'kill -9 halverwege een taak'
     herstel zonder corruptie en
       ZONDER PERMANENTE BLOKKADE    'het achtergebleven slot blokkeert niet'
     verlopen slot + overname        'een verlopen lease gaat naar precies één
                                      kandidaat'

   WAT DEZE TOETS NIET DOET. Er wordt geen proces op naam of patroon gezocht en
   gedood. Elke `kill` hier gaat naar een pid die deze toets zelf heeft
   gestart; op deze machine staan tientallen werkbomen en een toets die op
   `-f next` of een procesnaam zoekt, treft die van iemand anders. En er gaat
   geen enkel verzoek naar buiten: elke bron komt uit een gecommit bestand of
   uit een synthetische mutatie daarop.

   EN ER WORDT NIET MET EEN WACHTTIJD GESYNCHRONISEERD. Elke afstemming tussen
   de processen loopt over een BESTAAND BESTAND met een deadline eromheen. Een
   toets die op `sleep 300` vertrouwt, is intermitterend, en een
   intermitterende toets leert de lezer opnieuw draaien in plaats van kijken.
   ========================================================================== */
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync, writeFileSync, readFileSync, existsSync, readdirSync, rmSync, statSync,
} from 'node:fs';
import { tmpdir, hostname } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { grondleg, draaiCyclus } from '../scheduler.mjs';
import {
  opslag, journaal, REGEL, TAAKSTATUS, actueleVersie, leesTaak,
} from '../opslag.mjs';
import {
  SLOT, neemSlot, vernieuwSlot, geefSlotVrij, leesSlot, leeftHouder, slotpad,
} from '../slot.mjs';
import { bouwGraaf } from '../../graaf.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const SCHEDULER = join(HIER, '..');

let GRAAF;
before(() => { GRAAF = bouwGraaf(); });

const verseMap = () => mkdtempSync(join(tmpdir(), 'sync-slot-'));
let teller = 0;
const cyclusnaam = () => `sl${process.pid}x${(teller += 1)}`;

/** Wachten op een bestand, met een deadline. Geen vaste wachttijd. */
async function wachtOpBestand(pad, wat, maxMs = 60000) {
  const t0 = Date.now();
  while (!existsSync(pad)) {
    if (Date.now() - t0 > maxMs) throw new Error(`${wat}: ${pad} kwam niet binnen ${maxMs} ms`);
    await new Promise((klaar) => { const t = setTimeout(klaar, 10); t.unref?.(); });
  }
  return pad;
}

const lees = (pad) => JSON.parse(readFileSync(pad, 'utf8'));

/**
 * EEN PID DIE AANTOONBAAR NIET BESTAAT, en hij wordt niet verzonnen.
 *
 * Een getal als 999999 uit de lucht halen zou kunnen botsen met een levend
 * proces van een andere sessie; dan meet deze toets het tegendeel van wat hij
 * beweert. Daarom wordt er een kindproces gestart dat meteen eindigt: zijn pid
 * is daarna met zekerheid weg.
 */
function dodePid() {
  const k = spawnSync(process.execPath, ['-e', 'process.exit(0)']);
  assert.equal(k.status, 0, 'het hulpproces moest met 0 eindigen');
  assert.ok(Number.isInteger(k.pid) && k.pid > 0, 'het hulpproces moet een pid hebben gehad');
  return k.pid;
}

/* ==========================================================================
   1 · HET SLOT ZELF
   ========================================================================== */

describe('het slot op de werkmap', () => {
  test('een vrij slot wordt genomen, en een tweede kandidaat krijgt BEZET', () => {
    const o = opslag({ werkmap: verseMap() });
    const een = neemSlot(o, { cyclus: 'c-een' });
    assert.equal(een.ok, true, 'het eerste proces hoort het slot te krijgen');
    assert.equal(een.overgenomen, null, 'er was niets om over te nemen');
    assert.ok(existsSync(slotpad(o)), 'het slotbestand hoort op schijf te staan');

    const twee = neemSlot(o, { cyclus: 'c-twee' });
    assert.equal(twee.ok, false, 'EEN TWEEDE CYCLUS MAG NIET BINNEN zolang de eerste leeft');
    assert.equal(twee.reden, 'BEZET');
    assert.match(twee.waarom, /c-een/, 'de weigering moet zeggen wie het slot houdt');
    assert.equal(twee.houder.token, een.token);

    assert.ok(journaal(o, { soort: REGEL.SLOT_GENOMEN }).regels.length, 'SLOT_GENOMEN hoort in het journaal');
    assert.ok(journaal(o, { soort: REGEL.SLOT_GEWEIGERD }).regels.length,
      'EEN GEWEIGERDE CYCLUS MOET IN HET JOURNAAL STAAN. Een cyclus die niet heeft gedraaid en dat '
      + 'nergens opschrijft, leest voor een beheerder als een cyclus die er nooit was.');
  });

  test('een VERLOPEN lease gaat over, en een levende niet', () => {
    const o = opslag({ werkmap: verseMap() });
    const nu = 1_000_000;
    const een = neemSlot(o, { cyclus: 'kort', nu, houdbaarheidMs: 2000 });
    assert.equal(een.ok, true);

    const tevroeg = neemSlot(o, { cyclus: 'tevroeg', nu: nu + 1999 });
    assert.equal(tevroeg.ok, false, 'één milliseconde vóór het verlopen is de lease nog geldig');
    assert.equal(tevroeg.reden, 'BEZET');

    const over = neemSlot(o, { cyclus: 'over', nu: nu + 2000 });
    assert.equal(over.ok, true, 'op het moment van verlopen mag de lease over');
    assert.ok(over.overgenomen, 'de overname hoort gemeld te worden en niet stil te gebeuren');
    assert.equal(over.overgenomen.cyclus, 'kort');
    assert.equal(leesSlot(o).houder.token, over.token, 'het slot staat nu op de nieuwe houder');
    assert.ok(journaal(o, { soort: REGEL.SLOT_OVERGENOMEN }).regels.length);
  });

  test('een houder die AANTOONBAAR weg is, blokkeert niet tot zijn lease verloopt', () => {
    const o = opslag({ werkmap: verseMap() });
    const weg = dodePid();
    /* Een lease die nog een uur geldig is, maar van een proces dat niet meer
       bestaat. Zonder de levensmeting zou de scheduler hier een uur dichtstaan. */
    writeFileSync(slotpad(o), `${JSON.stringify({
      token: 'token-van-een-weggevallen-proces',
      pid: weg,
      hostnaam: hostname(),
      cyclus: 'weggevallen',
      verloopt_ms: Date.now() + 60 * 60 * 1000,
      verloopt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    }, null, 2)}\n`);

    const r = neemSlot(o, { cyclus: 'opvolger' });
    assert.equal(r.ok, true, 'EEN DODE HOUDER MAG DE SCHEDULER NIET DICHTZETTEN');
    assert.match(r.overgenomen.waarom, /aantoonbaar weg/);
    assert.match(r.overgenomen.waarom, new RegExp(`pid ${weg}`),
      'de reden moet de GEMETEN pid noemen; "het proces bestaat niet meer" zonder pid is een bewering');
  });

  test('leeftHouder() meet alleen wat hij kan meten', () => {
    const weg = dodePid();
    const dood = leeftHouder({ pid: weg, hostnaam: hostname() });
    assert.deepEqual(
      { gemeten: dood.gemeten, leeft: dood.leeft },
      { gemeten: true, leeft: false },
    );
    const zelf = leeftHouder({ pid: process.pid, hostnaam: hostname() });
    assert.deepEqual({ gemeten: zelf.gemeten, leeft: zelf.leeft }, { gemeten: true, leeft: true });

    /* OP EEN ANDERE MACHINE IS EEN PID GEEN MEETWAARDE. Dit is het verschil
       tussen `false` en NIET GEMETEN, en het moet apart staan: zou een pid van
       een andere host als "dood" lezen, dan neemt deze machine een lease over
       die aan de andere kant nog loopt. */
    const elders = leeftHouder({ pid: process.pid, hostnaam: `${hostname()}-een-andere-machine` });
    assert.equal(elders.gemeten, false);
    assert.equal(elders.leeft, null);
    assert.match(elders.waarom, /andere machine|zegt hier niets/);

    const zonder = leeftHouder({ hostnaam: hostname() });
    assert.equal(zonder.gemeten, false, 'een slot zonder pid is niet te meten');
    assert.equal(zonder.leeft, null);
  });

  test('een LEEG en een ONLEESBAAR slotbestand zijn niet hetzelfde als GEEN, en blokkeren niet', () => {
    const o = opslag({ werkmap: verseMap() });
    assert.equal(leesSlot(o).staat, 'GEEN');

    writeFileSync(slotpad(o), '');
    assert.equal(leesSlot(o).staat, 'LEEG', 'nul bytes is een eigen staat');
    const naLeeg = neemSlot(o, { cyclus: 'na-leeg' });
    assert.equal(naLeeg.ok, true, 'een nul-byte slot is een omgevallen proces en geen eeuwige blokkade');
    assert.match(naLeeg.overgenomen.waarom, /nul bytes/);

    geefSlotVrij(o, naLeeg.token);
    writeFileSync(slotpad(o), '{dit is geen json');
    assert.equal(leesSlot(o).staat, 'ONLEESBAAR');
    const naStuk = neemSlot(o, { cyclus: 'na-stuk' });
    assert.equal(naStuk.ok, true);
    assert.match(naStuk.overgenomen.waarom, /geen leesbare lease/);

    /* EEN SLOT MET BYTES MAAR ZONDER TOKEN IS OOK ONLEESBAAR. Zonder deze
       regel zou `{}` als houder gelden met `token: undefined`, en dan slaagt
       `vernieuwSlot(o, undefined)` van wie dan ook. */
    geefSlotVrij(o, naStuk.token);
    writeFileSync(slotpad(o), '{"pid": 1}');
    assert.equal(leesSlot(o).staat, 'ONLEESBAAR');
  });

  test('vrijgeven en verlengen lukken alleen met het eigen token', () => {
    const o = opslag({ werkmap: verseMap() });
    const een = neemSlot(o, { cyclus: 'houder' });
    assert.equal(een.ok, true);

    const vreemd = geefSlotVrij(o, 'een-token-dat-niet-in-het-bestand-staat');
    assert.equal(vreemd.ok, false);
    assert.equal(vreemd.reden, 'NIET_DE_HOUDER');
    assert.ok(existsSync(slotpad(o)),
      'HET SLOT MAG NIET WEG ZIJN. Een proces dat zijn lease kwijt was, zou hier het slot van de '
      + 'nieuwe houder weghalen — en dan staat de werkmap open terwijl er een cyclus loopt.');

    const vreemdeVerlenging = vernieuwSlot(o, 'een-token-dat-niet-in-het-bestand-staat');
    assert.equal(vreemdeVerlenging.ok, false);
    assert.equal(vreemdeVerlenging.reden, 'NIET_DE_HOUDER');

    const eigen = vernieuwSlot(o, een.token, { nu: 5_000_000 });
    assert.equal(eigen.ok, true);
    assert.equal(eigen.houder.verloopt_ms, 5_000_000 + SLOT.houdbaarheid_ms);

    assert.equal(geefSlotVrij(o, een.token).ok, true);
    assert.equal(existsSync(slotpad(o)), false, 'de eigen houder mag het slot wél weghalen');
    assert.ok(journaal(o, { soort: REGEL.SLOT_VRIJGEGEVEN }).regels.length);
    assert.ok(journaal(o, { soort: REGEL.SLOT_KWIJT }).regels.length,
      'een poging van een niet-houder hoort als SLOT_KWIJT in het journaal');
  });
});

/* ==========================================================================
   2 · TWEE PROCESSEN, ÉÉN WERKMAP
   ========================================================================== */

/** Het kindproces dat een cyclus draait en halverwege de stage blijft staan. */
function schrijfVasthouder(werkmap) {
  const script = join(werkmap, 'vasthouder.mjs');
  writeFileSync(script, `
    import { writeFileSync, existsSync } from 'node:fs';
    const { draaiCyclus } = await import(${JSON.stringify(join(SCHEDULER, 'scheduler.mjs'))});
    const { mutatieregister, proefmutatie, alleen } = await import(${JSON.stringify(join(SCHEDULER, 'proefopstelling.mjs'))});
    const [werkmap, cyclusId, sentinel, vrijgave, uitpad] = process.argv.slice(2);
    const reg = alleen(mutatieregister(proefmutatie), 'bestuurlijke_gebieden');
    const r = await draaiCyclus({
      werkmap,
      cyclusId,
      register: reg,
      grenzen: { pogingen: 1 },
      afgeleideLagen: false,
      herberekenProfielen: false,
      haken: {
        naStageren: async () => {
          writeFileSync(sentinel, String(process.pid));
          if (!vrijgave) { await new Promise(() => {}); }
          while (!existsSync(vrijgave)) {
            await new Promise((k) => { const t = setTimeout(k, 10); t.unref?.(); });
          }
        },
      },
    });
    if (uitpad) writeFileSync(uitpad, JSON.stringify(r, null, 2));
  `);
  return script;
}

/** Het kindproces dat gewoon een cyclus probeert te draaien. */
function schrijfTweedeCyclus(werkmap) {
  const script = join(werkmap, 'tweede.mjs');
  writeFileSync(script, `
    import { writeFileSync } from 'node:fs';
    const { draaiCyclus } = await import(${JSON.stringify(join(SCHEDULER, 'scheduler.mjs'))});
    const { mutatieregister, proefmutatie, alleen } = await import(${JSON.stringify(join(SCHEDULER, 'proefopstelling.mjs'))});
    const [werkmap, cyclusId, uitpad] = process.argv.slice(2);
    const reg = alleen(mutatieregister(proefmutatie), 'bestuurlijke_gebieden');
    const r = await draaiCyclus({
      werkmap, cyclusId, register: reg, grenzen: { pogingen: 1 },
      afgeleideLagen: false, herberekenProfielen: false,
    });
    writeFileSync(uitpad, JSON.stringify(r, null, 2));
  `);
  return script;
}

describe('twee processen, één werkmap', () => {
  test('de tweede cyclus draait NIET en raakt de levende stage van de eerste niet aan', async () => {
    const werkmap = verseMap();
    await grondleg({ werkmap });
    const o = opslag({ werkmap });
    const hashVoor = actueleVersie(o, 'bestuurlijke_gebieden').hash;

    const sentinel = join(werkmap, 'A-staat-stil');
    const vrijgave = join(werkmap, 'A-mag-door');
    const uitA = join(werkmap, 'A-verslag.json');
    const uitB = join(werkmap, 'B-verslag.json');

    const kindA = spawn(process.execPath, [
      schrijfVasthouder(werkmap), werkmap, 'cA', sentinel, vrijgave, uitA,
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
    let foutA = '';
    kindA.stderr.on('data', (d) => { foutA += d; });
    const klaarA = new Promise((k) => kindA.on('exit', (code) => k(code)));

    try {
      /* A staat nu tussen het stageren en het bevestigen: zijn stagebestand
         LEEFT en zijn taak staat op UITVOEREND. Precies het moment waarop de
         oude code de tweede cyclus zijn werk liet vernielen. */
      await wachtOpBestand(sentinel, 'A moest zijn stage bereiken');
      const pidA = Number(readFileSync(sentinel, 'utf8'));

      const kindB = spawnSync(process.execPath, [
        schrijfTweedeCyclus(werkmap), werkmap, 'cB', uitB,
      ], { encoding: 'utf8' });
      assert.equal(kindB.status, 0, `B moest netjes eindigen; stderr: ${kindB.stderr}`);

      const B = lees(uitB);

      /* DE EERSTE TWEE BEWERINGEN ZIJN DE KERN, en ze staan vooraan omdat zij
         de SCHADE meten en niet een veld in een verslag: het gestageerde
         bestand van A moet er nog liggen en zijn taak moet nog op UITVOEREND
         staan. Precies die twee gingen in de oude code om. */
      const stagemap = join(werkmap, 'bronnen', 'bestuurlijke_gebieden', 'stage');
      assert.deepEqual(readdirSync(stagemap), ['cA-bestuurlijke_gebieden.json'],
        'DE LEVENDE STAGE VAN A IS WEGGESCHOVEN. De herstelstap van de tweede cyclus verklaart elk '
        + 'bestand onder stage/ een weesbestand; dat mag alleen als niemand anders in deze werkmap '
        + 'bezig is.');
      assert.equal(leesTaak(o, 'cA-bestuurlijke_gebieden').status, TAAKSTATUS.UITVOEREND,
        'de taak van A staat nog op UITVOEREND en is niet ONDERBROKEN verklaard');

      assert.equal(B.gedraaid, false,
        'DE TWEEDE CYCLUS MAG NIET DRAAIEN. Draait hij wel, dan verklaart zijn herstelstap de LEVENDE '
        + 'stage van de eerste cyclus een weesbestand en schuift hij hem naar onderbroken/.');
      assert.equal(B.slot.gehouden, false);
      assert.equal(B.slot.reden, 'BEZET');
      assert.equal(B.slot.houder.pid, pidA, 'de weigering moet de pid van de echte houder noemen');
      assert.equal(B.oordeel, 'FAIL',
        'EEN CYCLUS DIE NIET HEEFT GEDRAAID HEET NIET PASS. Twee cycli die beide PASS melden terwijl '
        + 'er één is mislukt, is precies de meting die deze reparatie heeft uitgelokt.');
      assert.equal(B.aangeboden.length, 0, 'B heeft geen enkele taak aangeboden');
      assert.deepEqual(B.herstel.weesstages, [], 'en zijn herstelstap heeft niets opgeruimd');
    } finally {
      writeFileSync(vrijgave, 'door');
      const code = await klaarA;
      assert.equal(code, 0, `A moest netjes eindigen; stderr: ${foutA}`);
    }

    const A = lees(uitA);
    assert.equal(A.oordeel, 'PASS', `A hoort te slagen; reden: ${JSON.stringify(A.oordeel_waarom)}`);
    assert.equal(A.mislukkingen.length, 0,
      'A mag niet mislukken op "bevestiging geweigerd" voor een bron die nooit weg was');
    assert.equal(A.dode_letters, 0, 'en er hoort geen dode letter te liggen');

    /* DE SCHERPSTE MEETWAARDE: de hash in het verslag en de hash in
       `actueel.json` moeten dezelfde zijn. Bij overlap waren zij dat niet. */
    const naHash = actueleVersie(o, 'bestuurlijke_gebieden').hash;
    assert.equal(naHash, A.uitkomsten[0].hash,
      'actueel.json moet de versie van de cyclus dragen die hem heeft bevestigd');
    assert.notEqual(naHash, hashVoor, 'de synthetische mutatie hoort een nieuwe versie te geven');

    const verworpen = journaal(o, { soort: REGEL.VERSIE_VERWORPEN }).regels;
    assert.deepEqual(verworpen, [],
      'ER MAG GEEN ENKELE VERSIE ZIJN VERWORPEN. Elke VERSIE_VERWORPEN hier is een levende stage die '
      + 'door een tweede proces is weggeschoven.');
  });
});

/* ==========================================================================
   3 · PROCESONDERBREKING TIJDENS EEN ACTIEVE TAAK
   ========================================================================== */

describe('kill -9 halverwege een taak', () => {
  test('het achtergebleven slot blokkeert de volgende cyclus NIET, en de gegevens blijven heel', async () => {
    const werkmap = verseMap();
    await grondleg({ werkmap });
    const o = opslag({ werkmap });
    const hashVoor = actueleVersie(o, 'bestuurlijke_gebieden').hash;

    const sentinel = join(werkmap, 'C-staat-stil');
    const kindC = spawn(process.execPath, [
      schrijfVasthouder(werkmap), werkmap, 'cC', sentinel, '', '',
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
    const klaarC = new Promise((k) => kindC.on('exit', (code, sig) => k({ code, sig })));

    await wachtOpBestand(sentinel, 'C moest zijn stage bereiken');
    const pidC = Number(readFileSync(sentinel, 'utf8'));
    assert.equal(pidC, kindC.pid, 'de sentinel hoort de pid van mijn eigen kindproces te dragen');

    /* ALLEEN DEZE PID, die deze toets zelf heeft gestart. Geen patroon, geen
       naam, geen `pkill`. */
    process.kill(pidC, 'SIGKILL');
    const eindeC = await klaarC;
    assert.equal(eindeC.sig, 'SIGKILL', `C moest door SIGKILL eindigen; werd ${JSON.stringify(eindeC)}`);

    /* HET SLOT IS BLIJVEN LIGGEN. Dat is de valkuil van elk slot: een `kill -9`
       slaat elke opruiming over, dus er is geen `finally` die hem weghaalt. */
    assert.ok(existsSync(slotpad(o)),
      'na een kill -9 hoort er een slotbestand te zijn blijven liggen; anders meet de volgende '
      + 'bewering de overname niet');
    const achtergebleven = leesSlot(o);
    assert.equal(achtergebleven.staat, 'HOUDER');
    assert.equal(achtergebleven.houder.pid, pidC);

    /* EN DE VOLGENDE CYCLUS KOMT GEWOON BINNEN. */
    const r = await draaiCyclus({
      werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), afgeleideLagen: false, herberekenProfielen: false,
    });
    assert.equal(r.gedraaid, true,
      'EEN ACHTERGEBLEVEN SLOT MAG DE SCHEDULER NIET VOOR ALTIJD DICHTZETTEN');
    assert.ok(r.slot.overgenomen, 'de overname hoort in het verslag te staan');
    assert.match(r.slot.overgenomen.waarom, new RegExp(`pid ${pidC}`),
      'en zij hoort te zeggen WAT er is gemeten: deze pid bestaat niet meer');
    assert.ok(journaal(o, { soort: REGEL.SLOT_OVERGENOMEN }).regels.length);

    /* HERSTEL ZONDER CORRUPTIE: de wees gaat naar onderbroken/, de volledige
       versie blijft de actuele, en de onderbroken taak draagt een GEMETEN reden
       in plaats van de oude bewering. */
    assert.equal(r.herstel.weesstages.length, 1, 'de weesstage van C hoort te zijn opgeruimd');
    assert.equal(r.herstel.weesstages[0].taak_id, 'cC-bestuurlijke_gebieden');
    assert.equal(readdirSync(join(werkmap, 'bronnen', 'bestuurlijke_gebieden', 'onderbroken')).length, 1);
    assert.deepEqual(r.herstel.taken.map((t) => t.taak_id), ['cC-bestuurlijke_gebieden']);
    assert.equal(leesTaak(o, 'cC-bestuurlijke_gebieden').status, TAAKSTATUS.ONDERBROKEN);
    assert.match(leesTaak(o, 'cC-bestuurlijke_gebieden').waarom, /GEMETEN/,
      'DE REDEN MOET EEN METING ZIJN. De oude tekst luidde "het proces dat hem uitvoerde bestaat niet '
      + 'meer" en dat was nooit gemeten: herstel() kent geen pid.');
    assert.match(leesTaak(o, 'cC-bestuurlijke_gebieden').waarom, new RegExp(`pid ${pidC}`));

    const na = actueleVersie(o, 'bestuurlijke_gebieden');
    assert.ok(na?.hash, 'er hoort nog een actuele versie te zijn');
    assert.equal(r.oordeel, 'PASS', `de herstelcyclus hoort te slagen; reden: ${JSON.stringify(r.oordeel_waarom)}`);
    assert.notEqual(hashVoor, undefined);
  });
});

/* ==========================================================================
   4 · DE OVERNAME ZELF, MET TWEE KANDIDATEN TEGELIJK
   ========================================================================== */

describe('een verlopen lease gaat naar precies één kandidaat', () => {
  test('twee processen nemen tegelijk over en er wint er één', async () => {
    const werkmap = verseMap();
    const o = opslag({ werkmap });
    const weg = dodePid();

    /* EEN LEASE DIE ZOWEL VERLOPEN IS ALS VAN EEN DOOD PROCES. Dat is de
       toestand waarin twee kandidaten tegelijk een recht op overname zien. */
    writeFileSync(slotpad(o), `${JSON.stringify({
      token: 'de-verlopen-lease',
      pid: weg,
      hostnaam: hostname(),
      cyclus: 'weggevallen',
      verloopt_ms: Date.now() - 1000,
      verloopt: new Date(Date.now() - 1000).toISOString(),
    }, null, 2)}\n`);

    const script = join(werkmap, 'kandidaat.mjs');
    writeFileSync(script, `
      import { writeFileSync, existsSync } from 'node:fs';
      const { opslag } = await import(${JSON.stringify(join(SCHEDULER, 'opslag.mjs'))});
      const { neemSlot } = await import(${JSON.stringify(join(SCHEDULER, 'slot.mjs'))});
      const [werkmap, naam, gereedpad, startpad, uitpad] = process.argv.slice(2);
      const o = opslag({ werkmap });
      writeFileSync(gereedpad, naam);
      const deadline = Date.now() + 60000;
      while (!existsSync(startpad)) { if (Date.now() > deadline) throw new Error('startschot kwam niet'); }
      const r = neemSlot(o, { cyclus: naam });
      writeFileSync(uitpad, JSON.stringify({
        naam, pid: process.pid, ok: r.ok, reden: r.reden || null, token: r.token || null,
        overgenomen: r.overgenomen || null,
      }, null, 2));
    `);

    const startpad = join(werkmap, 'startschot');
    const kandidaten = ['k1', 'k2'].map((naam) => {
      const gereed = join(werkmap, `${naam}-gereed`);
      const uit = join(werkmap, `${naam}-uit.json`);
      const kind = spawn(process.execPath, [script, werkmap, naam, gereed, startpad, uit], {
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let fout = '';
      kind.stderr.on('data', (d) => { fout += d; });
      return {
        naam, gereed, uit, kind, fout: () => fout, klaar: new Promise((k) => kind.on('exit', (c) => k(c))),
      };
    });

    /* BEIDE KANDIDATEN MOETEN AL DRAAIEN vóór het startschot. Anders meet deze
       toets twee processen die elkaar niet eens zijn tegengekomen. */
    for (const k of kandidaten) await wachtOpBestand(k.gereed, `${k.naam} moest zich melden`);
    writeFileSync(startpad, 'nu');
    for (const k of kandidaten) {
      assert.equal(await k.klaar, 0, `${k.naam} moest netjes eindigen; stderr: ${k.fout()}`);
    }

    const uitslagen = kandidaten.map((k) => lees(k.uit));
    const winnaars = uitslagen.filter((u) => u.ok);
    assert.equal(winnaars.length, 1,
      `PRECIES ÉÉN WINNAAR. Gemeten: ${JSON.stringify(uitslagen.map((u) => [u.naam, u.ok, u.reden]))}. `
      + 'Twee winnaars betekent dat de overname op "schrijven en terugleze" leunt in plaats van op een '
      + 'mapcreatie die maar één keer kan slagen.');
    const verliezer = uitslagen.find((u) => !u.ok);
    assert.ok(['OVERNAME_VERLOREN', 'BEZET', 'LEASE_VERANDERDE'].includes(verliezer.reden),
      `de verliezer hoort een benoemde reden te hebben, niet ${verliezer.reden}`);
    assert.equal(leesSlot(o).houder.token, winnaars[0].token,
      'het slot op schijf hoort van de winnaar te zijn');
    assert.match(winnaars[0].overgenomen.waarom, /aantoonbaar weg|verliep/);

    /* HET OVERNAMEREGISTER: één map per lease, en die map is de uitsluiting. */
    const overnames = readdirSync(join(werkmap, 'slot-overnames'));
    assert.equal(overnames.length, 1,
      `er hoort precies één overnamesleutel te zijn aangemaakt; gemeten ${JSON.stringify(overnames)}`);
    assert.ok(statSync(join(werkmap, 'slot-overnames', overnames[0])).isDirectory());
  });
});

/* ==========================================================================
   5 · WAT ER GEBEURT ALS DE LEASE TIJDENS DE CYCLUS WEGVALT
   ========================================================================== */

describe('een lease die tijdens de cyclus wordt afgepakt', () => {
  test('de cyclus meldt dat, en heet niet PASS', async () => {
    const werkmap = verseMap();
    await grondleg({ werkmap });
    const o = opslag({ werkmap });

    /* HET SLOT WORDT MIDDEN IN DE CYCLUS OP EEN ANDER TOKEN GEZET — dat is wat
       een te lang stilgestaan proces van buiten overkomt. De haak `naStageren`
       is het enige punt waar een toets dat kan doen zonder iets te doden. */
    const r = await draaiCyclus({
      werkmap,
      graaf: GRAAF,
      cyclusId: cyclusnaam(),
      afgeleideLagen: false,
      herberekenProfielen: false,
      slotHoudbaarheidMs: 2000,
      haken: {
        naStageren: async () => {
          writeFileSync(slotpad(o), `${JSON.stringify({
            token: 'een-andere-houder', pid: process.pid, hostnaam: hostname(),
            cyclus: 'de-nieuwe-houder',
            verloopt_ms: Date.now() + 60000, verloopt: new Date(Date.now() + 60000).toISOString(),
          }, null, 2)}\n`);
          /* Wachten tot de hartslag één keer heeft getikt; dat is de plek waar
             de verlenging mislukt. De deadline houdt de toets eindig. */
          const deadline = Date.now() + 30000;
          while (!journaal(o, { soort: REGEL.SLOT_KWIJT }).regels.length) {
            if (Date.now() > deadline) throw new Error('de hartslag heeft binnen 30 s niet gemerkt dat de lease weg was');
            await new Promise((k) => { const t = setTimeout(k, 20); t.unref?.(); });
          }
        },
      },
    });

    assert.ok(r.slot.kwijtgeraakt.length,
      'EEN HARTSLAG DIE ZIJN EIGEN MISLUKKING INSLIKT, IS ERGER DAN GEEN HARTSLAG: dan staat het slot '
      + 'op naam van een ander en denkt dit proces nog dat het alleen is.');
    assert.equal(r.slot.kwijtgeraakt[0].reden, 'NIET_DE_HOUDER');
    assert.equal(r.oordeel, 'FAIL');
    assert.ok(r.oordeel_waarom.some((x) => /slot/.test(x)), `reden ontbreekt: ${JSON.stringify(r.oordeel_waarom)}`);

    /* EN HET SLOT VAN DE NIEUWE HOUDER STAAT ER NOG. Dit proces mag het niet
       weghalen in zijn `finally`. */
    assert.equal(leesSlot(o).houder.token, 'een-andere-houder');
    rmSync(slotpad(o), { force: true });
  });
});
