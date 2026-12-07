/* ============================================================================
   TOETS — DE §20-POORT MOET EEN VEROUDERD PAKKET VAN EEN ONGEBOUWD KUNNEN
   ONDERSCHEIDEN
   ----------------------------------------------------------------------------
   §20 somt twintig posten op die minimaal in het opleverpakket moeten zitten.
   `paragraaf20.mjs` legt die lijst tegen de staging.

   DE EIS DIE HIER WORDT GEMETEN IS NIET "staan ze erin". Dat verandert bij elke
   herbouw en een toets die het vastpint, zou de volgende herbouw tegenhouden —
   in deze repository vijf keer gebeurd deze week. Wat hier wordt gemeten is dat
   de POORT twee dingen kan:

     1. EEN VEROUDERD PAKKET IS GEEN ONTBREKEND ONDERDEEL. Een post waarvoor een
        bouwstap bestaat maar die nog niet in de staging staat, is VEROUDERD:
        één herbouw vult hem. Een post zonder bouwstap is ONGEBOUWD: herbouwen
        vult hem nooit. Die twee door elkaar halen zet iemand aan het herbouwen
        van iets dat niet komt, of aan het bijbouwen van iets dat er al is.

     2. DE NOEMER KOMT UIT DE OPDRACHT. `POSTEN` is met de hand gelegd; zou daar
        een post ontbreken, dan meldt de poort twintig van de twintig over een
        lijst van negentien. Daarom leest zij §20 letterlijk uit het
        opdrachtbestand en vergelijkt.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  POSTEN, STAND, meet, meetPost, wordtGebouwd, postenUitOpdracht, WORTEL, EIGEN_UITVOER, AANMELDING,
} from '../paragraaf20.mjs';

/* Een wegwerpstaging, zodat de toets niet aan de echte uitvoer hangt. */
function wegwerpStaging(inhoud) {
  const map = mkdtempSync(join(tmpdir(), 'p20-'));
  for (const [pad, tekst] of Object.entries(inhoud)) {
    const vol = join(map, pad);
    mkdirSync(join(vol, '..'), { recursive: true });
    writeFileSync(vol, tekst);
  }
  return map;
}

describe('de noemer komt uit de opdracht', () => {
  test('§20 wordt letterlijk uit het opdrachtbestand gelezen', () => {
    const uit = postenUitOpdracht();
    assert.ok(Array.isArray(uit), 'de opsomming van §20 is niet gevonden in het opdrachtbestand. '
      + 'Dan is de noemer van deze poort niet na te rekenen.');
    assert.ok(uit.length >= 15, `${uit.length} posten gelezen; §20 somt er meer op`);
  });

  test('de lijst in de code dekt de lijst in de opdracht precies', () => {
    const r = meet({ staging: wegwerpStaging({}) });
    assert.deepEqual(r.ontbrekende_regels, [],
      'een post staat in §20 en niet in POSTEN. Dan meldt de poort een volledige dekking over een '
      + 'te korte lijst.');
    assert.deepEqual(r.extra_regels, [],
      'POSTEN draagt een regel die §20 niet heeft. Dan is de noemer verzonnen.');
    assert.equal(r.noemer_klopt, true);
    assert.equal(r.posten, r.posten_in_de_opdracht);
  });
});

