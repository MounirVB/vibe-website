/* ============================================================================
   DE REGEL VAN DE BRONUITVALREIS — §64
   ----------------------------------------------------------------------------
   `scripts/browsertest/bronuitvalreis.mjs` draait twee servers en twee
   browsers; dat is geen plek om een grensgeval van een beoordelingsregel te
   toetsen. `keurBronmelding()` is daarom een pure functie, en hier staan de
   zes gevallen die kunnen voorkomen.

   HET ENE GEVAL DAT ERGER IS DAN EEN STORING staat als eigen vlag in de
   uitkomst: `omkering`. Een storing van ons die als een uitspraak over het
   ADRES van de bezoeker wordt gebracht, stuurt hem weg met de overtuiging dat
   hij hier niets te zoeken heeft. Dat was bevinding 9 van §66, en die vlag
   bestaat zodat zij niet in een algemeen "niet ok" verdwijnt.
   ========================================================================== */
import test from 'node:test';
import assert from 'node:assert/strict';

import { AARD, keurBronmelding } from '../bronuitvalreis.mjs';

/* De echte teksten uit `aanvraag/aanvraag.js`, ingekort. Verzonnen teksten
   zouden een vorm toetsen die de pagina niet heeft. */
const BRONSTORING = 'De Basisregistratie is op dit moment niet bereikbaar. Dit zegt niets over uw '
  + 'adres — probeert u het zo nog eens.';
const ONBEREIKBAAR = 'De aanvraagdienst is op dit moment niet bereikbaar. Dit zegt niets over uw '
  + 'adres. Belt u ons gerust op +31 85 060 0489.';
const GEEN_TREFFER = 'Dit adres is niet teruggevonden. Controleert u de straat en de plaats.';

test('een bronstoring van aard `bron` die het zelf zegt, is goed', () => {
  const k = keurBronmelding({ aard: AARD.BRON, tekst: BRONSTORING });
  assert.equal(k.ok, true, k.waarom);
  assert.equal(k.omkering, false);
});

test('een storing van aard `techniek` die het zelf zegt, is ook goed', () => {
  const k = keurBronmelding({ aard: AARD.TECHNIEK, tekst: ONBEREIKBAAR });
  assert.equal(k.ok, true, k.waarom);
});

test('DIT IS DE OMKERING · een uitspraak over het ADRES bij een uitgevallen bron', () => {
  /* Bevinding 9 van §66 in zijn kleinste vorm: de pagina zegt dat het adres
     niet bestaat terwijl ONZE bron onbereikbaar is. */
  const k = keurBronmelding({ aard: AARD.ADRES, tekst: GEEN_TREFFER });
  assert.equal(k.ok, false);
  assert.equal(k.omkering, true, 'de omkering wordt niet als zodanig gemeld');
  assert.match(k.waarom, /DE OMKERING/);
});

test('GEEN melding is ook niet goed — een stille pagina is geen antwoord', () => {
  for (const leeg of [null, '', '   ']) {
    const k = keurBronmelding({ aard: AARD.BRON, tekst: leeg });
    assert.equal(k.ok, false, `een lege tekst (${JSON.stringify(leeg)}) wordt als melding geteld`);
    assert.equal(k.omkering, false, 'een ontbrekende melding is geen omkering');
    assert.match(k.waarom, /GEEN melding/);
  }
});

test('een melding ZONDER aard is niet goed — dan is de herkomst niet te lezen', () => {
  /* `null` is hier niet hetzelfde als `adres`: het attribuut ontbreekt, en dat
     is een ander defect dan de omkering. Beide zijn fout, en het verschil
     hoort leesbaar te blijven. */
  const k = keurBronmelding({ aard: null, tekst: BRONSTORING });
  assert.equal(k.ok, false);
  assert.equal(k.omkering, false);
  assert.match(k.waarom, /aard 'GEEN'/);
});

test('een onbekende aard is niet goed', () => {
  const k = keurBronmelding({ aard: 'verzonnen', tekst: BRONSTORING });
  assert.equal(k.ok, false);
  assert.match(k.waarom, /aard 'verzonnen'/);
});

test('de juiste aard met een tekst die het NIET zegt, is niet goed', () => {
  /* Een technische aard in een attribuut is voor een bezoeker onzichtbaar. Als
     de tekst hem niet vertelt dat het niet aan zijn adres ligt, heeft het
     attribuut geen enkele waarde voor hem. */
  const k = keurBronmelding({ aard: AARD.BRON, tekst: 'Er ging iets mis. Probeer het opnieuw.' });
  assert.equal(k.ok, false);
  assert.equal(k.omkering, false);
  assert.match(k.waarom, /zegt de bezoeker niet/);
});

test('de drie aarden staan hier als eigen lijst en niet uit de pagina gelezen', () => {
  /* Zou deze reis de lijst uit `aanvraag.js` halen, dan was een vierde aard die
     daar wordt bijgezet hier automatisch geldig — en dan meet de poort zijn
     eigen gemeten object. Dat is de vorm die in deze repository twaalf keer de
     oorzaak is geweest. */
  assert.deepEqual(Object.keys(AARD).sort(), ['ADRES', 'BRON', 'TECHNIEK']);
  assert.deepEqual(Object.values(AARD).sort(), ['adres', 'bron', 'techniek']);
});
