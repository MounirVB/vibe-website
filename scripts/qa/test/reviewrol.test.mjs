/* ============================================================================
   POORT — DE REVIEWROL MAG ZIJN EIGEN INHOUD NIET OPTELLEN
   ----------------------------------------------------------------------------
   §66 vraagt negentien gereviewde gebieden. De vorige oplevering droeg vier
   reviews als bewijs onder die eis, met de tekst *"Vijftien van de negentien
   gebieden zijn nog niet apart gereviewd"*. Dat was eerlijk opgeschreven, maar
   het stond in een los tekstveld en niets mat het.

   `scripts/qa/reviewrol.mjs` meet het wel. Deze poort bewaakt de twee
   eigenschappen waarop zo'n rol stuk gaat:

   1 · DE NOEMER STAAT VAST. Een rol die zijn eigen bestanden optelt, komt
       altijd op honderd procent: vijf reviews zijn dan vijf van de vijf. De
       negentien gebieden komen uit de opdracht en de rol legt wat er ligt
       daartegen.

   2 · EEN ERNSTWOORD IN PROZA IS GEEN BEVINDING. Een rapport dat uitlegt wat
       KRITIEK betekent, of dat schrijft "dit is géén KRITIEK", mag geen
       bevindingen krijgen die niemand heeft gevonden. Dit is de vorm die in
       deze repo ZEVEN keer fout is gegaan — een poort die zijn eigen
       beschrijving leest — en een rol over reviewteksten is er extra gevoelig
       voor, want die teksten praten over ernst.

       DEZE TOETS HEEFT DAT METEEN BEWEZEN. De eerste versie van de rol telde
       elke ernst aan het BEGIN VAN EEN REGEL. Dat leek de juiste scheiding, en
       de toets hieronder liet hem omvallen op één regel uit een methodeparagraaf:
       "HOOG voor een gat dat gegevens blootlegt". Regelpositie is niet genoeg;
       de SECTIE is de scheiding. Zie `sectie()` in reviewrol.mjs.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { GEBIEDEN, STAND, leesRapport, rol } from '../reviewrol.mjs';

describe('de negentien gebieden staan vast', () => {
  test('het zijn er negentien, en zij komen uit §66', () => {
    assert.equal(GEBIEDEN.length, 19, 'de lijst moet de negentien gebieden van §66 dragen');
    /* Een steekproef op de gebieden die in de opdracht letterlijk staan. Gaat
       er een naam veranderen, dan hoort dat een bewuste wijziging te zijn. */
    for (const naam of ['Architectuur', 'Capacity Intelligence', 'Privacy', 'Security', 'Schaalbaarheid']) {
      assert.ok(GEBIEDEN.some((g) => g.naam === naam), `${naam} hoort in de lijst`);
    }
  });

  test('elk gebied draagt een eigen nummer en een eigen sleutel', () => {
    assert.equal(new Set(GEBIEDEN.map((g) => g.nr)).size, 19, 'twee gebieden met hetzelfde nummer lezen hetzelfde bestand');
    assert.equal(new Set(GEBIEDEN.map((g) => g.sleutel)).size, 19, 'twee gebieden met dezelfde sleutel lezen hetzelfde oordeel');
  });

  test('de rol geeft voor ELK gebied een regel, ook zonder rapport', () => {
    const r = rol();
    assert.equal(r.length, 19, 'de rol mag geen gebied overslaan omdat er geen bestand is');
    for (const g of r) {
      assert.ok(Object.values(STAND).includes(g.stand), `${g.naam} heeft geen geldige stand`);
    }
  });
});

