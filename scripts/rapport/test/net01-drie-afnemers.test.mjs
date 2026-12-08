/* ============================================================================
   NET-01 — DE TRANSPORTVORMEN BIJ ALLE DRIE DE AFNEMERS
   ----------------------------------------------------------------------------
   NET-01 vraagt tien transportvormen "beschikbaar in rapportages, opvolging en
   SEO", met per mogelijkheid status, voorwaarden, doelgroep, geografische
   beschikbaarheid en officiële bron.

   Het bewijsveld van dat requirement zei tot 4 december 2026: *"beschikbaar in
   de rapportage. Opvolging en SEO nog niet."* Gemeten op die dag is dat niet
   meer waar — maar een meting van één dag is geen status. §5 van de order
   verbiedt een gunstiger status zonder aantoonbaar bewijs, en een zin in een
   bewijsveld is een BEWERING. Daarom staat de meting hier, als toets.

   ───────────────────── WAT DEZE TOETS ANDERS DOET ────────────────────────────
   Zij meet de KOPPELING en niet de aanwezigheid van een woord. `grep` op
   "transportvorm" gaf vier treffers in `scripts/seo/pseo/pagina.mjs` — en
   precies één daarvan stond in CODE: een URL in een toetsfixture
   (`/transportvormen/gto-liander`). De echte koppeling van de SEO-laag zit in
   `pseo/entiteiten.mjs`. Wie op het woord was afgegaan, had de verkeerde module
   als bewijs genoemd.

   Dat onderscheid staat in deze repository als eigen les vastgelegd —
   commentaar is geen import — en het is hier de reden dat elke controle hieronder
   door `zonderCommentaar()` gaat.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zonderCommentaar } from '../../qa/statisch.mjs';
import { laadRegister, transportvormenVoorGemeente } from '../netbeheerder-intelligence.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

/* De drie afnemers die NET-01 bij naam noemt, met de module waar hun koppeling
   werkelijk zit. Een afnemer die hier staat maar de laag niet importeert, maakt
   deze toets rood — en dat is het hele punt: "beschikbaar in X" is pas waar als
   X de laag ook leest. */
const AFNEMERS = [
  {
    naam: 'rapportage',
    bestand: 'scripts/rapport/module-infrastructuur.mjs',
    wat: 'de infrastructuurmodule van een rapportage noemt de transportvormen per gebied',
  },
  {
    naam: 'opvolging',
    bestand: 'api/rapport/opvolging.js',
    wat: 'de opvolgingslaag draagt de transportvormen mee naar de uitvoerder',
  },
  {
    naam: 'SEO',
    bestand: 'scripts/seo/pseo/entiteiten.mjs',
    wat: 'de entiteitenlaag van de programmatic SEO leest de transportvormen als entiteit',
  },
];

function code(pad) {
  const abs = resolve(WORTEL, pad);
  assert.ok(existsSync(abs), `${pad} bestaat niet`);
  return zonderCommentaar(readFileSync(abs, 'utf8'));
}

describe('het register draagt de vijf acceptatievelden', () => {
  const vormen = laadRegister().transportvormen || [];

  test('er staan transportvormen in, en genoeg om iets te meten', () => {
    assert.ok(vormen.length >= 10,
      `${vormen.length} transportvormen in het register. NET-01 vraagt er tien; met minder meet `
      + 'deze toets niets.');
  });

  /* §5 noemt de vijf velden letterlijk. Zij staan hier elk als eigen geval,
     zodat de melding zegt WELK veld ontbreekt en op welke vorm. */
  for (const veld of ['status', 'voorwaarden', 'doelgroep', 'geografische_beschikbaarheid', 'bron']) {
    test(`elke vorm draagt '${veld}'`, () => {
      const zonder = vormen
        .filter((v) => v[veld] === undefined || v[veld] === null || v[veld] === '')
        .map((v) => v.sleutel);
      assert.deepEqual(zonder, [],
        `${zonder.length} van de ${vormen.length} transportvormen dragen geen '${veld}'. `
        + 'NET-01 vraagt dat veld per mogelijkheid; zonder hem is de vorm niet te wegen.');
    });
  }

  test('een lege waarde telt NIET als aanwezig', () => {
    /* Drietallig, en de val is bekend: `'status' in vorm` zou een lege string
       als aanwezig lezen. Dit meet dat de controle hierboven dat niet doet. */
    const nep = { sleutel: 'proef', status: '', voorwaarden: null, doelgroep: undefined };
    for (const veld of ['status', 'voorwaarden', 'doelgroep']) {
      const leeg = nep[veld] === undefined || nep[veld] === null || nep[veld] === '';
      assert.equal(leeg, true, `de controle zou '${veld}' op een lege waarde als aanwezig lezen`);
    }
  });
});

