/* ============================================================================
   TOETSEN · DE BRUG TUSSEN DE TWEE KANSENREGISTERS (G-87978fa9)
   ----------------------------------------------------------------------------
   HET GAT. *"De gebiedskansen van bedrijventerreinen en de objectkansen zijn
   twee registers zonder verbinding, terwijl de objectregel 'collectief' juist
   parkmanagement als benodigd gegeven noemt en dat gegeven lokaal gemeten op
   schijf staat."*

   WAT DEZE TOETSEN BEWAKEN, en wat zij met opzet NIET doen.

   ZIJ PINNEN GEEN AANTAL EN GEEN VINDPLAATS. Er staat hier geen "vijf
   kansregels", geen "840 terreinen" en geen regelnummer. Een toets die een
   telling vastpint, houdt de volgende reparatie tegen; wat hier wordt getoetst
   is de EIGENSCHAP dat de twee registers op elkaar aansluiten, en de aantallen
   worden afgedrukt.

   DE VIER EIGENSCHAPPEN:

     1. ÉÉN WOORDENLIJST. Elke `oplossingen`-sleutel van een gebiedskansregel
        bestaat in het objectkansenregister. Zonder dit kan een gebiedskans
        nergens landen en verdampt zij stil.
     2. HET GEGEVEN HEEFT EEN SIGNAAL. `SIGNAAL_VOOR_GEGEVEN.parkmanagement`
        is niet leeg, en elk signaal dat er staat, wordt ook werkelijk door
        `terreinsignalen()` geproduceerd. Een signaalnaam die nergens wordt
        gezet, is dezelfde dode as als een lege lijst — alleen moeilijker te
        zien.
     3. DE GRENS BLIJFT STAAN. Een OBJECTrapportage krijgt het terreinsignaal
        NIET. Dit is de tegenproef: zonder haar zou de reparatie de fout van de
        bedrijvendichtheid herhalen, een gemeentelijk getal dat als uitspraak
        over één pand gaat lezen.
     4. DRIETALLIG. Een gebied zonder bruikbare terreinstand levert
        `terreinkansen_niet_gemeten` en niet stilte, zodat "geen kans" te
        onderscheiden blijft van "niet gekeken".

   Geen van deze toetsen raakt het netwerk: het register komt van schijf en de
   feitenobjecten worden hier gebouwd.
   ========================================================================== */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { STATUS } from '../../bronnen.mjs';
import { REGEL, SIGNAAL_VOOR_GEGEVEN, GEGEVEN, gegevensAanwezig } from '../../kansen/regels.mjs';
import { verzamelSignalen, TERREINKANSEN_FEIT } from '../../kansen/signalen.mjs';
import {
  KANSREGELS, keurKansbrug, laadTerreinregister, terreinkansenVoorGemeente,
  TERREINKANSEN_GELDT_NIET_VOOR, REGISTERSOORT,
} from '../index.mjs';

/* Een feitenobject met uitsluitend wat de signaallaag nodig heeft. Geen
   momentopname en geen engine: die zouden het netwerk raken. */
const feitenMetTerrein = (terreinfeit, extra = {}) => ({
  _aanvraag: { vastgoedtype: 'gebied' },
  [TERREINKANSEN_FEIT]: terreinfeit,
  ...extra,
});

