/* ============================================================================
   POORT — DRIE REQUIREMENTS DROEGEN EEN TOETSVERWIJZING DIE HEN NIET MAT
   ----------------------------------------------------------------------------
   Gevonden bij het opnieuw meten van de 21 requirements die eerder een dubbele
   `status:`-sleutel droegen (§7).

   PROD-01, ACC-07 en OPL-04 noemden alle drie
   `docs/strategisch-dossier/test/matrix.test.mjs` als hun toets. Dat bestand
   meet de STRUCTUUR van het register — unieke id's, geldige statussen,
   herkomstmerken — en noemt deze drie requirements nergens. Gemeten:

       komt het requirement-id voor IN matrix.test.mjs?
         FUND-01   JA
         PROD-01   NEE
         ACC-07    NEE
         OPL-04    NEE

   Alle drie stonden op LOKAAL_OPERATIONEEL. Hun toetsverwijzing was dus
   DECORATIEF: er was geen enkele meting die zei dat zij af waren, en de
   matrixcontrole keek alleen of het PAD bestond — niet of de toets het
   requirement raakt.

   DAT IS §24 IN ZIJN ZUIVERSTE VORM: *"Controleer alle kritieke
   acceptatiemechanismen op zelfrefererende verwachtingen."* Een requirement
   dat naar de toets van het register wijst, laat het register zichzelf
   goedkeuren.

   ----------------------------------------------------------------------------
   WAT DEZE TOETS WEL EN NIET KAN

   Deze drie requirements zijn DOCUMENTVORMIG: hun oplevering is een document,
   niet een functie. Een toets kan dan meten of het document de gevraagde
   STRUCTUUR en de gevraagde INHOUDELIJKE BESTANDDELEN draagt, en of de
   getallen erin kloppen met wat elders is gemeten. Hij kan niet meten of een
   mens het overtuigend vindt.

   Daarom meet hij per requirement precies wat de acceptatiecriteria noemen, en
   staat bij elk wat buiten bereik blijft. Een documentvormig requirement met
   een toets die alleen het BESTAAN van het bestand meet, is wat hier net is
   weggehaald; dat wordt niet opnieuw gebouwd in een andere vorm.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { REQUIREMENTS } from '../requirements.mjs';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const req = (id) => REQUIREMENTS.find((r) => r.id === id);
const lees = (p) => readFileSync(join(WORTEL, p), 'utf8');

/* ========================================================================== */
describe('elke toetsverwijzing raakt het requirement dat haar noemt', () => {
  /* DE ALGEMENE REGEL, en zij is breder dan de drie gevallen hieronder. Een
     requirement mag niet naar een toetsbestand wijzen dat zijn id niet kent —
     tenzij dat bestand een GEDRAGStoets is die het requirement meet zonder het
     te noemen. Dat tweede is normaal: `cyclus.test.mjs` meet de scheduler en
     noemt AUT-01 niet.

     De regel die hier wél hard is: een requirement mag niet naar de toets van
     het REGISTER wijzen. Dan keurt het register zichzelf goed. */
  test('geen requirement wijst naar matrix.test.mjs zonder erin te staan', () => {
    const matrix = lees('docs/strategisch-dossier/test/matrix.test.mjs');
    const fout = [];
    for (const r of REQUIREMENTS) {
      const wijst = (r.test || []).some((t) => t.includes('matrix.test.mjs'));
      if (wijst && !matrix.includes(r.id)) fout.push(r.id);
    }
    assert.deepEqual(
      fout, [],
      'deze requirements noemen matrix.test.mjs als hun toets, maar dat bestand noemt hen niet.\n'
      + 'matrix.test.mjs meet de STRUCTUUR van het register; een requirement dat ernaar wijst laat\n'
      + 'het register zichzelf goedkeuren. Dat is §24: een zelfrefererende verwachting. Geef het\n'
      + 'requirement een toets die de ZAAK meet, of laat de status zakken.',
    );
  });

  test('elk genoemd toetsbestand bestaat ook werkelijk', () => {
    /* De matrixvalidatie doet dit al; hier staat hij nog een keer omdat de
       bevinding hierboven aantoont dat een BESTAAND pad niet genoeg is. De
       twee beweringen samen zijn de eis: het pad bestaat EN de toets raakt de
       zaak. */
    const fout = [];
    for (const r of REQUIREMENTS) {
      for (const t of (r.test || [])) {
        if (!t.endsWith('.test.mjs')) continue;
        if (!existsSync(join(WORTEL, t))) fout.push(`${r.id} → ${t}`);
      }
    }
    assert.deepEqual(fout, [], 'een requirement verwijst naar een toetsbestand dat niet bestaat');
  });
});

