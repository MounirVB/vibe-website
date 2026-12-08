/* ============================================================================
   TOETSEN — DE OVERLAPMAATSTAF EN HAAR DREMPELS
   ----------------------------------------------------------------------------
   Deze toetsen houden twee dingen vast die anders stil wegglijden:

   1 · DE DEFINITIE. Als de shingles hier anders worden gemaakt dan in poort 11
       van `scripts/seo/audit.mjs`, staan er twee cijfers voor hetzelfde begrip
       in de repository en weet niemand welke de release tegenhoudt.
   2 · DE DREMPELS. Zij zijn gekalibreerd op twee populaties in dit corpus. Een
       drempel die buiten de gemeten band schuift, is geen drempel meer maar een
       voorkeur.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  WORTEL, SHINGLELENGTE, POORT11, PILOTDREMPEL, KERNSIGNAAL_DREMPEL,
  KERNSIGNAAL_SHINGLELENGTE, KERNSIGNAAL_BAND, GEBIEDSNIVEAUS,
  shingles, shinglesVanHtml, jaccard, dekking, mainVan, tekstVan,
  bestaandePaginas, corpusShingles, feitenNietElders, kannibalisatie, kernsignaal,
} from '../overlap.mjs';

/* ------------------------------------------------------ 1 · de definitie */

test('de shinglelengte is vijf, zoals poort 11', () => {
  assert.equal(SHINGLELENGTE, 5);
});

test('shingles maakt elke reeks van vijf opeenvolgende woorden, en niet meer', () => {
  const s = shingles('een twee drie vier vijf zes');
  assert.deepEqual([...s].sort(), ['een twee drie vier vijf', 'twee drie vier vijf zes']);
});

test('een tekst van minder dan vijf woorden levert geen enkele shingle', () => {
  assert.equal(shingles('een twee drie vier').size, 0);
});

test('tekstVan haalt script, style, tags en entiteiten weg', () => {
  const html = '<p>een <b>twee</b> &amp; drie</p><script>kwaad()</script><style>p{}</style>';
  assert.equal(tekstVan(html), 'een twee drie');
});

test('mainVan pakt de inhoud van main en niets eromheen', () => {
  assert.equal(mainVan('<header>x</header><main id="a">kern</main><footer>y</footer>'), 'kern');
});

test('jaccard en dekking zijn nul bij een lege verzameling', () => {
  assert.equal(jaccard(new Set(), new Set(['a'])), 0);
  assert.equal(dekking(new Set(['a']), new Set()), 0);
});

test('jaccard van een verzameling met zichzelf is één, dekking ook', () => {
  const a = shingles('een twee drie vier vijf zes zeven');
  assert.equal(jaccard(a, a), 1);
  assert.equal(dekking(a, a), 1);
});

test('dekking is de deling door de KLEINSTE en loopt dus hoger op dan jaccard', () => {
  const klein = shingles('een twee drie vier vijf');
  const groot = shingles('een twee drie vier vijf zes zeven acht negen tien');
  assert.equal(dekking(klein, groot), 1, 'de kleine zit volledig in de grote');
  assert.ok(jaccard(klein, groot) < 0.2, `jaccard was ${jaccard(klein, groot)}`);
});

/* -------------------------------------- 2 · pariteit met poort 11 van audit */

