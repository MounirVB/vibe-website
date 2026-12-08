/* ============================================================================
   TOETSEN — DE OMGEKEERDE VRAAG
   ----------------------------------------------------------------------------
   De eis uit de opdracht: "de omgekeerde vraag geeft voor een bron met bekende
   afhankelijkheden de juiste lijst". Die lijst staat hier VOLUIT per bron, en
   niet als "er is iets veranderd" — anders zou de toets groen blijven terwijl
   de meting de verkeerde modules noemt.

   En de negatieve gevallen, want die dragen de betrouwbaarheid:
     - het proefnetwerk doet GEEN enkel echt verzoek
     - het netwerk wordt na elke meting teruggezet
     - er wordt GEEN gecommit bestand aangeraakt
     - een poort die niet gemeten is, geldt niet als groen
     - een onbekende bron wordt geweigerd in plaats van stil leeg te blijven
   ========================================================================== */
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import {
  basis, meetBron, omgekeerdAlles, vergelijkMetRegister, benoemGevolg,
  bestandsleutelsPerBron, paginagevolg, bewijstoerekening, samenvattingVan,
  ABLATIEMODUS, NIET_MEETBAAR_GROND,
} from '../omgekeerd.mjs';
import { proefnetwerk, lokaleBronnenZonder, metProefnetwerk, PROEF } from '../proefaanvraag.mjs';
import { GEVOLG } from '../../rapport/integratiebeheer.mjs';
import { MODULESTATUS } from '../../rapport/contracten.mjs';
import { WORTEL } from '../codelezer.mjs';
import * as B from '../../rapport/bronnen.mjs';

let BASIS;
let ALLES;

before(async () => {
  BASIS = await basis();
  ALLES = await omgekeerdAlles();
});

describe('de basismeting', () => {
  test('een volledige proefrapportage is GEREED met twaalf modules', () => {
    assert.equal(BASIS.status, 'GEREED');
    assert.equal(BASIS.modules.size, 12);
    assert.equal(BASIS.modules.get('dak').status, MODULESTATUS.GEREED);
    assert.equal(BASIS.modules.get('netbeheerder').status, MODULESTATUS.GEREED);
  });

  test('de licentiepoort is groen op de proefrapportage', () => {
    assert.equal(BASIS.poort.gemeten, true, `de poort is niet gemeten: ${BASIS.poort.waarom_niet}`);
    assert.equal(BASIS.poort.ok, true, `poortbevindingen: ${JSON.stringify(BASIS.poort.bevindingen)}`);
  });

  test('er gaat GEEN enkel verzoek naar een onbekende host', () => {
    assert.deepEqual(BASIS.onbekende_verzoeken, [],
      'elk verzoek moet door het proefnetwerk worden afgehandeld; een onbekende host betekent echt netwerkverkeer');
  });

  test('de twaalf kansen zijn beoordeeld en `zon` is CONCREET', () => {
    assert.equal(BASIS.kansen.size, 12);
    assert.equal(BASIS.kansen.get('zon'), 'CONCREET');
    assert.equal(BASIS.kansfout, null);
  });
});

describe('het proefnetwerk raakt niets echts aan', () => {
  test('na een meting staat het echte netwerk terug', async () => {
    await metProefnetwerk({}, async () => 'klaar');
    /* `_zetHaalVoorTests(null)` zet de vervanger terug; een adapter zou nu
       werkelijk het netwerk raken. Dat toetsen wij NIET door hem aan te
       roepen — wij toetsen dat de injectie van de proef verdwenen is, door
       opnieuw te injecteren en te zien dat de proef dan weer werkt. */
    let geraakt = 0;
    B._zetHaalVoorTests(async () => { geraakt += 1; return { ok: false, status: 0, fout: 'proef' }; });
    await B.dak('0000100000000000');
    B._zetHaalVoorTests(null);
    assert.equal(geraakt, 1, 'de injectie moet na metProefnetwerk() weer vrij zijn');
  });

  test('een onbekende URL wordt gemeld en niet stil doorgelaten', async () => {
    const onbekend = [];
    const haal = proefnetwerk({ onbekend });
    const r = await haal('https://voorbeeld.invalid/iets');
    assert.equal(r.ok, false);
    assert.deepEqual(onbekend, ['https://voorbeeld.invalid/iets']);
  });

  test('lokaleBronnenZonder() maakt een register leeg in het GEHEUGEN en niet op schijf', () => {
    const voor = readFileSync(join(WORTEL, 'data', 'bewijs', 'netbeheerders.json'), 'utf8');
    const b = lokaleBronnenZonder(['netbeheerders']);
    assert.deepEqual(b.netbeheerders.per_gemeente, {});
    const na = readFileSync(join(WORTEL, 'data', 'bewijs', 'netbeheerders.json'), 'utf8');
    assert.equal(voor, na, 'het gecommitte bestand mag niet zijn aangeraakt');
  });

  test('een onbekende registersleutel wordt geweigerd', () => {
    assert.throws(() => lokaleBronnenZonder(['bestaatniet']), /geen sleutel van lokaleBronnen/);
  });

  test('het proefadres is niet een bestaand adres van een persoon', () => {
    assert.equal(PROEF.straat, 'Proefstraat');
    assert.equal(PROEF.plaats, 'Arnhem');
  });
});