describe('de brug tussen gebiedskansen en objectkansen', () => {
  test('elke oplossing van een gebiedskansregel bestaat in het objectkansenregister', () => {
    const uit = keurKansbrug();
    assert.deepEqual(uit.bevindingen, []);
    assert.equal(uit.ok, true);
    /* AFDRUKKEN EN NIET VASTPINNEN. */
    console.log(`      kansregels: ${KANSREGELS.length}, oplossingen genoemd: `
      + `${uit.oplossingen.length} (${uit.oplossingen.join(', ')}), `
      + `objectregels: ${REGEL.size}`);
  });

  test('een kansregel die naar een onbekende oplossing wijst, is een bevinding', () => {
    /* DE TEGENPROEF OP TOETS 1. Zonder deze zou toets 1 ook groen staan bij
       een controle die niets doet. Het objectregister gaat hier leeg naar
       binnen; elke genoemde oplossing moet dan onbekend zijn. */
    const uit = keurKansbrug(new Map());
    assert.equal(uit.ok, false);
    assert.equal(uit.bevindingen.length, uit.oplossingen.length === 0 ? 0 : uit.bevindingen.length);
    assert.ok(uit.bevindingen.length > 0, 'een leeg objectregister moet bevindingen geven');
    for (const b of uit.bevindingen) {
      assert.match(b, /objectkansenregister/);
    }
  });

  test("het vervolggegeven 'parkmanagement' heeft een signaal, en dat signaal wordt gezet", () => {
    const sleutels = SIGNAAL_VOOR_GEGEVEN.parkmanagement;
    assert.ok(Array.isArray(sleutels) && sleutels.length > 0,
      'parkmanagement stond op een lege lijst: "dit gegeven hebben wij nooit"');
    assert.ok(GEGEVEN.parkmanagement, 'het gegeven moet een leesbare tekst hebben');

    /* ELK GENOEMD SIGNAAL MOET ERGENS VANDAAN KOMEN. De signaallaag wordt hier
       met een gemeten terreinstand gevraagd; wat zij dan niet oplevert, is een
       naam zonder bron. */
    const register = laadTerreinregister();
    assert.equal(register.ok, true, register.waarom || 'geen terreinregister op schijf');
    const gemeente = eersteGemeenteMetParkmanagement(register);
    assert.ok(gemeente, 'geen enkele gemeente in het register draagt PARK_MGT = JA');

    const sig = verzamelSignalen(feitenMetTerrein(gemetenFeit(gemeente.uitkomst)));
    for (const s of sleutels) {
      assert.ok(sig.has(s), `SIGNAAL_VOOR_GEGEVEN noemt '${s}', en de signaallaag zet hem niet`);
    }
    console.log(`      ${gemeente.uitkomst.gemeentecode}: `
      + `${gemeente.uitkomst.parkmanagement.ja} van ${gemeente.uitkomst.terreinen} terreinen met `
      + `PARK_MGT = JA; signalen: ${[...sig.keys()].filter((k) => k.startsWith('terrein')).join(', ')}`);
  });

  test("de objectregel 'collectief' telt parkmanagement nu als aanwezig", () => {
    const register = laadTerreinregister();
    const gemeente = eersteGemeenteMetParkmanagement(register);
    assert.ok(gemeente, 'geen gemeente met PARK_MGT = JA');
    const regel = REGEL.get('collectief');
    const met = gegevensAanwezig(regel, verzamelSignalen(feitenMetTerrein(gemetenFeit(gemeente.uitkomst))));
    const zonder = gegevensAanwezig(regel, verzamelSignalen(feitenMetTerrein(null)));
    assert.ok(met > zonder,
      `met terreinstand ${met}, zonder ${zonder} — de brug levert geen enkel gegeven op`);
    console.log(`      gegevensvolledigheid 'collectief': met terreinstand ${met} van `
      + `${regel.nodig.length}, zonder ${zonder} van ${regel.nodig.length}`);
  });

  test('een OBJECTrapportage krijgt het terreinsignaal niet', () => {
    /* DE GRENS. Het terreinfeit wordt door de engine alleen bij een
       gebiedsentiteit gezet; staat het er niet, dan mag de objectkant er geen
       gegeven uit halen. Dit is de tegenproef tegen de fout die de
       bedrijvendichtheid heeft gekost. */
    const sig = verzamelSignalen({ _aanvraag: { vastgoedtype: 'bedrijfspand' } });
    assert.equal(sig.has('terrein_parkmanagement'), false);
    const regel = REGEL.get('collectief');
    assert.equal(gegevensAanwezig(regel, sig), 0);
  });

  test('geen bruikbare terreinstand levert een eigen signaal en geen stilte', () => {
    for (const feit of [
      null,
      { status: STATUS.ONBEKEND, waarde: null, waarom: 'geen register' },
      { status: STATUS.FOUT, waarde: null, waarom: 'onleesbaar' },
    ]) {
      const sig = verzamelSignalen(feitenMetTerrein(feit));
      if (feit === null) {
        assert.equal(sig.has('terreinkansen_niet_gemeten'), false,
          'zonder feitsleutel hoort er niets te staan — dat is een andere vraag dan een lege stand');
      } else {
        assert.equal(sig.has('terreinkansen_niet_gemeten'), true);
        assert.equal(sig.has('terrein_parkmanagement'), false);
      }
    }
  });

  test('de uitkomst draagt haar eigen bereik mee', () => {
    const register = laadTerreinregister();
    const gemeente = eersteGemeenteMetParkmanagement(register);
    assert.ok(gemeente);
    assert.equal(gemeente.uitkomst.geldt_voor, 'DE BEDRIJVENTERREINEN VAN DEZE GEMEENTE');
    assert.deepEqual(gemeente.uitkomst.geldt_niet_voor, TERREINKANSEN_GELDT_NIET_VOOR);
    assert.ok(TERREINKANSEN_GELDT_NIET_VOOR.some((x) => /terreingrens/.test(x)),
      'het bereik moet benoemen dat de terreingrens ontbreekt');
  });

  test('de parkmanagementstand is drietallig', () => {
    const register = laadTerreinregister();
    assert.equal(register.ok, true);
    let gemeentenMetNietGemeten = 0;
    let totaal = { ja: 0, nee: 0, niet_gemeten: 0 };
    for (const code of register.perGemeente.keys()) {
      const u = terreinkansenVoorGemeente(code, { register });
      if (!u.ok) continue;
      for (const k of Object.keys(totaal)) totaal[k] += u.parkmanagement[k];
      if (u.parkmanagement.niet_gemeten > 0) gemeentenMetNietGemeten += 1;
    }
    assert.equal(totaal.ja + totaal.nee + totaal.niet_gemeten, register.terreinen,
      'de drie standen samen moeten alle terreinen dekken');
    assert.ok(totaal.niet_gemeten > 0,
      'NIET GEMETEN is een eigen stand en komt in dit register werkelijk voor');
    console.log(`      landelijk: ja ${totaal.ja}, nee ${totaal.nee}, `
      + `niet gemeten ${totaal.niet_gemeten}; ${gemeentenMetNietGemeten} gemeenten met minstens `
      + 'één terrein zonder waarde');
  });

  test('de terugval van het register levert een reden en geen leeg antwoord', () => {
    /* Het register wordt hier NIET van schijf gelezen: de terugvalstand wordt
       gebouwd, zodat de toets ook klopt wanneer het kenmerkenbestand er is. */
    const nep = {
      ok: true,
      soort: REGISTERSOORT.BEWIJS_TERUGVAL,
      pad: 'data/bewijs/bedrijventerreinen.json',
      mist_attributen: ['parkmanagement', 'verouderd', 'vol'],
      waarom_terugval: 'het kenmerkenbestand bestaat niet',
      perGemeente: new Map([['0202', [{ rin: '1', naam: 'X', gemeentecode: '0202' }]]]),
      perRin: new Map(),
    };
    const u = terreinkansenVoorGemeente('0202', { register: nep });
    assert.equal(u.ok, false);
    assert.match(u.waarom, /parkmanagement/);
    assert.match(u.waarom, /terugval/);
  });
});

/* ------------------------------------------------------------------ hulp ---- */

function gemetenFeit(uitkomst) {
  return {
    status: STATUS.GEMETEN,
    waarde: uitkomst,
    bron: uitkomst.bron,
    bron_url: uitkomst.bron_url,
  };
}

/** De eerste gemeente in het register met minstens één terrein op PARK_MGT = JA. */
function eersteGemeenteMetParkmanagement(register) {
  if (!register?.ok) return null;
  for (const code of register.perGemeente.keys()) {
    const uitkomst = terreinkansenVoorGemeente(code, { register });
    if (uitkomst.ok && uitkomst.parkmanagement.ja > 0) return { code, uitkomst };
  }
  return null;
}
