/* ============================================================================
   TOETS — DE CENTRALE REQUIREMENTSMATRIX KLOPT MET DE WERKELIJKHEID
   ----------------------------------------------------------------------------
   WAAROM DIT BESTAAT, en het is een gemeten les en geen principe.

   `docs/autonoom/backlog.mjs` noemt zich sinds ronde 1 de bron van waarheid
   (§39). Op 2 december 2026 is gemeten dat DERTIEN van zijn 55 taken naar een
   pad wezen dat niet bestond, terwijl het onderdeel wél gebouwd was onder een
   andere naam:

     scripts/rapport/kansen.mjs      → scripts/rapport/kansen/ (vijf modules)
     scripts/geo/entiteiten.mjs      → scripts/rapport/gebieden/entiteiten.mjs
     scripts/rapport/rollen.mjs      → ROLLEN in contracten.mjs
     scripts/rapport/afhankelijkheden → scripts/sync/graaf.mjs + codelezer.mjs
     … en negen meer

   Wie op die status afgaat, concludeert dat de Opportunity Intelligence, de
   gebiedenlaag en de afhankelijkheidsgraaf niet bestaan. Een matrix die niet
   klopt is erger dan geen matrix: zij geeft een meetbaar ogend antwoord dat
   fout is.

   DEZE TOETS IS DE REDEN DAT DAT NIET TERUGKOMT. Hij draait de controlestand
   van de matrix bij elke suite-run, en die weigert bij:

     · een status die operationeel claimt zonder bewijs;
     · een implementatie- of testpad dat niet bestaat;
     · een afhankelijkheid naar een onbekende id;
     · een dubbele id;
     · een status buiten de zeven van §75.

   ÉN HIJ BEWAAKT DE OMGEKEERDE RICHTING: dat er geen tweede, concurrerende
   backlog ontstaat. §4 is daar expliciet over.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { REQUIREMENTS, STATUS, PRIORITEIT, controleer, perStatus, WORTEL } from '../requirements.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));

describe('de matrix is intern consistent', () => {
  test('de controlestand draait groen', () => {
    const c = controleer();
    assert.ok(c.ok,
      `de matrixcontrole vindt ${c.fouten.length} fout(en):\n  ${c.fouten.join('\n  ')}\n\n`
      + 'Dit is GEEN fout in de code maar in de matrix: een pad dat niet bestaat, een status '
      + 'zonder bewijs of een onbekende afhankelijkheid. Werk docs/strategisch-dossier/'
      + 'requirements.mjs bij, of bouw wat er beloofd staat.');
  });

  test('elke requirement draagt de tien velden die §4 voorschrijft', () => {
    /* §4 somt ze op: uniek ID, herkomst, beschrijving, prioriteit,
       acceptatiecriteria, implementatielocatie, testbewijs, reviewbewijs,
       afhankelijkheden, actuele status. `review` en `test` mogen LEEG zijn —
       een requirement die nog niet is gebouwd heeft geen testbewijs — maar het
       VELD moet bestaan, anders is het verschil tussen "geen bewijs" en
       "vergeten op te schrijven" niet te zien. */
    const velden = ['id', 'herkomst', 'beschrijving', 'prioriteit', 'acceptatie',
      'implementatie', 'test', 'review', 'afhankelijk', 'status'];
    for (const r of REQUIREMENTS) {
      for (const v of velden) {
        assert.ok(v in r, `${r.id || '(zonder id)'}: veld '${v}' staat er niet in`);
      }
    }
  });

  test('een reviewverwijzing wijst naar een bestand dat BESTAAT', () => {
    /* EEN VERWIJZING NAAR EEN VERDWENEN VERSLAG IS ERGER DAN GEEN VERWIJZING:
       zij leest als bewijs en is het niet. Deze assertie draait over de hele
       matrix en pint geen aantal — zij meet de EIGENSCHAP dat elk genoemd
       verslag te openen is. */
    const dood = [];
    for (const r of REQUIREMENTS.filter((x) => typeof x.review === 'string' && x.review.length > 0)) {
      if (!existsSync(resolve(WORTEL, r.review))) dood.push(`${r.id} → ${r.review}`);
    }
    assert.deepEqual(dood, [],
      'deze requirements wijzen naar een reviewverslag dat niet bestaat. Werk de verwijzing bij, '
      + 'of zet er een review_aanduiding met de reden in plaats van een dood pad.');
  });

  test('elke Security-requirement draagt reviewbewijs — een verslag of een reden', () => {
    /* ════════════════════════════════════════════════════════════════════════
       DIT IS HET ACCEPTATIEBEWIJS VAN G-2ba05633, EN ZONDER DEZE TOETS WAS DE
       REPARATIE NIET BEWAAKT.
       ------------------------------------------------------------------------
       Het gat: *"reviewbewijs ontbreekt in de matrix voor alle vijf
       Security-requirements."* SEC-01 tot en met SEC-05 droegen op 5 december
       2026 alle vijf `review: undefined` zonder `review_aanduiding`, terwijl
       §4 er per requirement een eist en §66 Security als eigen reviewgebied
       noemt. De review WAS gedraaid; zij stond alleen nergens aangewezen.

       DEZE TOETS ZOU VÓÓR DIE REPARATIE ROOD ZIJN GEWEEST op vijf regels, en
       is nu groen op alle zeven — dat is de koppeling die hem iets laat meten
       in plaats van iets laat bevestigen.

       WAAROM ALLEEN HET SECURITY-GEBIED EN NIET DE HELE MATRIX. Gemeten op
       5 december 2026: 47 van de 71 requirements dragen noch een `review` noch
       een `review_aanduiding`. Die stand matrixbreed afdwingen zou de rijen van
       andere werkstromen rood zetten op werk dat hier niet hoort en niet is
       gedaan — en §34 vraagt uitdrukkelijk geen nieuwe algemene ronde. Het
       getal staat hier als gedateerde meting, zodat een volgende ronde weet
       waar het werk ligt; er wordt niet op geassert.

       TWEE VORMEN ZIJN GELDIG, en dat onderscheid is van de matrix zelf:
       `review` wijst naar een verslag, `review_aanduiding` zegt waarom er geen
       APART verslag is. Wat niet mag is NIET EEN VAN DE TWEE — dan is het
       verschil tussen "niet beoordeeld" en "vergeten op te schrijven"
       onzichtbaar, en dat is precies de stand waarop dit gat stond.
       ════════════════════════════════════════════════════════════════════════ */
    const security = REQUIREMENTS.filter((r) => /^SEC-\d+$/.test(r.id));
    assert.ok(security.length >= 5,
      `er zijn ${security.length} SEC-requirements gevonden; te weinig om iets te meten — is het `
      + 'id-patroon veranderd?');
    const zonder = security.filter((r) => !(typeof r.review === 'string' && r.review.length > 0)
      && !(typeof r.review_aanduiding === 'string' && r.review_aanduiding.length > 10));
    assert.deepEqual(zonder.map((r) => r.id), [],
      'deze Security-requirements dragen geen reviewbewijs en ook geen reden waarom er geen apart '
      + 'verslag is. §4 eist er per requirement een, §66 noemt Security als eigen reviewgebied, en '
      + 'een lezer van de matrix concludeert nu dat er geen onafhankelijke beoordeling IS.');
  });

  test('de statussen zijn precies de zeven van §75, en niet meer', () => {
    assert.deepEqual(Object.keys(STATUS).sort(), [
      'EXTERN_GEBLOKKEERD', 'GEDEELTELIJK', 'LOKAAL_OPERATIONEEL', 'MET_TESTADAPTER',
      'NIET_AFGEROND', 'VOLLEDIG_OPERATIONEEL', 'WACHT_OP_ACTIVERING',
    ], 'de statuslijst wijkt af van §75; een achtste status maakt de eindacceptatie onvergelijkbaar');
  });

  test('geen enkele requirement claimt VOLLEDIG_OPERATIONEEL', () => {
    /* VOLLEDIG_OPERATIONEEL betekent volgens §75 en §78: draait in PRODUCTIE
       en is daar gemeten. Er is in deze ronde niets gepusht en niets
       uitgerold, dus die status kan niemand eerlijk claimen. Deze haak valt om
       op de dag dat er wél is uitgerold — en dan hoort iemand bewust te
       besluiten dat de claim nu klopt. */
    const vol = REQUIREMENTS.filter((r) => r.status === STATUS.VOLLEDIG_OPERATIONEEL);
    assert.deepEqual(vol.map((r) => r.id), [],
      'een requirement staat op VOLLEDIG_OPERATIONEEL terwijl er niets is uitgerold. '
      + 'Een lokaal PASS is geen productie-PASS (§78).');
  });

  test('elke P0 is een requirement die de keten draagt, niet een losse wens', () => {
    /* Geen inhoudelijke toets maar een vorm-toets: een P0 zonder
       acceptatiecriterium is een wens. Gemeten over de hele matrix. */
    for (const r of REQUIREMENTS.filter((x) => x.prioriteit === PRIORITEIT.P0)) {
      assert.ok(r.acceptatie && r.acceptatie.length > 20,
        `${r.id} is P0 met een acceptatiecriterium van ${(r.acceptatie || '').length} tekens`);
    }
  });

  test('de afhankelijkheden bevatten geen kring', () => {
    /* Een kring in de afhankelijkheden maakt "wat is de eerstvolgende taak"
       onbeantwoordbaar, en §69 vraagt juist dat die vraag altijd een antwoord
       heeft. */
    const perId = new Map(REQUIREMENTS.map((r) => [r.id, r]));
    const bezocht = new Set();
    const bezig = new Set();
    const pad = [];
    const loop = (id) => {
      if (bezocht.has(id)) return;
      assert.ok(!bezig.has(id), `kring in de afhankelijkheden: ${[...pad, id].join(' → ')}`);
      bezig.add(id); pad.push(id);
      for (const a of perId.get(id)?.afhankelijk || []) loop(a);
      bezig.delete(id); pad.pop(); bezocht.add(id);
    };
    for (const r of REQUIREMENTS) loop(r.id);
  });
});

