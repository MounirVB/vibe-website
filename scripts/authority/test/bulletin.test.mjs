/* ============================================================================
   AUTHORITY ENGINE — TESTS OP HET REGISTER, DE UITGIFTE EN DE HELE KETEN
   ----------------------------------------------------------------------------
   DRIE DINGEN DIE DEZE SUITE MOET BEWIJZEN:

     1. Het register in `data/vertalingen.json` komt door ALLE poorten, getoetst
        tegen de ECHTE besluitteksten. Zou dat niet zo zijn, dan staat er een
        vertaling in de repository die niet uitgegeven kan worden, en dan is de
        rest van deze suite theater.
     2. Een rode poort levert GEEN bestand op. Niet een bestand met de goede
        items erin, niet een bestand met een waarschuwing erboven — geen
        bestand.
     3. De poorten P2 tot en met P4 toetsen de GERENDEERDE TEKST. Dat is de les
        uit `rapport/licentiepoort.mjs`: daar stonden alle modelpoorten groen en
        ontbrak er toch een bronvermelding in het document.

   ER WORDT NIETS GEPUBLICEERD EN NIETS VERSTUURD. De schrijftests gebruiken een
   tijdelijke map en geen pad in de repository.
   ========================================================================== */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync, existsSync, mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { laadRegister, bouwVertalingen, registerKlaar, REGISTERPAD } from '../register.mjs';
import {
  maakBulletin, renderMarkdown, renderHtml, toetsUitgifte, bouwUitgifte, schrijfBulletin,
  VOORBEHOUD, WORTEL,
} from '../bulletin.mjs';
import { draai, tekstenUitFixtures } from '../maak-bulletin.mjs';
import { RECHTSKRACHT } from '../vertaling.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const FIX = join(HIER, 'fixtures');
const PEIL = '2026-11-30';

/* De echte teksten, uit de fixtures die letterlijk van de bron komen. */
const TEKSTEN = tekstenUitFixtures(FIX);

/* Een eigen map per run, buiten de repository. */
const TMP = mkdtempSync(join(tmpdir(), 'authority-test-'));
after(() => { try { rmSync(TMP, { recursive: true, force: true }); } catch { /* laat staan */ } });

/* Elke schrijfactie in deze suite gaat door deze twee functies, en die
   weigeren een pad buiten TMP. Een test die per ongeluk in de repository
   schrijft, laat een bestand achter dat iemand later meecommit. */
function schrijfRuw(pad, inhoud) {
  if (!pad.startsWith(TMP)) throw new Error(`een test schrijft buiten de tijdelijke map: ${pad}`);
  mkdirSync(dirname(pad), { recursive: true });
  writeFileSync(pad, inhoud, 'utf8');
}
function schrijfJson(pad, obj) { schrijfRuw(pad, JSON.stringify(obj, null, 2)); }

