/* ============================================================================
   DE NADEN — TOETSEN OP DE BEWERINGEN IN DE KOPTEKSTEN
   ----------------------------------------------------------------------------
   node --test "scripts/rapport/financieel/test/*.test.mjs"

   WAAROM DIT BESTAAND BESTAAT. De koppen van `index.mjs` en `lekpoort.mjs`
   staan vol met het woord "gemeten". Een meting die alleen in proza staat,
   verjaart zonder dat iemand het ziet: de gedeelde laag beweegt, de bewering
   blijft staan, en een lezer die haar naslaat vindt iets anders dan er staat.
   Dat is schadelijker dan geen bewering.

   Daarom staat hier voor elke naadbewering die te hermeten is, een toets die
   hem OPNIEUW meet bij elke run. Wordt zo'n toets rood, dan is dat geen defect
   in deze map: dan is de werkelijkheid veranderd en moet de koptekst van
   `index.mjs` of `lekpoort.mjs` opnieuw worden geschreven. Elke melding
   hieronder zegt dat er ook bij.

   WAT HIER MET OPZET NIET STAAT: regelnummers uit `cli.mjs`. Die schuiven bij
   elke wijziging van een bestand dat niet van deze werkstroom is, en een toets
   die op een regelnummer valt, leert niemand iets. Getoetst wordt de VOLGORDE
   en het ANKER — de tekst waarop een lezer kan grepen.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const HIER = dirname(fileURLToPath(import.meta.url));
const WORTEL = join(HIER, '..', '..', '..', '..');
const EIGEN_MAP = join('scripts', 'rapport', 'financieel');

/* De boom waarover de importbeweringen gemeten zijn. Hij staat hier met naam
   en al, want "niets in deze repository" is een bewering over een SCOPE: de
   map `intelligence/` is een eigen npm-pakket met een eigen poort en valt
   buiten deze meting. */
const SCOPE = ['scripts', 'api', 'aanvraag', 'vibe'];
const CODE = /\.(?:mjs|cjs|js)$/;

function loopBoom(map, uit = []) {
  if (!existsSync(map)) return uit;
  for (const naam of readdirSync(map)) {
    if (naam === 'node_modules' || naam === '.git') continue;
    const pad = join(map, naam);
    const st = statSync(pad);
    if (st.isDirectory()) loopBoom(pad, uit);
    else if (CODE.test(naam)) uit.push(pad);
  }
  return uit;
}

const BESTANDEN = SCOPE.flatMap((d) => loopBoom(join(WORTEL, d))).map((p) => ({
  pad: relative(WORTEL, p),
  tekst: readFileSync(p, 'utf8'),
}));

/** Alleen ECHTE invoer: `from '…'` en `import('…')`, nooit een pad in proza.
    Commentaar dat een pad noemt is geen import — die val is hier eerder
    gemaakt en wordt daarom niet met een los pad-patroon gezocht. */
