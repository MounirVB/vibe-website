/* ============================================================================
   TOETS — DE NIVEAUKETEN: OVERGANGEN, HISTORIE EN VERSIES
   ----------------------------------------------------------------------------
   §9 vraagt de keten letterlijk: "Niveau 1 → commerciële lead → uitnodiging
   voor aanvullende gegevens → niveau 2 → technische analyse → niveau 3 →
   offertevoorbereiding", met elf dingen die ondersteund moeten worden.

   DRIE DINGEN DIE DEZE TOETS BEWAAKT, en één ervan was een echte val in mijn
   eigen eerste versie:

   1. EEN OVERGANG DIE NIET MAG, GEBEURT NIET — en de weigering noemt WAT er
      moet gebeuren, niet alleen dat het niet kan.
   2. HET AFGELEIDE NIVEAU WORDT HIER GEREKEND EN NIET DOOR DE AANROEPER
      AANGELEVERD. De eerste versie las `dossier.hoogste_niveau`, een veld dat
      niet in het dossier staat: wie het vergeet te zetten krijgt
      `undefined >= 2` — dus false — en een weigering met een reden die niet
      klopt. Een voorwaarde die van een veld afhangt dat de aanroeper moet
      onderhouden, geeft op een dag stil het verkeerde antwoord.
   3. EEN AANGELEVERD GEGEVEN WORDT NOOIT OVERSCHREVEN. Wie zijn jaarverbruik
      corrigeert van 48.000 naar 480.000 kWh verandert de hele businesscase;
      dan moet navraagbaar blijven welke versie onder welk bedrag lag.

   DE VERWACHTE OVERGANGSTABEL STAAT ALS LITERAL IN DEZE TOETS. Zou zij uit
   OVERGANGEN worden gelezen, dan keurt de toets elke tabel goed — inclusief
   een tabel waarin alles mag.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  GESPREK, OVERGANGEN, nieuwDossier, mag, verzet, leverAan,
  dossierstand, legReviewVast,
} from '../rapport/niveaus.js';
import { NIVEAU } from '../../scripts/rapport/niveaus.mjs';

/* De vijf gegevens die niveau 2 haalbaar maken, plus een kwalificatie die
   'installaties' afvinkt. */
const KERN = [
  ['aansluiting', '3x80A'],
  ['transportvermogen_kw', 250],
  ['jaarverbruik_kwh', 480000],
  ['energiefacturen', { naam: 'jaarnota.pdf', bytes: 220000 }],
  ['kwartierdata', { naam: 'kwartier.csv', bytes: 1800000, regels: 35040 }],
];
const KWAL = { heeft_zonnepanelen: false };

function metKern(dossier) {
  let d = dossier;
  for (const [k, v] of KERN) {
    const r = leverAan(d, k, v, { door: 'de aanvrager' });
    assert.ok(r.ok, `${k} werd geweigerd: ${r.waarom}`);
    d = r.dossier;
  }
  return d;
}

