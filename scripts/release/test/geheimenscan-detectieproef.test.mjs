/* ============================================================================
   DE DETECTIEPROEF VAN DE GEHEIMENSCAN MAG NIET FLAKKEREN
   ----------------------------------------------------------------------------
   Op 5 december 2026 viel de volledige oplevering om op één toets: de
   geheimenscan meldde *"detectieproef FAIL — 9 synthetische vormen, 1 GEMIST:
   databaseverbinding met wachtwoord"*. Zes losse runs erna stonden alle zes op
   PASS.

   DE OORZAAK WAS GEEN TIMING EN GEEN GELIJKTIJDIGHEID. De hulpfunctie die het
   synthetische materiaal maakt, vulde met de letter `x`:

       randomBytes(n * 2).toString("base64url").replace(/[^A-Za-z0-9]/g, "x")

   base64url draagt `-` en `_`, en die werden alle twee een `x`. Het
   DSN-patroon draagt een uitsluitlijst met `xxx` erin — als PLACEHOLDER, want
   `postgres://user:xxx@host` is geen geheim. Begon het synthetische wachtwoord
   dus met drie tekens uit `{x, X, -, _}`, dan sloot het patroon zijn eigen
   proefmateriaal uit.

   GEMETEN OVER 200.000 TREKKINGEN: 1 op 4.651.

   EEN ZELFTOETS DIE EENS PER PAAR DUIZEND RUNS ROOD WORDT, IS ERGER DAN EEN DIE
   NOOIT ROOD WORDT. Hij ondermijnt het vertrouwen in de keren dat hij groen is:
   wie hem één keer onverklaard rood ziet, leest de volgende groene uitslag als
   ruis. En hier blokkeerde hij bovendien de hele oplevering.

   WAT DEZE TOETS DOET. Hij trekt het synthetische materiaal DUIZENDEN KEREN en
   eist dat elke vorm elke keer wordt gevonden. Op de oude code faalt hij
   daardoor vrijwel zeker — 2.000 trekkingen tegen een kans van 1 op 4.651 is
   ruim 35 % kans op een misser per run, en hij draait met een vast aantal zodat
   die kans niet stilletjes kan verdampen.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zonderCommentaar } from '../../qa/statisch.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const SCANNER = resolve(WORTEL, 'intelligence/ops/geheimenscan.mjs');
const { synthetischeVoorbeelden, trefferIn, PATRONEN } = await import(SCANNER);

/* Het aantal trekkingen. Niet "een paar": met een kans van 1 op 4.651 is 2.000
   trekkingen ruim 35 % kans op een misser, en dat is genoeg om de oude fout
   betrouwbaar te laten zien zonder deze toets traag te maken. Gemeten looptijd
   op 5 december: onder een seconde. */
const TREKKINGEN = 2000;