function invoerpaden(tekst) {
  const uit = [];
  for (const m of tekst.matchAll(/(?:\bfrom|\bimport|\brequire)\s*\(?\s*['"]([^'"]+)['"]/g)) uit.push(m[1]);
  return uit;
}

/** De hele invoerregel, zodat de NAMEN te toetsen zijn en niet alleen het pad. */
function invoerregels(tekst, eindigtOp) {
  const uit = [];
  for (const m of tekst.matchAll(/import\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"]/g)) {
    if (m[2].endsWith(eindigtOp)) uit.push({ clausule: m[1].trim(), pad: m[2] });
  }
  return uit;
}

const isToets = (pad) => /(?:^|\/)test(?:\/|$)/.test(pad) || /\.test\.mjs$/.test(pad);
const inEigenMap = (pad) => pad.split(sep).join('/').startsWith(EIGEN_MAP.split(sep).join('/'));

/* ====================================================================== 1
   `index.mjs`: "Gemeten: buiten de eigen toetsen importeert niets in deze
   repository deze map. De poort staat dus klaar en hij staat nog UIT." */
describe('index.mjs · de poort is AANGESLOTEN', () => {
  test('de scope van deze meting is niet leeg — anders bewijst zij niets', () => {
    assert.ok(BESTANDEN.length > 100, `slechts ${BESTANDEN.length} codebestanden gevonden onder ${SCOPE.join(', ')}`);
    assert.ok(BESTANDEN.some((b) => b.pad === 'scripts/rapport/cli.mjs'), 'cli.mjs zit niet in de scope');
  });

  test('niets buiten deze map voert deze map in', () => {
    const invoerders = BESTANDEN.filter((b) => !inEigenMap(b.pad))
      .filter((b) => invoerpaden(b.tekst).some((p) => /(?:^|\/)financieel\/[\w.-]+\.mjs$/.test(p) || /(?:^|\/)financieel\/?$/.test(p)))
      .map((b) => b.pad);
    /* DEZE TOETS IS OMGEKEERD TOEN DE POORT WERD AANGESLOTEN. Hij eiste eerst
       dat NIETS buiten deze map de lekpoort invoerde, als struikeldraad: zodra
       iemand hem aansloot, werd de toets rood en zei de melding wat er moest
       worden bijgewerkt. Dat is precies gebeurd. Nu bewaakt hij de andere kant
       op: `cli.mjs` MOET de poort invoeren, want anders is zij er weer uit. */
    assert.ok(invoerders.includes('scripts/rapport/cli.mjs'),
      'cli.mjs voert de lekpoort niet meer in; de poort hangt dan nergens '
      + 'en een intern bedrag komt ongezien op schijf');
    /* Een TOETS die de poort invoert, is geen tweede aansluiting maar juist
       de controle erop — scripts/rapport/test/lekpoortnaad.test.mjs bewaakt
       de volgorde en vuurt een geprepareerd lek af op de poort. Alleen
       PRODUCTIEcode mag hier bij. */
    const productie = invoerders
      .filter((p) => p !== 'scripts/rapport/cli.mjs')
      .filter((p) => !/\.test\.mjs$/.test(p));
    assert.deepEqual(productie, [],
      'een ANDER productiebestand buiten financieel/ voert de lekpoort in; '
      + 'de aansluiting hoort op één plek te staan');
  });
});

/* ====================================================================== 2
   `lekpoort.mjs`: "`bereken()` wordt door de rapportmotor vandaag nergens
   aangeroepen … de enige invoer uit `financieel.mjs` buiten toetsen is
   `laadPrijzen` in `module-subsidies.mjs`." */
describe('lekpoort.mjs · er is niets dat naar het klantdocument kijkt', () => {
  const productie = BESTANDEN.filter((b) => !isToets(b.pad) && !inEigenMap(b.pad));

  test('de enige productie-invoer uit financieel.mjs is laadPrijzen in module-subsidies.mjs', () => {
    const treffers = productie
      .flatMap((b) => invoerregels(b.tekst, 'financieel.mjs').map((r) => ({ pad: b.pad, clausule: r.clausule })))
      .sort((a, b) => a.pad.localeCompare(b.pad));
    assert.deepEqual(treffers.map((t) => t.pad), ['scripts/rapport/module-subsidies.mjs'],
      'Een productiemodule voert financieel.mjs in die dat eerder niet deed. '
      + 'De koptekst van lekpoort.mjs beweert dat er NIETS naar het klantdocument kijkt; '
      + 'meet dat opnieuw voordat die bewering blijft staan.');
    assert.deepEqual(treffers[0].clausule.replace(/[{}\s]/g, ''), 'laadPrijzen',
      `module-subsidies.mjs voert nu "${treffers[0].clausule}" in; de koptekst noemt alleen laadPrijzen.`);
  });

  test('geen productiemodule roept bereken() of controleerLek() aan', () => {
    const aanroepers = productie
      .filter((b) => b.pad !== 'scripts/rapport/financieel.mjs')
      .filter((b) => /\b(?:bereken|controleerLek|berekenIntern)\s*\(\s*[^)\s]/.test(ontdaanVanCommentaar(b.tekst)))
      .map((b) => b.pad);
    assert.deepEqual(aanroepers, [],
      'De rekenkern wordt nu uit productie aangeroepen. Dan is de uitgangscontrole van '
      + 'financieel.mjs wél in het pad en moet de kop van lekpoort.mjs opnieuw worden gemeten.');
  });
});

/** Commentaar EN tekenreeksen eruit, in die volgorde. Zonder dit leest elke
    koptekst die `bereken()` noemt als een aanroep — en gemeten in deze sessie
    leest `scripts/mutatieproef.mjs` dan ook als aanroeper, want dat harnas
    draagt `'export function controleerLek(object, {'` als tekenreeks om een
    mutatie in te zetten. Een naam in een tekenreeks is geen aanroep. */
function ontdaanVanCommentaar(tekst) {
  return tekst
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/'(?:[^'\\\n]|\\.)*'/g, "''")
    .replace(/"(?:[^"\\\n]|\\.)*"/g, '""')
    .replace(/`(?:[^`\\]|\\.)*`/g, '``')
    .replace(/\/\/.*$/gm, ' ');
}

/* ====================================================================== 3
   NAAD 1: "het document wordt weggeschreven VOOR de poorten draaien." Dat is
   de hele reden dat de aansluiting een volgordewisseling is en niet een regel
   erbij. */
describe('NAAD 1 · cli.mjs schrijft het document voordat de poorten draaien', () => {
  const pad = join(WORTEL, 'scripts', 'rapport', 'cli.mjs');
  const cli = readFileSync(pad, 'utf8');

  test('de drie ankers staan er nog: html, bijlage en json', () => {
    for (const anker of ['writeFileSync(htmlPad, html)', 'writeFileSync(bijlagePad, b.html)', 'JSON.stringify(rapport, null, 2)']) {
      assert.ok(cli.includes(anker), `cli.mjs mist het anker '${anker}'; NAAD 1 moet opnieuw gemeten worden`);
    }
  });

  test('de LEKpoort draait vóór de wegschrijving, de andere twee erna', () => {
    /* HET ONDERSCHEID WAAR NAAD 1 OM DRAAIT. De taalpoort en de
       licentiepoort rapporteren over een document dat mag bestaan; dat zij
       erna draaien is onschuldig en blijft zo. De lekpoort moet ervóór,
       want een intern bedrag op schijf is onomkeerbaar. */
    const schrijf = cli.indexOf('writeFileSync(htmlPad, html)');
    const lek = cli.indexOf('const lek = toetsLek(');
    const licentie = cli.indexOf('toetsLicenties(');
    assert.notEqual(schrijf, -1);
    assert.notEqual(lek, -1, 'cli.mjs roept de lekpoort niet aan');
    assert.notEqual(licentie, -1, 'cli.mjs roept toetsLicenties() niet meer aan');
    assert.ok(lek < schrijf, 'de lekpoort draait NA het wegschrijven');
    assert.ok(schrijf < licentie, 'de licentiepoort is naar voren verplaatst — opnieuw meten');
  });

  test('de filter die de exitcode bepaalt, kent de lekbevindingen', () => {
    /* STAP 4 VAN NAAD 1, de stap die wordt vergeten. Zonder deze term drukt
       de CLI de bevindingen af en geeft hij exitcode 0 — dan is het geen
       poort maar een opmerking. Deze toets eiste eerst het tegendeel, als
       struikeldraad; hij bewaakt nu de uitgevoerde stap. */
    const regel = cli.split('\n').find((r) => r.includes('const stuk = uitslagen.filter'));
    assert.ok(regel, 'de filter `const stuk = uitslagen.filter(…)` staat niet meer in cli.mjs; NAAD 1 stap 4 opnieuw meten');
    assert.ok(regel.includes('licentiebevindingen'), 'de filter leest de licentiebevindingen niet meer');
    assert.ok(regel.includes('lekbevindingen'),
      'de filter leest de lekbevindingen niet; een lek levert dan exitcode 0');
  });
});

/* ====================================================================== 4
   NAAD 5: de toetsopdracht. Twee dingen moeten los van elkaar waar blijven,
   want ze zijn los van elkaar veranderd:

     a. draaien deze toetsen MEE wanneer iemand de suite draait?
     b. draait iemand die suite AUTOMATISCH?

   Op (a) is het antwoord ja sinds `scripts/toets.mjs` bestaat: die runner
   ONTDEKT elk `.test.mjs` in plaats van een vaste lijst te onderhouden. Op (b)
   is het antwoord nee: gemeten in deze sessie draait geen werkstroom in
   `.github/workflows` die runner of enige `node --test`. */
describe('NAAD 5 · de toetsopdracht', () => {
  const map = join(WORTEL, '.github', 'workflows');
  const werkstromen = existsSync(map)
    ? readdirSync(map).filter((n) => /\.ya?ml$/.test(n)).map((n) => ({ naam: n, tekst: readFileSync(join(map, n), 'utf8') }))
    : [];

  /** Alleen echte stappen. Een `#`-regel is commentaar en draait niets — die
      val is in deze repository eerder gemeten, dus hij staat hier dicht. */
  const uitvoerbaar = (tekst) => tekst.split('\n').filter((r) => !/^\s*#/.test(r)).join('\n');

  test('a · de ontdekkende runner vindt de vier toetsbestanden van deze map', () => {
    const runner = join(WORTEL, 'scripts', 'toets.mjs');
    assert.ok(existsSync(runner),
      'scripts/toets.mjs bestaat niet (meer). Dat is het enige commando dat deze map ontdekt; '
      + 'zonder die runner draaien deze toetsen alleen nog met een glob met de hand, en dan moet '
      + 'NAAD 5 in financieel/index.mjs dat weer zeggen.');
    const r = spawnSync(process.execPath, [runner, '--lijst'], { cwd: WORTEL, encoding: 'utf8' });
    assert.equal(r.status, 0, `scripts/toets.mjs --lijst gaf exitcode ${r.status}: ${r.stderr}`);
    const gevonden = r.stdout.split('\n').map((s) => s.trim()).filter((s) => s.startsWith(`${EIGEN_MAP.split(sep).join('/')}/test/`));
    assert.deepEqual(gevonden.sort(), [
      'scripts/rapport/financieel/test/goedkeuring.test.mjs',
      'scripts/rapport/financieel/test/klantregel.test.mjs',
      'scripts/rapport/financieel/test/lekpoort.test.mjs',
      'scripts/rapport/financieel/test/naden.test.mjs',
    ], 'de runner ontdekt deze map niet meer volledig; dan vallen toetsen stil uit de poort');
  });

  test('b · een werkstroom draait de wortelsuite WERKELIJK', () => {
    /* DEZE HAAK IS OMGEKLAPT, en dat was zijn opdracht.
                                                                     ·
       Tot 2 december 2026 legde hij de AFWEZIGHEID vast: geen enkele
       werkstroom draaide `node --test`, `npm test` of `scripts/toets.mjs`, en
       de faalmelding droeg de instructie om NAAD 5 bij te werken zodra er een
       stap zou staan. Die stap staat er nu — de job `wortelsuite` in
       `poort.yml` — dus meet deze haak sindsdien het omgekeerde.
                                                                     ·
       WAAROM DE OMGEKEERDE RICHTING MEER WAARD IS. De oude haak beschermde een
       tekst; deze beschermt een poort. Haalt iemand de job weg, of
       hernoemt hij `toets.mjs`, dan draait de hele wortelsuite stil nergens
       meer — en dat is precies het soort verlies dat niemand opmerkt, want
       lokaal blijft alles groen.
                                                                     ·
       COMMENTAARREGELS TELLEN NIET MEE. Een `#`-regel draait niets, en die val
       is in deze repository eerder gemeten; `uitvoerbaar()` haalt ze eruit. */
    assert.ok(werkstromen.length > 0, 'er zijn geen werkstromen om te meten; NAAD 5 opnieuw meten');
    const draaiers = werkstromen.filter((w) => /toets\.mjs/.test(uitvoerbaar(w.tekst)));
    assert.ok(draaiers.length > 0,
      'GEEN ENKELE werkstroom draait `scripts/toets.mjs` meer. Daarmee staat de hele centrale '
      + 'suite — de rapportketen, de rekenkern, de licentiepoorten, de gebiedsprofielen, de '
      + 'capaciteitslaag en de Authority Engine — buiten CI, terwijl zij lokaal groen blijft. '
      + 'Zet de job terug, of werk NAAD 5 in financieel/index.mjs bij, want daar staat nu dat '
      + `een werkstroom hem wél draait. Gemeten werkstromen: ${werkstromen.map((w) => w.naam).join(', ')}.`);

    /* En de stap moet de suite ONTDEKKEND aanroepen, niet met een glob: een
       glob veroudert stil zodra er een laag bij komt. */
    for (const w of draaiers) {
      const draaibaar = uitvoerbaar(w.tekst);
      assert.ok(/node\s+scripts\/toets\.mjs/.test(draaibaar) || /npm\s+(?:run\s+)?test\b/.test(draaibaar),
        `${w.naam} noemt toets.mjs wel, maar niet als uitvoerbare stap`);
    }
  });
});