describe('verouderd is iets anders dan ongebouwd', () => {
  test('REGRESSIE · een post met een bouwstap heet VEROUDERD, niet ontbrekend', () => {
    /* De eigenschap, niet de huidige uitslag: pak de posten die vandaag leeg
       staan en eis dat hun oorzaak is vastgesteld. Een lege staging maakt ALLE
       posten leeg, dus is dit meteen een meting over alle twintig. */
    const r = meet({ staging: wegwerpStaging({}) });
    assert.equal(r.leeg, POSTEN.length, 'een lege staging hoort elke post leeg te maken');
    for (const rij of r.rijen) {
      assert.ok(['VEROUDERD', 'ONGEBOUWD', 'NIET_VASTGESTELD'].includes(rij.oorzaak),
        `post ${rij.nr} draagt geen oorzaak. Dan weet een lezer niet of herbouwen helpt.`);
      assert.match(rij.grond, /bouwstap/,
        `post ${rij.nr} meldt niet of er een bouwstap is`);
    }
    /* En de kern: er is ten minste één post waarvoor een bouwstap bestaat. Zou
       dat er geen zijn, dan meet dit onderscheid niets. */
    assert.ok(r.verouderd.length >= 1,
      'geen enkele post heeft een bouwstap; dan kan deze poort het onderscheid niet maken en meet '
      + 'zij alleen afwezigheid');
  });

  test('een post zonder aangewezen pad is NIET_VASTGESTELD, niet LEEG', () => {
    /* Het drietallige geval. "Ik weet niet waar ik moet kijken" is geen
       bevinding, en vier poorten in deze repository meldden een valse bevinding
       doordat ze dat onderscheid niet maakten. */
    const r = meetPost({ nr: 99, post: 'iets', paden: [] }, wegwerpStaging({}));
    assert.equal(r.stand, STAND.NIET_VASTGESTELD);
    assert.match(r.grond, /geen pad/);
  });

  test('wordtGebouwd geeft null als een bouwscript niet te lezen is', () => {
    /* Dezelfde regel, op de andere as: een onleesbaar bouwscript is geen bewijs
       dat de bouwstap ontbreekt. */
    const r = wordtGebouwd(POSTEN[1], { opleveringPad: join(WORTEL, 'bestaat-niet.mjs') });
    assert.equal(r, null, 'een ontbrekend bouwscript levert een harde false in plaats van null');
  });

  test('wordtGebouwd eist BEIDE schakels voor een meting', () => {
    /* Een meting komt alleen in het pakket als oplevering.mjs haar kent ÉN
       eindoplevering.mjs de metingen in de staging legt. Valt de tweede weg,
       dan is 'verouderd' een valse bevinding. */
    const nep = mkdtempSync(join(tmpdir(), 'p20-bouw-'));
    const opl = join(nep, 'oplevering.mjs');
    const eind = join(nep, 'eindoplevering.mjs');
    writeFileSync(opl, "const METINGEN = [{ naam: 'x', bestand: 'gedeeltelijk.txt' }];\n");
    /* eindoplevering die de metingen NIET wegschrijft */
    writeFileSync(eind, 'const STAGING = 1;\n');
    const post = { nr: 3, post: 'x', paden: ['24-testresultaten/metingen/gedeeltelijk.txt'] };
    assert.equal(wordtGebouwd(post, { opleveringPad: opl, eindopleveringPad: eind }), false,
      'de poort noemt dit gebouwd terwijl eindoplevering.mjs de metingen nergens in de staging '
      + 'legt. Dan leest een post als verouderd die nooit in het pakket komt.');

    /* En met beide schakels erin: wél gebouwd. De spiegel, zodat de controle
       hierboven niet per ongeluk altijd false geeft. */
    writeFileSync(eind, "const METINGMAP = join(STAGING, '24-testresultaten', 'metingen');\n"
      + 'const m = meet({ map: METINGMAP, snel: SNEL });\n');
    const uit = wordtGebouwd(post, { opleveringPad: opl, eindopleveringPad: eind });
    assert.ok(Array.isArray(uit) && uit.length === 1,
      `met beide schakels hoort de post gebouwd te zijn, kreeg ${JSON.stringify(uit)}`);
    rmSync(nep, { recursive: true, force: true });
  });
});

describe('een gevulde post wordt als gevuld gelezen', () => {
  test('een bestand onder het aangewezen pad maakt de post GEVULD', () => {
    const staging = wegwerpStaging({ '03-requirementsmatrix/matrix.md': '# matrix\n' });
    const r = meetPost(POSTEN.find((p) => p.nr === 1), staging);
    assert.equal(r.stand, STAND.GEVULD);
    assert.equal(r.gevonden[0].bestanden, 1);
    assert.ok(r.gevonden[0].bytes > 0);
    rmSync(staging, { recursive: true, force: true });
  });

  test('een LEGE map is geen post', () => {
    /* De val: `existsSync` op een map die iemand heeft aangemaakt maar nooit
       gevuld. Dat is een belofte in een opleverpakket, en §20 vraagt inhoud. */
    const staging = mkdtempSync(join(tmpdir(), 'p20-leeg-'));
    mkdirSync(join(staging, '03-requirementsmatrix'), { recursive: true });
    const r = meetPost(POSTEN.find((p) => p.nr === 1), staging);
    assert.equal(r.stand, STAND.LEEG,
      'een lege map wordt als gevulde post gelezen; dan keurt de poort een belofte goed');
    rmSync(staging, { recursive: true, force: true });
  });
});

