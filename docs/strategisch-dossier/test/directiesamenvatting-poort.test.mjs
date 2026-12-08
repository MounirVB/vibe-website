/* ============================================================================
   DE DIRECTIESAMENVATTINGSPOORT — KAN ZIJ NOG ROOD WORDEN?
   ----------------------------------------------------------------------------
   Deze toets bewaakt niet de getallen van vandaag. Zij bewaakt de EIGENSCHAPPEN
   waarzonder de poort stil ophoudt te meten, en elk van die eigenschappen is in
   deze repository al minstens één keer stukgegaan:

     · een poort die alleen een bronVERMELDING als momentopname aanvaardt, kan
       nooit meer rood worden — en dan is een PASS geen meting;
     · een vocabulaire naast een enum loopt uiteen met die enum, en dan valt een
       achtste statuswaarde stil buiten de meting;
     · `Number('3.676')` is 3,676 — een stille factor duizend in een poort;
     · een drietallige uitslag waarvan het derde geval ontbreekt, laat NIET
       GEMETEN als groen lezen;
     · een poort die niets vindt, meldt nul bevindingen en heet dan PASS.

   GEEN AANTAL EN GEEN VINDPLAATS. Er staat hieronder geen enkel verwacht
   aantal requirements, geen enkele bestandsnaam uit het dossier en geen enkel
   regelnummer. Waar een getal in de melding nodig is, wordt het AFGEDRUKT.
   ========================================================================== */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import {
  POSTEN, STATUSLABELS, MARKEERWOORDEN, UITSLAG, ROOD,
  getal, blokken, heeftDatum, heeftMarkering, isMomentopname, documentIsMomentopname,
  inInlineCode, isOpdracht, keurClaim, meet, leesJsonOokBijFoutcode,
} from '../directiesamenvatting-poort.mjs';
import { STATUS } from '../requirements.mjs';

/* ============================================================================
   DE ACHT POSTEN VAN §12
   ========================================================================== */
describe('de poort dekt de acht posten die §12 opsomt', () => {
  /* DE SLEUTELS KOMEN UIT §12 ZELF en zijn daarom een contract en geen
     aantal: §12 somt de posten op waarop de vier documenten in strijd bleken.
     Een post die uit POSTEN verdwijnt, verdwijnt stil uit de meting. */
  const UIT_PARAGRAAF_12 = [
    'requirementsaantallen', 'statuswaarden', 'testaantallen', 'reviewstatus',
    'geografische_dekking', 'commerciele_acceptatie', 'releasevoorwaarden',
    'externe_afhankelijkheden',
  ];

  test('elke post van §12 staat in POSTEN, met een bron en minstens één claimvorm', () => {
    const sleutels = POSTEN.map((p) => p.sleutel);
    console.log(`POSTEN: ${sleutels.length} — ${sleutels.join(', ')}`);
    for (const s of UIT_PARAGRAAF_12) {
      const p = POSTEN.find((x) => x.sleutel === s);
      assert.ok(p, `§12 noemt de post "${s}" en POSTEN draagt hem niet. Doen: voeg hem toe met een `
        + 'bron die bij elke run wordt gelezen. Haal hem NIET uit §12 weg: dan staat de '
        + 'inconsistentie die §12 noemt buiten elke meting.');
      assert.ok(p.bron && p.bron.length > 4, `post ${s} noemt geen bron`);
      assert.ok(Array.isArray(p.claimvormen) && p.claimvormen.length > 0,
        `post ${s} heeft geen claimvorm, en meet dus niets in de documenten`);
      assert.ok(['goedkoop', 'duur'].includes(p.duur),
        `post ${s} zegt niet of zijn bron goedkoop of duur is; zonder dat draait de poort niet of meet zij niets`);
    }
  });

  test('geen twee posten dragen dezelfde sleutel', () => {
    const sleutels = POSTEN.map((p) => p.sleutel);
    assert.equal(new Set(sleutels).size, sleutels.length,
      'twee posten met dezelfde sleutel overschrijven elkaars bronwaarden');
  });

  test('elke claimvorm draagt een naam en een globaal patroon', () => {
    for (const p of POSTEN) {
      for (const v of p.claimvormen) {
        assert.ok(v.naam, `een claimvorm van ${p.sleutel} draagt geen naam`);
        assert.ok(v.patroon.flags.includes('g'),
          `de claimvorm "${v.naam}" van ${p.sleutel} is niet globaal; dan wordt alleen de EERSTE `
          + 'treffer per blok gezien en verdwijnt de tweede stil uit de meting');
      }
    }
  });
});

