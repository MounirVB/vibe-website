/* ============================================================================
   TOETS — DE NAAD NAAR NIVEAU 2, EN DE TWEE ASSEN DIE DAARDOOR LEEG STONDEN
   ----------------------------------------------------------------------------
     node --test scripts/rapport/kansen/test/niveau2-naad.test.mjs

   DRIE GEMETEN GATEN, en zij hangen aan elkaar.

   1 DE FINANCIËLE AS STOND STRUCTUREEL OP `GEEN_VERBRUIK`.
     `matrix.mjs` vraagt in zijn financiële as `sig.has('jaarverbruik') ||
     sig.has('kwartierdata')`, en `signalen.mjs` maakte geen van beide
     signalen. Gemeten over één dossier: `perFinancieel`
     {"GEEN_VERBRUIK": 12} — voor élk dossier, ook een dossier op niveau 3
     met een businesscase. Het verschil tussen 'wij hebben uw verbruik niet'
     (lost een jaarnota op) en 'wij hebben geen vastgestelde prijs' (lost de
     directie op) was daarmee onbereikbaar, terwijl de hele as om dat
     verschil is gebouwd.

   2 DE ZEVENTIEN GEGEVENS VAN §8 BEREIKTEN OPPORTUNITY INTELLIGENCE NIET.
     De niveauladder en de businesscase gebruiken ze (`niveaus.mjs`,
     `businesscase.mjs`), de kansenmatrix niet. Gevolg: een dossier op niveau
     3 kreeg dezelfde kansbeoordeling als een anonieme niveau-1-aanvraag.

   3 DE AS GEGEVENSVOLLEDIGHEID WAS DOOD. `matrix.mjs` telde met
     `sig.has(`${regel.sleutel}_gegeven_${i}`)` — een naam die repobreed op
     precies één regel voorkwam: die regel zelf. De teller stond daardoor
     voor elke oplossing van elk dossier op nul.

   WAT DEZE BUNDEL METHODISCH DOET. Zij meet niet dat de assen 'gevuld' zijn,
   maar dat zij KUNNEN KANTELEN: dezelfde feiten, één keer zonder en één keer
   met de niveau-2-gegevens, en het verschil moet zichtbaar zijn. Een toets
   die alleen de gevulde toestand meet, zou bij een verse werkboom zonder
   dossier even groen staan als bij een defect.

   DE NIEUWE EXPORTS WORDEN DYNAMISCH GELEZEN, zodat deze bundel op de OUDE
   code per toets rood gaat met de reden erbij in plaats van in één keer op
   een ontbrekende export te stuklopen.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { FINANCIEEL } from '../assen.mjs';
import { verzamelSignalen } from '../signalen.mjs';
import { REGELS, REGEL, keurRegels } from '../regels.mjs';
import { kansenmatrix, financieelOordeel } from '../matrix.mjs';
import { STATUS } from '../../bronnen.mjs';
import { GEGEVENS } from '../../niveaus.mjs';

const PAD_NIVEAU2 = '../niveau2.mjs';
const PAD_REGELS = '../regels.mjs';

/* --------------------------------------------------------------- bouwstenen */
const feit = (waarde) => ({ status: STATUS.GEMETEN, waarde, bron: 'toets' });

/** Een volledig, maar geheel niveau-1 feitenbeeld: geen verbruik, geen nota. */
function feiten({ kwalificatie = null } = {}) {
  return {
    _aanvraag: { vastgoedtype: 'kantoorpand', rol: 'eigenaar' },
    _kwalificatie: kwalificatie,
    verblijfsobject: feit({ identificatie: 'v', gebruiksdoel: 'kantoorfunctie', oppervlakte_m2: 1741, bouwjaar: 1996 }),
    pand: feit({ identificatie: 'p', bouwjaar: 1996, gebruiksdoel: 'kantoorfunctie', aantal_verblijfsobjecten: 1 }),
    dak: feit({ opp_dak_totaal_m2: 800, opp_dak_plat_m2: 640, opp_dak_schuin_m2: 160, hoogte_boven_maaiveld_m: 12 }),
    netbeheerder: feit({ netbeheerder: 'Liander', zekerheid: 'EENDUIDIG', aandeel_grootste: 100 }),
    congestie: { status: STATUS.GEWEIGERD, waarde: null },
    toerekening: { dak: { magToerekenen: true } },
    _geweigerd: [],
  };
}