describe('de omgekeerde vraag per bron — de volle lijst', () => {
  const meting = (bron, modus) => ALLES.metingen.find((m) => m.bron === bron && m.modus === modus);

  test('3DBAG weg → ALLEEN de dakmodule wordt LEEG, en `zon` zakt naar AFHANKELIJK', async () => {
    const m = meting('drie_d_bag', ABLATIEMODUS.LIVE_STORING);
    assert.equal(m.methode, 'KETEN');
    assert.equal(m.rapport_na, 'GEREED', 'zonder de 3DBAG blijft het rapport bestaan');
    assert.deepEqual(m.modules.map((x) => x.module), ['dak']);
    assert.equal(m.modules[0].na, MODULESTATUS.LEEG);
    assert.equal(m.gemeten_gevolg, GEVOLG.MODULE_LEEG);
    const zon = m.kansen.find((k) => k.kans === 'zon');
    assert.deepEqual(zon, { kans: 'zon', voor: 'CONCREET', na: 'AFHANKELIJK' });
  });

  test('PVGIS weg → GEEN enkele module valt om; de dakmodule verliest haar rekenstap', () => {
    const m = meting('pvgis', ABLATIEMODUS.LIVE_STORING);
    assert.equal(m.rapport_na, 'GEREED');
    assert.deepEqual(m.modules.map((x) => x.module), ['dak']);
    assert.equal(m.modules[0].na, MODULESTATUS.GEREED, 'de dakmodule blijft GEREED');
    assert.match(m.modules[0].wat, /verliest inhoud/);
    assert.match(m.modules[0].wat, /rekenstap/);
    assert.equal(m.gemeten_gevolg, GEVOLG.DEGRADEERT);
  });

  test('de BAG weg → de hele keten vbo → pand → dak valt weg, twee modules leeg', () => {
    const m = meting('pdok_bag_wfs', ABLATIEMODUS.LIVE_STORING);
    assert.equal(m.feitstatus.verblijfsobject, 'FOUT');
    assert.equal(m.feitstatus.pand, 'ONBEKEND');
    assert.equal(m.feitstatus.dak, 'ONBEKEND');
    assert.equal(m.feitstatus.opbrengst, 'GEWEIGERD');
    /* ======================================================================
       DRIE MODULES EN NIET TWEE, SINDS `moduleprofiel()` OOK DE BIJLAGE TELT
       ----------------------------------------------------------------------
       Hier stond `['dak', 'gebouwkenmerken']`, en dat was de lijst die een
       BLINDE meting opleverde: `moduleprofiel()` las uitsluitend `m.blokken`,
       en dat is alleen het kernrapport. De wetgevingsmodule draagt haar
       onderbouwing per criterium in `m.bijlage.blokken`, en die stond dus
       buiten de meting.

       GEMETEN op 5 december 2026, met de bijlage erbij:

         gebouwkenmerken  GEREED → LEEG
         dak              GEREED → LEEG
         wetgeving        GEREED → GEREED, 5 → 3 blokken, weg: twee kenmerken

       Die derde regel is geen nieuwe degradatie; zij was er altijd en werd
       niet gezien. De bijlage is een document dat de klant evengoed krijgt,
       dus een bron die hem leeghaalt, hoort in deze meting te staan.
       `gemeten_gevolg` blijft MODULE_LEEG: twee modules vallen helemaal weg,
       en dat is zwaarder dan verlies van inhoud.
       ================================================================== */
    assert.deepEqual(m.modules.map((x) => x.module).sort(),
      ['dak', 'gebouwkenmerken', 'wetgeving']);
    const wet = m.modules.find((x) => x.module === 'wetgeving');
    assert.match(wet.wat, /verliest inhoud/,
      'de wetgevingsmodule hoort te degraderen en niet om te vallen');
    assert.equal(m.gemeten_gevolg, GEVOLG.MODULE_LEEG);
  });

  test('het netbeheerderregister weg → ONVOLDOENDE_DATA: de minimumset is niet compleet', () => {
    const m = meting('netbeheerder_register', ABLATIEMODUS.DATASET_WEG);
    assert.equal(m.rapport_na, 'ONVOLDOENDE_DATA');
    assert.equal(m.gemeten_gevolg, GEVOLG.RAPPORT_VALT_OM);
    assert.match(String(m.waarom ?? ''), /minimumset/i);
    assert.match(String(m.waarom ?? ''), /netbeheerder is leeg/i);
  });

  test('het gemeenteregister weg → ONVOLDOENDE_DATA, en dat is een ANDER gevolg dan een storing', () => {
    const storing = meting('pdok_locatieserver', ABLATIEMODUS.LIVE_STORING);
    const weg = meting('pdok_locatieserver', ABLATIEMODUS.DATASET_WEG);
    assert.equal(weg.rapport_na, 'ONVOLDOENDE_DATA');
    assert.equal(storing.rapport_na, 'ONVOLDOENDE_DATA');
    assert.match(String(weg.blokkade), /gemeente/i);
    assert.match(String(storing.blokkade), /gemeente/i);
  });

  test('bestuurlijke-gebieden weg → het rapport RENDERT en de LICENTIEPOORT wordt rood', () => {
    /* Dit is het geval dat het register POORT_VALT_OM noemt: zonder het
       gelicentieerde register valt de gemeentenaam terug op de Locatieserver,
       en die staat op klantrapport: false. */
    const m = meting('bestuurlijke_gebieden', ABLATIEMODUS.DATASET_WEG);
    assert.equal(m.rapport_na, 'GEREED', 'het document rendert volledig');
    assert.equal(m.poort.gemeten, true, `de poort is niet gemeten: ${m.poort.waarom_niet}`);
    assert.equal(m.poort.ok_voor, true);
    assert.equal(m.poort.ok_na, false);
    assert.deepEqual(m.poort.nieuwe_codes, ['L2']);
    assert.ok(m.poort.nieuwe_bevindingen.some((b) => b.bron === 'pdok_locatieserver'));
    assert.equal(m.gemeten_gevolg, GEVOLG.POORT_VALT_OM);
  });

  test('het eigen projectregister weg → praktijkcases LEEG én 11 pagina\'s verliezen INDEX', () => {
    const m = meting('projecten_eigen', ABLATIEMODUS.DATASET_WEG);
    assert.deepEqual(m.modules.map((x) => x.module), ['praktijkcases']);
    assert.equal(m.modules[0].na, MODULESTATUS.LEEG);
    assert.equal(m.paginas.meetbaar, true);
    assert.equal(m.paginas.draagt_bewijs, true);
    assert.equal(m.paginas.routes_die_index_verliezen, 11);
    assert.equal(m.paginas.routes_met_bewijs, 11);
    for (const v of m.paginas.voorbeelden) {
      assert.ok(v.score_na < 4, `${v.route} zou na het verlies nog op INDEX kunnen staan`);
    }
  });

  test('CBS weg → geen enkele gemeentepagina verliest INDEX; dat bewijs weegt te licht', () => {
    const m = meting('cbs', ABLATIEMODUS.DATASET_WEG);
    assert.equal(m.paginas.routes_met_bewijs, 342, 'elke gemeente draagt een CBS-vestigingscijfer');
    assert.equal(m.paginas.routes_die_index_verliezen, 0);
    assert.match(m.paginas.waarom, /weegt niet zwaar genoeg/);
  });
});

