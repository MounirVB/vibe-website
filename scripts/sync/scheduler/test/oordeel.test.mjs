/* ============================================================================
   TOETS — EEN EERLIJK OORDEEL, EEN EERLIJKE LAGENLIJST, EN EEN ADMINISTRATIE
   DIE EEN PROCESONDERBREKING OVERLEEFT
   ----------------------------------------------------------------------------
   VIJF BEVINDINGEN, EN ZE HOREN BIJ ELKAAR omdat zij alle vijf één vorm
   hebben: de cyclus WIST iets en zei het niet.

     22  `oordeel` woog alleen mislukkingen, profielfouten en laagfouten. Een
         cyclus die NUL taken aanbood omdat elke bron op de opgegeven-lijst
         stond, had dus nul mislukkingen en heette PASS — met exitcode 0 en vier
         groene lagen. Idem na één HTTP 500: vijf minuten PASS met een dode
         letter op schijf.
     23  `draaiLagen()` heeft de vier laagnamen in een STANDAARDPARAMETER, en
         die wordt door een meegegeven object VOLLEDIG VERVANGEN. Met
         `{ authority: false }` waren de drie andere `undefined`, draaide er
         geen enkele laag, stond er geen momentopname op schijf, en meldde het
         verslag PASS met `lagen_niet_gedraaid: null`.
     B4  `meldFout()` en `zetInWachtrij()` werkten alleen in het geheugen; het
         wegschrijven stond pas ná de afgeleide lagen. Een procesonderbreking
         tussen de 503 en het cyclus-einde liet `retrystaat.json` niet bestaan
         en `laatste_fout` op null — terwijl de dode letter de 503 al droeg.
     B5  `wisDodeLetter(bron)` filterde op BRON en de dode letter droeg geen
         taaksleutel. De geslaagde `cbs_vestigingen` wiste daarmee de dode
         letter van de mislukte `cbs_bedrijfstakken`.
     B13 `herstel()` wandelde alleen `bronnen/` af en was blind voor
         `afgeleiden/<laag>/stage/`. Een afgebroken laagberekening leverde een
         vals "niets te herstellen".

   GEEN VERZOEKEN NAAR BUITEN. Elke bron komt uit een gecommit bestand of uit
   een gegooide fout; `--echt` komt hier niet voor. Elke werkmap is een verse
   `mkdtemp`, dus er wordt niets in de werkboom geschreven en `.sync/` wordt
   niet aangeraakt. Elke `kill` gaat naar een pid die deze toets zelf heeft
   gestart.
   ========================================================================== */
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync, writeFileSync, readFileSync, existsSync, readdirSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import {
  draaiCyclus, grondleg, nieuwCyclusId, laagoordeel, OVERSLAG,
} from '../scheduler.mjs';
import {
  opslag, journaal, REGEL, herstel, dodeLetters, zetDodeLetter, wisDodeLetter, actueleVersie,
} from '../opslag.mjs';
import { taakregister } from '../taken.mjs';
import { alleen } from '../proefopstelling.mjs';
import { LAAG, actueleMomentopname } from '../afgeleide.mjs';
import { bouwGraaf } from '../../graaf.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const SCHEDULER = join(HIER, '..');

let GRAAF;
before(() => { GRAAF = bouwGraaf(); });

const verseMap = () => mkdtempSync(join(tmpdir(), 'sync-oordeel-'));
let teller = 0;
const cyclusnaam = () => `oo${process.pid}x${(teller += 1)}`;

/** Elke taak in het register laten gooien, met een fout die de bron echt kan geven. */
function allesGooit(melding) {
  const reg = taakregister();
  for (const sleutel of Object.keys(reg)) {
    reg[sleutel] = { ...reg[sleutel], ophalen: async () => { throw new Error(melding); } };
  }
  return reg;
}

async function wachtOpBestand(pad, wat, maxMs = 60000) {
  const t0 = Date.now();
  while (!existsSync(pad)) {
    if (Date.now() - t0 > maxMs) throw new Error(`${wat}: ${pad} kwam niet binnen ${maxMs} ms`);
    await new Promise((klaar) => { const t = setTimeout(klaar, 10); t.unref?.(); });
  }
  return pad;
}

/* ==========================================================================
   BEVINDING 22 · HET OORDEEL
   ========================================================================== */

