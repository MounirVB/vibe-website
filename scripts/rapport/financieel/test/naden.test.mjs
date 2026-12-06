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

/* De commentaarstripper komt UIT de statische analyse en wordt hier niet
   opnieuw geschreven. Deze toets heeft hem nodig om te meten of een poort
   werkelijk wordt AANGEROEPEN; een regex over de ruwe bron vindt anders de
   naam van de poort terug in het commentaar dat erover gaat — een val die in
   dit project al drie keer is gezet. */
import { zonderCommentaar } from '../../../qa/statisch.mjs';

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
    /* ======================================================================
       HET DOCTRINEBESLUIT: NIET "ÉÉN PLEK" MAAR "ELKE UITGAANDE WEG"
       ----------------------------------------------------------------------
       HIER STOND: de lekpoort hangt op één plek, en een tweede invoerder is
       een fout. Dat was waar zolang er één plek bestond waar bedragen naar
       buiten gingen — het klantdocument van `cli.mjs`. Die aanname is op
       3 december 2026 vervallen, en wel drievoudig:

         1 · `scripts/rapport/cli.mjs` schrijft het KLANTDOCUMENT (toetsLek).
         2 · `api/rapport/intern-niveaus.js` levert de BUSINESSCASE en de
             OFFERTE-OVERDRACHT als JSON uit (eisGeenLek op `json:`).
         3 · `api/rapport/opvolging.js` zet OPVOLGSJABLONEN klaar die een
             bedrag zouden kunnen dragen (eisGeenLek).

       EEN STRUIKELDRAAD DIE "ÉÉN PLEK" EIST, DWINGT DAN HET VERKEERDE AF: hij
       zou een tweede uitgaande weg verbieden in plaats van te eisen dat die
       weg de poort draagt. En een tweede uitgaande weg ZÓNDER poort is precies
       het lek dat deze map moet voorkomen. De eis wordt daarom omgedraaid:

         · niets buiten deze map voert deze map in, BEHALVE wat in UITGANGEN
           staat — met per ingang de reden;
         · en elke ingang in UITGANGEN moet de poort niet alleen INVOEREN maar
           ook AANROEPEN.

       Dat tweede deel is wat de oude vorm niet kon. Een module die
       `eisGeenLek` importeert en nooit aanroept, kwam er eerder door; nu niet.

       DE LIJST STAAT ALS LITERAL, en met opzet. Een vierde uitgaande weg hoort
       hier langs te komen, zodat iemand de vraag stelt: gaan hier bedragen
       naar buiten, en draagt deze weg de poort?

       TWEE AGENTS LIEPEN GELIJKTIJDIG OVER DEZE REGEL en hebben hem beide niet
       eenzijdig herschreven. Dat was juist: dit is één besluit voor drie
       bestanden en niet drie keer een uitzondering. */
    const UITGANGEN = new Map([
      ['scripts/rapport/cli.mjs', {
        wat: 'het klantdocument',
        poort: 'toetsLek',
        reden: 'schrijft het HTML- en PDF-rapport; de poort draait vóór de wegschrijving',
      }],
      ['api/rapport/intern-niveaus.js', {
        wat: 'de businesscase en de offerte-overdracht als JSON',
        poort: 'eisGeenLek',
        reden: 'het antwoordlichaam van de interne routes is wat er uitgaat',
      }],
      ['api/rapport/opvolging.js', {
        wat: 'de opvolgsjablonen',
        poort: 'eisGeenLek',
        reden: 'een sjabloontekst die een bedrag draagt, gaat naar een klant',
      }],
    ]);

    /* ======================================================================
       DE DERDE CATEGORIE, 6 DECEMBER 2026 — EEN UITGANG WAARVAN DE POORT DE
       WITTE LIJST IS
       ----------------------------------------------------------------------
       DEZE HAAK HEEFT WEER GEDAAN WAARVOOR HIJ BESTAAT. Hij viel om op twee
       nieuwe invoerders, met de vraag erbij: *"gaan hier BEDRAGEN naar buiten?"*
       Voor beide is dat JA, en voor beide is het antwoord NIET de lekpoort.

       WAAROM NIET. De lekpoort kijkt naar een AFGEROND DOCUMENT: zij krijgt
       html of json en veegt dat langs een ZWARTE lijst. `render.mjs` is de
       laag die dat document MAAKT; daar de documentpoort in hangen zou
       betekenen dat de poort zijn eigen invoer keurt, en `cli.mjs` draait hem
       al op de uitkomst — dat is de goede plaats en die blijft.

       WAT DEZE TWEE WÉL DRAGEN, is de SLUITENDE helft: de WITTE lijst van
       `klantregel.mjs` en de goedkeuringsroute van `goedkeuring.mjs`. Die twee
       waren tot deze ronde precies de lagen ZONDER productieaanroeper
       (G-577352c5), en dat is nu veranderd:

         · `render.mjs` roept `maakKlantregel()` aan vóór het eerste teken HTML
           van een blok met een bedrag. Een veld dat niet op de lijst staat,
           een niet-goedgekeurde status en een bedrag zonder prijsversie komen
           er niet langs — de functie GOOIT en er is dan geen document.
         · `niveaudocument.mjs` roept `rekenMetGoedkeuring()` aan in plaats van
           `bereken()`. Dat is naad 3 uit de koptekst van `index.mjs`: wie een
           bedrag in een klantdocument wil, gaat langs de buitendeur.

       DE EIS IS DAARMEE NIET ZWAKKER MAAR BREDER: er is geen bestand
       bijgekomen dat géén poort draagt. Elke ingang hieronder moet zijn poort
       INVOEREN én AANROEPEN, net als in UITGANGEN. Een module die hier wordt
       bijgezet zonder aanroep, valt om.
       ================================================================== */
    const MET_EIGEN_POORT = new Map([
      ['scripts/rapport/render.mjs', {
        wat: 'het bedrag in het klantdocument',
        module: /klantregel\.mjs$/,
        poort: 'maakKlantregel',
        reden: 'rendert een blok van soort `klantregel`; de witte lijst staat vóór de HTML',
      }],
      ['scripts/rapport/niveaudocument.mjs', {
        wat: 'de businesscase en de offerte als document',
        module: /financieel(?:\/index\.mjs)?$/,
        poort: 'rekenMetGoedkeuring',
        reden: 'stelt de documenten van niveau 2, niveau 3 en de offerte samen; de bedragen komen '
          + 'uit de buitendeur en niet uit de motor',
      }],
    ]);

    /* WIE GEEN UITGANG IS maar wél iets uit deze map gebruikt. Zo'n module
       mag bestaan — zij raakt de poort niet en rekent geen geld — maar zij
       hoort hier met een reden te staan, en zij mag de POORT niet invoeren.
       `offerte/contract.mjs` is er één: hij voert `projectprijzen.mjs` in voor
       uitsluitend de MARKERING die een projectprijs moet dragen. */
    const ZONDER_POORT = new Map([
      ['scripts/rapport/offerte/contract.mjs', 'projectprijzen.mjs — uitsluitend de markering'],
    ]);

    const productie = invoerders
      .filter((p) => !/\.test\.mjs$/.test(p))
      .filter((p) => !UITGANGEN.has(p))
      .filter((p) => !MET_EIGEN_POORT.has(p))
      .filter((p) => !ZONDER_POORT.has(p));
    assert.deepEqual(productie, [],
      'een ANDER productiebestand buiten financieel/ voert deze map in. Stel eerst de vraag: gaan '
      + 'hier BEDRAGEN naar buiten? Zo ja, roep de lekpoort aan en zet het bestand in UITGANGEN '
      + 'hierboven, met wat er uitgaat. Zo nee, zet het in ZONDER_POORT met de reden.');

    /* ELKE UITGANG DRAAGT DE POORT — invoeren is niet genoeg, hij moet worden
       AANGEROEPEN. Dit is het deel dat de oude "één plek"-vorm niet kon
       meten. */
    for (const [pad, u] of UITGANGEN) {
      const b = BESTANDEN.find((x) => x.pad === pad);
      assert.ok(b, `${pad} staat in UITGANGEN maar bestaat niet; werk de lijst bij`);
      const code = zonderCommentaar(b.tekst);
      assert.ok(invoerpaden(b.tekst).some((x) => /lekpoort\.mjs$/.test(x)),
        `${pad} (${u.wat}) voert de lekpoort niet in; dan gaat ${u.wat} ongezien de deur uit`);
      assert.match(code, new RegExp(`\\b${u.poort}\\s*\\(`),
        `${pad} (${u.wat}) voert ${u.poort} in maar roept hem NIET aan. Een poort die alleen `
        + 'wordt geïmporteerd, meet niets.');
    }

    /* EN DEZELFDE EIS VOOR DE DERDE CATEGORIE: invoeren is niet genoeg. */
    for (const [pad, u] of MET_EIGEN_POORT) {
      const b = BESTANDEN.find((x) => x.pad === pad);
      assert.ok(b, `${pad} staat in MET_EIGEN_POORT maar bestaat niet; werk de lijst bij`);
      const code = zonderCommentaar(b.tekst);
      assert.ok(invoerpaden(b.tekst).some((x) => u.module.test(x)),
        `${pad} (${u.wat}) voert zijn poortmodule niet in; dan gaat ${u.wat} ongekeurd de deur uit`);
      assert.match(code, new RegExp(`\\b${u.poort}\\s*\\(`),
        `${pad} (${u.wat}) voert ${u.poort} in maar roept hem NIET aan. Een poort die alleen `
        + 'wordt geïmporteerd, meet niets.');
      /* EN DEZE TWEE MOGEN DE DOCUMENTPOORT NIET INVOEREN. Zouden zij dat doen,
         dan keurt de poort zijn eigen invoer en staat hij op twee plaatsen in
         één keten — en dan is niet meer te zeggen welke van de twee hem draagt. */
      assert.ok(!invoerpaden(b.tekst).some((x) => /lekpoort\.mjs$/.test(x)),
        `${pad} voert de lekpoort in. Die poort hoort op het AFGERONDE document, en `
        + `${pad} maakt het document. Zet hem in UITGANGEN als dat verandert.`);
    }

    /* EN DE NIET-UITGANGEN MOGEN DE POORT NIET INVOEREN. Zou een module uit
       ZONDER_POORT hem toch invoeren, dan is zij in werkelijkheid een uitgang
       en hoort zij in de andere lijst — met de vraag die daarbij hoort. */
    for (const pad of ZONDER_POORT.keys()) {
      const b = BESTANDEN.find((x) => x.pad === pad);
      if (!b) continue;
      assert.ok(!invoerpaden(b.tekst).some((x) => /lekpoort\.mjs$/.test(x)),
        `${pad} staat in ZONDER_POORT en voert de lekpoort in. Gaan hier bedragen naar buiten? `
        + 'Verplaats hem dan naar UITGANGEN.');
    }
  });
});