describe('de paginameting weigert te rekenen als zij verouderd is', () => {
  test('een afwijkende bewijsscore levert GEEN getallen op', () => {
    /* Als iemand de regel in bouw-routes.mjs verandert, loopt deze nareken
       uiteen met het register. Dan moet hij zwijgen in plaats van verkeerde
       getallen geven. Hier nagebootst met een register dat niet klopt. */
    const kapot = {
      routes: [{
        route: 'regios/x/y', subsoort: 'gemeente', staat: 'INDEX',
        bewijsscore: 99,
        bewijs: { vestigingen: 100, bedrijventerreinen: 1, netbeheerder: 'X', eigen_projecten: 0 },
      }],
    };
    const r = paginagevolg('projecten_eigen', { routeregister: kapot });
    assert.equal(r.meetbaar, false);
    assert.match(r.waarom, /wijkt af van de opgeslagen score/);
    assert.equal(r.routes_die_index_verliezen, undefined, 'er mag geen getal uit komen');
  });

  test('een bron zonder bewijssleutel raakt geen enkele pagina', () => {
    const r = paginagevolg('drie_d_bag');
    assert.equal(r.meetbaar, true);
    assert.equal(r.draagt_bewijs, false);
    assert.equal(r.routes_die_index_verliezen, 0);
  });
});

