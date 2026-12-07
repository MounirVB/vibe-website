/* ============================================================================
   C39 / G-d2420756 — DE CONFIGURATIENAAD TUSSEN DE PROCEDURE, DE ADAPTER EN
   HET DOCUMENT
   ----------------------------------------------------------------------------
   Het gemeten gat had drie kanten:

     (a) `scripts/activeer.mjs` keurde de CRM-dienst op `INTEL_CRM_TOKEN` en
         `INTEL_CRM_SOORT`, en `api/adapters/crm.js` leest die twee nergens;
     (b) de variabelen die het live-pad WEL leest, stonden in geen document;
     (c) stap 2 van de uitvoeringsstappen in `directie-actielijst.md` keurde
         daarmee een dienst op de verkeerde namen.

   DEZE TOETS MEET DE KOPPELING EN NIET DRIE LIJSTEN. De bron is de CODE van
   `api/adapters/crm.js`, met het commentaar eruit — want een poort die de
   toelichting van haar eigen onderwerp leest, meet niets (valkuil 1). Alles
   wat daarna wordt vergeleken, wordt uit die ene verzameling afgeleid:
   de dienstentabel, de activeringsprocedure en het document.

   DE IMPORTS STAAN IN DE TOETSEN EN NIET BOVENAAN. Dat is met opzet: op de
   oude code bestaat `scripts/activeringsdiensten.mjs` niet, en een mislukte
   import bovenaan zou ook de drie toetsen rood maken die alleen bestanden
   lezen. Zo zegt de rode meting per toets WAAROM hij rood is.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zonderCommentaar } from '../qa/statisch.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CRMPAD = join(WORTEL, 'api', 'adapters', 'crm.js');
const ACTIVEERPAD = join(WORTEL, 'scripts', 'activeer.mjs');
const DIENSTENPAD = join(WORTEL, 'scripts', 'activeringsdiensten.mjs');
const DOCPAD = join(WORTEL, 'docs', 'strategisch-dossier', 'activeringsprocedure.md');
const ACTIELIJSTPAD = join(WORTEL, 'docs', 'strategisch-dossier', 'directie-actielijst.md');

/** De namen die `api/adapters/crm.js` WERKELIJK uit de omgeving leest. */
function gelezenDoorDeAdapter() {
  const code = zonderCommentaar(readFileSync(CRMPAD, 'utf8'));
  const gevonden = new Set([...code.matchAll(/process\.env\.([A-Z0-9_]+)/g)].map((m) => m[1]));
  /* NUL TREFFERS IS GEEN MEETUITKOMST (valkuil 9). Zou de adapter zijn
     omgevingsleesregels ooit anders schrijven, dan meet deze toets niets meer
     en hoort hij dat te zeggen in plaats van groen te blijven. */
  assert.ok(gevonden.size > 0, 'nul process.env-treffers in api/adapters/crm.js; dan meet deze toets niets');
  return gevonden;
}

async function crmDienst() {
  const mod = await import('../activeringsdiensten.mjs');
  const d = mod.DIENSTEN.find((x) => x.sleutel === 'crm');
  assert.ok(d, 'de dienstentabel kent geen dienst met sleutel `crm`');
  return { mod, d };
}