/* ============================================================================
   HET STATUSVOCABULAIRE LOOPT NIET UITEEN MET §75
   ========================================================================== */
describe('elke eindstatus van §75 heeft precies één prozalabel', () => {
  test('STATUSLABELS dekt STATUS volledig en voegt er niets aan toe', () => {
    const statussen = Object.values(STATUS).sort();
    const gelabeld = Object.keys(STATUSLABELS).sort();
    console.log(`statussen ${statussen.length}, labels ${gelabeld.length}`);
    assert.deepEqual(gelabeld, statussen,
      'STATUSLABELS en STATUS lopen uiteen. Een status zonder label valt stil buiten deze poort; '
      + 'een label zonder status legt een getal tegen een bronwaarde die niet bestaat. Doen: breng '
      + 'ze gelijk — niet door de assertie te versoepelen.');
  });

  test('geen twee statussen delen hetzelfde label', () => {
    const labels = Object.values(STATUSLABELS);
    assert.equal(new Set(labels).size, labels.length,
      'twee statussen met hetzelfde prozalabel maken van een tabelrij een dubbelzinnige claim');
  });
});

/* ============================================================================
   EEN BRONVERMELDING IS GEEN MOMENTOPNAME — DE REGEL DIE DE POORT ROOD HOUDT
   ========================================================================== */
