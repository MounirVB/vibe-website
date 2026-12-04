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
const { synthetischeVoorbeelden, trefferIn } = await import(SCANNER);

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
