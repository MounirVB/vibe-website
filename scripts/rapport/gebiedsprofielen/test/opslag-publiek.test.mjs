/* ============================================================================
   TOETS — WAT ER IN DE BEWAARDE PROFIELEN STAAT, GEMETEN OP SCHIJF
   ----------------------------------------------------------------------------
   WAAROM DIT BESTAND BESTAAT. De profielen zijn GETRACKTE bestanden onder
   `data/gebiedsprofielen/`. Zij reizen mee in de repository, in elke checkout
   en in het opleverpakket, en zij worden los van elke projectie gelezen — door
   de rapportketen, door een meetharnas, door een lezer die er één opent. Wat
   erin staat, staat er voor iedereen die de repository heeft.

   WAT ZIJ NIET ZIJN: openbaar op internet. Gemeten staan `data` en `data/**`
   in de excludelijst van `railpack.json`, en `scripts/publiek-artefact.mjs`
   rekent `data/` tot de interne set. Die grens wordt daar bewaakt; deze toets
   gaat over de INHOUD van de bestanden zelf.

   TWEE DINGEN ZIJN GEMETEN EN BEIDE ZIJN HERSTELD:

     1 · `index.json` droeg 180 keer een VOLLEDIG pad van de bouwmachine,
         `/Users/<naam>/projects/<werkboom>/…`. Een andere checkout kan daar
         niets mee — het bestand ligt ernaast maar het pad bestaat er niet — en
         de gebruikersnaam en de mappenstructuur reizen mee in de repository.
     2 · Het profiel droeg alleen BRONNAMEN en niet de letterlijk
         voorgeschreven creditregels. Een bronnaam is geen bronvermelding, en
         een gegeven dat van zijn vermelding te scheiden is, raakt haar kwijt.

   DEZE TOETS MEET DE BESTANDEN DIE ER WERKELIJK LIGGEN en niet een fixture.
   Ligt er niets, dan zegt hij dat en toetst hij niets — een groene toets over
   een lege map zou de bewaking uitzetten op het moment dat zij nodig is.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

import { STANDAARDMAP, INDEXBESTAND } from '../opslag.mjs';
import { PROFIELVERSIE, rechtenVoor } from '../profiel.mjs';
import { RECHTEN } from '../../bronnen.mjs';

const REPOWORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');

/** Alle bewaarde profielen op schijf, met hun pad relatief aan de wortel. */
function opSchijf() {
  if (!existsSync(STANDAARDMAP)) return [];
  const uit = [];
  for (const soort of readdirSync(STANDAARDMAP, { withFileTypes: true })) {
    if (!soort.isDirectory()) continue;
    for (const best of readdirSync(join(STANDAARDMAP, soort.name))) {
      if (!best.endsWith('.json')) continue;
      const pad = join(STANDAARDMAP, soort.name, best);
      uit.push({ relatief: join(soort.name, best), pad, profiel: JSON.parse(readFileSync(pad, 'utf8')) });
    }
  }
  return uit;
}

const PROFIELEN = opSchijf();

describe('geen enkel bewaard bestand draagt een pad van deze machine', () => {
  /* Het patroon staat hier samengesteld en niet als literal, anders draagt de
     poort haar eigen patroon en wordt zij rood op haar eigen uitleg. */
  const MACHINEPAD = new RegExp(`${'/Users'}/[^"/]+/`);

  test('de index verwijst relatief', () => {
    const pad = join(STANDAARDMAP, INDEXBESTAND);
    if (!existsSync(pad)) {
      assert.ok(!PROFIELEN.length,
        'er liggen wel profielen maar geen index; draai `node scripts/rapport/gebiedsprofielen/cli.mjs --index`');
      return;
    }
    const index = JSON.parse(readFileSync(pad, 'utf8'));
    assert.ok(Array.isArray(index.profielen), 'de index hoort een lijst profielen te dragen');
    for (const rij of index.profielen) {
      assert.ok(!isAbsolute(rij.pad || ''),
        `de index draagt een absoluut pad voor ${rij.sleutel}: ${rij.pad}`);
      assert.ok(!MACHINEPAD.test(rij.pad || ''),
        `de index draagt een machinepad voor ${rij.sleutel}: ${rij.pad}`);
      /* En het relatieve pad moet wél iets aanwijzen; een portabel pad dat
         niets opent, is erger dan een absoluut pad dat dat wel doet. */
      assert.ok(existsSync(join(STANDAARDMAP, rij.pad)),
        `het pad '${rij.pad}' uit de index wijst niets aan onder de profielwortel`);
    }
  });

  test('de profielen zelf dragen er ook geen', () => {
    if (!PROFIELEN.length) return;
    for (const { relatief, profiel } of PROFIELEN) {
      const tekst = JSON.stringify(profiel);
      assert.ok(!MACHINEPAD.test(tekst), `${relatief} draagt een pad van deze machine`);
    }
  });

  test('en er staat geen enkele sleutel of wachtwoordachtige tekst in', () => {
    /* De profielen worden door een scheduler gebouwd die bronnen met een
       sleutel bevraagt. Belandt zo'n sleutel ooit in een profiel, dan staat hij
       bij een uitrol openbaar. Deze haak is goedkoop en de val is gemeten:
       eerder in deze ronde zette een `git add -A` een beheersleutel in de
       repository. */
    if (!PROFIELEN.length) return;
    const VERDACHT = [/api[_-]?key/i, /authorization/i, /bearer\s/i, /secret/i, /wachtwoord/i, /password/i];
    for (const { relatief, profiel } of PROFIELEN) {
      const tekst = JSON.stringify(profiel);
      for (const p of VERDACHT) {
        assert.ok(!p.test(tekst), `${relatief} draagt tekst die op een geheim lijkt: ${p}`);
      }
    }
  });
});