describe('de poort leest haar eigen uitvoer niet als bewijs', () => {
  test('REGRESSIE · de eigen meting maakt post 14 niet GEVULD', () => {
    /* §24 verbiedt een zelfreferentieel meetinstrument. Deze meting landt in
       `24-testresultaten/metingen/` en dat pad IS post 14. Zonder uitsluiting
       zou de poort haar eigen uitslag als acceptatieresultaat lezen. */
    /* ELKE eigen uitvoer, en niet één. Sinds §35 een eigen uitvoerblad kreeg,
       is EIGEN_UITVOER een LIJST — en een toets die er één van pakte, zou de
       tweede stil buiten de uitsluiting laten vallen. Dat is dezelfde vorm als
       een gepinde vindplaats: zij houdt de uitbreiding tegen die zij bewaakt. */
    const staging = wegwerpStaging(Object.fromEntries(
      EIGEN_UITVOER.map((naam) => [`24-testresultaten/metingen/${naam}`, 'UITSLAG = VOLLEDIG\n']),
    ));
    const post14 = POSTEN.find((p) => p.nr === 14);
    const r = meetPost(post14, staging);
    assert.equal(r.stand, STAND.LEEG,
      'de poort leest haar eigen uitvoer als bewijs voor post 14 "Definitieve acceptatieresultaten". '
      + 'Dan keurt zij het pakket goed op niets anders dan haar eigen uitslag.');
    rmSync(staging, { recursive: true, force: true });
  });

  test('REGRESSIE · een ONTBREEKT.md alleen maakt een post NIET gevuld', () => {
    /* ======================================================================
       `eindoplevering.mjs` schrijft in een onderdeel dat niets opleverde een
       `ONTBREEKT.md` met de reden. Dat is goed gedrag. Maar deze poort telde
       dat bestand als inhoud en meldde de post GEVULD — groen op een bestand
       dat zegt dat het onderdeel leeg is.

       GEMETEN op 5 december 2026: drie onderdelen in de staging droegen niets
       dan een ONTBREEKT.md, en post 13 ("Dashboardbeelden") wijst naar een van
       die drie. Hij stond GEVULD; hij hoort LEEG te staan.

       Vijfde valse positieve in een poort van mijzelf, en dat soort fout is
       duurder dan een gemiste bevinding.
       ==================================================================== */
    const staging = wegwerpStaging({
      [`20-dashboardbeelden/${AANMELDING}`]: '# Geen dashboardbeelden\n\nEr staan geen afdrukken.\n',
    });
    const r = meetPost(POSTEN.find((p) => p.nr === 13), staging);
    assert.equal(r.stand, STAND.LEEG,
      'een onderdeel dat uitsluitend een ONTBREEKT.md draagt, wordt als gevulde post gelezen. Dan '
      + 'keurt de poort een bestand goed dat zegt dat de post leeg is.');
    rmSync(staging, { recursive: true, force: true });

    /* De spiegel: echte inhoud NAAST de aanmelding maakt de post wel gevuld,
       en de aanmelding telt daar niet in mee. */
    const beide = wegwerpStaging({
      [`20-dashboardbeelden/${AANMELDING}`]: '# deels\n',
      '20-dashboardbeelden/beheer-overzicht.png': 'x',
    });
    const r2 = meetPost(POSTEN.find((p) => p.nr === 13), beide);
    assert.equal(r2.stand, STAND.GEVULD);
    assert.equal(r2.gevonden[0].bestanden, 1,
      `${r2.gevonden[0].bestanden} bestand(en) geteld; de aanmelding hoort niet mee te tellen`);
    rmSync(beide, { recursive: true, force: true });
  });

  test('de uitsluiting geldt ALLEEN voor de eigen uitvoer', () => {
    /* De spiegel. Een uitsluiting die te breed is, maakt een echt gevulde post
       leeg — en dat zou een valse bevinding zijn in de andere richting. */
    const staging = wegwerpStaging({
      ...Object.fromEntries(
        EIGEN_UITVOER.map((naam) => [`24-testresultaten/metingen/${naam}`, 'UITSLAG\n']),
      ),
      '24-testresultaten/metingen/suite.txt': 'pass 6777\n',
    });
    const r = meetPost(POSTEN.find((p) => p.nr === 14), staging);
    assert.equal(r.stand, STAND.GEVULD,
      'een echte meting naast de eigen uitvoer maakt de post niet gevuld; de uitsluiting is te breed');
    assert.equal(r.gevonden[0].bestanden, 1,
      `${r.gevonden[0].bestanden} bestand(en) geteld; de eigen uitvoer hoort niet mee te tellen`);
    rmSync(staging, { recursive: true, force: true });
  });

  test('REGRESSIE · deze poort staat NIET in METINGEN', () => {
    /* ======================================================================
       DIT WAS MIJN EIGEN EERSTE PLAATSING, EN ZIJ WAS GEGARANDEERD FOUT.

       `eindoplevering.mjs` doet in deze volgorde: de staging WISSEN, dan de
       metingen draaien, dan de zevenendertig onderdelen bouwen. Een
       §20-meting die in METINGEN staat, kijkt dus naar een map die één regel
       eerder is gewist — en meldt alle twintig posten LEEG, elke run, en
       schrijft dat als §20-bewijs in het pakket.

       Een tweede run na de onderdelen zou het overschrijven, maar dan staat er
       tussentijds een verkeerd antwoord op schijf en blijft dat staan zodra de
       bouw ertussenin afbreekt. Een artefact dat alleen juist is als alles
       goed gaat, is geen bewijs.
       ==================================================================== */
    const bron = readFileSync(join(WORTEL, 'scripts', 'oplevering.mjs'), 'utf8');
    assert.ok(!/naam: 'paragraaf20'/.test(bron),
      'paragraaf20 staat weer in METINGEN. Die metingen draaien in eindoplevering.mjs één regel '
      + 'nadat de staging is gewist, dus meldt deze poort daar gegarandeerd twintig lege posten en '
      + 'schrijft dat als §20-bewijs in het pakket.');
  });

  test('eindoplevering.mjs draait haar NA de onderdelen en schrijft de uitslag weg', () => {
    /* De positieve kant van dezelfde eis, en zij wordt op de ORDE gemeten en
       niet op het woord: de §20-stap moet ná de lus over ONDERDELEN komen. Zou
       iemand haar naar boven schuiven, dan is het gat terug. */
    const bron = readFileSync(join(WORTEL, 'scripts', 'eindoplevering.mjs'), 'utf8');
    const iOnderdelen = bron.indexOf('for (const o of ONDERDELEN)');
    const iP20 = bron.indexOf("await import('./release/paragraaf20.mjs')");
    assert.ok(iOnderdelen !== -1, 'de lus over de zevenendertig onderdelen is niet gevonden');
    assert.ok(iP20 !== -1,
      'eindoplevering.mjs draait de §20-poort niet; dan draagt het pakket geen §20-uitslag');
    assert.ok(iP20 > iOnderdelen,
      'de §20-stap staat VÓÓR het bouwen van de onderdelen. Dan meet zij een staging die daarna '
      + 'nog wordt gevuld, en meldt zij posten leeg die wel in het pakket komen.');
    /* ════════ ELK UITVOERBLAD, EN NIET HET ENE DAT IK TOEN KENDE ══════════
       Hier stond een `assert.match` op de letterlijke regel
       `writeFileSync(join(METINGMAP, 'paragraaf20.txt')`. Sinds §35 een eigen
       blad kreeg, schrijft de stap haar bestandsnamen uit een lus en staat die
       regel er niet meer zo — en de toets werd rood op een uitbreiding die haar
       eis juist RUIMER vervult. De eis is nu de EIGENSCHAP: voor elke naam in
       EIGEN_UITVOER moet de bron die naam noemen én in METINGMAP schrijven. */
    assert.match(bron, /writeFileSync\(join\(METINGMAP,/,
      'de uitslag wordt niet in de metingenmap geschreven; dan staat zij niet in het pakket');
    for (const naam of EIGEN_UITVOER) {
      assert.ok(bron.includes(naam),
        `eindoplevering.mjs noemt '${naam}' niet; dan draagt het pakket die uitslag niet`);
    }
    /* En een omgevallen poort mag geen uitslag worden. */
    assert.match(bron, /NIET GEMETEN — de poort kon niet draaien/,
      'valt de poort om, dan wordt dat niet als NIET GEMETEN vastgelegd — en dan leest een '
      + 'ontbrekende meting als een geslaagde of gefaalde controle');
  });

  test('REGRESSIE · de ZIP die het script legt, blokkeert de volgende run niet', () => {
    /* ========================================================================
       HET OPLEVERSCRIPT BLOKKEERDE ZICHZELF ZODRA HET ÉÉN KEER HAD GEDRAAID.

       `.gitignore` negeerde de oplever-ZIP bij EXACTE NAAM — die van ronde 3.
       Elke ronde krijgt van de opdracht een nieuwe naam, dus viel de nieuwe
       buiten die regel. En het gevolg is erger dan een vuile `git status`:
       `eindoplevering.mjs` legt een kopie in `uitvoer/`, en de §80-controle die
       dat script als EERSTE doet eist een schone werkboom met
       `git status --porcelain` — dat telt ongevolgde bestanden mee. Het pakket
       liet dus zijn eigen kopie achter als enige vuile post, en de VOLGENDE run
       zou daarop weigeren.

       GEMETEN OP 5 DECEMBER 2026 na de eerste bouw van ronde 5: één ongevolgd
       bestand, `uitvoer/Vibe-Acquisition-Engine-Production-Ready-Review.zip`, en
       `werkboomstaat()` gaf schoon=false.

       DEZE CONTROLE PINT GEEN NAAM. Zij leest de naam die het script werkelijk
       bouwt en vraagt git of DIE naam genegeerd wordt. Komt er een ronde 6 met
       een vierde naam, dan meet zij die vierde naam — en valt zij om zodra
       iemand de ignore-regel terug versmalt naar één exacte naam.
       ====================================================================== */
    const eind = readFileSync(join(WORTEL, 'scripts', 'eindoplevering.mjs'), 'utf8');
    const m = /const ZIPNAAM = '([^']+)'/.exec(eind);
    assert.ok(m, 'eindoplevering.mjs noemt geen ZIPNAAM');
    const pad = `uitvoer/${m[1]}`;

    /* `git check-ignore` geeft exitcode 0 als het pad genegeerd wordt, 1 als
       niet. Dat is de enige bron die hier telt: een patroon met het oog
       beoordelen is precies hoe de vorige regel drie rondes lang goed leek. */
    const r = spawnSync('git', ['check-ignore', '-q', pad], { cwd: WORTEL });
    assert.equal(r.status, 0,
      `'${pad}' wordt NIET door .gitignore gedekt. eindoplevering.mjs legt die kopie neer, en de `
      + 'eerste §80-controle van datzelfde script eist een schone werkboom met '
      + '`git status --porcelain`, dat ongevolgde bestanden meetelt. Het pakket blokkeert dan zijn '
      + 'eigen volgende run.');

    /* En de spiegel: de regel mag niet zó breed zijn dat zij de hele uitvoermap
       negeert. `uitvoer/authority/**` is wél gevolgd, en dat hoort zo. */
    const gevolgd = spawnSync('git', ['check-ignore', '-q', 'uitvoer/authority'], { cwd: WORTEL });
    assert.notEqual(gevolgd.status, 0,
      'uitvoer/authority wordt nu ook genegeerd; dan is de ignore-regel te breed geworden en '
      + 'verdwijnen gevolgde opleverbestanden stil uit de historie');
  });

  test('de pakketnaam komt uit de opdracht die NU geldt', () => {
    /* ══════════ DEZE TOETS PINDE DE OPDRACHT VAN DE VORIGE RONDE ════════════
       Zij las §20 van de Functional Completion Order en eiste die naam. Vier
       rondes, vier namen — en bij de vierde werd zij rood op een naam die
       KLOPT: de Final Activation Order vraagt in §35 om
       `Vibe-Acquisition-Engine-Final-Activation.zip`.

       Dat is dezelfde vorm als een gepind aantal: de toets hield de wijziging
       tegen die zij moest bewaken. Zij leest nu de naam uit de NIEUWSTE
       opdracht die er een noemt, en valt terug op de oudere zolang die er is.
       `pakket.mjs` overschrijft geen bestaand bestand, dus een achterlopende
       naam levert een harde weigering en kost een ronde. */
    const naamUit = (bestand, nr) => {
      const pad = join(WORTEL, 'docs', 'strategisch-dossier', bestand);
      if (!existsSync(pad)) return null;
      const blok = new RegExp(`^## ${nr}\\..*$([\\s\\S]*?)^## ${nr + 1}\\.`, 'm')
        .exec(readFileSync(pad, 'utf8'));
      if (!blok) return null;
      const m = /(Vibe-Acquisition-Engine-[A-Za-z-]+\.zip)/.exec(blok[1]);
      return m ? m[1] : null;
    };
    /* De nieuwste eerst. Komt er een vijfde opdracht, dan hoort zij hier
       bovenaan bij — en dan is deze lijst het enige dat verandert. */
    const kandidaten = [
      ['04-opdracht-final-activation.md', 35],
      ['03-opdracht-functional-completion.md', 20],
    ];
    let naam = null;
    let herkomst = null;
    for (const [bestand, nr] of kandidaten) {
      const n = naamUit(bestand, nr);
      if (n) { naam = n; herkomst = `§${nr} van ${bestand}`; break; }
    }
    assert.ok(naam, 'geen enkele opdracht noemt een pakketnaam; dan meet deze toets niets');
    const eind = readFileSync(join(WORTEL, 'scripts', 'eindoplevering.mjs'), 'utf8');
    assert.match(eind, new RegExp(`const ZIPNAAM = '${naam}'`),
      `eindoplevering.mjs bouwt niet '${naam}', de naam die ${herkomst} noemt. pakket.mjs `
      + 'overschrijft geen bestaand bestand, dus wordt dit een harde weigering bij de oplevering.');
  });
});