test('de maat van poort 11 is niet GELIJK aan die van audit.mjs maar DEZELFDE', async () => {
  /* DEZE TOETS LAS DE BRONCODE VAN audit.mjs ALS TEKST, op `const DREMPEL =
     0.6;`, op de vijfwoordlus en op `dekking > 0.85`. De grond stond erboven:
     "Geen gedeelde module: poort 11 zit midden in audit.mjs en is niet
     geëxporteerd."

     DIE GROND IS VERVALLEN. audit.mjs exporteert `POORT11_DREMPELS` en deze
     module leest hem; er is één definitie van de drie getallen. Daarmee is deze
     toets niet meer de brug tussen twee kopieën maar de bewaker van de
     koppeling, en dat is een sterkere eis: een tekstvergelijking kan alleen
     melden DAT twee kopieën uiteenlopen, identiteit maakt uiteenlopen onmogelijk.

     EN DIT IS PRECIES DE TOETS DIE DE REPARATIE TEGENHIELD. Hij eiste de
     LITERAAL `0.6` in audit.mjs, dus hield hij de dubbeling vast die hij
     bewaakte: wie de twee samenvoegde, maakte hem rood. Een toets hoort de
     EIGENSCHAP te meten — één maat, overal dezelfde — en niet de vindplaats van
     een getal.

     DE JACCARDFORMULE BLIJFT WEL OP TEKST GETOETST, en met reden: dat is geen
     constante maar een berekening in de body van de poort. Daar is niets te
     delen, dus is de tekst het enige wat er over te zeggen valt. */
  const audit = await import(new URL('../../audit.mjs', import.meta.url));

  assert.equal(POORT11.jaccard, audit.POORT11_DREMPELS.jaccard,
    'overlap.mjs houdt een andere jaccarddrempel aan dan poort 11');
  assert.equal(POORT11.dekking, audit.POORT11_DREMPELS.dekking,
    'overlap.mjs houdt een andere dekkingsdrempel aan dan poort 11');
  assert.equal(SHINGLELENGTE, audit.POORT11_DREMPELS.shingelengte,
    'overlap.mjs maakt reeksen van een andere lengte dan poort 11');

  /* DE MAAT MOET OOK ERGENS OP STAAN. Zonder deze regel zou de toets groen
     blijven als beide op `undefined` kwamen te staan: dan zijn ze identiek en
     zegt niets meer iets. */
  for (const [naam, waarde] of Object.entries(audit.POORT11_DREMPELS)) {
    assert.equal(typeof waarde, 'number', `POORT11_DREMPELS.${naam} is geen getal`);
    assert.ok(waarde > 0, `POORT11_DREMPELS.${naam} is niet positief`);
  }

  const code = readFileSync(join(WORTEL, 'scripts', 'seo', 'audit.mjs'), 'utf8');
  assert.match(
    code,
    /const jaccard = gedeeld \/ \(sa\.size \+ sb\.size - gedeeld\)/,
    'poort 11 rekent de jaccard anders'
  );
});

test('shinglesVanHtml reproduceert op een echte pagina de maat van poort 11', () => {
  /* Eén bestaande pagina, met de hand nagerekend langs de stappen van poort 11:
     main → tekst → kleine letters → splitsen op ruimte → vijfwoordreeksen. */
  const html = readFileSync(join(WORTEL, 'regios', 'gelderland', 'arnhem.html'), 'utf8');
  const woorden = tekstVan(mainVan(html)).toLowerCase().split(' ').filter(Boolean);
  const naPoort11 = new Set();
  for (let i = 0; i + 5 <= woorden.length; i++) naPoort11.add(woorden.slice(i, i + 5).join(' '));
  const hier = shinglesVanHtml(html);
  assert.equal(hier.size, naPoort11.size);
  assert.equal(jaccard(hier, naPoort11), 1);
});

/* -------------------------------------------- 3 · de drempels in hun band */

test('de pilotdrempel ligt in de lege band tussen eigen onderwerp en sjabloonfamilie', () => {
  assert.ok(
    PILOTDREMPEL.jaccard > PILOTDREMPEL.eigen_onderwerp_max_jaccard,
    'de drempel laat geen enkele bestaande pagina met een eigen onderwerp vallen'
  );
  assert.ok(
    PILOTDREMPEL.jaccard < PILOTDREMPEL.sjabloonfamilie_min_jaccard,
    'de drempel weigert de sjabloonfamilie'
  );
  assert.ok(
    PILOTDREMPEL.dekking > PILOTDREMPEL.eigen_onderwerp_max_dekking
      && PILOTDREMPEL.dekking < PILOTDREMPEL.sjabloonfamilie_min_dekking,
    'de dekkingsdrempel ligt niet in haar band'
  );
});

