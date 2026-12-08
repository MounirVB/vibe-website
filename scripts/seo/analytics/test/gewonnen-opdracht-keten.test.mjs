/* ============================================================================
   POORT — DE KETEN TELT DE GEWONNEN OPDRACHT APART, MET HAAR WAARDE
   ----------------------------------------------------------------------------
   GEMETEN GAT (G-231c2ac1). Het acceptatiecriterium van INT-05 vraagt een
   attributieketen "van organisch bezoek tot GEWONNEN OPDRACHT". `keten.mjs`
   kon dat laatste feit niet leveren en zei dat zelf: `afgerond()` droeg de
   toelichting "de dichtstbijzijnde stand bij 'gewonnen opdracht'", en
   `samenvoeging.mjs` telde het als `afgeronde_gesprekken`. Een gesprek dat
   netjes is dichtgezet zonder dat er iets is verkocht, is óók afgerond — dus
   die kolom overschat de gewonnen omzet, en de opdrachtwaarde ontbrak
   helemaal.

   WAT DEZE POORT VASTLEGT:

     1. `gewonnenOpdracht()` BESTAAT en leest de GEWONNEN-overgang met de
        vastgelegde opdrachtwaarde.
     2. EEN AFGEROND GESPREK IS GEEN GEWONNEN OPDRACHT. Dit is de kern van het
        gat: op een fixture die op AFGEROND staat moet de gewonnen-teller NUL
        zijn. Zou de nieuwe kolom AFGEROND meerekenen, dan is er niets
        veranderd behalve de naam.
     3. DE OPDRACHTWAARDE WORDT OPGETELD en komt uit het dossier, niet uit een
        schatting. Zonder vastgelegde waarde is de som `null` en niet nul —
        een nul in een omzetkolom leest als een meting.
     4. `NA_OFFERTE` GROEIT MEE. GEWONNEN en VERLOREN zijn uitsluitend vanuit
        OFFERTE_IN_VOORBEREIDING bereikbaar, dus ook zij horen in de
        verzameling 'iemand heeft beweerd dat er een offerte is'. Valkuil 13:
        een contract dat niet meegroeit laat een echte breuk door.
   ========================================================================== */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import {
  meetKeten, laadOpslag, afgerond, gewonnenOpdracht, NA_OFFERTE,
} from '../keten.mjs';
import { GESPREK } from '../../../../api/rapport/niveaus.js';

async function metOpslag(fn) {
  const map = mkdtempSync(join(tmpdir(), 'vibe-gewonnen-keten-'));
  try {
    const opslag = await laadOpslag(map);
    return await fn({ map, opslag });
  } finally {
    rmSync(map, { recursive: true, force: true });
  }
}

function legAan(opslag, dossier) {
  const id = opslag.nieuwId();
  opslag.maakAan(id, {
    vastgoedtype: 'kantoorpand',
    rol: 'eigenaar',
    straat: 'Utrechtseweg',
    huisnummer: '310',
    plaats: 'Arnhem',
    kwalificatie: { heeft_zonnepanelen: false },
    herkomst_url: '/netcongestie-oplossen.html',
  });
  opslag.bewaarResultaat(id, {
    rapport: {
      rapport_id: id,
      status: 'GEREED',
      dataversie: 'dv1-toets-gewonnen',
      generatiedatum: '2026-12-04',
      titel: 'Toetsrapportage gewonnen opdracht',
      modules: [{ naam: 'Dak en dakvlakken', sleutel: 'dak', status: 'GEREED' }],
    },
  });
  if (dossier) opslag.werkBij(id, { dossier: dossier(id) });
  return id;
}

const op = (n) => new Date(Date.UTC(2026, 11, 4, 10, n)).toISOString();

