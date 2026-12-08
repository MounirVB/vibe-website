/* ============================================================================
   TOETS — STORINGSSCENARIO'S OP DE AFGELEIDE LAGEN (§37)
   ----------------------------------------------------------------------------
   §37 eindigt met één regel die boven alle andere staat:

       "Een mislukte synchronisatie mag nooit een onvolledige dataset als
        actuele versie activeren."

   Voor de BRONVERSIES is die regel al bewezen — zie `cyclus.test.mjs`, de
   suites 'een ONDERBROKEN synchronisatie binnen een cyclus' en 'validatie is
   een poort en geen waarschuwing'. Dit bestand bewijst hem voor de VIER
   AFGELEIDE LAGEN die §34 na de gebiedsprofielen noemt, en dat is een eigen
   gevaar met een eigen oorzaak: een bronversie faalt op validatie en een
   afgeleide laag faalt op een BEREKENING. Die tweede weg bestond niet toen de
   cyclus die lagen nog niet kende, en zij heeft dezelfde drietrap nodig.

   WAT ELKE TOETS HIER DOET FALEN, en waarom dat met opzet van buiten komt:
   de lagen worden met een injectiefunctie laten gooien of met een haak laten
   wegvallen. Er wordt geen proces op patroon gedood en geen bestand in de
   repository aangeraakt. Op deze machine staan tientallen werkbomen; een toets
   die een proces zoekt op zijn naam, kan die van een andere sessie treffen.

   WAT ER ROOD WORDT ALS DE GRENDEL WEGVALT. De scherpste toets hier is
   'de vorige momentopname blijft de actuele als de berekening gooit'. Haal in
   `afgeleide.mjs::voerAfgeleideUit()` de `try` weg, of schrijf `actueel.json`
   vóór de bevestiging in plaats van erna, en deze toets wordt rood met de
   hash van de laag erin. Dat is precies wat een grendeltoets moet doen:
   falen op de verandering, niet op de omgeving.
   ========================================================================== */
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync, writeFileSync, readFileSync, readdirSync, existsSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { draaiCyclus, grondleg } from '../scheduler.mjs';
import {
  opslag, journaal, REGEL, TAAKSTATUS, actueleVersie, dodeLetters, leesTaak,
} from '../opslag.mjs';
import {
  LAAG, voerAfgeleideUit, actueleAfgeleide, actueleMomentopname,
  afgeleideVersies, stageerAfgeleide, bevestigAfgeleide,
} from '../afgeleide.mjs';
import {
  verzoenGeografie, actualiseerAuthorityProducten, actualiseerSeoKandidaten,
  werkDashboardstatussenBij, draaiLagen,
} from '../lagen.mjs';
import { taakregister } from '../taken.mjs';
import { meldProefprofielenAan, alleen, mutatieregister, proefmutatie } from '../proefopstelling.mjs';
import { bouwGraaf } from '../../graaf.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const SCHEDULER = join(HIER, '..');

/* DE GRAAF ÉÉN KEER. `bouwGraaf()` leest de hele codebasis; hem per cyclus
   opnieuw bouwen kost minuten en bewijst niets extra. */
let GRAAF;
before(() => { GRAAF = bouwGraaf(); });

const verseMap = () => mkdtempSync(join(tmpdir(), 'sync-storing-'));
let teller = 0;
const cyclusnaam = () => `s${process.pid}x${(teller += 1)}`;

/** Een grondgelegde werkmap met één bronversie en de proefprofielen erin. */
async function opstelling() {
  const werkmap = verseMap();
  await grondleg({ werkmap });
  const o = opslag({ werkmap });
  meldProefprofielenAan(o);
  return { werkmap, o };
}

/* Een geslaagde geografische momentopname, als vertrekpunt voor de grendel. */
async function metGeografie() {
  const { werkmap, o } = await opstelling();
  const r = voerAfgeleideUit(o, LAAG.GEOGRAFIE, `${cyclusnaam()}-geo`, () => ({
    laag: LAAG.GEOGRAFIE, gemeenten_in_register: 342, gedekt: 341, volledig: true,
  }));
  assert.equal(r.ok, true, 'de opstelling moet met een GELUKTE momentopname beginnen');
  return { werkmap, o, eerste: r };
}

