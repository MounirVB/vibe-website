/* ============================================================================
   G-bba68675 — `somPotentieel()` HEEFT EEN PRODUCTIEAANROEPER, EN DIE WORDT HIER
   OP ZIJN EIGENSCHAP GEMETEN
   ----------------------------------------------------------------------------
   HET GAT: `somPotentieel()` in toerekening.mjs dwingt het criterium "geen
   dakoppervlak twee keer toegerekend" af en had NUL productie-aanroepers —
   alleen haar eigen toetsbestand riep haar aan. De portefeuilleweg ontdubbelde
   langs een tweede, eigen weg (`voegSamen()` maximeert dakoppervlak bij een
   samenvoeging op BAG-pandidentificatie). Twee implementaties van dezelfde
   regel waarvan er één dood is, betekent dat de levende weg niet door de
   toetsen van de andere wordt bewaakt.

   WAT DEZE TOETS MEET, en wat zij met opzet NIET meet:

     GEMETEN   dat de optelling van het zonpotentieel over een objectlijst de
               EIGENSCHAPPEN van `somPotentieel()` draagt: elk pand één keer,
               een noemer, een lijst panden zonder waarde, en `null` in plaats
               van nul waar niets is gemeten.
     NIET       een aantal, een kWp-waarde of een vindplaats. Veertien keer
               heeft een vastgepind getal in deze repository de reparatie
               tegengehouden die het moest bewaken. De dubbeltelling wordt
               daarom gemeten als een VERGELIJKING tussen twee bestanden —
               hetzelfde pand twee keer tegen hetzelfde pand één keer — en de
               uitkomst moet gelijk zijn, welk getal het ook is.

   AANTOONBAAR FALEND ZONDER DE REPARATIE. Gemeten op 6 december 2026, met
   `potentieel: zonpotentieel(d.panden)` tijdelijk uit `bouwUitkomst()`
   verwijderd en daarna teruggezet:

     reparatie aan   7 van 7 geslaagd
     reparatie uit   2 van 7 geslaagd, 5 gefaald

   De vijf die vallen, vallen op `u.potentieel` is undefined. De twee die
   overblijven meten `zonpotentieel()` en `pandsleutel()` rechtstreeks en raken
   de aansluiting niet; dat is met opzet zo gelaten — zij bewaken de EENHEID en
   de andere vijf de AANSLUITING.
   ========================================================================== */
import test from 'node:test';
import assert from 'node:assert/strict';

import { verwerkPortefeuille, zonpotentieel, pandsleutel } from '../portefeuille.mjs';
import { portefeuilleModule } from '../module-portefeuille.mjs';
import { labelverdelingModule } from '../module-labelverdeling.mjs';
import { toetsLicenties } from '../licentiepoort.mjs';
import { renderHtml } from '../render.mjs';

const KOP = 'adres;postcode;plaats;bag_pand_id;dakoppervlak;label;vloeroppervlak;bouwjaar';

/* TWEE ADRESSEN IN HETZELFDE PAND. Beide huurders geven HET DAK van dat pand
   op; dat is één dak. */
const TWEE_IN_EEN_PAND = [
  KOP,
  'Westervoortsedijk 73;6827AV;Arnhem;0202100000123456;7317;C;5000;2008',
  'Westervoortsedijk 73A;6827AV;Arnhem;0202100000123456;7317;C;800;2008',
  'Vossenbeemd 101;5705CL;Helmond;0794100000111111;7194;D;6000;1999',
].join('\n');

/* Dezelfde lijst met de tweede huurder eruit. */
const EEN_PER_PAND = [
  KOP,
  'Westervoortsedijk 73;6827AV;Arnhem;0202100000123456;7317;C;5000;2008',
  'Vossenbeemd 101;5705CL;Helmond;0794100000111111;7194;D;6000;1999',
].join('\n');

test('de productieweg levert een optelling van het zonpotentieel', () => {
  const u = verwerkPortefeuille(EEN_PER_PAND);
  assert.equal(u.status, 'GEREED');
  assert.ok(u.potentieel, 'verwerkPortefeuille() hoort een `potentieel` af te geven');
  /* DE EIGENSCHAPPEN VAN `somPotentieel()` EN NIET HAAR NAAM. Een uitkomst die
     deze vier velden draagt, kan niet van een losse `reduce()` komen: zij zijn
     de vorm waarin die functie haar belofte afgeeft. */
  for (const veld of ['panden_meegeteld', 'panden_zonder_waarde', 'genegeerd', 'volledig']) {
    assert.ok(veld in u.potentieel.som, `de optelling draagt '${veld}'`);
  }
});