/* ====================================================================== 2
   `lekpoort.mjs` en de rekenkern: WIE VOERT HEM IN, EN WIE ROEPT HEM AAN.

   DEZE TWEE HAKEN ZIJN OP 3 DECEMBER 2026 OMGEKLAPT, en dat was hun opdracht.
   Zij pinden tot die dag de AFWEZIGHEID: geen productiemodule voerde
   `financieel.mjs` in behalve `module-subsidies.mjs` met `laadPrijzen`, en
   niemand riep `bereken()` aan. De faalmelding droeg de instructie om de kop
   van `lekpoort.mjs` opnieuw te meten zodra dat veranderde.

   Dat is gebeurd: niveau 3 bestaat. `businesscase.mjs` voert `bereken` in, en
   `financieel/projectprijzen.mjs` voert `laadPrijzen` en `valideerRegister` in
   om een projectregister te bouwen. De kop van `lekpoort.mjs` is hermeten en
   bijgewerkt; zij zegt nu dat de objectcontrole WEL in het pad zit en waarom
   de documentpoort daarmee niet overbodig wordt — een document is geen object,
   en die tabel van vijf-van-zes gemiste lekken verandert daar niet door.

   DE HAKEN MEETEN NU DE SAMENSTELLING in plaats van de afwezigheid. Dat is
   meer waard: zij valt om zodra er een VIERDE productiemodule bijkomt, en dan
   hoort iemand opnieuw na te gaan of de kop nog klopt en of het nieuwe pad een
   document rendert dat door `eisGeenLek()` moet. */
