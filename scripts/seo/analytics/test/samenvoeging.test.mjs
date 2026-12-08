/* ============================================================================
   POORT — GEEN FICTIEVE VERKEERSGEGEVENS, EN GEEN NUL WAAR NIETS IS GEMETEN
   ----------------------------------------------------------------------------
   WAAROM DEZE TOETSEN BESTAAN.

   Het acceptatiecriterium van INT-05 is vier woorden lang: "Geen fictieve
   actuele verkeersgegevens." Dat criterium is niet te halen met een belofte in
   een commentaar, want de manier waarop het wordt overtreden is nooit opzet.
   Het gaat zo: iemand wil een nette tabel, een pagina staat niet in de export,
   en een leeg vakje staat lelijk. Dan komt er een 0. En een 0 leest in elk
   rapport als een meting.

   DE REGEL DIE DAT ONMOGELIJK MOET MAKEN, en de meting waarop hij rust:
   `intelligence/docs/R2-GSC-TOEGANG.md` §6 stelt vast dat een GSC-export
   alleen rijen met ≥ 1 vertoning bevat. Een pagina die niet in de export
   staat, heeft dus GEEN nul vertoningen — over die pagina is NIETS gemeten.
   Daarom: ONTBREEKT met de reden, en nooit 0.

   TWEE SOORTEN GETALLEN, EN DE TOETSEN HOUDEN ZE GESCHEIDEN:

     · een VERKEERSgetal bestaat niet zonder export;
     · een OPSLAGtelling is volledig voor die opslag en mag dus 0 zijn.

   DE DERDE SOORT IS DE LASTIGSTE: een opslagvraag die de opslag NIET KAN
   beantwoorden. Die hoort ONTBREEKT te dragen met de reden, want "niet te
   weten" is iets anders dan nul. `offerte_overdrachten` WAS dat geval en is het
   NIET MEER: `api/rapport/intern-niveaus.js:987-991` legt de overdracht vast,
   dus die kolom is een gewone opslagtelling geworden. De derde soort blijft als
   REGEL bestaan — de verzinselpoort toetst hem met code V11 — maar hij heeft in
   deze tabel geen voorbeeld meer, en een voorbeeld verzinnen zou een gat
   naspelen dat gedicht is.

   DE VIERDE SOORT IS ER BIJGEKOMEN: een verkeersgetal dat wel is gemeten maar
   niet aan een KANAAL toe te wijzen. Deze tabel kopt organisch bezoek, dus een
   pagina met verkeer uit een onbekende kanaalgroep draagt ONTBREEKT met die
   reden. Die toetsen staan in `int05-herstelronde.test.mjs`.
   ========================================================================== */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

import {
  voegSamen, ONTBREEKT, REDEN_GEEN_EXPORT, REDEN_GEEN_ENKELE_EXPORT, REDEN_KOLOM_ONTBREEKT,
} from '../samenvoeging.mjs';
import {
  keurVerkeersgetallen, eisGeenVerzinsel, VERKEERSMATEN, OPSLAGMATEN,
} from '../verzinselpoort.mjs';
import { laadOpslag } from '../keten.mjs';
import { GESPREK } from '../../../../api/rapport/niveaus.js';

/* De wortel van de repository, voor de toetsen die een echt register naast de
   uitkomst leggen. `WORTEL` heet hier WORTEL_REPO omdat `wortel` in deze
   toetsen al de wegwerpmap van de opslag is. */
const WORTEL_REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');

async function metOpslag(fn) {
  const map = mkdtempSync(join(tmpdir(), 'vibe-int05-samen-'));
  try {
    const opslag = await laadOpslag(map);
    return await fn({ map, opslag });
  } finally {
    rmSync(map, { recursive: true, force: true });
  }
}