describe('bevinding 22 · een cyclus die niets kon doen, heet niet PASS', () => {
  test('alle bronnen op de OPGEGEVEN-lijst: nul taken aangeboden en het oordeel is ROOD', async () => {
    const werkmap = verseMap();
    await grondleg({ werkmap });

    /* DE OPGEGEVEN-LIJST WORDT GEMAAKT ZOALS DE BRON HEM MAAKT, en niet met de
       hand in `retrystaat.json` gezet. Een PERMANENTE fout gaat in
       `actualisatie.mjs` direct naar de opgegeven-lijst; dat is de enige weg
       waarlangs die lijst in productie ontstaat. Een zelfverzonnen bestand zou
       een fixturewaarde kunnen dragen die de bron nooit oplevert. */
    const eerste = await draaiCyclus({
      werkmap,
      graaf: GRAAF,
      cyclusId: cyclusnaam(),
      register: allesGooit('PERMANENT: de sleutel is ingetrokken'),
      grenzen: { pogingen: 1 },
      afgeleideLagen: false,
      herberekenProfielen: false,
    });
    assert.equal(eerste.oordeel, 'FAIL');
    assert.ok(eerste.ladder.opgegeven.length >= 1, 'een permanente fout hoort op de opgegeven-lijst');

    const taken = Object.keys(taakregister()).length;
    const tweede = await draaiCyclus({
      werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: taakregister(),
      herberekenProfielen: false,
    });

    assert.equal(tweede.aangeboden.length, 0, 'er is geen enkele taak aangeboden');
    assert.equal(tweede.mislukkingen.length, 0, 'en dus ook geen enkele mislukking — daar zat de val');
    assert.equal(tweede.storingen.opgegeven.length, taken,
      `alle ${taken} taken horen als OPGEGEVEN geteld te staan; gemeten ${JSON.stringify(tweede.storingen)}`);
    assert.equal(tweede.overgeslagen.every((s) => s.soort === OVERSLAG.OPGEGEVEN), true,
      'elke overslag hoort een SOORT te dragen; zonder soort kan het oordeel ze niet wegen');
    assert.equal(tweede.oordeel, 'FAIL',
      'EEN CYCLUS DIE NUL TAKEN KON AANBIEDEN OMDAT ELKE BRON IS OPGEGEVEN, IS NIET GROEN. '
      + `Gemeten oordeel_waarom: ${JSON.stringify(tweede.oordeel_waarom)}`);
    assert.ok(tweede.oordeel_waarom.some((x) => /opgegeven-lijst/.test(x)),
      'en het oordeel hoort zijn reden te NOEMEN');
    /* HET AANTAL STAAT HIER MET OPZET NIET MEER. Deze regel pinde "4" vast en
       werd rood toen de opvolgronde als vijfde laag bijkwam (G-d9b84a50) — een
       toets die de uitbreiding tegenhield die hij hoorde te bewaken. De
       EIGENSCHAP is: elke GEVRAAGDE laag heeft ook gedraaid. Beide lijsten
       komen uit dezelfde meting (`schakel.gelezen` tegenover wat `draaiLagen()`
       teruggaf), dus beweegt deze toets mee met een laag die erbij komt én
       wordt hij rood zodra een gevraagde laag stil overslaat. */
    assert.deepEqual([...tweede.lagen_gedraaid].sort(), [...tweede.lagen_gevraagd].sort(),
      'ELKE GEVRAAGDE AFGELEIDE LAAG DRAAIT WÉL; een opgegeven bron laat het dashboard niet '
      + `verouderen. Gevraagd: ${JSON.stringify(tweede.lagen_gevraagd)}; `
      + `gedraaid: ${JSON.stringify(tweede.lagen_gedraaid)}`);
    assert.ok(tweede.lagen_gedraaid.length > 0,
      'nul gedraaide lagen zou deze vergelijking triviaal waar maken; dat is bevinding 23 zelf');

    /* EN HET DASHBOARD ZEGT HETZELFDE. Het beeld in `dashboardstaat.json` komt
       uit het cyclusobject dat `draaiLagen()` meekrijgt; stond daar nog
       "mislukkingen of niet", dan zou het dashboard PASS tonen voor een cyclus
       die het verslag FAIL noemt. Twee beelden die uiteenlopen is erger dan één
       beeld dat rood is. */
    const d = JSON.parse(readFileSync(join(werkmap, 'dashboardstaat.json'), 'utf8'));
    assert.equal(d.synchronisatie.laatste_cyclus.oordeel, 'FAIL',
      `het dashboard hoort hetzelfde oordeel te dragen; gemeten ${JSON.stringify(d.synchronisatie.laatste_cyclus)}`);
    assert.equal(d.synchronisatie.laatste_cyclus.aangeboden, 0);
    assert.equal(d.synchronisatie.dode_letters.length, taken,
      'en elke dode letter hoort op het dashboard te staan');
  });

  test('vijf minuten na een HTTP 500 is het oordeel nog steeds ROOD, want er ligt een dode letter', async () => {
    const werkmap = verseMap();
    await grondleg({ werkmap });
    const o = opslag({ werkmap });
    const reg = alleen(taakregister(), 'netbeheerder_register');
    reg.netbeheerder_register = {
      ...reg.netbeheerder_register,
      ophalen: async () => { throw new Error('https://example.invalid/netbeheerders gaf HTTP 500'); },
    };

    const een = await draaiCyclus({
      werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: reg,
      grenzen: { pogingen: 1 }, afgeleideLagen: false, herberekenProfielen: false,
    });
    assert.equal(een.oordeel, 'FAIL');
    assert.equal(een.ladder.wachtend.length, 1, 'een tijdelijke fout gaat in de backoffladder');
    assert.equal(dodeLetters(o).length, 1);

    /* DE TWEEDE CYCLUS, meteen erna. De bron WACHT in de ladder; hij wordt dus
       overgeslagen. Dat is een gepland uitstel — maar de mislukking die het
       uitstel veroorzaakte, staat nog als dode letter op schijf. */
    const twee = await draaiCyclus({
      werkmap, graaf: GRAAF, cyclusId: cyclusnaam(),
      register: alleen(taakregister(), 'netbeheerder_register'),
      afgeleideLagen: false, herberekenProfielen: false,
    });
    assert.equal(twee.aangeboden.length, 0);
    assert.equal(twee.storingen.wachtend.length, 1, 'de wachtende bron hoort apart geteld te staan');
    assert.equal(twee.storingen.opgegeven.length, 0, 'hij is NIET opgegeven; dat is een ander geval');
    assert.equal(twee.storingen.dode_letters.length, 1);
    assert.equal(twee.oordeel, 'FAIL',
      'ZOLANG ER EEN DODE LETTER OPENSTAAT, IS DE CYCLUS NIET GROEN. Gemeten oordeel_waarom: '
      + JSON.stringify(twee.oordeel_waarom));
    assert.ok(twee.oordeel_waarom.some((x) => /dode letter/.test(x)));

    /* EN GROEN ZODRA DE BRON TERUG IS. Dat is de andere kant van dezelfde
       meting: een oordeel dat nooit meer groen wordt, leert niemand iets. */
    const drie = await draaiCyclus({
      werkmap,
      graaf: GRAAF,
      cyclusId: cyclusnaam(),
      register: alleen(taakregister(), 'netbeheerder_register'),
      /* `nu` een uur vooruit, zodat de ladder deze poging vrijgeeft. De
         wachttijd zelf is al door tempo.test.mjs gemeten; hier gaat het om het
         oordeel. */
      nu: Date.now() + 60 * 60 * 1000,
      afgeleideLagen: false,
      herberekenProfielen: false,
    });
    assert.equal(drie.aangeboden.length, 1, 'na de wachttijd hoort de bron weer te worden aangeboden');
    assert.equal(drie.storingen.dode_letters.length, 0, 'een geslaagde poging wist zijn eigen dode letter');
    assert.equal(drie.oordeel, 'PASS', `reden: ${JSON.stringify(drie.oordeel_waarom)}`);
  });
});