describe('een ontbrekend gebied is geen PASS', () => {
  test('zonder rapport is de stand NIET_GEREVIEWD', () => {
    const r = rol();
    /* Welke gebieden nu wel of niet een rapport hebben, verandert terwijl er
       aan gewerkt wordt. Wat NIET mag veranderen is de regel: geen bestand
       betekent NIET_GEREVIEWD, en nooit iets wat op goed lijkt. */
    for (const g of r.filter((x) => !x.bestand)) {
      assert.equal(g.stand, STAND.NIET_GEREVIEWD, `${g.naam} heeft geen bestand en mag niet anders staan`);
      assert.equal(g.oordeel ?? null, null, `${g.naam} heeft geen bestand en mag geen oordeel dragen`);
    }
  });

  test('een rapport ZONDER eindoordeelregel krijgt niet stil een oordeel', () => {
    const gelezen = leesRapport(
      '# Review\n\nIk heb gekeken en het ziet er goed uit. Geen bevindingen.\n',
      { sleutel: 'ARCHITECTUUR' },
    );
    assert.equal(gelezen.oordeel, null,
      'een rapport zonder "EINDOORDEEL ARCHITECTUUR =" hoort RAPPORT_ZONDER_OORDEEL te worden,\n'
      + 'niet GEREVIEWD. Anders telt een reviewer die vergeet af te sluiten als een geslaagde review.');
  });

  test('de eindoordeelregel wordt op de EIGEN sleutel gelezen', () => {
    /* Een rapport over security dat in een citaat het eindoordeel van een
       ANDER gebied aanhaalt, mag dat niet als zijn eigen oordeel krijgen. */
    const tekst = 'In de architectuurreview stond: EINDOORDEEL ARCHITECTUUR = GOED.\nIk kom tot iets anders.\n';
    assert.equal(leesRapport(tekst, { sleutel: 'SECURITY' }).oordeel, null,
      'het oordeel van een ander gebied mag niet als eigen oordeel worden gelezen');
    assert.equal(leesRapport(tekst, { sleutel: 'ARCHITECTUUR' }).oordeel, 'GOED.',
      'de eigen sleutel hoort wel te treffen');
  });
});

describe('een ernstwoord in proza is geen bevinding', () => {
  test('uitleg over wat KRITIEK betekent levert nul bevindingen', () => {
    const tekst = [
      '# Review security',
      '',
      '## Wat ik heb gemeten',
      'Ik gebruik KRITIEK voor een gat waarlangs iemand zonder sleutel binnenkomt,',
      'HOOG voor een gat dat gegevens blootlegt, en MIDDEL voor de rest.',
      'Dit is géén KRITIEK maar een opmerking: de LAAG eronder is in orde.',
      '',
      '## Bevindingen',
      'Geen.',
      '',
      '## Wat ik niet heb kunnen meten',
      'De externe host.',
      '',
      'EINDOORDEEL SECURITY = GOED',
    ].join('\n');
    const g = leesRapport(tekst, { sleutel: 'SECURITY' });
    assert.equal(g.ernst.KRITIEK, 0,
      'de rol telde een ernstwoord uit de TOELICHTING als bevinding. Dat is de zevende-keer-fout\n'
      + 'van deze repo: een poort die zijn eigen beschrijving meet.\n'
      + 'LET OP de geschiedenis van deze toets: de eerste versie van de rol telde elke ernst aan\n'
      + 'het BEGIN VAN EEN REGEL, en viel precies hier om — de regel "HOOG voor een gat dat\n'
      + 'gegevens blootlegt" begint met HOOG en staat in de methodeparagraaf. Regelpositie is dus\n'
      + 'niet genoeg. Tel alleen binnen de sectie `## Bevindingen`.');
    assert.equal(g.ernst.HOOG, 0, 'zelfde grond');
    assert.equal(g.oordeel, 'GOED');
  });

  test('een bevinding aan het begin van een regel wordt wél geteld, in elke opmaak', () => {
    const tekst = [
      '## Bevindingen',
      '- **KRITIEK** `api/server.js:42` — de route staat open',
      '2. HOOG `api/x.js:7` — een veld lekt',
      '* `MIDDEL` iets kleiner',
      '> LAAG een nette opmerking',
      '',
      'EINDOORDEEL SECURITY = BEVINDINGEN (4)',
    ].join('\n');
    const g = leesRapport(tekst, { sleutel: 'SECURITY' });
    assert.equal(g.ernst.KRITIEK, 1, 'een vette ernst na een opsommingsteken hoort te tellen');
    assert.equal(g.ernst.HOOG, 1, 'een genummerde bevinding hoort te tellen');
    assert.equal(g.ernst.MIDDEL, 1, 'een ernst in backticks hoort te tellen');
    assert.equal(g.ernst.LAAG, 1, 'een ernst na een blockquote hoort te tellen');
  });

  test('het verschil tussen GECONFIRMEERD en VERMOEDEN blijft zichtbaar', () => {
    const tekst = [
      '## Bevindingen',
      '- KRITIEK `a.js:1` — GECONFIRMEERD, ik heb hem laten falen',
      '- HOOG `b.js:2` — VERMOEDEN, niet gereproduceerd',
      'EINDOORDEEL SEO = BEVINDINGEN (2)',
    ].join('\n');
    const g = leesRapport(tekst, { sleutel: 'SEO' });
    assert.equal(g.geconfirmeerd, 1);
    assert.equal(g.vermoeden, 1,
      'een VERMOEDEN is een leesbevinding en geen bewijs; dat verschil mag niet wegvallen');
  });

  test('zonder een Bevindingen-kopje wordt er NIETS geteld, en dat is zichtbaar', () => {
    /* Nul bevindingen omdat het kopje ontbreekt is iets anders dan nul
       bevindingen omdat er niets is. Zou de rol dat gelijkstellen, dan leest
       een onafgemaakt rapport als een schone review. */
    const g = leesRapport('# Review\n\nKRITIEK iets, maar zonder kopje.\nEINDOORDEEL GEO = GOED', { sleutel: 'GEO' });
    assert.equal(g.heeftBevindingenKopje, false, 'het ontbreken van het kopje hoort zichtbaar te zijn');
    assert.equal(g.ernst.KRITIEK, 0, 'buiten de sectie wordt niet geteld');
  });

  test('een review zonder "niet gemeten"-kopje wordt als zodanig gemerkt', () => {
    const zonder = leesRapport('## Bevindingen\nGeen.\nEINDOORDEEL GEO = GOED', { sleutel: 'GEO' });
    assert.equal(zonder.heeftNietGemetenKopje, false,
      'een review die zijn eigen grenzen niet opschrijft, hoort op te vallen — anders leest\n'
      + '"geen bevindingen" als "alles gemeten"');
    const met = leesRapport(
      '## Bevindingen\nGeen.\n## Wat ik niet heb kunnen meten\nDe externe bron.\nEINDOORDEEL GEO = GOED',
      { sleutel: 'GEO' },
    );
    assert.equal(met.heeftNietGemetenKopje, true);
  });
});