describe('de gemeten uitkomst naast het register', () => {
  test('elke meetbare bron geeft hetzelfde gevolg als het register vastlegt', () => {
    const v = vergelijkMetRegister(ALLES.metingen);
    assert.ok(v.length >= 9, `er zijn maar ${v.length} metingen; dat is te weinig`);
    const verschillen = v.filter((x) => !x.gelijk);
    assert.deepEqual(verschillen, [],
      `verschil tussen meting en register: ${verschillen.map((x) => `${x.bron} ${x.gemeten}≠${x.vastgelegd}`).join(', ')}`);
  });

  test('een niet-meetbare bron heet NIET_MEETBAAR met een reden, nooit GEEN', () => {
    const niet = ALLES.metingen.filter((m) => m.methode === 'NIET_MEETBAAR');
    assert.ok(niet.length > 0);
    for (const m of niet) {
      assert.equal(m.gemeten_gevolg, null, `${m.bron} mag geen gemeten gevolg hebben`);
      assert.ok(m.waarom && m.waarom.length > 20, `${m.bron} heeft geen bruikbare reden`);
    }
    assert.ok(niet.some((m) => m.bron === 'rvo_subsidies'),
      'rvo_subsidies is niet ablateerbaar: subsidiesModule roept laadPrijzen() zonder pad aan');
  });

  test('benoemGevolg laat een ONGEMETEN poort niet als groen tellen', () => {
    const voor = {
      status: 'GEREED', poort: { gemeten: false, ok: null }, modules: new Map(), kansen: new Map(),
    };
    const na = {
      status: 'GEREED', poort: { gemeten: false, ok: null }, modules: new Map(), kansen: new Map(),
    };
    assert.equal(benoemGevolg({ voor, na }), GEVOLG.GEEN);
    const naRood = { ...na, poort: { gemeten: true, ok: false } };
    assert.equal(benoemGevolg({ voor, na: naRood }), GEVOLG.GEEN,
      'zonder een gemeten groene voormeting is een rode nameting geen bewijs van verval');
  });

  test('een onbekende bron wordt geweigerd', async () => {
    await assert.rejects(() => meetBron('bestaatniet'), /staat niet in BRONREGISTER/);
  });

  test('bestandsleutels per bron komen uit de engine en niet uit een eigen lijst', () => {
    const b = bestandsleutelsPerBron();
    assert.deepEqual(b.get('netbeheerder_register'), ['netbeheerders']);
    assert.deepEqual(b.get('bestuurlijke_gebieden'), ['bestuurlijk']);
    assert.deepEqual(b.get('cbs').sort(), ['bedrijfstakken', 'vestigingen']);
    assert.ok(!b.has('drie_d_bag'), 'de 3DBAG heeft geen gecommitte kopie');
  });
});

describe('wat NIET is gemeten, draagt ook geen meting', () => {
  /* DE OVERDRIJVING DIE DIT BLOK TEGENHOUDT. De oplevering schreef "0 externe
     verzoeken — alle 26 ablatiemetingen rapporteren onbekende_verzoeken: []".
     Negen rijen droegen dat veld; de zeventien NIET_MEETBAAR-rijen hadden het
     niet, want er was in die rijen nooit iets gedraaid. Nul is aannemelijk voor
     wat liep, maar het bewijs dekte zeventien rijen die niets hebben gemeten. */

  test('elke meting draagt het veld, en NIET_MEETBAAR draagt null in plaats van een lege lijst', () => {
    for (const m of ALLES.metingen) {
      assert.ok('onbekende_verzoeken' in m, `${m.bron} ${m.modus} mist het veld onbekende_verzoeken`);
      assert.ok('netwerk_gemeten' in m, `${m.bron} ${m.modus} mist het veld netwerk_gemeten`);
      if (m.methode === 'NIET_MEETBAAR') {
        assert.equal(m.netwerk_gemeten, false);
        assert.equal(m.onbekende_verzoeken, null,
          `${m.bron} heeft niets gedraaid en mag dus geen (lege) verzoeklijst dragen — `
          + 'een lege lijst leest als "nul verzoeken gemeten"');
      } else {
        assert.equal(m.netwerk_gemeten, true);
        assert.ok(Array.isArray(m.onbekende_verzoeken), `${m.bron} heeft gedraaid en moet een lijst dragen`);
      }
    }
  });

  test('de netwerktelling dekt precies de rijen die hebben gedraaid', () => {
    const s = ALLES.samenvatting;
    const gedraaid = ALLES.metingen.filter((m) => m.netwerk_gemeten);
    assert.equal(s.metingen, ALLES.metingen.length);
    assert.equal(s.metingen_gedraaid, gedraaid.length);
    assert.equal(s.niet_meetbaar, ALLES.metingen.length - gedraaid.length);
    /* +1 voor de basismeting, die elke ablatie als vergelijking gebruikt. */
    assert.equal(s.netwerk.rijen_met_netwerkmeting, gedraaid.length + 1);
    assert.equal(s.netwerk.rijen_zonder_netwerkmeting, s.niet_meetbaar);
    assert.equal(s.netwerk.onbekende_verzoeken_totaal, s.netwerk.onbekende_verzoeken.length);
    assert.deepEqual(s.netwerk.onbekende_verzoeken, [],
      'elk verzoek buiten het proefnetwerk is echt netwerkverkeer en dus verboden in deze meting');
    assert.match(s.netwerk.waarom, /dragen daarom geen netwerkmeting/);
  });

  test('metingen en bronnen zijn twee verschillende getallen', () => {
    /* "Alle 9 ablateerbare bronnen" was onjuist: het zijn negen RIJEN over acht
       bronnen, want pdok_locatieserver is in twee modi gemeten. */
    const s = ALLES.samenvatting;
    const unieke = new Set(ALLES.metingen.filter((m) => m.netwerk_gemeten).map((m) => m.bron));
    assert.equal(s.bronnen_gemeten, unieke.size);
    assert.ok(s.metingen_gedraaid > s.bronnen_gemeten,
      'zolang één bron in twee modi wordt gemeten, mogen deze getallen niet gelijk zijn');
    assert.deepEqual(s.bronnen_in_twee_modi, ['pdok_locatieserver']);
    assert.equal(s.metingen_gedraaid + s.niet_meetbaar, s.metingen);
  });

  test('de telling van een losse meting zonder basismeting telt die basis niet mee', () => {
    const een = ALLES.metingen.find((m) => m.netwerk_gemeten);
    const s = samenvattingVan([een]);
    assert.equal(s.netwerk.rijen_met_netwerkmeting, 1, 'zonder basismeting hoort er geen rij bij');
    assert.equal(s.bronnen_gemeten, 1);
  });
});