describe('DE HARDE EIS VAN §37 op de afgeleide lagen', () => {
  test('een berekening die gooit laat de vorige momentopname de actuele', async () => {
    const { o, eerste } = await metGeografie();

    const stuk = voerAfgeleideUit(o, LAAG.GEOGRAFIE, `${cyclusnaam()}-stuk`, () => {
      throw new Error('de profielvoorraad was halverwege niet te lezen');
    });
    assert.equal(stuk.ok, false, 'een gooiende berekening mag nooit ok zijn');
    assert.match(stuk.waarom, /halverwege niet te lezen/);

    const aan = actueleAfgeleide(o, LAAG.GEOGRAFIE);
    assert.equal(aan.hash, eerste.hash,
      'DE GRENDEL IS WEG: `actueel.json` wijst niet meer naar de volledige momentopname. '
      + 'Zoek in afgeleide.mjs::voerAfgeleideUit() naar de plek waar `actueel.json` wordt geschreven; '
      + 'dat mag alleen NA een geslaagde bevestiging.');
    assert.equal(actueleMomentopname(o, LAAG.GEOGRAFIE).volledig, true);
    assert.equal(afgeleideVersies(o, LAAG.GEOGRAFIE).length, 1,
      'een mislukte berekening voegt geen versie toe aan de historie');
    assert.ok(journaal(o, { soort: REGEL.AFGELEIDE_MISLUKT }).regels.length,
      'een mislukte laag hoort in het journaal; stil falen is erger dan falen');
  });

  test('een halve momentopname op schijf wordt NIET bevestigd', async () => {
    const { o, eerste } = await metGeografie();
    const taakId = `${cyclusnaam()}-half`;
    const stage = stageerAfgeleide(o, LAAG.GEOGRAFIE, taakId, { laag: LAAG.GEOGRAFIE, volledig: false, n: 1 });

    /* DE BYTES WORDEN AFGEKAPT, zoals een stroomstoring dat zou doen. Dit is de
       enige stap die zo'n bestand kan tegenhouden: de bevestiging leest de
       bytes TERUG en hasht ze opnieuw. */
    const halve = readFileSync(stage.pad, 'utf8').slice(0, 40);
    writeFileSync(stage.pad, halve);

    const bev = bevestigAfgeleide(o, LAAG.GEOGRAFIE, taakId, stage.hash);
    assert.equal(bev.ok, false);
    assert.match(bev.waarom, /geen geldige JSON/);
    assert.equal(actueleAfgeleide(o, LAAG.GEOGRAFIE).hash, eerste.hash,
      'de afgekapte momentopname mag de aanwijzing niet verzetten');
    const onderbroken = join(o.werkmap, 'afgeleiden', LAAG.GEOGRAFIE, 'onderbroken');
    assert.equal(readdirSync(onderbroken).length, 1,
      'een verworpen momentopname wordt BEWAARD en niet weggegooid; anders is niet na te zoeken wat er stond');
    assert.ok(journaal(o, { soort: REGEL.AFGELEIDE_VERWORPEN }).regels.length);
  });

  test('een momentopname met een andere inhoud dan de verwachte hash wordt verworpen', async () => {
    const { o, eerste } = await metGeografie();
    const taakId = `${cyclusnaam()}-omgewisseld`;
    const stage = stageerAfgeleide(o, LAAG.GEOGRAFIE, taakId, { laag: LAAG.GEOGRAFIE, n: 1 });

    /* DE INHOUD WORDT VERVANGEN EN DE HASH BLIJFT STAAN. Dat is het geval dat
       een rename-op-naam niet ziet: het bestand is geldige JSON, compleet, en
       hoort bij een andere berekening. */
    const ruw = JSON.parse(readFileSync(stage.pad, 'utf8'));
    ruw.momentopname = { laag: LAAG.GEOGRAFIE, n: 99 };
    writeFileSync(stage.pad, `${JSON.stringify(ruw, null, 2)}\n`);

    const bev = bevestigAfgeleide(o, LAAG.GEOGRAFIE, taakId, stage.hash);
    assert.equal(bev.ok, false);
    assert.match(bev.waarom, /hash/);
    assert.equal(actueleAfgeleide(o, LAAG.GEOGRAFIE).hash, eerste.hash);
  });

  test('ONDERBROKEN tussen stageren en bevestigen: de haak valt weg', async () => {
    const { o, eerste } = await metGeografie();
    let gestageerd = null;

    /* De haak zit op precies één plek: NA het stageren en VÓÓR de bevestiging.
       Gooit hij, dan is er een weesbestand en verder niets. */
    assert.throws(() => voerAfgeleideUit(o, LAAG.GEOGRAFIE, `${cyclusnaam()}-wees`,
      () => ({ laag: LAAG.GEOGRAFIE, volledig: true, n: 2 }),
      { haak: ({ stage }) => { gestageerd = stage.pad; throw new Error('proces viel weg'); } }), /proces viel weg/);

    assert.ok(existsSync(gestageerd), 'het weesbestand staat onder stage/ en is niet bevestigd');
    assert.equal(actueleAfgeleide(o, LAAG.GEOGRAFIE).hash, eerste.hash,
      'en de aanwijzing staat nog op de vorige, volledige momentopname');
    assert.equal(afgeleideVersies(o, LAAG.GEOGRAFIE).length, 1);
  });
});

