/* ============================================================================
   TOETS — DE VOLLEDIGE CYCLUS, AANTOONBAAR (§43)
   ----------------------------------------------------------------------------
   Acht stappen, en elk ervan heeft hier een eigen bewering:

     1. een bronversie wijzigt
     2. de scheduler detecteert het
     3. de gegevens worden gevalideerd
     4. de afhankelijke entiteiten worden geïdentificeerd via de BESTAANDE graaf
     5. de relevante profielen worden herberekend — en alleen die
     6. de status is zichtbaar
     7. de historische versie blijft bestaan
     8. het is reproduceerbaar

   NUL VERZOEKEN NAAR BUITEN. Elke cyclus in dit bestand haalt zijn bronversie
   uit de gecommitte kopie of uit een synthetische mutatie daarvan, en de
   profielen worden berekend achter het netwerksurrogaat uit
   `proefaanvraag.mjs`. Dat wordt niet aangenomen maar gemeten: het veld
   `verzoeken_naar_buiten` van het cyclusverslag.
   ========================================================================== */
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { draaiCyclus, grondleg } from '../scheduler.mjs';
import {
  opslag, journaal, REGEL, TAAKSTATUS, versies, actueleVersie, actueleWaarde,
  dodeLetters, taakstaat, leesTaak,
} from '../opslag.mjs';
import { taakregister, uitBestand, GEMEENTEREGISTER } from '../taken.mjs';
import {
  proefmutatie, alleenOphaaldatum, kapotteMutatie, halveDataset,
  mutatieregister, meldProefprofielenAan, alleen,
} from '../proefopstelling.mjs';
import * as P from '../profielen.mjs';
import { AARD } from '../detectie.mjs';
import { bouwGraaf } from '../../graaf.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const SCHEDULER = join(HIER, '..');

/* DE GRAAF ÉÉN KEER. `bouwGraaf()` leest de hele codebasis; hem per cyclus
   opnieuw bouwen zou deze toets minuten kosten zonder iets extra te bewijzen.
   De scheduler accepteert hem als argument, precies daarvoor. */
let GRAAF;
before(() => { GRAAF = bouwGraaf(); });

const verseMap = () => mkdtempSync(join(tmpdir(), 'sync-cyclus-'));
let teller = 0;
const cyclusnaam = () => `t${process.pid}x${(teller += 1)}`;

/** Een opstelling: grondgelegd, vier profielen, en één cyclus die ze berekent. */
async function opstelling({ herberekenProfielen = true } = {}) {
  const werkmap = verseMap();
  await grondleg({ werkmap });
  const o = opslag({ werkmap });
  meldProefprofielenAan(o);
  const eerste = await draaiCyclus({ werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), herberekenProfielen });
  return { werkmap, o, eerste };
}

const uitkomstVan = (verslag, bron) => verslag.uitkomsten.find((u) => u.bron === bron);