describe('de reden bij NIET_MEETBAAR is per bron gemeten', () => {
  /* WAT HIER FOUT WAS. Eén vaste tekst — "de modules die hem gebruiken roepen
     hun eigen loader aan (zie laadPrijzen() en laadVerplichtingen())" — stond
     onder alle zeventien niet-meetbare bronnen. Voor vijftien ervan was dat
     verzonnen: zij raken die loaders niet en worden volgens de graaf door
     niemand gelezen. */
  const niet = () => ALLES.metingen.filter((m) => m.methode === 'NIET_MEETBAAR');

  test('er zijn minstens vier verschillende gronden, en elke grond heeft een eigen reden', () => {
    const gronden = new Set(niet().map((m) => m.grond));
    const redenen = new Set(niet().map((m) => m.waarom));
    assert.ok(gronden.size >= 4, `er is maar ${gronden.size} grond; dan is de reden een vulling`);
    assert.ok(redenen.size >= gronden.size,
      'twee verschillende gronden mogen niet dezelfde tekst krijgen');
    for (const m of niet()) {
      assert.ok(NIET_MEETBAAR_GROND[m.grond], `${m.bron} heeft grond '${m.grond}', die niet bestaat`);
    }
  });

  test('capaciteitskaart: het PROEFADRES is fictief, dus er valt niets uit te schakelen', () => {
    /* DE GROND IS VERANDERD EN DE UITKOMST NIET, en dat verschil is het punt.

       Tot 30 november 2026 stond hier: "de adapter weigert op licentiegrond",
       met `congestie === 'GEWEIGERD'`. Die grond bestaat niet meer. De
       directie heeft de kaart vrijgegeven, de voorraad staat op schijf
       (gemeten: 123.563.169 bytes, in 274 ms gelezen onder de standaardheap)
       en een echt adres krijgt een gemeten status met cijfers.

       WAT DEZE METING TOCH NIET KAN. `proefaanvraag.mjs` gebruikt postcode
       1234AB, en die bestaat niet — met opzet, want deze meting mag geen echt
       adres aan een externe bron voorleggen. De capaciteitslaag geeft voor een
       postcode die niet in de voorraad staat ONBEKEND, en dat is de juiste
       uitkomst. Gevolg: de basismeting draagt al niets voor dit feit, dus een
       ablatie zou exact dezelfde rapportage geven. Dat is geen meting.

       Dit is dus een GRENS VAN DE OMGEKEERDE METING en geen eigenschap van de
       bron. Wie de ablatie wél wil meten, heeft een echt adres in de
       proefaanvraag nodig, en dat is een aparte afweging.

       Dat de bron zelf wél levert, is elders gemeten:
         scripts/rapport/capaciteit/test/naden.test.mjs  — beide vormen GEMETEN
         scripts/seo/test/conversie.test.mjs             — G4, status GECONFIGUREERD */
    const m = niet().find((x) => x.bron === 'capaciteitskaart');
    assert.ok(m, 'capaciteitskaart moet in de uitvoer staan en niet stil verdwijnen');
    assert.equal(m.grond, NIET_MEETBAAR_GROND.ADAPTER_LEVERT_NIETS);
    assert.equal(BASIS.feitstatus.congestie, 'ONBEKEND',
      'voor het fictieve proefadres 1234AB hoort de uitkomst ONBEKEND te zijn — '
      + 'niet GEWEIGERD (die grond bestaat niet meer) en niet GEMETEN (het adres bestaat niet)');
    assert.match(m.waarom, /capaciteitskaart\(\)/);
    assert.match(m.waarom, /congestie=ONBEKEND/);
    assert.ok(!/laadPrijzen|laadVerplichtingen/.test(m.waarom),
      'deze bron raakt die loaders niet; dat erbij schrijven is een verzinsel');
    /* En de tekst mag de grond niet meer invullen: "weigeringstekst" was voor
       deze bron onwaar zodra de licentie er was. */
    assert.ok(!/weigeringstekst/.test(m.waarom),
      'ONBEKEND op een fictief adres is geen weigering; de tekst mag dat niet beweren');
  });

  test('cbs_gebiedsindelingen: bovenstrooms van een afgeleide die al op schijf staat', () => {
    const m = niet().find((x) => x.bron === 'cbs_gebiedsindelingen');
    assert.ok(m);
    assert.equal(m.grond, NIET_MEETBAAR_GROND.BOVENSTROOMSE_AFGELEIDE);
    assert.match(m.waarom, /data\/bewijs\/netbeheerders\.json/);
    assert.match(m.waarom, /VOLGENDE verversing/);
  });

  test('rvo_subsidies: het bestand staat buiten lokaleBronnen(), de module leest het zelf', () => {
    const m = niet().find((x) => x.bron === 'rvo_subsidies');
    assert.ok(m);
    assert.equal(m.grond, NIET_MEETBAAR_GROND.EIGEN_LOADER_BUITEN_REGISTER);
    assert.match(m.waarom, /prijsstaffels\.json/);
    assert.match(m.waarom, /lokaleBronnen\(\)/);
    assert.match(m.waarom, /subsidies/);
  });

  test('elke bron draagt zijn EIGEN voorbehoud en niet de tekst van de rest', () => {
    /* ========================================================================
       DEZE TOETS IS OMGEDRAAID OP 3 DECEMBER 2026, en wat hij meet is niet
       veranderd: elke bron hoort een reden te dragen die over HEM gaat.
       Veranderd is WELKE bron op welke grond staat.

       WAT HIJ EERST PINDE. `ibis` stond op `NIEMAND_LEEST_HEM`: geen adapter,
       geen dataset, geen module. Dat was gemeten en het is niet meer waar.

       WAT ER IS VERANDERD. De bedrijventerreinenlaag
       (`scripts/rapport/bedrijventerreinen/haal.mjs`) leest sinds vandaag
       `data/bedrijventerreinen/ibis-kenmerken.json`. `ibis` heeft dus een
       dataset, en daarmee schuift zijn grond van NIEMAND_LEEST_HEM naar
       EIGEN_LOADER_BUITEN_REGISTER: het bestand bestaat en wordt gelezen, maar
       het staat niet in `lokaleBronnen()` en dus kan deze meting hem niet in
       het geheugen weghalen. Gemeten tekst: "deze bron levert
       data/bedrijventerreinen/ibis-kenmerken.json, en geen van die bestanden
       staat in lokaleBronnen() in de engine".

       DE PAARVERGELIJKING IS MEE VERSCHOVEN, en daarmee wordt zij scherper.
       `ibis` en `rvo_subsidies` staan nu op DEZELFDE grond en moeten elk hun
       eigen reden dragen, en zij doen dat op het punt dat ertoe doet:
         ibis           "Geen enkele module leest ze vandaag; er is dus ook
                        geen injectiepunt nodig"
         rvo_subsidies  "Module subsidies (data/prijzen/prijsstaffels.json)
                        leest het bestand zelf in — met een eigen loader"
       Twee bronnen op één grond met één tekst zou precies de sluitstuktekst
       zijn die deze suite wil voorkomen.

       `wetten_overheid` staat nog wél op NIEMAND_LEEST_HEM en blijft daarom
       onveranderd gepind; dat is de helft van deze toets die nog altijd
       dezelfde stand meet.
       ===================================================================== */
    const w = niet().find((x) => x.bron === 'wetten_overheid');
    assert.equal(w.grond, NIET_MEETBAAR_GROND.NIEMAND_LEEST_HEM,
      'wetten_overheid heeft nog geen afnemer; verandert dat, dan hoort deze helft ook te worden omgedraaid');
    assert.match(w.waarom, /handlijst/);
    assert.match(w.waarom, /wetgeving/);

    const i = niet().find((x) => x.bron === 'ibis');
    assert.equal(i.grond, NIET_MEETBAAR_GROND.EIGEN_LOADER_BUITEN_REGISTER,
      `gemeten: ${i.grond}. Was NIEMAND_LEEST_HEM tot scripts/rapport/bedrijventerreinen/haal.mjs `
      + 'data/bedrijventerreinen/ibis-kenmerken.json ging lezen.');
    assert.match(i.waarom, /ibis-kenmerken\.json/,
      'de reden moet het bestand noemen dat deze bron wél levert');
    assert.match(i.waarom, /lokaleBronnen\(\)/,
      'en waarom dat bestand niet weg te halen is');
    assert.notEqual(i.waarom, w.waarom, 'twee verschillende voorbehouden, twee verschillende teksten');

    /* DE SCHERPE VERGELIJKING: dezelfde grond, een eigen reden. */
    const r = niet().find((x) => x.bron === 'rvo_subsidies');
    assert.equal(r.grond, NIET_MEETBAAR_GROND.EIGEN_LOADER_BUITEN_REGISTER);
    assert.notEqual(i.waarom, r.waarom,
      'ibis en rvo_subsidies staan op dezelfde grond; één gedeelde tekst zou een sluitstuk zijn en geen reden');
    assert.match(r.waarom, /prijsstaffels\.json/, 'rvo_subsidies noemt zijn eigen bestanden');
    assert.ok(!/prijsstaffels\.json/.test(i.waarom),
      'ibis mag het prijsregister niet in zijn reden krijgen; dat bestand raakt hem niet');
    assert.match(i.waarom, /geen injectiepunt nodig/,
      'ibis heeft geen module die zijn bestand met een eigen loader inleest, en dat verschil met '
      + 'rvo_subsidies hoort in de tekst te staan');
  });

  test('geen enkele bron die niemand leest, krijgt een loaderreden opgeplakt', () => {
    for (const m of niet()) {
      if (m.grond !== NIET_MEETBAAR_GROND.NIEMAND_LEEST_HEM) continue;
      assert.ok(!/laadPrijzen|laadVerplichtingen|eigen loader/.test(m.waarom),
        `${m.bron}: de reden claimt een loader die deze bron niet raakt — ${m.waarom}`);
      assert.match(m.waarom, /bouwGraaf\(\)/, 'de reden moet zeggen waarmee hij is gemeten');
    }
  });

  test('een modusreden zegt in welke andere modus de bron WEL is gemeten', async () => {
    const extern = niet().find((x) => x.grond === NIET_MEETBAAR_GROND.GEEN_KOPIE_IN_DEZE_MODUS);
    const bestand = niet().find((x) => x.grond === NIET_MEETBAAR_GROND.NIET_LIVE_IN_DEZE_MODUS);
    /* Vandaag komt geen van deze twee gronden in `omgekeerdAlles()` voor: die
       lus vraagt per bron alleen de modi die op hem van toepassing zijn. Zij
       zijn wél bereikbaar via een directe aanroep, en dan moet de reden
       kloppen. */
    assert.equal(extern, undefined);
    assert.equal(bestand, undefined);
    const m = await meetBron('drie_d_bag', ABLATIEMODUS.DATASET_WEG, BASIS);
    assert.equal(m.methode, 'NIET_MEETBAAR');
    assert.equal(m.grond, NIET_MEETBAAR_GROND.GEEN_KOPIE_IN_DEZE_MODUS);
    assert.match(m.waarom, /LIVE_STORING is hij wél gemeten/);
    assert.equal(m.onbekende_verzoeken, null);
  });
});