/** Een rapportage met een dakmodule, zodat het gerekende niveau 3 kan halen. */
function legAan(opslag, { herkomst_url, campagne = null, totOfferte = false } = {}) {
  const id = opslag.nieuwId();
  opslag.maakAan(id, {
    vastgoedtype: 'kantoorpand', rol: 'eigenaar', plaats: 'Arnhem',
    kwalificatie: { heeft_zonnepanelen: false },
    ...(herkomst_url ? { herkomst_url } : {}),
    ...(campagne ? { campagne } : {}),
  });
  opslag.bewaarResultaat(id, {
    rapport: {
      rapport_id: id, status: 'GEREED', dataversie: 'dv1-toets', titel: 'Toets',
      modules: [{ naam: 'Dak', sleutel: 'dak', status: 'GEREED' }],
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
      businesscase: totOfferte ? { op: op(5), door: 'toets', niveau: 3 } : null,
      technische_review: totOfferte ? { door: 'toets t', akkoord: true, op: op(6) } : null,
      financiele_review: totOfferte ? { door: 'toets f', akkoord: true, op: op(6) } : null,
      toegewezen_aan: null,
      vervolgactie: null,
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

function metExport(inhoud, naam = 'export.csv') {
  const map = mkdtempSync(join(tmpdir(), 'vibe-int05-exp-'));
  const pad = join(map, naam);
  writeFileSync(pad, inhoud);
  return { pad, op: () => rmSync(map, { recursive: true, force: true }) };
}

const GSC = 'Page,Clicks,Impressions\n'
  + 'https://www.vibeenergy.nl/netcongestie,41,1284\n'
  + 'https://www.vibeenergy.nl/energieadvies,2,118\n';

const GA4 = 'Landing page,Session default channel group,Sessions,Key events\n'
  + '/netcongestie,Organic Search,318,9\n'
  + '/laadplein,Organic Search,54,0\n';

describe('zonder export is er geen verkeersgetal', () => {
  test('alle verkeerskolommen staan op ONTBREEKT met de reden "geen enkele export"', async () => {
    await metOpslag(async ({ map, opslag }) => {
      legAan(opslag, { herkomst_url: '/netcongestie' });

      const s = await voegSamen({ wortel: map, exportbestanden: [] });
      assert.equal(s.aantal_landingspaginas, 1);
      const r = s.landingspaginas[0];

      for (const maat of VERKEERSMATEN) {
        assert.equal(r[maat], ONTBREEKT,
          `${maat} staat niet op ONTBREEKT. Doen: zonder export bestaat er geen verkeersgetal. Een `
          + '0 hier is precies het verzinsel dat het acceptatiecriterium van INT-05 verbiedt, want '
          + 'een 0 leest als "deze pagina trekt niemand".');
        assert.equal(r.waarom_ontbreekt[maat], REDEN_GEEN_ENKELE_EXPORT,
          `${maat} mist de reden. Doen: zet de reden erbij. ONTBREEKT zonder reden leest als een `
          + 'vergeten veld, en dan gaat iemand hem vullen.');
      }
      assert.equal(s.telling_label, 'ONDERGRENS',
        'Nul exports is geen volledige meting. Doen: label ONDERGRENS.');
    });
  });

  test('de opslagtellingen zijn WEL getallen, want de opslag is volledig', async () => {
    await metOpslag(async ({ map, opslag }) => {
      legAan(opslag, { herkomst_url: '/netcongestie' });

      const s = await voegSamen({ wortel: map, exportbestanden: [] });
      const r = s.landingspaginas[0];
      assert.equal(r.aanvragen, 1,
        'Doen: tel de aanvragen in de opslag. Die telling vraagt geen export; zij is volledig voor '
        + 'de opslag waarin geteld is, en daarom mag zij ook 0 zijn.');
      assert.equal(r.leads, 1);
      assert.equal(r.dossiers_niveau_3, 1);
      assert.equal(r.bron.aanvragen.opslag, s.opslag,
        'Doen: noem de opslagwortel per telling. Zonder die bron is een 0 niet van "niet gekeken" '
        + 'te onderscheiden.');
    });
  });

  test('de verzinselpoort is GROEN zonder export — ontbreken met reden is geen verzinsel', async () => {
    await metOpslag(async ({ map, opslag }) => {
      legAan(opslag, { herkomst_url: '/netcongestie' });
      const s = await voegSamen({ wortel: map, exportbestanden: [] });
      assert.equal(s.poort.rood, false,
        `De poort meldt ${s.poort.bevindingen.length} bevinding(en): `
        + `${JSON.stringify(s.poort.bevindingen, null, 1)}\n`
        + 'Een tabel zonder enkel getal is niet fout; hij is leeg met een reden. Doen: laat de poort '
        + 'alleen op VERZINSELS afgaan, niet op ontbreken.');
    });
  });
});

describe('met export: elk getal noemt zijn bestand', () => {
  test('een pagina uit de export draagt vertoningen MET bronbestand', async () => {
    const e = metExport(GSC, 'gsc-okt.csv');
    try {
      await metOpslag(async ({ map, opslag }) => {
        legAan(opslag, { herkomst_url: '/netcongestie', campagne: 'toets-camp' });

        const s = await voegSamen({ wortel: map, exportbestanden: [e.pad] });
        const r = s.landingspaginas.find((x) => x.landingspagina.endsWith('/netcongestie'));

        assert.equal(r.vertoningen, 1284);
        assert.equal(r.klikken, 41);
        assert.equal(r.bron.vertoningen.bestand, 'gsc-okt.csv',
          'Doen: zet de BESTANDSNAAM bij elk getal. Een getal zonder bron is niet na te lopen, en '
          + 'wat niet na te lopen is, mag geen getal zijn.');
        assert.equal(r.bron.vertoningen.label, 'ONDERGRENS');
        assert.deepEqual(r.campagnes, ['toets-camp'],
          'De campagne reist mee uit de aanvraag; §54 noemt pagina-attributie én campagne.');
      });
    } finally { e.op(); }
  });

  test('een pagina UIT de export zonder aanvraag draagt aanvragen 0 — dat is een meetwaarde', async () => {
    const e = metExport(GSC, 'gsc-okt.csv');
    try {
      await metOpslag(async ({ map, opslag }) => {
        legAan(opslag, { herkomst_url: '/netcongestie' });

        const s = await voegSamen({ wortel: map, exportbestanden: [e.pad] });
        const r = s.landingspaginas.find((x) => x.landingspagina.endsWith('/energieadvies'));

        assert.ok(r, 'een pagina die alleen in de export staat, hoort WEL in de tabel te komen');
        assert.equal(r.aanvragen, 0,
          'Hier mag 0 staan, en dat is het verschil met een verkeersgetal: de opslag is volledig, '
          + 'dus "geen aanvraag van deze pagina" is gemeten. Doen: houd deze twee soorten getallen '
          + 'strikt gescheiden.');
        assert.equal(r.vertoningen, 118, 'en het verkeersgetal komt wel uit de export');
      });
    } finally { e.op(); }
  });

  test('een pagina die in GEEN export staat draagt ONTBREEKT met de juiste reden', async () => {
    const e = metExport(GSC, 'gsc-okt.csv');
    try {
      await metOpslag(async ({ map, opslag }) => {
        legAan(opslag, { herkomst_url: '/subsidies' });

        const s = await voegSamen({ wortel: map, exportbestanden: [e.pad] });
        const r = s.landingspaginas.find((x) => x.landingspagina.endsWith('/subsidies'));

        assert.equal(r.in_export, false);
        assert.equal(r.vertoningen, ONTBREEKT,
          'Doen: ONTBREEKT en NOOIT 0. Een GSC-export bevat alleen rijen met minstens één vertoning '
          + '(R2-GSC-TOEGANG.md §6), dus ontbreken betekent niet nul — het betekent niets gemeten.');
        assert.equal(r.waarom_ontbreekt.vertoningen, REDEN_GEEN_EXPORT,
          'Doen: gebruik de reden "staat in geen van de meegegeven exports". Die stuurt de lezer '
          + 'naar de juiste handeling: kijken of de export is afgekapt.');
        assert.equal(r.aanvragen, 1, 'de aanvraag is er wel, en die telling komt uit de opslag');
      });
    } finally { e.op(); }
  });

  test('een pagina die WEL in een export staat maar waar de KOLOM ontbreekt, krijgt een eigen reden', async () => {
    const e = metExport(GA4, 'ga4-okt.csv');
    try {
      await metOpslag(async ({ map, opslag }) => {
        legAan(opslag, { herkomst_url: '/netcongestie' });

        const s = await voegSamen({ wortel: map, exportbestanden: [e.pad] });
        const r = s.landingspaginas.find((x) => x.landingspagina.endsWith('/netcongestie'));

        assert.equal(r.in_export, true);
        assert.equal(r.sessies, 318);
        assert.equal(r.vertoningen, ONTBREEKT);
        assert.equal(r.waarom_ontbreekt.vertoningen, REDEN_KOLOM_ONTBREEKT,
          'Dit is een EIGEN reden en niet dezelfde als "staat in geen export". GEMETEN op de eigen '
          + 'fixtures: /laadplein stond WEL in de GA4-export en kreeg toch de reden "staat in geen '
          + 'van de meegegeven exports" — dat is onwaar, en een onware reden stuurt de lezer naar de '
          + 'verkeerde handeling (opnieuw exporteren in plaats van het ANDERE tabblad exporteren). '
          + 'Doen: houd de drie redenen gescheiden.');
      });
    } finally { e.op(); }
  });

  test('een 0 in een BESTAANDE exportrij is gemeten en wordt niet afgekeurd', async () => {
    const e = metExport(GA4, 'ga4-okt.csv');
    try {
      await metOpslag(async ({ map, opslag }) => {
        legAan(opslag, { herkomst_url: '/laadplein' });

        const s = await voegSamen({ wortel: map, exportbestanden: [e.pad] });
        const r = s.landingspaginas.find((x) => x.landingspagina.endsWith('/laadplein'));

        assert.equal(r.conversies, 0,
          'De GA4-rij /laadplein draagt 0 belangrijke gebeurtenissen, en die nul IS gemeten: de rij '
          + 'bestaat omdat er 54 sessies waren. Doen: neem de 0 over.');
        assert.equal(r.bron.conversies.rij_bestaat_in_export, true,
          'Doen: leg vast DAT de rij in de export stond. Daar hangt het hele verschil aan: een nul '
          + 'in een bestaande rij is een meting, een nul voor een ontbrekende rij is een aanname.');
        assert.equal(s.poort.rood, false,
          `De poort meldt: ${JSON.stringify(s.poort.bevindingen, null, 1)}\n`
          + 'Doen: keur een gemeten nul NIET af. De eerste versie van deze poort deed dat wel en '
          + 'wees daarmee een echte meting af.');
      });
    } finally { e.op(); }
  });

  test('twee exports naast elkaar vullen elkaar aan per maat', async () => {
    const a = metExport(GSC, 'gsc-okt.csv');
    const b = metExport(GA4, 'ga4-okt.csv');
    try {
      await metOpslag(async ({ map, opslag }) => {
        legAan(opslag, { herkomst_url: '/netcongestie' });

        const s = await voegSamen({ wortel: map, exportbestanden: [a.pad, b.pad] });
        const r = s.landingspaginas.find((x) => x.landingspagina.endsWith('/netcongestie'));

        assert.equal(r.vertoningen, 1284, 'uit de Search Console-export');
        assert.equal(r.sessies, 318, 'uit de GA4-export');
        assert.match(r.bron.vertoningen.bestand, /gsc-okt\.csv/);
        assert.match(r.bron.sessies.bestand, /ga4-okt\.csv/,
          'Doen: houd per maat bij uit WELK bestand hij komt. Eén gezamenlijke bronnaam zou '
          + 'suggereren dat de GA4-export vertoningen draagt.');
        assert.equal(s.aantal_landingspaginas, 3,
          "de drie pagina's uit beide exports plus de opslag, ontdubbeld op de genormaliseerde URL");
      });
    } finally { a.op(); b.op(); }
  });

  test('een geweigerde export wordt GEMELD en stil overgeslagen is geen optie', async () => {
    const e = metExport('Mijn kolom;Nog een\nwat;dan ook\n', 'rommel.csv');
    try {
      await metOpslag(async ({ map, opslag }) => {
        legAan(opslag, { herkomst_url: '/netcongestie' });

        const s = await voegSamen({ wortel: map, exportbestanden: [e.pad] });
        assert.equal(s.geweigerde_exports.length, 1,
          'Doen: meld de geweigerde export in de uitkomst. Stil overslaan zou een tabel zonder '
          + 'cijfers opleveren die eruitziet als "er is geen verkeer".');
        assert.match(s.geweigerde_exports[0].kopregel, /Mijn kolom/,
          'De gevonden kopregel hoort mee, zodat de lezer ziet wat hij heeft aangeleverd.');
        assert.equal(s.landingspaginas[0].waarom_ontbreekt.vertoningen, REDEN_GEEN_ENKELE_EXPORT,
          'Nul BRUIKBARE exports betekent "geen enkele export". Doen: tel alleen de bruikbare mee; '
          + 'anders zou de reden "staat in geen van de exports" suggereren dat er wel gekeken is.');
      });
    } finally { e.op(); }
  });
});

describe('de offerte-overdracht is een opslagtelling en dus mag nul', () => {
  test('nul overdrachten is een MEETWAARDE en geen ONTBREEKT', async () => {
    await metOpslag(async ({ map, opslag }) => {
      /* DEZE TOETS IS OMGEDRAAID. Hij eiste dat `offerte_overdrachten` ONTBREEKT
         droeg, met de reden dat de offerteroute niets bewaart. Die reden is in
         de bron weerlegd: api/rapport/intern-niveaus.js:987-991 roept
         bewaarDossier() aan met offerte_overdracht. De opslag KAN de vraag dus
         beantwoorden, en dan is nul een meting.

         DEZE FIXTURE heeft wél een gesprek op OFFERTE_IN_VOORBEREIDING en GEEN
         vastgelegde overdracht: iemand heeft het gesprek verzet zonder dat er
         ooit een overdracht langs de route is gegaan. Dat hoort 0 te zijn in
         deze kolom en 1 in de kolom offertevoorbereiding. */
      legAan(opslag, { herkomst_url: '/netcongestie', totOfferte: true });

      const s = await voegSamen({ wortel: map, exportbestanden: [] });
      const r = s.landingspaginas[0];

      assert.equal(r.offerte_overdrachten, 0,
        'Doen: tel de rapportages met een offerte_overdracht. Nul is hier een MEETWAARDE — de '
        + 'opslag is volledig voor zichzelf — en geen ONTBREEKT.');
      assert.notEqual(r.offerte_overdrachten, ONTBREEKT);
      assert.equal(r.waarom_ontbreekt.offerte_overdrachten, undefined,
        'Doen: geen ONTBREEKT-reden naast een getal. Een toelichting die het getal tegenspreekt, is '
        + 'erger dan geen toelichting.');
      assert.match(r.bron.offerte_overdrachten.gerekend_met, /intern-niveaus\.js:9\d\d/,
        'Doen: noem het bestand en de regels waar de overdracht wordt vastgelegd.');
      assert.equal(r.offertevoorbereiding, 1,
        'Het gesprek IS op offertevoorbereiding gezet. Doen: houd dat een aparte kolom; wie de twee '
        + 'optelt, rapporteert een offerte die niet is gebouwd.');
      assert.equal(s.poort.rood, false, JSON.stringify(s.poort.bevindingen));
    });
  });

  test('offertevoorbereiding is WEL een getal, want die staat in de historie', async () => {
    await metOpslag(async ({ map, opslag }) => {
      legAan(opslag, { herkomst_url: '/netcongestie', totOfferte: true });
      legAan(opslag, { herkomst_url: '/netcongestie', totOfferte: false });

      const s = await voegSamen({ wortel: map, exportbestanden: [] });
      const r = s.landingspaginas[0];

      assert.equal(r.aanvragen, 2);
      assert.equal(r.offertevoorbereiding, 1,
        'Eén van de twee dossiers heeft de overgang naar OFFERTE_IN_VOORBEREIDING in zijn historie. '
        + 'Doen: tel die overgang. Dit is een ANDER feit dan een gebouwde overdracht en staat daarom '
        + 'in een eigen kolom; wie ze gelijkstelt, rapporteert offertes die niet bestaan.');
      assert.match(r.bron.offertevoorbereiding.gerekend_met, /historie/);
    });
  });
});

describe('aanvragen zonder herkomst_url worden NIET verdeeld', () => {
  test('zij staan apart, met de reden en de rapport-ids', async () => {
    await metOpslag(async ({ map, opslag }) => {
      legAan(opslag, { herkomst_url: '/netcongestie' });
      const zonder = legAan(opslag, { herkomst_url: null });

      const s = await voegSamen({ wortel: map, exportbestanden: [] });
      assert.equal(s.aantal_landingspaginas, 1,
        'De tweede aanvraag hoort GEEN pagina aan te maken. Doen: zet hem apart. Hem over de '
        + "pagina's verdelen of aan de enige pagina toerekenen zou een aanvraag toeschrijven aan een "
        + 'bron die niet bekend is — precies het verzinsel dat dit bestand moet voorkomen.');
      assert.equal(s.niet_toerekenbaar.aantal, 1);
      assert.deepEqual(s.niet_toerekenbaar.rapport_ids, [zonder],
        'Doen: noem het rapport_id. Een telling zonder ids is niet na te lopen.');
      assert.match(s.niet_toerekenbaar.waarom, /herkomst_url/);
      assert.equal(s.landingspaginas[0].aanvragen, 1,
        'de toerekenbare pagina houdt zijn eigen ene aanvraag, niet twee');
    });
  });
});

describe('de verzinselpoort als losse keuring', () => {
  test('een verkeersgetal zonder bronbestand wordt ROOD met code V01', () => {
    const u = keurVerkeersgetallen({
      telling_label: 'ONDERGRENS',
      afgekapt: true,
      landingspaginas: [{ landingspagina: '/x', vertoningen: 1284, bron: {} }],
    });
    assert.equal(u.rood, true);
    assert.equal(u.bevindingen[0].code, 'V01',
      'Doen: meld een verkeersgetal zonder bronbestand als V01. Dit is de kern van het criterium: '
      + 'een getal waarvan niemand kan zeggen waar het uit komt, is een verzinsel — ook als het '
      + 'toevallig klopt.');
    assert.match(u.bevindingen[0].doen, /bron\.vertoningen\.bestand/,
      'Het faalbericht moet zeggen WELK veld gezet moet worden.');
  });

  test('een ONTBREEKT zonder reden wordt ROOD met code V02', () => {
    const u = keurVerkeersgetallen({
      telling_label: 'ONDERGRENS',
      afgekapt: true,
      landingspaginas: [{ landingspagina: '/x', vertoningen: ONTBREEKT, bron: {} }],
    });
    assert.equal(u.bevindingen[0].code, 'V02',
      'Doen: eis een reden bij elke ONTBREEKT. Zonder reden leest ONTBREEKT als een vergeten veld, '
      + 'en een vergeten veld wordt gevuld.');
  });

  test('null wordt ROOD met code V03 — null leest als nul in een berekening', () => {
    const u = keurVerkeersgetallen({
      telling_label: 'ONDERGRENS',
      afgekapt: true,
      landingspaginas: [{ landingspagina: '/x', vertoningen: null, bron: {} }],
    });
    assert.equal(u.bevindingen[0].code, 'V03',
      'Doen: verbied null in de SAMENVOEGING. In de lezer betekent null "kolom niet aanwezig" en '
      + 'daar is hij goed; in een tabel die iemand leest, telt null in elke som als nul.');
  });

  test('een nul zonder bestaande exportrij wordt ROOD met code V05', () => {
    const u = keurVerkeersgetallen({
      telling_label: 'ONDERGRENS',
      afgekapt: true,
      landingspaginas: [{
        landingspagina: '/x',
        vertoningen: 0,
        bron: { vertoningen: { bestand: 'gsc.csv' } },
      }],
    });
    assert.equal(u.bevindingen[0].code, 'V05',
      'Doen: eis rij_bestaat_in_export bij een nul die een exportbestand noemt. Zonder dat veld kan '
      + 'iemand een 0 met een bestandsnaam erbij in de tabel zetten voor een pagina die niet in dat '
      + 'bestand staat, en dan ziet een aanname eruit als een meting.');
  });

  test('een afgekapte samenvoeging zonder label ONDERGRENS wordt ROOD met code V09', () => {
    const u = keurVerkeersgetallen({
      telling_label: 'VOLLEDIG',
      afgekapt: true,
      landingspaginas: [],
    });
    assert.ok(u.bevindingen.some((b) => b.code === 'V09'),
      'Doen: een afgekapte telling moet ONDERGRENS heten. Dit is de les uit gsc-import.mjs: wie een '
      + 'afgekapte telling als totaal leest, laat een gat van onbekende grootte onzichtbaar.');
  });

  test('een GA4-export met een afkapgrens wordt ROOD met code V10', () => {
    const u = keurVerkeersgetallen({
      telling_label: 'ONDERGRENS',
      afgekapt: true,
      landingspaginas: [],
      exports: [{ bestand: 'ga4.csv', bron: 'GA4', afkapgrens: 10000 }],
    });
    assert.ok(u.bevindingen.some((b) => b.code === 'V10'),
      'In dit project is geen rijgrens van een GA4-export gemeten. Doen: weiger een getal in dat '
      + 'veld. Een geschatte grens leest als een gemeten grens, en dan kan afgekapt: false opduiken '
      + 'op grond van een vergelijking met een verzinsel.');
  });

  test('een opslagtelling op ONTBREEKT zonder reden wordt ROOD met code V11', () => {
    const u = keurVerkeersgetallen({
      telling_label: 'ONDERGRENS',
      afgekapt: true,
      landingspaginas: [{ landingspagina: '/x', aanvragen: ONTBREEKT, bron: {} }],
    });
    assert.ok(u.bevindingen.some((b) => b.code === 'V11'),
      'Doen: ook een opslagtelling mag ONTBREKEN, maar nooit zonder reden. Juist daar is het erg: '
      + 'de opslag is normaal volledig, dus de lezer verwacht er een getal.');
  });

  test('eisGeenVerzinsel() GOOIT met de eerste bevinding in de melding', () => {
    assert.throws(
      () => eisGeenVerzinsel({
        telling_label: 'ONDERGRENS',
        afgekapt: true,
        landingspaginas: [{ landingspagina: '/x', vertoningen: 99, bron: {} }],
      }, 'proef'),
      /V01/,
      'Doen: noem de code in de foutmelding. Een melding zonder code dwingt de lezer de uitslag te '
      + 'openen voordat hij weet welke regel is overtreden.',
    );
  });

  test('de twee maatenlijsten overlappen niet', () => {
    for (const m of VERKEERSMATEN) {
      assert.ok(!OPSLAGMATEN.includes(m),
        `"${m}" staat in beide lijsten. Doen: houd ze gescheiden. Een maat in beide lijsten wordt `
        + 'tweemaal gekeurd met tegengestelde regels, en dan wint de laatste — stil.');
    }
  });

  test('een samenvoeging zonder landingspaginas-array wordt ROOD met code V00', () => {
    const u = keurVerkeersgetallen({ telling_label: 'ONDERGRENS' });
    assert.equal(u.rood, true);
    assert.equal(u.bevindingen[0].code, 'V00',
      'Doen: weiger een uitkomst die niet de vorm van een samenvoeging heeft, in plaats van er '
      + 'groen over te doen. Een poort die op een lege invoer groen wordt, is een poort die je kunt '
      + 'omzeilen door hem het verkeerde object te geven.');
  });
});

describe('het routeregister plaatst de landingspagina', () => {
  test('een bestaande pagina krijgt haar staat uit data/seo/routes.json', async () => {
    await metOpslag(async ({ map, opslag }) => {
      legAan(opslag, { herkomst_url: '/netcongestie' });

      const s = await voegSamen({ wortel: map, exportbestanden: [] });
      /* HET AANTAL KOMT UIT HET REGISTER ZELF EN STAAT NIET MEER HIER. Er stond
         `assert.equal(s.routeregister.routes, 4701)` met de aanwijzing dat
         getal bij te werken zodra het register verandert. Op 5 december 2026
         kwamen er twee routes bij en werd deze toets rood op een uitbreiding
         die hij niet hoort tegen te houden. De EIGENSCHAP die hij bewaakt, is
         dat deze laag het BESTAANDE register leest in plaats van een tweede
         lijst met paden te bouwen — en die eigenschap is te toetsen door de
         telling naast het bestand te leggen. Dat is bovendien strenger: een
         register dat krimpt valt hier óók door. */
      const uitBestand = JSON.parse(readFileSync(
        join(WORTEL_REPO, 'data', 'seo', 'routes.json'), 'utf8'
      )).routes.length;
      assert.ok(uitBestand > 0, 'data/seo/routes.json draagt geen routes; dan toetst dit niets');
      assert.equal(s.routeregister.routes, uitBestand,
        'Doen: lees het bestaande register in plaats van een tweede lijst met paden te bouwen. '
        + `data/seo/routes.json draagt ${uitBestand} routes en deze laag telt `
        + `${s.routeregister.routes}.`);
      assert.equal(s.landingspaginas[0].routestaat, 'INDEX');
      assert.equal(s.landingspaginas[0].routesoort, 'nationaal');
      assert.deepEqual(s.onbekende_routes, []);
    });
  });

  test('een herkomst_url die de site niet heeft, wordt APART gemeld', async () => {
    await metOpslag(async ({ map, opslag }) => {
      legAan(opslag, { herkomst_url: '/dit-pad-bestaat-niet-int05' });

      const s = await voegSamen({ wortel: map, exportbestanden: [] });
      assert.equal(s.landingspaginas[0].routestaat, 'NIET IN HET ROUTEREGISTER');
      assert.equal(s.onbekende_routes.length, 1,
        'Een formulier dat een pad meestuurt dat de site niet heeft, rekent aanvragen toe aan een '
        + 'pagina die er niet is. Doen: meld dat apart. Dit is een defect en geen '
        + 'verkeersbevinding, en in de tabel zelf valt het niet op.');
      assert.equal(s.onbekende_routes[0].aanvragen, 1);
    });
  });

  test('een ontbrekend routeregister geeft ONTBREEKT, niet "onbekende pagina"', async () => {
    await metOpslag(async ({ map, opslag }) => {
      legAan(opslag, { herkomst_url: '/netcongestie' });

      const s = await voegSamen({
        wortel: map, exportbestanden: [], routespad: join(tmpdir(), 'bestaat-niet-int05.json'),
      });
      assert.equal(s.landingspaginas[0].routestaat, ONTBREEKT,
        'Zonder register is er geen GROND om een pagina onbekend te noemen. Doen: ONTBREEKT met de '
        + 'reden. "NIET IN HET ROUTEREGISTER" zou hier een uitspraak zijn die niemand heeft gedaan, '
        + 'en dan zou elke pagina ineens als defect verschijnen.');
      assert.match(s.landingspaginas[0].waarom_ontbreekt.routestaat, /ontbreekt/i);
      assert.equal(s.routeregister.routes, null);
      assert.deepEqual(s.onbekende_routes, [],
        'Doen: meld geen onbekende routes als het register zelf ontbreekt.');
    });
  });

  test('de routestaat raakt de verzinselpoort niet — het is geen verkeersgetal', async () => {
    await metOpslag(async ({ map, opslag }) => {
      legAan(opslag, { herkomst_url: '/netcongestie' });
      const s = await voegSamen({
        wortel: map, exportbestanden: [], routespad: join(tmpdir(), 'bestaat-niet-int05.json'),
      });
      assert.equal(s.poort.rood, false,
        `De poort meldt: ${JSON.stringify(s.poort.bevindingen, null, 1)}\n`
        + 'De routestaat is een uitspraak over de SITE en niet over bezoek. Doen: houd hem buiten '
        + 'VERKEERSMATEN en OPSLAGMATEN; anders wordt de poort rood op een ontbrekend bestand dat '
        + 'met verkeer niets te maken heeft.');
    });
  });
});

describe('voegSamen() weigert zonder opslag', () => {
  test('er is geen samenvoeging zonder rapportopslag', async () => {
    await assert.rejects(() => voegSamen({}), /opslagwortel/,
      'Doen: gooi met een reden. Een lege tabel zou lezen als "geen enkele landingspagina levert '
      + 'iets op", terwijl er alleen geen opslag was meegegeven.');
  });
});