describe('de volle cyclus van begin tot eind', () => {
  test('acht stappen, acht beweringen', async () => {
    const { werkmap, o, eerste } = await opstelling();
    assert.equal(eerste.oordeel, 'PASS');
    assert.equal(eerste.verzoeken_naar_buiten, 0, 'de opstelling mag geen enkel verzoek naar buiten doen');

    const voorHash = actueleVersie(o, 'bestuurlijke_gebieden').hash;
    const voorDataversie = P.actueleVersie(o, 'proef-pand-a').dataversie;
    assert.ok(voorDataversie, 'stap 0: het profiel is berekend');

    /* ---- 1 · een bronversie wijzigt ---- */
    const r = await draaiCyclus({
      werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: mutatieregister(proefmutatie),
    });
    const u = uitkomstVan(r, 'bestuurlijke_gebieden');

    /* ---- 2 · de scheduler detecteert het, op inhoud en per entiteit ---- */
    assert.equal(u.aard, AARD.INHOUDELIJK);
    assert.equal(u.detectie.veranderd.length, 1, 'één omgedoopte gemeente');
    assert.equal(u.detectie.nieuw.length, 1, 'één nieuwe gemeente');
    assert.equal(u.detectie.verdwenen.length, 1, 'één verdwenen gemeente');
    assert.equal(u.detectie.nieuw[0].id, '9999');

    /* ---- 3 · de gegevens zijn gevalideerd ---- */
    const val = journaal(o, { soort: REGEL.VALIDATIE_GOED }).regels.filter((x) => x.bron === 'bestuurlijke_gebieden');
    assert.ok(val.length >= 1);
    assert.equal(val.at(-1).gemeten.gemeenten, 342);
    assert.ok(val.at(-1).gemeten.licentie, 'de licentie hoort bij de validatie en niet bij de aanname');

    /* ---- 4 · de afhankelijken komen uit de BESTAANDE graaf ---- */
    assert.deepEqual(u.afhankelijken.datasets, [GEMEENTEREGISTER]);
    assert.ok(u.afhankelijken.modules.includes('locatieprofiel'));
    assert.deepEqual(u.afhankelijken.stappen, ['node scripts/rapport/haal-bestuurlijke-gebieden.mjs'],
      'de herbouwketen komt uit invalidatie.mjs en is hier niet opnieuw bedacht');

    /* ---- 5 · alleen de relevante profielen zijn herberekend ---- */
    assert.equal(u.profielen.voorraad, 4);
    assert.equal(u.profielen.geraakt, 2, 'proef-dak-c declareert de bron wel maar niet de module die eraan hangt');
    assert.equal(u.profielen.herberekend, 2);
    assert.notEqual(P.actueleVersie(o, 'proef-pand-a').dataversie, voorDataversie, 'het geraakte profiel heeft een nieuwe dataversie');
    assert.equal(P.versies(o, 'proef-dak-c').length, 0, 'het niet-geraakte profiel is niet aangeraakt');

    /* ---- 6 · de status is zichtbaar ---- */
    const soorten = journaal(o).regels.map((x) => x.soort);
    for (const s of [
      REGEL.CYCLUS_START, REGEL.TAAK_AANGEBODEN, REGEL.TAAK_GESTART, REGEL.OPHAAL_GEDAAN,
      REGEL.VALIDATIE_GOED, REGEL.VERSIE_GESTAGEERD, REGEL.VERSIE_BEVESTIGD, REGEL.WIJZIGING,
      REGEL.AFHANKELIJKEN, REGEL.PROFIEL_HERBEREKEND, REGEL.TAAK_GEREED, REGEL.CYCLUS_EINDE,
    ]) {
      assert.ok(soorten.includes(s), `het journaal mist ${s}`);
    }
    assert.equal(leesTaak(o, `${r.cyclus}-bestuurlijke_gebieden`).status, TAAKSTATUS.GEREED);

    /* ---- 7 · de historische versie blijft bestaan ---- */
    assert.equal(versies(o, 'bestuurlijke_gebieden').length, 2);
    assert.ok(versies(o, 'bestuurlijke_gebieden').some((v) => v.hash === voorHash));
    assert.equal(P.versies(o, 'proef-pand-a').length, 2, 'ook de vorige profielversie blijft staan');

    /* ---- 8 · reproduceerbaar: dezelfde mutatie nog eens geeft niets nieuws ---- */
    const r2 = await draaiCyclus({
      werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: mutatieregister(proefmutatie),
    });
    const u2 = uitkomstVan(r2, 'bestuurlijke_gebieden');
    assert.equal(u2.aard, AARD.ONGEWIJZIGD);
    assert.equal(u2.profielen.herberekend, 0, 'een tweede identieke cyclus herberekent niets');
    assert.equal(versies(o, 'bestuurlijke_gebieden').length, 2, 'en voegt geen versie toe');
    assert.equal(P.actueleVersie(o, 'proef-pand-a').dataversie, u.profielen.regels.find((x) => x.profiel === 'proef-pand-a').dataversie);
  });

  test('twee verse opstellingen geven dezelfde hashes en dezelfde dataversies', async () => {
    const a = await opstelling();
    const b = await opstelling();
    assert.equal(
      actueleVersie(a.o, 'bestuurlijke_gebieden').hash,
      actueleVersie(b.o, 'bestuurlijke_gebieden').hash,
    );
    assert.equal(
      P.actueleVersie(a.o, 'proef-pand-a').dataversie,
      P.actueleVersie(b.o, 'proef-pand-a').dataversie,
      'dezelfde invoer moet hetzelfde versienummer geven; anders belooft het blad Reproduceerbaarheid iets onwaars',
    );
  });
});

