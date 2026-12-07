/* ============================================================================
   REGRESSIEPOORT — DE ATTRIBUTIELAAG MAG DE CODE NIET TEGENSPREKEN
   ----------------------------------------------------------------------------
   WAAROM DIT BESTAND BESTAAT, EN WAAROM APART.

   Deze laag rapporteerde maanden lang twee breuken die in `api/` waren
   gerepareerd:

     1. schakel 6 (dossier -> offerte-overdracht) droeg `veld: null` met
        `sluit_niet: true` en een bewijstekst die zei dat
        POST /niveaus/:id/offerte `bewaarDossier()` niet aanroept. Die route
        roept hem WEL aan — api/rapport/intern-niveaus.js:987-991 — met
        `offerte_overdracht` en `offerte_overdrachten` in het dossier.
     2. de breukenlijst meldde dat GET /api/intern/beheer/niveaus per dossier
        niveau 1 zou melden. Die route leidt het niveau af met `dossierstand()`
        — api/rapport/intern-niveaus.js:462-465.

   Daarnaast werd de kanaalgroep per exportrij gelezen en daarna weggegooid,
   terwijl de kop van de samenvoeging organisch bezoek belooft; en het profiel
   `gsc-prestaties-zoekopdrachten` verwees in zijn eigen weigering naar een
   uitvoerpad voor zoekintentie dat niet bestond.

   ELKE TOETS HIERONDER IS ROOD OP DE OUDE CODE EN GROEN OP DE NIEUWE. Dat is de
   reden dat dit bestand MODULES als namespace importeert en niet per naam: een
   `import { leesZoekintentie }` op de oude code geeft een SyntaxError en dan
   valt het hele bestand om in plaats van per toets te zeggen wat er mist. Een
   rode toets moet VERTELLEN wat eraan schort.
   ========================================================================== */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import * as ketenMod from '../keten.mjs';
import * as samenMod from '../samenvoeging.mjs';
import * as exportMod from '../prestatie-export.mjs';
import * as poortMod from '../verzinselpoort.mjs';
import * as oauthMod from '../oauth-contract.mjs';
import { PROJECTWORTEL } from '../keten.mjs';
import { GESPREK } from '../../../../api/rapport/niveaus.js';
import { NIVEAU } from '../../../rapport/niveaus.mjs';

const ONTBREEKT = 'ONTBREEKT';

async function metOpslag(fn) {
  const map = mkdtempSync(join(tmpdir(), 'vibe-int05-herstel-'));
  try {
    const opslag = await ketenMod.laadOpslag(map);
    return await fn({ map, opslag });
  } finally {
    rmSync(map, { recursive: true, force: true });
  }
}

function metExport(inhoud, naam = 'export.csv') {
  const map = mkdtempSync(join(tmpdir(), 'vibe-int05-herstel-exp-'));
  const pad = join(map, naam);
  writeFileSync(pad, inhoud);
  return { pad, op: () => rmSync(map, { recursive: true, force: true }) };
}

/* ============================================================================
   DE OVERDRACHTSAMENVATTING ZOALS DE ECHTE ROUTE HAAR BEWAART
   ----------------------------------------------------------------------------
   De sleutels en hun vorm komen uit `overdrachtsamenvatting` in
   api/rapport/intern-niveaus.js:943-968 en zijn in deze sessie daar nagelezen.
   Een fixture met zelf bedachte sleutels zou een laag toetsen die op een vorm
   leest die de route nooit schrijft — en dan is de toets groen en de keten stil
   stuk.
   ========================================================================== */
function overdrachtsamenvatting({ op, door = 'de verkoper', herkomst_url = null, generatie = 1 }) {
  return {
    op,
    door,
    deal: 'Utrechtseweg 310 — batterij',
    regels: 2,
    controletotaal_excl: 184500,
    prijsbron: 'productregister',
    goedkeuring: null,
    generatie,
    nieuwe_generatie: true,
    offerte_regelhash: 'h-toets-int05',
    offerte_status: 'CONCEPT',
    offerte_referentie: null,
    herkomst_url,
    campagne: null,
    intentie: null,
    verstuurd: false,
    in_crm: false,
  };
}

/**
 * Een rapportage met dakmodule, een dossier en — desgevraagd — een vastgelegde
 * offerte-overdracht.
 */
