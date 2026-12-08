/* ============================================================================
   TOETS — DE ECHTE KETEN (§11) EN DE BUNDEL DIE DE HELE KETEN DRAAIT
   ----------------------------------------------------------------------------
   DIT BESTAND HEEFT TWEE TAKEN, en de tweede is de reden dat het bestaat.

   1 · HET MECHANISME VAN `echte-keten.mjs` NAMETEN: de opname, de herhaling,
       het surrogaat, en de regel dat een onbereikbare bron NIET_GEMETEN heet en
       nooit PASS.

   2 · DE BUNDEL ZIJN DIE DE HELE KETEN DRAAIT. §14 noemde de mutatieklasse
       'Dependency Graph' ONGEDEKT met deze grond: "een MUTATIE op de graaf zou
       een andere vraag stellen — vangen de toetsen een verbroken schakel — en
       dat vraagt eerst een bundel die de hele keten draait. Die bestaat nog
       niet." Dit is die bundel.

   WAT EEN GRAAFMUTATIE STIL KAN SLOPEN, en waarom geen bestaande toets dat zag.
   De herberekening van een rapportage loopt NIET via de graaf: `verwerkBron()`
   gebruikt `geraakteRapportages(index, bron)`, en die leest de bronnen die een
   PROFIEL zelf declareert. De graaf levert iets anders: `invalidatieplan()`
   haalt er zijn DATASETS, MODULES en HERBOUWSTAPPEN uit. Verdwijnt de rand
   bron → module uit de graaf, dan blijft elke rapportage netjes herberekenen,
   blijft elke cyclus groen — en meldt het invalidatieplan dat deze bron geen
   enkele module raakt. Dan rebuildt niemand de 431 gegenereerde pagina's, en
   niets wordt rood.

   DAAROM MEET DEZE BUNDEL DE KOPPELING EN NIET DE LIJST. De eis is niet "de
   graaf noemt locatieprofiel"; de eis is dat de graaf de module noemt WAARIN DE
   WAARDE IS AANGEKOMEN. Welke module dat is, meet de ketenproef zelf: schakel 7
   leest de gemeentenaam uit een module van het samengestelde rapport. Schakel 5
   leest wat de graaf over diezelfde bron zegt. Lopen die twee uiteen, dan is er
   een verbroken schakel — en dat is precies de vraag die §14 wilde stellen.

   DE GEBRUIKERSREIS WORDT GEDRAAID EN NIET NAGEBOOTST. De keten loopt hier via
   `cli.mjs echte-keten --json`, in een kindproces, precies zoals een beheerder
   hem aanroept. Een toets die `draaiEchteKeten()` rechtstreeks aanroept, zou de
   CLI-ingang niet dekken — en die ingang is de helft van de oplevering.

   NUL VERZOEKEN NAAR BUITEN. Zonder `--echt` draait de CLI op
   `pdokSurrogaat()`. De ECHTE ronde is apart gemeten en staat als getal in het
   verslag; een toets die bij elke run een dienst van een derde bevraagt, is
   verkeer en geen toets.
   ========================================================================== */
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import {
  draaiEchteKeten, pdokSurrogaat, opnemer, herhaler, metStatus, zonderLicentie,
  echteTaak, SCHAKELS_11, SCHAKEL, kostenverschil,
} from '../echte-keten.mjs';
import {
  haalBestuurlijkeGebieden, valideerGemeenteregister, taakregister, foutsoortVan,
  GEMEENTEREGISTER,
} from '../taken.mjs';
import { seoUitkomst } from '../ketenproef.mjs';
import { naadtekst } from '../seonaad.mjs';
import { WORTEL } from '../opslag.mjs';
import { bouwGraaf } from '../../graaf.mjs';
import { zonderCommentaar, zonderTekenreeksen } from '../../../qa/statisch.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const CLI = join(HIER, '..', 'cli.mjs');