describe('geen volledige herberekening (§41)', () => {
  test('een technisch irrelevante wijziging raakt geen enkel profiel', async () => {
    const { werkmap, o } = await opstelling();
    const voor = P.actueleVersie(o, 'proef-pand-a').dataversie;
    const r = await draaiCyclus({
      werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: mutatieregister(alleenOphaaldatum),
    });
    const u = uitkomstVan(r, 'bestuurlijke_gebieden');
    assert.equal(u.aard, AARD.TECHNISCH_IRRELEVANT);
    assert.equal(u.profielen.herberekend, 0);
    assert.equal(P.actueleVersie(o, 'proef-pand-a').dataversie, voor);
    assert.equal(versies(o, 'bestuurlijke_gebieden').length, 1, 'geen nieuwe versie: de inhoud is gelijk');
  });

  test('bij 50 profielen worden er nog steeds maar twee bezocht', async () => {
    const { werkmap, o } = await opstelling();
    /* 46 extra profielen die deze bron NIET gebruiken. */
    for (let i = 0; i < 46; i += 1) {
      P.meldAan(o, {
        id: `vuller-${i}`,
        modules: ['dak'],
        bronnen: ['drie_d_bag'],
        aanvraag: { vastgoedtype: 'bedrijfspand', straat: 'Proefstraat', huisnummer: 1, postcode: '1234AB', plaats: 'Arnhem', synthetisch: true },
      });
    }
    const r = await draaiCyclus({
      werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: mutatieregister(proefmutatie),
    });
    const u = uitkomstVan(r, 'bestuurlijke_gebieden');
    assert.equal(u.profielen.voorraad, 50);
    assert.equal(u.profielen.geraakt, 2);
    assert.equal(u.profielen.herberekend, 2);
    assert.equal(u.profielen.overgeslagen, 48, 'de kostprijs van een wijziging is het aantal profielen DAT DE BRON GEBRUIKT');
  });
});

describe('een uitgegeven profiel wijzigt nooit stilzwijgend (§41)', () => {
  test('de uitgegeven versie blijft byte-voor-byte staan en de nieuwe komt ernaast', async () => {
    const { werkmap, o } = await opstelling();
    const uitgifte = P.actueleVersie(o, 'proef-pand-a').dataversie;
    P.legUitgifteVast(o, 'proef-pand-a', uitgifte);
    const bytesVoor = P.versiehash(o, 'proef-pand-a', uitgifte);

    const r = await draaiCyclus({
      werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: mutatieregister(proefmutatie),
    });
    assert.equal(r.oordeel, 'PASS');
    const na = P.actueleVersie(o, 'proef-pand-a');
    assert.notEqual(na.dataversie, uitgifte, 'er is een nieuwe versie berekend');
    assert.equal(na.uitgegeven_dataversie, uitgifte);
    assert.equal(na.uitgifte_blijft_staan, true);
    assert.equal(P.versiehash(o, 'proef-pand-a', uitgifte), bytesVoor, 'het uitgegeven document is NIET aangeraakt');
    assert.ok(P.leesVersie(o, 'proef-pand-a', uitgifte), 'en is nog opvraagbaar');
    assert.ok(journaal(o, { soort: REGEL.UITGIFTE_BESCHERMD }).regels.length);
  });

  test('een uitgifte van een niet-berekende versie wordt geweigerd', async () => {
    const { o } = await opstelling();
    assert.throws(() => P.legUitgifteVast(o, 'proef-pand-a', 'dv1-verzonnen'), /geen versie/);
  });
});

