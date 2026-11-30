/* ============================================================================
   TOETSEN · HET BRONREGISTER VAN DE GEBIEDSPROFIELEN
   ----------------------------------------------------------------------------
   Deze toetsen raken GEEN netwerk. Zij toetsen drie dingen:

     1. dat elke gemeten route een bronnaam draagt die `licentiepoort.mjs` kan
        plaatsen. Dat is geen vormkwestie: L1 weigert het hele document bij een
        onbekende bronnaam, en die fout kwam in deze ronde werkelijk voor —
        'PDOK BAG (ATOM downloadservice)' matchte op geen enkel patroon;
     2. dat de kostenraming alleen uit GEMETEN eenheden komt en anders weigert;
     3. dat de momentgrendel van §20 dicht zit: een route die met het aantal
        objecten meeschaalt, mag niet per rapportage draaien.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROUTES, KOSTEN, MOMENT, OBJECTSOORT, NOEMERWOORD, kostenraming, mag, routesVoorVeld } from '../bronmeting.mjs';
import { sleutelVoor } from '../../licentiepoort.mjs';
import { RECHTEN } from '../../bronnen.mjs';

/* De twee LOKALE registers in ROUTES dragen getallen over een bestand dat in
   deze repo staat. Zulke getallen horen niet met de hand te worden onderhouden;
   daarom leest deze suite het bestand en houdt zij de route ertegen aan. */
const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const bestand = (pad) => join(WORTEL, pad);

test('elke route draagt een id dat gelijk is aan zijn sleutel', () => {
  for (const [sleutel, r] of Object.entries(ROUTES)) {
    assert.equal(r.id, sleutel, `route ${sleutel} draagt id '${r.id}'`);
  }
});

test('elke bronnaam van een route die een VELD vult, is door L1 te plaatsen', () => {
  const onbekend = [];
  for (const r of Object.values(ROUTES)) {
    if (!(r.vult || []).length) continue;
    const s = sleutelVoor(r.bronnaam);
    if (!s) { onbekend.push(`${r.id}: '${r.bronnaam}'`); continue; }
    if (s.startsWith('_')) continue;
    if (!RECHTEN[s]) onbekend.push(`${r.id}: '${r.bronnaam}' → '${s}' staat niet in RECHTEN`);
  }
  assert.deepEqual(onbekend, [], `L1 kan deze bronnamen niet plaatsen: ${onbekend.join('; ')}`);
});

/* Het AHN is het gemeten geval: BRONSLEUTEL kent er geen patroon voor en
   RECHTEN geen post — `adapters/ahn.mjs` draagt zijn eigen RECHTEN_AHN. Zolang
   die route geen veld vult, is dat geen gat. Zodra iemand hem laat vullen,
   valt deze toets om en is de boodschap: eerst de post in RECHTEN. */
test('een route zonder post in RECHTEN vult ook geen veld', () => {
  for (const r of Object.values(ROUTES)) {
    const s = sleutelVoor(r.bronnaam);
    if (s && (s.startsWith('_') || RECHTEN[s])) continue;
    assert.deepEqual(
      r.vult, [],
      `route ${r.id} vult velden maar zijn bron '${r.bronnaam}' heeft geen licentiepositie; ` +
      'voeg eerst een post toe aan RECHTEN en een patroon aan BRONSLEUTEL'
    );
  }
});

test('elke route noemt een licentie en hoe die is vastgesteld', () => {
  for (const r of Object.values(ROUTES)) {
    assert.ok(r.licentie?.tekst, `route ${r.id} draagt geen licentietekst`);
    assert.ok('waar_gemeten' in r.licentie, `route ${r.id} zegt niet waar de licentie is vastgesteld`);
  }
});

test('elke route noemt een meetdatum', () => {
  for (const r of Object.values(ROUTES)) {
    assert.match(r.gemeten?.datum || '', /^\d{4}-\d{2}-\d{2}$/, `route ${r.id} draagt geen meetdatum`);
  }
});

test('een geschatte omvang is als schatting gemerkt', () => {
  const t = ROUTES.drie_d_bag_tegels.gemeten.omvang_geschat;
  assert.ok(t.hoe.includes('GEMETEN') || t.hoe.includes('gemeten'), 'de schatting zegt niet waarop zij rust');
  assert.match(t.waarschuwing, /KOSTENSCHATTING|steekproef/i);
});

test('kostenraming: een telling kost één verzoek, ongeacht de omvang', () => {
  const klein = kostenraming('bag_wfs_telling', 100);
  const groot = kostenraming('bag_wfs_telling', 1000000);
  assert.ok(klein.ok && groot.ok);
  assert.equal(klein.verzoeken, 1);
  assert.equal(groot.verzoeken, 1);
  assert.equal(klein.bytes, groot.bytes, 'een hits-antwoord hangt niet aan het aantal objecten');
});

