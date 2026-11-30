/* ============================================================================
   POORT — GEEN WAARDE UIT DE CAPACITEITSKAART OP EEN OPENBARE PAGINA
   ----------------------------------------------------------------------------
   WAAROM DEZE POORT ER IS, en waarom hij op WAARDEN meet en niet op woorden.

   De vlag `netcongestieanalyse` staat sinds 30 november 2026 AAN. Dat mag,
   omdat het AANBIEDEN van een analyse iets anders is dan het HERPUBLICEREN
   van de gegevens waarop die analyse rust — zie het onderscheid A/B/C/D in de
   kop van scripts/rapport/capaciteit/bron.mjs. Zestien pagina's dragen nu een
   knop met de dienstnaam erin.

   Precies daarom moet de andere helft hard worden bewaakt:
   PER_GEBRUIKSVORM.SEO_PAGINA staat op GEWEIGERD, en dat betekent dat er op
   een openbare pagina geen cijfer, geen kleur, geen gebiedsnaam en geen
   wachtrij uit deze bron mag staan.

   DE MEETVAL DIE HIER IS INGELOPEN. Een eerste poging grepte op het WOORD
   `congestiestatus` en vond 347 pagina's. Dat leek een massale overtreding en
   was het omgekeerde: op die 347 staat de zin "Wij kennen <gemeente> daarom
   geen congestiestatus toe". Op drie uitlegpagina's staat de definitie
   "Netcongestie is een tekort aan transportcapaciteit op het
   elektriciteitsnet". Eigen tekst over het onderwerp, geen waarde uit de
   dataset.

   Deze poort meet daarom de LETTERLIJKE strings die de bron zelf uitgeeft:
   haar legenda, en gebiedsnamen uit de gemeten brondata. Die horen uitsluitend
   in een klantrapport te staan, en dat is geen HTML in deze repository.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

import { WORTEL, conversieOverzicht, VERBODEN_BELOFTEN } from '../conversie.mjs';
import { UITGESLOTEN_MAPPEN } from '../classificeer.mjs';

/* `aanvraag` en `uitvoer` staan al in UITGESLOTEN_MAPPEN; `uitvoer` draagt
   gegenereerde rapporten en die MOGEN de status dragen. */
const OVERSLAAN = new Set([...UITGESLOTEN_MAPPEN, 'vibe']);

function openbareHtml() {
  const uit = [];
  (function loop(map, prefix) {
    for (const d of readdirSync(map, { withFileTypes: true })) {
      if (OVERSLAAN.has(d.name)) continue;
      const p = join(map, d.name);
      if (d.isDirectory()) loop(p, `${prefix}${d.name}/`);
      else if (d.name.endsWith('.html')) uit.push(`${prefix}${d.name}`);
    }
  }(WORTEL, ''));
  return uit;
}

/**
 * De strings die de bron zélf uitgeeft. Niet een woord dat ook in eigen proza
 * voorkomt, maar de legenda en de gebiedsnamen zoals zij in de brondata staan.
 *
 * De legenda komt uit scripts/rapport/capaciteit/model.mjs; de gebiedsnamen
 * zijn gemeten uitkomsten voor Westblaak 100 Rotterdam (3012KM) op
 * 30 november 2026.
 */
const BRONWAARDEN = [
  'Transportcapaciteit beschikbaar zonder wachtrij',
  'Tekort aan transportcapaciteit met wachtrij',
  'Station Rotterdam Centrum 150 kV',
];

test('geen enkele openbare pagina draagt een legendastring of gebiedsnaam uit de bron', () => {
  const bestanden = openbareHtml();
  assert.ok(bestanden.length > 400,
    `er zijn maar ${bestanden.length} openbare pagina's gevonden; dan meet deze poort te weinig`);

  const treffers = [];
  for (const b of bestanden) {
    const html = readFileSync(join(WORTEL, b), 'utf8');
    for (const w of BRONWAARDEN) {
      if (html.includes(w)) treffers.push(`${b}: "${w}"`);
    }
  }
  assert.deepEqual(treffers.slice(0, 10), [],
    `${treffers.length} openbare pagina's dragen een waarde uit de Capaciteitskaart. `
    + 'PER_GEBRUIKSVORM.SEO_PAGINA staat op GEWEIGERD: die waarden horen alleen in een '
    + `klantrapport. Eerste treffers: ${treffers.slice(0, 10).join(' | ')}`);
});

test('en de legendastrings in deze poort komen WERKELIJK uit de capaciteitslaag', () => {
  /* Een poort die op verzonnen strings zoekt, vindt nooit iets en is stil
     groen. Daarom: de twee legenda's moeten in de capaciteitslaag voorkomen,
     anders meet deze poort de verkeerde tekst. */
  const model = readFileSync(join(WORTEL, 'scripts', 'rapport', 'capaciteit', 'model.mjs'), 'utf8');
  for (const w of BRONWAARDEN.slice(0, 2)) {
    assert.ok(model.includes(w),
      `'${w}' staat niet in capaciteit/model.mjs — dan zoekt deze poort naar tekst die de bron `
      + 'niet uitgeeft en is hij stil groen');
  }
});

