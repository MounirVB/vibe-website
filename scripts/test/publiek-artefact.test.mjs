/* ============================================================================
   BUNDEL — DE PUBLICATIEPOORT (§63-klasse PUBLICATIEPOORTEN)
   ----------------------------------------------------------------------------
   WAAROM DEZE BUNDEL BESTAAT.
   `scripts/publiek-artefact.mjs` is de poort die bepaalt wat de website
   serveert, en hij heeft acht controles. Tot 5 december 2026 had hij geen
   eigen bundel: zijn uitkomst werd in de oplevering gemeten (meting
   `publiek-artefact`) en zijdelings in `scripts/release/test/beheerpoort.test.mjs`,
   die hem als subproces om zijn eigen lijst vraagt. Daarmee was de §63-klasse
   PUBLICATIEPOORTEN ongedekt: er was geen bundel die een mutatie IN die poort
   kon vangen.

   DE POORT IS NIET TE IMPORTEREN, en dat is geen slordigheid van die module:
   zij draait haar controle op het hoogste niveau en roept `process.exit` aan.
   Een import zou deze bundel beëindigen. Daarom wordt zij als SUBPROCES
   aangeroepen, in precies de drie vormen die zij zelf aanbiedt: de kale poort,
   `--lijst` en `--railpack`.

   DE TWEE LIJSTEN WORDEN COMMENTAARVRIJ GELEZEN, met de lezer die daar al voor
   bestaat (`allowlistLijsten` uit `scripts/release/beheerpoort.mjs`). In
   `publiek-artefact.mjs` staat de naam `beheer` vijf keer in een toelichting en
   één keer als werkelijke lijstpost; een controle die de bron als platte tekst
   leest, meet daar zijn eigen beschrijving. Een tweede eigen parser zou
   bovendien een tweede waarheid opleveren.

   WAT HIER MET OPZET NIET STAAT: een getal. De poort meldt vandaag 866 publieke
   en 1.963 interne bestanden, maar deze bundel draait ook in de wegwerpkopie van
   `scripts/mutatieproef.mjs`, en daar staan de 336 afbeeldingen niet. Een
   vastgepind aantal zou dus de omgeving meten in plaats van de koppeling.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

import { allowlistLijsten, getrackteBestanden } from '../release/beheerpoort.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const POORT = join(WORTEL, 'scripts', 'publiek-artefact.mjs');

/** De poort als subproces, met haar eigen vlaggen. */
function draai(...vlaggen) {
  const r = spawnSync(process.execPath, [POORT, ...vlaggen], {
    cwd: WORTEL, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 120000,
  });
  assert.notEqual(r.status, null,
    `de poort gaf geen exitcode (signaal ${r.signal}); dan is er niets gemeten`);
  return r;
}

let publiekKas = null;
/** De publieke set zoals de poort haar zelf noemt. Eén keer opvragen. */
function publiekeSet() {
  if (!publiekKas) {
    const r = draai('--lijst');
    assert.equal(r.status, 0, `--lijst faalde: ${(r.stderr || r.stdout).split('\n').slice(0, 3).join(' ')}`);
    publiekKas = r.stdout.split('\n').map((s) => s.trim()).filter(Boolean);
  }
  return publiekKas;
}

const lijsten = allowlistLijsten({ wortel: WORTEL });

/* ---------------------------------------------------------------------------
   1 · DE POORT ZELF
   ------------------------------------------------------------------------- */

test('de poort staat op PASS over de gevolgde boom', () => {
  /* De acht controles in één meting. Dit is de enige toets hier die de HELE
     poort draait; de drie hieronder meten elk één eigenschap, zodat een rode
     uitslag ook zegt WELKE. */
  const r = draai();
  assert.equal(r.status, 0,
    `de publicatiepoort is rood:\n${r.stdout.split('\n').filter((l) => /FAIL|VERBODEN|ONGEDEKT|SYMLINK|VERDACHT|ONTBREEKT/.test(l)).join('\n')}`);
  assert.match(r.stdout, /EINDOORDEEL PUBLIEK ARTEFACT = PASS/);
});

/* ---------------------------------------------------------------------------
   2 · DE ALLOWLIST IS HET CONTRACT — BEIDE KANTEN
   ------------------------------------------------------------------------- */

