/* ============================================================================
   POORT — DE ATTRIBUTIEKETEN NOEMT PER SCHAKEL HET VERBINDENDE VELD
   ----------------------------------------------------------------------------
   WAAROM DEZE TOETSEN BESTAAN.

   Het acceptatiecriterium van INT-05 is dat er een VOLLEDIGE attributieketen
   is van organisch bezoek tot gewonnen opdracht. Het gevaarlijkste antwoord op
   die eis is niet "de keten is incompleet" — dat is lastig maar eerlijk. Het
   gevaarlijkste antwoord is een laag die de keten BESCHRIJFT alsof zij sluit,
   want dan gaat de directie rapporteren op een koppeling die er niet is.

   DEZE TOETSEN HOUDEN DRIE DINGEN VAST:

     1. ELKE SCHAKEL NOEMT ZIJN VELD. Een schakel zonder veldnaam is een
        bewering zonder plek om hem na te kijken. De enige schakel die GEEN
        veld mag noemen, is schakel 6 — en die moet dan uitdrukkelijk als
        SLUIT NIET gemarkeerd staan, met het bewijs erbij.

     2. DE BREUKEN STAAN IN DE UITKOMST EN NIET IN EEN COMMENTAAR. Een breuk in
        een codecommentaar wordt niet gelezen door wie het rapport leest.

     3. HET NIVEAU WORDT GEREKEND EN NIET GELEZEN. `dossier.niveau` blijft na
        een volledige keten op 1 staan; die val is gemeten en deze toets
        bewaakt dat de laag er niet in terugvalt.

   DE FIXTURES ZIJN ECHTE OPGESLAGEN RAPPORTAGES, geschreven met
   `api/rapport/opslag.js` zelf — niet met een met de hand gemaakte meta.json.
   Dat is het punt: een fixture die met een eigen schrijver is gemaakt, kan
   velden dragen die de echte opslag nooit zou schrijven, en dan toetst deze
   poort zijn eigen fantasie.
   ========================================================================== */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  SCHAKELS, SCHAKEL6_VERVANGING, SCHAKELSTAND, NA_BUSINESSCASE,
  meetKeten, laadOpslag, afgeleidNiveau, offertevoorbereiding, afgerond, standVanSchakel,
} from '../keten.mjs';
import { GESPREK } from '../../../../api/rapport/niveaus.js';
import { NIVEAU } from '../../../rapport/niveaus.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const ANALYTICS = join(HIER, '..');

/* ============================================================================
   EEN OPSLAG MET ECHTE RAPPORTAGES, geschreven door de echte opslaglaag
   ----------------------------------------------------------------------------
   Er wordt GEEN HTTP-server gestart. De keten over HTTP is in deze sessie met
   de hand gemeten (poort 4281, eigen RAPPORT_OPSLAG) en die meting staat in de
   kop van `keten.mjs`; een toets die een server start, meet de server en kost
   seconden per run. Wat deze toets moet bewaken is wat er OP SCHIJF komt te
   staan, en dat is precies wat `opslag.maakAan()` en `opslag.werkBij()` doen.
   ========================================================================== */
async function metOpslag(fn) {
  const map = mkdtempSync(join(tmpdir(), 'vibe-int05-keten-'));
  try {
    const opslag = await laadOpslag(map);
    return await fn({ map, opslag });
  } finally {
    rmSync(map, { recursive: true, force: true });
  }
}