test('de pilotdrempel is strenger dan poort 11, en strenger dan de weerlegde as', () => {
  assert.ok(PILOTDREMPEL.jaccard < POORT11.jaccard);
  assert.ok(
    PILOTDREMPEL.jaccard < PILOTDREMPEL.weerlegde_as_min_jaccard,
    'een nieuwe pagina mag niet in de band komen van de laag die 29 klikken opleverde'
  );
});

test('de kernsignaaldrempel ligt tussen de twee gemeten banden', () => {
  assert.equal(KERNSIGNAAL_SHINGLELENGTE, 3);
  assert.ok(KERNSIGNAAL_DREMPEL > KERNSIGNAAL_BAND.eigen_onderwerp_p95);
  assert.ok(KERNSIGNAAL_DREMPEL < KERNSIGNAAL_BAND.zelfde_onderwerp_min);
});

test('de drempel voor eigen feiten is drie en wordt niet stil verlaagd', () => {
  assert.equal(PILOTDREMPEL.min_eigen_feiten, 3);
});

/* ----------------------------------------------------- 4 · tegen het corpus */

test('het corpus is PRECIES de pagina’s met een bestand uit de classificatie', () => {
  /* HIER STOND `assert.equal(bestaandePaginas().length, 448)`, EN DAT WAS HET
     VERKEERDE SOORT TOETS. Op 5 december 2026 kwamen er twee kennisartikelen
     bij — kennis/warmtepomp-en-piekvermogen en
     kennis/klimaatinstallatie-en-koellast — en deze toets werd rood op een
     uitbreiding die hij niet hoort tegen te houden. Een pagina erbij is geen
     regressie; een pagina die STIL uit het corpus valt is dat wel, want dan
     wordt de duplicaatpoort tegen minder gemeten dan hij zegt.
     Daarom staat hier nu de EIGENSCHAP: het corpus is wat de classificatie zegt
     dat het is, en vrijwel elk bestand is ook werkelijk gelezen. De verwachting
     komt uit data/seo/paginaclassificatie.json en niet uit dit bestand. */
  const uitRegister = JSON.parse(
    readFileSync(join(WORTEL, 'data', 'seo', 'paginaclassificatie.json'), 'utf8')
  ).paginas.filter((p) => p.bestand);
  assert.ok(uitRegister.length > 0, 'de classificatie noemt geen enkel bestand');
  assert.equal(bestaandePaginas().length, uitRegister.length);
  assert.deepEqual(
    bestaandePaginas().map((p) => p.route).sort(),
    uitRegister.map((p) => p.route).sort()
  );
  /* EN ZE WORDEN OOK GELEZEN. Een corpus dat de helft van zijn bestanden niet
     van schijf krijgt, meet niets; de marge van acht is de stand waarop de
     drempel van `PILOTDREMPEL` is gekalibreerd. */
  assert.ok(corpusShingles().size >= uitRegister.length - 8,
    `${corpusShingles().size} van de ${uitRegister.length} pagina's gelezen`);
});

