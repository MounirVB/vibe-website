/* ============================================================================
   TOETS — ONDERDEEL 18 GAAT OVER GEO, EN ONDERDEEL 6 OVER DE ATTRIBUTIE
   ----------------------------------------------------------------------------
   TWEE GEMETEN GATEN IN DE ZIP VAN §79, en beide zijn een ETIKETVAL: de map
   heet naar een onderwerp en draagt iets anders.

   1 · `18-geo-implementatie` DROEG UITSLUITEND SEO.
       Gemeten inhoud: `historische-urls.json`, `seo-architectuur.md` (waarvan
       het GEO-deel de geografische datapijplijn is) en
       `seo-meetplan-en-analytics.md` (GTM, Clarity, Meta Pixel,
       GSC-indexatie — nul regels over AI-zoekomgevingen). §79 regel 2029
       vraagt "GEO-implementatie", en §25 bedoelt daarmee twaalf
       verplichtingen die over antwoordmachines gaan, niet over Google-posities.
       De homoniemval: 'geo' als geografie tegenover 'GEO' als Generative
       Engine Optimization.

       EN DE LAAG BESTAAT WEL. `scripts/geo/monitoringsplan.mjs`,
       `data/zichtbaarheid/monitoringsplan.json` en zes toetsbundels onder
       `scripts/geo/test/` — waaronder een dekkingsbundel voor §25. Die stond
       alleen niet in het pakket.

   2 · DE ATTRIBUTIEKETEN STOND NERGENS IN DE OPLEVERING.
       Gemeten: geen enkel bestand buiten `scripts/seo/analytics/` importeerde
       `keten.mjs`, en van de zevenendertig mappen in de ZIP droeg er geen één
       een attributiemeting. §6 vraagt per onderdeel of het is aangesloten,
       wordt gebruikt en commercieel bruikbaar is; een laag met nul aanroepers
       buiten zijn eigen map is in dit project drie keer eerder aangetroffen.

   DE NOEMER KOMT UIT DE OPDRACHT EN UIT DE LAAG ZELF. De tien punten van §25
   worden hier uit `01-opdracht-final-completion.md` gesneden, en de schakels
   uit `SCHAKELS` in keten.mjs. Geen van beide lijsten staat in dit bestand:
   een derde exemplaar zou de eerste twee kunnen laten uiteenlopen zonder dat
   iets rood wordt.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

import { ONDERDELEN } from '../eindoplevering.mjs';
import { SCHAKELS } from '../seo/analytics/keten.mjs';

const WORTEL = resolve(import.meta.dirname, '..', '..');
const OPDRACHT = join(WORTEL, 'docs', 'strategisch-dossier', '01-opdracht-final-completion.md');

/** Het blok van §25 uit de opdracht, zonder de kop. */
function blok25() {
  const regels = readFileSync(OPDRACHT, 'utf8').split('\n');
  const start = regels.findIndex((r) => /^##\s*25\./.test(r));
  assert.notEqual(start, -1, 'paragraaf 25 staat niet in de opdracht; dan meet deze bundel niets');
  const rest = regels.slice(start + 1);
  const eind = rest.findIndex((r) => /^##\s/.test(r));
  return eind === -1 ? rest : rest.slice(0, eind);
}

/** De tien punten die §25 onder "Realiseer:" opsomt, uit de opdracht zelf. */
function punten25() {
  return blok25()
    .filter((r) => /^-\s+\S/.test(r))
    .map((r) => r.replace(/^-\s+/, '').replace(/\.\s*$/, '').trim());
}

/** De losse normatieve zinnen van §25 — zij horen bij de verplichtingen. */
function losse25() {
  return blok25().filter((r) => /^[A-Z]/.test(r) && /\.\s*$/.test(r)).map((r) => r.trim());
}

/** Vult één onderdeel in een wegwerpmap en geeft de bestanden met hun inhoud. */
function vul(nr) {
  const o = ONDERDELEN.find((x) => x.nr === nr);
  assert.ok(o, `onderdeel ${nr} staat niet in het script`);
  const map = mkdtempSync(join(tmpdir(), `vibe-onderdeel${nr}-`));
  try {
    o.vul(map);
    const uit = [];
    const loop = (m, voor = '') => {
      for (const naam of readdirSync(m).sort()) {
        const vol = join(m, naam);
        if (statSync(vol).isDirectory()) loop(vol, `${voor}${naam}/`);
        else uit.push({ naam: `${voor}${naam}`, tekst: readFileSync(vol, 'utf8') });
      }
    };
    loop(map);
    return { naam: o.naam, bestanden: uit, alles: uit.map((b) => b.tekst).join('\n') };
  } finally {
    rmSync(map, { recursive: true, force: true });
  }
}

/* ==========================================================================
   1 · ONDERDEEL 18 — GEO-IMPLEMENTATIE
   ========================================================================== */
describe('18-geo-implementatie draagt een GEO-dossier en niet alleen SEO', () => {
  const inhoud = vul(18);

  test('de GEO-laag bestaat in deze werkboom — anders is er niets op te leveren', () => {
    /* Zonder deze regel zou een leeg onderdeel hieronder als "de laag
       ontbreekt nu eenmaal" kunnen worden gelezen. Gemeten: hij bestaat. */
    assert.ok(existsSync(join(WORTEL, 'scripts', 'geo', 'monitoringsplan.mjs')),
      'scripts/geo/monitoringsplan.mjs bestaat niet');
    assert.ok(existsSync(join(WORTEL, 'data', 'zichtbaarheid', 'monitoringsplan.json')),
      'data/zichtbaarheid/monitoringsplan.json bestaat niet');
  });

  test('het onderdeel heet naar GEO en levert bestanden op', () => {
    assert.equal(inhoud.naam, 'geo-implementatie');
    assert.ok(inhoud.bestanden.length > 0, 'onderdeel 18 levert geen enkel bestand op');
  });

  test('het monitoringsplan van §25 regel 800 zit erin', () => {
    const namen = inhoud.bestanden.map((b) => b.naam);
    assert.ok(namen.some((n) => /monitoringsplan/i.test(n)),
      `geen monitoringsplan in onderdeel 18. Aanwezig: ${namen.join(', ')}. §25 regel 800 vraagt een `
      + 'REPRODUCEERBAAR monitoringsplan voor zichtbaarheid in zoekmachines EN AI-zoekomgevingen.');
  });

  test('de uitgevoerde controle van het monitoringsplan zit erin, met haar uitkomst', () => {
    /* Een plan zonder uitslag is een document. §60 zegt het voor herstel en
       §25 bedoelt het voor zichtbaarheid: een beschreven procedure zonder
       testbewijs is onvoldoende. */
    assert.match(inhoud.alles, /CONTROLE\s*=\s*(PASS|FAIL)/,
      'de uitkomst van `node scripts/geo/monitoringsplan.mjs` staat niet in het onderdeel');
    assert.match(inhoud.alles, /afdruk\s+[0-9a-f]{8}/,
      'de afdruk van het planbestand staat er niet; zonder afdruk is een tweede ronde niet met de '
      + 'eerste te vergelijken');
  });

  test('het onderdeel noemt AI-zoekomgevingen — dat is wat GEO van SEO scheidt', () => {
    assert.match(inhoud.alles, /AI-zoekomgeving|antwoordmachine/i,
      'nergens in onderdeel 18 komt een antwoordmachine of AI-zoekomgeving voor. Dan draagt een map '
      + 'met een GEO-etiket SEO-inhoud, en dat is de homoniemval van §25.');
  });

  test('elk van de tien punten van §25 wordt in het onderdeel genoemd', () => {
    const punten = punten25();
    assert.ok(punten.length >= 10, `§25 leverde ${punten.length} punten; dan is er geen noemer`);
    const laag = inhoud.alles.toLowerCase();
    const ontbreekt = punten.filter((p) => !laag.includes(p.toLowerCase()));
    assert.deepEqual(ontbreekt, [],
      `onderdeel 18 noemt deze §25-punten niet: ${ontbreekt.join(' | ')}`);
  });

  test('het onderdeel zegt WAAR elk punt is gemeten, en liegt niet over de stand', () => {
    /* Een opsomming van tien punten zonder vindplaats is een inhoudsopgave.
       Elk punt hoort een bestand of een toetsbundel te noemen. */
    assert.match(inhoud.alles, /scripts\/geo\/test\//,
      'het onderdeel verwijst naar geen enkele §25-toetsbundel; dan is de dekking niet na te lopen');
    assert.ok(/NIET GEDEKT|niet volledig|GEDEELTELIJK|ONGEDEKT/i.test(inhoud.alles)
      || /\bPASS\b/.test(inhoud.alles),
      'het onderdeel noemt per punt geen stand; een dossier zonder standen leest als "alles klaar"');
  });

  test('de twee noemers worden met GETELDE getallen uitgelegd, en de derde zin benoemd', () => {
    /* DE TEGENSPRAAK UIT HET REGISTER, EN MIJN EIGEN MISREKENING ERBIJ. De
       dekkingsanalyses zetten "2 van de 12" en "zes van de tien" naast elkaar.
       Mijn eerste telling kwam op DERTIEN uit — tien opsommingspunten plus
       drie losse zinnen — en op die grond zou de twaalf niet na te rekenen
       zijn. Dat was de telling en niet de paragraaf: de derde losse zin stelt
       vast DAT GEO bindend is en spreekt geen verplichting uit.

       Een patroon kan dat verschil niet zien, en daarom moet het document het
       BENOEMEN in plaats van een getal te poneren. Deze regel eist dat het
       document beide getelde aantallen draagt — zodat zij meelopen als de
       paragraaf verandert — en dat het de derde zin uitlegt. */
    const n = punten25().length;
    const l = losse25().length;
    const doc = inhoud.bestanden.find((b) => b.naam === 'geo-implementatie.md');
    assert.ok(doc, 'geo-implementatie.md ontbreekt in het onderdeel');
    assert.ok(doc.tekst.includes(`**${n}**`) && doc.tekst.includes(`**${l}**`),
      `het document noemt de getelde aantallen (${n} opsommingspunten, ${l} losse zinnen) niet; `
      + 'dan lopen zij niet mee als §25 verandert');
    assert.match(doc.tekst, /derde losse zin/,
      'het document legt niet uit waarom de noemer twaalf is en niet dertien; dan staan er twee '
      + 'getallen naast elkaar zonder dat de lezer de splitsing kan nalopen');
    assert.ok(doc.tekst.includes(`op ${n + l} uit`),
      `het document benoemt de naïeve telling (${n + l}) niet als zodanig`);
  });

  test('de SEO-stukken blijven erin staan, maar als SEO benoemd', () => {
    /* §5: verwijder geen oorspronkelijke functionaliteit. De drie SEO-bestanden
       die er stonden, blijven — maar de map moet zeggen wat SEO is en wat GEO,
       anders is de etiketval alleen verplaatst. */
    const namen = inhoud.bestanden.map((b) => b.naam);
    for (const bestand of ['seo-architectuur.md', 'seo-meetplan-en-analytics.md', 'historische-urls.json']) {
      assert.ok(namen.some((n) => n.endsWith(bestand)),
        `${bestand} is uit onderdeel 18 verdwenen; dat is een verlies en geen reparatie`);
    }
    assert.match(inhoud.alles, /SEO/,
      'het onderdeel maakt het verschil tussen SEO en GEO nergens expliciet');
  });
});

/* ==========================================================================
   2 · ONDERDEEL 6 — DE ATTRIBUTIEKETEN
   ========================================================================== */
describe('06-commerciele-keten draagt de attributieketen', () => {
  const inhoud = vul(6);

  /* DE ASSERTIES GAAN OVER HET ATTRIBUTIEBESTAND EN NIET OVER DE HELE MAP, en
     dat is een correctie op mijn eigen eerste versie van deze bundel: woorden
     als 'landingspagina' en 'aanvraag' komen ook in
     `commerciele-acceptatie.md` voor, dus een zoektocht over alle bestanden
     stond groen vóór er één regel attributie in het pakket zat. Een toets die
     per ongeluk groen staat, is erger dan geen toets. */
  const attributie = inhoud.bestanden.find((b) => /attributie/i.test(b.naam));

  test('het onderdeel levert een eigen attributiebestand op', () => {
    assert.equal(inhoud.naam, 'commerciele-keten');
    assert.ok(inhoud.bestanden.length > 0, 'onderdeel 6 levert geen enkel bestand op');
    assert.ok(attributie,
      'er is geen bestand met "attributie" in de naam. Aanwezig: '
      + `${inhoud.bestanden.map((b) => b.naam).join(', ')}`);
  });

  test('elke schakel uit het register staat in dat bestand', () => {
    assert.ok(SCHAKELS.length > 0, 'het schakelregister is leeg; dan meet deze toets niets');
    assert.ok(attributie, 'geen attributiebestand om in te kijken');
    const ontbreekt = SCHAKELS.filter((s) => !attributie.tekst.includes(s.van) || !attributie.tekst.includes(s.naar));
    assert.deepEqual(ontbreekt.map((s) => `${s.nr} ${s.van}→${s.naar}`), [],
      'deze attributieschakels staan niet in het attributiebestand');
  });

  test('per schakel staat het VELD erbij dat hem draagt', () => {
    /* Zonder het veld is een schakel een naam. De bewijsregel noemt het
       bestand en de regel waar dat veld wordt gezet; dat is wat §6 met
       "aangesloten" bedoelt. */
    assert.ok(attributie, 'geen attributiebestand om in te kijken');
    const zonderVeld = SCHAKELS
      .filter((s) => s.veld)
      .filter((s) => !attributie.tekst.includes(s.veld));
    assert.deepEqual(zonderVeld.map((s) => `${s.nr} ${s.veld}`), [],
      'van deze schakels staat het dragende veld niet in de oplevering');
    /* En het BEWIJS: het bestand en de regel waar het veld wordt gezet. */
    const zonderBewijs = SCHAKELS
      .filter((s) => s.bewijs)
      .filter((s) => !attributie.tekst.includes(s.bewijs));
    assert.deepEqual(zonderBewijs.map((s) => s.nr), [],
      'van deze schakels staat de bewijsregel niet in de oplevering');
  });

  test('het verschil tussen een BREUK en NIET VAN TOEPASSING staat erin', () => {
    /* VALKUIL 4 EN 7 IN ÉÉN: 'niet van toepassing' is geen breuk, en een
       oplevering die het als breuk presenteert, verliest het vertrouwen in de
       rest van de meting. Het aantal schakels dat door ontwerp niet sluit,
       komt uit het register — nul is daar een geldige uitkomst, en dan hoort
       er te staan dat een lege waarde dus wél een breuk is. */
    assert.ok(attributie, 'geen attributiebestand om in te kijken');
    assert.match(attributie.tekst, /niet van toepassing/i,
      'het onderscheid tussen een breuk en niet-van-toepassing staat nergens');
    assert.match(attributie.tekst, /breuk/i, 'het woord breuk komt nergens voor');
  });

  test('de oplevering zegt hoe de attributie zelf te meten is', () => {
    assert.ok(attributie, 'geen attributiebestand om in te kijken');
    assert.match(attributie.tekst, /scripts\/seo\/analytics\/keten\.mjs/,
      'het onderdeel noemt de opdracht niet waarmee de attributieketen te meten is; dan is de laag '
      + 'nog steeds alleen vindbaar voor wie hem al kent');
    assert.match(attributie.tekst, /--opslag/,
      'de opdracht staat er zonder de vlag die zij nodig heeft; zonder opslagwortel weigert de CLI');
  });
});