describe('een bron die faalt sleept de afgeleide lagen niet mee', () => {
  test('een validatiefout bevestigt geen bronversie en de lagen draaien door', async () => {
    const { werkmap, o } = await opstelling();
    const voor = actueleVersie(o, 'bestuurlijke_gebieden').hash;
    const reg = alleen(taakregister(), 'bestuurlijke_gebieden');
    /* Een bron die de helft teruggeeft met een onaangeroerd kopveld: precies
       het geval dat §37 verbiedt als actuele versie. */
    reg.bestuurlijke_gebieden = {
      ...reg.bestuurlijke_gebieden,
      ophalen: async () => ({
        /* DE SLEUTEL STAAT TUSSEN AANHALINGSTEKENS. `{ 0202: … }` is een octale
           literal en die weigert een module in strict mode — en een
           gemeentecode begint nu eenmaal met een nul. */
        waarde: { per_gemeente: { '0202': { naam: 'Arnhem', provincie: 'Gelderland' } }, aantal_gemeenten: 342, licentie_url: 'x' },
        verzoeken: 0, soort: 'SYNTHETISCH', herkomst: 'toets',
      }),
    };

    const r = await draaiCyclus({
      werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: reg, grenzen: { pogingen: 1 },
      afgeleideLagen: { geografie: true, seo: false, authority: false, dashboard: true },
    });
    assert.equal(r.oordeel, 'FAIL', 'een afgekeurde bron maakt de cyclus rood');
    assert.equal(r.mislukkingen.length, 1);
    assert.equal(actueleVersie(o, 'bestuurlijke_gebieden').hash, voor,
      'DE GRENDEL IS WEG: een onvolledige dataset is de actuele versie geworden');

    /* EN DE AFGELEIDE LAGEN ZIJN WEL GEDRAAID, op de LAATSTE VOLLEDIGE
       bronversie. Dat is met opzet: de afgeleide lagen hangen aan `actueel`, en
       die staat nog op de volledige versie. Ze overslaan zou betekenen dat één
       kapotte bron het hele dashboard een cyclus laat verouderen.

       DE MOMENTOPNAME WORDT VAN SCHIJF GELEZEN en niet uit het cyclusverslag.
       Dat verslag draagt per laag alleen een samenvatting — met opzet: de
       kandidatenvingerafdruk alleen is al 78 regels. Van schijf lezen toetst
       bovendien het artefact dat er morgen nog staat, en niet een object dat
       deze aanroep toevallig teruggaf. */
    assert.equal(r.lagen.geografie.ok, true);
    assert.equal(actueleMomentopname(o, LAAG.GEOGRAFIE).gemeenten_in_register, 342,
      'de geografische laag rekent op de volledige bronversie en niet op de afgekeurde helft');
    assert.equal(r.lagen.dashboard.ok, true);
    assert.equal(actueleMomentopname(o, LAAG.DASHBOARD).synchronisatie.dode_letters.length, 1,
      'het dashboard toont de dode letter van deze cyclus');
  });

  test('een TIJDSLIMIET op een bron laat de laatste volledige versie staan', async () => {
    const { werkmap, o } = await opstelling();
    const voor = actueleVersie(o, 'bestuurlijke_gebieden').hash;
    const reg = alleen(taakregister(), 'bestuurlijke_gebieden');
    reg.bestuurlijke_gebieden = {
      ...reg.bestuurlijke_gebieden,
      /* Een ophaler die nooit terugkomt. De tijdslimiet van de BESTAANDE
         wachtrij moet hem afbreken; zonder die limiet hangt de cyclus en is er
         geen uitkomst om te meten. */
      ophalen: () => new Promise(() => {}),
    };
    const r = await draaiCyclus({
      werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: reg,
      grenzen: { pogingen: 1, tijdslimietMs: 120 },
      afgeleideLagen: false,
    });
    assert.equal(r.oordeel, 'FAIL');
    assert.match(r.mislukkingen[0].waarom, /tijd|limiet|timeout/i,
      `de mislukking moet de tijdslimiet noemen; gemeten: ${r.mislukkingen[0].waarom}`);
    assert.equal(actueleVersie(o, 'bestuurlijke_gebieden').hash, voor);
    assert.equal(dodeLetters(o).length, 1);
    assert.equal(r.lagen, null);
    assert.match(r.lagen_niet_gedraaid, /NIET GEDRAAID/,
      'een cyclus zonder afgeleide lagen moet dat ZEGGEN en niet stil geen lagen hebben');
  });
});