function legAan(opslag, { herkomst_url = null, totOfferte = false, metOverdracht = false } = {}) {
  const id = opslag.nieuwId();
  opslag.maakAan(id, {
    vastgoedtype: 'kantoorpand',
    rol: 'eigenaar',
    plaats: 'Arnhem',
    kwalificatie: { heeft_zonnepanelen: false },
    ...(herkomst_url ? { herkomst_url } : {}),
  });
  opslag.bewaarResultaat(id, {
    rapport: {
      rapport_id: id,
      status: 'GEREED',
      dataversie: 'dv1-toets-int05',
      titel: 'Toetsrapportage INT-05',
      modules: [{ naam: 'Dak en dakvlakken', sleutel: 'dak', status: 'GEREED' }],
    },
  });
  const op = (n) => new Date(Date.UTC(2026, 11, 3, 10, n)).toISOString();
  opslag.werkBij(id, {
    dossier: {
      rapport_id: id,
      gesprek: totOfferte ? GESPREK.OFFERTE_IN_VOORBEREIDING : GESPREK.GEGEVENS_ONTVANGEN,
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
      /* DE BUSINESSCASE DRAAGT DE HERKOMST, en deze fixture deed dat niet.
         Op 5 december 2026 is gemeten dat POST /niveaus/:id/businesscase
         twaalf velden vastlegde en geen enkele over herkomst, terwijl de lead
         en de offerte-overdracht hem beide wél dragen; §14 eist hem bij alle
         DRIE. Die route legt sindsdien herkomst_url, campagne en intentie vast
         en deze fixture volgt haar — om precies dezelfde reden die boven
         `overdrachtsamenvatting()` staat: een fixture met een vorm die de
         route niet schrijft, toetst een laag op iets wat nooit bestaat.

         ZONDER DEZE DRIE VELDEN IS DEZE KETEN NIET GESLOTEN, en dan hoort de
         toets hieronder ook geen lege breukenlijst te verwachten. */
      businesscase: totOfferte
        ? {
          op: op(5), door: 'toets', niveau: 3, investering: null,
          herkomst_url, campagne: null, intentie: null,
        }
        : null,
      technische_review: totOfferte ? { door: 'toets technisch', akkoord: true, op: op(6) } : null,
      financiele_review: totOfferte ? { door: 'toets financieel', akkoord: true, op: op(6) } : null,
      toegewezen_aan: null,
      vervolgactie: null,
      ...(metOverdracht ? {
        offerte_overdracht: overdrachtsamenvatting({ op: op(8), herkomst_url }),
        offerte_overdrachten: [{
          generatie: 1,
          deal: 'Utrechtseweg 310 — batterij',
          offerte_regelhash: 'h-toets-int05',
          op: op(8),
          door: 'de verkoper',
          regels: 2,
          controletotaal_excl: 184500,
          prijsbron: 'productregister',
          offerte_status: 'CONCEPT',
        }],
      } : {}),
      historie: [
        { op: op(0), naar: GESPREK.RAPPORTAGE_VERSTREKT, door: 'de keten' },
        { op: op(2), naar: GESPREK.GEGEVENS_ONTVANGEN, door: 'toets' },
        ...(totOfferte ? [
          { op: op(4), naar: GESPREK.BUSINESSCASE_GEREED, door: 'toets' },
          { op: op(7), naar: GESPREK.OFFERTE_IN_VOORBEREIDING, door: 'de verkoper' },
        ] : []),
      ],
    },
  });
  return id;
}

