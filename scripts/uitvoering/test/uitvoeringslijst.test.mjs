/* ============================================================================
   POORT — DE UITVOERINGSLIJST IS EEN REGISTER EN GEEN NOTITIE
   ----------------------------------------------------------------------------
   §12 van docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md vraagt
   één persistente uitvoeringslijst met acht benoemde standen, en: "Gebruik deze
   registratie om automatisch de volgende werkzaamheden te selecteren."

   WAT DEZE POORT BEWAAKT, elk met een eigen faalscenario:

     · DE ACHT STANDEN ZIJN DE ACHT VAN §12. Een negende stand erbij schrijven
       is een stille uitbreiding van de opdracht; `Bijna klaar` of `Blijft
       liggen` zou nergens meer op terugvallen.
     · ELKE REGEL DRAAGT BEWIJS. Een stand zonder meting of reden is een
       mening, en een lijst van meningen leest als een lijst van metingen.
     · ELKE REGEL WIJST NAAR EEN VASTGELEGDE OPDRACHT. Zonder dat kan niemand
       nagaan waarom dit onderdeel er hoort te staan.
     · AFHANKELIJKHEDEN BESTAAN EN VORMEN GEEN KRING. Een kring laat de
       selectie van de volgende werkzaamheid rondlopen; een verwijzing naar een
       onderdeel dat niet bestaat, laat haar naar niets wijzen.
     · DE SELECTIE IS DETERMINISTISCH. Twee aanroepen horen dezelfde volgende
       stap te noemen, anders is "automatisch de volgende werkzaamheden
       selecteren" een worp met een dobbelsteen.
     · WIE OP IETS ANDERS WACHT, GAAT NIET VOOR. Een onderdeel met een
       openstaande afhankelijkheid als eerste voorstellen kost een hele beurt
       aan iets dat nu niet kan.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import {
  STAND, STANDEN, OPEN_STANDEN, SOORTEN, LIJSTPAD, WORTEL,
  lees, fouten, openstaand, volgende, telling,
} from '../lijst.mjs';

const LIJST = lees();

test('de acht standen zijn precies de acht van §12', () => {
  /* LETTERLIJK UIT DE OPDRACHT, in haar eigen woorden. Zou hier een stand bij
     komen of afvallen, dan wijkt het register af van de opdracht die het
     uitvoert. */
  assert.deepEqual([...STANDEN], [
    'Nog te onderzoeken',
    'In uitvoering',
    'Geïmplementeerd',
    'Gevalideerd',
    'Gepubliceerd',
    'Operationeel',
    'Extern geblokkeerd',
    'Inhoudelijk afgewezen met bewijs',
  ]);
  assert.equal(STANDEN.length, 8);

  /* En de opdracht zelf noemt ze ook zo. Dat is te lezen en wordt gelezen. */
  const opdracht = readFileSync(
    join(WORTEL, 'docs', 'strategisch-dossier', '17-opdracht-overkoepelend-besluit.md'), 'utf8'
  );
  for (const s of STANDEN) {
    assert.ok(opdracht.includes(s), `de opdracht noemt de stand '${s}' niet`);
  }
});

test('het register op schijf is geldig: geen fout, geen kring, geen stand buiten de acht', () => {
  const f = fouten(LIJST);
  assert.deepEqual(f, [], `${f.length} fout(en) in ${LIJSTPAD}:\n  - ${f.join('\n  - ')}`);
  assert.ok((LIJST.onderdelen || []).length >= 20,
    `maar ${(LIJST.onderdelen || []).length} onderdelen; §12 vraagt ALLE werkstromen, `
    + 'paginafamilies, databronnen, publicatiekansen en afhankelijkheden');
});

test('elke soort uit SOORTEN komt werkelijk voor, en elke regel draagt bewijs', () => {
  /* EEN SOORT DIE NERGENS VOORKOMT, is een belofte in de code die het register
     niet nakomt — §12 noemt alle vijf bij naam. */
  const gebruikt = new Set((LIJST.onderdelen || []).map((o) => o.soort));
  for (const s of SOORTEN) {
    assert.ok(gebruikt.has(s), `geen enkel onderdeel heeft soort '${s}'`);
  }
  for (const o of LIJST.onderdelen) {
    assert.ok(String(o.bewijs).length > 40,
      `${o.id}: het bewijs is te kort om een meting of een reden te zijn`);
  }
});

test('een stand die werk overlaat, hoort bij OPEN_STANDEN — en de andere vier niet', () => {
  /* DE SCHEIDING IS DE HELE SELECTIE. `Extern geblokkeerd` als openstaand
     tellen zou de lijst laten rondlopen op iets dat zelfstandig niet vooruit
     kan; `Inhoudelijk afgewezen met bewijs` als openstaand tellen zou een
     afgerond onderzoek telkens opnieuw voorstellen. */
  assert.deepEqual([...OPEN_STANDEN], [
    STAND.NOG_TE_ONDERZOEKEN, STAND.IN_UITVOERING, STAND.GEIMPLEMENTEERD, STAND.GEVALIDEERD,
  ]);
  for (const dicht of [STAND.GEPUBLICEERD, STAND.OPERATIONEEL, STAND.EXTERN_GEBLOKKEERD, STAND.INHOUDELIJK_AFGEWEZEN]) {
    assert.ok(!OPEN_STANDEN.includes(dicht), `${dicht} hoort niet bij de open standen`);
  }
  const open = openstaand(LIJST);
  for (const o of open) assert.ok(OPEN_STANDEN.includes(o.stand));
  assert.equal(
    open.length,
    (LIJST.onderdelen || []).filter((o) => OPEN_STANDEN.includes(o.stand)).length
  );
});