describe('de markeerwoorden kunnen de poort niet ontwapenen', () => {
  /* Woorden die alleen zeggen WAAR een getal vandaan komt. Stond er zo'n woord
     tussen de markeerwoorden, dan was elke gedateerde bronvermelding vanzelf
     een momentopname en kon deze poort nooit meer rood worden. */
  const BRONVERMELDINGEN = ['gemeten met', 'gemeten op', 'bron:', 'volgens', 'blijkens'];

  test('geen markeerwoord is een bronvermelding', () => {
    console.log(`markeerwoorden: ${MARKEERWOORDEN.join(' · ')}`);
    for (const w of MARKEERWOORDEN) {
      for (const b of BRONVERMELDINGEN) {
        assert.notEqual(w.toLowerCase(), b,
          `"${w}" staat als markeerwoord en het is een bronvermelding. Een bronvermelding BEWEERT `
          + 'dat het getal nog klopt; een markeerwoord zegt dat het bij een voorbij moment hoort. '
          + 'Met dit woord erin kan de poort niet meer rood worden.');
      }
    }
  });

  test('een gedateerde bronvermelding alléén is GEEN momentopname', () => {
    const bs = blokken('De matrix meet 66 requirements. Gemeten met `node requirements.mjs --json`\n'
      + 'op 5 december 2026.');
    assert.ok(heeftDatum(bs[0].tekst), 'de datum hoort gevonden te worden');
    assert.equal(heeftMarkering(bs[0].tekst), false,
      'Deze alinea noemt alleen waar het getal vandaan komt. Leest de poort dat als een '
      + 'momentopname, dan laat zij elk verouderd getal met een datum erbij passeren.');
    assert.equal(isMomentopname(bs, 0), false);
  });

  test('een datum MET een markeerwoord in hetzelfde blok IS een momentopname', () => {
    const bs = blokken('Deze tabel is een momentopname van 5 december 2026 en draagt 66 requirements.');
    assert.equal(isMomentopname(bs, 0), true);
  });

  test('een markeerwoord ZONDER datum is geen momentopname', () => {
    const bs = blokken('Deze tabel is een momentopname en draagt 66 requirements.');
    assert.equal(isMomentopname(bs, 0), false,
      'Zonder datum is "momentopname" een vrijbrief zonder vervaldatum: niemand kan nakijken van '
      + 'welk moment het getal was.');
  });

  test('de buur markeert niet meer — een blok markeert zichzelf', () => {
    /* GEMETEN WAAROM DIT ZO MOET. Twee buren in dit dossier dragen beide een
       datum en een markeerwoord en betekenen het omgekeerde van elkaar:
       "de getallen hierboven zijn achterhaald" en "deze tabel WAS verouderd".
       Een poort die de buur leest, kiest in het tweede geval verkeerd. */
    const bs = blokken('De matrix draagt 66 requirements.\n'
      + '\n'
      + '> Deze tabel was tot 5 december 2026 verouderd.');
    assert.equal(bs.length, 2, `er horen twee blokken te zijn, gevonden ${bs.length}`);
    assert.equal(isMomentopname(bs, 0), false,
      'Het eerste blok markeert zichzelf niet. Leest de poort het citaatblok ernaast mee, dan '
      + 'markeert een buur die zegt dat de tabel JUIST is bijgewerkt diezelfde tabel als voorbij.');
    assert.equal(isMomentopname(bs, 1), true, 'het citaatblok markeert zichzelf wel');
  });

  test('een regelafbreking verbergt een markering of een datum niet', () => {
    /* GEMETEN: 05-stand-final-activation.md draagt bovenaan "Elk getal
       hieronder is in die sessie gemeten", in het bestand verdeeld over twee
       regels met een `>` ervoor. Zonder normalisatie vond deze poort die
       markering niet en meldde zij twee verouderingen in een document dat
       zichzelf uitdrukkelijk als momentopname neerzet. */
    const gewikkeld = '> **STATUS:** samengesteld uit metingen van 5 en 6 december\n'
      + '> 2026. Elk getal hieronder is in die sessie\n'
      + '> gemeten; wat niet is gemeten staat als NIET GEMETEN.';
    assert.equal(heeftDatum(gewikkeld), true,
      'de datum valt over een regelafbreking en hoort toch gevonden te worden');
    assert.equal(heeftMarkering(gewikkeld), true,
      'De markering staat over twee regels met een citaatteken ervoor. Wordt zij niet gevonden, dan '
      + 'meldt deze poort verouderingen in een document dat zichzelf als momentopname neerzet — en '
      + 'dan is de enige uitweg het verzwakken van de poort.');
    const bs = blokken(gewikkeld);
    assert.equal(isMomentopname(bs, 0), true);
  });

  test('een documentkop mag het hele document markeren', () => {
    const bs = blokken('# Stand\n'
      + '\n'
      + '> Elk getal hieronder is in die sessie gemeten, op 6 december 2026, en is een momentopname.\n'
      + '\n'
      + '## Cijfers\n'
      + '\n'
      + 'De matrix draagt 66 requirements.');
    assert.equal(documentIsMomentopname(bs), true);
    const naKop = blokken('# Stand\n'
      + '\n'
      + '## Cijfers\n'
      + '\n'
      + 'De matrix draagt 66 requirements.\n'
      + '\n'
      + '> Een voetnoot van 6 december 2026 die één getal als momentopname aanmerkt.');
    assert.equal(documentIsMomentopname(naKop), false,
      'Een markering NA de eerste ##-kop markeert één alinea en niet het hele document. Anders '
      + 'markeert één voetnoot onderaan elk getal erboven.');
  });
});

/* ============================================================================
   DE DRIE — EN VIER — UITSLAGEN
   ========================================================================== */
