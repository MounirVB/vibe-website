/* ============================================================================
   TOETS — §44 VOOR DE DERDE PATROONTABEL: DE ZIP-GENERATIE
   ----------------------------------------------------------------------------
     node --test scripts/release/test/pakket-detectieproef.test.mjs

   §44: "Test dat een synthetisch secret daadwerkelijk wordt gedetecteerd.
   Gebruik geen echte secrets als testfixture."

   ER ZIJN DRIE PATROONTABELLEN IN DEZE BOOM, en de detectieproef bestond maar
   voor één:

     scripts/release/secretaudit.mjs    had `detectieproef()` over zijn eigen
                                        lijst
     intelligence/ops/geheimenscan.mjs  heeft die sinds deze ronde ook — en
                                        dat is de tabel die de CI-poort draagt
     scripts/pakket.mjs                 de tabel die de ZIP-OPLEVERING keurt,
                                        en die had geen enkele proef

   Die laatste is de scherpste: wat hij mist, gaat de ZIP in en daarmee naar
   buiten. `scripts/release/test/geheimenscan-pem.test.mjs` toetst één
   patroon (PEM) en daarmee niet de tabel.

   WAAROM DEZE TOETS DE TABEL UIT DE BRON LEEST. `scripts/pakket.mjs`
   exporteert zijn patronen niet en valt buiten het eigendom van deze
   werkstroom; een eigen kopie van de twaalf patronen hier zou de tabel die
   zij hoort te meten uit het oog verliezen zodra één van de twee verandert.
   De regexen worden dus uit de brontekst gehaald en met `eval` tot leven
   gebracht — dezelfde weg die `geheimenscan-pem.test.mjs` voor één patroon
   al ging.

   GEEN ENKELE SLEUTELVORM STAAT LETTERLIJK IN DIT BESTAND; elke synthetische
   waarde wordt per run uit `randomBytes` opgebouwd.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const PAKKET = join(WORTEL, 'scripts', 'pakket.mjs');

/* ----------------------------------------------------------------------------
   DE TABEL UIT DE BRON
   ----------------------------------------------------------------------------
   Twee vormen staan in dat bestand naast elkaar: `{ naam, patroon }` op één
   regel, en een naam met een lange toelichting en het patroon erna. Beide
   worden gelezen; zou één vorm wegvallen uit de extractie, dan zou een
   patroon stil buiten deze proef vallen — en dat is precies het gat dat deze
   toets dicht. Daarom eist zij ook dat het AANTAL klopt.
-------------------------------------------------------------------------- */
export function patronenUitPakket(pad = PAKKET) {
  const regels = readFileSync(pad, 'utf8').split('\n');
  const uit = [];
  let naam = null;
  for (const r of regels) {
    const eenregelig = r.match(/naam:\s*'([^']+)',\s*patroon:\s*(\/.*\/[gimsuy]*)\s*[,}]/);
    if (eenregelig) { uit.push({ naam: eenregelig[1], bron: eenregelig[2] }); naam = null; continue; }
    const n = r.match(/naam:\s*'([^']+)'/);
    if (n) { naam = n[1]; continue; }
    const p = r.match(/^\s*patroon:\s*(\/.*\/[gimsuy]*),/);
    if (p && naam) { uit.push({ naam, bron: p[1] }); naam = null; }
  }
  return uit.map((x) => {
    let re = null;
    // eslint-disable-next-line no-eval
    try { re = eval(x.bron); } catch { re = null; }
    return { ...x, re };
  });
}

/* ----------------------------------------------------------------------------
   EEN SYNTHETISCHE WAARDE PER PATROON
   ----------------------------------------------------------------------------
   Elke waarde heeft de vorm die de provider werkelijk uitgeeft. De
   Google-sleutel eindigt MET OPZET op een streepje: dat is een geldige vorm,
   en het is precies de vorm waarop een patroon met een afsluitende `\b`
   stukloopt.
-------------------------------------------------------------------------- */
const tekens = (n) => randomBytes(n * 2).toString('base64url').replace(/[^A-Za-z0-9]/g, 'x').slice(0, n);
const hex = (n) => randomBytes(n).toString('hex').slice(0, n);

