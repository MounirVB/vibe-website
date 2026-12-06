/* ============================================================================
   EEN VOORWAARDE VERSCHOONT EEN ONTBREKEND VELD EN STREEPT EEN AANWEZIG VELD
   NIET WEG
   ----------------------------------------------------------------------------
   WAT HIER FOUT WAS, EN HOE HET IS GEMETEN. `meetKeten()` rekende per schakel
   eerst de `voorwaarde` uit en liet die daarna van de GELEZEN WAARDE winnen.
   Gevolg: een schakel waarvan het veld werkelijk in de opslag stond, kwam als
   NIET VAN TOEPASSING door. In één run over vijf opgeslagen rapportages uit
   `scripts/demonstratie.mjs` sprak de uitvoer zichzelf daardoor tegen:

     schakels[6].stand                             NIET GEMETEN, 0 gedragen, 5 n.v.t.
     acquisitiebron_per_eindpunt.offerte.draagt     2
     tabel PER RAPPORTAGE, kolom overdracht         gen. 1 · 2 regel(s)  (tweemaal)

   De oorzaak ligt niet in de opslag maar in de volgorde: `POST
   /niveaus/:id/offerte` bouwt de overdracht en verzet het gesprek NIET, dus
   ligt de overdracht er terwijl het gesprek nog op `BUSINESSCASE_GEREED`
   staat. De voorwaarde op schakel 6 keek naar `NA_OFFERTE` en streepte hem weg.

   WAT DEZE TOETS BEWAAKT, EN WAAROM ZIJ GEEN AANTAL EN GEEN SCHAKELNUMMER PINT.
   Zij telt per schakel met de EIGEN `lees()` van die schakel hoeveel van de
   opgeslagen rapportages het veld werkelijk dragen, en eist dat `gedragen` daar
   precies op uitkomt. Die eigenschap geldt voor alle zes schakels en blijft
   gelden als er een zevende bij komt of als een voorwaarde wordt herzien. Het
   getal wordt AFGEDRUKT en niet vastgelegd.

   EN ZIJ BEWAAKT DE ANDERE KANT EVEN HARD, want een toets die alleen op
   "meer gedragen" let, maakt van elke verzwakking een verbetering: een gesprek
   dat OP of NA `OFFERTE_IN_VOORBEREIDING` staat ZONDER vastgelegde overdracht
   moet GEBROKEN blijven, en een gesprek ervoor zonder overdracht moet n.v.t.
   blijven. Beide staan hieronder als eigen geval.
   ========================================================================== */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import { SCHAKELS, SCHAKELSTAND, meetKeten, laadOpslag } from '../keten.mjs';
import { naarLead } from '../../../../api/rapport/leadmapping.js';
import { GESPREK } from '../../../../api/rapport/niveaus.js';

async function metOpslag(fn) {
  const map = mkdtempSync(join(tmpdir(), 'vibe-int05-voorwaarde-'));
  try {
    const opslag = await laadOpslag(map);
    return await fn({ map, opslag });
  } finally {
    rmSync(map, { recursive: true, force: true });
  }
}

/* Dezelfde dakmodule-afspraak als in keten.test.mjs: `VERVULT.dakconstructie`
   komt uit de dakmodule van de eerste rapportage en niet uit een aangeleverd
   gegeven, dus zonder rapport.json haalt geen enkel dossier niveau 3. */
function metDakmodule(opslag, id) {
  opslag.bewaarResultaat(id, {
    rapport: {
      rapport_id: id,
      status: 'GEREED',
      dataversie: 'dv1-toets-voorwaarde',
      generatiedatum: '2026-12-06',
      titel: 'Toetsrapportage voorwaarde',
      modules: [{ naam: 'Dak en dakvlakken', sleutel: 'dak', status: 'GEREED' }],
    },
  });
}

const op = (n) => new Date(Date.UTC(2026, 11, 6, 10, n)).toISOString();

/* De gegevens die `stand()` tot niveau 3 brengt; overgenomen uit keten.test.mjs
   zodat beide toetsen dezelfde fixturevorm bewaken. */