describe('een ONDERBROKEN synchronisatie binnen een cyclus', () => {
  test('de haak na het stageren breekt de cyclus af en de actuele versie blijft heel', async () => {
    const { werkmap, o } = await opstelling();
    const voor = actueleVersie(o, 'bestuurlijke_gebieden').hash;
    /* ÉÉN TAAK, en dat is sinds het bredere register niet meer optioneel. De
       haak `naStageren` gooit voor ELKE taak; met zes taken in het register
       meet deze toets zes mislukkingen waar hij er één wil zien. `alleen()`
       zegt in de toets zelf hoeveel taken hij meet. */
    const reg = alleen(mutatieregister(proefmutatie), 'bestuurlijke_gebieden');

    const r = await draaiCyclus({
      werkmap,
      graaf: GRAAF,
      cyclusId: cyclusnaam(),
      register: reg,
      grenzen: { pogingen: 1 },
      haken: { naStageren: () => { throw new Error('verbinding viel weg halverwege'); } },
    });
    assert.equal(r.oordeel, 'FAIL');
    assert.equal(r.mislukkingen.length, 1);
    assert.equal(actueleVersie(o, 'bestuurlijke_gebieden').hash, voor, 'de halve synchronisatie mag de actuele versie niet verzetten');
    assert.equal(versies(o, 'bestuurlijke_gebieden').length, 1);
    assert.equal(dodeLetters(o).length, 1, 'de mislukking wordt vastgelegd en niet vergeten');
    assert.equal(r.ladder.wachtend.length, 1, 'en er staat een volgende poging gepland');

    /* En de volgende cyclus ruimt het weesbestand op, zonder hem te bevestigen. */
    const r2 = await draaiCyclus({ werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: taakregister() });
    assert.equal(r2.herstel.weesstages.length, 1);
    assert.equal(readdirSync(join(werkmap, 'bronnen', 'bestuurlijke_gebieden', 'onderbroken')).length, 1);
  });

  test('EEN ECHT AFGEBROKEN PROCES: de volgende cyclus ziet een ONDERBROKEN taak', async () => {
    const { werkmap, o } = await opstelling();
    const voor = actueleVersie(o, 'bestuurlijke_gebieden').hash;

    const script = join(werkmap, 'breek-cyclus.mjs');
    writeFileSync(script, `
      const { draaiCyclus } = await import(${JSON.stringify(join(SCHEDULER, 'scheduler.mjs'))});
      const { mutatieregister, proefmutatie } = await import(${JSON.stringify(join(SCHEDULER, 'proefopstelling.mjs'))});
      const { alleen } = await import(${JSON.stringify(join(SCHEDULER, 'proefopstelling.mjs'))});
      const reg = alleen(mutatieregister(proefmutatie), 'bestuurlijke_gebieden');
      await draaiCyclus({
        werkmap: ${JSON.stringify(werkmap)},
        cyclusId: 'kind',
        register: reg,
        haken: { naStageren: () => process.exit(1) },
      });
    `);
    const k = spawnSync(process.execPath, [script], { encoding: 'utf8' });
    assert.equal(k.status, 1, `het kindproces moest met 1 eindigen; stderr: ${k.stderr}`);

    assert.equal(actueleVersie(o, 'bestuurlijke_gebieden').hash, voor);
    assert.equal(leesTaak(o, 'kind-bestuurlijke_gebieden').status, TAAKSTATUS.UITVOEREND, 'de staat op schijf staat nog op uitvoerend');

    const r = await draaiCyclus({ werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: taakregister() });
    assert.equal(r.herstel.weesstages.length, 1, 'de volgende cyclus vindt het weesbestand');
    assert.deepEqual(r.herstel.taken.map((t) => t.taak_id), ['kind-bestuurlijke_gebieden']);
    assert.equal(leesTaak(o, 'kind-bestuurlijke_gebieden').status, TAAKSTATUS.ONDERBROKEN);
    assert.equal(actueleVersie(o, 'bestuurlijke_gebieden').hash, voor, 'en de actuele versie is nog altijd de volledige');
    assert.ok(journaal(o, { soort: REGEL.HERSTEL_TAAK }).regels.length);
  });
});

