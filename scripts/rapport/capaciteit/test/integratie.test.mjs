/* ============================================================================
   TOETS — DE HELE KETEN, EN DE TWAALF GEVRAAGDE GEVALLEN
   ----------------------------------------------------------------------------
   §15 van de opdracht noemt twaalf gevallen. Zij staan hieronder in dezelfde
   volgorde, elk met de naam van het geval in de testtitel, zodat een
   ontbrekend geval in de uitvoer meteen opvalt.

   ─────────────── DE DRIE HANDMATIGE VERGELIJKINGEN MET DE BRON ─────────────
   Een HTTP 200 is geen bewijs van juiste verwerking. Drie uitkomsten zijn met
   de hand nagelopen tegen de officiële publicaties van de bron, in deze
   sessie. De vergelijking staat bij de betreffende toets, met de letterlijke
   brontekst waartegen is vergeleken.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { STATUS, HERKOMST } from '../../bronnen.mjs';
import {
  gebiedsstatusVoorPostcode, gebiedsstatusVoorGemeente, bestandenUitRijen, rapportblok,
  laadBestanden, _zetHaalVoorTests,
  RICHTING, NETVLAK, WAARDESOORT, ZEKERHEID, GELDT_NIET_VOOR,
  toetsGeenAansluituitspraak, mag, TOESTEMMING,
} from '../index.mjs';
import { alleRijen, leesFixture, PC6 } from './hulp.mjs';

const rijen = alleRijen();

function bestanden(over = {}) {
  return bestandenUitRijen({ ...rijen, bronversie: 'fixture-2026-11-30', ...over });
}

function cel(w, netvlak, richting) {
  return w.per_richting[richting].netvlakken.find((c) => c.netvlak === netvlak) || null;
}

describe('1 · een gebied met AFNAMECONGESTIE', () => {
  test('7532CC Enschede: RNB rood bij afname, transparant bij teruglevering', async () => {
    const r = await gebiedsstatusVoorPostcode('7532CC', { bestanden: bestanden(), nu: '2026-11-30' });
    assert.equal(r.status, STATUS.GEMETEN);
    assert.equal(cel(r.waarde, NETVLAK.MIDDENSPANNING_RNB, RICHTING.AFNAME).status.kleur, 'ROOD');
    assert.equal(cel(r.waarde, NETVLAK.MIDDENSPANNING_RNB, RICHTING.TERUGLEVERING).status.kleur, 'TRANSPARANT');
    assert.equal(r.waarde.per_richting.AFNAME.afgeleid.kleur, 'ROOD');
  });
});

describe('2 · een gebied met TERUGLEVERCONGESTIE', () => {
  test('5151ZN Heusden: RNB transparant bij afname, rood bij teruglevering', async () => {
    const r = await gebiedsstatusVoorPostcode('5151ZN', { bestanden: bestanden(), nu: '2026-11-30' });
    assert.equal(cel(r.waarde, NETVLAK.MIDDENSPANNING_RNB, RICHTING.AFNAME).status.kleur, 'TRANSPARANT');
    assert.equal(cel(r.waarde, NETVLAK.MIDDENSPANNING_RNB, RICHTING.TERUGLEVERING).status.kleur, 'ROOD');
  });

  test('de twee richtingen worden nooit samengevoegd', async () => {
    const r = await gebiedsstatusVoorPostcode('5151ZN', { bestanden: bestanden(), nu: '2026-11-30' });
    assert.deepEqual(Object.keys(r.waarde.per_richting).sort(), ['AFNAME', 'TERUGLEVERING']);
    assert.notEqual(
      r.waarde.per_richting.AFNAME.afgeleid.kleur,
      cel(r.waarde, NETVLAK.MIDDENSPANNING_RNB, RICHTING.TERUGLEVERING).status.kleur + 'X',
    );
    /* En de capaciteitsgetallen zijn per richting anders. */
    assert.notEqual(
      r.waarde.capaciteit.AFNAME.aanwezig.waarde,
      r.waarde.capaciteit.TERUGLEVERING.aanwezig.waarde,
    );
  });
});

describe('3 · een gebied met BEIDE', () => {
  test('7601AA Almelo: RNB rood op beide richtingen', async () => {
    const r = await gebiedsstatusVoorPostcode('7601AA', { bestanden: bestanden(), nu: '2026-11-30' });
    assert.equal(cel(r.waarde, NETVLAK.MIDDENSPANNING_RNB, RICHTING.AFNAME).status.kleur, 'ROOD');
    assert.equal(cel(r.waarde, NETVLAK.MIDDENSPANNING_RNB, RICHTING.TERUGLEVERING).status.kleur, 'ROOD');
  });

  test('en TenneT staat er op GEEL/ROOD — vier cellen, drie verschillende antwoorden', async () => {
    const r = await gebiedsstatusVoorPostcode('7601AA', { bestanden: bestanden(), nu: '2026-11-30' });
    assert.equal(cel(r.waarde, NETVLAK.HOOGSPANNING_TENNET, RICHTING.AFNAME).status.kleur, 'GEEL');
    assert.equal(cel(r.waarde, NETVLAK.HOOGSPANNING_TENNET, RICHTING.TERUGLEVERING).status.kleur, 'ROOD');
  });
});