/* De vier gegevens die een batterij- en peakshavingbeoordeling vragen. Elk
   met de vorm die `niveaus.valideer()` eist — een bestand zonder `bytes`
   wordt geweigerd, en dan is er terecht geen signaal. */
const NIVEAU2 = Object.freeze({
  jaarverbruik_kwh: 450000,
  transportvermogen_kw: 250,
  energiefacturen: { naam: 'jaarnota-2026.pdf', bytes: 120_000 },
  kwartierdata: { naam: 'kwartierwaarden-2026.csv', bytes: 900_000, regels: 35_040 },
  /* NUL IS HIER EEN ANTWOORD EN GEEN LEEGTE. Het gegeven vraagt 'of er al
     zonnestroom wordt opgewekt, en hoeveel'; 'nul kWp' is dat antwoord, de
     bandbreedte begint op 0, en het gegeven is dus AANWEZIG. Bij
     `jaarverbruik_kwh` is nul juist géén antwoord — zie de toets daarover. */
  bestaande_zonnepanelen: 0,
});

/* ========================================================================== */
describe('de financiële as kan kantelen in plaats van op GEEN_VERBRUIK te blijven', () => {
  test('zonder verbruik: elke oplossing meldt GEEN_VERBRUIK — de oude, gemeten stand', () => {
    const m = kansenmatrix(feiten(), { vastgoedtype: 'kantoorpand' });
    assert.deepEqual(m.telling.perFinancieel, { [FINANCIEEL.GEEN_VERBRUIK]: m.kansen.length },
      'zonder verbruiksgegeven hoort elke oplossing GEEN_VERBRUIK te melden');
  });

  test('MET verbruik en ZONDER prijzen: GEEN_PRIJS wordt bereikbaar', () => {
    /* DIT IS DE TOETS DIE HET GAT MEET. De bestaande bundel heet 'de
       financiele as onderscheidt GEEN_PRIJS van GEEN_VERBRUIK' maar beweerde
       uitsluitend dat elke kans GEEN_VERBRUIK meldt; de GEEN_PRIJS-tak was
       via `kansenmatrix()` onbereikbaar. */
    const m = kansenmatrix(feiten(), { vastgoedtype: 'kantoorpand', niveau2: NIVEAU2 });
    const financieel = Object.keys(m.telling.perFinancieel);
    assert.deepEqual(financieel, [FINANCIEEL.GEEN_PRIJS],
      'met een aangeleverd jaarverbruik hoort de blokkade bij de PRIJS te liggen en niet meer '
      + `bij het verbruik; gemeten: ${JSON.stringify(m.telling.perFinancieel)}`);
  });

  test('MET verbruik en MET prijzen: de as komt op ONBEKEND en niet op een lege waarde', () => {
    const m = kansenmatrix(
      feiten(),
      { vastgoedtype: 'kantoorpand', niveau2: NIVEAU2 },
      { prijzenBeschikbaar: true },
    );
    assert.deepEqual(Object.keys(m.telling.perFinancieel), [FINANCIEEL.ONBEKEND],
      'met verbruik én prijzen is geen van de twee lege waarden meer van toepassing; '
      + `gemeten: ${JSON.stringify(m.telling.perFinancieel)}`);
  });

  test('alleen kwartierdata is ook verbruik — de as kijkt naar beide signalen', () => {
    const m = kansenmatrix(feiten(), {
      vastgoedtype: 'kantoorpand',
      niveau2: { kwartierdata: NIVEAU2.kwartierdata },
    });
    assert.deepEqual(Object.keys(m.telling.perFinancieel), [FINANCIEEL.GEEN_PRIJS]);
  });

  test('een ONBRUIKBAAR gegeven levert geen signaal en kantelt de as dus niet', () => {
    /* VALKUIL: een afwezige waarde die als waarde leest. Een upload zonder
       `bytes` wordt door `niveaus.valideer()` geweigerd; dan is er geen
       verbruik en hoort de as op GEEN_VERBRUIK te blijven. */
    const m = kansenmatrix(feiten(), {
      vastgoedtype: 'kantoorpand',
      niveau2: { kwartierdata: { naam: 'zonder-omvang.csv' } },
    });
    assert.deepEqual(Object.keys(m.telling.perFinancieel), [FINANCIEEL.GEEN_VERBRUIK],
      'een geweigerd gegeven mag de financiële as niet laten kantelen');
  });

  test('een jaarverbruik van 0 kantelt de as niet — nul is geen verbruik', () => {
    /* `valideer()` keurt 0 goed (buiten bandbreedte, dus gemarkeerd), maar
       `0` als jaarverbruik is geen waarneming waarop een besparing rust.
       Deze toets legt vast welke kant de keten kiest, zodat het geen
       toevalligheid blijft. */
    const m = kansenmatrix(feiten(), {
      vastgoedtype: 'kantoorpand',
      niveau2: { jaarverbruik_kwh: 0 },
    });
    assert.deepEqual(Object.keys(m.telling.perFinancieel), [FINANCIEEL.GEEN_VERBRUIK],
      'een jaarverbruik van nul hoort niet als verbruiksgegeven te tellen');
  });
});