/* ====================================================================== 5
   NAAD 6: het register. De naad zegt dat de directie het veld `goedkeuring`
   op de WORTEL van `data/prijzen/prijsstaffels.json` kan zetten en dat dat
   configuratie is en geen codewijziging — "gemeten: `valideerRegister()`
   weigert een onbekend wortelveld niet". Dat is precies het soort bewering dat
   iemand pas naslaat op het moment dat hij het veld zet. */
describe('NAAD 6 · een onbekend wortelveld in het register', () => {
  test('valideerRegister() laat het veld goedkeuring op de wortel staan', async () => {
    const { laadPrijzen, valideerRegister } = await import('../../financieel.mjs');
    const kopie = JSON.parse(JSON.stringify(laadPrijzen()));
    kopie.goedkeuring = { goedgekeurd_door: 'de directie', vastgesteld_op: '2026-01-01', geldig_tot: null };
    assert.doesNotThrow(() => valideerRegister(kopie),
      'valideerRegister() weigert nu een onbekend wortelveld. Dan is NAAD 6 GEEN configuratiestap meer '
      + 'maar een codewijziging in financieel.mjs, en dat moet de naad zeggen.');
  });
});

/* ====================================================================== 6
   NAAD 7: twee punten in `financieel.mjs` die niet van deze werkstroom zijn. */
