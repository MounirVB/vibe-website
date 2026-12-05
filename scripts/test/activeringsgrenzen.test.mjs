/* ============================================================================
   DE GRENZEN VAN DE ACTIVERING — §24 (de vier modi) EN §17 (de ene releasebron)
   ----------------------------------------------------------------------------
   WAT DEZE TOETSEN MOETEN KUNNEN VINDEN, en dat is de maat waarop zij zijn
   geschreven:

     1. een modusbepaling die op een TYPEFOUT de geautoriseerde activering
        toelaat — door `toLowerCase()`, `trim()`, `startsWith()` of een
        afkorting;
     2. een modusbepaling die op een ONBEKENDE waarde stil terugvalt;
     3. een bevoegdheid voor de ene handeling die ook de andere toestaat;
     4. een releasebron die bij een mislukte opgave terugvalt op HEAD of op een
        tak — dat is letterlijk wat §17 verbiedt;
     5. een keuring die een NIET GEMETEN controle als GOED leest.

   GEEN ENKELE TOETS HIERONDER RAAKT DE ECHTE REPOSITORY. De git-aanroep is
   injecteerbaar en wordt nagebootst; er wordt geen ref gezet, geen commit
   gemaakt en geen boom gebouwd.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  BEVOEGDHEIDSVARIABELE,
  BEVOEGDHEIDSWOORD,
  LEESMODI,
  MODI,
  ROLLBACKBEVESTIGING,
  SCHRIJFMODI,
  WEIGERING,
  bepaalModus,
  bepaalReleasebron,
  keurBron,
} from '../activeringsgrenzen.mjs';
import { VERBODEN_VOOROUDERS } from '../release/schonebranch.mjs';

/* ----------------------------------------------------------------------------
   EEN NAGEBOOTSTE GIT
   ----------------------------------------------------------------------------
   Zij antwoordt op precies de aanroepen die `keurBron()` doet en legt vast
   welke zij heeft gezien, zodat een toets kan meten dat een bepaalde aanroep
   NIET is gedaan. Dat laatste is de helft van het werk: "er is geen ref
   verwijderd" is geen afwezigheid van bewijs maar een eis.
-------------------------------------------------------------------------- */
function nagebootsteGit({
  commits = {}, ouders = {}, bomen = {}, voorouderVan = {}, bestanden = {}, diff = [],
} = {}) {
  const gezien = [];
  function git(args) {
    gezien.push(args.join(' '));
    const [eerste] = args;
    if (eerste === 'cat-file' && args[1] === '-t') {
      const naam = args[2];
      return commits[naam] ? { ok: true, uit: 'commit', fout: '' } : { ok: false, uit: '', fout: 'niet gevonden' };
    }
    if (eerste === 'rev-parse') {
      const doel = args[args.length - 1];
      if (String(doel).endsWith('^{tree}')) {
        const basis = String(doel).replace('^{tree}', '');
        return { ok: true, uit: bomen[basis] || `boom-van-${basis}`, fout: '' };
      }
      return { ok: true, uit: commits[doel] || doel, fout: '' };
    }
    if (eerste === 'rev-list') {
      const sha = args[args.length - 1];
      return { ok: true, uit: [sha, ...(ouders[sha] || [])].join(' '), fout: '' };
    }
    if (eerste === 'merge-base') {
      const [, , voorouder, nazaat] = args;
      const is = (voorouderVan[nazaat] || []).includes(voorouder);
      return { ok: is, uit: '', fout: '' };
    }
    if (eerste === 'ls-tree') {
      const sha = args[args.length - 1];
      return { ok: true, uit: (bestanden[sha] || []).join('\n'), fout: '' };
    }
    if (eerste === 'diff') {
      return { ok: true, uit: diff.join('\n'), fout: '' };
    }
    return { ok: false, uit: '', fout: `onbekende aanroep: ${args.join(' ')}` };
  }
  git.gezien = gezien;
  return git;
}

