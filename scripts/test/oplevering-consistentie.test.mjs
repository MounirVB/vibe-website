/* ============================================================================
   TOETS — DE OPLEVERING KAN NIET MEER UIT DE PAS LOPEN
   ----------------------------------------------------------------------------
   §80: "De vorige ZIP vertegenwoordigde niet de definitieve commit. Voorkom
   herhaling."

   DE DRIE AFWIJKINGEN HADDEN ÉÉN OORZAAK, en dat is gemeten:

     het manifest noemde 4bcf83a met drie ongecommitte wijzigingen
     de repository stond op b44ac7d
     de artefactmeting IN het pakket zei 1130 intern, de repository 1201

   Alle drie waren op hun eigen moment juist. Het pakket, de commit en de
   metingen kwamen uit drie verschillende momenten, en dat is precies wat
   `scripts/oplevering.mjs` onmogelijk maakt.

   DEZE TOETS BEWAAKT DE DRIE GRENZEN die dat afdwingen, en hij draait het
   script NIET: de metingen duren samen minuten en een toetssuite die dat doet,
   wordt niet meer gedraaid. Hij meet de EIGENSCHAPPEN van het script, en dat
   is precies genoeg om te zien of de grenzen er nog staan.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

import { METINGEN, werkboomstaat } from '../oplevering.mjs';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCRIPT = join(WORTEL, 'scripts', 'oplevering.mjs');

function zonderCommentaar(bron) {
  return bron
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .split('\n').map((r) => r.replace(/(^|[^:])\/\/.*$/, '$1')).join('\n');
}

describe('grens 1 · een vuile werkboom stopt de oplevering', () => {
  test('het script weigert met exitcode 1 en noemt de bestanden', () => {
    /* Dit draait het script WEL, maar met --droog: dan stopt hij op de
       werkboomcontrole en komt hij nooit bij de metingen. Dat is de hele
       grens, en hij is in een seconde te meten. */
    const staat = werkboomstaat();
    const r = spawnSync(process.execPath, [SCRIPT, '--droog'], {
      cwd: WORTEL, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, timeout: 600000,
    });
    if (staat.schoon) {
      /* Met een schone boom hoort hij NIET op deze grens te stoppen. Dan
         draait hij door naar de metingen, en die duren te lang voor een
         toets — dus hier wordt alleen gemeten dat de weigering niet valt. */
      assert.ok(!/GESTOPT — de werkboom is niet schoon/.test(r.stdout + r.stderr),
        'de boom is schoon en toch weigert het script; dan is de controle omgekeerd');
      return;
    }
    assert.equal(r.status, 1, 'een vuile boom hoort exitcode 1 te geven en geen waarschuwing');
    assert.match(r.stderr, /GESTOPT — de werkboom is niet schoon/);
    assert.match(r.stderr, /Commit eerst, of draai met --toch/,
      'de melding hoort te zeggen WAT de lezer moet doen');
    for (const b of staat.bestanden.slice(0, 3)) {
      assert.ok(r.stderr.includes(b), `het gewijzigde bestand '${b}' staat niet in de melding`);
    }
  });

  test('--toch bestaat, en dan komt de vuile stand IN het verslag', () => {
    /* Een ontsnapping zonder spoor is erger dan geen ontsnapping: dan is een
       pakket uit een bewegende boom niet van een schoon pakket te
       onderscheiden. */
    const code = zonderCommentaar(readFileSync(SCRIPT, 'utf8'));
    assert.match(code, /const TOCH = argv\.includes\('--toch'\)/);
    assert.match(code, /ongecommitte_bestanden: staat\.schoon \? \[\] : staat\.bestanden/,
      'de lijst gewijzigde bestanden hoort in oplevering.json te komen');
  });
});