/* ==========================================================================
   DE TWEEDE HELFT VAN §66 — HET HERSTEL VAN DE KRITIEKE BEVINDINGEN
   --------------------------------------------------------------------------
   §66 vraagt twee dingen, en de rol mat alleen het eerste: reviews over
   negentien gebieden, EN "Herstel bevestigde kritieke bevindingen. Herhaal
   relevante tests na reparatie."

   GEMETEN GEVOLG op 5 december 2026: de rol gaf
   `BEVINDINGEN — 30 kritiek over 17 gebied(en)` en `--streng` gaf exitcode 1,
   terwijl reviewbevindingen.md beschrijft dat alle negentien openstaande
   bevindingen op 3 en 4 december zijn afgehandeld. De rol telt de ernstregels
   in de reviewRAPPORTEN, en die veranderen niet als er wordt gerepareerd —
   het zijn verslagen. Een poort waarvan de uitslag niet KAN veranderen, meet
   niets over de reparatie.

   DRIE EIGENSCHAPPEN WORDEN HIERONDER BEWAAKT, en alle drie zijn een gemeten
   koppeling en niet een vastgepinde omgeving:

   1 · ZONDER REGISTER IS HET NIET GEMETEN, niet nul.
   2 · EEN BEVINDING ZONDER REGISTERINGANG IS EEN GAT — fail-closed. Dit is de
       belangrijkste: de identiteit komt uit de KOPREGEL van het rapport, dus
       een nieuwe kritieke bevinding valt automatisch buiten het register.
   3 · EEN HERSTELCLAIM ZONDER BESTAANDE TOETS IS GEEN BEWIJS. Het register
       MAG zeggen dat iets is opgelost; of er een toets staat die dat
       vasthoudt, meet de rol zelf.
   ======================================================================== */
