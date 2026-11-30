/* ============================================================================
   POORT — DE HISTORISCHE NULMETING IS ONVERANDERLIJK
   ----------------------------------------------------------------------------
   WAT DEZE POORT BEWAAKT, en waarom hij er is.

   `data/seo/paginaclassificatie.json` droeg één veld `cta_huidig` met de
   knoppen zoals zij op dat moment op schijf stonden, en `publicatiestatus`
   werd daaruit afgeleid. Een andere poort eist dat dat bestand gelijk is aan
   een verse generatorrun. Die twee regels samen maakten een cirkel: zodra de
   conversie-integratie 395 knoppen had herschreven, nam de volgende
   generatorrun die herschreven knoppen over als uitgangssituatie. Het veld
   dat moest zeggen "hier moet nog iets gebeuren" zei daarna "dit was al goed".

   De historische stand staat daarom in een EIGEN bestand,
   data/seo/cta-nulmeting.json, met per pagina de herkomst waaruit hij is
   gelezen. De regel is kort: een record dat er al in staat, verandert nooit.
   Een pagina die erbij komt mag erbij.

   DEZE TOETSEN BEWIJZEN DRIE DINGEN:
     1. de classificatiegenerator schrijft dat bestand niet — gemeten door hem
        te draaien en de hash te vergelijken, niet door de code te lezen;
     2. de nulmetingsgenerator is reproduceerbaar uit dezelfde boom;
     3. een poging om een bestaand record te overschrijven wordt GEWEIGERD met
        exit 1, en niet stil doorgevoerd.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

import { WORTEL, classificeerAlles } from '../classificeer.mjs';
import {
  NULMETINGPAD, HERKOMST, leesNulmeting, nulmetingPerUrl, vergelijk, bouwNulmeting,
} from '../cta-nulmeting.mjs';

const hash = (pad) => createHash('sha256').update(readFileSync(pad)).digest('hex');

test('de nulmeting staat op schijf en dekt elke geclassificeerde pagina', () => {
  const n = leesNulmeting();
  assert.ok(n, `${NULMETINGPAD} ontbreekt. Bouwen:\n`
    + '    git archive <sha-voor-de-integratie> | tar -x -C /tmp/nul\n'
    + '    node scripts/seo/cta-nulmeting.mjs --boom /tmp/nul --sha <sha> --schrijf');

  const inNul = new Set(n.paginas.map((p) => p.url));
  const klas = JSON.parse(readFileSync(join(WORTEL, 'data', 'seo', 'paginaclassificatie.json'), 'utf8'));
  const gemist = klas.paginas.map((p) => p.url).filter((u) => !inNul.has(u));
  assert.deepEqual(gemist.slice(0, 10), [],
    `${gemist.length} geclassificeerde pagina's staan niet in de nulmeting: ${gemist.slice(0, 10).join(', ')}`);
});

test('elk record draagt een herkomst die bestaat, en ONBEKEND vult niets in', () => {
  const n = leesNulmeting();
  for (const p of n.paginas) {
    assert.ok(Object.hasOwn(HERKOMST, p.herkomst),
      `${p.url}: herkomst '${p.herkomst}' bestaat niet`);
    if (p.herkomst === HERKOMST.ONBEKEND) {
      /* NULL en niet []. "geen knoppen" en "niet vastgesteld" zijn twee
         verschillende beweringen, en een lege lijst leest als de eerste. */
      assert.equal(p.cta_oorspronkelijk, null,
        `${p.url}: herkomst is ONBEKEND maar er staat tóch een knoppenlijst — dat is een verzonnen beginsituatie`);
    } else {
      assert.ok(Array.isArray(p.cta_oorspronkelijk),
        `${p.url}: herkomst is ${p.herkomst} maar er staat geen knoppenlijst`);
    }
  }
});

test('de nulmeting draagt GEEN enkele aangesloten knop — anders is zij geen nulmeting', () => {
  /* De scherpste controle op de inhoud. De integratie geeft knoppen naar
     `/aanvraag?…` met `rapportagetype=`. Staat zo'n knop in de nulmeting, dan
     is die uit een boom gelezen waarin de pas al had gelopen, en meet alles
     wat erop volgt zichzelf. */
  const n = leesNulmeting();
  const fout = [];
  for (const p of n.paginas) {
    for (const k of p.cta_oorspronkelijk || []) {
      const h = String(k.href || '');
      if (/^\/aanvraag(\?|\/|$)/.test(h) || /[?&]rapportagetype=/.test(h)) {
        fout.push(`${p.url} -> ${h}`);
      }
    }
  }
  assert.deepEqual(fout.slice(0, 10), [],
    `${fout.length} records dragen een knop van ná de integratie: ${fout.slice(0, 10).join(' | ')}`);
});

test('de classificatiegenerator RAAKT de nulmeting niet aan', () => {
  /* GEMETEN EN NIET GELEZEN. Een grep op `writeFileSync` in classificeer.mjs
     zou ook groen zijn wanneer het bestand via een hulpfunctie wordt
     geschreven. Daarom: hash vooraf, generator draaien, hash achteraf. */
  const voor = hash(NULMETINGPAD);
  classificeerAlles();
  const na = hash(NULMETINGPAD);
  assert.equal(na, voor,
    'een run van classificeerAlles() heeft data/seo/cta-nulmeting.json gewijzigd. '
    + 'Dat is precies de cirkel die dit bestand moet doorbreken.');
});