/* ========================================================================== */
describe('C39 · de activeringsprocedure keurt de CRM-dienst op de namen die de adapter leest', () => {
  test('de dienstentabel bestaat als eigen module, zodat een toets haar kan nameten', () => {
    assert.ok(existsSync(DIENSTENPAD),
      'scripts/activeringsdiensten.mjs bestaat niet; de tabel zit dan in een script dat bij '
      + 'het laden meet en met process.exit() afsluit, en is daarmee niet na te meten');
  });

  test('de CRM-dienst noemt PRECIES de variabelen die api/adapters/crm.js leest', async () => {
    const gelezen = gelezenDoorDeAdapter();
    const { d } = await crmDienst();
    const genoemd = new Set([
      ...(d.variabelen || []),
      ...(d.instelbaar || []).map((v) => v.naam),
    ]);
    assert.deepEqual([...genoemd].sort(), [...gelezen].sort(),
      'de CRM-dienst in scripts/activeringsdiensten.mjs wijkt af van wat api/adapters/crm.js '
      + 'werkelijk uit de omgeving leest');
  });

  test('geen enkele HARDE eis van de CRM-dienst is een naam die de adapter niet leest', async () => {
    const gelezen = gelezenDoorDeAdapter();
    const { d } = await crmDienst();
    for (const naam of d.variabelen || []) {
      assert.ok(gelezen.has(naam),
        `de procedure eist ${naam} voor de CRM-dienst terwijl api/adapters/crm.js die naam niet leest`);
    }
  });

  test('INTEL_CRM_SOORT en INTEL_CRM_TOKEN staan erbij als NIET gelezen, met de reden', async () => {
    /* ZIJ VERDWIJNEN NIET. Zij doen elders wél iets — de funnelstappen van de
       intelligencelaag — en een naam stil weghalen zou die laag onzichtbaar
       maken. Wat er verandert is hun STATUS: zij bepalen de gradatie van de
       leadoverdracht niet. */
    const gelezen = gelezenDoorDeAdapter();
    const { d } = await crmDienst();
    const niet = d.niet_gelezen || [];
    assert.ok(niet.length > 0, 'de CRM-dienst draagt geen `niet_gelezen`; dan meet deze toets niets');
    assert.ok(niet.includes('INTEL_CRM_TOKEN') && niet.includes('INTEL_CRM_SOORT'),
      'INTEL_CRM_TOKEN en INTEL_CRM_SOORT staan niet als NIET-gelezen bij de CRM-dienst');
    for (const naam of niet) {
      assert.ok(!gelezen.has(naam),
        `${naam} staat als NIET gelezen terwijl api/adapters/crm.js hem wel leest`);
    }
    assert.ok(typeof d.waarom_niet_gelezen === 'string' && d.waarom_niet_gelezen.length > 40,
      'er staat geen reden bij waarom deze namen niet meetellen');
  });

  test('scripts/activeer.mjs draagt zelf geen CRM-variabelenlijst meer', () => {
    /* EEN TWEEDE LIJST NAAST EEN BESTAANDE WORDT DE ZWAKSTE. Deze toets leest
       de code met het commentaar eruit: de toelichting in dat bestand MAG de
       namen noemen, de code niet. */
    const code = zonderCommentaar(readFileSync(ACTIVEERPAD, 'utf8'));
    assert.ok(!code.includes('INTEL_CRM_'),
      'scripts/activeer.mjs noemt INTEL_CRM_* nog in zijn code; de CRM-dienst hoort haar namen '
      + 'uit api/adapters/crm.js te krijgen');
    assert.match(code, /from\s+'\.\/activeringsdiensten\.mjs'/,
      'scripts/activeer.mjs leest de dienstentabel niet uit scripts/activeringsdiensten.mjs');
  });
});