describe('de herstelkoppeling van §66', () => {
  /* Een register in het geheugen, zodat deze toetsen niets van de werkboom
     nodig hebben. `bestaat` komt als parameter binnen om dezelfde reden. */
  const REGISTER = {
    _gemeten: '2026-12-05',
    bevindingen: [
      { gebied: '09', kenmerk: 'B1', bevinding: '1', stand: 'OPGELOST', bewijs: 'toets/een.test.mjs', waarom: 'grijs las als ruimte' },
      { gebied: '09', kenmerk: 'B2', bevinding: '2', stand: 'DEELS_OPGELOST', bewijs: 'toets/twee.test.mjs', waarom: 'de helft staat nog' },
      { gebied: '05', kenmerk: 'A01', bevinding: '9', stand: 'OPEN', bewijs: null, waarom: 'een uitrolbesluit' },
      { gebied: '05', kenmerk: 'A02', bevinding: '10', stand: 'OPGELOST', bewijs: 'toets/weg.test.mjs', waarom: 'claim zonder bestand' },
    ],
  };
  const BESTAAT = (pad) => /toets\/(een|twee)\.test\.mjs$/.test(pad);

  test('HERSTELD vraagt BEIDE: een herstelstand EN een bestaande toets', async () => {
    const { herstelstandVan, HERSTEL } = await import('../reviewrol.mjs');

    const een = herstelstandVan({ gebied: '09', kenmerk: 'B1' }, REGISTER, BESTAAT);
    assert.equal(een.herstel, HERSTEL.HERSTELD);
    assert.equal(een.bewijs_bestaat, true);

    /* DEELS_OPGELOST telt ook als herstel, zolang er een toets bij staat: een
       bevinding die half is weggenomen en wordt vastgehouden, is iets anders
       dan een bevinding waar niets mee is gebeurd. Wat openstaat staat in
       `waarom`. */
    const twee = herstelstandVan({ gebied: '09', kenmerk: 'B2' }, REGISTER, BESTAAT);
    assert.equal(twee.herstel, HERSTEL.HERSTELD);
    assert.equal(twee.stand, 'DEELS_OPGELOST');
    assert.match(twee.waarom, /de helft staat nog/);
  });

  test('DIT IS DE KERN · een herstelclaim zonder bestaande toets is ZONDER BEWIJS', async () => {
    const { herstelstandVan, HERSTEL } = await import('../reviewrol.mjs');
    const b = herstelstandVan({ gebied: '05', kenmerk: 'A02' }, REGISTER, BESTAAT);
    assert.equal(b.herstel, HERSTEL.ZONDER_BEWIJS,
      'het register zegt OPGELOST en de rol neemt dat aan zonder de toets te zoeken');
    assert.equal(b.bewijs_bestaat, false);
    assert.match(b.waarom, /bestaat niet/);
    /* EN HET MOET ZICHTBAAR ZIJN WAT HET REGISTER BEWEERDE. Zonder dit veld is
       niet na te gaan of de claim verkeerd was of het pad. */
    assert.equal(b.stand, 'OPGELOST');
  });

  test('een herstelclaim ZONDER genoemd toetsbestand is ook zonder bewijs', async () => {
    const { herstelstandVan, HERSTEL } = await import('../reviewrol.mjs');
    const register = { bevindingen: [{ gebied: '13', kenmerk: 'KRITIEK', stand: 'OPGELOST', bewijs: null }] };
    const b = herstelstandVan({ gebied: '13', kenmerk: 'KRITIEK' }, register, BESTAAT);
    assert.equal(b.herstel, HERSTEL.ZONDER_BEWIJS);
    /* `null` en `false` zijn hier twee dingen: niets genoemd is iets anders
       dan een pad dat niet bestaat. Beide zijn geen bewijs, en het verschil
       hoort leesbaar te blijven. */
    assert.equal(b.bewijs_bestaat, null);
    assert.match(b.waarom, /noemt geen toetsbestand/);
  });

  test('FAIL-CLOSED · een bevinding zonder registeringang is NIET_VERANTWOORD', async () => {
    const { herstelstandVan, HERSTEL } = await import('../reviewrol.mjs');
    /* Dit is de eigenschap die de poort fail-closed maakt. De identiteit komt
       uit de KOPREGEL van het rapport, dus het register kan zichzelf niet
       volledig verklaren: een nieuwe kritieke bevinding valt er automatisch
       buiten. */
    const b = herstelstandVan({ gebied: '17', kenmerk: 'B9' }, REGISTER, BESTAAT);
    assert.equal(b.herstel, HERSTEL.NIET_VERANTWOORD);
    assert.equal(b.stand, null);
    assert.equal(b.bewijs_bestaat, null);
    assert.match(b.waarom, /niemand heeft haar verantwoord/);
  });

  test('ZONDER REGISTER is er NIETS GEMETEN, en dat is geen nul', async () => {
    const { herstelstandVan, HERSTEL } = await import('../reviewrol.mjs');
    const b = herstelstandVan({ gebied: '09', kenmerk: 'B1' }, null, BESTAAT);
    assert.equal(b.herstel, HERSTEL.NIET_VERANTWOORD);
    assert.match(b.waarom, /iets anders dan dat er niets is gerepareerd/,
      'een ontbrekend register leest als "niets gerepareerd"');
  });

  test('een OPEN bevinding blijft OPEN, ook als er een toets bij staat', async () => {
    const { herstelstandVan, HERSTEL } = await import('../reviewrol.mjs');
    const register = {
      bevindingen: [{ gebied: '05', kenmerk: 'A01', stand: 'OPEN', bewijs: 'toets/een.test.mjs', waarom: 'een uitrolbesluit' }],
    };
    const b = herstelstandVan({ gebied: '05', kenmerk: 'A01' }, register, BESTAAT);
    assert.equal(b.herstel, HERSTEL.OPEN,
      'een bestaande toets bij een OPEN bevinding mag die niet hersteld maken');
    assert.equal(b.bewijs_bestaat, true, 'de bewijscontrole hoort ook bij een open bevinding te staan');
  });

  test('EXTERN_GEBLOKKEERD is geen herstel', async () => {
    const { herstelstandVan, HERSTEL } = await import('../reviewrol.mjs');
    const register = {
      bevindingen: [{ gebied: '15', kenmerk: 'B2', stand: 'EXTERN_GEBLOKKEERD', bewijs: 'toets/een.test.mjs', waarom: 'buiten deze repository' }],
    };
    assert.equal(
      herstelstandVan({ gebied: '15', kenmerk: 'B2' }, register, BESTAAT).herstel,
      HERSTEL.OPEN,
    );
  });
});