/* ============================================================================
   HET RAPPORT HOORT BIJ DE FIXTURE, EN DAT IS GEMETEN
   ----------------------------------------------------------------------------
   `NIVEAUVEREISTEN[3]` eist `dakconstructie`, en die vereiste wordt NIET door
   een aangeleverd gegeven vervuld maar door de DAKMODULE van de eerste
   rapportage: `VERVULT.dakconstructie` in `scripts/rapport/niveaus.mjs` heeft
   `gegevens: []` en `uit_module: 'dak'`.

   GEMETEN GEVOLG, op precies dezelfde gegevens: met een rapport waarin de
   dakmodule op GEREED staat geeft `stand()` niveau 3; zonder rapport geeft
   dezelfde aanroep niveau 2. Een fixture zonder rapport.json zou dus een
   dossier opleveren dat nooit niveau 3 haalt, en dan toetst deze poort een
   keten die in werkelijkheid verder komt dan hij laat zien.

   DAAROM SCHRIJFT DEZE HULP EEN ECHT RAPPORT via `opslag.bewaarResultaat()`.
   Dat is ook de reden dat `keten.mjs` `opslag.leesRapport()` gebruikt en niet
   alleen de meta: de meta houdt per module alleen naam, sleutel, status en
   reden over, en een laag die stil met minder gegevens rekent dan er zijn,
   geeft geen fout maar een slechter antwoord.
   ========================================================================== */
function metDakmodule(opslag, id) {
  opslag.bewaarResultaat(id, {
    rapport: {
      rapport_id: id,
      status: 'GEREED',
      dataversie: 'dv1-toets-int05',
      generatiedatum: '2026-12-03',
      titel: 'Toetsrapportage INT-05',
      modules: [{ naam: 'Dak en dakvlakken', sleutel: 'dak', status: 'GEREED' }],
    },
  });
}

function legAan(opslag, { herkomst_url = null, campagne = null, dossier = null } = {}) {
  const id = opslag.nieuwId();
  opslag.maakAan(id, {
    vastgoedtype: 'kantoorpand',
    rol: 'eigenaar',
    straat: 'Utrechtseweg',
    huisnummer: '310',
    plaats: 'Arnhem',
    kwalificatie: { heeft_zonnepanelen: false },
    ...(herkomst_url ? { herkomst_url } : {}),
    ...(campagne ? { campagne } : {}),
  });
  if (dossier) opslag.werkBij(id, { dossier });
  return id;
}

/* Een dossier zoals de echte keten het achterlaat: `nieuwDossier()` plus de
   overgangen die `verzet()` erin schrijft. De historie is de enige bron voor
   schakel 6, dus die moet er realistisch in staan. */
function dossierTotAfgerond(rapport_id) {
  const op = (n) => new Date(Date.UTC(2026, 11, 3, 10, n)).toISOString();
  return {
    rapport_id,
    gesprek: GESPREK.AFGEROND,
    /* OP 1, EN DAT IS HET PUNT. Zo laat de echte keten het achter: gemeten op
       een dossier dat aantoonbaar niveau 3 haalde en op AFGEROND stond. */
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
    toegewezen_aan: null,
    vervolgactie: null,
    historie: [
      { op: op(0), naar: GESPREK.RAPPORTAGE_VERSTREKT, door: 'de keten' },
      { op: op(1), van: GESPREK.RAPPORTAGE_VERSTREKT, naar: GESPREK.UITGENODIGD_VOOR_GEGEVENS, door: 'toets' },
      { op: op(2), van: GESPREK.UITGENODIGD_VOOR_GEGEVENS, naar: GESPREK.GEGEVENS_ONTVANGEN, door: 'toets' },
      { op: op(3), van: GESPREK.GEGEVENS_ONTVANGEN, naar: GESPREK.ANALYSE_GEREED, door: 'toets' },
      { op: op(4), van: GESPREK.ANALYSE_GEREED, naar: GESPREK.BUSINESSCASE_GEREED, door: 'toets' },
      { op: op(7), van: GESPREK.BUSINESSCASE_GEREED, naar: GESPREK.OFFERTE_IN_VOORBEREIDING, door: 'de verkoper' },
      { op: op(8), van: GESPREK.OFFERTE_IN_VOORBEREIDING, naar: GESPREK.AFGEROND, door: 'de verkoper' },
    ],
  };
}