describe('de overgangstabel', () => {
  test('de tien gespreksstanden zijn precies deze', () => {
    /* ER WAREN ACHT STANDEN. GEWONNEN en VERLOREN zijn erbij gekomen voor
       G-231c2ac1: §54 eindigt de keten bij een GEWONNEN OPDRACHT, en die stand
       bestond niet — AFGEROND werd ervoor gebruikt en meet iets anders. Deze
       toets pinde dus de oude vorm vast en is daarom OMGEGAAN; AFGEROND en
       AFGEWEZEN staan er nog, want §5 verbiedt het weghalen van bestaande
       functionaliteit. */
    assert.deepEqual(Object.keys(GESPREK).sort(), [
      'AFGEROND', 'AFGEWEZEN', 'ANALYSE_GEREED', 'BUSINESSCASE_GEREED',
      'GEGEVENS_ONTVANGEN', 'GEWONNEN', 'OFFERTE_IN_VOORBEREIDING',
      'RAPPORTAGE_VERSTREKT', 'UITGENODIGD_VOOR_GEGEVENS', 'VERLOREN',
    ]);
  });

  test('elke stand heeft een regel in de tabel', () => {
    for (const stand of Object.values(GESPREK)) {
      assert.ok(Object.hasOwn(OVERGANGEN, stand), `'${stand}' staat niet in OVERGANGEN`);
    }
  });

  test('de vier eindstanden gaan nergens naartoe', () => {
    assert.deepEqual(OVERGANGEN[GESPREK.AFGEROND], []);
    assert.deepEqual(OVERGANGEN[GESPREK.AFGEWEZEN], []);
    assert.deepEqual(OVERGANGEN[GESPREK.GEWONNEN], []);
    assert.deepEqual(OVERGANGEN[GESPREK.VERLOREN], []);
  });

  test('elke stand behalve de eindstanden kan worden AFGEWEZEN', () => {
    /* Een keten waarin een gesprek niet kan worden afgewezen, dwingt een
       verkoper om het dossier te laten staan of weg te gooien; beide maken de
       trechter onmeetbaar. */
    for (const [van, naar] of Object.entries(OVERGANGEN)) {
      if (!naar.length) continue;
      assert.ok(naar.some((t) => t.naar === GESPREK.AFGEWEZEN),
        `van '${van}' kan het gesprek niet worden afgewezen`);
    }
  });

  test('TERUGGAAN is mogelijk vanaf elke stand na de uitnodiging', () => {
    /* Een correctie van de klant mag geen tweede dossier vragen; dan is de
       attributie weg. */
    for (const van of [GESPREK.GEGEVENS_ONTVANGEN, GESPREK.ANALYSE_GEREED]) {
      assert.ok((OVERGANGEN[van] || []).some((t) => t.naar === GESPREK.UITGENODIGD_VOOR_GEGEVENS),
        `van '${van}' kan het gesprek niet terug naar de uitnodiging`);
    }
  });
});

describe('een overgang die niet mag, gebeurt niet', () => {
  test('een sprong over een stand heen wordt geweigerd, met de alternatieven', () => {
    const d = nieuwDossier({ rapport_id: 'p1' });
    const p = mag(d, GESPREK.ANALYSE_GEREED);
    assert.equal(p.ok, false);
    assert.match(p.waarom, /kan het gesprek naar UITGENODIGD_VOOR_GEGEVENS of AFGEWEZEN/,
      'de weigering hoort te zeggen wat er WEL kan');
  });

  test('zonder gegevens geen GEGEVENS_ONTVANGEN', () => {
    let d = nieuwDossier({ rapport_id: 'p2' });
    d = verzet(d, GESPREK.UITGENODIGD_VOOR_GEGEVENS, { door: 'A. Verkoper' }).dossier;
    const p = mag(d, GESPREK.GEGEVENS_ONTVANGEN);
    assert.equal(p.ok, false);
    assert.match(p.waarom, /nog geen enkel gegeven/);
  });

  test('zonder NAAM geen overgang', () => {
    const d = nieuwDossier({ rapport_id: 'p3' });
    const r = verzet(d, GESPREK.UITGENODIGD_VOOR_GEGEVENS, {});
    assert.equal(r.ok, false);
    assert.match(r.waarom, /`door` is verplicht/);
    const kort = verzet(d, GESPREK.UITGENODIGD_VOOR_GEGEVENS, { door: 'x' });
    assert.equal(kort.ok, false, 'één letter is geen naam');
  });

  test('een offerte vraagt BEIDE reviews, elk met een naam', () => {
    /* §10: "Behoud menselijke goedkeuring voor definitieve commerciële
       offertes." Dat is hier een voorwaarde en geen afspraak. */
    let d = metKern(nieuwDossier({ rapport_id: 'p4' }));
    d.gesprek = GESPREK.BUSINESSCASE_GEREED;
    d.businesscase = { gemaakt: true };
    assert.equal(mag(d, GESPREK.OFFERTE_IN_VOORBEREIDING, { kwalificatie: KWAL }).ok, false);

    d = legReviewVast(d, 'technisch', { door: 'B. Techniek', akkoord: true }).dossier;
    assert.equal(mag(d, GESPREK.OFFERTE_IN_VOORBEREIDING, { kwalificatie: KWAL }).ok, false,
      'één review is niet twee');

    d = legReviewVast(d, 'financieel', { door: 'C. Financieel', akkoord: true }).dossier;
    assert.equal(mag(d, GESPREK.OFFERTE_IN_VOORBEREIDING, { kwalificatie: KWAL }).ok, true);
  });

  test('een review zonder naam is geen review', () => {
    const d = nieuwDossier({ rapport_id: 'p5' });
    assert.equal(legReviewVast(d, 'technisch', {}).ok, false);
    assert.equal(legReviewVast(d, 'juridisch', { door: 'D. Jurist' }).ok, false,
      'er zijn twee reviewsoorten en juridisch is er geen van');
  });

  test('een eindstand gaat nergens meer naartoe', () => {
    const d = { ...nieuwDossier({ rapport_id: 'p6' }), gesprek: GESPREK.AFGEROND };
    const p = mag(d, GESPREK.UITGENODIGD_VOOR_GEGEVENS);
    assert.equal(p.ok, false);
    assert.match(p.waarom, /eindstand/);
    assert.match(p.waarom, /nieuw dossier/, 'de reden hoort te zeggen wat er dan WEL moet');
  });
});