function basisDossier(rapport_id, eind) {
  return {
    rapport_id,
    gesprek: eind,
    niveau: 1,
    gegevens: {
      aansluiting: '3x80A',
      transportvermogen_kw: 250,
      jaarverbruik_kwh: 480000,
      energiefacturen: { naam: 'jaarnota.pdf', bytes: 220000 },
      kwartierdata: { naam: 'kwartier.csv', bytes: 1800000, regels: 35040 },
    },
    versies: {},
    uploads: [],
    businesscase: { op: op(5), door: 'toets', niveau: 3, investering: null },
    technische_review: { door: 'toets technisch', akkoord: true, op: op(6) },
    financiele_review: { door: 'toets financieel', akkoord: true, op: op(6) },
    uitkomst: null,
    uitkomsten: [],
    toegewezen_aan: null,
    vervolgactie: null,
    offerte_overdracht: {
      op: op(7), door: 'de verkoper', deal: 'VE-2026-0001', regels: 4,
      controletotaal_excl: 184500, generatie: 1,
    },
    historie: [
      { op: op(0), naar: GESPREK.RAPPORTAGE_VERSTREKT, door: 'de keten' },
      { op: op(1), van: GESPREK.RAPPORTAGE_VERSTREKT, naar: GESPREK.UITGENODIGD_VOOR_GEGEVENS, door: 'toets' },
      { op: op(2), van: GESPREK.UITGENODIGD_VOOR_GEGEVENS, naar: GESPREK.GEGEVENS_ONTVANGEN, door: 'toets' },
      { op: op(3), van: GESPREK.GEGEVENS_ONTVANGEN, naar: GESPREK.ANALYSE_GEREED, door: 'toets' },
      { op: op(4), van: GESPREK.ANALYSE_GEREED, naar: GESPREK.BUSINESSCASE_GEREED, door: 'toets' },
      { op: op(7), van: GESPREK.BUSINESSCASE_GEREED, naar: GESPREK.OFFERTE_IN_VOORBEREIDING, door: 'de verkoper' },
      { op: op(8), van: GESPREK.OFFERTE_IN_VOORBEREIDING, naar: eind, door: 'de verkoper' },
    ],
  };
}

/** Een dossier dat is AFGEROND — en dus GEEN gewonnen opdracht. */
const afgerondDossier = (id) => basisDossier(id, GESPREK.AFGEROND);

/** Een dossier dat is GEWONNEN, met een vastgelegde opdrachtwaarde. */
function gewonnenDossier(id) {
  const d = basisDossier(id, GESPREK.GEWONNEN);
  const u = {
    soort: GESPREK.GEWONNEN, op: op(8), door: 'de verkoper',
    opdrachtwaarde_excl: 184500, valuta: 'EUR', reden: null, nummer: 1,
  };
  return { ...d, uitkomst: u, uitkomsten: [u] };
}

describe('NA_OFFERTE groeit mee met de nieuwe eindstanden', () => {
  test('GEWONNEN en VERLOREN staan erin, want zij zijn alleen via de offerte bereikbaar', () => {
    assert.ok(NA_OFFERTE.has(GESPREK.GEWONNEN),
      'GEWONNEN is uitsluitend vanuit OFFERTE_IN_VOORBEREIDING bereikbaar; hem weglaten betekent dat '
      + 'een gewonnen dossier zonder vastgelegde overdracht niet meer als breuk wordt gezien');
    assert.ok(NA_OFFERTE.has(GESPREK.VERLOREN), 'VERLOREN is eveneens alleen via de offerte bereikbaar');
  });
});