describe('elke schakel noemt het veld dat de verbinding draagt', () => {
  test('de keten bestaat uit zes schakels, en de eerste vijf noemen een veld', () => {
    assert.equal(SCHAKELS.length, 6,
      '§54 vraagt de keten van organisch bezoek tot gewonnen opdracht. Die loopt over zes schakels: '
      + 'landingspagina, aanvraag, rapportage, lead, dossier, businesscase en offerte-overdracht. '
      + 'Doen: haal er geen weg zonder de kop van keten.mjs bij te werken.');
    for (const s of SCHAKELS.slice(0, 5)) {
      assert.ok(s.veld && typeof s.veld === 'string' && s.veld.includes('.'),
        `Schakel ${s.nr} (${s.van} -> ${s.naar}) noemt geen veldpad. Doen: zet in \`veld\` het pad `
        + 'in de opgeslagen meta waar de verbinding werkelijk zit. Een schakel zonder veldnaam is '
        + 'een bewering zonder plek om hem na te kijken.');
    }
  });

  test('elke schakel noemt een BEWIJS met een bestand en een regelnummer', () => {
    for (const s of SCHAKELS) {
      assert.ok(s.bewijs, `schakel ${s.nr} draagt geen bewijs`);
      assert.match(s.bewijs, /\.(js|mjs):\d+/,
        `Schakel ${s.nr} noemt geen bestand met regelnummer. Doen: zet in \`bewijs\` het bestand én `
        + 'de regel waar het veld wordt gezet of bewaard. Een bewijs zonder regel kost de lezer een '
        + 'zoektocht, en een bewijs dat niemand naloopt, is geen bewijs.');
    }
  });

  test('alleen schakel 6 mag GEEN veld noemen, en dan uitdrukkelijk als SLUIT NIET', () => {
    const zes = SCHAKELS.find((s) => s.nr === 6);
    assert.equal(zes.veld, null,
      'Schakel 6 (dossier -> offerte-overdracht) heeft GEEN veld: de offerteroute bouwt de '
      + 'overdracht en bewaart hem niet. Doen: laat `veld` null; een verzonnen veldnaam hier zou de '
      + 'lezer naar een sleutel sturen die in geen enkele meta.json bestaat.');
    assert.equal(zes.sluit_niet, true,
      'Doen: markeer hem met sluit_niet: true. Zonder die markering leest 0 gedragen als "nog geen '
      + 'data" in plaats van "er is geen veld".');
    assert.match(zes.bewijs, /bewaarDossier/,
      'Het bewijs moet NOEMEN wat de route niet doet. Doen: noem bewaarDossier() en verzet().');
    assert.equal(standVanSchakel({ ...zes, sluit_niet_door_ontwerp: true, gedragen: 0, niet_gedragen: 3 }),
      SCHAKELSTAND.SLUIT_NIET);
  });

  test('de vervanging voor schakel 6 zegt wat zij WEL en wat zij NIET meet', () => {
    assert.match(SCHAKEL6_VERVANGING.veld, /historie/,
      'Doen: noem dossier.historie; dat is de enige navraagbare bron.');
    assert.ok(SCHAKEL6_VERVANGING.meet_niet,
      'Doen: zeg uitdrukkelijk wat de vervanging NIET meet. Een gesprekstoestand die op '
      + 'offertevoorbereiding staat, bewijst dat iemand hem heeft verzet — niet dat er een '
      + 'overdracht is gebouwd. Wie die twee gelijkstelt, rapporteert offertes die niet bestaan.');
    assert.match(SCHAKEL6_VERVANGING.meet_niet, /overdracht/);
  });
});