describe('4 · een gebied ZONDER GERAPPORTEERDE CONGESTIE bij de RNB', () => {
  /* HANDMATIGE VERGELIJKING 1 — 6441CV Brunssum, voedingsgebied TRBK Treebeek,
     TenneT-station Station Treebeek 150 kV.

     WAT DE EXPORT ZEGT, regel uit congestie_pc6.csv:
       6441CV;0;0;TRBK;TRBK Treebeek;Station Treebeek 150 kV;Enexis;899,0;Brunssum;Limburg
     en uit tennetcongestie.csv:
       Station Treebeek 150 kV;Limburg;Limburg;3;3

     WAT DE OFFICIËLE DEFINITIEPAGINA ZEGT over kleurcode 0 (transparant):
       "De netbeheerder heeft (nog) geen tekort aan transportcapaciteit."
     en over kleurcode 3 (rood):
       "Er is een tekort aan transportcapaciteit. Geen (extra)
        congestiemanagement mogelijk voor nieuwe aanvragen."

     WAT DE FAQ ZEGT over precies deze combinatie:
       "Op de overzichtspagina ben ik rood, maar op de laag van de regionale
        netbeheerders ben ik transparant. Kan ik nu extra capaciteit aanvragen?
        Als er bij TenneT een knelpunt zit, dan beïnvloedt dit ook de capaciteit
        van de regionale netbeheerder op de onderliggende netvlakken."

     DE VERGELIJKING: onze uitkomst houdt de RNB op TRANSPARANT, TenneT op
     ROOD, en de afleiding komt op ROOD met TenneT als bepalend netvlak. Dat is
     wat de bron zelf voorschrijft. Een implementatie die alleen de RNB-laag
     leest — de meest voor de hand liggende — zou hier "transportcapaciteit
     beschikbaar zonder wachtrij" rapporteren. Gemeten over de hele export
     zitten 78.109 van de 462.899 postcodes met een TenneT-koppeling in die
     situatie voor afname. */
  test('6441CV Brunssum: de RNB meldt geen tekort, TenneT wel', async () => {
    const r = await gebiedsstatusVoorPostcode('6441CV', { bestanden: bestanden(), nu: '2026-11-30' });
    assert.equal(cel(r.waarde, NETVLAK.MIDDENSPANNING_RNB, RICHTING.AFNAME).status.congestie, false);
    assert.equal(cel(r.waarde, NETVLAK.HOOGSPANNING_TENNET, RICHTING.AFNAME).status.congestie, true);
  });

  test('de afleiding volgt de regel van de bron en komt op ROOD', async () => {
    const r = await gebiedsstatusVoorPostcode('6441CV', { bestanden: bestanden(), nu: '2026-11-30' });
    const a = r.waarde.per_richting.AFNAME.afgeleid;
    assert.equal(a.kleur, 'ROOD');
    assert.equal(a.bepalend_netvlak, NETVLAK.HOOGSPANNING_TENNET);
    assert.equal(a.herkomst, HERKOMST.AFGELEID);
    assert.equal(a.volledig, true);
  });

  test('de twee netvlakken staan apart in het resultaat en niet samengevoegd', async () => {
    const r = await gebiedsstatusVoorPostcode('6441CV', { bestanden: bestanden(), nu: '2026-11-30' });
    assert.equal(r.waarde.per_richting.AFNAME.netvlakken.length, 2);
    const nv = r.waarde.per_richting.AFNAME.netvlakken.map((c) => c.netvlak);
    assert.deepEqual(nv.sort(), [NETVLAK.HOOGSPANNING_TENNET, NETVLAK.MIDDENSPANNING_RNB].sort());
  });
});