describe('schakel 6 leest het veld dat de route werkelijk bewaart', () => {
  test('schakel 6 noemt meta.dossier.offerte_overdracht als veld', () => {
    const zes = (ketenMod.SCHAKELS || []).find((s) => s.nr === 6);
    assert.ok(zes, 'de keten hoort zes schakels te hebben');
    assert.equal(zes.veld, 'meta.dossier.offerte_overdracht',
      'Hier stond `veld: null` met de reden dat POST /niveaus/:id/offerte de overdracht niet '
      + 'bewaart. Die route roept bewaarDossier() WEL aan: api/rapport/intern-niveaus.js:987-991 '
      + 'zet offerte_overdracht en offerte_overdrachten in het dossier. Doen: LEES dat veld in '
      + 'plaats van een literal te dragen. Een laag die een gerepareerde route blijft melden als '
      + 'gebroken, kost het vertrouwen in de rest van de meting.');
    assert.equal(zes.sluit_niet, undefined,
      'Doen: haal `sluit_niet` weg. Een schakel die een veld leest, sluit of breekt op DATA — '
      + 'markeren dat hij door ontwerp niet kan sluiten, is dan onwaar.');
    assert.match(zes.bewijs, /intern-niveaus\.js:9\d\d/,
      'Doen: verwijs naar de regels waar bewaarDossier() de overdracht vastlegt, niet naar de '
      + 'regels waar hij dat vroeger niet deed.');
  });

  test('een dossier MET een vastgelegde overdracht laat schakel 6 SLUITEN', async () => {
    await metOpslag(async ({ map, opslag }) => {
      legAan(opslag, { herkomst_url: '/netcongestie', totOfferte: true, metOverdracht: true });

      const m = await ketenMod.meetKeten({ wortel: map });
      const zes = m.schakels.find((s) => s.nr === 6);

      assert.equal(zes.gedragen, 1,
        'De fixture draagt een overdrachtsamenvatting in de vorm die intern-niveaus.js:943-968 '
        + 'schrijft. Doen: tel hem bij `gedragen`.');
      assert.equal(zes.niet_gedragen, 0);
      assert.equal(zes.stand, ketenMod.SCHAKELSTAND.SLUIT,
        'Schakel 6 hoort te SLUITEN op een dossier met een vastgelegde overdracht. Stond hier '
        + '"SLUIT NIET — er is geen veld", dan draagt deze laag nog de oude literal.');
      assert.ok(m.rapportages[0].offerte_overdracht,
        'Doen: zet de overdracht ook per rapportage in de uitkomst, zodat een attributievraag per '
        + 'landingspagina te stellen is.');
      assert.equal(m.rapportages[0].offerte_overdracht.regels, 2);
      assert.equal(m.rapportages[0].offerte_overdracht.verstuurd, false,
        'Doen: neem `verstuurd` en `in_crm` mee. De route zegt uitdrukkelijk dat zij niets naar een '
        + 'CRM schrijft; een scherm dat "overdracht gereed" toont zonder die velden, leest als "de '
        + 'offerte staat in het CRM".');
    });
  });

  test('voor OFFERTE_IN_VOORBEREIDING is schakel 6 NIET VAN TOEPASSING en geen breuk', async () => {
    await metOpslag(async ({ map, opslag }) => {
      legAan(opslag, { herkomst_url: '/subsidies', totOfferte: false });

      const m = await ketenMod.meetKeten({ wortel: map });
      const zes = m.schakels.find((s) => s.nr === 6);

      assert.equal(zes.niet_gedragen, 0,
        'Een gesprek op GEGEVENS_ONTVANGEN heeft nooit een offerte gehad. Doen: gebruik de '
        + 'voorwaarde op schakel 6, net als op schakel 5. Zonder dat onderscheid meldt deze meting '
        + 'een breuk op elk dossier dat nog niet zo ver is.');
      assert.equal(zes.niet_van_toepassing, 1);
      assert.match(zes.nvt_redenen[0], /OFFERTE_IN_VOORBEREIDING/,
        'De n.v.t.-reden moet de overgangstabel noemen waar de grens uit komt.');
    });
  });

  test('een offerte IN BEHANDELING ZONDER overdracht is wel een breuk, en wordt geteld', async () => {
    await metOpslag(async ({ map, opslag }) => {
      legAan(opslag, { herkomst_url: '/netcongestie', totOfferte: true, metOverdracht: false });

      const m = await ketenMod.meetKeten({ wortel: map });
      const zes = m.breuken.find((b) => b.schakel === 6);

      assert.ok(zes,
        'Het gesprek staat op OFFERTE_IN_VOORBEREIDING zonder vastgelegde overdracht: die offerte '
        + 'is aan geen landingspagina toerekenbaar. Doen: meld dat als breuk, MET de rapport-ids.');
      assert.equal(zes.rapportages.length, 1,
        'Doen: noem de rapport-ids. Een telling zonder ids is niet na te lopen.');
      assert.match(zes.gevolg, /1 /,
        'Doen: zet het GETELDE aantal in het gevolg, niet een vaste tekst.');
    });
  });
});

describe('de breukenlijst meldt geen gerepareerde route meer', () => {
  test('op een gesloten keten is de breukenlijst LEEG', async () => {
    await metOpslag(async ({ map, opslag }) => {
      legAan(opslag, { herkomst_url: '/netcongestie', totOfferte: true, metOverdracht: true });

      const m = await ketenMod.meetKeten({ wortel: map });
      assert.deepEqual(m.breuken, [],
        'Hier stonden twee VASTE breuken die niet uit een telling kwamen: schakel 6 zou nooit '
        + 'sluiten en het dossieroverzicht zou elk dossier op niveau 1 melden. Beide zijn in de '
        + 'bron gerepareerd (intern-niveaus.js:987-991 en :462-465). Doen: tel elke breuk op de '
        + 'gelezen rapportages. Een breukenlijst met onware regels maakt de echte regels '
        + `ongeloofwaardig. Gevonden: ${JSON.stringify(m.breuken.map((b) => b.naam))}`);
    });
  });

  test('het dode veld dossier.niveau is een WAARSCHUWING en niet meer een breuk', async () => {
    await metOpslag(async ({ map, opslag }) => {
      legAan(opslag, { herkomst_url: '/netcongestie', totOfferte: true, metOverdracht: true });

      const m = await ketenMod.meetKeten({ wortel: map });
      assert.ok(Array.isArray(m.waarschuwingen),
        'Doen: geef een lijst `waarschuwingen` terug. Een bevinding die kleiner is dan een breuk '
        + 'hoort niet onder de breuken en ook niet in een commentaar dat de lezer nooit ziet.');
      const w = m.waarschuwingen.find((x) => x.over === 'dossier.niveau');
      assert.ok(w,
        'De fixture draagt dossier.niveau = 1 terwijl het gerekende niveau 3 is. Doen: waarschuw '
        + 'daarvoor — het veld is nog steeds nooit bijgewerkt.');
      assert.match(w.waarom_geen_breuk, /462-465|dossierstand/,
        'Doen: zeg WAAROM het geen breuk meer is, met de regels erbij. GET /api/intern/beheer/'
        + 'niveaus leidt het niveau af met dossierstand(); de oude melding over die route is '
        + 'weerlegd.');
      assert.equal(m.rapportages[0].niveau, NIVEAU.BUSINESSCASE);
      assert.equal(m.rapportages[0].dossier_niveau_veld, 1);
    });
  });
});