describe('lekpoort.mjs · wie kijkt naar het klantdocument', () => {
  const productie = BESTANDEN.filter((b) => !isToets(b.pad) && !inEigenMap(b.pad));

  /* DE VERWACHTE SAMENSTELLING, als literal. Niet uit de code afgeleid: een
     haak die zijn verwachting uit het meetobject haalt, meet niets. */
  const VERWACHT = [
    /* De Authority-producten lezen het prijsregister om de GOEDGEKEURDE en
       PUBLIEKE subsidiebedragen te kunnen noemen — de SPRILA-staffel die RVO
       zelf publiceert. Zij roepen de rekenkern NIET aan; `laadPrijzen` is
       leesrecht op een register en geen berekening. */
    ['scripts/authority/producten/poort.mjs', 'laadPrijzen'],
    ['scripts/authority/producten/wetgevingsmonitor.mjs', 'laadPrijzen'],
    ['scripts/rapport/businesscase.mjs', 'bereken,vandaag'],
    ['scripts/rapport/module-subsidies.mjs', 'laadPrijzen'],
    /* ═════════ DE ZESDE EN DE ZEVENDE, 6 DECEMBER 2026 — EN HIJ VIEL WEER OM ══
       De haak kondigde aan dat hij bij een zesde invoerder zou omvallen, met
       dezelfde twee vragen erbij. Dat is gebeurd met de documentlaag van
       niveau 2, niveau 3 en de offerte (G-1259d19d, G-2a00ccd8, G-577352c5).
       Beide vragen zijn nagemeten, per bestand.

       DE LIJST IS GESORTEERD OP PAD en deze twee staan daarom hier en niet
       onderaan — `scripts/rapport/…` komt vóór `scripts/release/…`. Dat is geen
       nettigheid: de toets vergelijkt een GESORTEERDE lijst, en een regel op de
       verkeerde plaats laat hem falen op de volgorde in plaats van op de
       samenstelling.

       `scripts/rapport/niveaudocument.mjs` — `UITKOMSTSLEUTELS`
         · RENDERT HET EEN DOCUMENT? Het STELT er een samen en levert niets uit:
           gemeten, nul voorkomens van `writeFileSync` of `appendFileSync`. Het
           geeft een rapportOBJECT terug in de vorm van `stelSamen()`.
         · WAAR STAAT DE POORT DAN? Op twee plekken, en beide zijn aangesloten.
           Deze module haalt haar bedragen uit `rekenMetGoedkeuring()` — de
           buitendeur, naad 3 — en het DOCUMENT dat eruit komt gaat in
           `cli.mjs` door `toetsLek()` vóór de eerste wegschrijving, langs
           precies dezelfde weg als een niveau-1-rapport.
         · `UITKOMSTSLEUTELS` is een LIJST VAN NAMEN en geen berekening: zij
           bepaalt over welke zes uitkomsten een blok wordt gemaakt.

       `scripts/rapport/render.mjs` — `laadPrijzen`
         · RENDERT HET EEN DOCUMENT? Ja, dit is de renderer. Maar hij SCHRIJFT
           niet: `cli.mjs` schrijft, en daar staat `toetsLek()` ervoor.
         · WAAR STAAT DE POORT DAN? In dit bestand zelf, en het is de andere
           helft: `klantregelHtml()` roept `maakKlantregel()` aan vóór het
           eerste teken HTML van een blok met een bedrag. `laadPrijzen` is
           daarvoor nodig omdat die witte lijst het REGISTER wil zien, en de
           houder in render.mjs leest het lui en hoogstens één keer per document.
         · KLOPT DE KOP VAN lekpoort.mjs NOG? De regel "op het moment van deze
           meting rendert geen enkele module een businesscase" is NIET MEER WAAR
           en is in die kop bijgewerkt; de rest van die kop gaat over de vraag
           waarom een documentpoort naast een objectcontrole nodig blijft, en
           daar verandert deze aansluiting niets aan — zij voegt een derde laag
           toe (de witte lijst) en haalt er geen weg. */
    ['scripts/rapport/niveaudocument.mjs', 'UITKOMSTSLEUTELS'],
    ['scripts/rapport/render.mjs', 'laadPrijzen'],
    /* ══════════ DE VIJFDE, EN DE HAAK HEEFT GEDAAN WAARVOOR HIJ BESTAAT ══════
       Deze haak kondigde zelf aan dat hij zou omvallen "zodra er een VIERDE
       productiemodule bijkomt", met de opdracht dan twee dingen na te meten:
       klopt de kop van `lekpoort.mjs` nog, en rendert het nieuwe pad een
       document dat door `eisGeenLek()` moet?

       OP 6 DECEMBER 2026 KWAM `scripts/release/herkeuring.mjs` erbij — de
       onafhankelijke tweede keuring van de schone releasecommit die §4 van de
       activeringsopdracht vraagt. Beide vragen zijn nagemeten:

         · RENDERT HET EEN DOCUMENT? Nee. De module draagt geen enkele
           `writeFileSync` of `appendFileSync` — gemeten, niet aangenomen — en
           levert een OORDEEL en geen bestand. `eisGeenLek()` geldt dus niet;
           een poort die niets uitlevert, kan niets lekken.
         · KLOPT DE KOP VAN lekpoort.mjs NOG? Ja. Die kop gaat over de vraag of
           de OBJECTcontrole in het pad zit en waarom de documentpoort daarmee
           niet overbodig wordt. Deze invoer verandert daar niets aan: zij
           gebruikt `valideerRegister()` om een blob als prijsregister te
           HERKENNEN ongeacht de bestandsnaam — inhoud in plaats van pad, wat
           een onafhankelijke keuring juist moet doen.

       Daarom staat hij hier als vijfde regel en niet als uitzondering. De haak
       blijft precies zo scherp: bij een ZESDE invoerder valt hij weer om. */
    ['scripts/release/herkeuring.mjs', 'valideerRegister'],
  ];

  test('precies deze productiemodules voeren financieel.mjs in, met deze clausules', () => {
    const treffers = productie
      .flatMap((b) => invoerregels(b.tekst, 'financieel.mjs').map((r) => ({ pad: b.pad, clausule: r.clausule })))
      .sort((a, b) => a.pad.localeCompare(b.pad));
    assert.deepEqual(
      treffers.map((t) => [t.pad, t.clausule.replace(/[{}\s]/g, '')]),
      VERWACHT,
      'de samenstelling van de productie-invoer uit financieel.mjs is veranderd. '
      + 'Meet de kop van lekpoort.mjs opnieuw: klopt de bewering over wat er in het pad zit nog, '
      + 'en rendert het nieuwe pad een document dat door eisGeenLek() moet?',
    );
  });

  test('alleen businesscase.mjs roept de rekenkern aan, en niet controleerLek', () => {
    const aanroepers = productie
      .filter((b) => b.pad !== 'scripts/rapport/financieel.mjs')
      .filter((b) => /\b(?:bereken|berekenIntern)\s*\(\s*[^)\s]/.test(ontdaanVanCommentaar(b.tekst)))
      .map((b) => b.pad)
      .sort();
    assert.deepEqual(aanroepers, ['scripts/rapport/businesscase.mjs'],
      'een andere productiemodule roept de rekenkern aan. De uitgangscontrole van financieel.mjs '
      + 'zit dan op een tweede plek in het pad; meet de kop van lekpoort.mjs opnieuw.');

    /* `controleerLek()` hoort NIET uit productie te worden aangeroepen: hij
       zit al in `bewaakPubliekeUitkomst()` binnen `bereken()`. Een tweede
       aanroep erbuiten betekent dat iemand de objectcontrole op een plek
       inzet waar de documentpoort hoort te staan. */
    const lekaanroepers = productie
      .filter((b) => b.pad !== 'scripts/rapport/financieel.mjs')
      .filter((b) => /\bcontroleerLek\s*\(\s*[^)\s]/.test(ontdaanVanCommentaar(b.tekst)))
      .map((b) => b.pad)
      .sort();
    assert.deepEqual(lekaanroepers, [],
      'controleerLek() wordt uit productie aangeroepen. Hij loopt een OBJECT af; voor een document '
      + 'is eisGeenLek() de poort, en die mist vijf van de zes documentvormige lekken niet.');
  });

  test('geen enkele module RENDERT een businesscase zonder de lekpoort', () => {
    /* DE BINDENDE VOORWAARDE uit de hermeten kop. Een businesscase draagt
       bedragen; zodra een module hem opmaakt, moet dat document door
       `eisGeenLek()`. Op het moment van deze meting rendert niemand hem — en
       deze haak is de plek waar dat verandert. */
    const renderers = productie
      .filter((b) => /businesscase/.test(b.pad) === false)
      .filter((b) => {
        const t = ontdaanVanCommentaar(b.tekst);
        return /from\s*'[^']*businesscase\.mjs'/.test(t);
      })
      .map((b) => b.pad)
      .sort();
    for (const pad of renderers) {
      const bron = BESTANDEN.find((b) => b.pad === pad);
      assert.match(ontdaanVanCommentaar(bron.tekst), /eisGeenLek|toetsLek/,
        `${pad} voert de businesscase in maar roept de lekpoort niet aan. Een businesscase draagt `
        + 'bedragen; het document dat eruit komt hoort door eisGeenLek().');
    }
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