describe('het synthetische materiaal wordt ALTIJD gevonden', () => {
  test(`${TREKKINGEN} trekkingen, elke vorm elke keer gedetecteerd`, () => {
    const gemist = new Map();
    for (let i = 0; i < TREKKINGEN; i += 1) {
      for (const v of synthetischeVoorbeelden()) {
        const t = trefferIn(v.tekst);
        if (!t || (Array.isArray(t) && t.length === 0)) {
          if (!gemist.has(v.naam)) gemist.set(v.naam, { aantal: 0, eerste: v.tekst });
          gemist.get(v.naam).aantal += 1;
        }
      }
    }
    const regels = [...gemist.entries()].map(([naam, d]) => {
      /* DE GEMISTE TEKST WORDT NOOIT VOLUIT GEMELD. Het is synthetisch en dus
         geen echt geheim, maar een poort die credentialvormen afdrukt leert de
         verkeerde gewoonte — en deze melding belandt in het opleverpakket. */
      const vorm = d.eerste.replace(/[A-Za-z0-9]/g, '·').slice(0, 60);
      return `${naam}: ${d.aantal} van ${TREKKINGEN} gemist (vorm: ${vorm})`;
    });
    assert.deepEqual(regels, [],
      'de detectieproef mist soms een synthetische vorm. Dan is zij flakky, en een zelftoets die '
      + 'eens per paar duizend runs rood wordt, ondermijnt het vertrouwen in de keren dat hij '
      + 'groen is — en hij blokkeert de oplevering.');
  });

  test('er worden werkelijk negen vormen getrokken', () => {
    /* Zonder deze regel zou een lege lijst de toets hierboven laten slagen:
       nul vormen zijn nul missers. */
    const v = synthetischeVoorbeelden();
    assert.equal(v.length, 9, `${v.length} synthetische vormen, verwacht negen`);
    assert.equal(new Set(v.map((x) => x.naam)).size, 9, 'een vormnaam komt dubbel voor');
    for (const x of v) {
      assert.ok(x.tekst && x.tekst.length >= 10, `${x.naam} levert geen bruikbare tekst`);
    }
  });

  test('twee trekkingen leveren VERSCHILLEND materiaal', () => {
    /* De spiegel: zou het materiaal vast zijn, dan meet de toets hierboven één
       geval duizend keer. Juist de variatie is wat de flake aan het licht
       bracht, dus hoort zij er te blijven. */
    const a = synthetischeVoorbeelden().map((x) => x.tekst).join('|');
    const b = synthetischeVoorbeelden().map((x) => x.tekst).join('|');
    assert.notEqual(a, b, 'het synthetische materiaal is niet meer willekeurig');
  });
});