test('geen enkel INTERN wortelpad komt in de publieke set', () => {
  assert.ok(Array.isArray(lijsten.intern) && lijsten.intern.length > 0,
    `INTERNE_WORTELPADEN is niet commentaarvrij uit de bron te lezen: ${lijsten.waarom}`);
  const publiek = publiekeSet();
  const lek = [];
  for (const p of lijsten.intern) {
    for (const q of publiek) {
      if (q === p || q.startsWith(`${p}/`)) lek.push(q);
    }
  }
  assert.deepEqual(lek.slice(0, 10), [],
    `${lek.length} intern pad(en) staan in de publieke set. De allowlist is het contract: wat `
    + 'hier doorlekt, geeft de statische host werkelijk uit.');
});

test('de publieke set draagt de pagina\'s en de huisstijllaag die een bezoeker nodig heeft', () => {
  /* DE ANDERE KANT VAN DEZELFDE KOPPELING, en zij is er niet voor de
     volledigheid. Een poort die ALLES intern verklaart, heeft nul lekken en is
     dus "groen" op de toets hierboven; het gevolg is een site die niets meer
     uitlevert. Beide armen moeten dus gemeten worden.

     Geen aantal, maar de bestanden die de poort zelf onmisbaar noemt plus de
     eis dat elke publieke map alles uitlevert wat de gevolgde boom eronder
     heeft. */
  const lijst = publiekeSet();
  const publiek = new Set(lijst);
  /* ══ DE MELDING MOET ZEGGEN WAT ER WÉL IN DE SET ZIT ══════════════════════
     Deze assertie zei alleen "'index.html' zit niet in de publieke set", en op
     8 december 2026 kostte dat een hele ronde. In CI op Linux was zij rood
     terwijl dezelfde toets in de werkboom, in de volle suite en in een verse
     kloon van dezelfde commit groen is — en in diezelfde CI-run gaf de POORT
     zelf PASS met 1.698 publieke bestanden. Twee uitspraken die niet samen
     kunnen, en geen enkel getal om ze te scheiden.

     IK HEB TOEN EEN VERKEERDE VERKLARING OPGESCHREVEN, en die hoort hier te
     staan: ik schreef het toe aan parallellisme, want `scripts/toets.mjs`
     draait zijn bestanden parallel en waarschuwt daar zelf voor. Daarop is CI
     op `--serieel` gezet. De toets viel OPNIEUW, serieel. De verklaring was
     dus fout, en nu is er een meting in plaats van een vermoeden.

     Wat de melding nu draagt: de grootte van de set, of het bestand op schijf
     bestaat, of git het volgt, en de eerste paar wortelbestanden die er WEL in
     zitten. Daarmee is in één CI-regel te zien of de lijst leeg is, afgekapt,
     of gewoon anders. */
  const diagnose = (moet) => {
    const wortelbestanden = lijst.filter((p) => !p.includes('/'));
    return [
      `'${moet}' zit niet in de publieke set.`,
      `set: ${lijst.length} bestand(en), waarvan ${wortelbestanden.length} in de wortel.`,
      `op schijf: ${existsSync(join(WORTEL, moet)) ? 'ja' : 'NEE'}.`,
      /* MET EEN OBJECT, EN DAT IS GEEN SMAAK. `getrackteBestanden` heeft de
         vorm ({ wortel, pad }) en kreeg hier de wortel als STRING mee. Dan is
         `pad` undefined, gaat er een onzinnige pathspec naar
         `git ls-files -- <undefined>`, en komt er een LEGE lijst terug — dus
         zei deze regel "door git gevolgd: NEE" voor élk bestand, of het
         gevolgd werd of niet. Gemeten op 9 december 2026: de melding noemde
         index.html ongevolgd terwijl `git ls-files index.html` hem op HEAD, op
         main en op de releasetak wél teruggeeft. Een diagnose die altijd
         hetzelfde antwoord geeft, is geen diagnose. */
      `door git gevolgd: ${getrackteBestanden({ wortel: WORTEL, pad: moet }).includes(moet) ? 'ja' : 'NEE'}.`,
      `eerste wortelbestanden in de set: ${wortelbestanden.slice(0, 8).join(', ') || '(geen)'}.`,
      `laatste regel van de set: ${JSON.stringify(lijst[lijst.length - 1] ?? null)}.`,
    ].join('\n        ');
  };
  for (const moet of ['index.html', '404.html', 'robots.txt', 'vibe/vibe.css', 'vibe/chrome.js']) {
    assert.ok(publiek.has(moet), diagnose(moet));
  }
  assert.ok(Array.isArray(lijsten.publiek) && lijsten.publiek.length > 0,
    `PUBLIEKE_MAPPEN is niet commentaarvrij uit de bron te lezen: ${lijsten.waarom}`);

  /* ─────────── DEZE CONTROLE PINDE EERST DE OMGEVING, EN DAT IS GEMETEN ──────
     Zij eiste dat elke publieke map die BESTAAT ook bestanden uitlevert. In de
     werkboom was dat groen; in de wegwerpkopie van `scripts/mutatieproef.mjs`
     bestaan `assets` en `img` als LEGE map — de kopie spiegelt de mappenvorm
     maar niet de 336 afbeeldingen — en viel zij om op de kopie in plaats van op
     de code. Precies de val die een bundel onbruikbaar maakt in een verse boom.

     De vraag is nu de KOPPELING: levert een map uit `PUBLIEKE_MAPPEN` ALLES uit
     wat de gevolgde boom eronder heeft. Een map met nul gevolgde bestanden
     geeft dan 0 = 0 en dat is een eerlijk antwoord, geen uitzondering. */
  const perMap = lijsten.publiek.map((m) => {
    let getrackt;
    try { getrackt = getrackteBestanden({ wortel: WORTEL, pad: m }); } catch { getrackt = []; }
    return { map: m, getrackt, uitgeleverd: getrackt.filter((q) => publiek.has(q)).length };
  });
  for (const r of perMap) {
    assert.equal(r.uitgeleverd, r.getrackt.length,
      `'${r.map}' staat in PUBLIEKE_MAPPEN, maar ${r.getrackt.length - r.uitgeleverd} van zijn `
      + `${r.getrackt.length} gevolgde bestanden komen niet in de publieke set`);
  }
  /* En er moet werkelijk iets te meten zijn: een boom waarin geen enkele
     publieke map gevolgd materiaal draagt, laat de lus hierboven leeg draaien. */
  const metInhoud = perMap.filter((r) => r.getrackt.length > 0);
  assert.ok(metInhoud.length >= 4,
    `slechts ${metInhoud.length} publieke map(pen) dragen gevolgd materiaal; dan meet deze toets niets`);
});