/** Een schone wortelcommit in de nabootsing, met alles wat erbij hoort. */
function schoneBron(sha = 'aaaa111122223333444455556666777788889999') {
  return nagebootsteGit({
    commits: Object.fromEntries([
      [sha, sha],
      ...VERBODEN_VOOROUDERS.map((v) => [v.commit, v.commit]),
    ]),
    ouders: { [sha]: [] },
    bomen: { [sha]: 'b00m0000000000000000000000000000000000000' },
    voorouderVan: { [sha]: [] },
    bestanden: { [sha]: ['index.html', 'api/server.js'] },
    diff: [],
  });
}

/* ========================================================================== */
describe('§24 · de vier modi zijn vier namen, en een typefout is er geen van', () => {
  test('zonder --modus geldt preflight, en die mag niets veranderen', () => {
    const m = bepaalModus({ gevraagd: null, omgeving: {} });
    assert.equal(m.modus, MODI.PREFLIGHT);
    assert.equal(m.mag_veranderen, false);
    assert.deepEqual(m.weigeringen, []);
  });

  test('de vier namen bestaan en de twee leesmodi mogen niets veranderen', () => {
    assert.deepEqual(Object.values(MODI).sort(), ['activering', 'droogloop', 'preflight', 'rollback']);
    for (const l of LEESMODI) {
      const m = bepaalModus({ gevraagd: l, omgeving: {} });
      assert.equal(m.modus, l);
      assert.equal(m.mag_veranderen, false, `modus ${l} mag iets veranderen`);
    }
    /* EN DE TWEE SCHRIJFMODI ZIJN NIET DEZELFDE TWEE. Zonder deze regel zou
       een lijst waarin alle vier als leesmodus staan, de toets hierboven
       groen houden terwijl zij niets meer meet. */
    for (const s of SCHRIJFMODI) {
      assert.ok(!LEESMODI.includes(s), `${s} staat in beide lijsten`);
    }
  });

  test('een onbekende modus wordt GEWEIGERD en valt NIET terug op preflight', () => {
    for (const ruw of ['', 'uitrollen', 'deploy', 'ja', '--activering', 'PREFLIGHT']) {
      const m = bepaalModus({ gevraagd: ruw, omgeving: {} });
      assert.equal(m.modus, null, `'${ruw}' leverde modus ${m.modus} op`);
      assert.deepEqual(m.weigeringen, [WEIGERING.ONBEKENDE_MODUS]);
      assert.equal(m.mag_veranderen, false);
    }
  });
});