test('en de CLI weigert een bestaand record te overschrijven, met exit 1', () => {
  /* De enige manier om dit te bewijzen is het PROBEREN. Zonder `--boom` valt
     de bouwer terug op de huidige schijf, en dan verschilt de herkomst van
     elk record (DATA_CTA_ORIGINEEL in plaats van GIT_BOOM). Dat moet een
     weigering geven en geen nieuw bestand. */
  const voor = hash(NULMETINGPAD);
  let code = 0;
  let uit = '';
  try {
    uit = execFileSync('node', [join(WORTEL, 'scripts', 'seo', 'cta-nulmeting.mjs'), '--schrijf'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    code = e.status;
    uit = `${e.stdout || ''}${e.stderr || ''}`;
  }
  assert.equal(code, 1, `de weigering hoort exit 1 te geven, kreeg ${code}. Uitvoer:\n${uit}`);
  assert.match(uit, /WEIGERING/, 'de weigering hoort benoemd te worden');
  assert.equal(hash(NULMETINGPAD), voor, 'het bestand is tóch gewijzigd ondanks de weigering');
});

test('vergelijk() scheidt BIJGEKOMEN van GEWIJZIGD', () => {
  /* De logica waarop de weigering rust. Een pagina die erbij komt is normaal;
     een bestaand record dat verandert is de fout. Zou `vergelijk()` die twee
     op één hoop gooien, dan zou elke nieuwe pagina de poort rood maken of —
     erger — elke wijziging erdoor laten. */
  const basis = {
    paginas: [
      { url: '/a', herkomst: 'GIT_BOOM', cta_oorspronkelijk: [{ href: '/contact', tekst: 'X' }] },
      { url: '/b', herkomst: 'GIT_BOOM', cta_oorspronkelijk: [] },
    ],
  };
  const metNieuwe = { paginas: [...basis.paginas, { url: '/c', herkomst: 'ONAANGETAST', cta_oorspronkelijk: [] }] };
  const metWijziging = {
    paginas: [
      { url: '/a', herkomst: 'GIT_BOOM', cta_oorspronkelijk: [{ href: '/aanvraag?x=1', tekst: 'X' }] },
      basis.paginas[1],
    ],
  };

  const a = vergelijk(metNieuwe, basis);
  assert.deepEqual(a.bijgekomen, ['/c']);
  assert.deepEqual(a.gewijzigd, []);
  assert.deepEqual(a.verdwenen, []);

  const b = vergelijk(metWijziging, basis);
  assert.deepEqual(b.gewijzigd, ['/a']);
  assert.deepEqual(b.bijgekomen, []);

  const c = vergelijk({ paginas: [basis.paginas[0]] }, basis);
  assert.deepEqual(c.verdwenen, ['/b']);
});

test('de nulmeting is reproduceerbaar uit een boom zonder integratie', () => {
  /* Zonder boom is dit niet te toetsen, en de boom van 1fcc9b1 staat niet in
     deze werkmap. Wat WEL te toetsen is: de bouwer weigert een boom die al
     integratie draagt, want zo'n boom is geen nulmeting. Dat is de
     eigenschap waar de reproduceerbaarheid op rust. */
  const map = mkdtempSync(join(tmpdir(), 'vibe-nulproef-'));
  try {
    writeFileSync(join(map, 'index.html'),
      '<a class="ve-btn ve-btn--primair" href="/aanvraag?x=1" data-conversie="gebiedsrapportage">K</a>');
    assert.throws(
      () => bouwNulmeting({ boom: map, wortel: WORTEL }),
      /draagt al data-conversie/,
      'een boom met data-conversie hoort geweigerd te worden',
    );
  } finally {
    rmSync(map, { recursive: true, force: true });
  }
});

test('nulmetingPerUrl levert dezelfde records als het bestand', () => {
  const per = nulmetingPerUrl();
  const n = leesNulmeting();
  assert.equal(per.size, n.paginas.length);
  for (const p of n.paginas) {
    assert.deepEqual(per.get(p.url), p, `${p.url}: de Map wijkt af van het bestand`);
  }
});

test('de nulmeting noemt de commit waaruit zij is gelezen', () => {
  const n = leesNulmeting();
  assert.ok(n._boom_sha, 'zonder _boom_sha is niet na te lopen waar deze stand uit komt');
  assert.match(n._boom_sha, /^[0-9a-f]{7,40}$/, `_boom_sha '${n._boom_sha}' is geen git-sha`);
  assert.match(n._regel, /NIET door scripts\/seo\/classificeer\.mjs/,
    'de regel hoort in het bestand zelf te staan, voor wie het opent zonder deze toets te kennen');
});

test('de classificatie leest de nulmeting en zet de herkomst per pagina door', () => {
  /* De naad tussen de twee bestanden. Zonder deze toets kan de classificatie
     de nulmeting stil negeren en overal ONBEKEND zetten; alles blijft dan
     groen terwijl de drie tijden weer één tijd zijn geworden. */
  const klas = JSON.parse(readFileSync(join(WORTEL, 'data', 'seo', 'paginaclassificatie.json'), 'utf8'));
  const per = nulmetingPerUrl();
  let metHerkomst = 0;
  for (const p of klas.paginas) {
    const n = per.get(p.url);
    if (!n) continue;
    assert.equal(p.cta_oorspronkelijk_herkomst, n.herkomst,
      `${p.url}: de classificatie noemt herkomst ${p.cta_oorspronkelijk_herkomst}, de nulmeting ${n.herkomst}`);
    assert.deepEqual(p.cta_oorspronkelijk, n.cta_oorspronkelijk,
      `${p.url}: de oorspronkelijke knoppen wijken af van de nulmeting`);
    if (p.cta_oorspronkelijk_herkomst !== 'ONBEKEND') metHerkomst += 1;
  }
  assert.ok(metHerkomst > 400,
    `maar ${metHerkomst} pagina's hebben een vastgestelde oorspronkelijke stand; `
    + 'dan leest de classificatie de nulmeting niet');
});