export function synthetischeWaarden() {
  const lichaam = Array.from({ length: 6 }, () => tekens(64)).join('\n');
  return {
    'private key': `-----BEGIN RSA PRIVATE KEY-----\n${lichaam}\n-----END RSA PRIVATE KEY-----`,
    'AWS-sleutel': `AKIA${tekens(16).toUpperCase().replace(/[^0-9A-Z]/g, 'A')}`,
    'Google API-sleutel': `AIza${tekens(34)}-`,
    'Slack-token': `xoxb-${tekens(14)}`,
    'GitHub-token': `ghp_${tekens(36)}`,
    'Resend-sleutel': `re_${tekens(24)}`,
    'Stripe-sleutel': `sk_live_${tekens(24)}`,
    'JSON Web Token': `eyJ${tekens(20)}.eyJ${tekens(30)}.${tekens(43)}`,
    'verbinding met wachtwoord': `postgres://gebruiker:${hex(18)}@host.invalid:5432/db`,
    'beheersleutel van de ontwikkelserver': `beheersleutel ${tekens(32)}`,
    'toegewezen geheim': `INTEL_CRM_TOKEN=${tekens(32)}`,
    'e-mailadres': `aanvrager@een-adres.invalid`,
  };
}

/* ----------------------------------------------------------------------------
   DE BASISLIJN — welke patronen hun eigen vorm GEMIST hebben, met de reden
   ----------------------------------------------------------------------------
   DIT IS EEN RATCHET EN GEEN TOESTEMMING. `scripts/pakket.mjs` valt buiten
   het eigendom van deze werkstroom, dus de reparatie hoort daar en niet hier.
   Wat deze toets wél kan: het gat ZICHTBAAR maken en vastleggen dat er geen
   VIERDE bijkomt. Zodra de reparatie er is, haalt de laatste proef de regel
   uit deze lijst — dan gaat zij rood op een lijst die te ruim is geworden, en
   niet op de reparatie zelf.
-------------------------------------------------------------------------- */
export const BASISLIJN_GEMIST = Object.freeze({
  'private key':
    'het lichaam van het patroon is `(?:[A-Za-z0-9+/=]|\\\\n){100,}` — base64 plus de twee TEKENS '
    + 'backslash-n, en NIET een echt regeleinde. `openssl` breekt een sleutel op 64 kolommen, dus '
    + 'na 64 tekens botst het patroon op een regeleinde dat er niet in mag. Gemeten in deze '
    + 'werkboom op een PEM van drie regels van 64 tekens: dit patroon geeft false, en dezelfde '
    + 'vorm MET `[\\r\\n]` in de lichaamsklasse geeft true; op één lange regel geven beide true. '
    + 'Gevolg: de scanner die de ZIP-oplevering keurt, kan een echte meerregelige privésleutel '
    + 'niet vinden. `intelligence/ops/geheimenscan.mjs` draagt die reparatie al en legt haar in '
    + 'zijn eigen kop uit; scripts/pakket.mjs valt buiten het eigendom van deze werkstroom. '
    + 'De reparatie is `[\\r\\n]` toevoegen aan de lichaamsklasse.',
  'Google API-sleutel':
    'het patroon is `\\bAIza[0-9A-Za-z_-]{35}\\b`. `\\b` eist een woordgrens NA de 35 tekens en '
    + '`{35}` is exact, dus er is geen terugvalweg: een geldige sleutel die op een STREEPJE '
    + 'eindigt wordt gemist. Bij een afsluitende `_` gaat het wel goed, want `_` is zelf een '
    + 'woordteken — en dat maakt het defect moeilijk te zien. secretaudit.mjs en '
    + 'intelligence/ops/geheimenscan.mjs dragen de reparatie (een negatieve vooruitblik) al; '
    + 'scripts/pakket.mjs valt buiten het eigendom van deze werkstroom.',
});

/* ========================================================================== */
describe('de tabel van de ZIP-generatie is volledig te lezen', () => {
  const patronen = patronenUitPakket();

  test('er zijn twaalf patronen gelezen, en elk is een geldige regex', () => {
    /* HET AANTAL STAAT ALS LITERAL, want een extractie die er vier van de
       twaalf leest, zou acht patronen stil buiten deze proef laten vallen en
       toch groen staan. Gemeten in deze werkboom: twaalf. */
    assert.equal(patronen.length, 12,
      `${patronen.length} patronen gelezen uit scripts/pakket.mjs; verwacht twaalf. `
      + `gelezen: ${patronen.map((p) => p.naam).join(', ')}`);
    for (const p of patronen) {
      assert.ok(p.re instanceof RegExp, `het patroon van '${p.naam}' is niet te lezen: ${p.bron}`);
    }
  });

  test('elk patroon heeft een synthetische waarde — anders is de tabel niet gedekt', () => {
    const waarden = synthetischeWaarden();
    const zonder = patronen.filter((p) => !Object.hasOwn(waarden, p.naam)).map((p) => p.naam);
    assert.deepEqual(zonder, [],
      `zonder synthetische waarde: ${zonder.join(', ')} — die patronen zijn nooit geprobeerd`);
  });

  test('geen synthetische waarde hoort bij een patroon dat niet bestaat', () => {
    const namen = new Set(patronen.map((p) => p.naam));
    const vreemd = Object.keys(synthetischeWaarden()).filter((n) => !namen.has(n));
    assert.deepEqual(vreemd, [],
      `deze waarden horen bij geen enkel patroon meer: ${vreemd.join(', ')}`);
  });
});