/* ==========================================================================
   BEVINDING 23 · DE AFGELEIDE LAGEN
   ========================================================================== */

describe('bevinding 23 · een deelobject zet niet alle lagen uit', () => {
  test('{ authority: false } draait de drie andere lagen WEL', async () => {
    const werkmap = verseMap();
    await grondleg({ werkmap });
    const o = opslag({ werkmap });

    const r = await draaiCyclus({
      werkmap,
      graaf: GRAAF,
      cyclusId: cyclusnaam(),
      register: alleen(taakregister(), 'bestuurlijke_gebieden'),
      afgeleideLagen: { authority: false },
      herberekenProfielen: false,
    });

    assert.deepEqual(r.lagen_uitgezet, ['authority'],
      'alleen de laag die de aanroeper noemt, hoort uit te staan');
    /* DE NAMENLIJST STAAT HIER MET OPZET NIET MEER. Zij was `['dashboard',
       'geografie', 'seo']` en werd rood toen de opvolgronde bijkwam. De
       EIGENSCHAP is tweeledig en dekt hetzelfde: alle ANDERE gevraagde lagen
       hebben gedraaid, en de uitgezette niet. */
    assert.deepEqual([...r.lagen_gedraaid].sort(), [...r.lagen_gevraagd].sort(),
      'EEN DEELOBJECT IS EEN UITZONDERING OP DE STANDAARD EN GEEN VERVANGING ERVAN. Gemeten '
      + `gevraagd: ${JSON.stringify(r.lagen_gevraagd)}; gedraaid: ${JSON.stringify(r.lagen_gedraaid)}`);
    assert.equal(r.lagen_gedraaid.includes('authority'), false,
      'en de laag die de aanroeper uitzette, hoort niet te hebben gedraaid');
    assert.ok(r.lagen_gedraaid.length >= 3,
      'met één laag uit horen de andere te hebben gedraaid; nul zou bevinding 23 zelf zijn');
    assert.equal(r.lagen.authority, undefined, 'de uitgezette laag hoort niet in het verslag te staan');
    assert.equal(r.lagen.geografie.ok, true);
    assert.equal(r.lagen.dashboard.ok, true);

    /* NIET ALLEEN HET VERSLAG, OOK DE SCHIJF. Een verslag kan een laag melden
       die geen momentopname heeft achtergelaten; het artefact is de meting. */
    assert.ok(actueleMomentopname(o, LAAG.GEOGRAFIE), 'de geografische momentopname hoort op schijf te staan');
    assert.ok(existsSync(join(werkmap, 'dashboardstaat.json')), 'dashboardstaat.json hoort te bestaan');
    assert.equal(actueleMomentopname(o, LAAG.AUTHORITY_PRODUCTEN), null,
      'en de uitgezette laag heeft met recht niets achtergelaten');

    assert.match(r.lagen_niet_gedraaid, /authority/,
      'EEN LAAG DIE NIET HEEFT GEDRAAID, MOET WORDEN GENOEMD. Het veld stond op null terwijl er nul '
      + 'van de vier lagen hadden gedraaid.');
    assert.equal(r.oordeel, 'PASS', `reden: ${JSON.stringify(r.oordeel_waarom)}`);
  });

  test('ELKE laag expliciet uit is hetzelfde als afgeleideLagen: false, en dat is geen defect', async () => {
    const werkmap = verseMap();
    await grondleg({ werkmap });

    /* DE LAAGNAMEN WORDEN GEMETEN EN NIET OPGESCHREVEN. Hier stond een lijst
       van vier namen, en die werd rood toen de opvolgronde bijkwam. Eén droge
       cyclus levert de namen die `draaiLagen()` werkelijk OPVRAAGT
       (`lagen_gevraagd` komt uit `schakel.gelezen`); daarmee zet de tweede
       cyclus er precies zoveel uit als er zijn. */
    const meting = await draaiCyclus({
      werkmap,
      graaf: GRAAF,
      cyclusId: cyclusnaam(),
      register: alleen(taakregister(), 'bestuurlijke_gebieden'),
      herberekenProfielen: false,
    });
    const namen = [...meting.lagen_gevraagd].sort();
    assert.ok(namen.length >= 4, `er horen minstens vier afgeleide lagen te zijn; gemeten ${namen.length}`);

    const r = await draaiCyclus({
      werkmap,
      graaf: GRAAF,
      cyclusId: cyclusnaam(),
      register: alleen(taakregister(), 'bestuurlijke_gebieden'),
      afgeleideLagen: Object.fromEntries(namen.map((n) => [n, false])),
      herberekenProfielen: false,
    });
    assert.deepEqual(r.lagen_gedraaid, []);
    assert.deepEqual([...r.lagen_uitgezet].sort(), namen,
      `elke gemeten laagnaam hoort als uitgezet te staan; gemeten ${JSON.stringify(r.lagen_uitgezet)}`);
    assert.match(r.lagen_niet_gedraaid, /met opzet uitgezet/);
    assert.equal(r.oordeel, 'PASS',
      'een aanroeper die alle lagen uitzet, heeft hetzelfde gezegd als `false`; dat is een keuze');
  });

  test('laagoordeel() onderscheidt een keuze van een defect', () => {
    assert.match(laagoordeel({ afgeleideLagen: false }), /NIET GEDRAAID/);
    assert.equal(
      laagoordeel({
        afgeleideLagen: true, gevraagdAan: ['geografie', 'seo'], gedraaid: ['geografie', 'seo'],
      }),
      null,
      'alles wat is gevraagd heeft gedraaid: dan is er niets te melden',
    );
    assert.match(
      laagoordeel({
        afgeleideLagen: true, gevraagdAan: ['geografie', 'seo'], gedraaid: ['geografie'],
        stilNietGedraaid: ['seo'],
      }),
      /GEVRAAGD MAAR NIET GEDRAAID: seo — dit is een defect/,
      'EEN LAAG DIE IS GEVRAAGD EN NIET HEEFT GEDRAAID, IS EEN DEFECT EN GEEN KEUZE. Dit is de '
      + 'grendel die overblijft als draaiLagen() ooit stil een laag overslaat.',
    );
  });
});