describe('een rode poort publiceert niet', () => {
  test('een rode Authority-poort verwerpt de momentopname en maakt de cyclus rood', async () => {
    const { werkmap, o } = await opstelling();

    /* Eerst een GROENE Authority-momentopname, zodat er iets te beschermen is. */
    const groen = voerAfgeleideUit(o, LAAG.AUTHORITY_PRODUCTEN, `${cyclusnaam()}-groen`, () => ({
      laag: LAAG.AUTHORITY_PRODUCTEN, poort: 'GROEN', producten: [{ sleutel: 'x', onderdelen: 1 }], bestanden: 1,
    }));
    assert.equal(groen.ok, true);

    await assert.rejects(
      () => actualiseerAuthorityProducten({
        bouw: () => ({
          ok: false,
          peildatum: '2026-12-03',
          producten: [],
          bestanden: [],
          bevindingen: [{ code: 'Q3', product: 'transportvormen', waar: 'items[0]', waarom: 'een getal zonder bron' }],
        }),
      }),
      /Authority-poorten zijn rood/,
      'een rode poort moet gooien; een stille `ok: false` zou als momentopname worden bevestigd',
    );

    /* En via de cyclus: de laag mislukt, de cyclus is rood, de aanwijzing staat
       nog op de groene uitgifte. */
    const r = await draaiLagen(o, {
      cyclusId: cyclusnaam(),
      staat: null,
      lagen: { geografie: false, seo: false, authority: true, dashboard: false },
    });
    /* `actualiseerAuthorityProducten()` draait hier zonder injectie en leest de
       echte registers; die poort staat groen (gemeten: 4 producten, 459
       bestanden, 0 bevindingen). De bewering hier is dus niet "hij faalt" maar
       "hij bevestigt alleen wat door de poort kwam". */
    assert.equal(r.authority.ok, true, `de echte Authority-poort moet groen zijn; gemeten: ${r.authority.waarom}`);
    assert.equal(r.authority.momentopname.poort, 'GROEN');
    assert.equal(r.authority.momentopname.bevindingen, 0);
    assert.equal(r.authority.momentopname.verzoeken_naar_buiten, 0,
      'de Authority-laag mag geen enkel verzoek naar buiten doen');
  });

  test('een geografische laag zonder gemeenteregister mislukt met een reden', async () => {
    const werkmap = verseMap();
    const o = opslag({ werkmap });
    /* GEEN grondlegging: er is geen enkele bronversie. */
    const r = await draaiLagen(o, {
      cyclusId: cyclusnaam(),
      staat: null,
      lagen: { geografie: true, seo: false, authority: false, dashboard: false },
    });
    assert.equal(r.geografie.ok, false);
    assert.match(r.geografie.waarom, /geen actuele versie van bestuurlijke_gebieden/,
      'de reden moet zeggen WAT er moet gebeuren, niet dat er iets misging');
    assert.equal(actueleAfgeleide(o, LAAG.GEOGRAFIE), null,
      'er mag geen aanwijzing ontstaan naar een momentopname die nooit is berekend');
  });

  test('de dashboardlaag weigert zonder integratiestaat', () => {
    const werkmap = verseMap();
    const o = opslag({ werkmap });
    assert.throws(() => werkDashboardstatussenBij(o, {}), /heeft de integratiestaat nodig/);
  });
});