describe('NAAD 7 · de twee punten in financieel.mjs', () => {
  const fin = readFileSync(join(WORTEL, 'scripts', 'rapport', 'financieel.mjs'), 'utf8');

  test('eisDatum() is niet geexporteerd, dus goedkeuring.mjs draagt zijn eigen datumcontrole', () => {
    assert.ok(/^function eisDatum\(/m.test(fin), 'eisDatum() staat niet meer in financieel.mjs');
    assert.ok(!/^export function eisDatum\(/m.test(fin),
      'eisDatum() IS nu geexporteerd. Dan hoort de eigen datumcontrole in goedkeuring.mjs te verdwijnen '
      + 'en moet NAAD 7 bijgewerkt worden.');
  });

  test('bewaakPubliekeUitkomst() zet de sleutel nog voluit in de melding', async () => {
    /* Dit is de gemeten reden dat de lekpoort redigeert, en hij wordt hier niet
       uit de BRONTEKST afgelezen maar OPGEWEKT — een regex over code bewijst
       niet wat een melding werkelijk zegt. Verdwijnt deze reden, dan mag de
       redactie blijven staan maar moet de onderbouwing in de koptekst van
       lekpoort.mjs anders. */
    assert.ok(fin.includes('export function bewaakPubliekeUitkomst'),
      'bewaakPubliekeUitkomst() is weg; de kop van lekpoort.mjs opnieuw meten');
    const { bewaakPubliekeUitkomst, laadPrijzen, internePosten } = await import('../../financieel.mjs');
    const reg = laadPrijzen();
    const sleutel = internePosten(reg).find((s) => /marge/.test(s)) || internePosten(reg)[0];
    try {
      bewaakPubliekeUitkomst(
        { investeringsindicatie: { toonbaar: true, bedrag: 1, bron: `berekend uit ${sleutel}` } },
        { register: reg },
      );
      assert.fail('bewaakPubliekeUitkomst() liet een interne postnaam door; dat is een ANDER defect dan deze naad');
    } catch (e) {
      assert.ok(e.message.includes(sleutel),
        'de foutmelding van bewaakPubliekeUitkomst() noemt de interne sleutel niet meer voluit. '
        + 'Dat is winst, en het maakt de onderbouwing onder "DE FOUTMELDING IS GEREDIGEERD" in '
        + `lekpoort.mjs onwaar. Gemeten melding: ${e.message}`);
    }
  });
});