describe('een afgerond gesprek is geen gewonnen opdracht', () => {
  test('gewonnenOpdracht() bestaat en geeft null op een AFGEROND dossier', async () => {
    assert.equal(typeof gewonnenOpdracht, 'function',
      'zonder deze functie moet AFGEROND de rol van gewonnen opdracht spelen, en dat meet iets anders');
    await metOpslag(async ({ opslag, map }) => {
      const id = legAan(opslag, afgerondDossier);
      const m = await meetKeten({ wortel: map });
      const r = m.rapportages.find((x) => x.rapport_id === id);
      assert.ok(r.afgerond, 'de bestaande meting op AFGEROND blijft bestaan — §5');
      assert.equal(r.gewonnen, null,
        'een gesprek dat is dichtgezet zonder verkoop mag niet als gewonnen opdracht lezen');
      assert.equal(m.gewonnen_opdrachten, 0);
      assert.equal(m.opdrachtwaarde_excl, null,
        'nul gewonnen opdrachten is geen nul euro omzet; een nul in een omzetkolom leest als een meting');
    });
  });

  test('een GEWONNEN dossier levert de opdrachtwaarde uit het dossier', async () => {
    await metOpslag(async ({ opslag, map }) => {
      const id = legAan(opslag, gewonnenDossier);
      const m = await meetKeten({ wortel: map });
      const r = m.rapportages.find((x) => x.rapport_id === id);
      assert.ok(r.gewonnen, 'de GEWONNEN-overgang hoort gelezen te worden');
      assert.equal(r.gewonnen.opdrachtwaarde_excl, 184500);
      assert.equal(r.gewonnen.door, 'de verkoper');
      assert.equal(m.gewonnen_opdrachten, 1);
      assert.equal(m.opdrachtwaarde_excl, 184500);
      /* AFGEROND BLIJFT WAT HET WAS: dit dossier is niet afgerond, het is
         gewonnen. De oude kolom liegt dus niet mee. */
      assert.equal(r.afgerond, null);
    });
  });

  test('twee dossiers: één afgerond, één gewonnen — de kolommen lopen niet samen', async () => {
    await metOpslag(async ({ opslag, map }) => {
      legAan(opslag, afgerondDossier);
      legAan(opslag, gewonnenDossier);
      const m = await meetKeten({ wortel: map });
      assert.equal(m.aantal_rapportages, 2);
      assert.equal(m.gewonnen_opdrachten, 1, 'precies één van de twee is gewonnen');
      assert.equal(m.afgeronde_gesprekken, 1, 'precies één van de twee is afgerond');
      assert.equal(m.opdrachtwaarde_excl, 184500);
    });
  });

  test('een gewonnen dossier zonder vastgelegde waarde telt mee maar draagt geen bedrag', async () => {
    /* DE VORM DIE DE OUDE OPSLAG KAN BEVATTEN: een dossier dat op GEWONNEN is
       gezet voordat `legUitkomstVast()` bestond draagt geen `uitkomst`. Dat
       mag geen nul worden en geen uitzondering gooien. */
    await metOpslag(async ({ opslag, map }) => {
      const id = legAan(opslag, (i) => basisDossier(i, GESPREK.GEWONNEN));
      const m = await meetKeten({ wortel: map });
      const r = m.rapportages.find((x) => x.rapport_id === id);
      assert.ok(r.gewonnen, 'de overgang staat in de historie en is dus gemeten');
      assert.equal(r.gewonnen.opdrachtwaarde_excl, null,
        'geen vastgelegde waarde betekent GEEN waarde, niet nul euro');
      assert.equal(m.gewonnen_opdrachten, 1);
      assert.equal(m.opdrachtwaarde_excl, null,
        'een som over een dossier zonder bedrag is geen som; hij hoort null te zijn');
      assert.equal(m.gewonnen_zonder_waarde, 1,
        'het aantal gewonnen opdrachten zonder bedrag hoort zichtbaar te zijn, niet weggerekend');
    });
  });
});

describe('de bestaande meting is niet weggehaald', () => {
  test('afgerond() bestaat nog en doet nog wat hij deed', async () => {
    assert.equal(typeof afgerond, 'function');
    await metOpslag(async ({ opslag, map }) => {
      const id = legAan(opslag, afgerondDossier);
      const meta = opslag.lees(id);
      const a = afgerond(meta);
      assert.ok(a && a.door === 'de verkoper');
    });
  });
});