describe('grens 2 · de metingen komen uit DEZE run', () => {
  test('elke meting draait een opdracht en leest geen bestaand bestand', () => {
    for (const m of METINGEN) {
      assert.ok(Array.isArray(m.opdracht) && m.opdracht.length > 0,
        `${m.naam} heeft geen opdracht; dan komt zijn uitkomst uit een eerder bestand`);
      /* EÉN METING DRAAIT DE TOETSRUNNER: `['--test', '<pad>']`. Dat is geen
         uitzondering op de regel maar dezelfde regel — de uitkomst komt uit
         DEZE run en niet uit een bestaand bestand — alleen staat het pad dan
         op positie twee. */
      const script = m.opdracht[0] === '--test' ? m.opdracht[1] : m.opdracht[0];
      assert.ok(script && (script.endsWith('.mjs') || script.endsWith('.js')),
        `${m.naam}: '${script}' is geen script`);
      assert.ok(existsSync(join(WORTEL, script)),
        `${m.naam}: het script '${script}' bestaat niet`);
      assert.ok(m.bestand && m.bestand.endsWith('.txt'), `${m.naam} schrijft zijn uitkomst nergens weg`);
      assert.ok(m.wat && m.wat.length > 15, `${m.naam} zegt niet WAT hij meet`);
      assert.equal(typeof m.blokkeert, 'boolean', `${m.naam} zegt niet of hij de oplevering blokkeert`);
    }
  });

  test('de zevenentwintig metingen dekken de poorten die dit project heeft gebouwd', () => {
    /* De verwachting staat als literal: een poort die stil uit deze lijst
       verdwijnt, is een poort die niet meer in het opleverpakket zit.

       VAN NEGEN NAAR VIJFTIEN op 3 december 2026. De zes nieuwe komen uit de
       Final Completion-ronde, en drie ervan starten een eigen server om de
       DRAAIENDE opstelling te meten in plaats van de broncode:

         platform             §73 — de negentien onderdelen, op de opstelling
         releasebranch        §58 — de negen controles op de boom
         herstelproef         §60 — back-up én werkelijke terugzetting
         demonstratie         §76 — de acht stappen over vier klanttypen
         schaalbaarheid       §65 — twaalf onderdelen, acht grootheden
         authority-producten  §26 — de vier producten, zonder wegschrijven

       VAN ZESTIEN NAAR ZEVENTIEN, later op 3 december 2026:

         reviewrol            §66 — de negentien reviewgebieden tegen een VASTE
                              lijst. Tot dan stond het aantal gereviewde
                              gebieden alleen als tekst in het bewijsveld van
                              ACC-06 en mat niets het; een gat las daardoor als
                              voortgang.

       VAN ZEVENTIEN NAAR ACHTTIEN, Final Acceptance Order §6:

         matrixvalidatie      §6 — de STRUCTURELE validatie van de eisenmatrix,
                              met een scanner die dubbele sleutels expliciet
                              weigert. Deze BLOKKEERT, en dat is het verschil
                              met `reviewrol`: een gat in de reviewdekking is
                              een openstaande taak, maar een structureel defect
                              in het register dat de voortgang rapporteert,
                              maakt elk getal in de oplevering onbetrouwbaar.

       VAN ACHTTIEN NAAR NEGENTIEN, Final Acceptance Order §7:

         zevenmeting          §7 — de eenentwintig requirements die twee
                              `status:`-sleutels droegen, opnieuw gemeten en
                              NIET uit hun bewijsveld. Zij controleert of de
                              toets die een requirement noemt de implementatie
                              van datzelfde requirement aanraakt. Blokkeert, om
                              dezelfde reden als `matrixvalidatie`: een
                              decoratieve verwijzing maakt de status een
                              bewering zonder meting.

                              De eerste uitslag van dat script was zelf fout, en
                              op de bekende manier: `requirements.mjs` bevat alle
                              implementatiepaden als gegeven, dus kreeg elke
                              toets die het register importeert een treffer op
                              elk pad. Het register keurde zijn eigen
                              verwijzingen goed. De tekstroute slaat de
                              registerbestanden nu over.

       VAN NEGENTIEN NAAR TWINTIG, Final Acceptance Order §16:

         gemeentepoort        §16 — de gemeentepagina's over dertien aspecten,
                              in vier gradaties. Drie van die dertien aspecten
                              zaten in de eerste versie fout en gaven alle drie
                              een VALSE bevinding: `areaserved` vroeg precies de
                              claim terug die de GEO-review als ongegrond had
                              geschrapt, `metadata` leidde de gemeentenaam uit
                              de slug af ("Aa En Hunze"), en `licentiepoort`
                              vergeleek het domein terwijl een register het
                              API-endpoint vastlegt en een pagina de
                              mensleesbare vindplaats aanhaalt.

       VAN DRIEËNTWINTIG NAAR ZEVENENTWINTIG op 5 december 2026, uit de
       Functional Completion Order. Drie poorten komen uit de pakketten van die
       ronde — `gradatiepoort`, `nameting` en `verantwoording` — en de vierde is
       de integratie:

         negen-ingangen       §6 — alle negen commerciële ingangen end-to-end
                              over de geïntegreerde opstelling. Hij staat VÓÓR
                              `negen-oplossingen` en dat is geen smaak: die
                              poort LEEST de ledger die dit harnas schrijft, en
                              die ledger is met opzet genegeerd omdat hij een
                              meetuitkomst is. Draait het harnas niet in dezelfde
                              run, dan meldt de §18-poort acht dekkingsgaten op
                              een stand waarin er nul zijn — en dat is de vorm
                              die hier bekend staat als een toets die zijn
                              omgeving pint in plaats van een koppeling.

       Deze haak is acht keer eerder omgedraaid en dat hoort zo: hij is er om
       een VERANDERING te laten opvallen, niet om er een te verbieden. */
    assert.deepEqual(METINGEN.map((m) => m.naam).sort(), [
      'authority', 'authority-producten', 'cta-classificatie', 'demonstratie',
      'gebiedsprofielen', 'gedeeltelijk', 'geheimenscan', 'gemeentepoort',
      'gradatiepoort', 'herstelproef', 'matrixvalidatie', 'mutatie-releasepoorten',
      'nameting', 'negen-ingangen', 'negen-oplossingen', 'platform',
      'publiek-artefact', 'qa-host', 'releasebranch', 'releaseeenheid',
      'requirements', 'reviewrol', 'schaalbaarheid', 'secretaudit',
      'suite', 'verantwoording', 'zevenmeting',
    ], 'de metingenlijst is veranderd; ga na of er een poort uit het pakket is gevallen');
  });

  test('elke meting noemt WAT zij meet, en elk opdrachtpad bestaat', () => {
    /* Een meting zonder uitleg levert een bestand in het pakket waarvan niemand
       weet wat het zegt. En een opdracht die naar een niet-bestaand script
       verwijst, levert een meting die stil FAALT en dan als bewijs in het
       pakket belandt. */
    for (const m of METINGEN) {
      assert.ok(m.wat && m.wat.length > 15, `meting '${m.naam}' zegt niet wat zij meet`);
      assert.ok(m.bestand && m.bestand.endsWith('.txt'), `meting '${m.naam}' heeft geen uitvoerbestand`);
      /* Eén meting draait de toetsrunner: `['--test', '<pad>']`. Het PAD is dan
         het tweede argument. Zonder deze uitzondering zou de controle op
         '--test' als bestandsnaam zoeken en altijd falen. */
      const script = m.opdracht[0] === '--test' ? m.opdracht[1] : m.opdracht[0];
      assert.ok(existsSync(join(WORTEL, script)),
        `meting '${m.naam}' roept '${script}' aan en dat bestand bestaat niet`);
    }
  });

  test('alleen de mutatiemeting draagt een omgevingsvlag, en precies deze', () => {
    /* Een vlag die per ongeluk breder wordt gezet, laat de mutatieproeven ook
       in de PARALLELLE suite draaien — en dan planten zij een overtreding in
       een gevolgd bestand terwijl andere toetsen dat bestand lezen. Dat is
       één keer gebeurd en het maakte een hele suiterun onbetrouwbaar. */
    const metVlag = METINGEN.filter((m) => m.omgeving);
    assert.deepEqual(metVlag.map((m) => m.naam), ['mutatie-releasepoorten'],
      'een andere meting draagt nu een omgevingsvlag; ga na of dat de parallelle suite raakt');
    assert.deepEqual(metVlag[0].omgeving, { VIBE_MUTATIE_IN_BOOM: '1' });
  });

  test('de metingen die een eigen server starten, gebruiken elk een EIGEN poort', () => {
    /* Twee metingen op dezelfde poort betekent dat de tweede op de server van
       de eerste uitkomt, of helemaal niet start — en in beide gevallen meet zij
       iets anders dan zij denkt. */
    const poorten = METINGEN
      .map((m) => {
        const i = m.opdracht.indexOf('--poort');
        return i === -1 ? null : { naam: m.naam, poort: m.opdracht[i + 1] };
      })
      .filter(Boolean);
    assert.ok(poorten.length >= 3, `${poorten.length} metingen met een eigen poort; verwacht ten minste drie`);
    const uniek = new Set(poorten.map((p) => p.poort));
    assert.equal(uniek.size, poorten.length,
      `twee metingen gebruiken dezelfde poort: ${JSON.stringify(poorten)}`);
    /* En zij liggen buiten het bereik dat de TOETSEN gebruiken (4297-4299),
       want de suite draait parallel. */
    for (const p of poorten) {
      assert.ok(Number(p.poort) < 4290,
        `meting '${p.naam}' gebruikt poort ${p.poort}; 4290 en hoger is voor de toetsen`);
    }
  });

  test('precies VIER metingen mogen falen zonder te blokkeren, elk met een reden', () => {
    /* Elk van de vier is een BESLUIT en geen gemak, en de reden staat erbij:

         qa-host         meet een EXTERNE host. Een netwerkstoring of een
                         wijziging bij de hoster mag geen pakket tegenhouden;
                         deze repo kan die host niet repareren.
                         LET OP — tot 3 december 2026 stond hier als reden: "de
                         apex weigert echte browsers met 403/400, dat is
                         releasevoorwaarde V8". Die bewering is met een ECHTE
                         Chrome nagemeten en weerlegd: de apex geeft 301 naar
                         www en daar 200. De 403 trof alleen fetch met een
                         gespoofde browser-UA. De uitzondering blijft dus
                         staan, maar op een andere grond.
         secretaudit     meldt zodra er een geheim in de LOKALE historie staat,
                         en dat staat er (V7). Dat blokkeert een push, niet een
                         pakket.
         schaalbaarheid  meet doorlooptijden op DEZE machine. Een trage of
                         drukke machine mag geen oplevering tegenhouden; de
                         getallen horen wel in het pakket.
         reviewrol       meet hoeveel van de negentien gebieden van §66 een
                         review hebben. Een ontbrekende review is een
                         openstaande taak en geen falende toets.
       EN ÉÉN POORT HOORT HIER UITDRUKKELIJK NIET, ook al zou hij passen:
       `scripts/release/paragraaf20.mjs`, de §20-poort op de twintig posten van
       het opleverpakket. Ik heb hem op 5 december 2026 eerst wél als
       niet-blokkerende meting toegevoegd, en dat was fout: `eindoplevering.mjs`
       wist de staging, draait dán de metingen, en bouwt dáárna de
       zevenendertig onderdelen. Een §20-meting in METINGEN kijkt dus naar een
       net gewiste map en meldt alle twintig posten leeg — gegarandeerd, elke
       run, en dat bestand belandt als §20-bewijs in het pakket. Hij draait nu
       als expliciete stap 4 van `eindoplevering.mjs`, ná de onderdelen. Zie de
       toelichting onderaan `METINGEN`.

       Een vijfde naam hier is een versoepeling en hoort op te vallen. */
    const nietBlokkerend = METINGEN.filter((m) => !m.blokkeert).map((m) => m.naam).sort();
    assert.deepEqual(nietBlokkerend, ['qa-host', 'reviewrol', 'schaalbaarheid', 'secretaudit'],
      'een andere meting mag nu falen zonder de oplevering te stoppen; dat hoort een besluit te zijn');
  });
});