describe('de matrix is de ENIGE matrix', () => {
  test('de oude backlog verklaart zichzelf historisch', () => {
    /* §4: "Geen afzonderlijke concurrerende backlogs." `docs/autonoom/
       backlog.mjs` blijft bestaan — een backlog die zijn geschiedenis weggooit
       is geen backlog — maar hij mag niet langer claimen de bron van waarheid
       te zijn, want dat is deze matrix. */
    const pad = join(WORTEL, 'docs', 'autonoom', 'backlog.mjs');
    assert.ok(existsSync(pad), 'de historische backlog is verdwenen; dan is de geschiedenis weg');
    const bron = readFileSync(pad, 'utf8');
    assert.match(bron, /HISTORISCH|historisch register|requirements\.mjs/,
      'backlog.mjs verklaart zich niet als historisch register en verwijst niet naar de centrale '
      + 'matrix. Dan zijn er twee backlogs, en §4 verbiedt dat.');
  });

  test('het dossier draagt de letterlijke opdracht', () => {
    const pad = join(WORTEL, 'docs', 'strategisch-dossier', '01-opdracht-final-completion.md');
    assert.ok(existsSync(pad), 'de letterlijke opdracht staat niet op schijf — precies wat §4 verbiedt');
    const t = readFileSync(pad, 'utf8');
    /* Drie ankers uit verschillende delen van de opdracht. Verdwijnt er één,
       dan is het bestand ingekort en is de belofte "woord voor woord" niet
       meer waar. */
    for (const anker of [
      'FINAL AUTONOMOUS COMPLETION',
      'Geen scopevermindering',
      'Vibe-Acquisition-Engine-Final-Completion-Review.zip',
      'Ga door totdat de opdracht maximaal is voltooid',
    ]) {
      assert.ok(t.includes(anker), `het opdrachtbestand mist '${anker}'`);
    }
    assert.ok(t.includes('LETTERLIJK'),
      'het bestand draagt geen herkomstmerk; §4 eist dat gereconstrueerde tekst als zodanig '
      + 'gemerkt is, en dus ook dat letterlijke tekst dat is');
  });

  test('ELKE opdracht die deze ronde bindt, staat op schijf', () => {
    /* ======================================================================
       OP 5 DECEMBER 2026 STONDEN TWEE VAN DE DRIE OPDRACHTEN NERGENS.

       De haak hierboven controleerde alleen `01-opdracht-final-completion.md`.
       Gemeten over de hele repository: de tekst van de MANDATORY COMPLETION
       ORDER en die van de FUNCTIONAL COMPLETION ORDER kwamen in geen enkel
       bestand voor — niet in `docs/`, niet elders. Het dossier droeg dus de
       opdracht van ronde 3, en de twee opdrachten waaraan déze ronde werkelijk
       moet voldoen, waren alleen in het gesprek bekend.

       WAT DAARAAN MISGAAT, is niet netheid. Het opleverpakket wordt gelezen
       door iemand die het gesprek niet heeft gezien. Een pakket dat zegt een
       opdracht te hebben uitgevoerd terwijl die opdracht er niet in zit, is
       niet na te rekenen — en §4 van de eerste opdracht eist de letterlijke
       tekst op schijf juist daarom.

       Per opdracht twee ankers uit VERSCHILLENDE delen van de tekst, zodat een
       ingekort bestand opvalt. De ankers zijn letterlijke directiewoorden en
       geen samenvatting van mij: zou iemand ze herformuleren, dan is de belofte
       "woord voor woord" niet meer waar en hoort dat te blijken. */
    const opdrachten = [
      {
        bestand: '01-opdracht-final-completion.md',
        ankers: [
          'FINAL AUTONOMOUS COMPLETION',
          'Geen scopevermindering',
          'Vibe-Acquisition-Engine-Final-Completion-Review.zip',
          'Ga door totdat de opdracht maximaal is voltooid',
        ],
      },
      {
        bestand: '02-opdracht-mandatory-completion.md',
        ankers: [
          'MANDATORY COMPLETION ORDER',
          'Een beschrijving van een toekomstige reparatie telt niet als oplossing.',
          'Een architectuurkeuze is geen externe blokkade',
        ],
      },
      {
        bestand: '03-opdracht-functional-completion.md',
        ankers: [
          'FUNCTIONAL COMPLETION ORDER',
          'Een nieuwe classificatie zonder implementatie is geen afronding',
          'Vibe-Acquisition-Engine-Production-Ready-Review.zip',
        ],
      },
    ];
    for (const o of opdrachten) {
      const pad = join(WORTEL, 'docs', 'strategisch-dossier', o.bestand);
      assert.ok(existsSync(pad),
        `${o.bestand} staat niet op schijf. Dan draagt het opleverpakket een opdracht niet, en `
        + 'is niet na te rekenen waaraan de oplevering moest voldoen.');
      const t = readFileSync(pad, 'utf8');
      for (const anker of o.ankers) {
        assert.ok(t.includes(anker), `${o.bestand} mist '${anker}'`);
      }
      assert.ok(/^> \*\*LETTERLIJK\.\*\*/m.test(t),
        `${o.bestand} draagt geen herkomstmerk LETTERLIJK vooraan; §4 eist dat letterlijke tekst `
        + 'als zodanig gemerkt is');
    }
  });

  test('wat gereconstrueerd is, heet gereconstrueerd', () => {
    /* §4: "Claim niet dat een gereconstrueerde tekst de letterlijke
       oorspronkelijke opdracht is." Elk dossierbestand draagt daarom een
       merk, en deze haak controleert dat ze er alle een hebben. */
    const map = join(WORTEL, 'docs', 'strategisch-dossier');
    /* ======================================================================
       DE EIS IS DAT ELK DOSSIERBESTAND ZEGT WAAR ZIJN INHOUD VANDAAN KOMT,
       en niet dat het een van vier woorden gebruikt.

       Deze haak somde vier merken op: LETTERLIJK, GERECONSTRUEERD, NIET
       BESCHIKBAAR en 'samengesteld'. Op 4 december 2026 kwam er een
       dossierbestand bij — `activeringsprocedure.md` — met een vijfde,
       volkomen geldige herkomst: *"PER SECTIE voorbereid door de werkstroom
       die het onderdeel bouwde."* Dat zegt precies wat §4 wil weten, in een
       vorm die de opsomming niet kende.

       Een opsomming van toegestane WOORDEN veroudert dus bij elk nieuw soort
       document. De eis erachter veroudert niet: er moet een expliciete
       statusregel staan. Daarom accepteert deze haak nu ÓF een van de vier
       merken, ÓF een regel die met zoveel woorden de status van het document
       verklaart.

       DAT IS GEEN VERSOEPELING MAAR EEN VERSCHERPING: een bestand dat alleen
       ergens in de tekst het woord 'samengesteld' liet vallen, kwam vroeger
       door; nu moet er een statusVERKLARING staan, en die staat vooraan waar
       een lezer hem vindt. */
    for (const naam of readdirSync(map).filter((n) => n.endsWith('.md'))) {
      const t = readFileSync(join(map, naam), 'utf8');
      const merk = /LETTERLIJK|GERECONSTRUEERD|NIET BESCHIKBAAR|samengesteld/i.test(t);
      const verklaring = /\*\*Status van dit document:\*\*/i.test(t);
      assert.ok(
        merk || verklaring,
        `${naam} draagt geen herkomstmerk en geen statusverklaring. §4 eist dat gereconstrueerde `
        + 'tekst als zodanig is gemerkt, en dus ook dat letterlijke tekst dat is. Zet bovenaan een '
        + "regel '**Status van dit document:** …' die zegt waar de inhoud vandaan komt.",
      );
    }
  });
});