/* ==========================================================================
   HET KENMERK VAN EEN BEVINDING — DE LINKERKANT VAN DE KOPPELING
   --------------------------------------------------------------------------
   De zeventien rapporten met een kritieke bevinding zijn door verschillende
   reviewers geschreven en nummeren niet hetzelfde. Gemeten komen vijf vormen
   voor; alle vijf staan hieronder met een echte koptekst uit de rapporten.
   ======================================================================== */
describe('kenmerkVan · vijf nummervormen uit de echte rapporten', () => {
  const GEVALLEN = [
    ['### A01 · KRITIEK · `aanvraag/aanvraag.js:30` — de publieke API staat op geen enkele origin', 'A01'],
    ['### B-01 · KRITIEK · `api/adapters/crm.js:148` + `scripts/start.mjs:658`', 'B-01'],
    ['### G-01 · KRITIEK · `scripts/seo/lib/adresmatch.mjs:168` — GECONFIRMEERD', 'G-01'],
    ['### 1 · KRITIEK — `api/rapport/aanvraag.js:62` · GECONFIRMEERD', '1'],
    ['### B2 · KRITIEK — `GECONFIRMEERD` — kleurcode -1 wordt "ruimte"', 'B2'],
    ['### KRITIEK 1 — blad 1 noemt een opbrengst boven de bovengrens', 'KRITIEK-1'],
    ['### KRITIEK', 'KRITIEK'],
    ['- **KRITIEK** `api/server.js:42` — de route staat open', 'KRITIEK'],
  ];

  test('elke vorm levert het kenmerk dat de reviewer zelf schreef', async () => {
    const { kenmerkVan } = await import('../reviewrol.mjs');
    for (const [regel, verwacht] of GEVALLEN) {
      assert.equal(kenmerkVan(regel), verwacht, `uit "${regel.slice(0, 50)}" kwam niet ${verwacht}`);
    }
  });

  test('twee bevindingen met hetzelfde kenmerk in één rapport krijgen een volgnummer', async () => {
    const { leesRapport } = await import('../reviewrol.mjs');
    /* Zonder volgnummer zouden beide op dezelfde registeringang vallen en zou
       de een de ander stil verantwoorden. */
    const g = leesRapport(
      '## Bevindingen\n### KRITIEK — de eerste\n### KRITIEK — de tweede\nEINDOORDEEL GEO = BEVINDINGEN (2)',
      { sleutel: 'GEO' },
    );
    assert.equal(g.ernst.KRITIEK, 2);
    assert.deepEqual(g.kritiek.map((k) => k.kenmerk), ['KRITIEK', 'KRITIEK#2']);
  });

  test('de kritieke bevindingen komen MET hun kop uit het rapport', async () => {
    const { leesRapport } = await import('../reviewrol.mjs');
    const g = leesRapport(
      '## Bevindingen\n### B7 · KRITIEK · `x.mjs:1` — iets ergs · GECONFIRMEERD\n'
      + '### B8 · HOOG · `y.mjs:2` — iets minder ergs\nEINDOORDEEL GEO = BEVINDINGEN (2)',
      { sleutel: 'GEO' },
    );
    assert.equal(g.kritiek.length, 1, 'een HOGE bevinding hoort niet in de kritieke lijst');
    assert.equal(g.kritiek[0].kenmerk, 'B7');
    assert.equal(g.kritiek[0].geconfirmeerd, true);
    assert.match(g.kritiek[0].kop, /iets ergs/);
  });
});