describe('de samenvoeging telt de overdrachten in plaats van ONTBREEKT te dragen', () => {
  test('offerte_overdrachten is een getal met een bron', async () => {
    await metOpslag(async ({ map, opslag }) => {
      legAan(opslag, { herkomst_url: '/netcongestie', totOfferte: true, metOverdracht: true });
      legAan(opslag, { herkomst_url: '/netcongestie', totOfferte: true, metOverdracht: false });

      const s = await samenMod.voegSamen({ wortel: map, exportbestanden: [] });
      const r = s.landingspaginas[0];

      assert.equal(r.offerte_overdrachten, 1,
        'Hier stond onvoorwaardelijk ONTBREEKT, met de reden dat de offerteroute niets bewaart. '
        + 'Die reden is onwaar: intern-niveaus.js:987-991 legt de overdracht vast. Doen: tel de '
        + 'rapportages met een offerte_overdracht. Een van de twee dossiers heeft er een.');
      assert.notEqual(r.offerte_overdrachten, ONTBREEKT);
      assert.match(r.bron.offerte_overdrachten.gerekend_met, /offerte_overdracht/,
        'Doen: noem het veld waaruit geteld is.');
      assert.equal(r.waarom_ontbreekt.offerte_overdrachten, undefined,
        'Doen: haal de reden weg. Een ONTBREEKT-reden naast een getal is een toelichting die het '
        + 'getal tegenspreekt.');
      assert.equal(r.offertevoorbereiding, 2,
        'Beide dossiers zijn op OFFERTE_IN_VOORBEREIDING gezet. Doen: houd dat een APARTE kolom — '
        + 'een verzet gesprek is geen gebouwde overdracht, en wie ze optelt, rapporteert offertes '
        + 'dubbel.');
      assert.equal(s.poort.rood, false, JSON.stringify(s.poort.bevindingen));
    });
  });
});

