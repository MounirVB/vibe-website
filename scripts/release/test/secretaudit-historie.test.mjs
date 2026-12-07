/* ============================================================================
   TOETS — DE HISTORIE EN DE BLOOTSTELLING VAN HET SLEUTELBESTAND
   ----------------------------------------------------------------------------
   Deze drie toetsen hebben GIT nodig, en daarom staan zij apart van
   `secretaudit.test.mjs`.

   WAAROM DIE SPLITSING ER IS. De mutatieproef draait zijn toetsenbundels in een
   WEGWERPKOPIE zonder `.git` — dat is een bewuste keuze van dat harnas, want
   een `.git` kopiëren kost minuten en levert niets op. De git-toetsen faalden
   daar, de basislijn werd rood, en het harnas weigerde te draaien met de
   melding dat een mutatieproef op een rode suite niets meet. Dat was juist.

   De detectieproef en de patronen — wat de §63-mutatie op secrets werkelijk
   raakt — staan in het andere bestand en hebben git niet nodig. Hier staat wat
   ALLEEN in een echte werkboom te meten valt.

   WAT DEZE TOETSEN BEWAKEN. In commit `23def60` is een beheersleutelbestand
   toegevoegd. Gemeten: het staat op GEEN enkele remote tak, is GEEN voorouder
   van `origin/main`, en HEAD loopt er ruim tachtig commits op voor. Dat maakt
   het een blokkerende voorwaarde voor een PUSH (V7) en geen reden om geen
   pakket te kunnen bouwen. Zou die stand veranderen — bijvoorbeeld doordat de
   historie is herschreven, en dat mag niet zonder opdracht — dan hoort dat op
   te vallen.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { historiePaden, blootstelling, huidigeStaat } from '../secretaudit.mjs';

describe('de historie en de blootstelling', () => {
  test('de historiescan draait en vindt het gemeten sleutelbestand', () => {
    const h = historiePaden();
    assert.ok(h.ok, `de historiescan faalde: ${h.waarom}`);
    const beheer = h.treffers.filter((t) => t.soort === 'beheersleutelbestand');
    assert.ok(beheer.length >= 1,
      'het gemeten sleutelbestand uit commit 23def60 wordt niet meer gevonden. Dat is óf een '
      + 'herschreven historie — en die mag niet zonder opdracht — óf de scan is stuk.');
  });

  test('de blootstelling van die commit wordt per vraag gemeten', () => {
    const h = historiePaden();
    const t = h.treffers.find((x) => x.soort === 'beheersleutelbestand');
    const b = blootstelling(t.commit);
    /* Vier vragen, en alle vier moeten een ANTWOORD hebben. Een audit die
       "onbekend" zegt over "staat dit op een remote", is geen audit. */
    assert.ok(Array.isArray(b.op_remote_tak), 'op_remote_tak is geen lijst');
    assert.equal(typeof b.is_voorouder_van_origin_main, 'boolean');
    assert.ok(Array.isArray(b.lokale_takken) && b.lokale_takken.length > 0);
    assert.equal(typeof b.commits_voor_op_origin_main, 'number');
  });

  test('het sleutelbestand staat niet meer in de werkboom en is genegeerd', () => {
    const s = huidigeStaat('uitvoer/browserreizen/opslag/beheersleutel.txt');
    assert.equal(s.getrackt, false, 'het bestand is wéér getrackt');
    assert.equal(s.op_schijf, false, 'het bestand staat weer op schijf');
    assert.equal(s.genegeerd, true,
      'de map staat niet meer in .gitignore; dan kan een volgende dev-serverstart hem opnieuw committen');
  });
});