/* ========================================================================== */
describe('§24 · de geautoriseerde activering is niet met een typefout te bereiken', () => {
  /** Alle drie de factoren goed — dit is de enige weg naar modus activering. */
  const goedeBron = {
    bron: 'GEBOUWD', sha: 'a'.repeat(40), boom: 'b'.repeat(40), goedgekeurd: true,
  };
  const goedeOmgeving = { [BEVOEGDHEIDSVARIABELE]: BEVOEGDHEIDSWOORD[MODI.ACTIVERING] };
  const goedeBevestiging = goedeBron.boom.slice(0, 12);

  test('MEETHAAK — met alle drie de factoren KOMT zij er wel door', () => {
    /* ZONDER DEZE TOETS MEET DE REST NIETS. Een functie die altijd weigert,
       zou elke negatieve toets hieronder groen houden; dan bewijst een rode
       uitslag niets over de grens en alleen iets over de weigering. */
    const m = bepaalModus({
      gevraagd: MODI.ACTIVERING,
      omgeving: goedeOmgeving,
      bevestiging: goedeBevestiging,
      releasebron: goedeBron,
    });
    assert.equal(m.modus, MODI.ACTIVERING, `onverwacht geweigerd: ${m.grond}`);
    assert.equal(m.mag_veranderen, true);
    assert.deepEqual(m.weigeringen, []);
  });

  test('geen enkele bijna-goede modusnaam bereikt de activering, ook niet met alle andere factoren', () => {
    /* DE VARIANTEN ZIJN AFGELEID VAN DE NAAM ZELF en niet met de hand
       opgeschreven: komt er ooit een andere naam, dan draait deze toets mee.
       Wat hier wordt nagebootst is één typefout — de vorm waarin dit werkelijk
       fout gaat. */
    const naam = MODI.ACTIVERING;
    const varianten = new Set([
      naam.toUpperCase(),
      `${naam[0].toUpperCase()}${naam.slice(1)}`,
      ` ${naam}`,
      `${naam} `,
      `${naam}\n`,
      naam.slice(0, -1),
      naam.slice(1),
      `${naam}e`,
      `${naam}${naam}`,
      naam.replace('v', 'f'),
      naam.replace('ti', 'it'),
      naam.split('').reverse().join(''),
    ]);
    varianten.delete(naam);
    assert.ok(varianten.size > 5, 'er zijn te weinig varianten om iets te meten');
    for (const v of varianten) {
      const m = bepaalModus({
        gevraagd: v,
        omgeving: goedeOmgeving,
        bevestiging: goedeBevestiging,
        releasebron: goedeBron,
      });
      assert.notEqual(m.modus, MODI.ACTIVERING,
        `de variant ${JSON.stringify(v)} bereikt de geautoriseerde activering`);
      assert.equal(m.mag_veranderen, false,
        `de variant ${JSON.stringify(v)} mag iets veranderen`);
    }
  });

  test('elke ONTBREKENDE factor weigert, met zijn eigen grond erbij', () => {
    const zonderWoord = bepaalModus({
      gevraagd: MODI.ACTIVERING, omgeving: {}, bevestiging: goedeBevestiging, releasebron: goedeBron,
    });
    assert.equal(zonderWoord.modus, null);
    assert.ok(zonderWoord.weigeringen.includes(WEIGERING.BEVOEGDHEID_ONTBREEKT));

    const zonderBevestiging = bepaalModus({
      gevraagd: MODI.ACTIVERING, omgeving: goedeOmgeving, bevestiging: null, releasebron: goedeBron,
    });
    assert.equal(zonderBevestiging.modus, null);
    assert.ok(zonderBevestiging.weigeringen.includes(WEIGERING.BEVESTIGING_ONTBREEKT));

    const zonderBron = bepaalModus({
      gevraagd: MODI.ACTIVERING, omgeving: goedeOmgeving, bevestiging: goedeBevestiging, releasebron: null,
    });
    assert.equal(zonderBron.modus, null);
    assert.ok(zonderBron.weigeringen.includes(WEIGERING.BRON_NIET_VASTGESTELD));

    const afgekeurdeBron = bepaalModus({
      gevraagd: MODI.ACTIVERING,
      omgeving: goedeOmgeving,
      bevestiging: goedeBevestiging,
      releasebron: { ...goedeBron, goedgekeurd: false },
    });
    assert.equal(afgekeurdeBron.modus, null);
    assert.ok(afgekeurdeBron.weigeringen.includes(WEIGERING.BRON_NIET_GOEDGEKEURD));

    /* EEN BRON WAARVAN DE KEURING NIET IS GEMETEN is ook geen goedgekeurde
       bron. `null` mag hier niet als `true` lezen. */
    const ongemetenBron = bepaalModus({
      gevraagd: MODI.ACTIVERING,
      omgeving: goedeOmgeving,
      bevestiging: goedeBevestiging,
      releasebron: { ...goedeBron, goedgekeurd: null },
    });
    assert.equal(ongemetenBron.modus, null);
    assert.ok(ongemetenBron.weigeringen.includes(WEIGERING.BRON_NIET_GOEDGEKEURD));
  });

  test('een bevestiging uit een VORIGE draai is ongeldig zodra de boom verandert', () => {
    const oud = bepaalModus({
      gevraagd: MODI.ACTIVERING,
      omgeving: goedeOmgeving,
      bevestiging: goedeBevestiging,
      releasebron: { ...goedeBron, boom: 'c'.repeat(40) },
    });
    assert.equal(oud.modus, null);
    assert.ok(oud.weigeringen.includes(WEIGERING.BEVESTIGING_ONTBREEKT));
  });

  test('het bevoegdheidswoord van de activering staat GEEN rollback toe, en omgekeerd', () => {
    /* ÉÉN WOORD VOOR BEIDE HANDELINGEN zou betekenen dat een omgeving waarin
       een activering is toegestaan, ook een terugdraaiing toestaat. Dat zijn
       twee verschillende besluiten. */
    assert.notEqual(BEVOEGDHEIDSWOORD[MODI.ACTIVERING], BEVOEGDHEIDSWOORD[MODI.ROLLBACK]);

    const activeringswoord = { [BEVOEGDHEIDSVARIABELE]: BEVOEGDHEIDSWOORD[MODI.ACTIVERING] };
    const rollbackMetActiveringswoord = bepaalModus({
      gevraagd: MODI.ROLLBACK,
      omgeving: activeringswoord,
      bevestiging: ROLLBACKBEVESTIGING,
      releasebron: goedeBron,
    });
    assert.equal(rollbackMetActiveringswoord.modus, null);
    assert.ok(rollbackMetActiveringswoord.weigeringen.includes(WEIGERING.BEVOEGDHEID_ONTBREEKT));

    const rollbackwoord = { [BEVOEGDHEIDSVARIABELE]: BEVOEGDHEIDSWOORD[MODI.ROLLBACK] };
    const activeringMetRollbackwoord = bepaalModus({
      gevraagd: MODI.ACTIVERING,
      omgeving: rollbackwoord,
      bevestiging: goedeBevestiging,
      releasebron: goedeBron,
    });
    assert.equal(activeringMetRollbackwoord.modus, null);
    assert.ok(activeringMetRollbackwoord.weigeringen.includes(WEIGERING.BEVOEGDHEID_ONTBREEKT));

    /* EN DE ROLLBACK KOMT MET ZIJN EIGEN WOORD WEL DOOR — anders meet de
       toets hierboven alleen dat alles wordt geweigerd. */
    const goedeRollback = bepaalModus({
      gevraagd: MODI.ROLLBACK,
      omgeving: rollbackwoord,
      bevestiging: ROLLBACKBEVESTIGING,
      releasebron: goedeBron,
    });
    assert.equal(goedeRollback.modus, MODI.ROLLBACK, goedeRollback.grond);
    assert.equal(goedeRollback.mag_veranderen, true);
  });

  test('een bevoegdheidswoord dat ALS PREFIX klopt, is niet genoeg', () => {
    const woord = BEVOEGDHEIDSWOORD[MODI.ACTIVERING];
    for (const bijna of [woord.slice(0, -1), `${woord}!`, woord.toLowerCase(), ` ${woord}`, 'ja', '1', 'true']) {
      const m = bepaalModus({
        gevraagd: MODI.ACTIVERING,
        omgeving: { [BEVOEGDHEIDSVARIABELE]: bijna },
        bevestiging: goedeBevestiging,
        releasebron: goedeBron,
      });
      assert.notEqual(m.modus, MODI.ACTIVERING, `het woord ${JSON.stringify(bijna)} werd geaccepteerd`);
    }
  });
});