describe('keurClaim() is drietallig en wordt rood van precies één ding', () => {
  test('gelijk aan de bron is UIT_DE_BRON', () => {
    const u = keurClaim({ claim: 71, bronwaarde: 71, momentopname: false, afdruk: false });
    assert.equal(u.uitslag, UITSLAG.UIT_DE_BRON);
  });

  test('afwijkend en NIET gemarkeerd is VEROUDERD, en dat is de enige rode uitslag', () => {
    const u = keurClaim({ claim: 66, bronwaarde: 71, momentopname: false, afdruk: false });
    assert.equal(u.uitslag, UITSLAG.VEROUDERD);
    assert.ok(ROOD.includes(u.uitslag), 'VEROUDERD hoort de poort rood te maken');
    assert.match(u.grond, /66/, 'de grond hoort het getal uit het document te noemen');
    assert.match(u.grond, /71/, 'de grond hoort het getal uit de bron te noemen');
  });

  test('afwijkend en gemarkeerd is GEDATEERDE_MOMENTOPNAME, en niet rood', () => {
    const u = keurClaim({ claim: 66, bronwaarde: 71, momentopname: true, afdruk: false });
    assert.equal(u.uitslag, UITSLAG.GEDATEERDE_MOMENTOPNAME);
    assert.equal(ROOD.includes(u.uitslag), false);
  });

  test('een bron die NIET GEMETEN is, geeft NIET_GEMETEN en geen nul en geen PASS', () => {
    const u = keurClaim({ claim: 3676, bronwaarde: null, momentopname: false, afdruk: false });
    assert.equal(u.uitslag, UITSLAG.NIET_GEMETEN);
    assert.equal(ROOD.includes(u.uitslag), false,
      'NIET GEMETEN mag de poort niet rood maken — anders is een goedkope run altijd rood en wordt '
      + 'zij niet meer gedraaid.');
    assert.notEqual(u.uitslag, UITSLAG.UIT_DE_BRON,
      'NIET GEMETEN mag al helemáál niet als UIT_DE_BRON doorgaan: dan leest een ongemeten bron als '
      + 'een bevestiging.');
  });

  test('een treffer in een codeblok is een AFDRUK en wordt niet bijgewerkt', () => {
    const u = keurClaim({ claim: 66, bronwaarde: 71, momentopname: false, afdruk: true });
    assert.equal(u.uitslag, UITSLAG.AFDRUK);
    assert.equal(ROOD.includes(u.uitslag), false);
  });
});

/* ============================================================================
   DE TWEE LEESVALLEN
   ========================================================================== */
describe('de duizendpunt en de aanhaling', () => {
  test('getal() leest 3.676 als drieduizendzeshonderdzesenzeventig', () => {
    assert.equal(getal('3.676'), 3676,
      'Number("3.676") is 3,676. Een poort die dat vergelijkt met 3676, meldt een veroudering die '
      + 'er niet is — en één die er wél is ziet zij over het hoofd.');
    assert.equal(getal('7.750'), 7750);
    assert.equal(getal('0'), 0, 'nul is een getal en geen leegte');
    assert.equal(getal(''), null, 'leeg is NIET GEMETEN en niet nul');
    assert.equal(getal(null), null);
  });

  test('inInlineCode() ziet een getal tussen backticks', () => {
    const regel = 'en zou `1 VOLLEDIG_OPERATIONEEL` hebben gemeld';
    const index = regel.indexOf('1 VOLLEDIG');
    assert.equal(inInlineCode(regel, index), true,
      'Een getal tussen backticks is een aanhaling van wat iets ELDERS zei. Werkt de poort dat bij, '
      + 'dan vernietigt zij het bewijs onder een toets.');
    const gewoon = 'de matrix meet 1 VOLLEDIG_OPERATIONEEL';
    assert.equal(inInlineCode(gewoon, gewoon.indexOf('1 VOLLEDIG')), false,
      'een telling in gewone tekst is wél een claim en moet gekeurd worden');
  });

  test('een poort die ROOD is en met code 1 afsluit, is GEEN onleesbare bron', () => {
    /* GEMETEN WAAROM DIT ERBIJ MOEST: eindcriteria.mjs --json drukt geldige
       JSON af en sluit af met 1 zolang het eindoordeel GEEN_PASS is. Zonder
       deze opvang meldde de post Releasevoorwaarden "BRON NIET LEESBAAR"
       terwijl de bron juist precies deed wat zij hoort te doen. Het verschil
       tussen "niet gemeten" en "gemeten en rood" is hier het hele verschil.

       Er wordt een WEGWERPSCRIPT gebruikt en niet eindcriteria.mjs zelf: die
       draait de hele suite en kost minuten. Wat hier wordt getoetst is het
       mechanisme en niet die ene poort. */
    const map = mkdtempSync(join(tmpdir(), 'vibe-poort12-exit-'));
    try {
      const rood = join(map, 'rood.mjs');
      writeFileSync(rood, "console.log(JSON.stringify({criteria:13,gehaald:10,niet_gehaald:3}));process.exit(1);\n");
      const j = leesJsonOokBijFoutcode(rood, [], { cwd: map });
      console.log(`rode poort, exit 1: ${JSON.stringify(j)}`);
      assert.equal(j.criteria, 13);
      assert.equal(j.niet_gehaald, 3);

      const stil = join(map, 'stil.mjs');
      writeFileSync(stil, 'process.exit(2);\n');
      assert.throws(() => leesJsonOokBijFoutcode(stil, [], { cwd: map }),
        'Een bron die NIETS afdrukt en faalt, IS onleesbaar en hoort door te gooien. Anders leest '
        + 'een gebroken bron als een gemeten nul.');
    } finally {
      rmSync(map, { recursive: true, force: true });
    }
  });

  test('isOpdracht() leest de klasse uit de NAAM en niet uit een lijst', () => {
    assert.equal(isOpdracht('04-opdracht-final-activation.md'), true);
    assert.equal(isOpdracht('99-opdracht-een-vijfde-order.md'), true,
      'Een vijfde opdracht hoort er vanzelf buiten te vallen. Staat hier een vaste lijst, dan wordt '
      + 'de volgende opdracht als rapportage gekeurd en "bijgewerkt".');
    assert.equal(isOpdracht('eindrapport.md'), false);
    assert.equal(isOpdracht('05-stand-final-activation.md'), false,
      'een STAND is een rapportage en geen opdracht; haar getallen horen gekeurd te worden');
  });
});