describe('de organische belofte wordt afgedwongen en niet alleen gekopt', () => {
  const GA4_GEMENGD = 'Landing page,Session default channel group,Sessions,Key events\n'
    + '/netcongestie,Organic Search,54,3\n'
    + '/netcongestie,Paid Search,20,1\n'
    + '/netcongestie,Direct,6,0\n';

  test('voegExportsSamen draagt de kanaalklasse over in plaats van hem weg te gooien', () => {
    const e = metExport(GA4_GEMENGD, 'ga4-gemengd.csv');
    try {
      const u = exportMod.leesPrestatieExport(e.pad);
      assert.equal(u.ok, true, u.weigering || '');
      const samen = exportMod.voegExportsSamen([u]);
      const p = samen.paginas[0];

      assert.ok(p.per_kanaalklasse,
        'voegExportsSamen() hield alleen MATEN, ctr, positie, bronnen en bronbestanden over; het '
        + 'kanaal viel hier van tafel. Doen: draag `per_kanaalklasse` over. Zonder dat veld is '
        + 'organisch verkeer niet meer van betaald te scheiden, terwijl de samenvoeging dat kopt.');
      assert.equal(p.per_kanaalklasse.ORGANISCH.sessies, 54,
        'Doen: houd de organische rijen APART. 54 en niet 80.');
      assert.equal(p.per_kanaalklasse.NIET_ORGANISCH.sessies, 26,
        'Betaald en direct horen bij elkaar in de niet-organische klasse: 20 + 6.');
      assert.equal(p.sessies, 80,
        'Het TOTAAL blijft bestaan — er wordt niets weggegooid, alleen gescheiden.');
    } finally { e.op(); }
  });

  test('een onbekende kanaalnaam wordt ONBEKEND en nooit stil organisch', () => {
    const e = metExport(
      'Landing page,Session default channel group,Sessions\n'
      + '/laadplein,Een Kanaal Dat Wij Niet Kennen,99\n',
      'ga4-onbekend.csv',
    );
    try {
      const u = exportMod.leesPrestatieExport(e.pad);
      assert.equal(u.ok, true, u.weigering || '');
      assert.equal(u.rijen[0].per_kanaalklasse.ONBEKEND.sessies, 99,
        'Doen: zet een onbekende kanaalnaam in de klasse ONBEKEND. Hem bij organisch of bij '
        + 'niet-organisch indelen is precies de vorm waarin een afwezige waarde als waarde gaat '
        + 'lezen.');
      assert.equal(u.rijen[0].per_kanaalklasse.ORGANISCH, undefined);
      assert.match(u.rijen[0].kanaalklasse_redenen[0], /niet geraden|geen van de twee herkende/,
        'Doen: zeg WAAROM de klasse onbekend is, met de naam erbij, zodat het register is aan te '
        + 'vullen.');
    } finally { e.op(); }
  });

  test('een GSC-pagina-export is organisch op grond van de BRON, niet van een cel', () => {
    const e = metExport(
      'Page,Clicks,Impressions\nhttps://www.vibeenergy.nl/netcongestie,41,1284\n',
      'gsc.csv',
    );
    try {
      const u = exportMod.leesPrestatieExport(e.pad);
      assert.equal(u.ok, true, u.weigering || '');
      assert.equal(u.rijen[0].per_kanaalklasse.ORGANISCH.vertoningen, 1284,
        'Search Console rapporteert uitsluitend verkeer uit Google Zoeken. Doen: leid de klasse af '
        + 'uit profiel.bron, niet uit een kanaalkolom die dit tabblad niet heeft.');
      assert.equal(u.rijen[0].per_kanaalklasse.ONBEKEND, undefined);
    } finally { e.op(); }
  });

  test('de verkeerskolom draagt het ORGANISCHE getal en niet de som over alle kanalen', async () => {
    const e = metExport(GA4_GEMENGD, 'ga4-gemengd.csv');
    try {
      await metOpslag(async ({ map, opslag }) => {
        legAan(opslag, { herkomst_url: '/netcongestie' });

        const s = await samenMod.voegSamen({ wortel: map, exportbestanden: [e.pad] });
        const r = s.landingspaginas.find((x) => x.pad === '/netcongestie');

        assert.equal(r.sessies, 54,
          'DE VAL DIE DEZE TOETS DICHTHOUDT: hier stond 80 — organisch, betaald en direct bij '
          + 'elkaar opgeteld — onder een kop die luidt "VAN ORGANISCH BEZOEK TOT GEWONNEN '
          + 'OPDRACHT". Doen: zet de organische maat in de kolom. Op die 80 wordt besloten waar het '
          + 'publicatiebudget naartoe gaat.');
        assert.equal(r.bron.sessies.kanaalklasse, 'ORGANISCH',
          'Doen: zet in de bron WELKE kanaalklasse dit getal is, zodat de lezer het niet voor het '
          + 'totaal houdt.');
        assert.equal(r.kanalen.NIET_ORGANISCH.sessies, 26,
          'Doen: gooi het niet-organische verkeer niet weg; zet het in een eigen klasse.');
        assert.equal(s.poort.rood, false, JSON.stringify(s.poort.bevindingen));
      });
    } finally { e.op(); }
  });

  test('een onbepaalbaar kanaal maakt de kolom ONTBREEKT met de reden, en niet een getal', async () => {
    const e = metExport(
      'Landing page,Session default channel group,Sessions\n'
      + '/netcongestie,Organic Search,54\n'
      + '/netcongestie,Een Kanaal Dat Wij Niet Kennen,31\n',
      'ga4-half.csv',
    );
    try {
      await metOpslag(async ({ map, opslag }) => {
        legAan(opslag, { herkomst_url: '/netcongestie' });

        const s = await samenMod.voegSamen({ wortel: map, exportbestanden: [e.pad] });
        const r = s.landingspaginas.find((x) => x.pad === '/netcongestie');

        assert.equal(r.sessies, ONTBREEKT,
          '31 van de 85 sessies komen uit een kanaal dat het register niet kent. Organisch is dan '
          + 'niet van de rest te scheiden en 54 zou net zo goed 85 kunnen zijn. Doen: ONTBREEKT met '
          + 'de reden; een getal hier is een aanname over waar dat verkeer vandaan kwam.');
        assert.equal(r.waarom_ontbreekt.sessies, samenMod.REDEN_KANAAL_ONBEKEND);
        assert.equal(r.kanaal_onbepaald, true);
        assert.equal(s.poort.rood, false, JSON.stringify(s.poort.bevindingen));
      });
    } finally { e.op(); }
  });

  test('zonder kanaalkolom is een GA4-export NIET organisch te lezen', async () => {
    const e = metExport('Landingspagina,Sessies\n/netcongestie,318\n', 'ga4-zonder-kanaal.csv');
    try {
      await metOpslag(async ({ map, opslag }) => {
        legAan(opslag, { herkomst_url: '/netcongestie' });

        const s = await samenMod.voegSamen({ wortel: map, exportbestanden: [e.pad] });
        const r = s.landingspaginas.find((x) => x.pad === '/netcongestie');

        assert.equal(r.sessies, ONTBREEKT,
          'Hier stond 318 onder de kop "organisch bezoek", terwijl het bestand niets zegt over het '
          + 'kanaal. Doen: ONTBREEKT met de reden. De verleiding is om dit als organisch te lezen; '
          + 'dat zou de hele regel zinloos maken.');
        assert.match(r.waarom_ontbreekt.sessies, /kanaalgroepering/,
          'Doen: stuur de lezer naar de juiste handeling — exporteer de kanaalgroepering mee.');
      });
    } finally { e.op(); }
  });

  test('de verzinselpoort keurt ook de kanaaluitsplitsing, niet alleen de kolom', () => {
    /* DE KOLOM ZELF IS HIER IN ORDE: `sessies` staat op ONTBREEKT met een reden,
       dus regel 1 en 2 hebben niets te melden. Het getal zit UITSLUITEND in de
       kanaaluitsplitsing — en dat is precies het gat. Een fixture waarin ook de
       kolom fout is, zou ROOD worden op V01 en dan bewijst de uitslag niets
       over `kanalen`. */
    const u = poortMod.keurVerkeersgetallen({
      telling_label: 'ONDERGRENS',
      afgekapt: true,
      exports: [],
      landingspaginas: [{
        landingspagina: 'https://www.vibeenergy.nl/netcongestie',
        sessies: 'ONTBREEKT',
        bron: {},
        kanalen: { NIET_ORGANISCH: { sessies: 54 } },
        waarom_ontbreekt: { sessies: 'het kanaal is niet te bepalen' },
      }],
    });
    assert.deepEqual(u.bevindingen.map((b) => b.code), ['V12'],
      'Een getal in de kanaaluitsplitsing zonder bronbestand is net zo onnavolgbaar als een getal '
      + 'in de kolom. Doen: keur `kanalen` ook, met een eigen code V12. Een tweede plek waar '
      + 'verkeersgetallen staan en die de poort niet keurt, is een gat waarlangs regel 1 volledig te '
      + `ontlopen is. Gevonden codes: ${JSON.stringify(u.bevindingen.map((b) => b.code))}`);
  });
});