/* ========================================================================== */
describe('de zeventien gegevens van niveau 2 bereiken de kansenmatrix', () => {
  test('elk gegeven van §8 heeft een signaalsleutel', async () => {
    const mod = await import(PAD_NIVEAU2);
    const tabel = mod.NIVEAU2_SIGNAAL;
    assert.ok(tabel && typeof tabel === 'object',
      'NIVEAU2_SIGNAAL bestaat niet: dan is er geen naad tussen niveaus.mjs en de kansenmatrix');
    const zonder = GEGEVENS.filter((g) => !Object.hasOwn(tabel, g.sleutel)).map((g) => g.sleutel);
    assert.deepEqual(zonder, [],
      `deze gegevens van §8 bereiken de kansenmatrix niet: ${zonder.join(', ')}`);
    assert.equal(GEGEVENS.length, 17, 'de opdracht noemt zeventien gegevens');
  });

  test('de tabel draagt geen sleutel die §8 niet kent', async () => {
    const mod = await import(PAD_NIVEAU2);
    const bekend = new Set(GEGEVENS.map((g) => g.sleutel));
    const vreemd = Object.keys(mod.NIVEAU2_SIGNAAL || {}).filter((s) => !bekend.has(s));
    assert.deepEqual(vreemd, [], `dode posten in NIVEAU2_SIGNAAL: ${vreemd.join(', ')}`);
  });

  test('de signaalsleutels botsen niet met een kwalificatiesignaal van een ANDERE vorm', async () => {
    /* GEMETEN RISICO. `uitbreidingsplannen` bestaat als kwalificatiesignaal
       met waarde `true`/`false`, en `urgentieAs()` toetst letterlijk op
       `=== true`. Het niveau-2-gegeven met dezelfde naam is een LIJST. Zou
       die de sleutel overnemen, dan valt de urgentie-as stil uit op een
       waarheidstoets die nooit meer klopt. */
    const mod = await import(PAD_NIVEAU2);
    const f = feiten({ kwalificatie: { uitbreidingsplannen: true } });
    const ctx = {
      vastgoedtype: 'kantoorpand',
      niveau2: { uitbreidingsplannen: [{ wat: 'nieuwe hal', jaar: 2028, oppervlak_m2: 900 }] },
    };
    const sig = verzamelSignalen(f, ctx, mod.niveau2signalen(f, ctx));
    assert.equal(sig.get('uitbreidingsplannen')?.waarde, true,
      'het kwalificatiesignaal hoort zijn booleaanse vorm te houden');
    assert.ok(sig.has(mod.NIVEAU2_SIGNAAL.uitbreidingsplannen),
      'de niveau-2-opgave hoort als EIGEN signaal binnen te komen');
    assert.notEqual(mod.NIVEAU2_SIGNAAL.uitbreidingsplannen, 'uitbreidingsplannen');
  });

  test('de aangeleverde gegevens dragen AANGELEVERD en nooit GEMETEN', async () => {
    const mod = await import(PAD_NIVEAU2);
    assert.equal(typeof mod.niveau2signalen, 'function',
      'niveau2signalen() bestaat niet: dan is er geen naad tussen niveaus.mjs en de kansenmatrix');
    const f = feiten();
    const ctx = { vastgoedtype: 'kantoorpand', niveau2: NIVEAU2 };
    const sig = verzamelSignalen(f, ctx, mod.niveau2signalen(f, ctx));
    for (const sleutel of ['jaarverbruik', 'transportvermogen', 'jaarnota', 'kwartierdata']) {
      const s = sig.get(sleutel);
      assert.ok(s, `signaal '${sleutel}' ontbreekt; dan bereikt het gegeven de matrix niet`);
      assert.equal(s.herkomst, 'AANGELEVERD',
        `'${sleutel}' draagt ${s.herkomst}; wat de aanvrager opgeeft is geen meting`);
      assert.ok(s.tekst && s.tekst.length > 5, `'${sleutel}' heeft geen leesbare tekst`);
    }
  });

  test('zonder niveau-2-gegevens verandert er niets — de naad voegt niets toe uit zichzelf', async () => {
    /* VALKUIL: een naad die altijd iets oplevert, meet de koppeling niet maar
       zijn eigen aanwezigheid. */
    const mod = await import(PAD_NIVEAU2);
    const f = feiten();
    const ctx = { vastgoedtype: 'kantoorpand' };
    const zonder = verzamelSignalen(f, ctx, mod.niveau2signalen(f, ctx));
    for (const sleutel of ['jaarverbruik', 'transportvermogen', 'jaarnota', 'kwartierdata']) {
      assert.equal(zonder.has(sleutel), false,
        `'${sleutel}' bestaat zonder dat er iets is aangeleverd; dat is een verzonnen signaal`);
    }
  });

  test('de naad zit NIET in signalen.mjs, want dan is er een importkring', async () => {
    /* GEMETEN OP 4 DECEMBER 2026. Een eerste versie van deze naad importeerde
       `niveaus.mjs` in `signalen.mjs`. `niveaus.mjs` leest `kwalificatie.mjs`
       en `kwalificatie.mjs` leest `KWALIFICATIEVELDEN` uit `signalen.mjs` —
       de kring sloot zich en Node gaf
       "ReferenceError: Cannot access 'NIVEAU' before initialization" op
       niveaus.mjs:107. Twee hele toetsbundels (intentie, kwalificatie)
       vielen om. Deze toets houdt de kring open. */
    const { readFileSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const bron = readFileSync(fileURLToPath(new URL('../signalen.mjs', import.meta.url)), 'utf8');
    const { zonderCommentaar } = await import('../../../qa/statisch.mjs');
    const code = zonderCommentaar(bron);
    assert.ok(!/from\s+['"]\.\.\/niveaus\.mjs['"]/.test(code),
      'signalen.mjs importeert niveaus.mjs; dat sluit de kring met kwalificatie.mjs');
    /* EN DE TOETS KAN FALEN: op de echte importregel van dit bestand treft
       hetzelfde patroon wél. */
    assert.ok(/from\s+['"]\.\.\/niveaus\.mjs['"]/.test("import { x } from '../niveaus.mjs';"),
      'het patroon treft niets; dan meet de regel hierboven niets');
  });
});

/* ========================================================================== */
describe('de as gegevensvolledigheid leeft', () => {
  test('elk vervolggegeven van elke regel staat in SIGNAAL_VOOR_GEGEVEN', async () => {
    const mod = await import(PAD_REGELS);
    const tabel = mod.SIGNAAL_VOOR_GEGEVEN;
    assert.ok(tabel && typeof tabel === 'object',
      'SIGNAAL_VOOR_GEGEVEN bestaat niet: dan telt de as met een naam die geen signaal draagt');
    const zonder = [];
    for (const r of REGELS) {
      for (const g of r.nodig) if (!Object.hasOwn(tabel, g)) zonder.push(`${r.sleutel}/${g}`);
    }
    assert.deepEqual(zonder, [], `zonder post in de tabel: ${zonder.join(', ')}`);
  });

  test('keurRegels() weigert een vervolggegeven dat niet in de tabel staat', () => {
    const uit = keurRegels();
    assert.equal(uit.ok, true, `keurRegels(): ${uit.bevindingen.join(' | ')}`);
  });

  test('de teller gebruikt geen naam die nergens als signaal bestaat', async () => {
    const mod = await import(PAD_REGELS);
    assert.equal(typeof mod.gegevensAanwezig, 'function',
      'gegevensAanwezig() bestaat niet: de teller zit dan nog in matrix.mjs met een '
      + 'signaalnaam die repobreed alleen op die ene regel voorkomt');
    const leeg = mod.gegevensAanwezig(REGEL.get('batterij'), new Map());
    assert.equal(leeg, 0, 'zonder signalen hoort de teller nul te zijn');
  });

  test('met de vier gegevens komt batterij op 3 van de 3 — volledig is bereikbaar', () => {
    const m = kansenmatrix(feiten(), { vastgoedtype: 'kantoorpand', niveau2: NIVEAU2 });
    const bat = m.kansen.find((k) => k.sleutel === 'batterij');
    assert.ok(bat, 'de batterijregel ontbreekt');
    assert.equal(bat.data.nodig, 3);
    assert.equal(bat.data.heeft, 3,
      `de batterijregel vraagt kwartierdata, transportvermogen en bestaande opwek; alle drie zijn `
      + `aangeleverd. Gemeten: ${bat.data.tekst}`);
    assert.equal(bat.data.volledig, true);
  });

  test('en zonder die gegevens staat dezelfde regel op 0 van de 3 — de as onderscheidt', () => {
    const m = kansenmatrix(feiten(), { vastgoedtype: 'kantoorpand' });
    const bat = m.kansen.find((k) => k.sleutel === 'batterij');
    assert.equal(bat.data.heeft, 0);
    assert.equal(bat.data.volledig, false);
  });

  test('een signaal dat zegt dat wij iets NIET hebben, telt niet als hebben', async () => {
    /* `energielabel_geweigerd` zegt dat EP-Online op licentie ontbreekt. Zou
       dat als 'hebben wij' tellen, dan leest de as de afwezigheid als
       aanwezigheid. */
    const mod = await import(PAD_REGELS);
    const met = { ...feiten(), _geweigerd: [{ bron: 'EP-Online', reden: 'geen open licentie', veld: 'energielabel' }] };
    const sig = verzamelSignalen(met, { vastgoedtype: 'kantoorpand' });
    assert.ok(sig.has('energielabel_geweigerd'), 'het weigeringssignaal hoort er te zijn');
    assert.equal(mod.gegevensAanwezig(REGEL.get('klimaat'), sig), 0,
      'de klimaatregel vraagt installaties, energielabel en gasverbruik; geen van drie is er');
  });

  test('de teller blijft binnen het aantal benodigde gegevens', async () => {
    const mod = await import(PAD_REGELS);
    const sig = verzamelSignalen(feiten({ kwalificatie: { heeft_zonnepanelen: true } }), {
      vastgoedtype: 'kantoorpand', niveau2: NIVEAU2,
    });
    for (const r of REGELS) {
      const n = mod.gegevensAanwezig(r, sig);
      assert.ok(n >= 0 && n <= r.nodig.length,
        `${r.sleutel}: ${n} van de ${r.nodig.length} — een teller buiten zijn noemer`);
    }
  });
});

/* ============================================================================
   DE VIER ECHTE UITKOMSTEN VAN DE FINANCIËLE AS
   ----------------------------------------------------------------------------
   HET GEMETEN GAT: `RENDABEL`, `WAARSCHIJNLIJK`, `MARGINAAL` en
   `NIET_RENDABEL` bestonden in `assen.mjs` en werden nergens toegekend. Vier
   van de zeven standen van deze as waren dood, en de as waarop §11 en §41 de
   Opportunity Matrix laten rusten, kon dus nooit iets anders zeggen dan "wij
   weten het niet" of "er is geen prijs".

   WAT DEZE BUNDEL TOETST, en het is niet een drempel: dat elk van de vier
   standen BEREIKBAAR is uit de twee grootheden die de rekenkern oplevert, en
   dat de as kantelt zodra er voor een oplossing is gerekend. Een toets op een
   getal ("rendabel vanaf 7 jaar") zou een staffel vastleggen die niemand heeft
   vastgesteld — precies wat dit gat openhield.
   ========================================================================== */
describe('het financiële oordeel kent de vier uitkomsten toe', () => {
  test('alle vier de standen zijn bereikbaar, elk uit een eigen rekenuitkomst', () => {
    const bereikt = new Map();
    /* RENDABEL: positieve netto contante waarde en terugverdientijd binnen de
       levensduur. MARGINAAL: wel binnen de levensduur, geen positieve NCW.
       WAARSCHIJNLIJK: binnen de levensduur, NCW niet berekend. NIET_RENDABEL:
       de terugverdientijd gaat over de levensduur heen. */
    for (const geval of [
      { terugverdientijdJaar: 8, nettoContanteWaarde: 42000, levensduurJaar: 15, verwacht: FINANCIEEL.RENDABEL },
      { terugverdientijdJaar: 13, nettoContanteWaarde: -3000, levensduurJaar: 15, verwacht: FINANCIEEL.MARGINAAL },
      { terugverdientijdJaar: 11, nettoContanteWaarde: null, levensduurJaar: 15, verwacht: FINANCIEEL.WAARSCHIJNLIJK },
      { terugverdientijdJaar: 21, nettoContanteWaarde: -80000, levensduurJaar: 15, verwacht: FINANCIEEL.NIET_RENDABEL },
    ]) {
      const uit = financieelOordeel(geval);
      assert.ok(uit, `${geval.verwacht} levert geen oordeel op`);
      assert.equal(uit.status, geval.verwacht);
      assert.ok(uit.waarom && uit.waarom.length > 20, 'een oordeel zonder reden is geen oordeel');
      bereikt.set(uit.status, true);
    }
    for (const stand of [FINANCIEEL.RENDABEL, FINANCIEEL.WAARSCHIJNLIJK, FINANCIEEL.MARGINAAL, FINANCIEEL.NIET_RENDABEL]) {
      assert.ok(bereikt.get(stand), `${stand} is onbereikbaar en daarmee een dode stand`);
    }
  });

  test('zonder terugverdientijd of zonder levensduur is er GEEN oordeel, en geen milde stand', () => {
    /* DRIETALLIG. `null` is NIET GEMETEN. Een terugval op ONBEKEND binnen deze
       functie zou de as een stand geven die niet uit een berekening komt. */
    assert.equal(financieelOordeel({ terugverdientijdJaar: null, levensduurJaar: 15 }), null);
    assert.equal(financieelOordeel({ terugverdientijdJaar: 8, levensduurJaar: null }), null);
    assert.equal(financieelOordeel({ terugverdientijdJaar: 0, levensduurJaar: 15 }), null);
    assert.equal(financieelOordeel(), null);
  });

  test('de as KANTELT zodra er voor die oplossing is gerekend, en alleen voor die oplossing', () => {
    /* DE NAAD. Zonder `rendement` blijft de as staan waar zij stond; met een
       rendement voor één oplossing verandert UITSLUITEND die oplossing. Een
       toets op de gevulde toestand alleen zou niet zien of de andere
       oplossingen stil meeverschuiven. */
    const f = feiten();
    const ctx = { vastgoedtype: 'kantoorpand', rol: 'eigenaar', niveau2: NIVEAU2 };
    const zonder = kansenmatrix(f, ctx, {});
    const met = kansenmatrix(f, ctx, {
      rendement: { zon: { terugverdientijdJaar: 7.5, nettoContanteWaarde: 51000, levensduurJaar: 15 } },
    });
    const zonZonder = zonder.kansen.find((k) => k.sleutel === 'zon');
    const zonMet = met.kansen.find((k) => k.sleutel === 'zon');
    assert.notEqual(zonMet.financieel, zonZonder.financieel,
      'de as verandert niet terwijl er voor zon is gerekend; dan is het rendement niet aangesloten');
    assert.equal(zonMet.financieel, FINANCIEEL.RENDABEL);
    for (const k of met.kansen) {
      if (k.sleutel === 'zon') continue;
      const oud = zonder.kansen.find((x) => x.sleutel === k.sleutel);
      assert.equal(k.financieel, oud.financieel,
        `${k.sleutel} verschuift mee terwijl er alleen voor zon is gerekend`);
    }
  });
});