const NIVEAU3_GEGEVENS = Object.freeze({
  aansluiting: '3x80A',
  transportvermogen_kw: 250,
  jaarverbruik_kwh: 480000,
  energiefacturen: { naam: 'jaarnota.pdf', bytes: 220000 },
  kwartierdata: { naam: 'kwartier.csv', bytes: 1800000, regels: 35040 },
});

/**
 * Een dossier zoals `POST /niveaus/:id/offerte` het achterlaat.
 *
 * DE SLEUTEL VAN DEZE FIXTURE is dat `gesprek` op `BUSINESSCASE_GEREED` staat
 * terwijl `offerte_overdracht` er al ligt. Dat is geen bedachte combinatie: de
 * route bouwt de overdracht en verzet het gesprek met opzet niet — verzetten is
 * een eigen handeling met `verzet()`. Precies die stand werd weggestreept.
 */
function dossierMetOverdracht(rapport_id, { herkomst_url, overdracht = true }) {
  return {
    rapport_id,
    gesprek: GESPREK.BUSINESSCASE_GEREED,
    niveau: 1,
    gegevens: { ...NIVEAU3_GEGEVENS },
    versies: {},
    uploads: [],
    businesscase: {
      op: op(5), door: 'toets', niveau: 3, investering: 107818, herkomst_url,
    },
    technische_review: { door: 'toets technisch', akkoord: true, op: op(6) },
    financiele_review: { door: 'toets financieel', akkoord: true, op: op(6) },
    toegewezen_aan: null,
    vervolgactie: null,
    historie: [
      { op: op(0), naar: GESPREK.RAPPORTAGE_VERSTREKT, door: 'de keten' },
      { op: op(1), van: GESPREK.RAPPORTAGE_VERSTREKT, naar: GESPREK.UITGENODIGD_VOOR_GEGEVENS, door: 'toets' },
      { op: op(2), van: GESPREK.UITGENODIGD_VOOR_GEGEVENS, naar: GESPREK.GEGEVENS_ONTVANGEN, door: 'toets' },
      { op: op(3), van: GESPREK.GEGEVENS_ONTVANGEN, naar: GESPREK.ANALYSE_GEREED, door: 'toets' },
      { op: op(4), van: GESPREK.ANALYSE_GEREED, naar: GESPREK.BUSINESSCASE_GEREED, door: 'toets' },
    ],
    ...(overdracht
      ? {
        offerte_overdracht: {
          op: op(7),
          door: 'de verkoper (toets)',
          deal: null,
          regels: 2,
          controletotaal_excl: 107818,
          prijsbron: 'projectprijzen (toets)',
          goedkeuring: { technisch: 'T. Techniek', financieel: 'F. Financieel' },
          generatie: 1,
          nieuwe_generatie: true,
          offerte_regelhash: 'toets-regelhash',
          offerte_status: null,
          offerte_referentie: null,
          herkomst_url,
          campagne: null,
          intentie: 'netcongestieanalyse',
          verstuurd: false,
          in_crm: false,
        },
        offerte_overdrachten: [{ generatie: 1, op: op(7), offerte_regelhash: 'toets-regelhash' }],
      }
      : {}),
  };
}

/** Hetzelfde dossier maar ná `verzet()`: op OFFERTE_IN_VOORBEREIDING, zonder overdracht. */
function dossierVerzetZonderOverdracht(rapport_id, { herkomst_url }) {
  const d = dossierMetOverdracht(rapport_id, { herkomst_url, overdracht: false });
  d.gesprek = GESPREK.OFFERTE_IN_VOORBEREIDING;
  d.historie = [
    ...d.historie,
    {
      op: op(7), van: GESPREK.BUSINESSCASE_GEREED, naar: GESPREK.OFFERTE_IN_VOORBEREIDING, door: 'de verkoper',
    },
  ];
  return d;
}

function legAan(opslag, { herkomst_url, dossierVan }) {
  const id = opslag.nieuwId();
  opslag.maakAan(id, {
    vastgoedtype: 'kantoorpand',
    rol: 'eigenaar',
    straat: 'Utrechtseweg',
    huisnummer: '310',
    plaats: 'Arnhem',
    kwalificatie: { heeft_zonnepanelen: false },
    herkomst_url,
  });
  metDakmodule(opslag, id);
  opslag.werkBij(id, { dossier: dossierVan(id) });
  return id;
}