/* ============================================================================
   EEN GETAL IN GEWONE TAAL IS OOK EEN VASTGEPIND GETAL
   ----------------------------------------------------------------------------
   DE BLINDE HOEK, GEMETEN OP 6 DECEMBER 2026. scopedekking.md droeg "Op 6
   december 2026 mat zij 72 requirements met 58 lokaal operationeel, 3 met
   testadapter, 2 wachtend op activering en 9 gedeeltelijk", en de bron mat op
   diezelfde dag 59, 4, 1 en 8. Vier van de vijf getallen fout — en deze poort
   meldde nul verouderde aantallen, want haar statusclaim keek alleen naar de
   HOOFDLETTERvorm `LOKAAL_OPERATIONEEL`.

   §12 verbiedt een vastgepind aantal dat per release met de hand moet worden
   bijgewerkt. Of dat aantal naast een enum of naast een prozalabel staat,
   verandert daar niets aan.
   ========================================================================== */
describe('de statusclaim leest beide schrijfwijzen', () => {
  const statuspost = () => {
    const p = POSTEN.find((x) => x.sleutel === 'requirementstatussen')
      || POSTEN.find((x) => x.claimvormen?.some((v) => /statuswaarde|prozalabel/i.test(v.naam)));
    assert.ok(p, 'geen post met een statusclaimvorm; dan meet deze toets niets');
    return p;
  };

  /** Alle treffers van alle claimvormen van deze post op één regel tekst. */
  const vang = (post, tekst) => {
    const uit = [];
    for (const v of post.claimvormen) {
      const re = new RegExp(v.patroon.source, v.patroon.flags);
      for (const m of tekst.matchAll(re)) {
        const r = v.uit(m);
        if (r) uit.push(r);
      }
    }
    return uit;
  };

  test('de HOOFDLETTERvorm wordt gevonden — dat kon zij al', () => {
    const treffers = vang(statuspost(), 'de matrix staat op 53 LOKAAL_OPERATIONEEL en 9 GEDEELTELIJK');
    assert.deepEqual(
      treffers.filter((t) => t.sleutel === 'LOKAAL_OPERATIONEEL').map((t) => t.waarde), [53],
    );
    assert.deepEqual(treffers.filter((t) => t.sleutel === 'GEDEELTELIJK').map((t) => t.waarde), [9]);
  });

  test('en het PROZALABEL ook — dat is de reparatie', () => {
    /* DE REGEL DIE ERDOOR GLIPTE, letterlijk. */
    const treffers = vang(statuspost(), 'Op 6 december 2026 mat zij 72 requirements met 58 lokaal operationeel');
    const lo = treffers.filter((t) => t.sleutel === 'LOKAAL_OPERATIONEEL');
    assert.deepEqual(lo.map((t) => t.waarde), [58],
      'het prozalabel "58 lokaal operationeel" wordt niet als statusclaim gelezen; dan kan elk '
      + 'getal in gewone taal verouderen zonder dat deze poort het ziet');
  });

  test('élke status van §75 is in beide schrijfwijzen te vinden', () => {
    /* GEEN LIJST IN KOPIE. De statussen komen uit STATUS en de labels uit
       STATUSLABELS, dus kan een achtste status hier niet stil buiten vallen —
       en een label dat verandert, verandert de toets mee. */
    const post = statuspost();
    for (const naam of Object.values(STATUS)) {
      const label = STATUSLABELS[naam];
      assert.ok(label, `status ${naam} heeft geen prozalabel; dan valt zij buiten de poort`);

      const enumVorm = vang(post, `er staan 7 ${naam} in de matrix`);
      assert.ok(enumVorm.some((t) => t.sleutel === naam && t.waarde === 7),
        `"7 ${naam}" wordt niet als claim gelezen`);

      const prozaVorm = vang(post, `er staan 7 ${label} in de matrix`);
      assert.ok(prozaVorm.some((t) => t.sleutel === naam && t.waarde === 7),
        `"7 ${label}" wordt niet als claim gelezen, terwijl dat de prozavorm van ${naam} is`);
    }
  });

  test('en een getal zonder status blijft een getal', () => {
    /* De tegenproef: zonder dit geval zou een patroon dat ELK getal vangt ook
       groen staan, en dan meldt de poort claims die er niet zijn. */
    const treffers = vang(statuspost(), 'er zijn 14 gemeenten en 7 gebieden gemeten');
    assert.deepEqual(treffers, [],
      'een getal zonder statuswoord wordt toch als statusclaim gelezen');
  });
});

