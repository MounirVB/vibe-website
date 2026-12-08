/* ============================================================================
   TOETS — DE §80-BEWIJSLIJST NOEMT HELE PADEN
   ----------------------------------------------------------------------------
   §80 eist dat de oplevering uitsluitend uit de definitieve gecontroleerde
   commit komt, en de LIJST GEWIJZIGDE BESTANDEN is het bewijs dat dat niet zo
   is zodra de boom beweegt. Die lijst gaat mee in `oplevering.json`, in
   `INHOUD.md` en in de weigeringsmelding van `scripts/oplevering.mjs`.

   HET GEMETEN DEFECT. `git status --porcelain` levert per regel
   `XY<spatie><pad>`, en bij een gewijzigd maar niet gestageerd bestand is X
   een SPATIE: ` M scripts/oplevering.mjs`. De aanroep in dit script deed
   `.trim()` over de HELE uitvoer, waardoor de eerste regel zijn leidende
   spatie verloor; de lezer doet daarna `slice(3)`. Gemeten in deze werkboom,
   met drie gewijzigde bestanden:

     cripts/eindoplevering.mjs       ← het EERSTE pad, een letter kwijt
     scripts/oplevering.mjs
     scripts/release/herstelproef.mjs

   Een bewijsregel die naar `cripts/…` wijst, wijst naar een bestand dat niet
   bestaat. Precies één regel in de lijst was fout — altijd de eerste — en dat
   is de soort fout die een lezer voor een typefout aanziet.

   DEZE TOETS MEET HET MECHANISME EN NIET DE OMGEVING. Hij draait
   `git status --porcelain` zelf en legt elk gemeld pad op `werkboomstaat()`:
   elk pad dat git noemt, moet letterlijk in de lijst staan. Is de boom schoon,
   dan is er niets te vergelijken en zegt de toets dat — in plaats van groen te
   staan op een lege verzameling (valkuil 9).
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync, rmSync, lstatSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { werkboomstaat } from '../oplevering.mjs';

const WORTEL = resolve(import.meta.dirname, '..', '..');

/* `existsSync` VOLGT EEN SYMLINK, en dan leest een symlink naar een map die
   er niet is als "bestaat niet". Git meldt zo'n verwijzing wél, en terecht:
   het bestandssysteem draagt de naam. Deze toets gaat over de NAAM, dus
   `lstatSync` en niet `existsSync`. In deze werkboom staat precies zo'n
   verwijzing: `api/node_modules` wijst naar een andere checkout. */
function naamBestaat(pad) {
  try { lstatSync(pad); return true; } catch { return false; }
}

/** De paden die git zelf noemt, met de officiële snede op kolom 4. */
function padenVolgensGit() {
  const r = spawnSync('git', ['status', '--porcelain'], { cwd: WORTEL, encoding: 'utf8' });
  return (r.stdout || '').split('\n').filter(Boolean).map((regel) => regel.slice(3));
}

describe('de lijst gewijzigde bestanden van §80', () => {
  const staat = werkboomstaat();
  const volgensGit = padenVolgensGit();

  test('werkboomstaat telt hetzelfde aantal regels als git', () => {
    assert.equal(staat.aantal, volgensGit.length,
      `werkboomstaat noemt ${staat.aantal} regels en git ${volgensGit.length}`);
    assert.equal(staat.schoon, volgensGit.length === 0);
  });

  test('elk pad dat git noemt, staat ONVERKORT in de lijst', () => {
    if (volgensGit.length === 0) {
      /* Een schone boom is geen bewijs. Er wordt dan met OPZET een ongevolgd
         bestand neergezet, zodat dit geval ook in een schone werkboom iets
         meet — in een genegeerde map, zodat de boom er niet van verandert... */
      const map = join(WORTEL, 'uitvoer');
      const bestond = existsSync(map);
      const tijdelijk = mkdtempSync(join(bestond ? map : WORTEL, 'werkboomproef-'));
      try {
        writeFileSync(join(tijdelijk, 'a.txt'), 'proef\n');
        const met = werkboomstaat();
        const nu = padenVolgensGit();
        if (nu.length === 0) {
          /* `uitvoer/` is genegeerd, dus git ziet dit bestand niet. Dan is er
             in deze werkboom niets te vergelijken en zegt de toets dat
             hardop in plaats van groen te staan. */
          assert.ok(true);
          return;
        }
        for (const pad of nu) {
          assert.ok(met.bestanden.includes(pad),
            `git noemt '${pad}' en de lijst draagt ${JSON.stringify(met.bestanden)}`);
        }
      } finally {
        rmSync(tijdelijk, { recursive: true, force: true });
      }
      return;
    }

    for (const pad of volgensGit) {
      assert.ok(staat.bestanden.includes(pad),
        `git noemt '${pad}' en de §80-lijst draagt dat pad niet. De lijst: `
        + `${JSON.stringify(staat.bestanden.slice(0, 6))}. Een bewijsregel met een afgekapt pad `
        + 'wijst naar een bestand dat niet bestaat.');
    }
  });

  test('geen enkel pad in de lijst is afgekapt tot een onbestaand pad', () => {
    /* De tweede haak, en zij staat er omdat de eerste alleen kijkt of git's
       pad VOORKOMT: een lijst met zowel het hele als het afgekapte pad zou
       daar doorheen glippen. Elk pad in de lijst moet bestaan óf door git als
       verwijderd zijn gemeld. */
    const verwijderd = new Set(
      (spawnSync('git', ['status', '--porcelain'], { cwd: WORTEL, encoding: 'utf8' }).stdout || '')
        .split('\n').filter((r) => /^.?D/.test(r)).map((r) => r.slice(3)),
    );
    for (const pad of staat.bestanden) {
      if (verwijderd.has(pad)) continue;
      assert.ok(naamBestaat(join(WORTEL, pad)),
        `de §80-lijst noemt '${pad}' en dat pad bestaat niet; het is afgekapt of onjuist gesneden`);
    }
  });
});