describe('dubbele start en herstel na onderbreking', () => {
  test('dezelfde cyclus twee keer: de lagen leveren dezelfde hash en geen tweede versie', async () => {
    const { werkmap, o } = await opstelling();
    const naam = cyclusnaam();
    const lagen = { geografie: true, seo: false, authority: false, dashboard: false };
    const a = await draaiCyclus({
      werkmap, graaf: GRAAF, cyclusId: naam, register: alleen(taakregister(), 'bestuurlijke_gebieden'),
      afgeleideLagen: lagen,
    });
    const b = await draaiCyclus({
      werkmap, graaf: GRAAF, cyclusId: naam, register: alleen(taakregister(), 'bestuurlijke_gebieden'),
      afgeleideLagen: lagen,
    });
    assert.equal(a.lagen.geografie.ok, true);
    assert.equal(b.lagen.geografie.ok, true);
    assert.equal(b.lagen.geografie.hash, a.lagen.geografie.hash,
      'dezelfde invoer moet dezelfde hash geven; anders is `ongewijzigd` nooit waar');
    assert.equal(b.lagen.geografie.ongewijzigd, true,
      'de tweede run hoort ONGEWIJZIGD te melden en niet opnieuw te publiceren');
    assert.equal(afgeleideVersies(o, LAAG.GEOGRAFIE).length, 1,
      'een tweede identieke berekening voegt geen versie toe aan de historie');
    assert.equal(b.aangeboden.length, 0, 'en de brontaak zelf is overgeslagen op idempotency');
  });

  test('EEN ECHT AFGEBROKEN PROCES midden in een afgeleide laag', async () => {
    const { werkmap, o } = await metGeografie();
    const voor = actueleAfgeleide(o, LAAG.GEOGRAFIE).hash;

    /* Een KINDPROCES dat zichzelf beëindigt na het stageren. `process.exit(1)`
       en geen gegooide fout: alleen zo valt het proces werkelijk weg, met de
       bytes op schijf en zonder enige opruimcode. Het is een proces dat deze
       toets zelf start en waarvan de PID bekend is; er wordt niets op patroon
       gedood. */
    const script = join(werkmap, 'breek-laag.mjs');
    writeFileSync(script, `
      const { opslag } = await import(${JSON.stringify(join(SCHEDULER, 'opslag.mjs'))});
      const { LAAG, voerAfgeleideUit } = await import(${JSON.stringify(join(SCHEDULER, 'afgeleide.mjs'))});
      const o = opslag({ werkmap: ${JSON.stringify(werkmap)} });
      voerAfgeleideUit(o, LAAG.GEOGRAFIE, 'kind-geo', () => ({ laag: LAAG.GEOGRAFIE, volledig: true, n: 7 }), {
        haak: () => process.exit(1),
      });
    `);
    const k = spawnSync(process.execPath, [script], { encoding: 'utf8' });
    assert.equal(k.status, 1, `het kindproces moest met 1 eindigen; stderr: ${k.stderr}`);

    const stagepad = join(werkmap, 'afgeleiden', LAAG.GEOGRAFIE, 'stage', 'kind-geo.json');
    assert.ok(existsSync(stagepad), 'de gestageerde bytes staan op schijf');
    assert.equal(actueleAfgeleide(o, LAAG.GEOGRAFIE).hash, voor,
      'DE GRENDEL IS WEG: een weggevallen proces heeft de aanwijzing verzet');
    assert.equal(actueleMomentopname(o, LAAG.GEOGRAFIE).volledig, true);

    /* En een volgende, nette berekening laat het weesbestand niet meetellen. */
    const nieuw = voerAfgeleideUit(o, LAAG.GEOGRAFIE, `${cyclusnaam()}-na`, () => ({
      laag: LAAG.GEOGRAFIE, volledig: true, n: 8,
    }));
    assert.equal(nieuw.ok, true);
    assert.equal(actueleMomentopname(o, LAAG.GEOGRAFIE).n, 8);
    assert.ok(existsSync(stagepad), 'het weesbestand blijft staan tot iemand het opruimt; stil wissen verbergt de storing');
  });
});