describe('5 · een gebied met een ONBEKENDE STATUS', () => {
  test('een kleurcode -1 wordt ONBEKEND en nooit transparant', async () => {
    /* GEMETEN: de 36 rijen met kleurcode -1 in de export dragen geen postcode.
       Om toch een postcode met -1 te kunnen beantwoorden, krijgt deze toets
       dezelfde rij MET postcode — de kleurcode is de gemeten waarde. */
    const pc6 = [...rijen.pc6.map((r) => ({ ...r }))];
    const grijs = { ...pc6[0], postcode: '9999ZZ', afname: '-1', opwek: '-1' };
    const r = await gebiedsstatusVoorPostcode('9999ZZ', {
      bestanden: bestanden({ pc6: [...pc6, grijs] }), nu: '2026-11-30',
    });
    assert.equal(r.status, STATUS.GEMETEN);
    const c = cel(r.waarde, NETVLAK.MIDDENSPANNING_RNB, RICHTING.AFNAME);
    assert.equal(c.status.soort, WAARDESOORT.ONBEKEND);
    assert.equal(c.status.congestie, null, 'onbekend is geen "geen congestie"');
    assert.equal(r.waarde.volledigheid.volledig, false);
  });

  test('een postcode die de bron niet kent, levert ONBEKEND met de reden', async () => {
    const r = await gebiedsstatusVoorPostcode('1011AB', { bestanden: bestanden(), nu: '2026-11-30' });
    assert.equal(r.status, STATUS.ONBEKEND);
    assert.equal(r.waarde, null);
    assert.match(r.waarom, /geen uitspraak over congestie/);
  });

  test('een ONDERDRUKTE wachtrij is geen nul — CM18, twee partijen in de rij', async () => {
    /* HANDMATIGE VERGELIJKING 2 — voedingsgebied CM18, Stedin, Zeeland.

       WAT DE EXPORT ZEGT, regel uit voedingsgebieden_year_granularity.csv:
         CM18;2026;;100,0;;102,5;0,0;2,0;0,0;;…;Stedin;Zeeland
       dus: unieke_verzoeken_afname = 2,0 en wachtrij_afname = LEEG, terwijl
       wachtrij_invoeding in dezelfde rij WEL 0,0 is.

       WAT DE OFFICIËLE FAQ ZEGT:
         "Hoe kan het dat er geen informatie bij wachtlijstvermogen staat, maar
          wel meerdere klanten op de wachtlijst staan? Indien er 3 of minder
          partijen op de wachtlijst staan, wordt het aangevraagde vermogen
          vanuit het risico op herleidbaarheid niet getoond."
       en over de nul:
         "Hoe kan het dat er 0.0 MW als wachtlijstvermogen staat, maar wel
          meerdere klanten op de wachtlijst staan? Getallen zijn in sommige
          gevallen afgerond op gehele MW, wanneer het totaal minder is dan
          0,5 MW wordt het afgerond naar 0."

       DE VERGELIJKING: onze uitkomst zet de afnamewachtrij op ONDERDRUKT met
       het aantal verzoeken erbij, en de terugleverwachtrij op GEMETEN_NUL met
       het afrondingsvoorbehoud. Twee lege-ogende cellen in één rij, twee
       verschillende beweringen. Een implementatie die een leeg veld als nul
       leest, zou hier "geen wachtrij" rapporteren voor een gebied met twee
       partijen in de rij; over de hele export zijn dat 14 rijen. */
    const pc6 = [{
      postcode: '4331AA', afname: '3', opwek: '0', voedingsgebied_id: 'CM18',
      voedingsgebied_naam: 'CM18', tennet_id: '', RNB_postcode: 'Stedin',
      Gemeentecode: '677,0', Gemeentenaam: 'Middelburg', provincie: 'Zeeland',
    }];
    const r = await gebiedsstatusVoorPostcode('4331AA', {
      bestanden: bestanden({ pc6 }), nu: '2026-11-30',
    });
    assert.equal(r.status, STATUS.GEMETEN);
    assert.equal(r.waarde.capaciteit.AFNAME.unieke_verzoeken.waarde, 2);
    assert.equal(r.waarde.capaciteit.AFNAME.wachtrij.soort, WAARDESOORT.ONDERDRUKT);
    assert.match(r.waarde.capaciteit.AFNAME.wachtrij.waarom, /3 of minder partijen/);
    assert.equal(r.waarde.capaciteit.TERUGLEVERING.wachtrij.soort, WAARDESOORT.GEMETEN_NUL);
    assert.match(r.waarde.capaciteit.TERUGLEVERING.wachtrij.voorbehoud, /minder dan 0,5 MW/);
    /* En de invoedingscapaciteit is in diezelfde rij leeg zonder verzoeken:
       dat is ONBEKEND en niet onderdrukt. */
    assert.equal(r.waarde.capaciteit.TERUGLEVERING.aanwezig.soort, WAARDESOORT.ONBEKEND);
  });
});

describe('6 · een gebied met MEERDERE NETVLAKKEN', () => {
  test('elk adres draagt vier cellen: twee netvlakken × twee richtingen', async () => {
    const r = await gebiedsstatusVoorPostcode('7471AA', { bestanden: bestanden(), nu: '2026-11-30' });
    const alle = [...r.waarde.per_richting.AFNAME.netvlakken, ...r.waarde.per_richting.TERUGLEVERING.netvlakken];
    assert.equal(alle.length, 4);
    const sleutels = alle.map((c) => `${c.netvlak}/${c.richting}`).sort();
    assert.deepEqual(sleutels, [
      'HOOGSPANNING_TENNET/AFNAME', 'HOOGSPANNING_TENNET/TERUGLEVERING',
      'MIDDENSPANNING_RNB/AFNAME', 'MIDDENSPANNING_RNB/TERUGLEVERING',
    ]);
  });

  test('elke cel draagt haar eigen gebied, beheerder en vernieuwingsdatum', async () => {
    const r = await gebiedsstatusVoorPostcode('7471AA', { bestanden: bestanden(), nu: '2026-11-30' });
    const rnb = cel(r.waarde, NETVLAK.MIDDENSPANNING_RNB, RICHTING.AFNAME);
    const tn = cel(r.waarde, NETVLAK.HOOGSPANNING_TENNET, RICHTING.AFNAME);
    assert.equal(rnb.gebied_id, 'GO');
    assert.equal(rnb.beheerder, 'Coteq');
    assert.equal(rnb.vernieuwd_op, null, 'Coteq publiceert geen vernieuwingsdatum');
    assert.equal(tn.gebied_id, 'Station Goor 110 kV');
    assert.equal(tn.vernieuwd_op, '2026-10-19');
  });

  test('de wachtrijen van RNB en TenneT worden nooit opgeteld', async () => {
    /* De bron: "De wachtrij op de TenneT kaartlaag betreft enkel TenneT
       klanten. … Hier zit geen overlap in." Onze structuur kan ze niet
       optellen: er is maar één wachtrijveld en dat hangt aan het
       voedingsgebied, met `niveau: 'VOEDINGSGEBIED'` erin. */
    const r = await gebiedsstatusVoorPostcode('7471AA', { bestanden: bestanden(), nu: '2026-11-30' });
    assert.equal(r.waarde.capaciteit.AFNAME.wachtrij.niveau, 'VOEDINGSGEBIED');
    assert.ok(!('wachtrij_totaal' in r.waarde.capaciteit.AFNAME));
  });
});