test('hetzelfde pand twee keer in het bestand levert hetzelfde potentieel', () => {
  const dubbel = verwerkPortefeuille(TWEE_IN_EEN_PAND).potentieel.som;
  const enkel = verwerkPortefeuille(EEN_PER_PAND).potentieel.som;

  /* GEEN GEPIND GETAL. De twee bestanden beschrijven hetzelfde bezit, dus moet
     het potentieel gelijk zijn — welke waarde dat ook is. Zou de ontdubbeling
     wegvallen, dan is `dubbel.kwp` hoger dan `enkel.kwp` en faalt deze regel
     zonder dat er een verwachting bijgewerkt hoeft te worden. */
  assert.equal(dubbel.kwp, enkel.kwp);
  assert.equal(dubbel.panden_meegeteld.length, enkel.panden_meegeteld.length);
  assert.match(dubbel.waarom, /elk pand één keer/);
});

test('een pand zonder dakoppervlak staat apart en wordt niet geschat', () => {
  const u = verwerkPortefeuille([
    KOP,
    'Vossenbeemd 101;5705CL;Helmond;0794100000111111;7194;D;6000;1999',
    'Kerkstraat 1;5431DS;Cuijk;;;;;1960',
  ].join('\n'));
  const som = u.potentieel.som;
  assert.equal(som.toonbaar, true);
  assert.equal(som.panden_zonder_waarde.length, 1);
  assert.equal(som.volledig, false, 'met een pand zonder waarde is de som niet volledig');
  /* HET PAND VERDWIJNT NIET. Het staat in de uitkomst, met de reden dat er geen
     dakoppervlak is — en niet als nul in de som. */
  const zonder = u.potentieel.per_pand.find((x) => x.kwp === null);
  assert.ok(zonder, 'het pand zonder dak staat in per_pand');
  assert.ok(zonder.waarom && zonder.waarom.length > 10, 'met een reden erbij');
});

test('zonder opgehaalde opbrengst is de jaaropbrengst null en niet nul', () => {
  const som = verwerkPortefeuille(EEN_PER_PAND).potentieel.som;
  /* EEN CSV DRAAGT GEEN SPECIFIEKE OPBRENGST. Die komt per pand van de
     zonnestralingskaart. `kwh: 0` zou betekenen "deze daken leveren niets op",
     en dat is een andere bewering dan "wij hebben het niet opgehaald".
     Dit was het gemeten gebrek bij het aansluiten: 1.828 kWp naast 0 kWh. */
  assert.equal(som.kwh, null);
  assert.ok(som.kwp > 0, 'het vermogen is er wel');
  assert.equal(som.panden_met_opbrengst, 0);
  assert.ok(som.panden_met_vermogen > 0);
});

test('een lege lijst levert een weigering met een reden en geen nul', () => {
  const p = zonpotentieel([]);
  assert.equal(p.som.toonbaar, false);
  assert.equal(p.som.kwp, null);
  assert.equal(p.som.kwh, null);
  assert.ok(p.som.waarom.length > 10);
});

test('de pandsleutel valt terug van BAG-id op adres op regelnummer', () => {
  assert.equal(pandsleutel({ bag_pand_id: '0202100000123456' }), '0202100000123456');
  assert.ok(pandsleutel({ adres: { straat: 'Kerkstraat', huisnummer: 1, plaats: 'Cuijk' } }));
  assert.equal(pandsleutel({ regelnummer: 7 }), 'regel-7');
  assert.equal(pandsleutel(null), null);
});