describe('de meting op echte opgeslagen rapportages', () => {
  test('een volledige keten laat schakel 1 tot 5 sluiten en 6 niet', async () => {
    await metOpslag(async ({ map, opslag }) => {
      const id = opslag.nieuwId();
      opslag.maakAan(id, {
        vastgoedtype: 'kantoorpand', rol: 'eigenaar', plaats: 'Arnhem',
        kwalificatie: { heeft_zonnepanelen: false },
        herkomst_url: '/netcongestie', campagne: 'toets-int05',
      });
      metDakmodule(opslag, id);
      opslag.werkBij(id, { dossier: dossierTotAfgerond(id) });

      const m = await meetKeten({ wortel: map });
      assert.equal(m.aantal_rapportages, 1);
      assert.equal(m.rapportages[0].niveau, NIVEAU.BUSINESSCASE,
        'Met de dakmodule op GEREED en alle vijf gegevens hoort het gerekende niveau 3 te zijn.');

      const stand = Object.fromEntries(m.schakels.map((s) => [s.nr, s.stand]));
      for (const nr of [1, 2, 3, 4, 5]) {
        assert.equal(stand[nr], SCHAKELSTAND.SLUIT,
          `Schakel ${nr} hoort op een volledig doorlopen keten te SLUITEN, en hij staat op `
          + `"${stand[nr]}". Doen: kijk welk veld de schakel leest en of de opslag dat veld `
          + 'werkelijk schrijft; een schakel die hier breekt, breekt ook in productie.');
      }
      assert.equal(stand[6], SCHAKELSTAND.SLUIT_NIET,
        'Schakel 6 hoort SLUIT NIET te zijn zolang de offerteroute de overdracht niet bewaart. '
        + 'Staat hij op SLUIT, dan is die route gewijzigd — werk dan de kop van keten.mjs bij en '
        + 'verwijder de breuk uit `breuken`.');
    });
  });

  test('een aanvraag zonder herkomst_url breekt schakel 1 en maakt schakel 3 n.v.t.', async () => {
    await metOpslag(async ({ map, opslag }) => {
      legAan(opslag, { herkomst_url: null });

      const m = await meetKeten({ wortel: map });
      const een = m.schakels.find((s) => s.nr === 1);
      const drie = m.schakels.find((s) => s.nr === 3);

      assert.equal(een.niet_gedragen, 1,
        'Een aanvraag zonder herkomst_url is aan geen enkele pagina toerekenbaar. Doen: tel hem bij '
        + 'niet_gedragen, met het rapport_id in gebroken_op.');
      assert.equal(drie.niet_van_toepassing, 1,
        'Schakel 3 (lead) hoort hier NIET als breuk te worden gemeld: er is niets om door te geven. '
        + 'Doen: gebruik de voorwaarde op schakel 3. Zonder dat onderscheid meldt deze meting twee '
        + 'breuken waar er één is, en een meting die storingen verzint, wordt niet meer gelezen.');
      assert.equal(drie.niet_gedragen, 0);
      assert.equal(m.niet_toerekenbaar, 1);
    });
  });

  test('een rapportage zonder dossier is geen breuk — het dossier wordt lui aangelegd', async () => {
    await metOpslag(async ({ map, opslag }) => {
      legAan(opslag, { herkomst_url: '/subsidies' });

      const m = await meetKeten({ wortel: map });
      const vier = m.schakels.find((s) => s.nr === 4);

      assert.equal(vier.niet_gedragen, 0,
        'Zolang niemand een gegeven aanlevert of een toestand verzet, is er niets om te bewaren — '
        + 'dat zegt de route /niveaus zelf in haar toelichting. Doen: gebruik de voorwaarde op '
        + 'schakel 4; een ontwerpkeuze als storing rapporteren is erger dan niets rapporteren.');
      assert.equal(vier.niet_van_toepassing, 1);
      assert.match(vier.nvt_redenen[0], /lui aangelegd/,
        'De n.v.t.-reden moet UITLEGGEN waarom dit geen breuk is, in woorden die de lezer kan '
        + 'navolgen.');
    });
  });

  test('de breuken staan in de UITKOMST, met gevolg en bewijs per breuk', async () => {
    await metOpslag(async ({ map, opslag }) => {
      legAan(opslag, { herkomst_url: '/netcongestie' });

      const m = await meetKeten({ wortel: map });
      assert.ok(m.breuken.length >= 2,
        'Doen: zet de breuken in de uitkomst en niet alleen in een codecommentaar. Wie het rapport '
        + 'leest, leest de code niet.');
      for (const b of m.breuken) {
        assert.ok(b.waarom, `breuk "${b.naam}" draagt geen reden`);
        assert.ok(b.gevolg,
          `Breuk "${b.naam}" draagt geen GEVOLG. Doen: schrijf op welke vraag hierdoor niet te `
          + 'beantwoorden is. Een breuk zonder gevolg leest als een technisch detail en wordt niet '
          + 'geprioriteerd.');
        assert.match(b.bewijs, /\.(js|mjs):\d+/,
          `Breuk "${b.naam}" draagt geen bewijs met regelnummer.`);
      }
      const zes = m.breuken.find((b) => b.schakel === 6);
      assert.ok(zes, 'de breuk op schakel 6 moet er altijd zijn zolang de offerteroute niets bewaart');
      assert.match(zes.gevolg, /offert/i);
    });
  });
});