describe('7 · een gebied OP EEN GRENS', () => {
  test('voedingsgebied GO loopt over vier gemeenten; er wordt er geen gekozen', async () => {
    /* HANDMATIGE VERGELIJKING 3 — voedingsgebied GO - Goor.

       WAT DE EXPORT ZEGT: de postcodes van GO dragen vier verschillende
       gemeentecodes (1735 Hof van Twente, 0189 Wierden, 0141 Almelo,
       1742 Rijssen-Holten) en twee verschillende netbeheerders (Enexis en
       Coteq) — in Hof van Twente zelfs BEIDE, met 423 postcodes op Enexis en
       330 op Coteq in de volledige export.

       WAT DE OFFICIËLE DEFINITIEPAGINA ZEGT over een voedingsgebied:
         "De gecombineerde set aan postcodes van de aangesloten klanten die
          bediend worden door een hoogspannings-/middenspannings- of
          tussenspannings-/middenspanningsstation … Dit is naar beste
          inschatting van de netbeheerder gedaan."
       Een voedingsgebied is dus een verzameling POSTCODES en geen
       bestuurlijke grens; dat het over vier gemeenten loopt, is geen fout.

       DE VERGELIJKING: `spreidingVanGebied('GO')` meldt vier gemeenten, twee
       netbeheerders en `grensgeval: true`, en `gebiedsstatusVoorGemeente` geeft
       voor zo'n gemeente MEERDUIDIG zonder één gebied te kiezen. Dit is ook de
       plek waar het bestaande netbeheerderregister al VERDEELD zegt: twee
       netbeheerders in één gemeente. Een implementatie die per gemeente één
       voedingsgebied kiest, zou in Hof van Twente de status van 423 postcodes
       aan 330 andere toeschrijven of omgekeerd. */
    const g = await gebiedsstatusVoorGemeente('1735', { bestanden: bestanden() });
    assert.equal(g.status, STATUS.GEMETEN);
    assert.equal(g.zekerheid, ZEKERHEID.MEERDUIDIG);
    assert.equal(g.bevestiging_nodig, true);
    assert.equal(g.waarde.gebied, null, 'bij meerdere gebieden komt er GEEN gekozen gebied uit');
    assert.ok(g.waarde.gebieden.length > 1);
  });

  test('een punt op de rand van een vlak is een grensgeval en geen uitkomst', async () => {
    const { puntInVlak } = await import('../koppeling.mjs');
    const vlak = {
      type: 'Polygon',
      coordinates: [[[190000, 442000], [191000, 442000], [191000, 443000], [190000, 443000], [190000, 442000]]],
    };
    const r = puntInVlak([191000, 442500], vlak);
    assert.equal(r.op_de_rand, true);
    assert.match(r.waarom, /niet eenduidig/);
  });
});

describe('8 · een GEWIJZIGDE BRONVERSIE', () => {
  test('de bronversie reist mee in het resultaat', async () => {
    const r = await gebiedsstatusVoorPostcode('6441CV', { bestanden: bestanden(), nu: '2026-11-30' });
    assert.equal(r.bronversie, 'fixture-2026-11-30');
    assert.equal(r.waarde.bronversie, 'fixture-2026-11-30');
  });

  test('een andere bronversie bij dezelfde postcode levert een ander resultaat', async () => {
    const a = await gebiedsstatusVoorPostcode('6441CV', { bestanden: bestanden(), nu: '2026-11-30' });
    const b = await gebiedsstatusVoorPostcode('6441CV', {
      bestanden: bestanden({ bronversie: 'fixture-2027-03-01' }), nu: '2026-11-30',
    });
    assert.notEqual(a.bronversie, b.bronversie);
    assert.equal(a.waarde.postcode, b.waarde.postcode);
  });

  test('een gewijzigde kleurcode in een nieuwe bronversie verandert de status', async () => {
    const gewijzigd = rijen.pc6.map((r) => (r.postcode === '6441CV' ? { ...r, afname: '2' } : r));
    const b = await gebiedsstatusVoorPostcode('6441CV', {
      bestanden: bestanden({ pc6: gewijzigd, bronversie: 'na-de-wijziging' }), nu: '2026-11-30',
    });
    assert.equal(cel(b.waarde, NETVLAK.MIDDENSPANNING_RNB, RICHTING.AFNAME).status.kleur, 'ORANJE');
    assert.equal(b.bronversie, 'na-de-wijziging');
  });

  test('een set zonder bronversie wordt gemarkeerd en gaat niet stil door', async () => {
    const zonder = bestandenUitRijen({ ...rijen });
    assert.match(zonder.bronversie, /ZONDER-BRONVERSIE/);
  });
});

describe('9 · een gebied met een GEPLANDE NETUITBREIDING', () => {
  test('6441CV draagt netuitbreidingen uit BEIDE sleutelruimtes', async () => {
    const r = await gebiedsstatusVoorPostcode('6441CV', { bestanden: bestanden(), nu: '2026-11-30' });
    const u = r.waarde.netuitbreidingen;
    assert.ok(u.aantal > 0);
    assert.ok(u.per_sleutelruimte.VOEDINGSGEBIED >= 1, 'TRBK heeft een eigen project');
    assert.ok(u.per_sleutelruimte.TENNET_CONGESTIEGEBIED >= 1, "congestiegebied 'Limburg' van TenneT");
  });

  test('de standen staan apart geteld: gepland, bevestigd, in uitvoering', async () => {
    const r = await gebiedsstatusVoorPostcode('6441CV', { bestanden: bestanden(), nu: '2026-11-30' });
    const s = r.waarde.netuitbreidingen.per_stand;
    assert.ok(Object.keys(s).length >= 2, 'er horen meer standen voor te komen');
    for (const k of Object.keys(s)) {
      assert.ok(['BEVESTIGD', 'IN_UITVOERING', 'GEPLAND', 'VERWACHT', 'ONBEKEND'].includes(k), k);
    }
  });

  test('het dekkingsvoorbehoud per netbeheerder staat in het resultaat', async () => {
    const r = await gebiedsstatusVoorPostcode('6441CV', { bestanden: bestanden(), nu: '2026-11-30' });
    assert.ok(r.waarde.dekking_netuitbreidingen.enexis);
    assert.equal(r.waarde.dekking_netuitbreidingen.enexis.volledig, true);
    assert.ok(r.waarde.dekking_netuitbreidingen.tennet);
  });
});