test('het potentieel staat in het klantdocument, met zijn noemer', () => {
  const u = verwerkPortefeuille(TWEE_IN_EEN_PAND);
  const m = portefeuilleModule({ portefeuille: u });
  const blok = (m.blokken || []).find((b) => b.kop === 'Wat er op uw daken kan');
  assert.ok(blok, 'de portefeuillemodule rendert het potentieel');
  /* DE NOEMER STAAT ERBIJ. Een som zonder "over n van de m panden" leest als
     een som over de hele lijst. */
  const vermogen = blok.regels.find((r) => /vermogen/i.test(r.label));
  assert.ok(vermogen, 'er staat een vermogensregel');
  /* DE NOEMER STAAT IN DE WAARDE EN NIET IN `bron`. Dat laatste was mijn
     eerste versie en het was een echt defect: `licentiepoort.ontleed()` leest
     `r.bron` als de BRON van het gegeven, en L1 vuurde daarop BLOKKEREND —
     zie het blok onderaan dit bestand. */
  assert.match(vermogen.waarde, /van de \d+ panden/);
  assert.equal(vermogen.bron, undefined, 'een bijschrift hoort niet in het bronveld');
  /* EN GEEN JAAROPBRENGSTREGEL ZOLANG DIE NIET IS OPGEHAALD. */
  assert.equal(blok.regels.some((r) => /jaaropbrengst/i.test(r.label)), false);
  assert.match(blok.voet, /één keer geteld/);
});

/* ============================================================================
   DE POORT DIE ONTBRAK — EN ZIJ VOND EEN ECHT DEFECT
   ----------------------------------------------------------------------------
   GEMETEN OP 6 DECEMBER 2026, en niet door deze toets maar door
   `api/test/portefeuille-aanvraag.test.mjs`: elke corporatieaanvraag MET
   energielabels kwam uit op MISLUKT, "de rapportage kon niet worden opgemaakt".
   De oorzaak stond in het potentieelblok hierboven: de NOEMER ("over 11 van de
   20 panden") stond in het veld `bron`, en `licentiepoort.ontleed()` leest dat
   veld als de BRON van het gegeven. Poort L1 vuurde twee keer BLOKKEREND, en
   `api/rapport/index.js` weigert de uitgifte bij elke licentiebevinding.

   WAAROM MIJN EIGEN TOETSEN HET NIET ZAGEN: zij draaiden de portefeuilleketen
   op een lijst ZONDER labels, en dan heeft het blok te weinig regels om de
   poort te halen. Dat is een poort met een ontbrekende meethaak, en dit blok is
   die haak: de licentiepoort op een VOLLEDIG gevulde lijst, over het
   GERENDERDE document, met beide portefeuillemodules erin.
   ========================================================================== */

const VOL = [
  KOP,
  'Westervoortsedijk 73;6827AV;Arnhem;0202100000123456;7317;C;5000;2008',
  'Vossenbeemd 101;5705CL;Helmond;0794100000111111;7194;D;6000;1999',
  'Nieuwe Binnenweg 100;3015BD;Rotterdam;0599100000222222;1800;F;2400;1965',
  'Kerkstraat 1;5431DS;Cuijk;;;;;1960',
].join('\n');

/** Een rapportobject met uitsluitend de twee portefeuillemodules erin. */
function documentMetPortefeuille(csv, aanvraag = {}) {
  const u = verwerkPortefeuille(csv);
  const feiten = {
    portefeuille: u,
    _aanvraag: { vastgoedtype: 'corporatiebezit', rol: 'corporatie', ...aanvraag },
  };
  return {
    status: 'GEREED',
    titel: 'Proefportefeuille',
    ondertitel: 'uitsluitend voor deze toets',
    typelabel: 'Corporatiebezit',
    gemeente: { naam: 'Arnhem' },
    generatiedatum: '2026-12-06',
    dataversie: 'dv2-proefportefeuille',
    bronnen: [],
    modules: [
      { ...portefeuilleModule(feiten), kern: true },
      { ...labelverdelingModule(feiten), kern: true },
    ],
  };
}

test('de licentiepoort komt schoon door een VOLLEDIG gevulde objectlijst', () => {
  const doc = documentMetPortefeuille(VOL);
  const html = renderHtml(doc, { font: false });
  const uit = toetsLicenties(doc, html);
  assert.equal(uit.ok, true,
    `de licentiepoort vond ${uit.bevindingen.length} bevinding(en): ${
      JSON.stringify(uit.bevindingen).slice(0, 500)}`);
});