describe('validatie is een poort en geen waarschuwing', () => {
  test('een gemeente zonder provincie wordt AFGEKEURD en niet bevestigd', async () => {
    const { werkmap, o } = await opstelling();
    const voor = actueleVersie(o, 'bestuurlijke_gebieden').hash;
    const reg = alleen(mutatieregister(kapotteMutatie), 'bestuurlijke_gebieden');
    const r = await draaiCyclus({ werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: reg, grenzen: { pogingen: 1 } });
    assert.equal(r.oordeel, 'FAIL');
    assert.match(r.mislukkingen[0].waarom, /validatie afgekeurd/);
    assert.match(r.mislukkingen[0].waarom, /zonder naam of provincie/);
    assert.equal(actueleVersie(o, 'bestuurlijke_gebieden').hash, voor);
    assert.equal(versies(o, 'bestuurlijke_gebieden').length, 1, 'een afgekeurde versie komt niet in de historie');
    assert.equal(readdirSync(join(werkmap, 'bronnen', 'bestuurlijke_gebieden', 'stage')).length, 0,
      'de validatie staat VOOR het stageren, dus er is niets te stageren geweest');
  });

  test('EEN HALVE DATASET wordt afgekeurd op het kopveld', async () => {
    const { werkmap, o } = await opstelling();
    const voor = actueleWaarde(o, 'bestuurlijke_gebieden');
    const reg = alleen(mutatieregister(halveDataset), 'bestuurlijke_gebieden');
    const r = await draaiCyclus({ werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: reg, grenzen: { pogingen: 1 } });
    assert.equal(r.oordeel, 'FAIL');
    assert.match(r.mislukkingen[0].waarom, /aantal_gemeenten|te weinig|onder 300/);
    assert.deepEqual(actueleWaarde(o, 'bestuurlijke_gebieden'), voor, 'de volledige dataset blijft de actuele');
  });
});