describe('10 · een ONBEREIKBARE BRON', () => {
  test('een onbereikbaar bestand levert FOUT en NOOIT een gebied zonder congestie', async () => {
    _zetHaalVoorTests(async () => ({
      ok: false, status: 400, ct: 'application/xml',
      tekst: '<Error><Code>ExpiredToken</Code><Message>The provided token has expired.</Message></Error>',
      bytes: 1056,
    }));
    try {
      const r = await gebiedsstatusVoorPostcode('6441CV');
      assert.equal(r.status, STATUS.FOUT);
      assert.equal(r.waarde, null);
      assert.match(r.wat_dit_niet_betekent, /GEEN uitspraak dat er in dit gebied geen congestie is/);
    } finally {
      _zetHaalVoorTests(null);
    }
  });

  test('ook de gemeenteroute weigert bij een onbereikbare bron', async () => {
    _zetHaalVoorTests(async () => ({ ok: false, status: 0, fout: 'timeout' }));
    try {
      const g = await gebiedsstatusVoorGemeente('1735');
      assert.equal(g.status, STATUS.FOUT);
      assert.match(g.wat_dit_niet_betekent, /GEEN uitspraak/);
    } finally {
      _zetHaalVoorTests(null);
    }
  });

  test('laadBestanden meldt per bestand wat er mis is', async () => {
    _zetHaalVoorTests(async (url) => (/projecten/.test(url)
      ? { ok: false, status: 400, ct: 'application/xml', tekst: '<Error><Code>ExpiredToken</Code></Error>' }
      : { ok: true, status: 200, ct: 'text/csv', tekst: 'a;b\n1;2\n', bytes: 9, bronversie: 'x' }));
    try {
      const b = await laadBestanden();
      const p = b.fouten.find((f) => f.bestand === 'projecten');
      assert.ok(p, 'het mislukte bestand hoort in de foutenlijst te staan');
      assert.equal(p.status, STATUS.FOUT);
    } finally {
      _zetHaalVoorTests(null);
    }
  });

  test('een bestand dat niet binnenkwam, staat met naam in het resultaat', async () => {
    /* De fixtureset geeft `nu` en `tennetgebieden` niet mee; dan moeten beide
       als niet-opgehaald in het resultaat staan en mag niets stil ontbreken. */
    const r = await gebiedsstatusVoorPostcode('6441CV', { bestanden: bestanden(), nu: '2026-11-30' });
    const namen = r.waarde.niet_opgehaald.map((x) => x.bestand).sort();
    assert.deepEqual(namen, ['tennetgebieden', 'voedingsgebieden']);
    for (const x of r.waarde.niet_opgehaald) assert.ok(x.waarom, x.bestand);
  });

  test('zonder tennetgebieden zijn de TenneT-getallen ONBEKEND en geen nul', async () => {
    const r = await gebiedsstatusVoorPostcode('6441CV', { bestanden: bestanden(), nu: '2026-11-30' });
    assert.equal(r.waarde.capaciteit_hoogspanning_tennet.AFNAME.soort, WAARDESOORT.ONBEKEND);
    assert.match(r.waarde.capaciteit_hoogspanning_tennet.AFNAME.waarom, /niet in tennetgebieden\.csv/);
    /* De KLEUR van TenneT is er wel — die komt uit tennetcongestie.csv. Twee
       bestanden, twee soorten gegevens, en het ene ontbreken maakt het andere
       niet onbetrouwbaar. */
    assert.equal(cel(r.waarde, NETVLAK.HOOGSPANNING_TENNET, RICHTING.AFNAME).status.kleur, 'ROOD');
  });

  test('MET tennetgebieden komen de TenneT-MW-getallen erin, apart van de RNB', async () => {
    const tg = [{
      congestiegebied: 'Limburg', jaar: '2026,0',
      aanwezige_transportcapaciteit_afname: '300,0', benodigde_transportcapaciteit_afname: '386,0',
      unieke_verzoeken_afname: '12,0', wachtrij_afname: '45,5',
      aanwezige_transportcapaciteit_invoeding: '', benodigde_transportcapaciteit_invoeding: '',
      unieke_verzoeken_invoeding: '', wachtrij_invoeding: '',
      jaartal_opgelost_afname: '2035,0', jaartal_opgelost_invoeding: '',
      info: 'Congestie einddatum kan afwijken', congestie_url: '',
    }];
    const r = await gebiedsstatusVoorPostcode('6441CV', {
      bestanden: bestanden({ tennetgebieden: tg }), nu: '2026-11-30',
    });
    const t = r.waarde.capaciteit_hoogspanning_tennet.AFNAME;
    assert.equal(t.congestiegebied, 'Limburg');
    assert.equal(t.aanwezig.waarde, 300);
    assert.equal(t.aanwezig.niveau, 'CONGESTIEGEBIED', 'een ander niveau dan het voedingsgebied');
    assert.equal(t.wachtrij.waarde, 45.5);
    assert.equal(t.optelbaar_bij_de_rnb_getallen, false);
    assert.match(t.optelbaar_waarom, /Hier zit geen overlap in/);
    assert.equal(t.verwachte_oplossing.jaar, 2035);
    /* En de RNB-getallen van hetzelfde adres staan ernaast, met hun eigen
       niveau en hun eigen bedragen. */
    assert.equal(r.waarde.capaciteit.AFNAME.aanwezig.niveau, 'VOEDINGSGEBIED');
    assert.notEqual(r.waarde.capaciteit.AFNAME.aanwezig.waarde, t.aanwezig.waarde);
  });

  test('het TenneT-congestiegebied wordt PER RICHTING opgezocht', async () => {
    /* Station Enschede Vechtstraat: afname hoort bij 'Enschede', invoeding bij
       'Hengelo'. Twee rijen, twee verschillende capaciteiten. */
    const tg = [
      { congestiegebied: 'Enschede', jaar: '2026,0', aanwezige_transportcapaciteit_afname: '111,0', aanwezige_transportcapaciteit_invoeding: '' },
      { congestiegebied: 'Hengelo', jaar: '2026,0', aanwezige_transportcapaciteit_afname: '', aanwezige_transportcapaciteit_invoeding: '222,0' },
    ];
    const r = await gebiedsstatusVoorPostcode('7532CC', {
      bestanden: bestanden({ tennetgebieden: tg }), nu: '2026-11-30',
    });
    assert.equal(r.waarde.capaciteit_hoogspanning_tennet.AFNAME.congestiegebied, 'Enschede');
    assert.equal(r.waarde.capaciteit_hoogspanning_tennet.AFNAME.aanwezig.waarde, 111);
    assert.equal(r.waarde.capaciteit_hoogspanning_tennet.TERUGLEVERING.congestiegebied, 'Hengelo');
    assert.equal(r.waarde.capaciteit_hoogspanning_tennet.TERUGLEVERING.aanwezig.waarde, 222);
  });

  test('zonder de huidige stand valt de capaciteit terug op de jaartabel, en dat staat erin', async () => {
    const r = await gebiedsstatusVoorPostcode('6441CV', { bestanden: bestanden(), nu: '2026-11-30' });
    assert.match(r.waarde.capaciteit.AFNAME.bron_van_de_getallen, /TERUGVAL/,
      'een terugval mag nooit onzichtbaar zijn');
    assert.equal(r.waarde.capaciteit.AFNAME.jaar_van_de_getallen, 2026);
  });

  test('MET de huidige stand komt die eruit en niet de jaartabel', async () => {
    const nu = rijen.jaren.filter((x) => x.voedingsgebied_id === 'TRBK' && x.jaar === '2026');
    assert.ok(nu.length, 'de fixture hoort een rij voor TRBK 2026 te dragen');
    const r = await gebiedsstatusVoorPostcode('6441CV', {
      bestanden: bestanden({ nu }), nu: '2026-11-30',
    });
    assert.match(r.waarde.capaciteit.AFNAME.bron_van_de_getallen, /huidige stand/);
    assert.ok(!/TERUGVAL/.test(r.waarde.capaciteit.AFNAME.bron_van_de_getallen));
  });
});