/* ================================================================= REGISTER */
describe('het register in de repository is uitgeefbaar', () => {
  test('laadt, en draagt de drie vertalingen met hun periode', () => {
    const reg = laadRegister();
    assert.equal(reg.vertalingen.length, 3);
    assert.deepEqual(reg.periode, { vanaf: '2026-09-01', tot: '2026-11-30' });
    assert.deepEqual(
      reg.vertalingen.map((v) => v.sleutel).sort(),
      ['stcrt-2026-31135', 'stcrt-2026-35262', 'stcrt-2026-37487']
    );
  });

  test('komt door ALLE poorten tegen de ECHTE besluitteksten', () => {
    /* DE BELANGRIJKSTE TEST VAN DEZE MAP. A1–A4, W1–W6 en B1–B5 over drie
       vertalingen, getoetst tegen de html-manifestaties zoals de bron ze gaf. */
    const u = registerKlaar(TEKSTEN, { peildatum: PEIL });
    assert.equal(u.ok, true, JSON.stringify(u.toets.per.flatMap((p) => p.bevindingen), null, 1));
    assert.equal(u.vertalingen.length, 3);
    assert.deepEqual(u.zonder_tekst, []);
    assert.deepEqual(u.vormfouten, []);
  });

  test('de rechtskracht per vertaling is wat ik in de tekst heb gemeten', () => {
    const u = registerKlaar(TEKSTEN, { peildatum: PEIL });
    const per = Object.fromEntries(u.vertalingen.map((v) => [v.sleutel, v.rechtskracht]));
    /* De ministeriële regeling geldt: dag na de uitgifte van 22 oktober 2026. */
    assert.equal(per['stcrt-2026-37487'].soort, RECHTSKRACHT.GELDT_NU);
    assert.equal(per['stcrt-2026-37487'].ingangsdatum, '2026-10-23');
    /* De twee ACM-stukken zijn ontwerpen, en blijven dat ook met een datum. */
    assert.equal(per['stcrt-2026-35262'].soort, RECHTSKRACHT.ONTWERP);
    assert.equal(per['stcrt-2026-35262'].ingangsdatum, '2028-01-01');
    assert.equal(per['stcrt-2026-31135'].soort, RECHTSKRACHT.ONTWERP);
    assert.equal(per['stcrt-2026-31135'].ingangsdatum, null);
  });

  test('een post ZONDER tekst verdwijnt niet stil', () => {
    const reg = laadRegister();
    const u = bouwVertalingen(reg, { 'stcrt-2026-37487': TEKSTEN['stcrt-2026-37487'] }, { peildatum: PEIL });
    assert.equal(u.vertalingen.length, 1);
    assert.equal(u.zonder_tekst.length, 2);
    for (const z of u.zonder_tekst) assert.match(z.waarom, /niet aangeleverd/);
  });

  test('WEIGERT een register met een onbekend veld', () => {
    const pad = join(TMP, 'vreemd-veld.json');
    const reg = JSON.parse(readFileSync(REGISTERPAD, 'utf8'));
    reg.vertalingen[0].prioriteit = 'hoog';
    schrijfJson(pad, reg);
    assert.throws(() => laadRegister(pad), /onbekende velden: prioriteit/);
  });

  test('WEIGERT een register waarin de ophaaldatum vóór de publicatiedatum ligt', () => {
    /* Je kunt een tekst niet ophalen voordat hij is gepubliceerd. Een
       ophaaldatum die dat beweert, maakt elke andere datum in het bulletin
       onbetrouwbaar. */
    const pad = join(TMP, 'tijdreis.json');
    const reg = JSON.parse(readFileSync(REGISTERPAD, 'utf8'));
    reg.vertalingen[0].opgehaald = '2020-01-01';
    schrijfJson(pad, reg);
    assert.throws(() => laadRegister(pad), /ligt vóór publicatiedatum/);
  });

  test('WEIGERT een register met een dubbele sleutel', () => {
    const pad = join(TMP, 'dubbel.json');
    const reg = JSON.parse(readFileSync(REGISTERPAD, 'utf8'));
    reg.vertalingen.push({ ...reg.vertalingen[0] });
    schrijfJson(pad, reg);
    assert.throws(() => laadRegister(pad), /komt meer dan één keer voor/);
  });

  test('WEIGERT een post zonder redactienota', () => {
    /* De nota is de plek waar staat welke keuze een mens heeft gemaakt. Een
       vertaling zonder die nota kan niemand nalezen of weerleggen. */
    const pad = join(TMP, 'geen-nota.json');
    const reg = JSON.parse(readFileSync(REGISTERPAD, 'utf8'));
    delete reg.vertalingen[0].redactienota;
    schrijfJson(pad, reg);
    assert.throws(() => laadRegister(pad), /redactienota ontbreekt/);
  });

  test('WEIGERT een onleesbaar of kapot register in plaats van een lege lijst', () => {
    /* Een lege lijst zou lezen als "er zijn geen vertalingen", en dat is het
       verschil tussen een stille maand en een kapot register. */
    assert.throws(() => laadRegister(join(TMP, 'bestaat-niet.json')), /niet te lezen/);
    const kapot = join(TMP, 'kapot.json');
    schrijfRuw(kapot, '{ dit is geen json');
    assert.throws(() => laadRegister(kapot), /geen geldige JSON/);
  });
});