/* ============================================================================
   DE EIGENSCHAP, OVER ALLE SCHAKELS
   ========================================================================== */
describe('geen schakel streept een veld weg dat werkelijk in de opslag staat', () => {
  test('gedragen is per schakel gelijk aan het aantal rapportages dat het veld draagt', async () => {
    await metOpslag(async ({ map, opslag }) => {
      legAan(opslag, {
        herkomst_url: '/netcongestie',
        dossierVan: (id) => dossierMetOverdracht(id, { herkomst_url: '/netcongestie' }),
      });
      legAan(opslag, {
        herkomst_url: '/industrie-vve',
        dossierVan: (id) => dossierMetOverdracht(id, { herkomst_url: '/industrie-vve', overdracht: false }),
      });
      legAan(opslag, {
        herkomst_url: '/laadplein',
        dossierVan: (id) => dossierVerzetZonderOverdracht(id, { herkomst_url: '/laadplein' }),
      });

      const m = await meetKeten({ wortel: map });

      /* DE NOEMER KOMT UIT DE OPSLAG EN NIET UIT DEZE TOETS. Per schakel wordt
         met de EIGEN `lees()` van die schakel geteld hoeveel van de opgeslagen
         rapportages het veld dragen. Dat is dezelfde functie die de meting
         gebruikt; wat hier wordt getoetst is niet WAT zij leest maar of de
         voorwaarde haar uitkomst mag overrulen. */
      const lijst = opslag.lijst({ limiet: 10000 });
      const draagtPerSchakel = SCHAKELS.map(() => 0);
      for (const rij of lijst.rapportages) {
        const meta = opslag.lees(rij.rapport_id);
        if (!meta) continue;
        const rapport = opslag.leesRapport(rij.rapport_id) || null;
        const lead = naarLead({
          rapport_id: meta.rapport_id,
          aanvraag: meta.aanvraag || {},
          contact: null,
          rapport: rapport || { modules: meta.modules || [], titel: meta.titel || null },
          correlatie: null,
        });
        SCHAKELS.forEach((s, i) => {
          const w = s.lees({ meta, lead, rapport });
          if (!(w === null || w === undefined || w === '')) draagtPerSchakel[i] += 1;
        });
      }

      const regels = m.schakels.map((s, i) => `  schakel ${s.nr} (${s.van} -> ${s.naar}): `
        + `gedragen ${s.gedragen}, gebroken ${s.niet_gedragen}, n.v.t. ${s.niet_van_toepassing} `
        + `— het veld staat op ${draagtPerSchakel[i]} van ${lijst.rapportages.length} rapportages`);
      console.log(`AANTALLEN, AFGEDRUKT EN NIET VASTGELEGD:\n${regels.join('\n')}`);

      m.schakels.forEach((s, i) => {
        assert.equal(s.gedragen, draagtPerSchakel[i],
          `Schakel ${s.nr} (${s.van} -> ${s.naar}) meldt ${s.gedragen} gedragen, terwijl ${draagtPerSchakel[i]} `
          + `van de ${lijst.rapportages.length} opgeslagen rapportages het veld \`${s.veld}\` werkelijk dragen. `
          + 'Een voorwaarde VERSCHOONT een ontbrekend veld; zij mag een aanwezig veld niet wegstrepen. '
          + 'Doen: lees in meetKeten() EERST het veld en roep de voorwaarde alleen aan als het '
          + 'ontbreekt. Doe het NIET door de voorwaarde te verwijderen: zonder haar wordt elk nog '
          + 'niet bestaand dossier een breuk.');
      });
    });
  });

  test('een aanwezige overdracht bij een gesprek VOOR offertevoorbereiding telt mee', async () => {
    await metOpslag(async ({ map, opslag }) => {
      legAan(opslag, {
        herkomst_url: '/netcongestie',
        dossierVan: (id) => dossierMetOverdracht(id, { herkomst_url: '/netcongestie' }),
      });
      const m = await meetKeten({ wortel: map });
      const s6 = m.schakels.find((s) => s.veld === 'meta.dossier.offerte_overdracht');
      assert.ok(s6, 'er is geen schakel die meta.dossier.offerte_overdracht leest');
      console.log(`schakel ${s6.nr}: stand "${s6.stand}", gedragen ${s6.gedragen}, n.v.t. ${s6.niet_van_toepassing}`);
      assert.notEqual(s6.stand, SCHAKELSTAND.NIET_GEMETEN,
        'De overdracht ligt in de opslag en draagt herkomst_url, en toch meldt deze schakel dat er '
        + 'geen rapportage is waarop zij van toepassing is. POST /niveaus/:id/offerte verzet het '
        + 'gesprek NIET, dus is BUSINESSCASE_GEREED met een vastgelegde overdracht de NORMALE stand '
        + 'na die route — en niet een uitzondering.');
      assert.ok(s6.gedragen > 0, `schakel ${s6.nr} telt nul gedragen op een opslag met een overdracht`);

      /* DE TWEE GETALLEN DIE ELKAAR TEGENSPRAKEN, nu in één assertie. */
      assert.equal(s6.gedragen, m.acquisitiebron_per_eindpunt.offerte.draagt
        + m.acquisitiebron_per_eindpunt.offerte.valt_uit,
        `Schakel ${s6.nr} telt ${s6.gedragen} vastgelegde overdrachten en de eindpuntmeting telt er `
        + `${m.acquisitiebron_per_eindpunt.offerte.draagt} met herkomst plus `
        + `${m.acquisitiebron_per_eindpunt.offerte.valt_uit} zonder. Dezelfde uitvoer mag niet twee `
        + 'getallen over hetzelfde veld dragen. Doen: beide tellingen moeten hetzelfde veld in '
        + 'dezelfde meta lezen, zonder dat een gesprekstoestand ertussen komt.');
    });
  });

  test('de voorwaarde doet nog WEL haar werk: zij verschoont alleen een ONTBREKEND veld', async () => {
    await metOpslag(async ({ map, opslag }) => {
      /* GEEN overdracht, gesprek VOOR offertevoorbereiding -> n.v.t., geen breuk. */
      legAan(opslag, {
        herkomst_url: '/industrie-vve',
        dossierVan: (id) => dossierMetOverdracht(id, { herkomst_url: '/industrie-vve', overdracht: false }),
      });
      const voor = await meetKeten({ wortel: map });
      const s6voor = voor.schakels.find((s) => s.veld === 'meta.dossier.offerte_overdracht');
      console.log(`zonder overdracht, gesprek BUSINESSCASE_GEREED: gebroken ${s6voor.niet_gedragen}, n.v.t. ${s6voor.niet_van_toepassing}`);
      assert.equal(s6voor.niet_gedragen, 0,
        'Een dossier dat nog niet aan de offerte is, draagt geen overdracht en dat is geen breuk. '
        + 'Staat hier een breuk, dan is de voorwaarde weggehaald in plaats van verplaatst.');
      assert.ok(s6voor.niet_van_toepassing > 0,
        'het ontbreken van een overdracht voor OFFERTE_IN_VOORBEREIDING hoort n.v.t. te zijn');
    });

    await metOpslag(async ({ map, opslag }) => {
      /* GEEN overdracht, gesprek OP offertevoorbereiding -> echte breuk. */
      legAan(opslag, {
        herkomst_url: '/laadplein',
        dossierVan: (id) => dossierVerzetZonderOverdracht(id, { herkomst_url: '/laadplein' }),
      });
      const na = await meetKeten({ wortel: map });
      const s6na = na.schakels.find((s) => s.veld === 'meta.dossier.offerte_overdracht');
      console.log(`zonder overdracht, gesprek OFFERTE_IN_VOORBEREIDING: gebroken ${s6na.niet_gedragen}, n.v.t. ${s6na.niet_van_toepassing}`);
      assert.ok(s6na.niet_gedragen > 0,
        'Een gesprek staat OP offertevoorbereiding en er is geen overdracht vastgelegd: dan is er een '
        + 'offerte in behandeling die aan geen enkele landingspagina toerekenbaar is. Dat MOET een '
        + 'breuk blijven. Verdwijnt die breuk, dan is de meting verzwakt in plaats van verscherpt.');
    });
  });
});