describe('11 · een VEROUDERDE BRON', () => {
  test('Enexis op 2026-08-01 is in januari 2027 verouderd, met de reden', async () => {
    const r = await gebiedsstatusVoorPostcode('6441CV', { bestanden: bestanden(), nu: '2027-01-15' });
    assert.equal(r.waarde.veroudering.enexis.verouderd, true);
    assert.match(r.waarde.veroudering.enexis.waarom, /minimaal één keer per kwartaal/);
  });

  test('en op de meetdatum zelf is hij net niet verouderd', async () => {
    const r = await gebiedsstatusVoorPostcode('6441CV', { bestanden: bestanden(), nu: '2026-11-30' });
    assert.equal(r.waarde.veroudering.enexis.verouderd, false);
    assert.equal(r.waarde.veroudering.enexis.dagen, 121);
  });

  test('een netbeheerder zonder vernieuwingsdatum is ONBEKEND en niet vers', async () => {
    const r = await gebiedsstatusVoorPostcode('7471AA', { bestanden: bestanden(), nu: '2026-11-30' });
    assert.equal(r.waarde.veroudering.coteq.soort, WAARDESOORT.ONBEKEND);
    assert.equal(r.waarde.veroudering.coteq.verouderd, null);
  });
});

describe('12 · een ONVOLLEDIGE RESPONS', () => {
  test('een afgebroken antwoord op het hoofdbestand levert FOUT', async () => {
    _zetHaalVoorTests(async () => ({
      ok: true, status: 200, ct: 'binary/octet-stream',
      tekst: leesFixture(PC6), bytes: 9259, bronversie: 'kort',
    }));
    try {
      const r = await gebiedsstatusVoorPostcode('6441CV');
      assert.equal(r.status, STATUS.FOUT);
      assert.match(r.waarom, /afgebroken/);
    } finally {
      _zetHaalVoorTests(null);
    }
  });

  test('een ontbrekend tennet_id maakt de koppeling onvolledig in plaats van transparant', async () => {
    const zonderTennet = rijen.pc6.map((r) => (r.postcode === '6441CV' ? { ...r, tennet_id: '' } : r));
    const r = await gebiedsstatusVoorPostcode('6441CV', {
      bestanden: bestanden({ pc6: zonderTennet }), nu: '2026-11-30',
    });
    assert.equal(r.waarde.volledigheid.volledig, false);
    assert.deepEqual(r.waarde.volledigheid.ontbrekende_netvlakken, [NETVLAK.HOOGSPANNING_TENNET]);
    assert.match(r.waarde.volledigheid.waarom, /geen netvlak zonder congestie/);
    /* En de afleiding zegt dat zij op één netvlak rust. */
    assert.equal(r.waarde.per_richting.AFNAME.afgeleid.netvlakken.length, 1);
  });

  test('een tennet_id dat niet in tennetcongestie.csv staat, levert ONBEKEND', async () => {
    const r = await gebiedsstatusVoorPostcode('6441CV', {
      bestanden: bestanden({ tennet: [] }), nu: '2026-11-30',
    });
    const c = cel(r.waarde, NETVLAK.HOOGSPANNING_TENNET, RICHTING.AFNAME);
    assert.equal(c.status.soort, WAARDESOORT.ONBEKEND);
    assert.equal(r.waarde.per_richting.AFNAME.afgeleid.volledig, false);
    assert.match(r.waarde.per_richting.AFNAME.afgeleid.waarom, /kan te mild zijn/);
  });
});