/* ========================================================================== */
describe('§17 · er is één gecontroleerde releasebron, en HEAD is geen kandidaat', () => {
  test('een onvindbare genoemde bron levert GEEN sha op — en al zeker niet die van HEAD', () => {
    /* DIT IS DE KERN VAN §17. Een procedure die hier een sha teruggeeft, geeft
       de ontwikkelingshistorie terug, en daarin staan de commits van V7 en
       V12. De bouwer wordt meegegeven en MAG NIET WORDEN AANGEROEPEN: een
       opgegeven bron die niet bestaat is een fout van de bediener, geen
       uitnodiging om er zelf een te kiezen. */
    let bouwerAangeroepen = 0;
    const r = bepaalReleasebron({
      genoemd: 'bestaat-niet',
      git: nagebootsteGit({}),
      bouwer: () => { bouwerAangeroepen += 1; return { ok: true, commit: 'h'.repeat(40), boom: 'g'.repeat(40), controles: [] }; },
    });
    assert.equal(r.bron, null);
    assert.equal(r.sha, null);
    assert.equal(r.boom, null);
    assert.equal(r.goedgekeurd, null);
    assert.equal(bouwerAangeroepen, 0, 'er is stil een andere bron gebouwd als vervanging');
    assert.match(r.grond, /NIET\s+teruggevallen op HEAD/i);
  });

  test('geen enkele weigeringsweg geeft een sha terug', () => {
    /* VIER WEGEN WAAROP HET MIS KAN GAAN, en in alle vier moet de uitkomst
       LEEG zijn in plaats van een vervanging. Een terugval zou zich hier
       verraden met een sha die er niet hoort te staan. */
    const wegen = [
      { naam: 'onvindbare commit', git: nagebootsteGit({}), genoemd: 'weg1' },
      {
        naam: 'de bouwer mislukt',
        git: nagebootsteGit({}),
        genoemd: null,
        bouwer: () => ({ ok: false, waarom: 'write-tree faalde' }),
      },
      {
        naam: 'de bouwer geeft niets',
        git: nagebootsteGit({}),
        genoemd: null,
        bouwer: () => null,
      },
      {
        naam: 'het object is geen commit',
        git: nagebootsteGit({ commits: {} }),
        genoemd: 'een-boom',
      },
    ];
    for (const w of wegen) {
      const r = bepaalReleasebron({
        genoemd: w.genoemd,
        git: w.git,
        bouwer: w.bouwer || (() => ({ ok: false, waarom: 'niet gevraagd' })),
      });
      assert.equal(r.bron, null, `${w.naam}: er kwam bron ${r.bron} uit`);
      assert.equal(r.sha, null, `${w.naam}: er kwam een sha uit`);
      assert.ok(/HEAD/.test(r.grond), `${w.naam}: de grond zegt niet dat er niet op HEAD wordt teruggevallen`);
    }
  });

  test('de genoemde git-aanroepen vragen NOOIT om HEAD', () => {
    /* EEN GEDRAGSMETING EN GEEN TEKSTMETING. Als de bepaling ooit `HEAD`
       opvraagt om hem als bron te gebruiken, staat die aanroep in de lijst van
       de nagebootste git. `rev-parse HEAD` staat er dus niet in — en de bouwer
       krijgt HEAD wél, want dat is de INHOUD en niet de bron. */
    const git = schoneBron();
    bepaalReleasebron({
      genoemd: 'aaaa111122223333444455556666777788889999',
      git,
      bouwer: () => ({ ok: true, commit: 'c'.repeat(40), boom: 'b00m0000000000000000000000000000000000000', controles: [] }),
    });
    const metHead = git.gezien.filter((a) => /\bHEAD\b/.test(a));
    assert.deepEqual(metHead, [], `er is om HEAD gevraagd: ${metHead.join(' | ')}`);
  });

  test('een goedgekeurde genoemde bron komt er WEL door — de meethaak van deze groep', () => {
    const sha = 'aaaa111122223333444455556666777788889999';
    const r = bepaalReleasebron({
      genoemd: sha,
      git: schoneBron(sha),
      bouwer: () => ({ ok: true, commit: 'c'.repeat(40), boom: 'b00m0000000000000000000000000000000000000', controles: [] }),
    });
    assert.equal(r.bron, 'GENOEMD');
    assert.equal(r.goedgekeurd, true, `onverwacht afgekeurd: ${r.grond}`);
    assert.equal(r.boom, 'b00m0000000000000000000000000000000000000');
    assert.equal(r.drift.gelijk, true);
  });
});