describe('het oauth-contract rapporteert niet zwakker dan wat er al staat', () => {
  test('de bestaande GSC-laag wordt bij bestand en anker genoemd, en de ankers bestaan echt', () => {
    /* DE BEVINDING DIE DIT DICHT. `GENOEMDE_API_METHODEN.herkomst` zei:
       "genoemd in dat document, in deze sessie niet zelf tegen een API
       gemeten". Dat las als "er is nog niets", terwijl
       intelligence/src/analytics/gsc.ts die endpoints al implementeert en in
       zijn eigen kop een meting van 1 november 2026 vastlegt. Twee lagen die
       elkaar niet kennen, kunnen ongemerkt uiteenlopen — §7 verbiedt precies
       dat.

       WAT DEZE TOETS DOET, en wat hij NIET kan doen. Hij kan de twee lagen niet
       samenvoegen: intelligence/ ligt buiten het eigendom van deze laag. Hij
       maakt de VERWIJZING hard: verdwijnt een anker uit dat bestand, dan is dit
       contract onwaar geworden en wordt deze toets rood in plaats van dat het
       commentaar stil achterhaald raakt. Dat is het verschil tussen een
       voetnoot en een koppeling. */
    const laag = exportMod.BESTAANDE_GSC_LAAG ?? null;
    const uitOauth = oauthMod.BESTAANDE_GSC_LAAG ?? laag;
    assert.ok(uitOauth,
      'Doen: noem de bestaande laag in oauth-contract.mjs. Een oplevering die zwakker rapporteert '
      + 'dan wat er in de repository staat, laat de directie een gat zien dat er niet is.');
    assert.equal(uitOauth.bestand, 'intelligence/src/analytics/gsc.ts');

    const bron = readFileSync(join(PROJECTWORTEL, uitOauth.bestand), 'utf8');
    for (const anker of uitOauth.ankers) {
      assert.ok(bron.includes(anker),
        `Het anker "${anker}" staat NIET in ${uitOauth.bestand}. Doen: werk de verwijzing bij of `
        + 'haal hem weg. Een verwijzing die nul keer treft, meet niets — en dan belooft dit contract '
        + 'iets wat niet bestaat.');
    }
    assert.ok(uitOauth.ankers.length >= 3,
      'Doen: noem meer dan één anker. Eén anker dat toevallig blijft staan, houdt de verwijzing in '
      + 'de lucht terwijl de laag is verbouwd.');
    assert.match(uitOauth.gemeten_in_die_laag, /403/,
      'Doen: neem de GEMETEN uitkomst van die laag over, niet alleen haar bestaan. De 403 met twee '
      + 'onderscheiden oorzaken is het bruikbare feit voor de directie.');
    assert.match(uitOauth.wat_hier_niet_is_gedaan, /NIET samengevoegd/,
      'Doen: zeg wat er NIET is gedaan. Een verwijzing die als samenvoeging leest, is precies de '
      + 'toelichting die iets anders belooft dan de code doet.');
    assert.match(
      oauthMod.GENOEMDE_API_METHODEN.herkomst,
      /IMPLEMENTEERT/,
      'Doen: haal de onderschatting uit de herkomst. "In deze sessie niet zelf tegen een API '
      + 'gemeten" is waar voor DIT script en onwaar over de repository.',
    );
    assert.equal(oauthMod.CONTRACT.er_is_geen_aanroep_gedaan, true,
      'En dit blijft staan: in DIT script wordt geen enkele aanroep gedaan. De verwijzing naar een '
      + 'laag die het wel doet, mag die uitspraak niet verwateren.');
  });
});