/* ============================================================================
   DE KETEN DRAAIT ÉÉN KEER, VIA DE CLI, EN ELKE TOETS LEEST DIE UITSLAG.
   ----------------------------------------------------------------------------
   Twaalf schakels betekenen drie werkmappen, zeven cycli en een `bouwGraaf()`.
   Dat is ongeveer tien seconden. Hem per toets opnieuw draaien zou de bundel
   boven de tijdslimiet van de mutatieproef duwen (180 s) en bewijst niets
   extra: elke toets hieronder leest een ANDER deel van dezelfde uitslag.
   ========================================================================== */
let KETEN = null;
let CLI_UIT = null;
let GRAAF = null;

before(() => {
  const r = spawnSync(process.execPath, [CLI, 'echte-keten', '--json'], {
    encoding: 'utf8', timeout: 150000,
  });
  CLI_UIT = r;
  assert.equal(r.status, 0,
    `cli.mjs echte-keten --json gaf exitcode ${r.status}. stderr:\n${r.stderr}\nstdout (begin):\n`
    + `${String(r.stdout).slice(0, 2000)}`);
  KETEN = JSON.parse(r.stdout);
  GRAAF = bouwGraaf();
});

const schakel = (nr) => KETEN.schakels.find((s) => s.nr === nr);