describe('betrouwbare taakverwerking (§42)', () => {
  test('idempotency: dezelfde cyclus-id wordt niet twee keer uitgevoerd', async () => {
    const { werkmap, o } = await opstelling();
    const naam = cyclusnaam();
    /* HET GETAL KOMT UIT HET REGISTER EN STAAT HIER NIET MET DE HAND. Het stond
       hier als `2`, en toen het register van twee naar zes taken ging, sloeg
       deze toets om terwijl de idempotentie niets mankeerde. Wat deze toets
       meet is "alle taken de eerste keer, geen enkele de tweede keer", en dat
       is onafhankelijk van hoeveel taken er zijn. */
    const taken = Object.keys(taakregister()).length;
    const a = await draaiCyclus({ werkmap, graaf: GRAAF, cyclusId: naam, register: taakregister() });
    assert.equal(a.aangeboden.length, taken);
    const b = await draaiCyclus({ werkmap, graaf: GRAAF, cyclusId: naam, register: taakregister() });
    assert.equal(b.aangeboden.length, 0);
    assert.equal(b.overgeslagen.length, taken);
    assert.match(b.overgeslagen[0].waarom, /idempotency/);
    assert.ok(journaal(o, { soort: REGEL.TAAK_DUBBEL }).regels.length);
  });

  test('een volle rij wijst af met een reden en een retry-termijn', async () => {
    const { werkmap, o } = await opstelling();
    const taken = Object.keys(taakregister()).length;
    const r = await draaiCyclus({
      werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: taakregister(), grenzen: { rijlengte: 0 },
    });
    assert.equal(r.aangeboden.length, 0);
    assert.equal(r.afgewezen.length, taken, 'een rijlengte van nul wijst ELKE taak af, niet alleen de eerste');
    assert.equal(r.afgewezen[0].reden, 'wachtrij vol');
    assert.ok(typeof r.afgewezen[0].retry_na === 'number');
    assert.equal(leesTaak(o, `${r.cyclus}-bestuurlijke_gebieden`).status, TAAKSTATUS.AFGEWEZEN);
  });

  test('de gelijktijdigheidsgrens van de bestaande wachtrij wordt gerespecteerd', async () => {
    const { werkmap } = await opstelling();
    let gelijktijdig = 0;
    let hoogste = 0;
    const reg = taakregister();
    for (const k of Object.keys(reg)) {
      const echt = reg[k].ophalen;
      reg[k] = {
        ...reg[k],
        ophalen: async (opties) => {
          gelijktijdig += 1;
          hoogste = Math.max(hoogste, gelijktijdig);
          await new Promise((klaar) => { const t = setTimeout(klaar, 30); t.unref?.(); });
          gelijktijdig -= 1;
          return echt(opties);
        },
      };
    }
    await draaiCyclus({ werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: reg, grenzen: { gelijktijdig: 1 } });
    assert.equal(hoogste, 1, 'met gelijktijdig=1 mag er nooit meer dan één taak lopen');
  });

  test('een tijdslimiet laat een taak niet eeuwig hangen', async () => {
    const { werkmap, o } = await opstelling();
    const reg = { bestuurlijke_gebieden: {
      ...taakregister().bestuurlijke_gebieden,
      ophalen: () => new Promise(() => {}),   // komt nooit terug
    } };
    const r = await draaiCyclus({
      werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: reg,
      grenzen: { pogingen: 1, tijdslimietMs: 60 },
    });
    assert.equal(r.oordeel, 'FAIL');
    assert.match(r.mislukkingen[0].waarom, /tijdslimiet/);
    assert.equal(dodeLetters(o).length, 1);
  });

  test('een herkansing met oplopende wachttijd, en daarna gelukt', async () => {
    const { werkmap, o } = await opstelling();
    let pogingen = 0;
    const basis = uitBestand(GEMEENTEREGISTER);
    const reg = { bestuurlijke_gebieden: {
      ...taakregister().bestuurlijke_gebieden,
      ophalen: async (opties) => {
        pogingen += 1;
        if (pogingen === 1) throw new Error('HTTP 503 (proefstoring)');
        return basis(opties);
      },
    } };
    const r = await draaiCyclus({
      werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: reg, grenzen: { pogingen: 2 },
    });
    assert.equal(pogingen, 2);
    assert.equal(r.oordeel, 'PASS');
    assert.equal(r.wachtrij.herkansingen, 1);
    assert.ok(journaal(o, { soort: REGEL.TAAK_HERKANSING }).regels.length);
    assert.equal(dodeLetters(o).length, 0, 'een geslaagde herkansing laat geen dode letter achter');
  });

  test('een permanente fout komt als PERMANENT in de dode letters', async () => {
    const { werkmap, o } = await opstelling();
    const reg = { bestuurlijke_gebieden: {
      ...taakregister().bestuurlijke_gebieden,
      ophalen: async () => { throw new Error('PERMANENT: geen licentieverwijzing op de collectiewortel'); },
    } };
    const r = await draaiCyclus({
      werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: reg, grenzen: { pogingen: 1 },
    });
    assert.equal(r.mislukkingen[0].soort, 'PERMANENT');
    assert.equal(dodeLetters(o)[0].soort, 'PERMANENT');
    assert.equal(r.ladder.opgegeven.length, 1, 'een permanente fout gaat direct naar de opgegeven-lijst');
    assert.equal(r.ladder.wachtend.length, 0, 'en wordt niet met oplopende wachttijd herhaald');
  });

  test('een opgegeven bron wordt de volgende cyclus overgeslagen, met de reden', async () => {
    const { werkmap } = await opstelling();
    const stuk = { bestuurlijke_gebieden: {
      ...taakregister().bestuurlijke_gebieden,
      ophalen: async () => { throw new Error('PERMANENT: de sleutel is ingetrokken'); },
    } };
    await draaiCyclus({ werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: stuk, grenzen: { pogingen: 1 } });
    const r = await draaiCyclus({ werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: taakregister() });
    const over = r.overgeslagen.find((x) => x.bron === 'bestuurlijke_gebieden');
    assert.ok(over, 'de opgegeven bron hoort niet opnieuw te worden aangeboden');
    assert.match(over.waarom, /opgegeven-lijst/);
  });

  test('de ladder overleeft een herstart van het proces', async () => {
    const { werkmap } = await opstelling();
    const stuk = { bestuurlijke_gebieden: {
      ...taakregister().bestuurlijke_gebieden,
      ophalen: async () => { throw new Error('HTTP 503'); },
    } };
    const a = await draaiCyclus({ werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: stuk, grenzen: { pogingen: 1 } });
    assert.equal(a.ladder.wachtend.length, 1);
    assert.ok(existsSync(opslag({ werkmap }).retrypad), 'de ladder hoort op schijf te staan');
    const b = await draaiCyclus({ werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: taakregister() });
    const over = b.overgeslagen.find((x) => x.bron === 'bestuurlijke_gebieden');
    assert.match(over.waarom, /backoffladder/);
  });
});