test('de telling noemt alle acht standen, ook die op nul staan', () => {
  /* EEN STAND DIE WEGVALT OMDAT HIJ NUL IS, leest als een stand die niet
     bestaat. Dat is de stille nul die §2 van de staande regels verbiedt. */
  const t = telling(LIJST);
  assert.deepEqual(Object.keys(t).sort(), [...STANDEN].sort());
  assert.equal(
    Object.values(t).reduce((a, b) => a + b, 0),
    (LIJST.onderdelen || []).length,
    'de telling sluit niet op het aantal onderdelen; dan draagt een onderdeel een onbekende stand'
  );
});

test('de volgende werkzaamheid is deterministisch en wacht niet op iets anders', () => {
  const a = volgende(LIJST);
  const b = volgende(LIJST);
  assert.ok(a, 'er staat niets open; dan toetst dit niets');
  assert.equal(a.id, b.id, 'twee aanroepen noemen een andere volgende stap');
  assert.deepEqual(a.wacht_op, [],
    `${a.id} is voorgesteld terwijl hij wacht op ${a.wacht_op.join(', ')}`);

  /* En de ordening klopt: wie niet wacht, staat vóór wie wacht. */
  const open = openstaand(LIJST);
  const eersteWachtende = open.findIndex((o) => o.wacht_op.length > 0);
  if (eersteWachtende >= 0) {
    for (const o of open.slice(eersteWachtende)) {
      assert.ok(o.wacht_op.length > 0 || o.stand === open[eersteWachtende].stand,
        `${o.id} wacht op niets maar staat ná een wachtende`);
    }
  }
});

test('een kring in de afhankelijkheden wordt GEWEIGERD, met de kring erbij', () => {
  /* De enige manier om dit te bewijzen is het PROBEREN. */
  const map = mkdtempSync(join(tmpdir(), 'vibe-uitvoering-'));
  try {
    const pad = join(map, 'uitvoeringslijst.json');
    const regel = (id, afh) => ({
      id,
      wat: `onderdeel ${id}`,
      soort: 'werkstroom',
      stand: STAND.IN_UITVOERING,
      bewijs: 'een bewijsregel die lang genoeg is om door de lengte-eis te komen',
      opdracht: 'docs/strategisch-dossier/17-opdracht-overkoepelend-besluit.md',
      afhankelijk_van: afh,
    });

    writeFileSync(pad, JSON.stringify({ onderdelen: [regel('a', ['b']), regel('b', ['a'])] }));
    let f = fouten(lees(pad));
    assert.ok(f.some((x) => x.startsWith('kring in de afhankelijkheden')),
      `een kring hoort geweigerd te worden; gevonden: ${f.join(' | ')}`);

    const pad2 = join(map, 'tweede.json');
    writeFileSync(pad2, JSON.stringify({ onderdelen: [regel('a', ['bestaat-niet'])] }));
    f = fouten(lees(pad2));
    assert.ok(f.some((x) => x.includes("hangt af van 'bestaat-niet'")),
      `een verwijzing naar een onbestaand onderdeel hoort geweigerd te worden; gevonden: ${f.join(' | ')}`);

    const pad3 = join(map, 'derde.json');
    writeFileSync(pad3, JSON.stringify({
      onderdelen: [{ ...regel('a', []), stand: 'Bijna klaar' }],
    }));
    f = fouten(lees(pad3));
    assert.ok(f.some((x) => x.includes('is geen van de acht standen')),
      `een negende stand hoort geweigerd te worden; gevonden: ${f.join(' | ')}`);

    const pad4 = join(map, 'vierde.json');
    const zonderBewijs = { ...regel('a', []) };
    delete zonderBewijs.bewijs;
    writeFileSync(pad4, JSON.stringify({ onderdelen: [zonderBewijs] }));
    f = fouten(lees(pad4));
    assert.ok(f.some((x) => x.includes("veld 'bewijs' ontbreekt")),
      `een regel zonder bewijs hoort geweigerd te worden; gevonden: ${f.join(' | ')}`);
  } finally {
    rmSync(map, { recursive: true, force: true });
  }
});

test('elk opdrachtdocument waarnaar het register wijst, bestaat werkelijk', () => {
  /* GEMETEN EN NIET GELEZEN: een verwijzing naar een document dat er niet is,
     leest als een onderbouwing en is er geen. */
  const gezien = new Set();
  for (const o of lees().onderdelen) {
    if (gezien.has(o.opdracht)) continue;
    gezien.add(o.opdracht);
    let tekst;
    assert.doesNotThrow(() => { tekst = readFileSync(join(WORTEL, o.opdracht), 'utf8'); },
      `${o.id}: ${o.opdracht} staat niet op schijf`);
    assert.ok(tekst.length > 500, `${o.opdracht} is te kort om een opdracht te zijn`);
  }
  assert.ok(gezien.size >= 2, 'alle onderdelen wijzen naar hetzelfde document; dat kan niet kloppen');
});