describe('de twaalf schakels van §11, op een bronversie uit de ophaalfunctie', () => {
  test('elke schakel die §11 noemt komt precies één keer voor, in die orde', () => {
    assert.equal(KETEN.schakels.length, SCHAKELS_11.length);
    assert.deepEqual(KETEN.schakels.map((s) => s.schakel), [...SCHAKELS_11],
      'een schakel die van plaats verschuift of wegvalt, verdwijnt stil uit de uitslag');
    assert.deepEqual(KETEN.schakels.map((s) => s.nr), SCHAKELS_11.map((_, i) => i + 1));
  });

  test('geen enkele schakel is een GAT, en geen enkele is NIET_GEMETEN', () => {
    const slecht = KETEN.schakels.filter((s) => s.uitkomst === SCHAKEL.GAT || s.uitkomst === SCHAKEL.NIET_GEMETEN);
    assert.deepEqual(slecht.map((s) => `${s.nr} ${s.schakel}: ${s.waarom}`), [],
      'een GAT betekent dat de keten daar niet doorloopt; een NIET_GEMETEN dat deze run het niet heeft kunnen meten');
    assert.equal(KETEN.oordeel, 'PASS');
  });

  test('de SEO-schakel VOLGT DE METING en draagt een pad, geen vaste tekst', () => {
    /* VALKUIL 12 OMGEKEERD, EN NU ZONDER DE UITKOMST VAST TE PINNEN. Hier stond
       `assert.equal(s.uitkomst, SCHAKEL.NAAD)` met de aantekening dat de toets
       rood zou worden zodra de naad werd gedicht en dan moest worden
       omgedraaid. Dat is precies een poort die de reparatie tegenhoudt die zij
       moest bewaken. De uitkomst is nu de GEMETEN stand: `seoUitkomst()` over
       de meting die in het bewijs staat. Wordt de naad gedicht in
       `entiteiten.mjs`, dan slaat deze schakel om naar PASS en blijft deze
       toets groen — en een gedichte naad kan niet stil NAAD blijven heten.
       Zie `test/seonaad.test.mjs` voor de meting zelf. */
    const s = schakel(8);
    assert.notEqual(s.bewijs.naad, undefined,
      'schakel 8 hoort de meting MEE te dragen; zonder haar is de uitkomst niet na te rekenen');
    assert.equal(s.uitkomst, seoUitkomst(s.bewijs.naad),
      'de uitkomst van schakel 8 loopt niet gelijk op met zijn eigen meting');
    assert.notEqual(s.uitkomst, SCHAKEL.NIET_GEMETEN,
      `de naad hoort in deze boom meetbaar te zijn; er staat: ${s.waarom}`);
    assert.equal(s.waarom, naadtekst(s.bewijs.naad),
      'de reden hoort uit de meting te worden opgebouwd en niet uit een constante');
    if (s.uitkomst === SCHAKEL.NAAD) {
      assert.match(s.waarom, /scripts\/seo\/pseo\/entiteiten\.mjs/,
        'een naad zonder pad is een mening');
    }
    assert.ok(s.bewijs.gebonden_aan_de_gemuteerde_bronnen.length > 0,
      'de kandidatenlijst wordt wel aan de gewijzigde bronnen gebonden; dat is wat de schakel WEL draagt');
  });

  test('de ophaalronde gaat door de ECHTE ophaalfunctie en kost twee verzoeken', () => {
    const s = schakel(2);
    assert.equal(s.uitkomst, SCHAKEL.PASS);
    assert.equal(s.bewijs.ophaalwijze, 'EXTERN',
      'alleen bij EXTERN vraagt verwerkBron() een token uit de tokenemmer; dan is de tempogrens gedraaid');
    assert.equal(s.bewijs.verzoeken_in_het_journaal, 2,
      'een derde verzoek is een verzoek dat niemand heeft verantwoord');
    assert.equal(s.bewijs.gemeten.gemeenten, 342);
    assert.ok(s.bewijs.gemeten.licentie, 'zonder gebruiksrecht mag geen veld van deze bron in een klantdocument');
  });

  test('zonder --echt is `verzoeken_naar_buiten` NUL en niet "twee die niet de deur uit gingen"', () => {
    assert.equal(KETEN.echt, false);
    assert.equal(KETEN.verzoeken_naar_buiten, 0);
    /* EN DIE NUL IS GETELD EN NIET AFGELEID. Zie `externe-ronde.mjs`: dit getal
       kwam uit `echt ? op.verzoeken() : 0` en komt nu uit de telling van
       antwoorden die GEMETEN van buiten kwamen. In surrogaatmodus hoort de
       gemeten stand `false` te zijn en niet `null`. */
    assert.equal(KETEN.extern_gemeten, false,
      `de externheid hoort gemeten false te zijn; er staat: ${KETEN.externheid}`);
    assert.ok(KETEN.externheid && KETEN.externheid.length > 40, 'zonder reden is dit een vlag');
    assert.equal(KETEN.ophaalronden_opgenomen, 2,
      'de opname bevat de twee antwoorden die PDOK zou geven: de collectiewortel en de gemeentelaag');
    assert.ok(KETEN.verzoeken_uit_de_opname >= 4,
      'de schakels voor foutafhandeling en herstel worden uit de opname bediend in plaats van opnieuw op te halen');
    assert.ok(KETEN.verzoeken_geteld_door_de_cycli > KETEN.verzoeken_naar_buiten,
      'de cycli tellen AANROEPEN van de ophaalfunctie; dat getal mag hoger zijn dan wat de deur uit ging');
  });

  test('het kostenverschil komt uit kostenmodel.mjs en staat in de uitslag', async () => {
    const s = schakel(2);
    const k = await kostenverschil();
    assert.equal(s.bewijs.kostenverschil.verzoeken_per_echte_cyclus, k.verzoeken_per_echte_cyclus);
    assert.equal(s.bewijs.kostenverschil.verzoeken_per_maand_uurlijks, k.verzoeken_per_maand_uurlijks);
    assert.ok(k.verzoeken_per_maand_uurlijks > k.verzoeken_per_echte_cyclus * 100,
      'het hele punt van de frequentiepoort is dat verschil; is het weg, dan meet deze regel niets');
  });

  test('de validatie is een POORT: de echte versie door, een halve afgekeurd', () => {
    const s = schakel(3);
    assert.ok(s.bewijs.goedgekeurd_op_de_echte_versie.gemeenten >= 300);
    assert.ok(Array.isArray(s.bewijs.afgekeurd_op_een_halve_echte_versie),
      'een validatie die een halve dataset van dezelfde bron niet afkeurt, is decoratie');
    assert.match(s.bewijs.afgekeurd_op_een_halve_echte_versie.join(' '), /onder 300|aantal_gemeenten/);
  });

  test('de mutatie staat op de OPGEHAALDE versie en niet op de gecommitte kopie', () => {
    const s = schakel(4);
    assert.notEqual(s.bewijs.na_de_mutatie_op_die_versie, s.bewijs.na_de_echte_ophaalronde);
    assert.ok(s.bewijs.bewaarde_versies >= 3,
      'drie versies: de gecommitte grondlegging, de opgehaalde, en de gemuteerde');
    assert.match(s.bewijs.gemuteerde_gemeente, /Arnhem/);
    /* HET VERSCHIL MET `ketenproef.mjs`, in één bewering. Daar is de basis van
       de mutatie de gecommitte kopie; hier de versie uit de ophaalronde. Staat
       die herkomst niet in het journaal, dan is niet na te lezen waarop de
       mutatie is gezet. */
    assert.match(schakel(7).bewijs.basis_van_deze_rapportage, /afgeleid van de bij PDOK opgehaalde versie/);
  });
});