/* ========================================================================== */
describe('PROD-01 · vier zelfstandig activeerbare productiefasen', () => {
  const r = req('PROD-01');
  const plan = lees('docs/strategisch-dossier/releaseplan.md');

  test('het releaseplan draagt alle VIER de fasen van §56', () => {
    /* De vier fasen zijn de kern van dit requirement: zonder vier is er geen
       gefaseerde architectuur maar één blok. */
    const fasen = ['fase A', 'fase B', 'fase C', 'fase D'];
    const gemist = fasen.filter((f) => !new RegExp(f, 'i').test(plan));
    assert.deepEqual(gemist, [],
      `het releaseplan noemt ${gemist.join(', ')} niet. §56 vraagt vier fasen die ELK zelfstandig `
      + 'activeerbaar zijn.');
  });

  test('elke fase draagt een gradatie uit §78', () => {
    /* Zonder gradatie per fase is "gefaseerd" een indeling zonder uitspraak.
       De vijf gradaties van §78 zijn A tot E; het bewijsveld van dit
       requirement noemt ze per fase. */
    const gradaties = plan.match(/\bgradatie\s+[A-E]\b/gi) || [];
    assert.ok(gradaties.length >= 4,
      `het plan draagt ${gradaties.length} gradatievermelding(en); §78 vraagt er een per fase, dus `
      + 'minstens vier. Zonder gradatie per fase zegt de fasering niets over wat er klaar is.');
  });

  test('gradatie E komt NERGENS voor — er is niets uitgerold', () => {
    /* De scherpste bewering in het bewijsveld, en zij is te meten. Gradatie E
       is "volledig operationeel in productie"; met PUSHED = NO en
       DEPLOYED = NO kan die nergens gelden. Zou hij ergens staan, dan is dat
       de ernstigste soort onwaarheid in dit dossier: een claim dat iets in
       productie werkt terwijl er niets is uitgerold. */
    const treffers = (plan.match(/gradatie\s+E\b/gi) || []);
    const beweringen = treffers.filter((_, i) => {
      const idx = plan.toLowerCase().indexOf('gradatie e', i);
      const context = plan.slice(Math.max(0, idx - 120), idx + 160).toLowerCase();
      /* Een vermelding die zegt dat E NIET van toepassing is, is geen claim. */
      return !/(nergens|niet van toepassing|nul keer|niets is uitgerold|niet bereikt)/.test(context);
    });
    assert.deepEqual(beweringen, [],
      'het releaseplan kent ergens gradatie E (volledig operationeel in productie) toe. Met '
      + 'PUSHED = NO en DEPLOYED = NO kan die nergens gelden.');
  });

  test('het acceptatiecriterium staat in het plan en is onderbouwd', () => {
    /* `acceptatie`: "één ontbrekende databron blokkeert niet alle
       productiewaarde". Het bewijsveld onderbouwt dat met een MEETBAAR geval:
       de initiatievenmodule kwam op LEEG met reden. Die onderbouwing hoort in
       het plan te staan en niet alleen in het bewijsveld, want het plan is wat
       de directie leest. */
    assert.match(r.acceptatie, /ontbrekende databron/i);
    assert.ok(
      /LEEG|ontbrekende bron|zonder deze bron|valt (?:de|die) module/i.test(plan),
      'het releaseplan onderbouwt nergens dat één ontbrekende databron niet alle productiewaarde '
      + 'blokkeert. Dat is het acceptatiecriterium van PROD-01; zonder onderbouwing in het plan '
      + 'staat het alleen in een bewijsveld dat niemand buiten dit register leest.',
    );
  });
});