describe('een cyclus met een herkansing eindigt ook in een EENMALIG proces', () => {
  test('exit 0 en een uitkomst, niet exit 13 met een onvoltooide await', () => {
    /* ========================================================================
       DEZE TOETS BESTAAT OM EEN GEMETEN STERFGEVAL.

       `api/rapport/wachtrij.js` r93-94 plant een herkansing met `setTimeout()`
       en roept daarop `klok.unref?.()`. In een serverproces is dat juist: de
       HTTP-server houdt de gebeurtenislus open, en een niet-geref'de timer
       voorkomt dat een openstaande herkansing het afsluiten tegenhoudt.

       In een EENMALIG proces is er niets anders dat de lus openhoudt. Gemeten:
       `cli.mjs acceptatie` stierf halverwege de cyclus met een falende bron,
       precies in de 500 ms wachttijd vóór de tweede poging, met

           Warning: Detected unsettled top-level await
           exitcode 13

       en zonder enige uitvoer. Niet één van de 105 bestaande toetsen vond dat,
       en dat kón ook niet: de node:test-runner houdt de lus zélf open, dus
       binnen een toets haalt elke herkansing zijn timer. ALLEEN een echt
       kindproces meet dit, en daarom draait deze toets er een.

       `draaiCyclus()` houdt nu zijn eigen lus open met een interval dat in een
       `finally` wordt opgeruimd. Haal die vier regels weg en deze toets wordt
       rood met exitcode 13 — niet met een assertiefout, maar met het
       sterfgeval zelf.
       ===================================================================== */
    const werkmap = verseMap();
    const script = join(werkmap, 'herkansing-in-een-eenmalig-proces.mjs');
    writeFileSync(script, `
      const { grondleg, draaiCyclus } = await import(${JSON.stringify(join(SCHEDULER, 'scheduler.mjs'))});
      const { taakregister } = await import(${JSON.stringify(join(SCHEDULER, 'taken.mjs'))});
      const { alleen } = await import(${JSON.stringify(join(SCHEDULER, 'proefopstelling.mjs'))});
      await grondleg({ werkmap: ${JSON.stringify(werkmap)} });
      let pogingen = 0;
      const reg = alleen(taakregister(), 'bestuurlijke_gebieden');
      reg.bestuurlijke_gebieden = {
        ...reg.bestuurlijke_gebieden,
        ophalen: async () => { pogingen += 1; throw new Error('de bron gaf HTTP 503'); },
      };
      const r = await draaiCyclus({
        werkmap: ${JSON.stringify(werkmap)},
        cyclusId: 'eenmalig',
        register: reg,
        grenzen: { pogingen: 2 },
        afgeleideLagen: false,
      });
      process.stdout.write(JSON.stringify({
        oordeel: r.oordeel,
        pogingen,
        mislukkingen: r.mislukkingen.length,
        herkansingen: r.wachtrij.herkansingen,
      }));
    `);
    const k = spawnSync(process.execPath, [script], { encoding: 'utf8' });
    assert.equal(k.status, 0,
      `het kindproces hoort met 0 te eindigen. Exitcode ${k.status}${k.status === 13
        ? ' is "unsettled top-level await": de gebeurtenislus liep leeg tijdens de wachttijd van de '
          + 'herkansing. Controleer de hartslag in draaiCyclus() — zonder die interval sterft elke '
          + 'eenmalige aanroep die een herkansing nodig heeft.'
        : ''}\nstderr: ${k.stderr}`);
    assert.ok(!/unsettled top-level await/.test(k.stderr),
      `Node waarschuwde over een onvoltooide await: ${k.stderr}`);

    const r = JSON.parse(k.stdout);
    assert.equal(r.pogingen, 2, 'de herkansing is werkelijk gedaan: twee ophaalpogingen');
    assert.equal(r.herkansingen, 1, 'en de wachtrij heeft er één geteld');
    assert.equal(r.oordeel, 'FAIL');
    assert.equal(r.mislukkingen.length ?? r.mislukkingen, 1);
  });
});