describe('de toerekening van het paginabewijs, met het verschil erbij', () => {
  /* DE STILLE TEGENSPRAAK DIE HIER WORDT VASTGEHOUDEN. `graaf.mjs` rekent
     data/bewijs/bedrijventerreinen.json via sleutelVoor() aan `rvo_subsidies`
     toe (dat patroon staat in licentiepoort.mjs vóór `ibis`), terwijl deze
     meting het bedrijventerreinen-bewijs aan `ibis` toerekent. Dat verschil
     mag niet onzichtbaar in een getal verdwijnen. */
  test('de bewijstoerekening noemt per sleutel beide lezingen', () => {
    const t = bewijstoerekening();
    assert.equal(t.length, 4, 'vier bewijssleutels: vestigingen, bedrijventerreinen, netbeheerder, eigen_projecten');
    const terr = t.find((x) => x.bewijssleutel === 'bedrijventerreinen');
    assert.equal(terr.dataset, 'data/bewijs/bedrijventerreinen.json');
    assert.equal(terr.hier, 'ibis');
    assert.deepEqual(terr.in_de_graaf, ['rvo_subsidies']);
    assert.equal(terr.eens, false);
    assert.match(terr.waarom, /licentiepoort\.mjs/);
    for (const x of t.filter((y) => y.bewijssleutel !== 'bedrijventerreinen')) {
      assert.equal(x.eens, true, `${x.bewijssleutel} hoort niet betwist te zijn`);
      assert.equal(x.waarom, null);
    }
  });

  test('ibis noemt de 338 pagina\'s MET het voorbehoud erbij', () => {
    const r = paginagevolg('ibis');
    assert.equal(r.draagt_bewijs, true);
    assert.equal(r.routes_met_bewijs, 338);
    assert.equal(r.betwiste_toerekening.length, 1);
    assert.match(r.waarom, /sleutelVoor\(\) rekent hem aan rvo_subsidies toe/);
  });

  test('rvo_subsidies loopt niet met een kale nul weg terwijl de graaf hem het bestand geeft', () => {
    const r = paginagevolg('rvo_subsidies');
    assert.equal(r.draagt_bewijs, false);
    assert.equal(r.routes_met_bewijs, 0);
    assert.equal(r.betwiste_toerekening.length, 1);
    assert.match(r.waarom, /aan deze bron toegerekend/);
    assert.match(r.waarom, /omgekeerd ibis/);
  });

  test('een bron zonder enige betwisting krijgt geen voorbehoudtekst', () => {
    const r = paginagevolg('projecten_eigen');
    assert.deepEqual(r.betwiste_toerekening, []);
    assert.ok(!/LET OP/.test(r.waarom));
  });
});