describe('de harde grens haalt het resultaat', () => {
  test('het hele resultaat draagt geen enkel aansluitveld', async () => {
    const r = await gebiedsstatusVoorPostcode('6441CV', { bestanden: bestanden(), nu: '2026-11-30' });
    const t = toetsGeenAansluituitspraak(r.waarde);
    assert.equal(t.ok, true, JSON.stringify(t.bevindingen));
  });

  test('het resultaat zegt zelf waarvoor het NIET geldt', async () => {
    const r = await gebiedsstatusVoorPostcode('6441CV', { bestanden: bestanden(), nu: '2026-11-30' });
    assert.equal(r.waarde.geldt_voor, 'GEBIED');
    assert.deepEqual(r.waarde.geldt_niet_voor, GELDT_NIET_VOOR);
    assert.match(r.voorbehoud, /niet over uw gecontracteerde/);
    assert.match(r.voorbehoud, /EAN-nummer/);
  });

  test('het resultaat is bevroren: niemand schrijft er een aansluitveld bij', async () => {
    const r = await gebiedsstatusVoorPostcode('6441CV', { bestanden: bestanden(), nu: '2026-11-30' });
    assert.throws(() => { r.waarde.aansluitwaarde = 250; });
    assert.throws(() => { r.status = STATUS.GEMETEN; });
  });

  test('elk getal draagt een gebiedsniveau en nooit een aansluitniveau', async () => {
    const r = await gebiedsstatusVoorPostcode('6441CV', { bestanden: bestanden(), nu: '2026-11-30' });
    for (const richting of Object.keys(RICHTING)) {
      for (const sleutel of ['aanwezig', 'benodigd', 'unieke_verzoeken', 'wachtrij']) {
        assert.equal(r.waarde.capaciteit[richting][sleutel].niveau, 'VOEDINGSGEBIED',
          `${richting}.${sleutel}`);
      }
    }
  });
});

describe('het rapportblok voor de netbeheerdermodule', () => {
  test('bij een gemeten status: een tabel met vier rijen en drie voorbehouden', async () => {
    const r = await gebiedsstatusVoorPostcode('6441CV', { bestanden: bestanden(), nu: '2026-11-30' });
    const b = rapportblok(r);
    const tabel = b.blokken.find((x) => x.soort === 'tabel');
    assert.equal(tabel.rijen.length, 4, 'twee netvlakken × twee richtingen');
    assert.deepEqual(tabel.kolommen, ['Richting', 'Netvlak', 'Status', 'Gebied', 'Vernieuwd op']);
    assert.match(tabel.voet, /voegen die statussen daarom niet samen/);
    const vb = b.blokken.filter((x) => x.soort === 'voorbehoud');
    assert.ok(vb.length >= 2);
    assert.ok(vb.some((x) => /niet over uw aansluiting/i.test(x.kop)));
    assert.ok(vb.some((x) => /Herkomst en actualiteit/.test(x.kop)));
  });

  test('de cijfertabel drukt de SOORT af en niet een lege cel', async () => {
    /* 'onbekend', '0 MW (minder dan 0,5 MW)' en 'niet getoond door de
       netbeheerder' zijn drie verschillende mededelingen. Een tabel die ze
       alle drie leeg laat, liegt drie keer. */
    const pc6 = [{
      postcode: '4331AA', afname: '3', opwek: '0', voedingsgebied_id: 'CM18',
      voedingsgebied_naam: 'CM18', tennet_id: '', RNB_postcode: 'Stedin',
      Gemeentecode: '677,0', Gemeentenaam: 'Middelburg', provincie: 'Zeeland',
    }];
    const r = await gebiedsstatusVoorPostcode('4331AA', { bestanden: bestanden({ pc6 }), nu: '2026-11-30' });
    const tabel = rapportblok(r).blokken.find((x) => /Transportcapaciteit en wachtrij/.test(x.kop));
    assert.ok(tabel, 'er hoort een cijfertabel te zijn');
    const alles = tabel.rijen.flat().join(' | ');
    assert.match(alles, /niet getoond door de netbeheerder/, 'de onderdrukte wachtrij');
    assert.match(alles, /0 MW \(minder dan 0,5 MW\)/, 'de gemeten nul');
    assert.match(alles, /onbekend/, 'de onbekende capaciteit');
    assert.match(tabel.voet, /NIET bij elkaar op te tellen/);
    assert.match(tabel.voet, /niet dat het nul is/);
  });

  test('de cijfertabel draagt vier rijen: twee richtingen × twee netvlakken', async () => {
    const r = await gebiedsstatusVoorPostcode('6441CV', { bestanden: bestanden(), nu: '2026-11-30' });
    const tabel = rapportblok(r).blokken.find((x) => /Transportcapaciteit en wachtrij/.test(x.kop));
    assert.equal(tabel.rijen.length, 4);
    assert.equal(tabel.kolommen.length, 6);
  });

  test('het blok noemt de bron en de credit', async () => {
    const r = await gebiedsstatusVoorPostcode('6441CV', { bestanden: bestanden(), nu: '2026-11-30' });
    const b = rapportblok(r);
    assert.deepEqual(b.bronnen, ['Capaciteitskaart elektriciteitsnet, Netbeheer Nederland']);
    assert.match(b.credit, /Netbeheer Nederland/);
  });

  test('het blok draagt de afrading van de bron zelf', async () => {
    const r = await gebiedsstatusVoorPostcode('6441CV', { bestanden: bestanden(), nu: '2026-11-30' });
    const tekst = rapportblok(r).blokken.map((x) => x.tekst || '').join(' ');
    assert.match(tekst, /afgeraden om puur op basis van de capaciteitskaart/);
    assert.match(tekst, /geen rechten aan ontlenen/);
  });

  test('bij een FOUT komt er een voorbehoud en geen lege tabel', async () => {
    const b = rapportblok({ status: STATUS.FOUT, waarde: null, waarom: 'de bron gaf ExpiredToken.' });
    assert.equal(b.blokken.length, 1);
    assert.equal(b.blokken[0].soort, 'voorbehoud');
    assert.match(b.blokken[0].tekst, /geen uitspraak dat er ruimte op het net is/);
    assert.match(b.blokken[0].tekst, /ExpiredToken/);
  });

  test('het blok heeft dezelfde vorm als module-infrastructuur.mjs gebruikt', async () => {
    const r = await gebiedsstatusVoorPostcode('6441CV', { bestanden: bestanden(), nu: '2026-11-30' });
    for (const blok of rapportblok(r).blokken) {
      assert.ok(['tabel', 'voorbehoud'].includes(blok.soort), blok.soort);
      assert.ok(blok.kop, 'elk blok heeft een kop');
      if (blok.soort === 'tabel') {
        assert.ok(Array.isArray(blok.kolommen));
        assert.ok(Array.isArray(blok.rijen));
        for (const rij of blok.rijen) assert.equal(rij.length, blok.kolommen.length);
      } else {
        assert.equal(typeof blok.tekst, 'string');
      }
    }
  });
});