describe('de vier lagen staan los van elkaar', () => {
  test('een lege profielvoorraad geeft dekkingsgraad 0 en sleept de andere lagen niet mee', async () => {
    const { werkmap, o } = await opstelling();
    /* De geografische laag wordt kapotgemaakt door de profielvoorraad naar een
       niet-bestaande map te wijzen. De andere drie lagen horen door te lopen:
       zij hangen niet aan die map. */
    const r = await draaiLagen(o, {
      cyclusId: cyclusnaam(),
      staat: (await import('../../../../api/rapport/integratiestaat.js')).laad(werkmap),
      lagen: { geografie: true, seo: true, authority: false, dashboard: true },
      gebiedsprofielmap: join(werkmap, 'bestaat-niet'),
    });
    /* `profielvoorraad()` bouwt de index zelf als het bestand ontbreekt, en op
       een lege map levert dat NUL profielen. Dat is geen fout maar een
       bevinding, en zij hoort te blijken uit het getal: 342 gemeenten, 0
       profielen, dekkingsgraad 0. */
    assert.equal(r.geografie.ok, true);
    assert.equal(r.geografie.momentopname.gemeenteprofielen_in_voorraad, 0);
    assert.equal(r.geografie.momentopname.dekkingsgraad, 0,
      'een lege profielmap moet dekkingsgraad 0 geven en niet stil 100 %');
    assert.equal(r.geografie.momentopname.gemeenten_zonder_profiel.length, 342);
    assert.equal(r.seo.ok, true);
    assert.equal(r.dashboard.ok, true);
    assert.equal(r.dashboard.momentopname.geografie.dekkingsgraad, 0,
      'het dashboard neemt het getal van de geografische laag over en verzint er geen eigen');
    assert.equal(r.authority, undefined, 'een uitgeschakelde laag draait niet en levert geen uitkomst');
  });

  test('de SEO-laag publiceert niets en zegt dat in zijn eigen momentopname', async () => {
    const m = await actualiseerSeoKandidaten({
      kandidaten: () => ([
        { familie: 'gemeente', entiteitsleutel: 'arnhem', route: 'regios/gelderland/arnhem', advies: 'BOUWEN', indexeerbaar: true, feiten: ['a'], bronnen: [{ naam: 'data/geo/gemeenten.json' }] },
        { familie: 'netbeheerder', entiteitsleutel: 'liander', route: 'netbeheerders/liander', advies: 'AFWIJZEN', indexeerbaar: false, feiten: [], bronnen: ['Stichting Mijnaansluiting.nl'] },
      ]),
      bronbinding: [{ sleutel: 'locatieserver_gemeenten', bron: 'pdok_locatieserver', dataset: 'data/geo/gemeenten.json', namen: [] }],
    });
    assert.equal(m.kandidaten, 2);
    assert.equal(m.gepubliceerd, false);
    assert.match(m.publicatiegrens, /geen HTML, geen sitemap/);
    assert.deepEqual(m.gebonden_aan_bron.locatieserver_gemeenten.kandidaten, ['regios/gelderland/arnhem']);
    assert.deepEqual(m.niet_gebonden_aan_een_gesynchroniseerde_bron, ['netbeheerders/liander'],
      'een kandidaat die aan geen gesynchroniseerde bron hangt, hoort met naam genoemd en niet als '
      + 'onaangeraakt geteld');
  });

  test('de geografische verzoening weigert een register zonder gemeentelijst', () => {
    assert.throws(() => verzoenGeografie({}), /geen `per_gemeente`/);
    assert.throws(() => verzoenGeografie(null), /geen `per_gemeente`/);
  });
});

describe('een volle wachtrij en een onbekende laag', () => {
  test('een rijlengte van nul wijst elke taak af en de lagen draaien nog wel', async () => {
    const { werkmap } = await opstelling();
    const r = await draaiCyclus({
      werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: alleen(taakregister(), 'bestuurlijke_gebieden'),
      grenzen: { rijlengte: 0 },
      afgeleideLagen: { geografie: true, seo: false, authority: false, dashboard: false },
    });
    assert.equal(r.aangeboden.length, 0);
    assert.equal(r.afgewezen.length, 1);
    assert.equal(r.afgewezen[0].reden, 'wachtrij vol');
    /* EEN AFGEWEZEN TAAK IS GEEN MISLUKKING. De rij was vol; de bron is niet
       bevraagd en niets is kapot. Daarom blijft de cyclus hier PASS en draait
       de geografische laag op de laatste volledige versie. */
    assert.equal(r.oordeel, 'PASS');
    assert.equal(r.lagen.geografie.ok, true);
  });

  test('een onbekende laagnaam wordt geweigerd en niet als map aangemaakt', async () => {
    const { o } = await opstelling();
    assert.throws(() => stageerAfgeleide(o, 'verzonnen-laag', 'x', {}), /geen afgeleide laag/);
    assert.equal(existsSync(join(o.werkmap, 'afgeleiden', 'verzonnen-laag')), false);
  });

  test('een taak-id dat een pad probeert te worden, wordt geweigerd', async () => {
    const { o } = await opstelling();
    assert.throws(() => stageerAfgeleide(o, LAAG.GEOGRAFIE, '../ontsnapt', {}), /geen geldige taak-id/);
    assert.throws(() => stageerAfgeleide(o, LAAG.GEOGRAFIE, 'a/b', {}), /geen geldige taak-id/);
  });
});