describe('het niveau wordt gerekend en niet gelezen', () => {
  test('dossier.niveau staat op 1 terwijl de gegevens niveau 3 ontsluiten', async () => {
    await metOpslag(async ({ map, opslag }) => {
      const id = opslag.nieuwId();
      opslag.maakAan(id, {
        vastgoedtype: 'kantoorpand', rol: 'eigenaar', plaats: 'Arnhem',
        kwalificatie: { heeft_zonnepanelen: false },
        herkomst_url: '/netcongestie',
      });
      metDakmodule(opslag, id);
      opslag.werkBij(id, { dossier: dossierTotAfgerond(id) });

      const meta = opslag.lees(id);
      assert.equal(meta.dossier.niveau, 1,
        'Deze fixture bootst na wat gemeten is: nieuwDossier() zet niveau op 1 en geen enkele '
        + 'functie werkt het bij.');

      const n = afgeleidNiveau({ meta, rapport: opslag.leesRapport(id) });
      assert.equal(n.niveau, NIVEAU.BUSINESSCASE,
        'Met kwartierdata, transportvermogen, de kwalificatie en de dakmodule op GEREED ontsluiten '
        + `de gegevens niveau ${NIVEAU.BUSINESSCASE}. Doen: roep stand() aan uit `
        + 'scripts/rapport/niveaus.mjs. Wie dossier.niveau leest, rapporteert elk dossier op niveau '
        + '1 — ook de dossiers waar een businesscase onder ligt.');
      assert.match(n.bron, /stand\(\)/,
        'De uitkomst moet ZEGGEN waar het niveau uit komt, zodat niemand later denkt dat '
        + 'dossier.niveau is gebruikt.');
      assert.equal(n.dossier_niveau_veld, 1,
        'Doen: neem het dode veld WEL mee in de uitkomst, als `dossier_niveau_veld`. Dan is het '
        + 'verschil tussen het gerekende en het opgeslagen niveau zichtbaar in plaats van verborgen.');
    });
  });

  test('de laag leest dossier.niveau precies één keer, en alleen om het te laten zien', () => {
    const bron = readFileSync(join(ANALYTICS, 'keten.mjs'), 'utf8');
    /* Commentaar eraf: de kop legt deze val juist uit en moet het veld dus wel
       bij naam kunnen noemen. Wat dan overblijft is code én de uitlegteksten
       die in de uitkomst meereizen; die laatste zijn te herkennen aan een
       aanhalingsteken op dezelfde regel. */
    const regels = bron
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')
      .split('\n')
      .filter((r) => r.includes('dossier.niveau'));

    const echteLezingen = regels.filter((r) => !/['"`]/.test(r));
    assert.equal(echteLezingen.length, 1,
      'Doen: lees dossier.niveau precies één keer, en alleen om hem als `dossier_niveau_veld` in de '
      + `uitkomst te laten zien. Gevonden: ${echteLezingen.length} lezing(en):\n`
      + `${echteLezingen.join('\n')}\n`
      + 'Elke andere lezing levert op een dag stil het verkeerde niveau, want dat veld blijft na een '
      + 'volledige keten op 1 staan.');
    assert.match(echteLezingen[0], /dossier_niveau_veld/,
      'De enige lezing moet de toekenning aan `dossier_niveau_veld` zijn. Doen: gebruik het dode '
      + 'veld nergens anders dan om het verschil met het gerekende niveau zichtbaar te maken.');
  });

  test('ZONDER het volledige rapport zakt hetzelfde dossier van niveau 3 naar 2', async () => {
    await metOpslag(async ({ opslag }) => {
      const id = opslag.nieuwId();
      opslag.maakAan(id, {
        vastgoedtype: 'kantoorpand', rol: 'eigenaar', plaats: 'Arnhem',
        kwalificatie: { heeft_zonnepanelen: false },
        herkomst_url: '/netcongestie',
      });
      metDakmodule(opslag, id);
      opslag.werkBij(id, { dossier: dossierTotAfgerond(id) });
      const meta = opslag.lees(id);

      const met = afgeleidNiveau({ meta, rapport: opslag.leesRapport(id) });
      const zonder = afgeleidNiveau({ meta, rapport: null });

      assert.equal(met.niveau, NIVEAU.BUSINESSCASE);
      assert.equal(zonder.niveau, NIVEAU.VERDIEPING,
        'Dit verschil is GEMETEN en het is de reden dat deze laag opslag.leesRapport() gebruikt. '
        + '`NIVEAUVEREISTEN[3]` eist dakconstructie, en `VERVULT.dakconstructie` heeft gegevens: [] '
        + "met uit_module: 'dak' — die vereiste wordt dus ALLEEN door de dakmodule van de eerste "
        + 'rapportage vervuld. Doen: geef altijd het volledige rapport mee. Een meting die alleen de '
        + 'meta leest, rapporteert elk dossier een niveau te laag en meldt dan breuken die er niet '
        + 'zijn.');
    });
  });

  test('zonder dossier is het niveau 1, met de reden erbij', () => {
    const n = afgeleidNiveau({ meta: { aanvraag: {} }, rapport: null });
    assert.equal(n.niveau, NIVEAU.EERSTE_ANALYSE);
    assert.match(n.bron, /geen dossier/,
      'Doen: zeg dat er geen dossier is. Zonder die reden is een 1 niet van een gerekende 1 te '
      + 'onderscheiden.');
  });
});

describe('de offertevoorbereiding uit de historie', () => {
  test('de overgang naar OFFERTE_IN_VOORBEREIDING wordt gevonden met naam en tijd', () => {
    const meta = { dossier: dossierTotAfgerond('x') };
    const ov = offertevoorbereiding(meta);
    assert.ok(ov, 'de overgang staat in de historie en moet gevonden worden');
    assert.equal(ov.door, 'de verkoper',
      'Doen: geef de NAAM mee. Bij een geschil is de eerste vraag wie wat wanneer heeft besloten, '
      + 'en verzet() schrijft die naam er juist voor in de historie.');
    assert.ok(ov.op, 'en het tijdstip');
  });

  test('een dossier zonder die overgang geeft null, niet 0 en niet false', () => {
    assert.equal(offertevoorbereiding({ dossier: { historie: [] } }), null);
    assert.equal(offertevoorbereiding({}), null);
    assert.equal(afgerond({ dossier: { historie: [] } }), null,
      'Doen: null. Een 0 of false hier zou in de samenvoeging als een getal worden geteld.');
  });

  test('AFGEROND is de dichtstbijzijnde stand bij een gewonnen opdracht, en wordt zo gevonden', () => {
    const af = afgerond({ dossier: dossierTotAfgerond('x') });
    assert.ok(af && af.door === 'de verkoper');
  });

  test('NA_BUSINESSCASE bevat AFGEWEZEN niet', () => {
    assert.ok(!NA_BUSINESSCASE.has(GESPREK.AFGEWEZEN),
      'Een gesprek kan vanuit elke stand worden AFGEWEZEN zonder ooit een businesscase te hebben '
      + 'gehad. Doen: laat AFGEWEZEN erbuiten; anders meldt deze meting een breuk op elk afgewezen '
      + 'gesprek dat nooit zo ver kwam.');
    for (const g of [GESPREK.BUSINESSCASE_GEREED, GESPREK.OFFERTE_IN_VOORBEREIDING, GESPREK.AFGEROND]) {
      assert.ok(NA_BUSINESSCASE.has(g), `${g} hoort er wel bij: de overgangstabel eist daar een businesscase`);
    }
  });
});

describe('de laag schrijft nergens', () => {
  test('keten.mjs bevat geen enkele schrijffunctie', () => {
    const bron = readFileSync(join(ANALYTICS, 'keten.mjs'), 'utf8');
    for (const verboden of ['writeFileSync', 'appendFileSync', 'mkdirSync', 'rmSync', 'unlinkSync', 'werkBij(']) {
      assert.ok(!bron.includes(verboden),
        `keten.mjs bevat ${verboden}. Deze laag MEET; de twee breuken die zij vindt zijn bevindingen `
        + 'voor de directie en geen stille wijziging in api/, waar een andere sessie aan werkt. '
        + `Doen: haal ${verboden} eruit.`);
    }
  });

  test('meetKeten() weigert zonder opslagwortel in plaats van een lege uitkomst te geven', async () => {
    await assert.rejects(() => meetKeten({}),
      /opslagwortel/,
      'Doen: gooi met een reden. Een lege uitkomst zou als "de keten sluit nergens" worden gelezen, '
      + 'terwijl er alleen geen opslag was opgegeven.');
  });

  test('twee wortels geven twee verschillende metingen in hetzelfde proces', async () => {
    await metOpslag(async ({ map: a, opslag: oa }) => {
      legAan(oa, { herkomst_url: '/a' });
      await metOpslag(async ({ map: b, opslag: ob }) => {
        legAan(ob, { herkomst_url: '/b' });
        legAan(ob, { herkomst_url: '/c' });

        const ma = await meetKeten({ wortel: a });
        const mb = await meetKeten({ wortel: b });
        assert.equal(ma.aantal_rapportages, 1);
        assert.equal(mb.aantal_rapportages, 2,
          'Doen: laad api/rapport/opslag.js opnieuw met een cache-brekende query per wortel. Zonder '
          + 'die truc legt die module zijn WORTEL op importmoment vast en meet elke volgende wortel '
          + 'de eerste — en dan klopt elk getal in dit rapport bij de verkeerde opslag.');
        assert.notEqual(ma.opslag_wortel, mb.opslag_wortel);
      });
    });
  });

  test('de CLI is alleen de CLI — importeren draait niets', async () => {
    /* GEMETEN VAL IN DIT PROJECT: een module die bij import zijn main() start,
       laat elke toets die hem importeert een CLI draaien. De bewaking is de
       regel onderaan het bestand. */
    const bron = readFileSync(join(ANALYTICS, 'keten.mjs'), 'utf8');
    assert.ok(bron.includes("import.meta.url === pathToFileURL(process.argv[1]).href"),
      'Doen: start main() alleen als dit bestand het argv[1]-script is. Zonder die wacht draait de '
      + 'CLI bij elke import, en dan eindigt een toetsproces op process.exit().');
    assert.ok(pathToFileURL(join(ANALYTICS, 'keten.mjs')).href.endsWith('keten.mjs'));
  });
});
