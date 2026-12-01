/* ============================================================================
   TOETS — DE NAAD NAAR DE ENGINE, GELEGD EN GEMETEN
   ----------------------------------------------------------------------------
   Deze laag lag een ronde lang KLAAR en was door NIETS aangesloten. Gemeten op
   1 december 2026: negen modules, 136 toetsen, en geen enkel bestand buiten
   deze map dat er een import op deed. `data/gebiedsprofielen/` bestond niet.

   Wat de naad oplevert, gemeten over Groningen (119.223 panden):

     zonder profiel   218 s en 8 verzoeken voor de telling
     met profiel      719 ms, status GEMETEN, 119.223 panden

   De GRENSSTAP blijft staan, en dat is geen nalatigheid. `module-gebied.mjs`
   zet CBS Gebiedsindelingen in zijn bronnenlijst via `feiten.gebiedsgrens`, en
   die collectie staat onder CC BY 4.0 — naamsvermelding is daar een voorwaarde
   en geen opmaak. Een profiel draagt die grens niet; wie de stap overslaat en
   het feit alsnog vult, verzint een bron.

   DEZE TOETSEN RAKEN GEEN NETWERK. Zij meten de opzoekweg (code → entiteit →
   profiel → feit) met een profiel in een tijdelijke map, en de TEKST van de
   engine voor de plek van het inhaakpunt.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

import { maakGebied } from '../../gebieden/entiteiten.mjs';
import { maakGebiedsprofiel, voorRapportage } from '../profiel.mjs';
import { bewaar, lees, padVan, WORTEL } from '../opslag.mjs';
import { naarStatcode } from '../../gebieden/stelsels.mjs';

const REPOWORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const engineTekst = () => readFileSync(join(REPOWORTEL, 'scripts', 'rapport', 'engine.mjs'), 'utf8');

/** Een profiel met één gevuld veld, genoeg om bewaard te mogen worden. */
function proefprofiel(code = 'GM0202', naam = 'Arnhem') {
  const ent = maakGebied({ soort: 'gemeente', identificatie: code, naam, jaargang: 2026 });
  assert.ok(ent.ok, ent.waarom);
  const uit = maakGebiedsprofiel({
    gebied: ent.gebied,
    metingen: {
      panden_totaal: {
        waarde: 93277, route: 'bag_wfs_telling',
        methode: 'fes:Intersects op bag:pand, geteld met resultType=hits',
        peildatum: '2026-11-30',
      },
    },
  });
  assert.ok(uit.ok, uit.waarom);
  return { ent, profiel: uit.profiel };
}

describe('de opzoekweg: code → entiteit → profiel → feit', () => {
  test('de vier stappen leveren een feit met de telling erin', () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-profielnaad-'));
    try {
      const { ent, profiel } = proefprofiel();
      const b = bewaar(profiel, { wortel: map });
      assert.ok(b.ok, b.waarom);

      /* Stap 1 · de engine heeft een KALE code ('0202') en zet die om. */
      const vertaald = naarStatcode('0202', { soort: 'gemeente' });
      assert.ok(vertaald.ok, vertaald.waarom);
      assert.equal(vertaald.statcode, 'GM0202');

      /* Stap 2 · de entiteit, met jaargang — de profielen heten GM0202@2026. */
      const e2 = maakGebied({
        soort: 'gemeente', identificatie: vertaald.statcode, naam: 'Arnhem', jaargang: 2026,
      });
      assert.ok(e2.ok, e2.waarom);

      /* Stap 3 · lezen. Synchroon, geen netwerk. */
      const uit = lees(e2.gebied, { wortel: map });
      assert.ok(uit.ok, uit.waarom);

      /* Stap 4 · het feit. */
      const feit = voorRapportage(uit.profiel);
      assert.equal(feit.status, 'GEMETEN');
      assert.equal(feit.waarde.panden_totaal, 93277);
      assert.ok(feit.bron, 'een feit zonder bron komt niet langs de licentiepoort');
      assert.equal(ent.gebied.identificatie, 'GM0202');
    } finally {
      rmSync(map, { recursive: true, force: true });
    }
  });

  test('een KALE code zonder GM-prefix vindt niets — dat is de val uit de engine', () => {
    /* `padVan()` maakt van elke identificatie een bestandsnaam. '0202' geeft
       dus `0202@2026.json` en niet `GM0202@2026.json`. De engine zet de code
       daarom eerst om met `naarStatcode()`; zou die stap wegvallen, dan vindt
       hij stil niets en neemt de duurdere weg. */
    const map = mkdtempSync(join(tmpdir(), 'vibe-profielnaad-'));
    try {
      const { profiel } = proefprofiel();
      bewaar(profiel, { wortel: map });

      const kaal = maakGebied({ soort: 'gemeente', identificatie: '0202', naam: 'Arnhem', jaargang: 2026 });
      if (kaal.ok) {
        const uit = lees(kaal.gebied, { wortel: map });
        assert.equal(uit.ok, false, 'een kale code hoort geen profiel te vinden');
        assert.ok(uit.ontbreekt, 'en de reden hoort te zijn dat het bestand er niet is');
      }
    } finally {
      rmSync(map, { recursive: true, force: true });
    }
  });

  test('en de jaargang hoort in de bestandsnaam — zonder jaargang een ander pad', () => {
    const metJaar = padVan({ soort: 'gemeente', identificatie: 'GM0202', jaargang: 2026 });
    const zonder = padVan({ soort: 'gemeente', identificatie: 'GM0202' });
    assert.ok(metJaar.ok && zonder.ok);
    assert.notEqual(metJaar.pad, zonder.pad,
      'de jaargang hoort het pad te veranderen; anders leest een rapportage van 2027 het profiel van 2026');
    assert.match(metJaar.pad, /GM0202@2026\.json$/);
  });
});