describe('DE GRAAF MOET DE MODULE NOEMEN WAARIN DE WAARDE AANKOMT', () => {
  /* DIT IS DE GRAAFBEWAKING, en zij meet een KOPPELING tussen twee schakels.
     Zie de kop van dit bestand voor wat een graafmutatie stil kan slopen. */
  test('de module waarin de nieuwe gemeentenaam staat, staat in het invalidatieplan', () => {
    const inval = schakel(5);
    const rapport = schakel(7);
    const dragende = inval.bewijs.module_waarin_de_waarde_aankomt;

    /* 1 · de waarde is daadwerkelijk in het rapport aangekomen */
    assert.match(rapport.bewijs.gemeentenaam_in_het_rapport, /→ Arnhem \(ketenproef\)/,
      'zonder een aangekomen waarde meet deze toets niets');
    assert.equal(rapport.bewijs.locatieprofiel, 'GEREED',
      `de module '${dragende}' hoort de regel te dragen die schakel 7 afleest`);

    /* 2 · en de graaf noemt die module bij deze bron */
    assert.ok(inval.bewijs.modules.includes(dragende),
      `HET INVALIDATIEPLAN NOEMT '${dragende}' NIET. De graaf zegt dat bestuurlijke_gebieden de modules `
      + `${JSON.stringify(inval.bewijs.modules)} raakt, terwijl de nieuwe gemeentenaam in '${dragende}' `
      + 'is aangekomen. Dan blijft elke cyclus groen en meldt het invalidatieplan dat deze bron niets '
      + 'raakt — en rebuildt niemand de gegenereerde pagina\'s. Zoek in scripts/sync/graaf.mjs::bouwGraaf() '
      + 'naar de weg bron → feit → module voor een BESTANDSbron (lokaalpad() + eigenDatasets).');

    /* 3 · en de graaf zelf zegt het ook, los van het plan */
    const info = GRAAF.bronnen.get('bestuurlijke_gebieden');
    assert.ok(info, 'bestuurlijke_gebieden staat niet in de graaf');
    assert.ok(info.modules.map((m) => m.module).includes(dragende),
      `bouwGraaf() hangt '${dragende}' niet aan bestuurlijke_gebieden; gemeten: `
      + `${JSON.stringify(info.modules.map((m) => m.module))}`);
    assert.ok(info.datasets.includes(GEMEENTEREGISTER),
      'de graaf kent het gecommitte register van deze bron niet; dan is er niets te invalideren');
  });

  test('de invalidatie is SELECTIEF: niet alles wordt herberekend', () => {
    const inval = schakel(5);
    assert.ok(inval.bewijs.profielen_geraakt > 0, 'nul geraakte profielen is geen invalidatie');
    assert.ok(inval.bewijs.profielen_geraakt < inval.bewijs.profielen_in_voorraad,
      'alles herberekenen is geen invalidatieplan maar een herverwerking; dat is §35 en een eigen vlag');
    assert.ok(inval.bewijs.profielen_niet_aangeraakt > 0,
      'het getal dat §41 draagt: hoeveel profielen zijn NIET aangeraakt');
  });

  test('het dashboard draagt de bronversie van de cyclus EN §42s planning', () => {
    /* DE PLANNING IS HIER EEN EIGEN BEWERING, en zij staat er omdat mijn eerste
       versie van schakel 10 het veld één niveau te hoog las. Dat gaf
       `undefined`, dat als `null` werd afgedrukt, en `null` leest als NIET
       GEMETEN terwijl de momentopname wel een planning droeg.

       EEN LEGE PLANNING MAG: `null` met een reden is een geldige uitkomst. Wat
       niet mag is dat het veld ONTBREEKT, want dan kan niemand die twee
       gevallen onderscheiden. */
    const s = schakel(10);
    assert.equal(s.bewijs.komt_overeen_met_de_bevestigde_versie, true);
    assert.equal(s.bewijs.bestand, 'dashboardstaat.json',
      'de leesbare kopie naast integratiestaat.json hoort te zijn geschreven, en pas NA de bevestiging');
    assert.notEqual(s.bewijs.volgende_synchronisatie, 'HET VELD BESTAAT NIET',
      '§42 vraagt de volgende geplande synchronisatie; een veldnaam die net niet bestaat levert '
      + 'undefined, en undefined leest als NIET GEMETEN');
    assert.equal(s.bewijs.planning_gelezen_uit, 'synchronisatie.volgende_synchronisatie');
  });

  test('de herbouwstappen worden GEMELD en niet uitgevoerd', () => {
    const inval = schakel(5);
    assert.ok(Array.isArray(inval.bewijs.herbouwstappen) && inval.bewijs.herbouwstappen.length >= 1,
      'een invalidatieplan zonder herbouwstap laat de gegenereerde pagina\'s stil op oude gegevens staan');
    assert.match(inval.bewijs.grens, /GEMELD en niet uitgevoerd/);
  });
});