/* ========================================================================== */
describe('C39 · een lege eisenlijst is geen volledige configuratie', () => {
  test('beoordeelDienst() zegt NIET volledig bij nul harde eisen', async () => {
    /* VALKUIL 4 — een afwezige waarde die als waarde leest. `[].filter()` geeft
       een lege lijst en `ontbreekt.length === 0` leest dan als "alles staat
       er". Zonder deze grendel zou de CRM-dienst "configuratie volledig"
       melden en op gradatie B uitkomen zonder dat er iets is gemeten. */
    const { mod } = await crmDienst();
    const b = mod.beoordeelDienst({ sleutel: 'proef', naam: 'proef', variabelen: [], adapter: 'x.js' }, {});
    assert.equal(b.volledig, false,
      'een dienst zonder enkele harde eis wordt als volledig geconfigureerd gemeld');
    assert.notEqual(b.gradatie, 'B', 'gradatie B toegekend zonder één meting');
  });

  test('de CRM-dienst komt nooit op gradatie B, ook niet met alle variabelen gezet', async () => {
    const { mod, d } = await crmDienst();
    const omgeving = Object.fromEntries((d.instelbaar || []).map((v) => [v.naam, 'iets']));
    const b = mod.beoordeelDienst(d, omgeving);
    assert.notEqual(b.gradatie, 'B',
      'de CRM-dienst krijgt gradatie B terwijl er geen leesproef op de leadroute bestaat');
    assert.equal(b.instelbaar_gezet, (d.instelbaar || []).length);
  });

  test('een ontbrekende instelbare variabele levert haar TERUGVAL op en niet "ontbreekt"', async () => {
    const { mod, d } = await crmDienst();
    const b = mod.beoordeelDienst(d, {});
    assert.equal(b.instelbaar_gezet, 0);
    assert.deepEqual(b.ontbreekt, [],
      'een instelbare variabele met een terugval wordt als ONTBREKENDE SLEUTEL gemeld');
    for (const v of b.instelbaar) {
      assert.equal(v.gezet, false);
      assert.ok(v.terugval !== null && v.terugval !== undefined,
        `${v.naam} wordt als instelbaar gepresenteerd zonder terugval erbij`);
    }
  });

  test('het mechanisme van de maildienst is onveranderd: 200 geeft B, 401 geeft A', async () => {
    /* DE OORSPRONKELIJKE WERKING MAG NIET ZIJN WEGGEVALLEN (§5). Dit is de
       enige dienst met een echte leesproef, dus is hij de enige die kan
       aantonen dat de gradatieladder nog staat. Gemeten op een MEEGEGEVEN
       proefuitkomst en niet op een echt verzoek: deze toets belt niemand. */
    const { mod } = await crmDienst();
    const mail = mod.DIENSTEN.find((x) => x.sleutel === 'mail');
    assert.ok(mail, 'de dienstentabel kent geen maildienst meer');
    const env = Object.fromEntries(mail.variabelen.map((v) => [v, 'iets']));
    assert.equal(mod.beoordeelDienst(mail, env, { ok: true, status: 200 }).gradatie, 'B');
    assert.equal(mod.beoordeelDienst(mail, env, { ok: true, status: 401 }).gradatie, 'A');
    assert.equal(mod.beoordeelDienst(mail, env, { ok: false, status: 0, waarom: 'geen antwoord' }).gradatie, 'A');
    /* En zonder sleutel: onvolledig, dus geen proef en geen B. */
    const zonder = mod.beoordeelDienst(mail, {});
    assert.equal(zonder.volledig, false);
    assert.deepEqual(zonder.ontbreekt, [...mail.variabelen]);
  });
});

/* ========================================================================== */
describe('C39 · de variabelen staan in een document, en dat document blijft gelijk', () => {
  test('activeringsprocedure.md noemt elke variabele die de adapter leest', () => {
    const gelezen = gelezenDoorDeAdapter();
    const doc = readFileSync(DOCPAD, 'utf8');
    for (const naam of gelezen) {
      assert.ok(doc.includes(naam),
        `${naam} wordt door api/adapters/crm.js gelezen en staat in `
        + 'docs/strategisch-dossier/activeringsprocedure.md niet; dan moet een mens de broncode '
        + 'lezen om een dienst te kunnen activeren');
    }
  });

  test('en het document noemt INTEL_CRM_* met de aantekening dat de adapter ze niet leest', () => {
    const doc = readFileSync(DOCPAD, 'utf8');
    assert.ok(doc.includes('INTEL_CRM_TOKEN') && doc.includes('INTEL_CRM_SOORT'),
      'het document noemt de twee namen niet waarop de procedure tot ronde 3 keurde');
    assert.match(doc, /niet bij deze adapter|leest ze niet|leest die twee/,
      'het document noemt INTEL_CRM_* zonder te zeggen dat de leadadapter ze niet leest');
  });

  test('het document draagt geen sleutelwaarde — alleen namen', () => {
    /* DE POORTEN HEBBEN DAT DEZE RONDE VIER KEER GEWEIGERD. Een naam met een
       `=` en iets erachter is een waarde. */
    const doc = readFileSync(DOCPAD, 'utf8');
    const metWaarde = [...doc.matchAll(/\b([A-Z][A-Z0-9_]{5,})\s*=\s*([^\s|`]+)/g)]
      .filter(([, , waarde]) => !['test', 'live'].includes(waarde.replace(/[`.,;)]+$/, '')));
    assert.deepEqual(metWaarde.map((m) => m[0]), [],
      'activeringsprocedure.md draagt een variabele MET een waarde erachter');
  });

  test('stap 2 van de uitvoeringsstappen noemt de gemeten naad', () => {
    /* (c) van het gat: die stap keurde een dienst op de verkeerde variabelen en
       zei dat niet. */
    const lijst = readFileSync(ACTIELIJSTPAD, 'utf8');
    assert.match(lijst, /CONFIGURATIEVARIABELEN/,
      'directie-actielijst.md zegt bij stap 2 niet dat de procedure de namen uit de adapter leest');
  });
});