test('kostenraming: de objectroute schaalt mee en dat is het hele punt', () => {
  const arnhem = kostenraming('bag_wfs_panden', 93276);
  assert.ok(arnhem.ok);
  assert.equal(arnhem.verzoeken, 95, '94 paginas van 1.000 plus één telling');
  assert.equal(arnhem.bytes, 93276 * 639);
  assert.equal(arnhem.bytes, 59603364, 'bijna 60 MB voor één gemeente');
  const klein = kostenraming('bag_wfs_panden', 869);
  assert.equal(klein.verzoeken, 2);
  assert.equal(klein.bytes, 555291, 'de gemeten 639 B per pand; de meting zelf was 555.463 B');
});

test('vult en kan_niet noemen velden die in het veldenboek bestaan', async () => {
  const { VELDEN } = await import('../velden.mjs');
  const fout = [];
  for (const r of Object.values(ROUTES)) {
    for (const v of r.vult || []) if (!VELDEN[v]) fout.push(`${r.id} vult '${v}'`);
    for (const v of r.kan_niet || []) {
      if (VELDEN[v]) continue;
      /* `kan_niet` mag ook een vermogen noemen dat geen veld is — 'woonplaats'
         is een gebiedssoort en geen getal. Die vrijheid is er met opzet, maar
         een TYPEFOUT in een veldnaam mag er niet achter wegvallen. */
      if (/_m2$|_kwp$|_aantal$|_totaal$|_posten$|_klassen$/.test(v)) fout.push(`${r.id} kan_niet '${v}'`);
    }
  }
  assert.deepEqual(fout, [], `deze namen bestaan niet in VELDEN: ${fout.join('; ')}`);
});

test('kostenraming: een bulkroute rekent per gebied toe', () => {
  const r = kostenraming('cbs_zonnestroom', 0);
  assert.ok(r.ok);
  assert.equal(r.verzoeken, 1);
  assert.equal(r.bytes, 964609);
  assert.equal(r.bytes_toegerekend, Math.round(964609 / 361));
});

test('kostenraming weigert een route die is gemeten als onbruikbaar', () => {
  for (const id of ['drie_d_bag_dump', 'ahn']) {
    const r = kostenraming(id, 1000);
    assert.equal(r.ok, false, `${id} hoort te weigeren`);
    assert.match(r.waarom, /onbruikbaar/);
  }
});

test('kostenraming weigert een onbekende route en een onzinnig aantal', () => {
  assert.equal(kostenraming('bestaat-niet', 10).ok, false);
  assert.equal(kostenraming('bag_wfs_panden', -1).ok, false);
  assert.equal(kostenraming('bag_wfs_panden', 1.5).ok, false);
});

test('de momentgrendel: de objectroute mag niet per rapportage', () => {
  const nee = mag('bag_wfs_panden', MOMENT.PER_RAPPORTAGE);
  assert.equal(nee.ok, false);
  assert.match(nee.waarom, /budget dat deze ronde niet mag verhogen/);
  assert.equal(mag('bag_wfs_panden', MOMENT.PROFIELBOUW).ok, true);
  assert.equal(mag('bag_wfs_telling', MOMENT.PER_RAPPORTAGE).ok, true);
});

test('de momentgrendel: een onbruikbare route mag nergens', () => {
  for (const moment of Object.values(MOMENT)) {
    assert.equal(mag('ahn', moment).ok, false, `ahn hoort ook op ${moment} te weigeren`);
  }
});

test('de momentgrendel weigert een onbekend moment', () => {
  assert.equal(mag('bag_wfs_telling', 'WANNEER_DAN_OOK').ok, false);
});

test('routesVoorVeld zet de goedkoopste route vooraan', () => {
  const dak = routesVoorVeld('dakoppervlak_som_m2');
  assert.ok(dak.length >= 2, 'er zijn twee gemeten routes voor het dakoppervlak');
  assert.equal(dak[0], 'drie_d_bag_tegels', 'de bulktegel is goedkoper dan de API per pand');
  assert.ok(dak.indexOf('drie_d_bag_api') > dak.indexOf('drie_d_bag_tegels'));
});

test('de BAG kan het dakoppervlak niet, en dat staat er', () => {
  assert.ok(ROUTES.bag_wfs_panden.kan_niet.includes('dakoppervlak_som_m2'));
  assert.ok(ROUTES.bag_extract.kan_niet.includes('dakoppervlak_som_m2'));
  assert.ok(!routesVoorVeld('dakoppervlak_som_m2').some((id) => id.startsWith('bag_')));
});

test('het IBIS-register kan geen pandgetal leveren, want het heeft geen geometrie', () => {
  const r = ROUTES.ibis_register;
  assert.ok(r.kan_niet.includes('panden_totaal'));
  assert.match(r.gemeten.let_op, /GEEN GEOMETRIE/);
  assert.equal(r.vult.includes('panden_totaal'), false);
});