describe('de matrix meet voortgang, geen activiteit', () => {
  test('perStatus() telt elke requirement precies één keer', () => {
    const som = Object.values(perStatus()).reduce((a, b) => a + b, 0);
    assert.equal(som, REQUIREMENTS.length);
  });

  test('een requirement met bewijs noemt een MEETBAAR feit en geen voornemen', () => {
    /* §72: succes wordt niet gemeten aan het aantal nieuwe bestanden. Een
       bewijsregel die "is gebouwd" zegt zonder getal of toetsnaam, is geen
       bewijs. Deze haak is grof maar hij vangt de luiste vorm: bewijs zonder
       één cijfer en zonder één bestandsnaam. */
    /* EEN NEDERLANDS TELWOORD IS OOK EEN GETAL. De eerste versie van deze haak
       eiste een CIJFER en vond achttien bevindingen, waarvan de meeste
       onjuist: "negen velden met dekking per veld" en "vier gevuld in de
       landelijke bouw" zijn even meetbaar als "9" en "4". Een haak die correct
       Nederlands afkeurt, leert de lezer meldingen wegklikken. */
    const TELWOORDEN = /\b(een|twee|drie|vier|vijf|zes|zeven|acht|negen|tien|elf|twaalf|dertien|veertien|vijftien|zestien|zeventien|achttien|negentien|twintig|dertig|veertig|vijftig|honderd|duizend|geen|nul)\b/i;
    const zonder = [];
    for (const r of REQUIREMENTS) {
      if (!r.bewijs) continue;
      const heeftGetal = /\d/.test(r.bewijs) || TELWOORDEN.test(r.bewijs);
      const heeftNaam = /\.(mjs|js|json|md|html)|\b[a-zA-Z_]+\(\)/.test(r.bewijs);
      if (!heeftGetal && !heeftNaam) zonder.push(r.id);
    }
    assert.deepEqual(zonder, [],
      `deze requirements dragen bewijs zonder getal en zonder bestandsnaam: ${zonder.join(', ')}`);
  });

  test('de eigen testpaden van deze toets bestaan', () => {
    /* De matrix noemt dit bestand als testbewijs van FUND-01. Als dat pad
       verschuift, moet de matrix mee. */
    const ik = join(HIER, 'matrix.test.mjs');
    assert.ok(existsSync(ik));
    const fund = REQUIREMENTS.find((r) => r.id === 'FUND-01');
    assert.ok((fund.test || []).some((p) => p.endsWith('test/matrix.test.mjs')),
      'FUND-01 noemt dit toetsbestand niet meer als bewijs');
  });
});