describe('één CSV-opener voor beide lezers, en de BOM gaat er op bytes af', () => {
  test('een bestand MET BOM wordt even goed gelezen als een bestand zonder', () => {
    /* WAAROM DEZE TOETS ER IS. De BOM werd eerst weggehaald met een LETTERLIJK
       U+FEFF in een reguliere expressie: een teken dat in elke editor
       onzichtbaar is. Toen `leesZoekintentie()` erbij kwam, stond die regel
       twee keer in dit bestand — twee onzichtbare tekens en twee implementaties
       van dezelfde stap. Nu doet `openCsv()` het één keer, op bytes. Deze toets
       bewaakt dat de BOM daarbij werkelijk verdwijnt: blijft hij staan, dan
       wordt de EERSTE kolomnaam onherkenbaar en weigert de lezer de hele
       export met de melding "kopregel niet herkend". */
    const map = mkdtempSync(join(tmpdir(), 'vibe-int05-bom-'));
    try {
      const metBom = join(map, 'met-bom.csv');
      const zonderBom = join(map, 'zonder-bom.csv');
      const inhoud = 'Page,Clicks,Impressions\nhttps://www.vibeenergy.nl/netcongestie,41,1284\n';
      writeFileSync(metBom, Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(inhoud, 'utf8')]));
      writeFileSync(zonderBom, Buffer.from(inhoud, 'utf8'));

      const a = exportMod.leesPrestatieExport(metBom);
      const b = exportMod.leesPrestatieExport(zonderBom);
      assert.equal(a.ok, true, a.weigering || '');
      assert.equal(a.profiel, b.profiel);
      assert.equal(a.rijen[0].vertoningen, 1284);
      assert.deepEqual(Object.keys(a.gevonden_kolommen), Object.keys(b.gevonden_kolommen),
        'Doen: haal de BOM eraf vóór de kopregel wordt geduid. Blijft hij staan, dan heet de eerste '
        + 'kolom niet "Page" maar "\\uFEFFPage" en wordt de hele export geweigerd.');

      /* EN DEZELFDE OPENER DOET HET VOOR DE ZOEKTERMLEZER. Zonder deze helft
         zou de ontdubbeling half zijn: twee lezers die hetzelfde moeten doen en
         waarvan er één op een dag een verbetering mist. */
      const zoekMetBom = join(map, 'zoek-met-bom.csv');
      writeFileSync(zoekMetBom, Buffer.concat([
        Buffer.from([0xef, 0xbb, 0xbf]),
        Buffer.from('Query,Impressions\nnetcongestie oplossen,940\n', 'utf8'),
      ]));
      const z = exportMod.leesZoekintentie(zoekMetBom);
      assert.equal(z.ok, true, z.weigering || '');
      assert.equal(z.aantal_termen, 1);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });

  test('openCsv() weigert een ZIP met een hint die bij de lezer past', () => {
    const map = mkdtempSync(join(tmpdir(), 'vibe-int05-zip-'));
    try {
      const pad = join(map, 'export.zip');
      writeFileSync(pad, Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00]));
      const a = exportMod.leesPrestatieExport(pad);
      const z = exportMod.leesZoekintentie(pad);
      assert.match(a.weigering, /Pages\.csv/,
        'De pagina-lezer hoort naar het paginabestand te wijzen.');
      assert.match(z.weigering, /Queries\.csv/,
        'Doen: geef de ZIP-hint per lezer mee. Eén gezamenlijke tekst zou de zoektermlezer naar '
        + "Pages.csv sturen, en dat is precies het bestand dat hij weigert.");
    } finally { rmSync(map, { recursive: true, force: true }); }
  });
});