describe('het pad wordt tegen de REPOWORTEL opgelost', () => {
  test('een relatieve wortel werkt ook buiten de repowortel als werkdirectory', () => {
    /* GEMETEN VAL. `WORTEL` is met opzet een relatieve literaal — zie de naad
       naar scripts/sync/codelezer.mjs in de kop van opslag.mjs, die de
       datasets uit padliteralen afleidt. Maar een relatief pad wordt opgelost
       tegen de WERKDIRECTORY, en de rapportageketen draait niet altijd vanuit
       de repowortel. Gemeten vóór de reparatie: vanuit /tmp vond `lees()`
       niets, met de melding "er ligt geen vooraf berekend profiel" — een
       correcte zin over een verkeerde map. De engine nam dan stil de duurdere
       weg, en géén profiel is een geldige uitkomst, dus er werd niets rood. */
    const p = padVan({ soort: 'gemeente', identificatie: 'GM0202', jaargang: 2026 });
    assert.ok(p.ok);
    assert.ok(p.pad.startsWith('/'), `het pad hoort absoluut te zijn, kreeg "${p.pad}"`);
    assert.ok(p.pad.includes('data/gebiedsprofielen'),
      'en het hoort nog steeds in data/gebiedsprofielen te liggen');
  });

  test('de literaal WORTEL blijft relatief, want de codelezer leest hem', () => {
    /* Zou iemand de literaal vervangen door een samengesteld absoluut pad,
       dan verdwijnt `data/gebiedsprofielen` uit de afhankelijkheidsgraaf.
       Gemeten: `datamappen()` in codelezer.mjs vindt hem via de literaal —
       `datapaden()` niet, want dit is een MAP zonder extensie. */
    assert.equal(WORTEL, 'data/gebiedsprofielen');
    const bron = readFileSync(join(REPOWORTEL, 'scripts', 'rapport', 'gebiedsprofielen', 'opslag.mjs'), 'utf8');
    assert.match(bron, /export const WORTEL = 'data\/gebiedsprofielen';/,
      'de literaal hoort onveranderd in de code te staan');
  });

  test('en de codelezer vindt die map werkelijk', async () => {
    const { datamappen, scanBestand } = await import('../../../sync/codelezer.mjs');
    const bron = readFileSync(join(REPOWORTEL, 'scripts', 'rapport', 'gebiedsprofielen', 'opslag.mjs'), 'utf8');
    const mappen = datamappen(scanBestand(bron).code, (p) => existsSync(join(REPOWORTEL, p)));
    assert.ok(mappen.includes('data/gebiedsprofielen'),
      `de codelezer ziet de map niet; gevonden: ${mappen.join(', ') || '(niets)'}`);
  });
});

describe('de engine haakt op de juiste plek in', () => {
  test('het profiel wordt gelezen NA de grensstap en de telling blijft de terugval', () => {
    const txt = engineTekst();
    const iGrens = txt.indexOf('const grens = await cbsGebied(');
    const iProfiel = txt.indexOf('leesProfiel(ent.gebied)');
    const iTelling = txt.indexOf('await vulGebiedsaggregatie(feiten, { polygoon })');

    assert.ok(iGrens > -1, 'de grensstap hoort er te zijn');
    assert.ok(iProfiel > -1,
      'de engine leest geen profiel; dan is deze hele laag opnieuw niet aangesloten');
    assert.ok(iTelling > -1, 'de telling hoort als terugval te blijven bestaan');

    assert.ok(iProfiel > iGrens,
      'het profiel wordt vóór de grensstap gelezen; dan mist de gebiedsmodule haar grensbron, '
      + 'en CBS Gebiedsindelingen staat onder CC BY 4.0');
    assert.ok(iTelling > iProfiel,
      'de telling staat vóór het profiel; dan wordt er alsnog geteld en levert de naad niets op');
  });

  test('de engine importeert de drie synchrone functies en geen netwerkfunctie', () => {
    const txt = engineTekst();
    assert.match(txt, /import \{ maakGebied \} from '\.\/gebieden\/entiteiten\.mjs';/);
    assert.match(txt, /import \{ lees as leesProfiel \} from '\.\/gebiedsprofielen\/opslag\.mjs';/);
    assert.match(txt, /import \{ voorRapportage \} from '\.\/gebiedsprofielen\/profiel\.mjs';/);

    /* NIETS UIT bouw.mjs. Dat is de enige laag die het netwerk raakt, en die
       hoort in de profielbouw en niet in een rapportage. Gemeten kosten van de
       pandroute: 95 verzoeken en 59.603.364 B. */
    assert.ok(!/gebiedsprofielen\/bouw\.mjs/.test(txt),
      'de engine importeert de bouwlaag; die raakt het netwerk en hoort niet in de rapportageketen');
    assert.ok(!/gebiedsprofielen\/meet\.mjs/.test(txt),
      'de engine importeert het meetharnas; dat is een uitgave-run en geen rapportagepad');
  });

  test('zonder profiel blijft de bestaande weg ongewijzigd', () => {
    /* De terugval staat in een `else`. Zou hij in een `if (!uit.ok)` zonder
       else staan, dan zou een geslaagd profiel de telling er ALSNOG bij
       krijgen en kost de naad 8 verzoeken extra in plaats van minder. */
    const txt = engineTekst();
    const i = txt.indexOf('if (uitProfiel.ok)');
    assert.ok(i > -1, 'de keuze tussen profiel en telling hoort expliciet te zijn');
    const blok = txt.slice(i, i + 400);
    assert.match(blok, /\}\s*else\s*\{/,
      'de telling hoort in een else te staan, niet naast het profiel');
  });
});