describe('foutafhandeling en herstel komen door de ECHTE ophaalfunctie heen', () => {
  test('een 503 en een ontbrekende licentieverwijzing leveren TIJDELIJK en PERMANENT op', () => {
    const s = schakel(11);
    assert.deepEqual([...s.bewijs.foutsoorten_gezien].sort(), ['PERMANENT', 'TIJDELIJK']);
    assert.match(s.bewijs.cyclus_503, /^FAIL/, 'een mislukte taak mag een cyclus niet groen laten');
    assert.match(s.bewijs.cyclus_zonder_licentie, /^FAIL/);
    assert.equal(s.bewijs.ladder_na_de_503.length, 1, 'een 503 hoort een geplande volgende poging op te leveren');
    assert.equal(s.bewijs.opgegeven_na_de_permanente_fout.length, 1,
      'een permanente fout gaat naar de opgegeven-lijst en niet opnieuw de ladder in');
    assert.equal(s.bewijs.integratiestaat_laatste_fout.soort, 'PERMANENT',
      'de integratiestaat moet de fout dragen; anders leest het dashboard een kapotte bron als gezond');
  });

  test('een mislukte synchronisatie activeert geen onvolledige dataset', () => {
    const [was, nu] = schakel(11).bewijs.actuele_versie_onaangeroerd.split(' → ');
    assert.equal(was, nu, 'DE HARDE EIS VAN §37: de aanwijzing mag na een mislukking niet zijn verzet');
  });

  test('een onderbreking tussen stageren en bevestigen laat een weesbestand en verzet niets', () => {
    const s = schakel(12);
    assert.match(s.bewijs.weesbestand_na_de_onderbreking, /^bronnen\/bestuurlijke_gebieden\/stage\//);
    const [voor, tijdens] = s.bewijs.aanwijzing_tijdens_de_onderbreking.split(' → ');
    assert.equal(voor, tijdens, 'de aanwijzing stond nog op de vorige, volledige versie');
    assert.match(s.bewijs.cyclus_2_oordeel, /^FAIL/);
    assert.match(s.bewijs.onderbreking, /geen proces is gedood/,
      'op deze machine staan tientallen werkbomen; een toets die op patroon doodt, treft een andere sessie');
  });

  test('de volgende cyclus herstelt het weesbestand en bewaart het', () => {
    const s = schakel(12);
    assert.equal(s.bewijs.weesbestanden_verplaatst, 1);
    assert.equal(s.bewijs.weesbestand_weg_uit_stage, true);
    assert.equal(s.bewijs.bewaard_in_onderbroken.length, 1,
      'een verworpen stage wordt BEWAARD en niet weggegooid; anders is niet na te zoeken wat er stond');
    assert.ok(s.bewijs.journaal_HERSTEL_WEESSTAGE >= 1, 'stil herstellen is erger dan niet herstellen');
    assert.match(s.bewijs.cyclus_3_oordeel, /^PASS/);
    assert.equal(s.bewijs.dode_letters_over, 0,
      'een geslaagde volgende poging wist zijn eigen dode letter; anders blijft het oordeel rood');
  });
});

describe('de opname en de herhaling — de KOPPELING, niet de omgeving', () => {
  const wortelUrl = 'https://x/collections?f=json';
  const itemsUrl = 'https://x/items';
  const nep = async (url) => (/collections\?f=json/.test(String(url))
    ? { ok: true, status: 200, json: async () => ({ links: [{ rel: 'license', href: 'https://l' }] }) }
    : { ok: true, status: 200, json: async () => ({ features: [{ properties: { code: '0202', naam: 'A', ligt_in_provincie_naam: 'G' } }] }) });

  test('de opnemer leest het lichaam één keer en bedient daarna uit het geheugen', async () => {
    const op = opnemer(nep);
    const r = await op.haal(wortelUrl, { headers: {} });
    const a = await r.json();
    const b = await r.json();
    assert.deepEqual(a, b, 'een Response van fetch laat zijn lichaam maar één keer lezen; '
      + 'een opname die dat niet opvangt kan niets herhalen');
    assert.equal(op.verzoeken(), 1);
    assert.equal(op.opname[0].url, wortelUrl);
    assert.equal(op.opname[0].ok, true);
  });

  test('ZONDER opname weigert de herhaler, MET opname levert hij dezelfde bytes', async () => {
    /* DIT IS DE KOPPELING EN NIET DE OMGEVING. Niet "er staat een bestand in
       .sync/" maar: zonder voorraad X (een PERMANENTE weigering), met voorraad
       Y (dezelfde bytes). `.sync/` is genegeerd, dus een toets die een opname
       op schijf verwacht, breekt in een verse werkboom. */
    const leeg = herhaler([]);
    await assert.rejects(() => leeg.haal(wortelUrl), /PERMANENT: er is geen opgenomen antwoord/,
      'een herhaler die een onbekende URL met een leeg antwoord bedient, laat een derde verzoek stil slagen');
    assert.equal(leeg.verzoeken(), 0);

    const op = opnemer(nep);
    await (await op.haal(wortelUrl, {})).json();
    await (await op.haal(itemsUrl, {})).json();
    const vol = herhaler(op.opname);
    const uit = await (await vol.haal(itemsUrl)).json();
    assert.deepEqual(uit, op.opname[1].body);
    assert.equal(vol.verzoeken(), 1);
  });

  test('de herhaler geeft een KOPIE en geen verwijzing naar de opname', async () => {
    const op = opnemer(nep);
    await (await op.haal(itemsUrl, {})).json();
    const vol = herhaler(op.opname);
    const een = await (await vol.haal(itemsUrl)).json();
    een.features.length = 0;
    const twee = await (await vol.haal(itemsUrl)).json();
    assert.equal(twee.features.length, 1,
      'een herhaling die zijn eigen opname laat muteren, levert bij de tweede schakel andere bytes');
  });

  test('metStatus(503) wordt door de echte ophaler een leesbare TIJDELIJKE fout', async () => {
    const k = metStatus(503);
    await assert.rejects(() => haalBestuurlijkeGebieden()({ haal: k.haal }), /HTTP 503/);
    assert.equal(k.verzoeken(), 1, 'na een foutstatus hoort er geen tweede verzoek te volgen');
    assert.equal(foutsoortVan(new Error('… gaf HTTP 503')), 'TIJDELIJK');
  });

  test('zonderLicentie wordt door de echte ophaler een PERMANENTE weigering', async () => {
    const op = opnemer(nep);
    await (await op.haal(wortelUrl, {})).json();
    const z = zonderLicentie(op.opname);
    await assert.rejects(
      () => haalBestuurlijkeGebieden({ basis: 'https://x' })({ haal: z.haal }),
      /PERMANENT: geen licentieverwijzing/,
      'de licentiecontrole op de collectiewortel is de voorwaarde waarop deze bron bestaat',
    );
    assert.equal(foutsoortVan(new Error('PERMANENT: geen licentieverwijzing')), 'PERMANENT');
  });
});

describe('het surrogaat levert de vorm die de echte ophaler verwacht', () => {
  test('haalBestuurlijkeGebieden() komt er met twee verzoeken en 342 geldige gemeenten uit', async () => {
    const s = pdokSurrogaat();
    const r = await haalBestuurlijkeGebieden()({ haal: s.haal });
    assert.equal(r.verzoeken, 2);
    assert.equal(s.verzoeken(), 2);
    const val = valideerGemeenteregister(r.waarde);
    assert.deepEqual(val.fouten, [],
      'een surrogaat dat zijn eigen validatie niet haalt, meet de validatie in plaats van de keten');
    assert.equal(val.gemeten.gemeenten, 342);
  });

  test('het surrogaat citeert de licentie van de gecommitte kopie en verzint er geen', async () => {
    const gecommit = JSON.parse(readFileSync(join(WORTEL, GEMEENTEREGISTER), 'utf8'));
    const r = await haalBestuurlijkeGebieden()({ haal: pdokSurrogaat().haal });
    assert.equal(r.waarde.licentie_url, gecommit.licentie_url);
    assert.ok(r.waarde.licentie_url.startsWith('http'));
  });

  test('echteTaak() zet de ophaalfunctie vast en laat de rest van het register staan', () => {
    const reg = echteTaak(taakregister(), { haal: pdokSurrogaat().haal });
    assert.equal(reg.bestuurlijke_gebieden.ophaalwijze, 'EXTERN');
    assert.equal(reg.netbeheerder_register.ophaalwijze, 'BESTAND',
      'het netbeheerderregister heeft geen externe ophaalweg; die mag deze wikkel er niet aan geven');
    assert.equal(Object.keys(reg).length, Object.keys(taakregister()).length);
    assert.deepEqual(reg.bestuurlijke_gebieden.entiteiten, { pad: 'per_gemeente' });
  });
});

describe('zonder bereikbare bron is de uitkomst NIET_GEMETEN en nooit PASS', () => {
  test('een ophaalfunctie die gooit levert NIET_GEMETEN op voor elke schakel vanaf 2', async () => {
    /* EEN KETENPROEF DIE BIJ EEN ONBEREIKBARE BRON GROEN MELDT, meet zijn eigen
       surrogaat. Dit is de toets die dat afdekt, en zij is goedkoop: de cyclus
       faalt bij het eerste verzoek. */
    const r = await draaiEchteKeten({
      haal: async () => { throw new Error('getaddrinfo ENOTFOUND api.pdok.nl'); },
    });
    assert.equal(r.oordeel, 'NIET_GEMETEN', 'FAIL zou de aandacht naar de keten sturen in plaats van naar het netwerk');
    assert.equal(r.schakels.length, SCHAKELS_11.length,
      'de schakels weglaten levert een kortere lijst op die als "minder gemeten" leest');
    assert.equal(r.schakels[0].uitkomst, SCHAKEL.PASS,
      'de scheduler IS gestart: het slot is genomen en de taken zijn aangeboden. Dat aan de ophaalronde '
      + 'hangen zou een 503 bij PDOK laten lezen als "de scheduler start niet".');
    for (const s of r.schakels.slice(1)) {
      assert.equal(s.uitkomst, SCHAKEL.NIET_GEMETEN, `schakel ${s.nr} meldt ${s.uitkomst}`);
      assert.match(s.waarom, /ENOTFOUND|niet gelukt/, `schakel ${s.nr} draagt geen gemeten reden`);
    }
    assert.equal(r.verzoeken_naar_buiten, 0);
  });
});

describe('de gebruikersreis: de CLI-ingang', () => {
  test('de hulptekst noemt de opdracht, zodat zij te vinden is', () => {
    const r = spawnSync(process.execPath, [CLI], { encoding: 'utf8', timeout: 30000 });
    assert.equal(r.status, 2, 'zonder opdracht hoort de scheduler niets te doen en de hulp te drukken');
    assert.match(r.stdout, /echte-keten/);
    assert.match(r.stdout, /--echt/);
  });

  test('`echte-keten --json` levert ÉÉN parseerbaar document en geen voortgangsregels', () => {
    /* GEMETEN GEDRAG, en het is in dit project eerder misgegaan: de
       voortgangsregels gingen naar dezelfde stroom als het JSON-document en
       `cyclus --json | JSON.parse` brak op "· geografie: 341/342". Deze
       bewering is het bewijs dat de JSON-stand van deze opdracht dat niet doet
       — en zij is al in `before()` gedaan; hier wordt zij genoemd. */
    assert.equal(CLI_UIT.status, 0);
    assert.doesNotThrow(() => JSON.parse(CLI_UIT.stdout));
    assert.equal(CLI_UIT.stdout.trimStart()[0], '{', 'er staat iets vóór het JSON-document');
    /* OP DE REGELVORM GEMETEN EN NIET OP DE TEKENS. Mijn eerste versie zocht
       ' · ' ergens in de stroom; dat staat ook IN de gegevens, want
       `oordeel_waarom` wordt met ' · ' aan elkaar gezet. Een voortgangsregel
       begint met '  · ' aan het BEGIN van een regel — dat is de vorm. */
    const voortgang = CLI_UIT.stdout.split('\n').filter((r) => /^\s+· /.test(r));
    assert.deepEqual(voortgang, [], 'er staat een voortgangsregel in de JSON-stroom');
    assert.equal(typeof KETEN.werkmappen.keten, 'string');
    assert.notEqual(KETEN.werkmappen.keten, KETEN.werkmappen.foutafhandeling,
      'de ladder en de opgegeven-lijst gelden per werkmap; één map zou de volgende schakel de ladder laten meten');
    assert.notEqual(KETEN.werkmappen.keten, KETEN.werkmappen.herstel);
  });

  test('de proef schrijft niets in de repositoriewortel', () => {
    /* DRIE GEÏSOLEERDE TIJDELIJKE MAPPEN, en geen van drieën ligt in de boom.
       Een ketenproef die `.sync/` in de wortel aanmaakt, laat een puntmap in
       `git status` achter en leest de staat van een andere sessie mee. */
    for (const [naam, pad] of Object.entries(KETEN.werkmappen)) {
      assert.ok(!pad.startsWith(WORTEL), `de werkmap voor ${naam} ligt in de repositoriewortel: ${pad}`);
    }
  });
});

describe('de getallen staan op één plek', () => {
  test('echte-keten.mjs draagt het maandgetal en het verzoekaantal niet zelf in CODE', () => {
    /* OP CODE GEMETEN EN NIET OP DE BESCHRIJVING. De kop van `echte-keten.mjs`
       noemt 1.440 met zoveel woorden, en dat hoort daar: het is uitleg. Wat niet
       mag, is dat dat getal in een EXPRESSIE staat, want dan zijn er twee
       plekken waar het wordt gerekend en loopt de ene op de andere achter.
       `zonderCommentaar()` en `zonderTekenreeksen()` halen de uitleg eruit;
       wat overblijft is wat het programma doet. */
    const bron = readFileSync(join(HIER, '..', 'echte-keten.mjs'), 'utf8');
    const code = zonderTekenreeksen(zonderCommentaar(bron));
    assert.ok(!/\b1440\b/.test(code),
      'het maandgetal staat in de code van echte-keten.mjs; het hoort uit kostenmodel.mjs te komen');
    assert.ok(/kostenmodel\.mjs|kostenmodel/.test(bron),
      'de kostenregel wordt niet uit kostenmodel.mjs gelezen');
  });
});