describe('de oorzaak kan niet terugkomen', () => {
  const bron = readFileSync(SCANNER, 'utf8');
  /* ─────────── DEZE TOETS LAS ZIJN EIGEN UITLEG, EN WERD DAAROP ROOD ────────
     De eerste versie zocht de oude substitutie in de ruwe bron. Die staat
     letterlijk in de TOELICHTING van de scanner — als uitleg van wat er fout
     was — en de toets las dat als een herintroductie.

     Dat is in deze repository de meest voorkomende vorm van een poort die niets
     meet: hij leest zijn eigen beschrijving in plaats van de code. Vandaar
     `zonderCommentaar()`, dezelfde functie waarvan de docstring eerder vandaag
     beloofde dat zij ook tekenreeksen weghaalt — en dat niet deed. */
  const code = zonderCommentaar(bron);

  test('de vulletter van het alfabet is geen placeholder meer', () => {
    /* De oude vorm, letterlijk, zodat een herintroductie opvalt — gemeten op de
       CODE en niet op de toelichting. */
    assert.ok(!/replace\(\/\[\^A-Za-z0-9\]\/g, ["']x["']\)/.test(code),
      'de substitutie naar de letter "x" staat er weer in. Die vormt `xxx`, en dat staat in de '
      + 'uitsluitlijst van twee patronen als placeholder.');
    assert.match(code, /const ALFABET = "/,
      'het expliciete alfabet is weg; dan vult een substitutie weer met een letter die een '
      + 'placeholder kan vormen');
  });

  test('het alfabet draagt geen enkele beginletter van een uitsluiting', () => {
    /* DE ECHTE EIS, en zij is sterker dan "niet de letter x". Elke uitsluiting
       hierboven begint met een teken; zou het alfabet dat teken drie keer
       achter elkaar kunnen leveren, dan is de flake terug — zeldzamer, maar
       terug. Daarom draagt de DSN een vast voorvoegsel, en dat wordt hier
       getoetst in plaats van gehoopt. */
    const m = /const VEILIG_VOORVOEGSEL = Object\.freeze\(\{([^}]*)\}\)/.exec(code);
    assert.ok(m, 'de veilige voorvoegsels zijn weg; dan hangt de proef weer aan de trekking');

    /* En het voorvoegsel moet werkelijk door het patroon heen komen. Niet op
       het woord gemeten maar op de uitkomst: het synthetische materiaal draagt
       het, en de toets hierboven eist dat het wordt gevonden. */
    const dsn = synthetischeVoorbeelden().find((v) => /databaseverbinding/.test(v.naam));
    assert.ok(dsn, 'de DSN-vorm is weg uit het synthetische materiaal');
    const wachtwoord = (dsn.tekst.match(/:\/\/[^:]+:([^@]+)@/) || [])[1] || '';
    for (const uitsluiting of ['xxx', 'wachtwoord', 'password', 'changeme', 'ci-wegwerp']) {
      assert.ok(!wachtwoord.toLowerCase().startsWith(uitsluiting),
        `het synthetische wachtwoord begint met '${uitsluiting}' en wordt door het eigen patroon uitgesloten`);
    }
  });

  test('REGRESSIE · ELKE vorm staat buiten de uitsluitlijst van zijn EIGEN patroon', () => {
    /* ========================================================================
       DE CONTROLE HIERBOVEN NOEMDE ÉÉN VORM BIJ NAAM, EN DAAR GING HET MIS.

       Op 5 december 2026 is het vaste voorvoegsel ingevoerd om te voorkomen
       dat een trekking haar eigen placeholder vormt. `VEILIG_VOORVOEGSEL`
       droeg twee sleutels — `dsn` en `toewijzing` — maar alleen de DSN gebruikte
       hem. De toewijzingsvorm bleef `INTEL_CRM_TOKEN=${letters(32)}`, en het
       patroon van die vorm sluit `xxx` uit. `x` zit in het alfabet, dus
       1/57³ = 1 op 185.193 per trekking.

       GEMETEN OVER 200.000 TREKKINGEN: 1 misser, en precies op die vorm. Bij
       2.000 trekkingen per run is dat circa 1 op 100 suiterondes rood. Zo is
       hij ook gevonden: één van zes volle suiterondes viel erop om, en dat is
       exact wat de kop van dit bestand verbiedt.

       ───────── EN DE EERSTE VERSIE VAN DEZE CONTROLE VING HET NIET ──────────
       Zij deed `assert.ok(!new RegExp(u).test(vorm.tekst))` — bevat deze ene
       trekking de uitsluiting? Vrijwel nooit, dus bleef zij groen met de oude
       code erin. GEMETEN: met `letters(32)` teruggezet stond zij 7/7 groen.

       DAT IS GEEN REGRESSIETOETS, en de opdracht zegt het letterlijk: een
       extra toets die het oorspronkelijke defect niet kan detecteren, is er
       geen. De eis is niet "deze tekst bevat geen xxx" maar "deze tekst KAN
       geen xxx vormen", en dat verschil ziet één trekking nooit.

       WAT DE EIS WERKELIJK IS. Het patroon kijkt naar de uitsluitlijst op de
       plek waar de WAARDE begint — direct na de `=` of de `:`. Kan een
       trekking daar het eerste teken bepalen, dan kan zij ook een placeholder
       vormen. De eigenschap die dat onmogelijk maakt, is: het begin van de
       waarde is VAST over trekkingen heen.

       Dat is te meten zonder te weten waar het veld van elke vorm zit. Het
       langste gemeenschappelijke voorvoegsel over veel trekkingen eindigt
       precies waar het toeval begint. Eindigt dat voorvoegsel op een
       scheidingsteken, dan begint de waarde met toeval en is de flake er.
       ====================================================================== */
    assert.ok(Array.isArray(PATRONEN) && PATRONEN.length === 9,
      `${PATRONEN?.length} patronen; verwacht negen, één per synthetische vorm`);

    const TREKKINGEN_HIER = 200;
    const SCHEIDINGSTEKENS = ['=', ':', '"', "'", '/'];

    /* Het langste gemeenschappelijke voorvoegsel over N trekkingen van één
       vorm. Alles daarna is toeval. */
    function vastVoorvoegsel(naam) {
      let gemeen = null;
      for (let i = 0; i < TREKKINGEN_HIER; i += 1) {
        const t = synthetischeVoorbeelden().find((v) => v.naam === naam)?.tekst ?? '';
        if (gemeen === null) { gemeen = t; continue; }
        let j = 0;
        while (j < gemeen.length && j < t.length && gemeen[j] === t[j]) j += 1;
        gemeen = gemeen.slice(0, j);
      }
      return gemeen ?? '';
    }

    let gemeten = 0;
    for (const p of PATRONEN) {
      /* De uitsluitlijst uit het patroon zelf halen. Niet alle patronen hebben
         er een — dan is er niets te meten en is dat geen bevinding. */
      const groepen = [...String(p.re.source).matchAll(/\(\?!([^)]*)\)/g)];
      if (!groepen.length) continue;
      const uitsluitingen = groepen
        .flatMap((g) => g[1].split('|'))
        /* Alleen de uitsluitingen die een trekking KAN vormen: een letterlijke
           reeks uit het alfabet. `${`, `process.env` en `$(` dragen tekens die
           het alfabet niet heeft en zijn dus onmogelijk — die meetellen zou een
           valse bevinding opleveren. */
        .map((s) => s.replace(/\\/g, ''))
        .filter((s) => s.length >= 2 && /^[A-Za-z0-9]+$/.test(s));
      if (!uitsluitingen.length) continue;

      const vorm = synthetischeVoorbeelden().find((v) => v.naam === p.naam);
      assert.ok(vorm, `patroon '${p.naam}' heeft geen synthetische vorm met dezelfde naam`);

      const vast = vastVoorvoegsel(p.naam);
      assert.ok(vast.length > 0,
        `de synthetische tekst van '${p.naam}' is volledig willekeurig; dan is er geen vast begin `
        + 'en kan een trekking elke placeholder vormen');
      const laatste = vast[vast.length - 1];
      assert.ok(!SCHEIDINGSTEKENS.includes(laatste),
        `het vaste deel van '${p.naam}' eindigt op '${laatste}', dus de WAARDE begint met toeval. `
        + `Het patroon van deze vorm sluit ${uitsluitingen.map((u) => `'${u}'`).join(', ')} uit als `
        + 'placeholder, en een trekking kan die daar dus vormen — dan sluit het patroon zijn eigen '
        + 'proefmateriaal uit en wordt deze proef eens per zoveel runs rood zonder dat er iets mis '
        + `is. Vast deel gemeten over ${TREKKINGEN_HIER} trekkingen: ${JSON.stringify(vast)}`);

      /* En de tweede helft: het vaste begin van de waarde mag zelf geen
         uitsluiting zijn. Een voorvoegsel dat toevallig 'xxx' is, lost niets
         op — dan is de proef altijd stuk in plaats van soms. */
      for (const u of uitsluitingen) {
        const na = vast.slice(Math.max(0, vast.length - u.length));
        assert.ok(!new RegExp(`^${u}`, 'i').test(na),
          `het vaste voorvoegsel van '${p.naam}' begint met de uitsluiting '${u}'`);
        gemeten += 1;
      }
    }
    assert.ok(gemeten >= 5,
      `slechts ${gemeten} uitsluiting(en) gemeten; dan zegt deze controle te weinig`);
  });

  test('de uitsluitlijst van het DSN-patroon bevat nog steeds xxx', () => {
    /* Niet om de uitsluiting te verdedigen maar om de reden te bewaren:
       `postgres://user:xxx@host` is werkelijk geen geheim, en die uitsluiting
       hoort te blijven. Het probleem was nooit de uitsluiting — het was dat het
       proefmateriaal eroverheen viel. Verdwijnt zij, dan is deze hele toets
       zijn grond kwijt en hoort iemand dat te zien. */
    assert.match(code, /\(\?!ci-wegwerp\|wachtwoord\|password\|CHANGEME\|xxx/,
      'de uitsluitlijst van het DSN-patroon is veranderd; ga na of het synthetische materiaal er '
      + 'nog buiten valt');
  });
});