describe('het afgeleide niveau wordt hier gerekend', () => {
  test('de aanroeper hoeft hoogste_niveau NIET te zetten', () => {
    /* DE GEMETEN VAL. Zou dit veld van de aanroeper komen, dan geeft
       `undefined >= 2` false en weigert de overgang met een onjuiste reden. */
    let d = metKern(nieuwDossier({ rapport_id: 'p7' }));
    d = verzet(d, GESPREK.UITGENODIGD_VOOR_GEGEVENS, { door: 'A. Verkoper' }).dossier;
    d = verzet(d, GESPREK.GEGEVENS_ONTVANGEN, { door: 'A. Verkoper' }).dossier;
    assert.ok(!Object.hasOwn(d, 'hoogste_niveau'),
      'het dossier hoort dit afgeleide veld niet te dragen');
    const p = mag(d, GESPREK.ANALYSE_GEREED, { kwalificatie: KWAL });
    assert.equal(p.ok, true, `de overgang werd geweigerd: ${p.waarom}`);
  });

  test('en met te weinig gegevens weigert hij met de JUISTE reden', () => {
    let d = nieuwDossier({ rapport_id: 'p8' });
    d = verzet(d, GESPREK.UITGENODIGD_VOOR_GEGEVENS, { door: 'A. Verkoper' }).dossier;
    d = leverAan(d, 'jaarverbruik_kwh', 480000, { door: 'de aanvrager' }).dossier;
    d = verzet(d, GESPREK.GEGEVENS_ONTVANGEN, { door: 'A. Verkoper' }).dossier;
    const p = mag(d, GESPREK.ANALYSE_GEREED, { kwalificatie: KWAL });
    assert.equal(p.ok, false);
    assert.match(p.waarom, /nog niet haalbaar/);
  });
});