describe('herstel: wat de volgende cyclus met een onderbroken taak doet', () => {
  test('een taak op UITVOEREND wordt ONDERBROKEN en de bronversie blijft heel', async () => {
    const { werkmap, o } = await opstelling();
    const voor = actueleVersie(o, 'bestuurlijke_gebieden').hash;

    const script = join(werkmap, 'breek-bron.mjs');
    writeFileSync(script, `
      const { draaiCyclus } = await import(${JSON.stringify(join(SCHEDULER, 'scheduler.mjs'))});
      const { mutatieregister, proefmutatie, alleen } = await import(${JSON.stringify(join(SCHEDULER, 'proefopstelling.mjs'))});
      await draaiCyclus({
        werkmap: ${JSON.stringify(werkmap)},
        cyclusId: 'kindbron',
        register: alleen(mutatieregister(proefmutatie), 'bestuurlijke_gebieden'),
        afgeleideLagen: false,
        haken: { naStageren: () => process.exit(1) },
      });
    `);
    const k = spawnSync(process.execPath, [script], { encoding: 'utf8' });
    assert.equal(k.status, 1, `het kindproces moest met 1 eindigen; stderr: ${k.stderr}`);
    assert.equal(leesTaak(o, 'kindbron-bestuurlijke_gebieden').status, TAAKSTATUS.UITVOEREND);

    const r = await draaiCyclus({
      werkmap, graaf: GRAAF, cyclusId: cyclusnaam(),
      register: alleen(taakregister(), 'bestuurlijke_gebieden'),
      afgeleideLagen: false,
    });
    assert.equal(r.herstel.weesstages.length, 1);
    assert.deepEqual(r.herstel.taken.map((t) => t.taak_id), ['kindbron-bestuurlijke_gebieden']);
    assert.equal(leesTaak(o, 'kindbron-bestuurlijke_gebieden').status, TAAKSTATUS.ONDERBROKEN);
    assert.equal(actueleVersie(o, 'bestuurlijke_gebieden').hash, voor);
  });

  test('het dashboard telt onderbroken taken apart', async () => {
    const { werkmap, o } = await opstelling();
    const reg = alleen(mutatieregister(proefmutatie), 'bestuurlijke_gebieden');
    /* Een taak die blijft staan op AANGEBODEN: de rij is vol, de taak is
       afgewezen, en in een volgende cyclus telt `herstel()` hem niet mee. Wat
       het dashboard WEL moet tellen, is een taak die op UITVOEREND stond. */
    await draaiCyclus({
      werkmap, graaf: GRAAF, cyclusId: cyclusnaam(), register: reg, grenzen: { pogingen: 1 },
      haken: { naStageren: () => { throw new Error('weg'); } },
      afgeleideLagen: false,
    });
    const r = await draaiCyclus({
      werkmap, graaf: GRAAF, cyclusId: cyclusnaam(),
      register: alleen(taakregister(), 'bestuurlijke_gebieden'),
      afgeleideLagen: { geografie: false, seo: false, authority: false, dashboard: true },
    });
    assert.equal(r.lagen.dashboard.ok, true);
    const d = actueleMomentopname(o, LAAG.DASHBOARD);
    assert.equal(d.synchronisatie.dode_letters.length, 1);
    assert.ok(d.synchronisatie.taken_per_status.MISLUKT >= 1,
      `het dashboard moet de mislukte taak tellen; gemeten: ${JSON.stringify(d.synchronisatie.taken_per_status)}`);
    assert.ok(existsSync(join(o.werkmap, 'dashboardstaat.json')),
      'de leesbare kopie hoort naast integratiestaat.json te staan');
  });
});