/* ============================================================================
   HET BESTAANDE FEIT WORDT UIT HET CORPUS GELEZEN EN NIET OPGESCHREVEN
   ----------------------------------------------------------------------------
   HIER STOND DE LETTERLIJKE TEKST "Energie-infrastructuur voor bedrijven in
   Arnhem", met de toelichting "dat is de h1 van /regios/gelderland/arnhem".
   Dat was een GEPINDE VINDPLAATS, en op 6 december 2026 heeft zij precies de
   reparatie tegengehouden die zij moest bewaken: G-482f7456 gaf elke
   gemeentepagina een eigen H1 op een gemeten lokaal feit — de oude H1 was op
   343 pagina's hetzelfde — en toen was die tekenreeks niet meer in het corpus
   te vinden. De toets werd rood op een corpus dat RIJKER was geworden.

   WAT ER TE BEWAKEN IS, is de EIGENSCHAP: `feitenNietElders()` laat een feit
   vallen dat al ergens op een bestaande pagina staat, en hij vergelijkt
   letterlijk en in kleine letters. Het feit waarmee dat wordt gemeten, komt nu
   UIT HET CORPUS: de H1 van een echte bestaande pagina, op het moment van
   toetsen gelezen. Daarmee blijft de toets kloppen als de pagina's veranderen,
   en wordt hij nog steeds rood zodra `feitenNietElders()` ophoudt het corpus te
   lezen — want dan komt het gelezen feit er wél door.

   DE KOP MOET LANG GENOEG ZIJN OM EEN SHINGLE TE VORMEN. `SHINGLELENGTE` is
   vijf, dus een H1 van vier woorden levert geen enkele shingle en kan per
   definitie niet "elders" staan. De keuze zoekt daarom de eerste H1 met
   minstens vijf woorden, en meldt het als die er niet is in plaats van groen te
   staan op een niet-uitgevoerde meting.
   ========================================================================== */
function eenBestaandeKop() {
  for (const p of bestaandePaginas()) {
    let html;
    try {
      html = readFileSync(join(WORTEL, p.bestand ?? p.pad ?? ''), 'utf8');
    } catch {
      continue;
    }
    const m = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    if (!m) continue;
    const kop = tekstVan(m[1]).trim();
    if (kop.split(/\s+/).filter(Boolean).length >= SHINGLELENGTE) {
      return { kop, route: p.route };
    }
  }
  return null;
}

test('feitenNietElders ziet een feit dat al op een bestaande pagina staat', () => {
  const gelezen = eenBestaandeKop();
  assert.ok(gelezen,
    'geen enkele bestaande pagina levert een H1 van minstens vijf woorden; dan is deze '
    + 'eigenschap niet gemeten');
  const uit = feitenNietElders([
    gelezen.kop,
    'zqx-een-tekst-die-nergens-in-dit-corpus-voorkomt-4821',
  ]);
  assert.deepEqual(uit, ['zqx-een-tekst-die-nergens-in-dit-corpus-voorkomt-4821'],
    `de H1 van ${gelezen.route} ("${gelezen.kop}") staat in het corpus en hoort te vervallen`);
});

test('feitenNietElders vergelijkt letterlijk en in kleine letters, zonder synonymie', () => {
  const gelezen = eenBestaandeKop();
  assert.ok(gelezen, 'geen bruikbare H1 in het corpus');
  const uit = feitenNietElders([gelezen.kop.toUpperCase()]);
  assert.deepEqual(uit, [], 'hoofdletters mogen geen nieuw feit maken');
});

/* ------------------------------------------------- 5 · de kannibalisatieregels */

const kaleKandidaat = {
  url: '/een-route-die-niet-bestaat-7781',
  titel: 'Een volstrekt eigen titel over zqx vierenveertig',
  h1: 'Een volstrekt eigen kop over zqx vierenveertig',
  beschrijving: 'Een beschrijving met woorden die hier nergens anders staan: zqx vierenveertig.',
  intentie_primair: 'zqx vierenveertig',
  rapportagetype: null,
  geografie: { niveau: 'land', naam: 'Nederland', plaats: null },
};

test('een kandidaat met een volstrekt eigen kernsignaal botst met niets', () => {
  assert.deepEqual(kannibalisatie(kaleKandidaat), []);
});

test('een kandidaat op een bestaande url wordt geweigerd met regel URL_BESTAAT', () => {
  const b = kannibalisatie({ ...kaleKandidaat, url: '/regios/gelderland/arnhem' });
  assert.ok(b.some((x) => x.regel === 'URL_BESTAAT' && x.url === '/regios/gelderland/arnhem'));
});