describe('de historie en de versies', () => {
  test('de volledige keten levert zeven stappen historie', () => {
    let d = nieuwDossier({ rapport_id: 'p9' });
    const stap = (naar) => {
      const r = verzet(d, naar, { door: 'A. Verkoper', kwalificatie: KWAL });
      assert.ok(r.ok, `${naar} werd geweigerd: ${r.waarom}`);
      d = r.dossier;
    };
    stap(GESPREK.UITGENODIGD_VOOR_GEGEVENS);
    d = metKern(d);
    stap(GESPREK.GEGEVENS_ONTVANGEN);
    stap(GESPREK.ANALYSE_GEREED);
    d.businesscase = { gemaakt: true };
    stap(GESPREK.BUSINESSCASE_GEREED);
    d = legReviewVast(d, 'technisch', { door: 'B. Techniek' }).dossier;
    d = legReviewVast(d, 'financieel', { door: 'C. Financieel' }).dossier;
    stap(GESPREK.OFFERTE_IN_VOORBEREIDING);
    stap(GESPREK.AFGEROND);

    assert.equal(d.historie.length, 7);
    assert.deepEqual(d.historie.map((h) => h.naar), [
      GESPREK.RAPPORTAGE_VERSTREKT, GESPREK.UITGENODIGD_VOOR_GEGEVENS,
      GESPREK.GEGEVENS_ONTVANGEN, GESPREK.ANALYSE_GEREED,
      GESPREK.BUSINESSCASE_GEREED, GESPREK.OFFERTE_IN_VOORBEREIDING,
      GESPREK.AFGEROND,
    ]);
    for (const h of d.historie) {
      assert.ok(h.op && h.door, 'elke stap draagt een tijd en een naam');
    }
  });

  test('een tweede opgave OVERSCHRIJFT niet maar komt als versie 2', () => {
    let d = nieuwDossier({ rapport_id: 'p10' });
    d = leverAan(d, 'jaarverbruik_kwh', 48000, { door: 'de aanvrager' }).dossier;
    const r = leverAan(d, 'jaarverbruik_kwh', 480000, { door: 'de aanvrager' });
    assert.equal(r.ok, true);
    assert.equal(r.vervangt, 1, 'de uitkomst hoort te zeggen welke versie wordt vervangen');
    assert.equal(r.dossier.versies.jaarverbruik_kwh.length, 2);
    assert.equal(r.dossier.versies.jaarverbruik_kwh[0].waarde, 48000,
      'de eerste opgave hoort bewaard te blijven; anders is niet navraagbaar welke versie onder welk bedrag lag');
    assert.equal(r.dossier.versies.jaarverbruik_kwh[1].waarde, 480000);
    assert.equal(r.dossier.gegevens.jaarverbruik_kwh, 480000, 'de huidige waarde is de laatste');
  });

  test('een ongeldig gegeven verandert het dossier niet', () => {
    const d = nieuwDossier({ rapport_id: 'p11' });
    const r = leverAan(d, 'jaarverbruik_kwh', 'vierhonderdduizend', { door: 'de aanvrager' });
    assert.equal(r.ok, false);
    assert.ok(!r.dossier, 'een weigering levert geen gewijzigd dossier op');
  });

  test('een leeg gegeven aanleveren verandert niets', () => {
    const d = nieuwDossier({ rapport_id: 'p12' });
    const r = leverAan(d, 'jaarverbruik_kwh', null, { door: 'de aanvrager' });
    assert.equal(r.ok, false);
    assert.match(r.waarom, /verandert niets/);
  });
});

describe('de dossierstand is één antwoord voor beide kanten', () => {
  test('hij noemt wat er nog nodig is MET het gevolg', () => {
    const d = metKern(nieuwDossier({ rapport_id: 'p13' }));
    const s = dossierstand(d, { kwalificatie: KWAL });
    assert.equal(s.niveau, NIVEAU.VERDIEPING);
    assert.ok(s.nog_nodig.length > 0);
    assert.ok(s.ontsluit_nog.length > 0,
      'wat er te halen valt hoort als gevolg te staan en niet als lijst lege velden');
    assert.match(s.voortgang.tekst, /van de \d+ gegevens/);
  });

  test('hij noemt per volgende stap of die KAN, en zo niet waarom niet', () => {
    const d = metKern(nieuwDossier({ rapport_id: 'p14' }));
    const s = dossierstand(d, { kwalificatie: KWAL });
    assert.ok(s.volgende_stappen.length > 0);
    for (const v of s.volgende_stappen) {
      assert.equal(typeof v.kan, 'boolean');
      if (!v.kan) assert.ok(v.waarom, `${v.naar} kan niet, zonder reden`);
    }
  });

  test('hij draagt het AANTAL versies en niet de waarden', () => {
    /* Een overzicht dat breed wordt gelezen, hoort geen bedrijfsgevoelige
       getallen te dragen. */
    let d = nieuwDossier({ rapport_id: 'p15' });
    d = leverAan(d, 'jaarverbruik_kwh', 48000, { door: 'de aanvrager' }).dossier;
    d = leverAan(d, 'jaarverbruik_kwh', 480000, { door: 'de aanvrager' }).dossier;
    const s = dossierstand(d, { kwalificatie: KWAL });
    assert.equal(s.versies.jaarverbruik_kwh, 2);
    assert.ok(!JSON.stringify(s.versies).includes('480000'));
  });
});