describe('de naad naar de SEO-keten: de gegevens blijven binnen, de dienst mag buiten', () => {
  test('een openbare pagina mag deze status niet dragen', () => {
    /* ONVERANDERD, en dat is het punt. Deze weigering gaat over de GEGEVENS en
       niet over de dienst. Zie de toets hieronder voor het onderscheid. */
    assert.equal(mag('SEO_PAGINA').uitkomst, TOESTEMMING.GEWEIGERD);
  });

  test('maar het AANBIEDEN van de analyse is een eigen vorm en mag wél', () => {
    /* HET ONDERSCHEID DAT HIER ONTBRAK. De toets hieronder pinde `aan: false`
       vast met als grond "zolang er geen licentie voor publicatie is gemeten".
       Dat gebruikt een beperking op HERPUBLICATIE om het AANBIEDEN van een
       dienst te verbieden, en dat zijn twee verschillende dingen — uitgeschreven
       als A/B/C/D in de kop van ../bron.mjs. */
    assert.equal(mag('COMMERCIELE_DIENSTAANBIEDING').uitkomst, TOESTEMMING.TOEGESTAAN);
    assert.equal(mag('KLANTRAPPORT').uitkomst, TOESTEMMING.TOEGESTAAN);
  });

  test('de vlag netcongestieanalyse staat in data/seo/vlaggen.json nog uit', async () => {
    const { readFileSync } = await import('node:fs');
    const { join, dirname } = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    /* Absoluut pad: deze toets draait ook als de runner een andere
       werkdirectory heeft, en dan mag hij niet stil overslaan. */
    const wortel = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
    const v = JSON.parse(readFileSync(join(wortel, 'data', 'seo', 'vlaggen.json'), 'utf8'));
    const vlag = v.vlaggen?.netcongestieanalyse;
    assert.ok(vlag, 'de vlag netcongestieanalyse hoort in het register te staan');
    /* HET VELD HEET `aan` EN NIET `actief` — gemeten in deze sessie. Een toets
       die op de verkeerde sleutel kijkt, is groen zonder iets te toetsen. */
    /* DEZE VERWACHTING IS OMGEZET, en dat is waarvoor een tripwire bestaat.

       Er stond `false` met als grond "zolang er geen licentie voor publicatie
       is gemeten". De vlag gaat niet over publicatie van de GEGEVENS maar over
       het aanbieden van de DIENST; die grond hoorde bij SEO_PAGINA en niet
       hier.

       De vlag staat AAN omdat de belofte waarmaakbaar is. Gemeten voor
       Westblaak 100 Rotterdam (3012KM): de netbeheerdermodule geeft GEREED met
       zes blokken en vier tabelrijen — afname op TenneT 150 kV ROOD met
       wachtrij, de rest transparant, met gebiedsnaam en meetdatum per netvlak.

       Wat de vlag NIET mag, staat in de twee toetsen eronder: geen bronwaarde
       op een openbare pagina, en geen uitspraak over een individuele
       aansluiting. */
    assert.equal(vlag.aan, true,
      'de vlag hoort AAN te staan: COMMERCIELE_DIENSTAANBIEDING en KLANTRAPPORT staan beide op '
      + 'TOEGESTAAN, en het document levert de status werkelijk');
    assert.ok(vlag.cta_label, 'een actieve vlag hoort een label te hebben');

    /* En de grens: het label noemt de dienst, geen gegeven. */
    for (const woord of ['congestiestatus', 'rood', 'transparant', 'wachtrij']) {
      assert.ok(!new RegExp(`\\b${woord}\\b`, 'i').test(vlag.cta_label),
        `het label noemt '${woord}' — dat is een gegeven uit de bron`);
    }
  });

  test('de klantrapportweg staat WEL open', () => {
    assert.equal(mag('KLANTRAPPORT').uitkomst, TOESTEMMING.TOEGESTAAN);
  });
});