/* ==========================================================================
   DE ECHTE RAPPORTEN TEGEN HET ECHTE REGISTER
   --------------------------------------------------------------------------
   Eén toets die de KOPPELING in deze werkboom meet: elke kritieke bevinding
   die de rapporten noemen, hoort in het register te staan. Deze toets pint
   GEEN aantal vast — dan zou hij rood worden zodra er een review bijkomt, en
   dat is precies de verkeerde prikkel. Hij eist dat er niets ONVERANTWOORD
   blijft.
   ======================================================================== */
describe('de echte koppeling in deze werkboom', () => {
  test('geen enkele kritieke bevinding uit de rapporten is onverantwoord', async () => {
    const { rol: roldraai, herstelsamenvatting, HERSTEL } = await import('../reviewrol.mjs');
    const r = roldraai();
    const h = herstelsamenvatting(r);
    const onverantwoord = h.alle.filter((b) => b.herstel === HERSTEL.NIET_VERANTWOORD);
    assert.deepEqual(
      onverantwoord.map((b) => `${b.gebied}/${b.kenmerk}`),
      [],
      'deze kritieke bevindingen staan in een reviewrapport en niet in '
      + 'scripts/qa/kritieke-bevindingen.json',
    );
    /* En er is werkelijk iets gekoppeld. Zonder deze regel zou een leeg
       resultaat — nul kritieke bevindingen gevonden — als groen lezen. */
    assert.ok(h.totaal > 0, 'er zijn nul kritieke bevindingen gekoppeld; dan meet deze toets niets');
  });

  test('elke herstelclaim in het register noemt een toetsbestand dat BESTAAT', async () => {
    const { leesRegister } = await import('../reviewrol.mjs');
    const { existsSync } = await import('node:fs');
    const { join, dirname } = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const wortel = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
    const register = leesRegister();
    assert.ok(register, 'het herstelregister is niet leesbaar');
    const kapot = register.bevindingen
      .filter((b) => ['OPGELOST', 'DEELS_OPGELOST'].includes(b.stand))
      .filter((b) => !b.bewijs || !existsSync(join(wortel, b.bewijs)));
    assert.deepEqual(
      kapot.map((b) => `${b.gebied}/${b.kenmerk} → ${b.bewijs || 'geen bestand'}`),
      [],
      'deze herstelclaims staan zonder standhoudende toets; §66 vraagt juist die toets',
    );
  });
});