/* ========================================================================== */
describe('elk patroon vindt zijn eigen synthetische vorm', () => {
  const patronen = patronenUitPakket();
  const waarden = synthetischeWaarden();

  for (const p of patronen) {
    const bekendGemist = Object.hasOwn(BASISLIJN_GEMIST, p.naam);
    test(`${bekendGemist ? 'BEKEND GAT — ' : ''}${p.naam}`, () => {
      const waarde = waarden[p.naam];
      assert.ok(waarde, `geen synthetische waarde voor ${p.naam}`);
      const gevonden = p.re.test(waarde);
      if (bekendGemist) {
        /* HET GAT WORDT HIER VASTGEPIND ÉN OMGEKEERD. Zolang het bestaat,
           blijft deze proef groen met de reden erbij; zodra het is
           gerepareerd, gaat zij ROOD met de opdracht de basislijn bij te
           werken. Dat is het omgekeerde van een anker. */
        assert.equal(gevonden, false,
          `'${p.naam}' VINDT zijn synthetische vorm nu wel. Het gat is gerepareerd — `
          + 'haal de regel uit BASISLIJN_GEMIST, dan bewaakt deze bundel hem voortaan.');
        return;
      }
      assert.equal(gevonden, true,
        `'${p.naam}' vindt zijn eigen synthetische vorm NIET. Wat deze tabel mist, gaat de `
        + `ZIP in en daarmee naar buiten. patroon: ${p.bron}`);
    });
  }

  test('de basislijn draagt alleen namen die de tabel kent', () => {
    const namen = new Set(patronen.map((x) => x.naam));
    const vreemd = Object.keys(BASISLIJN_GEMIST).filter((n) => !namen.has(n));
    assert.deepEqual(vreemd, [], `dode basislijnregels: ${vreemd.join(', ')}`);
  });

  test('elke basislijnregel draagt een reden en de reparatieweg', () => {
    for (const [naam, reden] of Object.entries(BASISLIJN_GEMIST)) {
      assert.ok(String(reden).length > 80, `'${naam}' staat in de basislijn zonder onderbouwing`);
    }
  });

  test('de proef KAN falen — een gebroken patroon wordt als GEMIST gezien', () => {
    /* VALKUIL 8: een proef die nul keer treft, meet niets. */
    const gebroken = /dit-patroon-treft-nooit-iets/;
    for (const waarde of Object.values(waarden)) {
      assert.equal(gebroken.test(waarde), false);
    }
  });
});

/* ========================================================================== */
describe('de drie tabellen zijn drie verschillende tabellen', () => {
  test('pakket.mjs draagt zijn eigen patronen en leest de twee andere niet', async () => {
    /* ANDERS IS DE PROEF HIERBOVEN EEN HERHALING van die van secretaudit, en
       dan dekt zij de tabel die de ZIP keurt niet. */
    const bron = readFileSync(PAKKET, 'utf8');
    assert.ok(!/from '\.\/release\/secretaudit\.mjs'|from '\.\.\/intelligence/.test(bron),
      'pakket.mjs importeert een van de andere tabellen; dan is dit een tweede meting van hetzelfde');
    const audit = await import('../secretaudit.mjs');
    const scan = await import('../../../intelligence/ops/geheimenscan.mjs');
    const namenPakket = new Set(patronenUitPakket().map((p) => p.naam));
    assert.notDeepEqual([...namenPakket].sort(), audit.PATRONEN.map((p) => p.naam).sort());
    assert.notDeepEqual([...namenPakket].sort(), scan.PATRONEN.map((p) => p.naam).sort());
  });

  test('de twee tabellen die WEL in het eigendom vallen, dragen hun eigen detectieproef', async () => {
    const audit = await import('../secretaudit.mjs');
    const scan = await import('../../../intelligence/ops/geheimenscan.mjs');
    assert.equal(typeof audit.detectieproef, 'function', 'secretaudit.mjs draagt geen detectieproef');
    assert.equal(typeof scan.detectieproef, 'function', 'geheimenscan.mjs draagt geen detectieproef');
    assert.equal(audit.detectieproef().ok, true, 'de detectieproef van secretaudit mist iets');
    const d = scan.detectieproef();
    assert.equal(d.ok, true, `de detectieproef van de geheimenscan mist: ${d.gemist.map((g) => g.soort).join(', ')}`);
  });
});