test('hetzelfde aanbod op hetzelfde gebied botst, ook op een andere url', () => {
  const b = kannibalisatie({
    ...kaleKandidaat,
    url: '/netbeheerders/liander/arnhem',
    rapportagetype: 'gebiedsrapportage',
    geografie: { niveau: 'gemeente', naam: 'Arnhem', plaats: null },
  });
  /* DE EIGENSCHAP IS DAT DE GEMEENTEPAGINA ERBIJ ZIT, en niet dat zij de EERSTE
     is. Hier stond `raak.url === '/regios/gelderland/arnhem'`, en dat hield
     zolang Arnhem één pagina op gemeenteniveau had. Op 8 december 2026 zijn er
     terreinpagina's bijgekomen die in de classificatie óók niveau `gemeente`
     met naam `Arnhem` dragen — /bedrijventerreinen/arnhem/het-broek staat nu
     vooraan. Dat is geen defect: het is precies wat de regel moet vinden, en
     welke van de botsingen eerst in de lijst staat, hangt aan de leesvolgorde
     van de classificatie. */
  const treffers = b.filter((x) => x.regel === 'ZELFDE_AANBOD_ZELFDE_GEBIED');
  assert.ok(treffers.length, 'de gemeentepagina van Arnhem had moeten botsen');
  assert.ok(
    treffers.some((x) => x.url === '/regios/gelderland/arnhem'),
    `de gemeentepagina van Arnhem zit niet bij de ${treffers.length} botsing(en): `
    + treffers.map((x) => x.url).slice(0, 5).join(', ')
  );
});

test('op niveau land geldt de gebiedsregel NIET — anders botst elke nationale pagina', () => {
  /* Elke nationale pagina draagt geografie.naam 'Nederland'. Zou de
     gebiedsregel daar gelden, dan weigert hij elke nieuwe nationale kandidaat
     met een bestaand rapportagetype, om een reden die niets met het onderwerp
     te maken heeft. */
  assert.equal(GEBIEDSNIVEAUS.has('land'), false);
  assert.equal(GEBIEDSNIVEAUS.has('geen'), false);
  const b = kannibalisatie({ ...kaleKandidaat, rapportagetype: 'batterijverkenning' });
  assert.deepEqual(b.filter((x) => x.regel === 'ZELFDE_AANBOD_ZELFDE_GEBIED'), []);
});

test('een kandidaat met de titel en kop van een bestaande pagina botst op het kernsignaal', () => {
  const arnhem = bestaandePaginas().find((p) => p.url === '/regios/gelderland/arnhem');
  const b = kannibalisatie({
    url: '/een-andere-route-8821',
    titel: arnhem.titel,
    h1: arnhem.h1,
    beschrijving: arnhem.beschrijving,
    intentie_primair: arnhem.intentie_primair,
    rapportagetype: null,
    geografie: { niveau: 'land', naam: 'Nederland', plaats: null },
  });
  const raak = b.find((x) => x.regel === 'ZELFDE_KERNSIGNAAL');
  assert.ok(raak, 'een kopie van titel, h1 en beschrijving moet botsen');
  assert.ok(raak.jaccard > KERNSIGNAAL_DREMPEL);
});

test('kannibalisatie kan ook tegen een eigen lijst lopen, niet alleen tegen het corpus', () => {
  const eigen = [{ ...kaleKandidaat, url: '/eerder-goedgekeurd-1' }];
  const b = kannibalisatie({ ...kaleKandidaat, url: '/nummer-twee' }, { tegen: eigen });
  assert.ok(b.some((x) => x.regel === 'ZELFDE_KERNSIGNAAL' && x.url === '/eerder-goedgekeurd-1'));
});

test('kernsignaal gebruikt titel, h1, beschrijving en intentie — en niet de url', () => {
  const t = kernsignaal({
    titel: 'a', h1: 'b', beschrijving: 'c', intentie_primair: 'd', url: '/moet-er-niet-in',
  });
  assert.equal(t, 'a · b · c · d');
});