/* ==========================================================================
   BEVINDING B4 · DE BACKOFF EN DE FOUTSTATUS OVERLEVEN EEN KILL -9
   ========================================================================== */

describe('bevinding B4 · een 503 is na een procesonderbreking niet spoorloos', () => {
  test('retrystaat.json en laatste_fout staan op schijf vóór het cyclus-einde', async () => {
    const werkmap = verseMap();
    await grondleg({ werkmap });
    const o = opslag({ werkmap });

    /* `integratiestaat.json` is een PLATTE map van bronsleutel naar regel; er
       zit geen `bronnen`-omhulsel om. Gemeten in deze sessie, en het is het
       soort aanname dat een toets stil laat slagen op `undefined`. */
    const voorStaat = JSON.parse(readFileSync(join(werkmap, 'integratiestaat.json'), 'utf8'));
    assert.equal(voorStaat.netbeheerder_register.laatste_fout, null,
      'de grondlegging hoort geen fout te hebben achtergelaten');

    const sentinel = join(werkmap, 'D-staat-stil');
    const script = join(werkmap, 'breek-na-503.mjs');
    writeFileSync(script, `
      import { writeFileSync, existsSync, readFileSync } from 'node:fs';
      const { draaiCyclus } = await import(${JSON.stringify(join(SCHEDULER, 'scheduler.mjs'))});
      const { taakregister } = await import(${JSON.stringify(join(SCHEDULER, 'taken.mjs'))});
      const { alleen } = await import(${JSON.stringify(join(SCHEDULER, 'proefopstelling.mjs'))});
      const [werkmap, sentinel, letterpad] = process.argv.slice(2);
      const reg = alleen(taakregister(), 'netbeheerder_register', 'bestuurlijke_gebieden');
      reg.netbeheerder_register = {
        ...reg.netbeheerder_register,
        ophalen: async () => { throw new Error('https://example.invalid/netbeheerders gaf HTTP 503'); },
      };
      await draaiCyclus({
        werkmap,
        cyclusId: 'cD',
        register: reg,
        grenzen: { pogingen: 1, gelijktijdig: 2 },
        afgeleideLagen: false,
        herberekenProfielen: false,
        haken: {
          naStageren: async () => {
            /* WACHTEN TOT DE 503 ECHT IS GEVALLEN, en niet een vaste wachttijd:
               anders meet de ouder soms een cyclus waarin de mislukking nog
               niet was verwerkt. */
            const deadline = Date.now() + 30000;
            while (!(existsSync(letterpad) && /netbeheerder_register/.test(readFileSync(letterpad, 'utf8')))) {
              if (Date.now() > deadline) throw new Error('de 503 is binnen 30 s niet verwerkt');
              await new Promise((k) => { const t = setTimeout(k, 10); t.unref?.(); });
            }
            writeFileSync(sentinel, String(process.pid));
            await new Promise(() => {});
          },
        },
      });
    `);

    const kind = spawn(process.execPath, [script, werkmap, sentinel, o.dodeletterpad], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let fout = '';
    kind.stderr.on('data', (d) => { fout += d; });
    const klaar = new Promise((k) => kind.on('exit', (code, sig) => k({ code, sig })));

    await wachtOpBestand(sentinel, `D moest de 503 verwerken en blijven staan; stderr: ${fout}`);
    /* Alleen deze pid, die deze toets zelf heeft gestart. */
    process.kill(kind.pid, 'SIGKILL');
    const einde = await klaar;
    assert.equal(einde.sig, 'SIGKILL', `D moest door SIGKILL eindigen; werd ${JSON.stringify(einde)} / ${fout}`);

    /* ---- en dit is de meting ---- */
    assert.ok(existsSync(o.retrypad),
      'DE BACKOFF MAG NIET SPOORLOOS ZIJN. `zetInWachtrij()` werkte alleen in het geheugen en werd pas '
      + 'aan het einde van de cyclus weggeschreven; na een onderbreking bestond retrystaat.json niet.');
    const ladder = JSON.parse(readFileSync(o.retrypad, 'utf8'));
    const regel = (ladder.rij || []).find((x) => x.bron === 'netbeheerder_register');
    assert.ok(regel, `de ladder hoort netbeheerder_register te dragen; gemeten ${JSON.stringify(ladder)}`);
    assert.equal(regel.poging, 1);

    const staat = JSON.parse(readFileSync(join(werkmap, 'integratiestaat.json'), 'utf8'));
    const bron = staat.netbeheerder_register;
    assert.ok(bron.laatste_fout,
      'HET DASHBOARD MAG EEN KAPOTTE BRON NIET ALS GEZOND LEZEN. `laatste_fout` stond op null terwijl '
      + 'de dode letter de 503 al droeg: twee administraties die elkaar tegenspraken.');
    assert.match(bron.laatste_fout.waarom, /HTTP 503/);

    /* EN HERSTEL KAN, zonder corruptie en zonder blokkade. */
    const h = herstel(o);
    assert.equal(h.weesstages.length, 1, 'de levende stage van de gedode cyclus hoort nu wees te zijn');
    const r = await draaiCyclus({
      werkmap, graaf: GRAAF, cyclusId: cyclusnaam(),
      register: alleen(taakregister(), 'bestuurlijke_gebieden'),
      afgeleideLagen: false, herberekenProfielen: false,
    });
    assert.equal(r.gedraaid, true, 'de volgende cyclus komt gewoon binnen');
    assert.equal(actueleVersie(o, 'bestuurlijke_gebieden') !== null, true,
      'en de bronversie is heel gebleven');
    /* EN HIJ HEET NIET GROEN, want de dode letter van netbeheerder_register
       staat nog open — dat is bevinding 22 die hier zijn werk doet. Deze
       cyclus bood die bron niet aan (hij wacht in de ladder), dus niemand
       heeft die mislukking opgelost. */
    assert.equal(r.oordeel, 'FAIL');
    assert.deepEqual(r.oordeel_waarom, ['1 openstaande dode letter(s): netbeheerder_register']);
  });
});

/* ==========================================================================
   BEVINDING B5 · ÉÉN GESLAAGDE TAAK WIST DE DODE LETTER VAN EEN ANDERE
   ========================================================================== */

describe('bevinding B5 · twee taken op één bron, één dode letter', () => {
  test('de geslaagde cbs_vestigingen wist de dode letter van cbs_bedrijfstakken NIET', async () => {
    const werkmap = verseMap();
    await grondleg({ werkmap });
    const o = opslag({ werkmap });

    /* DE ORDE IS DE TOETS. Met gelijktijdig 1 draait de eerste sleutel in dit
       register als eerste; de mislukking komt dus VÓÓR het succes, en pas dan
       kan een wissing op bronnaam schade doen. */
    const reg = alleen(taakregister(), 'cbs_bedrijfstakken', 'cbs_vestigingen');
    reg.cbs_bedrijfstakken = {
      ...reg.cbs_bedrijfstakken,
      ophalen: async () => { throw new Error('https://example.invalid/bedrijfstakken gaf HTTP 503'); },
    };
    assert.equal(reg.cbs_bedrijfstakken.bron, reg.cbs_vestigingen.bron,
      'deze toets heeft twee taken op DEZELFDE bron nodig; anders meet hij niets');

    const r = await draaiCyclus({
      werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: reg,
      grenzen: { pogingen: 1, gelijktijdig: 1 },
      afgeleideLagen: false, herberekenProfielen: false,
    });

    assert.equal(r.mislukkingen.length, 1);
    assert.equal(r.mislukkingen[0].taaksleutel, 'cbs_bedrijfstakken');
    assert.equal(r.uitkomsten.length, 1, 'de andere taak van dezelfde bron hoort te zijn geslaagd');
    assert.equal(r.uitkomsten[0].taaksleutel, 'cbs_vestigingen');

    const letters = dodeLetters(o);
    assert.equal(letters.length, 1,
      'DE DODE LETTER VAN DE MISLUKTE TAAK MOET BLIJVEN STAAN. Gemeten in de oude code: één '
      + 'DODE_LETTER-regel in het journaal en nul dode letters op schijf — de geslaagde taak van '
      + `dezelfde bron had hem gewist. Nu op schijf: ${JSON.stringify(letters)}`);
    assert.equal(letters[0].taaksleutel, 'cbs_bedrijfstakken',
      'en zij moet haar TAAK noemen; zonder taaksleutel is zij alleen aan een bron te binden');
    assert.equal(letters[0].bron, 'cbs');
    assert.equal(r.dode_letters, 1);
    assert.equal(r.oordeel, 'FAIL');

    /* HET JOURNAAL EN DE SCHIJF MOETEN HETZELFDE ZEGGEN. Dat zij uiteenliepen,
       was het bewijs van deze bevinding. */
    const inJournaal = journaal(o, { soort: REGEL.DODE_LETTER }).regels;
    assert.equal(inJournaal.length, 1);
    assert.equal(inJournaal[0].taaksleutel, 'cbs_bedrijfstakken');
  });

  test('een dode letter ZONDER taaksleutel wordt niet stil weggegooid', () => {
    const o = opslag({ werkmap: verseMap() });
    /* DE OUDE VORM: een dode letter van vóór het veld `taaksleutel` bestond.
       `null` en niet weggelaten — dat is wat `leesJson()` van zo'n bestand
       teruggeeft, en het verschil tussen null en een sleutel is hier het
       verschil tussen blijven staan en verdwijnen. */
    zetDodeLetter(o, { bron: 'cbs', taak_id: 'oud-cbs', waarom: 'HTTP 503', soort: 'TIJDELIJK' });
    assert.equal(dodeLetters(o)[0].taaksleutel, null);

    assert.equal(wisDodeLetter(o, 'cbs').length, 1,
      'ZONDER TAAKSLEUTEL WORDT ER NIETS GEWIST. Een aanroeper die alleen een bron weet, weet niet '
      + 'genoeg; stil alles van die bron wissen was de kapotte regel.');
    assert.equal(wisDodeLetter(o, 'cbs', { taaksleutel: 'cbs_vestigingen' }).length, 1,
      'een regel zonder taakidentiteit hoort niet op het succes van één taak te verdwijnen');
    assert.equal(wisDodeLetter(o, 'andere_bron', { taaksleutel: 'x', ookNaamloos: true }).length, 1,
      'en een andere bron raakt hem niet aan');
    assert.equal(wisDodeLetter(o, 'cbs', { taaksleutel: 'cbs_vestigingen', ookNaamloos: true }).length, 0,
      'pas als geen enkele taak van deze bron is mislukt, mag de naamloze regel weg');
  });
});

/* ==========================================================================
   BEVINDING B13 · HERSTEL IS NIET MEER BLIND VOOR DE AFGELEIDE LAGEN
   ========================================================================== */

describe('bevinding B13 · een afgebroken laagberekening laat geen onzichtbare wees achter', () => {
  test('herstel() vindt de wees onder afgeleiden/geografie/stage', async () => {
    const werkmap = verseMap();
    await grondleg({ werkmap });
    const o = opslag({ werkmap });

    const script = join(werkmap, 'breek-laag.mjs');
    writeFileSync(script, `
      const { draaiCyclus } = await import(${JSON.stringify(join(SCHEDULER, 'scheduler.mjs'))});
      const { taakregister } = await import(${JSON.stringify(join(SCHEDULER, 'taken.mjs'))});
      const { alleen } = await import(${JSON.stringify(join(SCHEDULER, 'proefopstelling.mjs'))});
      await draaiCyclus({
        werkmap: ${JSON.stringify(werkmap)},
        cyclusId: 'g1',
        register: alleen(taakregister(), 'bestuurlijke_gebieden'),
        herberekenProfielen: false,
        afgeleideLagen: { geografie: true, seo: false, authority: false, dashboard: false },
        /* HET ONDERBREKINGSPUNT: ná het stageren van de laag en vóór de
           bevestiging. Dat is de enige plek waar een weesbestand van een
           afgeleide laag kan ontstaan. */
        haken: { naGeografieStage: () => process.exit(1) },
      });
    `);
    const k = spawnSync(process.execPath, [script], { encoding: 'utf8' });
    assert.equal(k.status, 1, `het kindproces moest met 1 eindigen; stderr: ${k.stderr}`);

    const stagemap = join(werkmap, 'afgeleiden', 'geografie', 'stage');
    assert.deepEqual(readdirSync(stagemap), ['g1-geografie.json'],
      'er hoort een weesbestand van de afgebroken laagberekening te liggen');
    assert.equal(existsSync(join(werkmap, 'afgeleiden', 'geografie', 'actueel.json')), false,
      'en er hoort geen aanwijzing te zijn: de bevestiging is niet gehaald');

    const h = herstel(o);
    assert.equal(h.weesafgeleiden.length, 1,
      'EEN VALS "NIETS TE HERSTELLEN" IS ERGER DAN EEN FOUT. `herstel()` wandelde alleen `bronnen/` af '
      + `en meldde 0/0/0 terwijl deze wees er lag. Gemeten: ${JSON.stringify(h)}`);
    assert.equal(h.weesafgeleiden[0].laag, 'geografie');
    assert.equal(h.weesafgeleiden[0].taak_id, 'g1-geografie');
    assert.deepEqual(readdirSync(stagemap), [], 'de stage hoort leeg te zijn');
    assert.equal(readdirSync(join(werkmap, 'afgeleiden', 'geografie', 'onderbroken')).length, 1,
      'en de wees hoort bewaard te zijn, niet gewist');
    assert.ok(journaal(o, { soort: REGEL.AFGELEIDE_VERWORPEN }).regels.length,
      'met de BESTAANDE journaalsoort AFGELEIDE_VERWORPEN; een nieuwe soort zou de lezer die daarop '
      + 'filtert deze regels laten missen');
    assert.ok(journaal(o, { soort: REGEL.HERSTEL_WEESSTAGE }).regels.some((x) => x.laag === 'geografie'));

    /* TWEE KEER HERSTELLEN IS GEEN FOUT EN LEVERT NIETS NIEUWS. */
    const tweede = herstel(o);
    assert.deepEqual(tweede.weesafgeleiden, []);
  });
});

/* ==========================================================================
   IDEMPOTENTIE · DE DUBBELE TRIGGER EN DE CYCLUS-IDENTITEIT
   ========================================================================== */

describe('idempotentie van een ronde', () => {
  test('twee cycli met DEZELFDE trigger doen het werk één keer', async () => {
    const werkmap = verseMap();
    await grondleg({ werkmap });
    const reg = () => alleen(taakregister(), 'bestuurlijke_gebieden');
    const ronde = 'nacht-2026-12-03T03:00';

    const een = await draaiCyclus({
      werkmap, graaf: GRAAF, trigger: ronde, register: reg(),
      afgeleideLagen: false, herberekenProfielen: false,
    });
    assert.equal(een.gedraaid, true);
    assert.equal(een.aangeboden.length, 1);
    assert.equal(een.oordeel, 'PASS', `reden: ${JSON.stringify(een.oordeel_waarom)}`);

    const twee = await draaiCyclus({
      werkmap, graaf: GRAAF, trigger: ronde, register: reg(),
      afgeleideLagen: false, herberekenProfielen: false,
    });
    assert.equal(twee.gedraaid, false,
      'EEN TWEEDE TRIGGER VAN DEZELFDE RONDE MAG HET WERK NIET OPNIEUW DOEN. Het slot vangt de '
      + 'GELIJKTIJDIGE dubbele trigger; de volgtijdelijke heeft een sleutel van de RONDE nodig, want '
      + 'twee processen hebben twee cyclus-id\'s en `isAlGedaan()` werkt per cyclus-id.');
    assert.equal(twee.aangeboden.length, 0);
    assert.equal(twee.trigger_al_gedaan.cyclus, een.cyclus);
    assert.equal(twee.oordeel, 'PASS',
      'het bewaarde oordeel is het antwoord: de ronde IS gedaan, en dat opnieuw doen zou dubbele '
      + 'gegevensverwerking zijn');
    assert.equal(readdirSync(join(werkmap, 'triggers')).length, 1,
      'één ronde hoort één regel in het triggerregister te hebben');
  });

  test('een MISLUKTE ronde mag opnieuw: een trigger is geen permanente blokkade', async () => {
    const werkmap = verseMap();
    await grondleg({ werkmap });
    const ronde = 'nacht-die-misliep';
    const stuk = alleen(taakregister(), 'netbeheerder_register');
    stuk.netbeheerder_register = {
      ...stuk.netbeheerder_register,
      ophalen: async () => { throw new Error('https://example.invalid/netbeheerders gaf HTTP 503'); },
    };

    const een = await draaiCyclus({
      werkmap, graaf: GRAAF, trigger: ronde, register: stuk, grenzen: { pogingen: 1 },
      afgeleideLagen: false, herberekenProfielen: false,
    });
    assert.equal(een.oordeel, 'FAIL');

    const twee = await draaiCyclus({
      werkmap, graaf: GRAAF, trigger: ronde, register: alleen(taakregister(), 'netbeheerder_register'),
      nu: Date.now() + 60 * 60 * 1000,
      afgeleideLagen: false, herberekenProfielen: false,
    });
    assert.equal(twee.gedraaid, true,
      'EEN STORING MAG EEN RONDE NIET VOOR ALTIJD BLOKKEREN; dat is dezelfde valkuil als een slot '
      + 'zonder houdbaarheidsdatum');
    assert.equal(twee.aangeboden.length, 1);
    assert.equal(twee.oordeel, 'PASS', `reden: ${JSON.stringify(twee.oordeel_waarom)}`);
  });

  test('twee cycli kunnen nooit dezelfde cyclus-id krijgen', () => {
    const een = nieuwCyclusId();
    const twee = nieuwCyclusId();
    assert.notEqual(een, twee,
      'TWEE CYCLI DIE IN DEZELFDE MILLISECONDE STARTEN, KREGEN DEZELFDE ID. Gemeten: twee processen '
      + 'met `c1796332113921`, dus dezelfde taak-id\'s, hetzelfde stagepad en twee keer PASS.');
    for (const id of [een, twee]) {
      assert.ok(id.includes(`-${process.pid}-`),
        `de cyclus-id hoort de pid te dragen; gemeten ${id}`);
      /* De taak-id wordt `${cyclusId}-${sleutel}` en moet een geldig paddeel
         blijven: letters, cijfers, punt, liggend streepje, koppelteken, en
         maximaal 81 tekens. */
      assert.match(`${id}-cbs_bedrijfstakken`, /^[A-Za-z0-9][A-Za-z0-9_.-]{0,80}$/);
    }
  });
});