/* ---------------------------------------------------------------------------
   3 · DE EXCLUDELIJST IS HET MECHANISME
   ------------------------------------------------------------------------- */

test('elke interne MAP wordt met haar inhoud uitgesloten, niet alleen het pad', () => {
  /* HET MECHANISME ACHTER DE ALLOWLIST. Railpack sluit paden uit de
     bouwcontext uit. Sluit je `beheer` uit maar niet `beheer/**`, dan staat het
     pad in de lijst en worden de bestanden eronder alsnog geserveerd — en dan
     leest de lijst als bescherming die er niet is. Dat is dezelfde grond die
     `scripts/release/beheerpoort.mjs` bij de maprecursie noemt.

     Gemeten tegen BEIDE kanten: de lijst die de poort genereert (`--railpack`)
     en de lijst die werkelijk in `railpack.json` staat. Alleen de twee
     vergelijken zou een fout die in beide zit niet vinden. */
  const r = draai('--railpack');
  assert.equal(r.status, 0, `--railpack faalde: ${(r.stderr || r.stdout).split('\n')[0]}`);
  const gegenereerd = new Set(JSON.parse(r.stdout));

  const rpPad = join(WORTEL, 'railpack.json');
  assert.ok(existsSync(rpPad), 'railpack.json ontbreekt; dan is er geen mechanisme om te meten');
  const opSchijf = new Set(JSON.parse(readFileSync(rpPad, 'utf8')).exclude ?? []);

  const mappen = (lijsten.intern || []).filter((p) => {
    try { return statSync(join(WORTEL, p)).isDirectory(); } catch { return false; }
  });
  assert.ok(mappen.length >= 4, `slechts ${mappen.length} interne map(pen) gevonden; dan meet deze toets niets`);
  for (const m of mappen) {
    for (const [waar, lijst] of [['de gegenereerde lijst', gegenereerd], ['railpack.json', opSchijf]]) {
      assert.ok(lijst.has(m), `'${m}' staat niet in ${waar}`);
      assert.ok(lijst.has(`${m}/**`),
        `de maprecursie '${m}/**' staat niet in ${waar}; het pad is dan uitgesloten en de `
        + 'bestanden eronder worden geserveerd');
    }
  }
});
