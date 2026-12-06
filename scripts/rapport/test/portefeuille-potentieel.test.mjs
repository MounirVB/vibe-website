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
  assert.match(vermogen.bron, /van de \d+ panden/);
  /* EN GEEN JAAROPBRENGSTREGEL ZOLANG DIE NIET IS OPGEHAALD. */
  assert.equal(blok.regels.some((r) => /jaaropbrengst/i.test(r.label)), false);
  assert.match(blok.voet, /één keer geteld/);
});