/* ──────────────────────────────────────────────────────────────────────────
   DE RAMING VAN EEN LOKAAL REGISTER KOMT UIT HET BESTAND
   Hier stond een ronde lang `objecten: 3744` naast `gebieden: 338`, en dat
   mengde twee tellingen uit hetzelfde bestand: 3.744 is wat de BRON leverde
   (`features_in_bron`), 3.646 is wat het register DRAAGT. Ook `bytes` liep
   46 B uit de pas met het bestand op schijf. Beide waren met de hand
   bijgehouden getallen over een bestand dat er gewoon staat; deze toets maakt
   dat onmogelijk.
   ────────────────────────────────────────────────────────────────────────── */
test('de IBIS-raming komt uit het bestand zelf', () => {
  const pad = bestand(ROUTES.ibis_register.endpoint);
  const g = ROUTES.ibis_register.gemeten;
  const j = JSON.parse(readFileSync(pad, 'utf8'));

  assert.equal(g.bytes, statSync(pad).size, 'de geboekte omvang is niet de omvang van het bestand');
  assert.equal(g.gebieden, Object.keys(j.per_gemeente).length);
  assert.equal(g.gebieden, j.gemeenten_met_terrein);

  const terreinen = Object.values(j.per_gemeente).reduce((s, r) => s + r.length, 0);
  assert.equal(g.objecten, terreinen, 'objecten moet zijn wat per_gemeente draagt, niet wat de bron stuurde');
  assert.equal(g.features_in_bron, j.features_in_bron);
  assert.equal(g.overgeslagen_zonder_gemeentesleutel, j.overgeslagen_zonder_gemeentesleutel);
  assert.equal(g.overgeslagen_buiten_register, j.overgeslagen_buiten_register);
  /* En de twee tellingen moeten op elkaar aansluiten: wat de bron leverde min
     wat is overgeslagen, is wat het register draagt. Sluit dat niet, dan is er
     een derde reden om iets over te slaan die niemand heeft opgeschreven. */
  assert.equal(
    g.features_in_bron - g.overgeslagen_zonder_gemeentesleutel - g.overgeslagen_buiten_register,
    g.objecten,
    'de bron min de overgeslagen features is niet gelijk aan wat het register draagt'
  );
  assert.deepEqual(g.peiljaren, j.peiljaren);
  const uitPeiljaren = Object.values(j.peiljaren).reduce((s, n) => s + n, 0);
  assert.equal(uitPeiljaren, terreinen, 'elk terrein in het register draagt een peiljaar');
});

test('het netbeheerderregister noemt de 31 niet-eenduidige gemeenten', () => {
  const g = ROUTES.netbeheerder_register.gemeten;
  assert.equal(g.eenduidig + g.overwegend + g.verdeeld, g.gebieden);
  assert.equal(g.overwegend + g.verdeeld, 31);
});

test('de netbeheerderraming komt uit het bestand zelf', () => {
  const j = JSON.parse(readFileSync(bestand(ROUTES.netbeheerder_register.endpoint), 'utf8'));
  const g = ROUTES.netbeheerder_register.gemeten;
  assert.equal(g.gebieden, Object.keys(j.per_gemeente).length);
  assert.equal(g.gebieden, j.gemeenten_bepaald);
  assert.equal(g.eenduidig, j.gemeenten_eenduidig);
  assert.equal(g.overwegend, j.gemeenten_overwegend);
  assert.equal(g.verdeeld, j.gemeenten_verdeeld);
  /* De gemeente die in `let_op` met naam en al wordt genoemd, moet in het
     bestand ook werkelijk zo verdeeld zijn — anders staat er een voorbeeld in
     een bronregister dat niemand kan terugvinden. */
  const g1696 = j.per_gemeente['1696'];
  assert.equal(g1696.zekerheid, 'VERDEELD');
  assert.equal(g1696.aandeel_grootste, 53.5);
  assert.match(g.let_op, /53,5 %/);
});

test('de objectsoorten en hun noemerwoorden lopen gelijk op', () => {
  for (const soort of Object.values(OBJECTSOORT)) {
    assert.ok(NOEMERWOORD[soort], `${soort} draagt geen noemerwoord`);
  }
  assert.equal(Object.keys(NOEMERWOORD).length, Object.keys(OBJECTSOORT).length);
});

test('elke route draagt een bekende kostenklasse en een bekend moment', () => {
  for (const r of Object.values(ROUTES)) {
    assert.ok(Object.values(KOSTEN).includes(r.kosten), `${r.id}: '${r.kosten}'`);
    assert.ok(Object.values(MOMENT).includes(r.moment), `${r.id}: '${r.moment}'`);
  }
});