describe('wat de cyclus NIET doet', () => {
  test('geen enkele cyclus in deze toets doet een verzoek naar buiten', async () => {
    const { werkmap, eerste } = await opstelling();
    const r = await draaiCyclus({
      werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: mutatieregister(proefmutatie),
    });
    assert.equal(eerste.verzoeken_naar_buiten, 0);
    assert.equal(r.verzoeken_naar_buiten, 0);
    for (const u of r.uitkomsten) assert.equal(u.verzoeken, 0);
    for (const reg of P.alle(opslag({ werkmap }))) {
      for (const v of P.versies(opslag({ werkmap }), reg.id)) {
        const inhoud = P.leesVersie(opslag({ werkmap }), reg.id, v.dataversie);
        assert.ok(inhoud, 'elke profielversie is leesbaar');
      }
    }
  });

  test('het standaardregister haalt uit BESTANDEN en niet uit het netwerk', () => {
    const reg = taakregister();
    assert.equal(reg.bestuurlijke_gebieden.ophaalwijze, 'BESTAND');
    assert.equal(reg.netbeheerder_register.ophaalwijze, 'BESTAND');
    assert.equal(taakregister({ echtOphalen: true }).bestuurlijke_gebieden.ophaalwijze, 'EXTERN',
      'alleen met --echt wordt er werkelijk opgehaald');
  });

  test('de gecommitte bestanden worden niet aangeraakt', async () => {
    const voor = readFileSync(join(SCHEDULER, '..', '..', '..', GEMEENTEREGISTER), 'utf8');
    const { werkmap } = await opstelling();
    await draaiCyclus({ werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: mutatieregister(proefmutatie) });
    assert.equal(
      readFileSync(join(SCHEDULER, '..', '..', '..', GEMEENTEREGISTER), 'utf8'),
      voor,
      'een synchronisatie mag geen gecommit bestand in de werkboom herschrijven',
    );
  });

  test('de scheduler maakt geen cron, geen daemon en geen watcher aan', () => {
    /* OP DE CODE EN NIET OP HET COMMENTAAR. De eerste versie van deze toets
       matchte op de hele bestandstekst en viel om op de kopregel "GEEN CRON,
       GEEN DAEMON" — een toets die zijn eigen documentatie als overtreding
       leest, bewijst niets. Blok- en regelcommentaar gaan er dus eerst uit. */
    const zonderCommentaar = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    for (const bestand of [
      'scheduler.mjs', 'cli.mjs', 'taken.mjs', 'opslag.mjs', 'tempo.mjs', 'profielen.mjs',
      'proefopstelling.mjs', 'lagen.mjs', 'afgeleide.mjs', 'ketenproef.mjs', 'acceptatie.mjs',
    ]) {
      const code = zonderCommentaar(readFileSync(join(SCHEDULER, bestand), 'utf8'));
      assert.doesNotMatch(code, /crontab|launchctl|launchd/i, `${bestand} schrijft in een planner`);
      assert.doesNotMatch(code, /child_process|spawnSync|execSync|\bfork\s*\(/, `${bestand} start een proces`);
      assert.doesNotMatch(code, /fs\.watch|watchFile/, `${bestand} zet een watcher op`);

      /* ====================================================================
         DE INTERVALREGEL IS GESCHERPT, EN DAT IS GEEN VERSOEPELING.

         Hier stond `assert.doesNotMatch(code, /setInterval\s*\(/)` — een
         verbod op het WOORD. Dat verbod viel in deze sessie op een gemeten
         noodzaak: `api/rapport/wachtrij.js` r93-94 plant een herkansing met
         `setTimeout()` en doet daarop `klok.unref?.()`. In een serverproces
         hoort dat zo. In een EENMALIG proces loopt de gebeurtenislus daardoor
         leeg tijdens de wachttijd van een herkansing, en dan sterft het
         proces met exitcode 13 en "Detected unsettled top-level await" —
         gemeten op `cli.mjs acceptatie`, halverwege de cyclus met een falende
         bron, zonder enige uitvoer.

         `draaiCyclus()` houdt zijn lus daarom open met een interval dat hij in
         een `finally` opruimt. Dat is geen daemon: hij leeft korter dan één
         cyclus en verdwijnt ook als er iets gooit.

         WAT DE GUARD NU VERBIEDT is daarom scherper dan het woord: een
         interval dat NIET wordt opgeruimd. Een `setInterval` zonder
         `clearInterval` in een `finally` in hetzelfde bestand is precies de
         lus die blijft draaien, en die is nog altijd verboden. Een guard die
         een woord verbiedt, dwingt iemand om het te omzeilen met een
         `setTimeout`-ketting — en dát is dan een echte daemon met een nette
         naam.
         ==================================================================== */
      const intervallen = (code.match(/setInterval\s*\(/g) || []).length;
      if (intervallen) {
        assert.ok(/finally\s*\{[^}]*clearInterval\s*\(/.test(code),
          `${bestand} start een setInterval zonder hem in een \`finally\` met clearInterval op te ruimen. `
          + 'Een interval dat kan blijven staan, is een daemon. Zet het opruimen in een finally, of '
          + 'gebruik geen interval.');
        assert.equal((code.match(/clearInterval\s*\(/g) || []).length, intervallen,
          `${bestand} heeft ${intervallen} setInterval en een ander aantal clearInterval; elk interval `
          + 'hoort zijn eigen opruiming te hebben');
      }
    }
  });
});

describe('de staat is na de cyclus van buiten te lezen', () => {
  test('de taakstaat, het journaal en de versies staan alle drie op schijf', async () => {
    const { werkmap } = await opstelling();
    const verse = opslag({ werkmap });     // een NIEUWE opslag op dezelfde map
    assert.ok(Object.keys(taakstaat(verse)).length >= 2);
    assert.ok(journaal(verse).regels.length > 10);
    assert.ok(actueleVersie(verse, 'bestuurlijke_gebieden').hash);
    assert.ok(existsSync(join(werkmap, 'integratiestaat.json')), 'de integratiestaat van api/rapport/integratiestaat.js');
    const staat = JSON.parse(readFileSync(join(werkmap, 'integratiestaat.json'), 'utf8'));
    assert.ok(staat.bestuurlijke_gebieden.dataversie, 'de bestaande staatlaag draagt de inhoudshash');
  });
});