/* ========================================================================== */
describe('§17 · de keuring van een bron, met drie standen per controle', () => {
  const sha = 'aaaa111122223333444455556666777788889999';

  test('een commit MET ouders wordt afgekeurd', () => {
    const git = nagebootsteGit({
      commits: Object.fromEntries([[sha, sha], ...VERBODEN_VOOROUDERS.map((v) => [v.commit, v.commit])]),
      ouders: { [sha]: ['ouder1'] },
      bomen: { [sha]: 'boom' },
      voorouderVan: { [sha]: [] },
      bestanden: { [sha]: ['index.html'] },
    });
    const k = keurBron(sha, { git });
    assert.equal(k.goedgekeurd, false);
    const wortel = k.controles.find((c) => /wortelcommit/.test(c.naam));
    assert.equal(wortel.uitslag, false);
  });

  test('een verboden commit als VOOROUDER wordt afgekeurd, met de reden erbij', () => {
    const verboden = VERBODEN_VOOROUDERS[0];
    const git = nagebootsteGit({
      commits: Object.fromEntries([[sha, sha], ...VERBODEN_VOOROUDERS.map((v) => [v.commit, v.commit])]),
      ouders: { [sha]: [] },
      bomen: { [sha]: 'boom' },
      voorouderVan: { [sha]: [verboden.commit] },
      bestanden: { [sha]: ['index.html'] },
    });
    const k = keurBron(sha, { git });
    assert.equal(k.goedgekeurd, false);
    const c = k.controles.find((x) => x.naam.includes(verboden.commit));
    assert.equal(c.uitslag, false);
    assert.equal(c.meting, 'IS VOOROUDER');
    assert.ok(c.waarom && c.waarom.length > 10, 'de controle noemt niet waarom die commit verboden is');
  });

  test('een verboden commit die NIET in de kloon staat is NIET GEMETEN, en dat is geen GOED', () => {
    /* DRIETALLIG EN NIET TWEETALLIG. "Ik kon het niet vinden" is geen bewijs
       dat het er niet is. Zou deze uitslag als GOED lezen, dan zou een kloon
       zonder die commits elke bron goedkeuren. */
    const git = nagebootsteGit({
      commits: { [sha]: sha },
      ouders: { [sha]: [] },
      bomen: { [sha]: 'boom' },
      voorouderVan: { [sha]: [] },
      bestanden: { [sha]: ['index.html'] },
    });
    const k = keurBron(sha, { git });
    for (const v of VERBODEN_VOOROUDERS) {
      const c = k.controles.find((x) => x.naam.includes(v.commit));
      assert.equal(c.uitslag, null, `${v.commit} leverde uitslag ${c.uitslag} op`);
      assert.match(c.meting, /NIET GEMETEN/);
    }
    assert.equal(k.goedgekeurd, false, 'een bron met een niet-gemeten controle is goedgekeurd');
  });

  test('een LEGE boom is geen schone release', () => {
    const git = nagebootsteGit({
      commits: Object.fromEntries([[sha, sha], ...VERBODEN_VOOROUDERS.map((v) => [v.commit, v.commit])]),
      ouders: { [sha]: [] },
      bomen: { [sha]: 'boom' },
      voorouderVan: { [sha]: [] },
      bestanden: { [sha]: [] },
    });
    const k = keurBron(sha, { git });
    assert.equal(k.goedgekeurd, false);
    const leeg = k.controles.find((c) => /niet leeg/.test(c.naam));
    assert.equal(leeg.uitslag, false);
    assert.equal(leeg.meting, '0 bestand(en)');
  });

  test('een object dat geen commit is levert NIET GEMETEN en geen goedkeuring', () => {
    const k = keurBron('een-boom', { git: nagebootsteGit({}) });
    assert.equal(k.bestaat, false);
    assert.equal(k.sha, null);
    assert.equal(k.goedgekeurd, null);
  });
});