describe('de uitslag', () => {
  test('BOUWBAAR en UITSLAG zijn twee verschillende dingen', () => {
    /* Een verouderd pakket is ONVOLLEDIG en toch BOUWBAAR: dat is precies het
       onderscheid dat §20 bruikbaar maakt. Zou de poort één uitslag geven, dan
       leest een verouderd pakket als onhaalbaar. */
    const r = meet({ staging: wegwerpStaging({}) });
    assert.equal(r.uitslag, 'ONVOLLEDIG', 'een lege staging is niet volledig');
    assert.equal(typeof r.bouwbaar, 'boolean');
    assert.ok(Array.isArray(r.ongebouwd) && Array.isArray(r.verouderd));
    assert.equal(r.ongebouwd.length + r.verouderd.length
      + r.rijen.filter((x) => x.oorzaak === 'NIET_VASTGESTELD').length, r.leeg,
      'de oorzaken tellen niet op tot het aantal lege posten');
  });

  test('de echte staging levert een uitslag met een grond per post', () => {
    const r = meet();
    assert.equal(r.rijen.length, POSTEN.length);
    for (const rij of r.rijen) {
      assert.ok(Object.values(STAND).includes(rij.stand));
      assert.ok(rij.grond === undefined || rij.grond.length > 20 || rij.stand === STAND.GEVULD,
        `post ${rij.nr} draagt geen bruikbare grond`);
    }
    assert.equal(r.gevuld + r.leeg + r.niet_vastgesteld, POSTEN.length,
      'de standen tellen niet op tot het aantal posten');
  });
});