/* ============================================================================
   EN DE POORT MOET OP HET ECHTE DOSSIER IETS VINDEN
   ========================================================================== */
describe('de poort meet werkelijk iets', () => {
  test('zij vindt claims in het echte dossier, en minstens één komt uit de bron', async () => {
    const u = await meet({ volledig: false });
    console.log(`AFGEDRUKT EN NIET VASTGELEGD: ${u.claims.length} claim(s) over ${u.documenten} `
      + `document(en); per uitslag ${JSON.stringify(u.per_uitslag)}`);
    assert.ok(u.claims.length > 0,
      'Geen enkele claimvorm vond iets in het dossier. Dan is STAND = PASS geen meting maar een '
      + 'lege lijst. Doen: leg de claimvormen tegen de documenten; de documenten zijn veranderd of '
      + 'een patroon is te scherp geworden.');
    const uitDeBron = u.claims.filter((c) => c.uitslag === UITSLAG.UIT_DE_BRON);
    assert.ok(uitDeBron.length > 0,
      'Geen enkele claim kwam uit zijn bron. Dat kan: dan staat het dossier vol momentopnamen. Maar '
      + 'het betekent ook dat de vergelijking zelf nooit is uitgevoerd met een uitkomst, en dat is '
      + 'niet van een gebroken vergelijking te onderscheiden.');
  });

  test('de goedkope bronnen zijn in deze run WEL gemeten', async () => {
    const u = await meet({ volledig: false });
    assert.deepEqual(u.bronfouten, [],
      `een bron van §12 kon niet worden gelezen: ${JSON.stringify(u.bronfouten)}`);
    for (const p of u.posten) {
      if (POSTEN.find((x) => x.sleutel === p.sleutel).duur !== 'goedkoop') continue;
      const gemeten = Object.entries(p.waarden || {})
        .filter(([k]) => k !== 'bron_in_strijd')
        .filter(([, v]) => v !== null);
      assert.ok(gemeten.length > 0,
        `de goedkope bron van post ${p.sleutel} levert uitsluitend NIET GEMETEN. Een goedkope bron `
        + 'die niets meet, laat elke claim erover ongekeurd passeren.');
    }
  });

  /* ==========================================================================
     EN DIT IS DE POORT ZELF, IN DE CENTRALE SUITE
     --------------------------------------------------------------------------
     Zonder dit geval bestaat de poort en draait zij nergens. §12 vraagt niet om
     een beschikbaar commando maar om een rapportage die de actuele gevalideerde
     gegevens leest, en dat is alleen af te dwingen door de suite rood te maken
     zodra een dossierdocument een getal draagt dat zijn bron niet meer meet.

     DE GOEDKOPE MODUS IS MET OPZET. De dure bronnen (de hele toetssuite, de
     eindcriteria) blijven hier NIET GEMETEN; zij draaien met
     `--volledig`. Een toets die de hele suite nog eens vanuit de suite start,
     is niet te draaien.
     ======================================================================== */
  test('geen dossierdocument draagt een aantal dat zijn bron niet meer meet', async () => {
    const u = await meet({ volledig: false });
    const regels = u.verouderd.map((c) => `${c.document}:${c.regel} — ${c.post}/${c.sleutel}: `
      + `document ${c.claim}, bron nu ${c.bron_nu} ("${c.fragment}")`);
    assert.equal(u.verouderd.length, 0,
      `${u.verouderd.length} aantal(len) in het dossier wijken af van hun bron zonder als gedateerde `
      + `momentopname te zijn neergezet:\n  ${regels.join('\n  ')}\n`
      + 'Doen: draai `node docs/strategisch-dossier/directiesamenvatting-poort.mjs` voor de volledige '
      + 'uitvoer met de bron per post, en werk het getal bij UIT die bron — of zet het blok neer als '
      + 'gedateerde momentopname (een datum plus een woord dat zegt dat het een voorbije stand is). '
      + 'Versoepel deze toets NIET: §12 vraagt juist dat een verouderd aantal opvalt.');
    assert.deepEqual(u.bron_in_strijd, [],
      `een BRON spreekt zichzelf tegen: ${u.bron_in_strijd.join(', ')}. Dat is ernstiger dan een `
      + 'verouderd document — het vastgelegde aantal klopt niet met de eigen lijst.');
    assert.equal(u.stand, 'PASS');
  });

  test('een post zonder claim wordt APART gemeld en niet stil groen', async () => {
    const u = await meet({ volledig: false });
    console.log(`posten zonder claim: ${u.posten_zonder_claim.length === 0 ? '(geen)' : u.posten_zonder_claim.join(', ')}`);
    for (const p of POSTEN) {
      assert.ok(u.per_post[p.sleutel], `post ${p.sleutel} komt niet in per_post voor`);
      const heeftClaim = u.per_post[p.sleutel].claims > 0;
      assert.equal(u.posten_zonder_claim.includes(p.sleutel), !heeftClaim,
        `post ${p.sleutel} staat niet consistent in posten_zonder_claim. Een post waarover geen `
        + 'enkele claimvorm iets vond, is in deze run NIET GEMETEN en niet groen; dat hoort in de '
        + 'uitvoer te staan, anders leest een lege post als een bevestiging.');
    }
  });

  test('een geplant verouderd getal maakt de poort ROOD', async () => {
    /* DE OMGEKEERDE PROEF, en zonder haar bewijst een groene poort niets. Er
       wordt een WEGWERPDOSSIER gemaakt met één document dat een getal draagt
       dat de bron zeker niet meet; de poort hoort daarop rood te gaan. Het
       echte dossier wordt niet aangeraakt. */
    const map = mkdtempSync(join(tmpdir(), 'vibe-poort12-'));
    try {
      writeFileSync(join(map, 'nep-rapport.md'),
        '# Een nep-rapport\n\nDe matrix draagt 9999 requirements, elk met één eindstatus.\n');
      const u = await meet({ volledig: false, map });
      console.log(`geplant: ${u.verouderd.length} verouderd, stand ${u.stand}`);
      assert.equal(u.stand, 'FAIL',
        'Een document met een getal dat de bron niet meet, hoort deze poort rood te maken. Blijft '
        + 'zij groen, dan meet zij niets en is elke eerdere PASS waardeloos.');
      assert.ok(u.verouderd.some((c) => c.claim === 9999),
        'het geplante getal hoort met naam en al in de verouderdenlijst te staan');
    } finally {
      rmSync(map, { recursive: true, force: true });
    }
  });

  test('hetzelfde geplante getal met een gedateerde markering is GEEN rood', async () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-poort12-'));
    try {
      writeFileSync(join(map, 'nep-rapport.md'),
        '# Een nep-rapport\n\n> Een momentopname van 1 januari 2020: de matrix droeg 9999 '
        + 'requirements, elk met één eindstatus.\n');
      const u = await meet({ volledig: false, map });
      console.log(`gemarkeerd: ${u.verouderd.length} verouderd, stand ${u.stand}`);
      assert.equal(u.stand, 'PASS',
        'Een getal dat uitdrukkelijk als voorbije stand met datum is neergezet, is geen veroudering. '
        + 'Gaat de poort hier rood, dan dwingt zij het herschrijven van de geschiedenis.');
    } finally {
      rmSync(map, { recursive: true, force: true });
    }
  });
});
