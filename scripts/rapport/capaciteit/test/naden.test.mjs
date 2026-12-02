/* ============================================================================
   TOETS — DE NADEN NAAR DE GEDEELDE LAGEN, GEMETEN IN PLAATS VAN BESCHREVEN
   ----------------------------------------------------------------------------
   WAAROM DIT BESTAND BESTAAT. De kop van ../index.mjs beschreef vier naden
   naar gedeelde bestanden, elk met een REGELNUMMER: bronnen.mjs regel 210,
   engine.mjs regel 358, modules.mjs regel 766–782. Binnen een dag waren drie
   van die vier naden gelegd en waren alle drie de regelnummers verschoven. Een
   lezer die het nummer volgde, bewerkte het verkeerde blok, en de bewering
   "beschreven en niet gelegd" was onwaar zonder dat één toets omviel.

   Vanaf nu meet deze toets de naden zelf, op INHOUD en niet op regelnummer.
   Verandert de naadtoestand, dan wordt deze toets rood en moet de beschrijving
   in ../index.mjs mee veranderen. Dat is het hele doel.

   DEZE TOETS LEEST GEDEELDE BESTANDEN ALS TEKST. Dat is met opzet: de vraag is
   niet of de code werkt, maar of de BESCHRIJVING in onze kop nog klopt met wat
   er in die bestanden staat.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RECHTEN, STATUS, capaciteitskaart } from '../../bronnen.mjs';
import { RECHTEN_CAPACITEITSKAART, PER_GEBRUIKSVORM, GEBRUIKSVORM } from '../bron.mjs';
import { TOESTEMMING } from '../bron.mjs';

/* Absolute paden: deze toets mag niet stil overslaan omdat de runner in een
   andere werkdirectory staat. */
const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const lees = (...p) => readFileSync(join(WORTEL, ...p), 'utf8');

describe('NAAD 1 — de rechtenpost in bronnen.mjs', () => {
  test('bronnen.mjs importeert de gemeten rechtenpost en draagt hem in RECHTEN', () => {
    const txt = lees('scripts', 'rapport', 'bronnen.mjs');
    assert.match(txt, /import \{ RECHTEN_CAPACITEITSKAART \} from '\.\/capaciteit\/bron\.mjs';/);
    assert.match(txt, /capaciteitskaart: RECHTEN_CAPACITEITSKAART,/);
  });

  test('en de post die daar hangt IS de onze, niet een kopie', () => {
    assert.equal(RECHTEN.capaciteitskaart, RECHTEN_CAPACITEITSKAART);
    assert.equal(RECHTEN.capaciteitskaart.klantrapport, true);
    assert.equal(RECHTEN.capaciteitskaart.publiek, false);
  });

  test('de bron staat niet meer op WACHT_OP_LICENTIE in bronnen.mjs', () => {
    /* Dit is de meting waar naad 5 op rust: de reden die scripts/seo/conversie.mjs
       noemt ("capaciteitskaart staat op WACHT_OP_LICENTIE") is achterhaald. */
    const txt = lees('scripts', 'rapport', 'bronnen.mjs');
    assert.ok(!txt.includes('WACHT_OP_LICENTIE'),
      'zodra bronnen.mjs de kaart weer op WACHT_OP_LICENTIE zet, is naad 5 geen naad meer');
  });

  test('capaciteitskaart() geeft nog steeds GEWEIGERD — zij is de PUBLIEKE poort', () => {
    /* Wie deze functie "opruimt" omdat de kaart is vrijgegeven, haalt de
       weigering weg die de SEO-keten leest. De klantrapportweg loopt niet via
       deze functie maar via gebiedsstatusVoorPostcode(). */
    assert.equal(capaciteitskaart().status, STATUS.GEWEIGERD);
  });
});