describe('grens 2b · elke mutatie noemt een bundel die BESTAAT', () => {
  /* DEZE HAAK BESTAAT OMDAT HET DRIE KEER IS MISGEGAAN IN ÉÉN RONDE, en elke
     keer op dezelfde manier: een mutatie overleefde, dat las als een gat in de
     toetsen, en de oorzaak was de REGISTRATIE.

       · M63-06 en M63-07 noemden een bundel die de mutatie niet kon vangen
         omdat die toetsen de gemuteerde code nooit lezen;
       · M63-01 en M63-02 noemden `naden` en `spreiding`, terwijl de toets die
         hen werkelijk vangt in een NIEUW bestand stond dat nooit als bundel
         was geregistreerd.

     Een overlever stuurt de aandacht naar de toetsen. Staat de oorzaak in de
     registratie, dan kijkt iedereen de verkeerde kant op — en dat is precies
     wat deze toets voorkomt. Hij meet niet of de bundel de mutatie VANGT (dat
     doet de mutatieproef zelf) maar of hij BESTAAT en of de verwijzing klopt. */
  test('elke bundelnaam in elke mutatielijst heeft een pad, en dat pad bestaat', async () => {
    /* ======================================================================
       `mutatieproef.mjs` WORDT NIET GEÏMPORTEERD, en dat is een harde regel.
       ----------------------------------------------------------------------
       Dat bestand is een SCRIPT: bij import draait het de hele proef. Mijn
       eerste versie van deze toets deed
       `import('../mutatieproef.mjs').catch(() => null)` in de veronderstelling
       dat een script zou weigeren te laden. Het laadde, en het startte een
       volledige mutatieronde van drieënveertig mutaties VANUIT EEN TOETS —
       zichtbaar in de uitvoer: 'MUTATIEPROEF — 43 mutaties, een wegwerpkopie
       maken …', met daarna elke mutatie op LEEF omdat de proef in een
       toetsproces draaide.

       Dat is precies het soort fout dat deze hele beschrijving probeert te
       voorkomen: een maatregel die iets anders doet dan zij belooft. De
       bundeltabel wordt daarom uit de BRON gelezen, als tekst.
       ==================================================================== */
    const [aanvullingen, klassen] = await Promise.all([
      import('../qa/mutatie-aanvullingen.mjs'),
      import('../qa/mutatie-klassen-63.mjs'),
    ]);

    const bron = readFileSync(join(WORTEL, 'scripts', 'mutatieproef.mjs'), 'utf8');
    const tabel = /const BUNDELS = \{([\s\S]*?)\n\};/.exec(bron);
    assert.ok(tabel, 'de bundeltabel is niet in mutatieproef.mjs te vinden');
    const eigen = Object.fromEntries(
      [...tabel[1].matchAll(/^\s*([a-z0-9_]+):\s*'([^']+)'/gm)].map((m) => [m[1], m[2]]),
    );
    const alle = { ...eigen, ...aanvullingen.AANVULLENDE_BUNDELS, ...klassen.KLASSEN_63_BUNDELS };

    assert.ok(Object.keys(alle).length >= 15,
      `slechts ${Object.keys(alle).length} bundels gevonden; de tabel is niet goed uitgelezen`);

    /* 1 · elk bundelpad bestaat */
    for (const [naam, pad] of Object.entries(alle)) {
      assert.ok(existsSync(join(WORTEL, pad)),
        `bundel '${naam}' wijst naar '${pad}' en dat bestand bestaat niet. Een mutatie met een `
        + 'niet-bestaande bundel draait tegen een lege opdracht en leest als OVERLEVER.');
    }

    /* 2 · elke mutatie noemt alleen bekende bundels, en ten minste één */
    const mutaties = [...aanvullingen.AANVULLENDE_MUTATIES, ...klassen.KLASSEN_63];
    for (const m of mutaties) {
      assert.ok(Array.isArray(m.bundels) && m.bundels.length > 0,
        `mutatie '${m.id}' noemt geen enkele bundel`);
      for (const b of m.bundels) {
        assert.ok(Object.hasOwn(alle, b),
          `mutatie '${m.id}' noemt bundel '${b}', en die staat in geen enkele bundeltabel. `
          + `Bekend zijn: ${Object.keys(alle).sort().join(', ')}`);
      }
    }
  });

  test('elke mutatie heeft een anker dat PRECIES ÉÉN keer in zijn bestand staat', async () => {
    /* EEN VERLOPEN ANKER LEEST OOK ALS EEN OVERLEVER. Dat is in dit project
       eerder gebeurd (B08, zie `mutatie-aanvullingen.mjs`): de ankertekst paste
       niet meer op de code, het harnas meldde hem als overlever, en de aandacht
       ging naar de toetsen in plaats van naar de mutatie.

       TWEE treffers is net zo erg als nul: dan verandert de mutatie een andere
       plek dan bedoeld. */
    const klassen = await import('../qa/mutatie-klassen-63.mjs');
    for (const m of klassen.KLASSEN_63) {
      const pad = join(WORTEL, m.bestand);
      assert.ok(existsSync(pad), `mutatie '${m.id}' wijst naar '${m.bestand}' en dat bestaat niet`);
      const n = readFileSync(pad, 'utf8').split(m.van).length - 1;
      assert.equal(n, 1,
        `het anker van '${m.id}' komt ${n} keer voor in ${m.bestand}. Bij nul treffers meldt het `
        + 'harnas een OVERLEVER die niets met de toetsen te maken heeft; bij twee verandert de '
        + 'mutatie een andere plek dan bedoeld.');
    }
  });

  /* GEEN TELWOORD IN DE NAAM. Hij heette 'de zeven ONGEDEKTE §63-klassen', en
     dat getal is op 4 december 2026 vijf geworden toen CTA-nulmeting en
     Conversie-integratie werden gedekt. Een naam met een getal veroudert stil;
     de lijst is de noemer. */
  test('elke ONGEDEKTE §63-klasse draagt een reden van betekenis', async () => {
    /* §63 eist dat iedere overgeslagen of niet-detecteerbare mutatie
       afzonderlijk wordt gerapporteerd. Dat geldt ook voor een klasse waarvoor
       nog geen mutatie bestaat: '11 van de 18' zonder noemer is precies het
       soort cijfer waar dit project zich van onderscheidt. */
    /* ─────────── DEZE TOETS IS OP 5 DECEMBER 2026 OMGEDRAAID ────────────────
       Hij eiste `KLASSEN_63_ONGEDEKT.length > 0` en zei in zijn eigen melding
       wat er dan moest gebeuren: *"de lijst ongedekte klassen is leeg; staan
       alle achttien klassen nu gedekt?"* Dat is op die dag gebeurd. Twee
       pakketten liepen parallel: het ene dekte Scheduler en Dependency Graph
       (M63-12 t/m M63-16), het andere Zoekintentie, Geografische koppelingen en
       Publicatiepoorten (M63-17 t/m M63-21). Elk haalde zijn eigen klassen uit
       de lijst en liet die van de ander staan; samengevoegd bleef er niets over.

       De EIS blijft wat zij was — §63 wil iedere ongedekte klasse afzonderlijk
       gerapporteerd — maar zij geldt nu voor nul gevallen, en zij vuurt zodra er
       weer één bijkomt. Een toets die een niet-lege lijst blijft eisen, zou de
       dekking tegenhouden die hij moest bewaken. */
    const klassen = await import('../qa/mutatie-klassen-63.mjs');
    assert.equal(klassen.KLASSEN_63_ONGEDEKT.length, 0,
      `${klassen.KLASSEN_63_ONGEDEKT.length} klasse(n) staan weer als ongedekt: `
      + `${klassen.KLASSEN_63_ONGEDEKT.map((k) => k.klasse).join(', ')}. Dat kan — een klasse `
      + 'hoort hier terug zodra haar mutant OVERLEEFT. Werk dan ook de telling in het '
      + 'eindrapport bij.');
    /* De vorm blijft geëist, voor elke klasse die er ooit weer bij komt. */
    for (const k of klassen.KLASSEN_63_ONGEDEKT) {
      assert.ok(k.klasse && k.klasse.length > 3, 'een ongedekte klasse draagt geen naam');
      assert.ok(k.waarom && k.waarom.length > 60,
        `klasse '${k.klasse}' draagt geen reden van betekenis: "${k.waarom}"`);
    }
    /* En de NOEMER moet blijven kloppen: achttien klassen, alle gedekt of met
       een reden. Zonder deze regel zou een lege lijst óók groen staan wanneer
       iemand de mutaties zou weghalen. */
    assert.equal(klassen.KLASSEN_63.length, 21,
      `${klassen.KLASSEN_63.length} §63-mutaties. Op 5 december waren het 21 — elf uit de eerdere `
      + 'rondes plus tien uit deze. Daalt dit getal, dan is er dekking weggehaald.');
  });
});