/* ========================================================================== */
describe('§17 · de drift tussen de genoemde bron en een verse bouw wordt gemeten', () => {
  const sha = 'aaaa111122223333444455556666777788889999';

  test('een genoemde bron die werk MIST, levert drift op en geen goedkeuring van de inhoud', () => {
    /* §17: *"Controleer dat alle definitieve wijzigingen zijn opgenomen in de
       veilige release."* Gemeten op 5 december 2026 op de echte boom: de
       eerder gemelde schone wortelcommit verschilt 103 paden van een bouw op
       de definitieve commit. Een procedure die die bron zou gebruiken, zou
       werk uitrollen dat er niet in zit. */
    const git = nagebootsteGit({
      commits: Object.fromEntries([[sha, sha], ...VERBODEN_VOOROUDERS.map((v) => [v.commit, v.commit])]),
      ouders: { [sha]: [] },
      bomen: { [sha]: 'oude-boom' },
      voorouderVan: { [sha]: [] },
      bestanden: { [sha]: ['index.html'] },
      diff: ['M\tapi/server.js', 'A\tdata/nieuw.json'],
    });
    const r = bepaalReleasebron({
      genoemd: sha,
      git,
      bouwer: () => ({ ok: true, commit: 'n'.repeat(40), boom: 'nieuwe-boom', controles: [] }),
    });
    assert.equal(r.bron, 'GENOEMD');
    assert.equal(r.drift.gemeten, true);
    assert.equal(r.drift.gelijk, false);
    assert.equal(r.drift.paden, 2);
    assert.deepEqual(r.drift.voorbeelden, ['M\tapi/server.js', 'A\tdata/nieuw.json']);
  });

  test('een mislukte verse bouw levert NIET GEMETEN op en niet "geen drift"', () => {
    const git = nagebootsteGit({
      commits: Object.fromEntries([[sha, sha], ...VERBODEN_VOOROUDERS.map((v) => [v.commit, v.commit])]),
      ouders: { [sha]: [] },
      bomen: { [sha]: 'oude-boom' },
      voorouderVan: { [sha]: [] },
      bestanden: { [sha]: ['index.html'] },
    });
    const r = bepaalReleasebron({
      genoemd: sha, git, bouwer: () => ({ ok: false, waarom: 'write-tree faalde' }),
    });
    assert.equal(r.drift.gemeten, false);
    assert.equal(r.drift.gelijk, null);
    assert.match(r.drift.waarom, /write-tree/);
  });

  test('met --metDrift uit wordt er niets gebouwd en is de drift null', () => {
    let gebouwd = 0;
    const r = bepaalReleasebron({
      genoemd: sha,
      git: schoneBron(sha),
      bouwer: () => { gebouwd += 1; return { ok: true, commit: 'x'.repeat(40), boom: 'y', controles: [] }; },
      metDrift: false,
    });
    assert.equal(gebouwd, 0);
    assert.equal(r.drift, null);
  });
});