test('geen kenmerkregel van deze modules draagt een bijschrift in het bronveld', () => {
  /* DE EIGENSCHAP, EN ZIJ IS STRENGER DAN DE POORT HIERBOVEN. Een bijschrift
     dat toevallig WEL op een RECHTEN-patroon valt, zou L1 halen en toch een
     bijschrift zijn. Elke bron die deze twee modules op een regel of een stap
     zetten, moet daarom in de BRONNENLIJST van de module staan — dat is de
     lijst waarop de licentie werkelijk rust. */
  const doc = documentMetPortefeuille(VOL);
  for (const m of doc.modules) {
    const toegestaan = new Set(m.bronnen || []);
    for (const b of m.blokken || []) {
      for (const r of [...(b.regels || []), ...(b.stappen || [])]) {
        if (!r.bron) continue;
        assert.ok(toegestaan.has(r.bron),
          `${m.sleutel}: '${String(r.bron).slice(0, 60)}' staat als bron op een regel maar niet `
          + 'in m.bronnen; een bijschrift hoort in de waarde of in de voet');
      }
    }
  }
});

test('de labelverdeling telt de onderkant van de ladder en noemt geen wet', () => {
  const doc = documentMetPortefeuille(VOL);
  const m = doc.modules.find((x) => x.sleutel === 'labelverdeling');
  assert.equal(m.status, 'GEREED');
  const tekst = JSON.stringify(m);
  /* ========================================================================
     GEEN WETTELIJKE BEWERING — EN HET EERSTE PATROON WAS TE BOT
     ------------------------------------------------------------------------
     Deze repository heeft die val al een keer gehad met een uitfaseringsplicht
     die niet bleek te bestaan; de wettelijke kant staat in wetgeving.mjs met
     haar eigen bronnen.

     MIJN EERSTE PATROON ZOCHT `verplicht|verboden|wettelijk|per 20\d\d` EN
     VUURDE OP DE DISCLAIMER ZELF — de zin "Welke verplichtingen er gelden,
     staat in de wetgevingsmodule met de bron erbij" is juist het tegendeel van
     een bewering. Het patroon is daarom SCHERPER gemaakt en niet zwakker, op
     twee eigenschappen die een wettelijke bewering WEL heeft en een disclaimer
     niet:

       1. EEN JAARTAL. Elke regelgevende claim over energielabels draagt een
          deadline — "per 2029", "uiterlijk 2030". Deze module rekent over een
          bestand en heeft geen enkel jaartal nodig; één jaartal in haar
          uitvoer is dus al verdacht.
       2. EEN GEBIEDENDE WENDING TEGEN DE LEZER. "u moet", "is verplicht",
          "mag niet" — een bewering OVER de lezer. "Welke verplichtingen er
          gelden" is een verwijzing en geen bewering.
     ==================================================================== */
  assert.equal(/\b(?:19|20)\d\d\b/.test(tekst), false,
    'de labelverdeling noemt een jaartal; elke regelgevende claim over labels draagt een deadline, '
    + 'en deze module rekent alleen over het bestand van de aanvrager');
  assert.equal(/\bu moet\b|\bis verplicht\b|\bbent u verplicht\b|\bmag niet\b|\bdient u\b/i.test(tekst), false,
    'de labelverdeling doet een gebiedende uitspraak over de lezer; die hoort in de wetgevingsmodule');
  assert.ok(m.verdeling.onderkant_panden >= 0);
  /* DE NOEMER STAAT OP HET BLAD, en dat wordt als EIGENSCHAP gemeten en niet
     op een zinsnede: beide getallen van de breuk — hoeveel panden een leesbaar
     label dragen en hoeveel er in de lijst staan — komen in de blokken voor.
     Mijn eerste versie zocht de letterlijke frase "van de n panden" en viel om
     op "van de 4 in uw bestand", een even goede noemer in andere woorden. */
  const opHetBlad = JSON.stringify(m.blokken);
  assert.ok(opHetBlad.includes(String(m.verdeling.met_label)),
    'het aantal gelabelde panden staat niet op het blad');
  assert.ok(opHetBlad.includes(String(m.verdeling.van)),
    'de noemer — het aantal panden in de lijst — staat niet op het blad');
  assert.notEqual(m.verdeling.met_label, m.verdeling.van,
    'deze proeflijst hoort een pand ZONDER label te bevatten, anders meet de noemer niets');
});