describe('het tabblad Zoekopdrachten heeft een uitvoerpad voor zoekintentie', () => {
  const ZOEK = 'Query,Clicks,Impressions,CTR,Position\n'
    + 'netcongestie oplossen,18,940,1.9%,8.4\n'
    + 'batterijopslag bedrijf,7,410,1.7%,12.1\n'
    + 'laadplein aanleggen,4,220,1.8%,15.0\n'
    + 'hoe werkt een windmolen,0,31,0%,41.2\n';

  test('leesZoekintentie() bestaat — de weigering verwees naar een pad dat er niet was', () => {
    assert.equal(typeof exportMod.leesZoekintentie, 'function',
      'Het profiel gsc-prestaties-zoekopdrachten zegt in zijn eigen weigering: "deze export is '
      + 'bruikbaar voor zoekintentie en NIET voor pagina-attributie". Er was GEEN functie die zo\'n '
      + 'export voor zoekintentie las. Doen: lever dat uitvoerpad. Een weigering die naar een pad '
      + 'verwijst dat niet bestaat, is een belofte.');
    const profiel = (exportMod.PROFIELEN || []).find((p) => p.naam === 'gsc-prestaties-zoekopdrachten');
    assert.equal(profiel.uitvoerpad, 'leesZoekintentie',
      'Doen: noem het uitvoerpad BIJ het profiel, zodat wie de weigering leest ook de volgende stap '
      + 'ziet.');
  });

  test('een zoektermexport levert een intentieprofiel met de dekking erbij', () => {
    const e = metExport(ZOEK, 'zoekopdrachten.csv');
    try {
      const u = exportMod.leesZoekintentie(e.pad);
      assert.equal(u.ok, true, u.weigering || '');
      const perIntentie = Object.fromEntries(u.intenties.map((i) => [i.intentie, i]));

      assert.equal(perIntentie.netcongestieanalyse.vertoningen, 940);
      assert.equal(perIntentie.batterijverkenning.vertoningen, 410);
      assert.equal(perIntentie.laadpleinanalyse.vertoningen, 220);
      assert.equal(u.dekking.termen_ongeclassificeerd, 1,
        '"hoe werkt een windmolen" draagt geen signaalwoord. Doen: ONGECLASSIFICEERD, niet een gok. '
        + 'Hem bij de dichtstbijzijnde intentie plaatsen zou een vraag verzinnen die de zoeker niet '
        + 'stelde.');
      assert.equal(u.dekking.vertoningen_ongeclassificeerd_deel, 1.9,
        'Doen: zet het AANDEEL in de dekking. Zonder dat getal leest een intentietelling over 98% '
        + 'van de vertoningen als een telling over alles — en net zo goed een telling over 40%.');
      assert.ok(u.is_geen_pagina_attributie,
        'Doen: zeg in de uitkomst dat dit geen attributie is. Een zoektermtabel naast een '
        + 'paginatabel wordt anders als één keten gelezen, en Search Console geeft die kruistabel '
        + 'niet.');
    } finally { e.op(); }
  });

  test('een meerduidige term wordt niet toegewezen, met de kandidaten erbij', () => {
    const e = metExport(
      'Zoekopdracht,Vertoningen\nbatterij bij laadplein,120\n',
      'zoek-meerduidig.csv',
    );
    try {
      const u = exportMod.leesZoekintentie(e.pad);
      assert.equal(u.ok, true, u.weigering || '');
      assert.equal(u.dekking.termen_meerduidig, 1);
      assert.equal(u.intenties.length, 0,
        'Doen: laat een meerduidige term buiten de intentietelling. Een van de twee kiezen zou een '
        + 'voorkeur verzinnen die de zoekterm niet uitdrukt.');
      assert.ok(u.meerduidig[0].kandidaten.includes('batterijverkenning'));
      assert.ok(u.meerduidig[0].kandidaten.includes('laadpleinanalyse'));
    } finally { e.op(); }
  });

  test('een PAGINA-export wordt door deze lezer geweigerd, en omgekeerd', () => {
    const e = metExport('Page,Clicks,Impressions\nhttps://www.vibeenergy.nl/x,1,2\n', 'paginas.csv');
    try {
      const u = exportMod.leesZoekintentie(e.pad);
      assert.equal(u.ok, false,
        'Doen: weiger een pagina-export. Een zoekterm en een pagina staan in twee aparte tabbladen '
        + 'en de kruistabel zit niet in de export; wie ze door elkaar leest, verzint een koppeling.');
      assert.match(u.weigering, /tabblad Zoekopdrachten/);
    } finally { e.op(); }
  });

  test('de intentiesleutels komen uit het BESTAANDE register en niet uit een tweede lijst', () => {
    const r = exportMod.leesSignaalregister();
    assert.equal(r.ok, true, r.waarom || '');
    assert.ok(r.aantal_sleutels > 0, 'het register hoort sleutels te dragen');
    const nep = exportMod.classificeerZoekterm('netcongestie', new Map([['deze-sleutel-bestaat-niet', ['netcongestie']]]));
    assert.equal(nep.intentie, 'deze-sleutel-bestaat-niet',
      'classificeerZoekterm() classificeert tegen de meegegeven kaart; de CONTROLE op het '
      + 'vocabulaire hoort in leesSignaalregister(), zodat een typefout in het register daar wordt '
      + 'gevangen en niet bij elke term opnieuw.');
  });
});