/* ========================================================================== */
describe('§17 · de gebouwde bron neemt de keuring van de bouwer over', () => {
  test('een afgekeurde controle van de bouwer maakt de bron niet goedgekeurd', () => {
    const sha = 'bbbb111122223333444455556666777788889999';
    const git = nagebootsteGit({
      commits: Object.fromEntries([[sha, sha], ...VERBODEN_VOOROUDERS.map((v) => [v.commit, v.commit])]),
      ouders: { [sha]: [] },
      bomen: { [sha]: 'boom' },
      voorouderVan: { [sha]: [] },
      bestanden: { [sha]: ['index.html'] },
    });
    const r = bepaalReleasebron({
      genoemd: null,
      git,
      bouwer: () => ({
        ok: true,
        commit: sha,
        boom: 'boom',
        /* DE BOUWER GEBRUIKT `goed` EN NIET `uitslag`, en dat verschil is
           precies waar een overname fout kan gaan: een onbekend veld leest als
           `undefined` en `undefined !== true`, dus zou alles afkeuren — of,
           erger, met een losse vergelijking alles goedkeuren. */
        controles: [{ naam: 'iets', goed: false, meting: '1 bevinding' }],
        aantallen: { toegelaten: 1 },
      }),
    });
    assert.equal(r.bron, 'GEBOUWD');
    assert.equal(r.goedgekeurd, false);
  });

  test('een gebouwde bron zonder bevindingen wordt goedgekeurd en draagt geen drift', () => {
    const sha = 'cccc111122223333444455556666777788889999';
    const git = nagebootsteGit({
      commits: Object.fromEntries([[sha, sha], ...VERBODEN_VOOROUDERS.map((v) => [v.commit, v.commit])]),
      ouders: { [sha]: [] },
      bomen: { [sha]: 'boom' },
      voorouderVan: { [sha]: [] },
      bestanden: { [sha]: ['index.html', 'api/server.js'] },
    });
    const r = bepaalReleasebron({
      genoemd: null,
      git,
      bouwer: () => ({
        ok: true, commit: sha, boom: 'boom', controles: [{ naam: 'iets', goed: true, meting: 'geen' }],
        aantallen: { toegelaten: 2 }, takvoorstel: 'release/schoon-proef',
      }),
    });
    assert.equal(r.goedgekeurd, true, r.grond);
    assert.equal(r.drift.gelijk, true);
    assert.equal(r.takvoorstel, 'release/schoon-proef');
  });
});