describe('NAAD 2 — de congestiestatus in de feiten (engine.mjs)', () => {
  /* LET OP: DEZE NAAD IS TWEE KEER VERSCHOVEN TERWIJL ERAAN WERD GEWERKT.
     Eerst haalde engine.mjs de bestanden zelf op met `laadCapaciteitsbestanden()`;
     daarna is dat vervangen door de voorraad uit capaciteit/voorraad.mjs, omdat
     een rapportage die zelf ophaalt de privacy-ketentoets rood maakt (nul
     externe verzoeken). Deze toetsen kijken daarom naar de INVARIANT en niet
     naar de naam van de helper: de route loopt via de postcode, met await, en
     een rapportage haalt NIET zelf op. */
  test('engine.mjs zet feiten.congestie uit de postcoderoute, met await', () => {
    const txt = lees('scripts', 'rapport', 'engine.mjs');
    assert.match(txt, /from '\.\/capaciteit\/index\.mjs'/);
    assert.match(txt, /await gebiedsstatusVoorPostcode\(/);
    /* ZONDER await LEEST HET RESULTAAT ALS {} MET status undefined, en dan valt
       elke module terug op haar lege staat zonder foutmelding. */
    assert.ok(!/feiten\.congestie = gebiedsstatusVoorPostcode\(/.test(txt),
      'een aanroep zonder await zet een Promise in de feiten');
  });

  test('en bij geen postcode valt hij terug op de gemeenteroute, die niet kiest', () => {
    const txt = lees('scripts', 'rapport', 'engine.mjs');
    assert.match(txt, /await gebiedsstatusVoorGemeente\(/);
  });

  test('DE INVARIANT: een rapportage haalt de 47 MB NOOIT zelf op', () => {
    /* congestie_pc6.csv is 47.032.375 B (gemeten 2026-11-30). `laadBestanden()`
       en `haalBestand()` zijn de twee functies die het netwerk raken; geen van
       beide hoort in de rapportageketen te staan. Wie ze daar zet, maakt elke
       rapportage afhankelijk van de beschikbaarheid van de bron op dát moment
       — en van `ExpiredToken`, die in deze bron echt voorkomt. */
    const txt = lees('scripts', 'rapport', 'engine.mjs');
    assert.ok(!/\blaadBestanden\(/.test(txt), 'engine.mjs hoort niet zelf op te halen');
    assert.ok(!/\bhaalBestand\(/.test(txt), 'engine.mjs hoort niet zelf op te halen');
    /* En er moet wél een bron van vooraf opgehaalde bestanden zijn, anders is
       de congestiestatus altijd leeg. */
    assert.match(txt, /bestandenUitVoorraad|bestanden/);
  });

  test('en een ontbrekende voorraad is ONBEKEND, nooit "geen congestie"', () => {
    const txt = lees('scripts', 'rapport', 'engine.mjs');
    assert.match(txt, /wat_dit_niet_betekent|GEEN uitspraak/,
      'een lege voorraad moet in de feiten als onbekend met de reden landen');
  });
});

describe('NAAD 3 — het rapportblok in de netbeheerdermodule (modules.mjs)', () => {
  test('modules.mjs importeert rapportblok en zet de blokken in het blad', () => {
    const txt = lees('scripts', 'rapport', 'modules.mjs');
    /* DE IMPORTREGEL DRAAGT ER MEER DAN ÉÉN. Sinds de capaciteitsintelligentie
       in meer lagen is doorgevoerd, haalt `modules.mjs` ook
       `machineleesbareStand` uit deze laag — de afleiding die §13 afdwingt en
       die de samenvatting en de portefeuille óók gebruiken. Daarom meet deze
       haak de twee namen afzonderlijk en niet de hele regel letterlijk: een
       derde naam erbij hoort geen rode poort te geven, een VERDWENEN naad wel. */
    assert.match(txt, /rapportblok as capaciteitsblok/);
    assert.match(txt, /from '\.\/capaciteit\/index\.mjs';/);
    assert.match(txt, /machineleesbareStand/,
      'de afleiding hoort uit de capaciteitslaag te komen en niet hier te worden nagebouwd');
    /* NIET LANGER `blokken.push(...capaciteitsblok(` — en dat is een
       CORRECTIE en geen versoepeling.

       GEMETEN GAT. `rapportblok()` kent één vorm: die van de postcoderoute,
       met `waarde.per_richting`. De gemeenteroute geeft met opzet een ANDERE
       vorm terug — een lijst gebieden zonder `per_richting`, omdat §10 het
       automatisch aanwijzen van één gebied verbiedt. De directe aanroep liep
       daarop stuk met "Cannot read properties of undefined (reading
       'AFNAME')", zichtbaar in de portefeuillerapportage, die geen postcode
       heeft en dus altijd de tweede vorm krijgt.

       Daarom staat er nu een splitser `congestieBlokken()` tussen. De naad is
       daarmee NIET verdwenen: hij is één functie dieper gaan liggen. Deze
       toets meet dat de splitser bestaat, dat hij de postcodevorm doorgeeft
       aan `capaciteitsblok`, en dat het blad hem aanroept. */
    assert.match(txt, /function congestieBlokken\(c\) \{/);
    assert.match(txt, /return capaciteitsblok\(c\)\.blokken;/);
    assert.match(txt, /blokken\.push\(\.\.\.congestieBlokken\(/);
  });

  test('en de splitser loopt op GEEN van beide vormen stuk', async () => {
    /* DIT IS DE TOETS DIE HET GAT HAD GEVONDEN. De bovenstaande meet tekst;
       deze meet gedrag, door de netbeheerdermodule te laten renderen met
       allebei de vormen die de capaciteitslaag werkelijk teruggeeft. */
    const { MODULES } = await import('../../modules.mjs');
    const mod = MODULES.find((m) => m.sleutel === 'netbeheerder');
    assert.ok(mod, 'de netbeheerdermodule hoort te bestaan');

    /* De module stopt vroeg met een lege staat wanneer `netbeheerder` niet
       GEMETEN is, en bereikt de splitser dan niet. Hij moet dus GEMETEN zijn,
       anders meet deze toets de lege staat en niets anders. */
    const netbeheerder = {
      status: STATUS.GEMETEN,
      bron: 'EDSN netbeheerdersregister',
      waarde: { zekerheid: 'EENDUIDIG', netbeheerder: 'Proefnetbeheerder' },
    };

    /* BEIDE VORMEN KOMEN UIT DE LAAG ZELF en zijn niet met de hand nagemaakt.
       Een eerste versie van deze toets bouwde ze wél met de hand, en die
       fixture had `per_richting[r]` als object terwijl de laag daar een lijst
       `netvlakken` zet — de toets viel om op de FIXTURE en niet op de code.
       Daarom nu de echte route, over dezelfde bestandsfixture die
       integratie.test.mjs gebruikt. */
    const { gebiedsstatusVoorPostcode, gebiedsstatusVoorGemeente, bestandenUitRijen } = await import('../index.mjs');
    const { alleRijen } = await import('./hulp.mjs');
    const bestanden = bestandenUitRijen({ ...alleRijen(), bronversie: 'fixture-2026-11-30' });
    const nu = '2026-11-30';

    const postcodevorm = await gebiedsstatusVoorPostcode('7532CC', { bestanden, nu });
    /* DE KALE VIERCIJFERIGE CODE, en dat is een naad op zichzelf — zie de
       toets eronder. 'Enschede' en 'GM0153' geven beide ONBEKEND. */
    const gemeentevorm = await gebiedsstatusVoorGemeente('0153', { bestanden, nu });
    assert.equal(postcodevorm.status, STATUS.GEMETEN, 'de postcoderoute hoort GEMETEN te geven');
    assert.ok(postcodevorm.waarde.per_richting, 'de postcodevorm draagt per_richting');
    assert.equal(gemeentevorm.status, STATUS.GEMETEN, 'de gemeenteroute hoort GEMETEN te geven');
    assert.ok(!gemeentevorm.waarde?.per_richting, 'de gemeentevorm draagt juist GEEN per_richting');
    assert.ok(Array.isArray(gemeentevorm.waarde?.gebieden), 'en wél een lijst gebieden');

    for (const [naam, congestie] of [['postcode', postcodevorm], ['gemeente', gemeentevorm]]) {
      const blad = mod.fn({ netbeheerder, congestie });
      assert.ok(blad, `de ${naam}vorm hoort een blad te geven`);
      const koppen = (blad.blokken || []).map((b) => b.kop);
      assert.ok(koppen.includes('Uw netbeheerder'),
        `de ${naam}vorm hoort de netbeheerder te noemen, kreeg: ${koppen.join(' | ')}`);
      assert.ok(koppen.includes('Transportcapaciteit in dit gebied'),
        `het voorbehoud hoort er bij de ${naam}vorm onder te staan`);
    }

    /* EN ZIJ RENDEREN IETS ANDERS. Zou de splitser beide vormen door dezelfde
       tak sturen, dan slaagt de lus hierboven ook — daarom meet deze toets
       dat de gemeentevorm zijn eigen kop krijgt en de postcodevorm niet. */
    const kop = 'Deze gemeente valt onder meerdere congestiegebieden';
    const koppenVan = (congestie) => mod.fn({ netbeheerder, congestie }).blokken.map((b) => b.kop);
    assert.ok(koppenVan(gemeentevorm).includes(kop), 'de gemeentevorm hoort het meerduidigheidsblok te krijgen');
    assert.ok(!koppenVan(postcodevorm).includes(kop), 'de postcodevorm hoort dat blok NIET te krijgen');
  });

  test('de engine geeft de gemeenteroute de KALE code en niet de naam', async () => {
    /* GEMETEN VAL, en zij kostte in deze sessie een kwartier.
       `gebiedsstatusVoorGemeente()` eist een kale viercijferige code.
       Gemeten over de echte voorraad:

         'Enschede' → ONBEKEND  "is geen kale gemeentecode van vier cijfers"
         'GM0153'   → ONBEKEND  idem
         '0153'     → GEMETEN   7 voedingsgebieden, 7 TenneT-stations

       Dat betekent dat een gebiedsrapportage STIL op "onbekend" zou vallen
       wanneer de engine ooit een naam of een statcode gaat meegeven — zonder
       dat er één toets omvalt, want ONBEKEND is een geldige uitkomst. De
       engine doet het vandaag goed: `gemeenteUit()` padt de code met
       `padStart(4, '0')` en geeft `gem.gemeentecode` door.

       Deze toets bestaat zodat die padding niet ongemerkt kan verdwijnen. */
    const txt = lees('scripts', 'rapport', 'engine.mjs');
    assert.match(txt, /gebiedsstatusVoorGemeente\(gem\.gemeentecode, \{ bestanden \}\)/);
    assert.match(txt, /String\(gemeentecode\)\.padStart\(4, '0'\)/);

    /* En de laag weigert de twee vormen die er NIET in mogen. */
    const { gebiedsstatusVoorGemeente, bestandenUitRijen } = await import('../index.mjs');
    const { alleRijen } = await import('./hulp.mjs');
    const bestanden = bestandenUitRijen({ ...alleRijen(), bronversie: 'fixture-2026-11-30' });
    for (const fout of ['Enschede', 'GM0153']) {
      const r = await gebiedsstatusVoorGemeente(fout, { bestanden, nu: '2026-11-30' });
      assert.equal(r.status, STATUS.ONBEKEND, `'${fout}' hoort geen gebied te geven`);
      assert.match(r.waarom, /geen kale gemeentecode van vier cijfers/);
    }
  });

  test('de gemeentevorm vat GEEN gemeentelijke status samen (§16)', () => {
    const txt = lees('scripts', 'rapport', 'modules.mjs');
    assert.match(txt, /kop: 'Deze gemeente valt onder meerdere congestiegebieden'/);
    assert.match(txt, /Wij vatten die NIET samen tot één gemeentelijke status/);
  });

  test('het voorbehoud eronder staat er nog, met zijn eigen kop', () => {
    const txt = lees('scripts', 'rapport', 'modules.mjs');
    assert.match(txt, /kop: 'Transportcapaciteit in dit gebied'/);
  });
});

describe('NAAD 4 — de dienst mag worden aangeboden, de gegevens niet herpubliceerd', () => {
  /* DEZE TRIPWIRE IS OMGEZET, en dat is waarvoor hij bestond.

     Hij pinde `aan: false` vast met als grond dat SEO_PAGINA op GEWEIGERD
     staat. Dat gebruikte een beperking op HERPUBLICATIE om het AANBIEDEN van
     een dienst te verbieden, en dat zijn twee verschillende dingen — zie het
     onderscheid A/B/C/D in de kop van ../bron.mjs.

     De vlag staat nu aan, en de twee eisen die eruit volgen staan hieronder:
     de dienst mag bij naam worden aangeboden, en er komt geen cijfer en geen
     status uit deze bron op een openbare pagina. */
  test('netcongestieanalyse staat AAN, met een label dat alleen de dienst noemt', () => {
    const v = JSON.parse(lees('data', 'seo', 'vlaggen.json'));
    const vlag = v.vlaggen?.netcongestieanalyse;
    assert.ok(vlag, 'de vlag hoort in het register te staan');
    assert.equal(vlag.aan, true);
    assert.ok(vlag.cta_label, 'een actieve vlag zonder label heeft niets om aan te bieden');
    assert.ok(vlag.belofte, 'een actieve vlag zonder belofte belooft niets toetsbaars');

    /* Het label mag geen GEGEVEN noemen. De dienstnaam mag. */
    for (const woord of ['congestiestatus', 'rood', 'transparant', 'MW', 'wachtrij']) {
      assert.ok(!new RegExp(`\\b${woord}\\b`, 'i').test(vlag.cta_label),
        `het label noemt '${woord}' — dat is een gegeven uit de bron en geen dienstnaam`);
    }
  });

  test('en de gebruiksvorm SEO_PAGINA blijft GEWEIGERD', () => {
    assert.equal(PER_GEBRUIKSVORM[GEBRUIKSVORM.SEO_PAGINA].uitkomst, TOESTEMMING.GEWEIGERD);
  });

  test('het AANBIEDEN van de dienst is een eigen gebruiksvorm en staat TOEGESTAAN', () => {
    const a = PER_GEBRUIKSVORM[GEBRUIKSVORM.COMMERCIELE_DIENSTAANBIEDING];
    assert.ok(a, 'COMMERCIELE_DIENSTAANBIEDING hoort te bestaan; zonder die vorm wordt C opnieuw voor A gebruikt');
    assert.equal(a.uitkomst, TOESTEMMING.TOEGESTAAN);
    assert.match(a.grond, /geen toestemming van de bronhouder/i);
    assert.match(a.voorwaarde, /geen cijfer/i);
  });

  test('de belofte rust op KLANTRAPPORT en niet op het aanbiedingsrecht', () => {
    /* De voorwaarde die de vlag zelf noemt: valt KLANTRAPPORT weg, dan valt de
       belofte weg. Zonder deze toets zou een geweigerd klantrapport een
       actieve vlag achterlaten die iets belooft wat niemand kan leveren. */
    assert.equal(PER_GEBRUIKSVORM[GEBRUIKSVORM.KLANTRAPPORT].uitkomst, TOESTEMMING.TOEGESTAAN,
      'KLANTRAPPORT is niet meer toegestaan; dan hoort netcongestieanalyse terug naar aan: false');
    const v = JSON.parse(lees('data', 'seo', 'vlaggen.json'));
    assert.match(v.vlaggen.netcongestieanalyse.wat_de_vlag_omzet, /KLANTRAPPORT/,
      'het register hoort die afhankelijkheid te benoemen');
  });
});

describe('NAAD 5 — het woordverbod in de SEO-keten', () => {
  test("'congestiestatus' blijft een verboden woord op een openbare pagina", () => {
    /* DE UITKOMST MOET BLIJVEN, de reden erbij is achterhaald. conversie.mjs
       geeft als reden 'capaciteitskaart staat op WACHT_OP_LICENTIE'; die grond
       bestaat niet meer (zie naad 1). De juiste grond is dat er geen licentie
       voor PUBLICATIE is gemeten. conversie.mjs is een gedeeld bestand en
       wordt door deze werkstroom niet aangepast; deze toets houdt alleen vast
       dat het verbod zelf er blijft staan. */
    const txt = lees('scripts', 'seo', 'conversie.mjs');
    assert.match(txt, /woord: 'congestiestatus'/);
  });
});