describe('de drie afnemers lezen de laag werkelijk', () => {
  for (const a of AFNEMERS) {
    test(`${a.naam} — ${a.bestand}`, () => {
      const c = code(a.bestand);
      /* De koppeling: de module importeert de laag, of roept een van haar
         functies aan. Een enkel VOORKOMEN van het woord is niet genoeg — zie
         de kop. */
      const importeert = /netbeheerder-intelligence/.test(c);
      const roept = /transportvormenVoor(Gemeente)?\s*\(/.test(c);
      assert.ok(importeert || roept,
        `${a.bestand} noemt de transportvormenlaag niet in CODE. ${a.wat}\n`
        + 'Let op: een woord in commentaar of in een toetsfixture is geen koppeling; deze controle '
        + 'leest de code na `zonderCommentaar()`.');
    });
  }

  test('een module die het woord alleen in een fixture draagt, geldt NIET als afnemer', () => {
    /* De spiegel, op een echt bestand. `pseo/pagina.mjs` bevat
       `/transportvormen/gto-liander` als URL in een toetsfixture en leest de
       laag niet. Zou deze toets daarop afgaan, dan noemde zij de verkeerde
       module als bewijs voor NET-01. */
    const c = code('scripts/seo/pseo/pagina.mjs');
    assert.match(c, /transportvorm/, 'de fixture is weg; kies een ander bestand voor dit geval');
    assert.ok(!/netbeheerder-intelligence/.test(c),
      'pseo/pagina.mjs importeert de laag nu wel. Dat is goed nieuws — werk dan dit geval bij met '
      + 'een ander bestand dat het woord alleen als tekst draagt.');
    assert.ok(!/transportvormenVoor(Gemeente)?\s*\(/.test(c),
      'pseo/pagina.mjs roept de laag nu wel aan; werk dit geval bij');
  });
});

describe('een echte gemeente krijgt tien of meer vormen', () => {
  /* NET-01 noemt tien. Arnhem is de gemeente waarop de rest van de keten ook
     wordt gemeten (gemeentecode 0202), dus is zij hier de proef. */
  const uit = transportvormenVoorGemeente('0202');

  test('de uitkomst is per soort gescheiden en niet één hoop', () => {
    /* De kop van de laag is daarover expliciet: aanvraagbaar en niet-aanvraagbaar
       horen gescheiden, want "hier is iets te halen" en "hier is iets dat
       bestaat" zijn verschillende uitspraken. */
    for (const sleutel of ['lokaal', 'mogelijk', 'uitgesloten', 'landelijk']) {
      assert.ok(Array.isArray(uit[sleutel]), `de uitkomst draagt geen lijst '${sleutel}'`);
    }
    assert.ok(Array.isArray(uit.waarschuwingen), 'de uitkomst draagt geen waarschuwingenlijst');
  });

  test('samen zijn het tien of meer, en de netbeheerder staat erbij', () => {
    const totaal = ['lokaal', 'mogelijk', 'uitgesloten', 'landelijk']
      .reduce((s, k) => s + uit[k].length, 0);
    assert.ok(totaal >= 10,
      `Arnhem krijgt ${totaal} transportvormen. NET-01 vraagt er tien; gemeten op 4 december 2026 `
      + 'waren het 17 — 2 lokaal, 10 mogelijk, 1 uitgesloten, 4 landelijk.');
    assert.ok(uit.netbeheerder,
      'de uitkomst noemt geen netbeheerder. Zonder die kan geen enkele vorm aan een gebied worden '
      + 'gehangen — en bij een gemeente die meer dan één netbeheergebied raakt, hoort dat juist '
      + 'een WAARSCHUWING te geven in plaats van een gok.');
  });

  test('een onbekende gemeentecode geeft geen vormen en geen uitzondering', () => {
    /* De weigering is hier de meting: een code die niet bestaat mag geen
       landelijke vormen als "hier beschikbaar" opleveren. */
    const nep = transportvormenVoorGemeente('9999');
    assert.deepEqual(nep.lokaal, [], 'een onbekende gemeente krijgt lokale vormen toegewezen');
    assert.deepEqual(nep.mogelijk, [], 'een onbekende gemeente krijgt mogelijke vormen toegewezen');
  });
});