describe('de twee naden naar de gedeelde laag — gemeten, niet aangenomen', () => {
  /* DE NAAD DIE IK VERKEERD HAD OPGESCHREVEN. De oplevering zei: "laat
     wetgevingModule `laadVerplichtingen(ctx.wetgevingspad)` gebruiken".
     module-wetgeving.mjs roept laadVerplichtingen nergens aan; het injectiepunt
     is de DERDE parameter van `beoordeelVerplichtingen(feiten, ctx, opties)`,
     en de module geeft die simpelweg niet mee. Deze twee toetsen houden vast
     dat die injectiepunten bestaan — zodra een van de signaturen verandert, is
     de naadbeschrijving onjuist en moet zij mee. */
  test('het injectiepunt voor het verplichtingenregister is de DERDE parameter', async () => {
    const W = await import('../../rapport/wetgeving.mjs');
    const bron = W.beoordeelVerplichtingen.toString();
    assert.match(bron, /beoordeelVerplichtingen\s*\(\s*feiten\s*,\s*ctx\s*=\s*\{\}\s*,\s*opties\s*=\s*\{\}\s*\)/,
      'de derde parameter `opties` is het injectiepunt; zonder haar is de naad anders');
    assert.match(bron, /opties\.register\s*\|\|\s*laadVerplichtingen\(opties\.pad\)/,
      'register OF pad moet via opties injecteerbaar zijn');
    assert.equal(typeof W.laadVerplichtingen, 'function');
  });

  test('laadPrijzen() heeft wél een padparameter — daar is de naad een ARGUMENT', async () => {
    const F = await import('../../rapport/financieel.mjs');
    assert.match(F.laadPrijzen.toString(), /laadPrijzen\s*\(\s*pad\s*=/,
      'laadPrijzen(pad = PRIJSPAD): de subsidiekant van de naad is een argument meegeven');
  });

  test('het suitecommando van de repository ontdekt deze toetsen ook', (t) => {
    /* DE NAAD DIE IK VERKEERD HAD AANGEWEZEN. De oplevering zei: voeg de glob
       toe aan "de bestaande `node --test`-regel in .github/workflows/poort.yml".
       Die regel bestaat daar niet; gemeten op 30 november 2026 geeft
       `grep -rn 'node --test' .github/workflows/` nul treffers. Het echte gat
       was dat geen enkel commando de volledige suite draaide — en dat gat heeft
       de hoofdsessie inmiddels gedicht met scripts/toets.mjs (`npm test`), dat
       elk .test.mjs onder de code zoekt in plaats van een handlijst te volgen.
       Deze toets houdt vast dat deze laag daar werkelijk in meeloopt. */
    const runner = join(WORTEL, 'scripts', 'toets.mjs');
    if (!existsSync(runner)) {
      t.skip('scripts/toets.mjs bestaat niet (meer) — dan is deze naad opnieuw open en '
        + 'draait deze suite alleen met een eigen glob');
      return;
    }
    const lijst = execFileSync(process.execPath, [runner, '--lijst'], { cwd: WORTEL, encoding: 'utf8' })
      .split('\n').map((r) => r.trim()).filter(Boolean);
    for (const bestand of ['omgekeerd', 'graaf', 'codelezer', 'actualiteit']) {
      assert.ok(lijst.includes(`scripts/sync/test/${bestand}.test.mjs`),
        `${bestand}.test.mjs loopt niet mee in het suitecommando; dan verdwijnt deze laag stil uit de poort`);
    }
  });
});