describe('grens 3 · na het bouwen wordt de boom opnieuw gemeten', () => {
  test('het script meet de staat voor EN na, en meldt het verschil', () => {
    /* ───── DEZE TOETS PINDE EEN VARIABELENAAM EN MEET NU DE EIGENSCHAP ──────
       Hij eiste letterlijk `const naStaat = werkboomstaat()`. Toen de nameting
       op 5 december werd gerepareerd — zij vuurde op haar eigen doelmap — werd
       dat `naStaatRuw` plus een gefilterde `naStaat`, en de toets viel om op een
       hernoeming die niets kapot maakte.

       Wat hij wil weten is of er een TWEEDE meting is en of haar uitkomst wordt
       vergeleken. Dat staat hieronder, en dat gaat niet stuk op een naam. */
    const code = zonderCommentaar(readFileSync(SCRIPT, 'utf8'));
    const metingen = (code.match(/werkboomstaat\(\)/g) || []).length;
    assert.ok(metingen >= 2,
      `werkboomstaat() wordt ${metingen} keer aangeroepen. Zonder een tweede meting is niet te zien `
      + 'of een meetstap de boom heeft veranderd.');
    assert.match(code, /reproduceerbaar/);
    assert.match(code, /werkboom_schoon_voor/);
    assert.match(code, /werkboom_schoon_na/);
  });

  test('de nameting negeert de EIGEN doelmap', () => {
    /* ───────────── DE REPARATIE VAN 5 DECEMBER 2026, ALS TOETS ──────────────
       De nameting vuurde op haar eigen uitvoer: de run begon schoon, schreef
       drieëntwintig meetbestanden naar `uitvoer/oplevering/` — zijn opdracht —
       en concludeerde dat de boom was veranderd. `reproduceerbaar: false` bij
       elke run, dus onafhankelijk van wat de metingen deden.

       Een vlag die altijd staat, draagt geen informatie: dan leest een ECHTE
       verandering als de normale stand. */
    const code = zonderCommentaar(readFileSync(SCRIPT, 'utf8'));
    assert.match(code, /doelRelatief/,
      'de nameting kent de eigen doelmap niet meer; dan vuurt zij weer op haar eigen uitvoer');
    assert.match(code, /nameting_negeerde/,
      'oplevering.json zegt niet meer WAT de nameting heeft genegeerd; dan is de uitsluiting '
      + 'onzichtbaar en kan niemand nagaan of zij te ruim is');
  });

  test('en als zij WEL iets vindt, noemt zij de bestanden', () => {
    /* De tweede helft van hetzelfde defect: de melding kwam zonder
       aanknopingspunt. `ongecommitte_bestanden` werd gevuld uit de staat VÓÓR
       de bouw, en die was schoon — dus zei de poort dat er iets was veranderd
       en kon zij geen enkel bestand noemen. */
    const code = zonderCommentaar(readFileSync(SCRIPT, 'utf8'));
    assert.match(code, /door_een_meetstap_veranderd: naStaat\.bestanden/,
      'oplevering.json draagt niet de bestanden die de NAMETING overhield; een waarschuwing '
      + 'zonder aanknopingspunt is niet na te lopen');
  });

  test('werkboomstaat() noemt de commit en de tak, niet alleen schoon of niet', () => {
    const s = werkboomstaat();
    assert.equal(typeof s.schoon, 'boolean');
    assert.match(s.commit, /^[0-9a-f]{40}$/);
    assert.ok(s.tak && s.tak.length > 0);
    assert.ok(Array.isArray(s.bestanden));
    assert.equal(s.bestanden.length, s.aantal);
  });
});

describe('het script verzint niets', () => {
  test('het leest geen eerder meetbestand uit uitvoer/', () => {
    /* DE OORZAAK VAN DE AFWIJKING, in één regel: het oude script kopieerde
       `uitvoer/oplevering-ronde3-metingen/`, een map die op een ANDER moment
       was gevuld. Daardoor zat er een meting van gisteren in een pakket van
       vandaag. */
    const code = zonderCommentaar(readFileSync(SCRIPT, 'utf8'));
    assert.ok(!/oplevering-ronde3-metingen/.test(code),
      'het script kopieert nog een eerder gevulde metingenmap; dan kan de meting opnieuw uit de pas lopen');
  });

  test('het maakt de ZIP niet zelf', () => {
    /* De scheiding blijft: dit script verzamelt en meet, pakket.mjs verpakt
       en verifieert met het manifest en de SHA-256 per bestand. */
    const code = zonderCommentaar(readFileSync(SCRIPT, 'utf8'));
    assert.ok(!/createWriteStream|zlib|archiver/.test(code));
    assert.match(readFileSync(SCRIPT, 'utf8'), /scripts\/pakket\.mjs/,
      'het script hoort te zeggen hoe de ZIP wordt gemaakt');
  });
});