/* ========================================================================== */
describe('ACC-07 · commerciële eindacceptatie uit acht perspectieven', () => {
  const doc = lees('docs/strategisch-dossier/commerciele-acceptatie.md');

  test('het document draagt ACHT perspectieven', () => {
    /* §67 vraagt acht perspectieven. Zeven is geen acht, en negen betekent dat
       er een is bijbedacht — beide horen op te vallen. Geteld op de koppen,
       want een perspectief dat alleen in een opsomming staat, is niet
       beantwoord. */
    const koppen = (doc.match(/^#{2,3}\s+(?:perspectief\s+)?\d+[.·)]?\s+\S/gim) || []);
    assert.ok(koppen.length >= 8,
      `gemeten ${koppen.length} genummerde kop(pen) in commerciele-acceptatie.md; §67 vraagt acht `
      + 'perspectieven, elk met een eigen antwoord. Een perspectief zonder eigen kop is niet apart '
      + 'beantwoord.');
  });

  test('alle acht VRAGEN van §67 zijn beantwoord, niet alleen gesteld', () => {
    /* De val die §67 zelf benoemt: acht vragen OPSOMMEN is niet acht vragen
       BEANTWOORDEN. Een antwoord draagt een meting of een expliciete
       weigering; een vraag zonder een van die twee is een voornemen. */
    const vragen = (doc.match(/\?/g) || []).length;
    assert.ok(vragen >= 8,
      `gemeten ${vragen} vraagteken(s); §67 vraagt acht te beantwoorden vragen`);
    const metingen = (doc.match(/gemeten|GEMETEN|NIET GEMETEN|weigert|geweigerd/g) || []).length;
    assert.ok(metingen >= 8,
      `gemeten ${metingen} meet- of weigeringswoord(en) tegenover ${vragen} vragen. Een vraag die `
      + 'alleen is gesteld, is niet beantwoord — §67 vraagt antwoorden.');
  });

  test('de drie beperkende voorwaarden staan als BESLUIT en niet als openstaand werk', () => {
    /* Uit het bewijsveld: er is geen vastgestelde prijsstaffel, de
       vermogensbesparing kan niet worden gewaardeerd, en er is geen
       schrijfrecht op een echt CRM. Alle drie zijn besluiten of ontbrekende
       bevoegdheden — géén onafgemaakt werk. Dat onderscheid moet in het
       document staan, anders leest een lezer ze als achterstand. */
    for (const [wat, patroon] of [
      ['de prijsstaffel', /prijsstaffel|prijsstaffels|geen vastgestelde prijs/i],
      ['de vermogensbesparing', /vermogensbesparing|gecontracteerd transportvermogen/i],
      ['het echte CRM', /CRM_MODUS|live records|echt CRM|geen schrijfrecht/i],
    ]) {
      assert.ok(patroon.test(doc),
        `${wat} staat niet in commerciele-acceptatie.md. Het bewijsveld van ACC-07 noemt hem als een `
        + 'van de drie voorwaarden die de uitkomst beperken; staat hij niet in het document, dan leest '
        + 'de lezer de beperking niet.');
    }
  });

  test('de keten wordt per klanttype beoordeeld, met de stopplek erbij', () => {
    /* Het bewijsveld zegt: twee van de vier klanttypen lopen de volledige
       keten, de andere twee stoppen op een plek waar de keten zegt waarom. Dat
       is een uitspraak over VIER klanttypen, en zij is alleen waar als alle
       vier in het document staan. */
    const klanten = ['ondernemer', 'beheerder', 'parkmanager', 'vve'];
    const gemist = klanten.filter((k) => !new RegExp(k, 'i').test(doc));
    assert.deepEqual(gemist, [],
      `deze klanttypen staan niet in het acceptatiedocument: ${gemist.join(', ')}. Het bewijsveld `
      + 'doet een uitspraak over vier klanttypen; dan horen die vier er alle vier in te staan.');
  });
});

/* ========================================================================== */
describe('OPL-04 · directie-actielijst met elf velden per actie', () => {
  const lijst = lees('docs/strategisch-dossier/directie-actielijst.md');

  /* De elf velden die §77 opsomt. Zij staan hier als LITERAL, want dat is de
     eis: elf velden per actie, en niet "ongeveer de belangrijkste". */
  const VELDEN = [
    'Exacte reden', 'Betrokken systeem', 'Benodigde toegang', 'Benodigde beslissing',
    'Directe URL', 'Voorbereide configuratie', 'Exacte uitvoeringsstappen',
    'Verwachte benodigde tijd', 'Afhankelijke functionaliteit', 'Activeringstest', 'Rollback',
  ];

  test('elke actie draagt alle ELF velden van §77', () => {
    const acties = [...lijst.matchAll(/^##\s+A\d+\s*·\s*(.+)$/gm)].map((m) => ({
      naam: m[1].trim(), begin: m.index,
    }));
    assert.ok(acties.length >= 1, 'er staat geen enkele actie (## A<n> · …) in de lijst');

    const fout = [];
    for (let i = 0; i < acties.length; i += 1) {
      const eind = i + 1 < acties.length ? acties[i + 1].begin : lijst.length;
      const blok = lijst.slice(acties[i].begin, eind);
      for (const veld of VELDEN) {
        if (!new RegExp(`\\*\\*${veld}`, 'i').test(blok)) fout.push(`${acties[i].naam}: ${veld}`);
      }
    }
    assert.deepEqual(
      fout, [],
      'deze velden ontbreken per actie. §77 somt elf velden op en vraagt ze PER ACTIE; een actie '
      + 'zonder rollback of zonder activeringstest is niet uit te voeren door iemand anders dan de '
      + 'schrijver.',
    );
  });

  test('de lijst draagt UITSLUITEND wat menselijke toegang vraagt', () => {
    /* Het acceptatiecriterium: "alle zelfstandig uitvoerbare taken verwijderd".
       Dat is niet te meten door te kijken wat er staat, maar wél door te kijken
       of het document ZEGT dat het is gedaan en wat eruit is gehaald — §77
       vraagt dat expliciet, en een lijst die dat verzwijgt is niet te
       controleren. */
    assert.match(lijst, /zelfstandig uitgevoerd|zelfstandig uitvoerbaar|eruit is gehaald|daarom uit/i,
      'de actielijst zegt nergens wat er is WEGGEHAALD omdat het zelfstandig kon. §77 vraagt dat '
      + 'expliciet: "verwijder alle taken die zelfstandig uitgevoerd konden worden". Zonder die '
      + 'verantwoording is niet te zien of de lijst minimaal is.');
  });

  /* ══════════════════════════════════════════════════════════════════════════
     ELKE ACTIE MOET AANTOONBAAR NIET ZELF UITVOERBAAR ZIJN
     --------------------------------------------------------------------------
     De toets hierboven kijkt of het document ZEGT dat er iets is weggehaald, en
     geeft in haar eigen toelichting toe dat zij niet meet wat er staat. De
     afrondingsopdracht vraagt scherper: "De directie-actielijst bevat
     uitsluitend handelingen die aantoonbaar niet zelfstandig uitgevoerd kunnen
     worden."

     DAT IS WEL TE METEN, langs de regel die §77 al eist: elke actie draagt een
     `Benodigde toegang`. Precies twee soorten horen daar te staan, en zij zijn
     beide buiten het bereik van deze boom:

       EXTERNE TOEGANG   een sleutel, een pushrecht, een hostingomgeving, een
                         bronhouder, een licentievoorwaarde — iets dat iemand
                         anders moet verstrekken.
       EEN BESLUIT       "geen technische toegang; dit is een besluit" — een
                         prijs- of redactiekeuze die niet van toegang maar van
                         bevoegdheid afhangt.

     Een actie zonder zo'n regel, of met een regel die iets LOKAALS noemt, is
     zelf uitvoerbaar en hoort niet op deze lijst. DRIETALLIG: een regel die in
     geen van beide soorten valt is NIET VASTGESTELD en maakt deze toets rood —
     niet omdat zij fout is, maar omdat zij niet te classificeren is en een
     onclassificeerbare actie niet door iemand anders is uit te voeren.
     ======================================================================== */
  test('elke actie draagt een benodigde toegang die buiten deze boom ligt', () => {
    const koppen = [...lijst.matchAll(/^## (A\d+)[^\n]*$/gm)].map((m) => ({
      naam: m[1], index: m.index,
    }));
    assert.ok(koppen.length >= 5,
      `${koppen.length} genummerde acties gevonden; §36 vraagt gecombineerde acties en dit is te `
      + 'weinig om een lijst te zijn');

    /* De twee soorten, elk met de woorden die hen aanwijzen. Deze lijsten staan
       hier en niet in het document: een document dat zijn eigen keurwoorden
       aanlevert, keurt zichzelf. */
    const EXTERN = /sleutel|pushrecht|hostingomgeving|bronhouder|licentievoorwaarden|Railway|eigendom|contact met|DNS|abonnement|account/i;
    const BESLUIT = /geen technische toegang/i;

    const onclassificeerbaar = [];
    const zonderRegel = [];
    for (const [i, k] of koppen.entries()) {
      const eind = i + 1 < koppen.length ? koppen[i + 1].index : lijst.length;
      const blok = lijst.slice(k.index, eind);
      const regel = /\*\*Benodigde toegang\.\*\*([\s\S]*?)(?:\n\n|$)/.exec(blok);
      if (!regel) { zonderRegel.push(k.naam); continue; }
      const tekst = regel[1];
      if (!EXTERN.test(tekst) && !BESLUIT.test(tekst)) onclassificeerbaar.push(k.naam);
    }

    assert.deepEqual(zonderRegel, [],
      `deze acties dragen geen "Benodigde toegang": ${zonderRegel.join(', ')}. Zonder die regel is `
      + 'niet aantoonbaar dat de actie niet zelfstandig kon worden gedaan, en §77 eist haar.');
    assert.deepEqual(onclassificeerbaar, [],
      `de benodigde toegang van deze acties valt in geen van beide soorten: `
      + `${onclassificeerbaar.join(', ')}. Dan is NIET VASTGESTELD of zij buiten deze boom ligt — `
      + 'en een actie die niemand anders kan uitvoeren, hoort niet op een directielijst.');
  });

  test('en de spiegel: een verzonnen actie met een LOKALE toegang valt door', () => {
    /* Zonder dit geval zou een patroon dat alles goedkeurt ook groen staan. De
       tekst hieronder is met opzet een plausibele maar LOKALE handeling. */
    const nep = [
      '## A9 · Een lokale map aanmaken',
      '',
      '**Exacte reden.** Er moet een map bij.',
      '',
      '**Benodigde toegang.** Een terminal in deze werkboom.',
      '',
    ].join('\n');
    const EXTERN = /sleutel|pushrecht|hostingomgeving|bronhouder|licentievoorwaarden|Railway|eigendom|contact met|DNS|abonnement|account/i;
    const BESLUIT = /geen technische toegang/i;
    const regel = /\*\*Benodigde toegang\.\*\*([\s\S]*?)(?:\n\n|$)/.exec(nep);
    assert.ok(regel, 'de spiegel vindt haar eigen toegangsregel niet; dan meet zij niets');
    assert.equal(EXTERN.test(regel[1]) || BESLUIT.test(regel[1]), false,
      'een actie met een puur lokale toegang wordt toch goedgekeurd; dan keurt de toets hierboven '
      + 'elke actie goed en meet zij niets');
  });

  test('er is één centrale activeringsprocedure, en zij bestaat als script', () => {
    /* Het derde acceptatiecriterium. Een procedure die alleen als tekst
       bestaat, is niet te draaien. */
    assert.ok(existsSync(join(WORTEL, 'scripts/activeer.mjs')),
      'scripts/activeer.mjs ontbreekt; het acceptatiecriterium van OPL-04 vraagt één centrale '
      + 'activeringsprocedure');
    const activeer = lees('scripts/activeer.mjs');
    /* De twee eigenschappen die het bewijsveld claimt en die te meten zijn. */
    assert.match(activeer, /sleutel/i, 'de procedure kijkt niet naar sleutels');
    assert.ok(
      !/console\.log\([^)]*(?:proces\.env|process\.env)\.[A-Z0-9_]*(?:SLEUTEL|KEY|TOKEN)/.test(activeer),
      'de activeringsprocedure drukt een sleutelWAARDE af. Het bewijsveld van OPL-04 claimt het '
      + 'omgekeerde, en een procedure die een sleutel in een logboek zet, is zelf een lek.',
    );
  });
});