/* ================================================================== UITGIFTE */
describe('maakBulletin() — faalgesloten, en de volgorde is een uitspraak', () => {
  const klaar = () => registerKlaar(TEKSTEN, { peildatum: PEIL });

  test('bouwt een model met drie items en het vaste voorbehoud', () => {
    const m = maakBulletin(klaar(), { peildatum: PEIL });
    assert.equal(m.ok, true);
    assert.equal(m.items.length, 3);
    assert.deepEqual(m.voorbehoud, VOORBEHOUD);
    assert.equal(m.waarom_leeg, null);
  });

  test('wat GELDT staat boven wat is AANGEKONDIGD, en een ontwerp onderaan', () => {
    /* Een bulletin dat op datum sorteert, zet een ontwerp uit 2028 boven een
       regeling die vandaag geldt. */
    const m = maakBulletin(klaar(), { peildatum: PEIL });
    assert.equal(m.items[0].rechtskracht, RECHTSKRACHT.GELDT_NU);
    assert.equal(m.items[0].sleutel, 'stcrt-2026-37487');
    assert.ok(m.items.slice(1).every((i) => i.rechtskracht === RECHTSKRACHT.ONTWERP));
  });

  test('ÉÉN afgekeurde vertaling levert GEEN model met de goede items', () => {
    /* Een bulletin dat stil de afgekeurde regel weglaat, is een bulletin
       waarvan de lezer niet weet dat er iets ontbreekt. */
    const k = klaar();
    k.ok = false;
    k.toets.per[0].ok = false;
    k.toets.per[0].bevindingen.push({ laag: 'B', code: 'B5', regel: 'r', waarom: 'verzonnen citaat' });
    const m = maakBulletin(k, { peildatum: PEIL });
    assert.equal(m.ok, false);
    assert.equal(m.poort, 'P1');
    assert.equal(m.items, undefined);
    assert.ok(m.redenen.some((r) => /verzonnen citaat/.test(r)));
  });

  test('renderMarkdown en renderHtml WEIGEREN een afgekeurd model', () => {
    const fout = { ok: false, waarom: 'test' };
    assert.throws(() => renderMarkdown(fout), /poorten niet haalde/);
    assert.throws(() => renderHtml(fout), /poorten niet haalde/);
  });

  test('een LEEG bulletin draagt een reden en is geen fout', () => {
    const m = maakBulletin({ ok: true, periode: { vanaf: '2026-01-01', tot: '2026-01-31' }, vertalingen: [], zonder_tekst: [], toets: { per: [] } }, { peildatum: PEIL });
    assert.equal(m.ok, true);
    assert.equal(m.items.length, 0);
    assert.match(m.waarom_leeg, /Dat is een uitkomst en geen storing/);
    const md = renderMarkdown(m);
    assert.match(md, /## Deze periode: niets/);
    assert.match(md, /geen landelijke publicatie die de filters haalde/);
    /* Ook een leeg bulletin verantwoordt zijn filters en zijn bronnen. */
    assert.match(md, /Wat hier niet in staat/);
    assert.match(md, /ACM — DiWoo-sitemap/);
  });
});

describe('de uitgiftepoorten toetsen de GERENDEERDE tekst', () => {
  const klaar = () => registerKlaar(TEKSTEN, { peildatum: PEIL });

  test('het echte bulletin haalt P2, P3 en P4', () => {
    const u = bouwUitgifte(klaar(), { peildatum: PEIL });
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen));
    assert.equal(u.poort.ok, true);
  });

  test('P3 vangt een e-mailadres en een telefoonnummer uit de brontekst', () => {
    /* GEMETEN REDEN. De besluitteksten dragen "ACM-post@acm.nl" en "telefoon
       070-7222000". Zolang het bulletin alleen de vier velden en hun citaten
       rendert, komt daar niets van mee. Eén aanroeper die ooit de volle tekst
       rendert, zet die adressen op een lokale pagina. */
    const m = maakBulletin(klaar(), { peildatum: PEIL });
    const metTekst = `${renderMarkdown(m)}\n${TEKSTEN['stcrt-2026-35262']}`;
    const u = toetsUitgifte(m, { markdown: metTekst });
    assert.equal(u.ok, false);
    const p3 = u.bevindingen.filter((b) => b.code === 'P3');
    assert.ok(p3.some((b) => /ACM-post@acm\.nl/.test(b.waarom)), JSON.stringify(p3));
    assert.ok(p3.some((b) => /070-7222000/.test(b.waarom)), JSON.stringify(p3));
  });

  test('P3 valt NIET over een artikelnummer of een subsidiebedrag', () => {
    /* Anders zou het echte bulletin rood staan: daar staat "artikel 4.2.113"
       en "€ 8.678.465" in. */
    const m = maakBulletin(klaar(), { peildatum: PEIL });
    const md = renderMarkdown(m);
    assert.match(md, /8\.678\.465/);
    assert.equal(toetsUitgifte(m, { markdown: md }).ok, true);
  });

  test('P4 vuurt zodra een bron-URL uit het DOCUMENT verdwijnt', () => {
    /* DE LICENTIEPOORTLES IN CODE. Het model draagt de URL nog; de tekst niet.
       Elke modelpoort staat groen en het document is tóch onvolledig. */
    const m = maakBulletin(klaar(), { peildatum: PEIL });
    const zonder = renderMarkdown(m).replaceAll(m.items[0].link, '(weggelaten)');
    const u = toetsUitgifte(m, { markdown: zonder });
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((b) => b.code === 'P4' && /bron-URL van stcrt-2026-37487/.test(b.waarom)));
  });

  test('P4 vuurt ook zonder ophaaldatum en zonder tekstadres', () => {
    const m = maakBulletin(klaar(), { peildatum: PEIL });
    const md = renderMarkdown(m);
    const u1 = toetsUitgifte(m, { markdown: md.replaceAll('2026-11-30', 'onlangs') });
    assert.ok(u1.bevindingen.some((b) => b.code === 'P4' && /ophaaldatum/.test(b.waarom)));
    const u2 = toetsUitgifte(m, { markdown: md.replaceAll(m.items[0].tekst_url, 'x') });
    assert.ok(u2.bevindingen.some((b) => b.code === 'P4' && /tekstadres/.test(b.waarom)));
  });

  test('P2 vuurt op een nalevingsbewering die pas bij het renderen ontstaat', () => {
    const m = maakBulletin(klaar(), { peildatum: PEIL });
    const md = `${renderMarkdown(m)}\n\nMet deze wijzigingen voldoet u aan de wet.`;
    const u = toetsUitgifte(m, { markdown: md });
    assert.equal(u.ok, false);
    assert.ok(u.bevindingen.some((b) => b.code === 'P2' && /W1/.test(b.waarom)));
  });

  test('de HTML draagt noindex en verwijst naar geen enkele externe host', () => {
    const m = maakBulletin(klaar(), { peildatum: PEIL });
    const html = renderHtml(m);
    assert.match(html, /<meta name="robots" content="noindex, nofollow, noarchive">/);
    assert.match(html, /Dit bulletin is niet gepubliceerd en niet verzonden/);
    /* Geen externe stijl, geen script, geen lettertype van een andere host. */
    assert.ok(!/<script/i.test(html), 'er hoort geen script in te staan');
    assert.ok(!/<link[^>]+href/i.test(html), 'er hoort geen externe stijl in te staan');
    /* De enige externe adressen zijn de twee CC0-bronhosts van de keten. */
    const hosts = [...html.matchAll(/https?:\/\/([^/"'\s]+)/g)].map((x) => x[1]);
    for (const h of new Set(hosts)) {
      assert.ok(
        ['zoek.officielebekendmakingen.nl', 'repository.overheid.nl', 'www.acm.nl', 'data.overheid.nl'].includes(h),
        `onverwachte host in de uitgifte: ${h}`
      );
    }
  });

  test('de HTML ontsnapt de tekens die opmaak zouden injecteren', () => {
    const m = maakBulletin(klaar(), { peildatum: PEIL });
    m.items[0].besluit = '<script>alert(1)</script> & "aanhaling"';
    const html = renderHtml(m);
    assert.ok(!html.includes('<script>alert(1)</script>'));
    assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  });
});

/* ===================================================== SCHRIJVEN EN DE KETEN */
describe('schrijfBulletin() — een rode poort levert geen bestand op', () => {
  test('schrijft twee bestanden bij een groene poort', () => {
    const u = bouwUitgifte(registerKlaar(TEKSTEN, { peildatum: PEIL }), { peildatum: PEIL });
    const w = schrijfBulletin(u, { map: join(TMP, 'groen'), naam: 'proef' });
    assert.equal(w.geschreven, true);
    assert.equal(w.items, 3);
    assert.ok(existsSync(w.paden.markdown));
    assert.ok(existsSync(w.paden.html));
    assert.match(readFileSync(w.paden.markdown, 'utf8'), /Wat er veranderde in de officiële publicaties/);
  });

  test('schrijft NIETS bij een rode poort, en gooit niet', () => {
    /* Niet gooien is bewust: een aanroeper die een uitzondering opvangt en
       doorgaat, laat anders een halve uitgifte achter. De reden komt terug. */
    const map = join(TMP, 'rood');
    const w = schrijfBulletin({ ok: false, poort: 'P1', waarom: 'één vertaling faalt', redenen: ['B5: verzonnen citaat'] }, { map, naam: 'proef' });
    assert.equal(w.geschreven, false);
    assert.match(w.waarom, /één vertaling faalt/);
    assert.equal(existsSync(join(map, 'proef.md')), false);
    assert.equal(existsSync(join(map, 'proef.html')), false);
  });
});

describe('draai() — de hele keten, offline', () => {
  test('offline doet NUL netwerkverzoeken en levert een groen bulletin', async () => {
    /* Als deze keten een netwerkverzoek zou doen, belastte elke proefrun een
       overheidsbron. `--offline` is daarom de standaard, en dat wordt hier
       getoetst door fetch onbruikbaar te maken. */
    const echt = globalThis.fetch;
    let geroepen = 0;
    globalThis.fetch = () => { geroepen += 1; throw new Error('de offline keten hoort geen fetch te doen'); };
    try {
      const u = await draai({ offline: true, peildatum: PEIL, schrijf: false });
      assert.equal(u.ok, true, JSON.stringify(u.poortbevindingen));
      assert.equal(geroepen, 0);
      assert.equal(u.vertalingen, 3);
      assert.equal(u.model.items.length, 3);
      assert.equal(u.geschreven, false, 'zonder --schrijf hoort er niets geschreven te worden');
      assert.match(u.markdown, /Periode 2026-09-01 tot en met 2026-11-30/);
    } finally {
      globalThis.fetch = echt;
    }
  });

  test('met schrijf=true komen de bestanden in de opgegeven map', async () => {
    const map = join(TMP, 'keten');
    const u = await draai({ offline: true, peildatum: PEIL, schrijf: true, map });
    assert.equal(u.geschreven, true);
    assert.ok(u.paden.markdown.startsWith(map));
    assert.match(readFileSync(u.paden.html, 'utf8'), /noindex/);
  });

  test('de markdown draagt per item zijn bron, zijn ophaaldatum en zijn rechtskracht', () => {
    const md = readFileSync(join(TMP, 'keten', 'bulletin-2026-09-01_2026-11-30.md'), 'utf8');
    for (const sleutel of ['stcrt-2026-37487', 'stcrt-2026-35262', 'stcrt-2026-31135']) {
      assert.ok(md.includes(`https://zoek.officielebekendmakingen.nl/${sleutel}.html`), sleutel);
    }
    assert.match(md, /\*\*Geldt nu\*\*/);
    assert.match(md, /\*\*Ontwerp — nog geen besluit\*\*/);
    assert.match(md, /\*\*Tekst opgehaald\.\*\* 2026-11-30/);
    /* De zienswijzetermijn met zijn citaat uit de bron. */
    assert.match(md, /De termijn is verstreken: laatste dag 2026-11-18/);
    /* En de ingangsdatum van het ontwerp staat er NIET als geldend recht. */
    assert.ok(!/2028-01-01[^\n]*geldt nu/i.test(md));
  });
});


/* ======================================= DE NAAD NAAR DE REPOCONVENTIE
   De opleveringstekst van deze laag gaf voor het verplaatsen van het register
   een regel met `WORTEL` erin, bij register.mjs. `WORTEL` bestaat wél, maar in
   bulletin.mjs — niet in register.mjs. Deze toetsen houden de drie feiten vast
   waarop die naadaanwijzing rust, zodat zij niet opnieuw uit het hoofd wordt
   opgeschreven. */
describe('de naad naar <wortel>/data/ — gemeten en niet beschreven', () => {
  const WORTELPAD = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

  test('WORTEL komt uit bulletin.mjs en niet uit register.mjs', () => {
    assert.ok(WORTEL.length > 0);
    const reg = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'register.mjs'), 'utf8');
    /* Zodra register.mjs zijn eigen WORTEL krijgt, is de aanwijzing in dat
       bestand achterhaald en hoort zij te worden bijgewerkt. */
    assert.ok(!/^(export )?const WORTEL\b/m.test(reg),
      'register.mjs draagt nu zelf een WORTEL; werk de naadtekst daar bij');
    assert.match(reg, /DE NAAD NAAR DE REPOCONVENTIE/,
      'de naadaanwijzing bij REGISTERPAD is verdwenen');
  });

  test('het register staat waar REGISTERPAD zegt, en de doelconventie bestaat', () => {
    assert.ok(existsSync(REGISTERPAD), `${REGISTERPAD} bestaat niet`);
    /* De conventie waar de naad naartoe wijst, gemeten in plaats van
       aangenomen: zonder dit bestand zou de aanwijzing een voorkeur zijn. */
    assert.ok(existsSync(join(WORTELPAD, 'data', 'wetgeving', 'verplichtingen.json')),
      'data/wetgeving/verplichtingen.json bestaat niet; de genoemde conventie klopt niet meer');
  });
});