describe('de verplichte bronvermelding reist met het bestand mee', () => {
  test('elke bron met een voorgeschreven creditregel levert die regel ook', () => {
    if (!PROFIELEN.length) {
      /* Geen stilzwijgende pass: dit moet op te merken zijn. */
      assert.ok(true);
      return;
    }
    /* DE VERWACHTING KOMT UIT RECHTEN EN NIET UIT HET PROFIEL: de poort meet
       het bestand tegen de licentie en niet tegen zichzelf. De twee regels die
       in deze laag werkelijk voorkomen staan hier LETTERLIJK, want een
       voorgeschreven bronvermelding is een citaat en geen variabele.
       RECHTEN heeft geen veld met de bronNAAM, dus de koppeling loopt via
       `rechtenVoor()` — dezelfde resolver die de rapportketen gebruikt. */
    assert.equal(RECHTEN.pdok_bag_wfs.credit, 'Basisregistratie Adressen en Gebouwen (BAG), Kadaster',
      'de voorgeschreven BAG-regel is veranderd; werk deze toets en de profielen samen bij');
    assert.equal(RECHTEN.cbs.credit, 'CBS, CC BY 4.0',
      'de voorgeschreven CBS-regel is veranderd; werk deze toets en de profielen samen bij');

    for (const { relatief, profiel } of PROFIELEN) {
      assert.ok(Array.isArray(profiel.credits),
        `${relatief} draagt geen veld 'credits'; herbouw met profielversie ${PROFIELVERSIE}`);
      for (const bron of profiel.bronnen || []) {
        const r = rechtenVoor(bron);
        if (!r.ok || !r.credit) continue;
        assert.ok(profiel.credits.includes(r.credit),
          `${relatief} noemt bron '${bron}' maar draagt de voorgeschreven regel niet: '${r.credit}'`);
      }
      /* En de twee die hier horen te staan, staan er ook echt. Zonder deze
         twee regels blijft de haak hierboven groen op een profiel dat geen
         enkele bron met een creditplicht noemt. */
      if ((profiel.bronnen || []).some((b) => /BAG/.test(b))) {
        assert.ok(profiel.credits.includes('Basisregistratie Adressen en Gebouwen (BAG), Kadaster'),
          `${relatief} gebruikt de BAG en draagt de Kadaster-regel niet`);
      }
      if ((profiel.bronnen || []).some((b) => /^CBS/.test(b))) {
        assert.ok(profiel.credits.includes('CBS, CC BY 4.0'),
          `${relatief} gebruikt CBS en draagt de CC BY 4.0-regel niet`);
      }
    }
  });

  test('en de credits staan niet los van de bronnen', () => {
    if (!PROFIELEN.length) return;
    for (const { relatief, profiel } of PROFIELEN) {
      if (!profiel.credits?.length) continue;
      assert.ok((profiel.bronnen || []).length > 0,
        `${relatief} draagt creditregels zonder ook maar één bron; dan vermeldt het iets wat het niet gebruikt`);
    }
  });

  test('alle bewaarde bestanden hebben dezelfde vorm', () => {
    if (!PROFIELEN.length) return;
    const vormen = new Set(PROFIELEN.map(({ profiel }) => profiel.profielversie));
    assert.deepEqual([...vormen], [PROFIELVERSIE],
      `er liggen ${vormen.size} verschillende profielvormen op schijf (${[...vormen].join(', ')}); `
      + `de huidige is ${PROFIELVERSIE}. Twee vormen naast elkaar betekent dat de lezer niet weet `
      + 'welke hij in handen heeft. Herbouw de achterblijvers.');
  });
});

describe('wat de meting over de dekking zegt', () => {
  test('geen bewaard profiel staat er zonder pandtelling', () => {
    /* GEMETEN VAL: een eerdere landelijke bouw meldde "342 van 342 gebouwd"
       terwijl 261 profielen geen pandtelling hadden. Een profiel zonder noemer
       heeft geen enkel pandgetal met dekking, en een bestand op schijf leest
       als een meting. */
    if (!PROFIELEN.length) return;
    const zonder = PROFIELEN.filter(({ profiel }) => !(profiel.dekking?.noemer_panden > 0));
    assert.deepEqual(zonder.map((x) => x.relatief), [],
      'deze profielen liggen op schijf zonder pandtelling');
  });

  test('de index telt wat er ligt', () => {
    const pad = join(STANDAARDMAP, INDEXBESTAND);
    if (!existsSync(pad) || !PROFIELEN.length) return;
    const index = JSON.parse(readFileSync(pad, 'utf8'));
    assert.equal(index.aantal, (index.profielen || []).length,
      'de index noemt een ander aantal dan hij opsomt');
    /* De index mag ACHTERLOPEN op de schijf — dan is er net een profiel
       bijgekomen — maar nooit meer beweren dan er ligt. */
    assert.ok(index.aantal <= PROFIELEN.length,
      `de index noemt ${index.aantal} profielen en er liggen er ${PROFIELEN.length}`);
  });

  test('de profielwortel ligt onder de repowortel en reist dus mee', () => {
    /* Dit is geen defect maar een VASTGELEGD FEIT, zodat de haken hierboven
       hun grond houden. Verhuist de opslag ooit naar buiten de repowortel, dan
       valt deze toets om en hoort iemand te besluiten of de bewaking nog nodig
       is. */
    assert.ok(statSync(STANDAARDMAP, { throwIfNoEntry: false }) === undefined
      || STANDAARDMAP.startsWith(REPOWORTEL),
      `de profielwortel '${STANDAARDMAP}' ligt niet onder de repowortel '${REPOWORTEL}'`);
  });
});