test('geen verboden woord in een knoptekst, en congestiestatus is er één', () => {
  /* De vlag staat aan, dus de DIENSTNAAM mag op de knop. Een GEGEVEN mag niet.
     Deze poort meet dat die grens er ook werkelijk is in het verbodsregister. */
  const woorden = VERBODEN_BELOFTEN.map((v) => v.woord);
  assert.ok(woorden.includes('congestiestatus'),
    'congestiestatus hoort een verboden belofte te blijven, ook nu de vlag aan staat');

  const fout = [];
  for (const r of conversieOverzicht()) {
    for (const v of VERBODEN_BELOFTEN) {
      if (new RegExp(`\\b${v.woord}\\b`, 'i').test(r.ctaTekst || '')) {
        fout.push(`${r.url}: '${v.woord}'`);
      }
    }
  }
  assert.deepEqual(fout, [], `verboden woord in een knoptekst: ${fout.join(' | ')}`);
});

test('de dienstnaam mag WEL op de knop staan — anders is de vlag zinloos', () => {
  /* De tegenproef. Zou een te strenge regel ook de dienstnaam blokkeren, dan
     zou deze poort groen blijven terwijl er geen enkele netcongestieknop meer
     bestaat. Gemeten: zestien pagina's dragen hem. */
  const metDienst = conversieOverzicht()
    .filter((r) => /netcongestieanalyse/i.test(r.ctaTekst || ''));
  assert.ok(metDienst.length > 0,
    'geen enkele knop noemt de netcongestieanalyse, terwijl die vlag aan staat. '
    + 'Dan belooft de vlag iets wat nergens wordt aangeboden.');

  /* En die knoppen dragen geen waarde uit de bron in hun tekst. */
  for (const r of metDienst) {
    for (const w of BRONWAARDEN) {
      assert.ok(!(r.ctaTekst || '').includes(w), `${r.url}: de knoptekst draagt een bronwaarde`);
    }
  }
});

test('het KLANTRAPPORT mag die waarden wél dragen — de grens loopt per gebruiksvorm', async () => {
  /* Zonder deze kant leest de poort hierboven als "deze waarden mogen nergens
     staan", en dat is onjuist: in een klantrapport mogen ze, en daar staan ze
     ook. De grens is de GEBRUIKSVORM en niet het bestand. */
  const { PER_GEBRUIKSVORM, GEBRUIKSVORM, TOESTEMMING } = await import('../../rapport/capaciteit/bron.mjs');
  assert.equal(PER_GEBRUIKSVORM[GEBRUIKSVORM.KLANTRAPPORT].uitkomst, TOESTEMMING.TOEGESTAAN);
  assert.equal(PER_GEBRUIKSVORM[GEBRUIKSVORM.SEO_PAGINA].uitkomst, TOESTEMMING.GEWEIGERD);
  assert.equal(
    PER_GEBRUIKSVORM[GEBRUIKSVORM.COMMERCIELE_DIENSTAANBIEDING].uitkomst,
    TOESTEMMING.TOEGESTAAN,
  );

  /* En de weigering bij SEO_PAGINA mag niet opnieuw een uitspraak over de vlag
     doen: dat was de vermenging van C en A die deze ronde is gecorrigeerd. */
  const v = PER_GEBRUIKSVORM[GEBRUIKSVORM.SEO_PAGINA].voorwaarde;
  assert.ok(!/blijft dus UIT/i.test(v),
    'de voorwaarde bij SEO_PAGINA doet weer een uitspraak over de vlag; dat is C gebruiken om A '
    + 'te verbieden');
  assert.match(v, /dienstnaam en geen gegeven/,
    'de voorwaarde hoort het onderscheid tussen dienstnaam en gegeven te benoemen');
});

test('uitvoer/ staat met opzet BUITEN deze poort', () => {
  /* Gegenereerde rapporten dragen de status met cijfers, en dat MAG. Zou
     `uitvoer` ooit uit de uitsluitingslijst verdwijnen, dan wordt deze poort
     rood op precies het bestand dat het goed doet — en dan is de neiging om de
     poort te versoepelen in plaats van de lijst te herstellen. */
  assert.ok(OVERSLAAN.has('uitvoer'), 'uitvoer hoort overgeslagen te worden');
  const map = join(WORTEL, 'uitvoer');
  if (!existsSync(map)) return;
  assert.ok(!openbareHtml().some((b) => b.startsWith('uitvoer/')),
    'er is toch HTML uit uitvoer/ in de openbare verzameling beland');
});
