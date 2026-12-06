/* ============================================================================
   TOETS — DE REKENKUNDE VAN NIVEAU 3, NIET DE PRIJSPOORT (G-03325e4d)
   ----------------------------------------------------------------------------
   WAAROM DEZE TOETS BESTAAT, en het is geen tweede exemplaar van
   `scripts/rapport/test/businesscase.test.mjs`.

   De mutatieproef had drie financiële mutaties en alle drie raakten de
   PRIJSPOORT: K16 (geldigheidsvenster), K22 (goedkeurderscontrole) en
   K23/Q02 (lekexport). Mag deze post gebruikt worden, is hij goedgekeurd, mag
   hij naar buiten. Geen van de drie raakte de REKENKUNDE, en omdat
   'Financiële berekeningen' niet in `KLASSEN_63_ONGEDEKT` stond, las die
   klasse als gedekt.

   DE ZEVEN NIEUWE MUTATIES M01–M07 vullen dat gat, en van die zeven werden er
   op 5 december 2026 vier gevangen door de BESTAANDE bundels. Drie overleefden
   — gemeten, niet aangenomen:

     M01  de subsidie dubbel van de investering afgetrokken   (financieel.mjs)
     M04  de annuïteitenfactor genegeerd in de NCW            (businesscase.mjs)
     M06  de PV-dimensionering op de BOVENgrens van het dak   (businesscase.mjs)

   Dit bestand is de bundel die die drie vangt. Elke toets hieronder is daarom
   met opzet een NAREKENING: de meetlat staat IN DE TOETS, met de hand
   uitgeschreven, en niet in de module. Een toets die het getal van de module
   met het getal van de module vergelijkt, overleeft elke mutatie.

   WAAROM M06 DOOR DE BESTAANDE BUNDEL NIET WERD GEVANGEN, en dat is de
   leerzaamste van de drie. Die bundel pint `pv.kwp_totaal === 100.8` vast op
   een rapportage met ÉÉN dakoppervlak. Zonder splitsing plat/schuin is er geen
   tweede dakschild om af te waarderen, dus is de ondergrens GELIJK aan de
   bovengrens en is de mutatie daar equivalent. Het verschil bestaat alleen op
   een dak MET bandbreedte, en die fixture bestond niet. Zie `DAK_MET_BAND`.

   GEEN NETWERK, GEEN PRIJSREGISTER VAN SCHIJF. De prijzen komen uit
   `projectregister()` met uitdrukkelijk PROEFbedragen, en de dakmeting uit de
   echte rekenkern `scripts/rapport/zon/kern.mjs` — zodat de bandbreedte een
   gerekende is en geen verzonnen veld.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { AANVULLENDE_MUTATIES } from './mutatie-aanvullingen.mjs';
import { rekenZon } from '../rapport/zon/kern.mjs';
import { businesscase, dimensioneerPv, eigengebruik, AANNAMES } from '../rapport/businesscase.mjs';
import { bereken } from '../rapport/financieel.mjs';
import { projectregister } from '../rapport/financieel/projectprijzen.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/* ─────────────────────────── de fixtures ──────────────────────────────────
   EEN DAK MET EEN ECHTE BANDBREEDTE: 400 m² plat én 400 m² schuin. De kern
   waardeert het schuine deel voor de ondergrens voor de HELFT af — twee
   schilden kunnen niet allebei op het zuiden liggen — en dat levert
   ondergrens ≠ bovengrens. Met de hand:
     bruikbaar onder = 400 × 0,60 + (400 × 0,60) ÷ 2 = 240 + 120 = 360 m²
     bruikbaar boven = 800 × 0,60                     = 480 m²
     × 0,21 kWp/m²                                    = 75,6 en 100,8 kWp
   Schuift een van die aannames, dan valt deze haak om — en dat hoort.         */
const DAK_MET_BAND = rekenZon({
  dak: {
    status: 'GEMETEN',
    waarde: { opp_dak_plat_m2: 400, opp_dak_schuin_m2: 400, opp_dak_totaal_m2: 800 },
  },
  opbrengst: { status: 'GEMETEN', waarde: { kwh_per_kwp_per_jaar: 950 } },
});

const RAPPORT_MET_BAND = {
  modules: [{ sleutel: 'dak', status: 'GEREED', zon: DAK_MET_BAND }],
};

const PROEFPRIJZEN = {
  pv_investering_per_kwp: 620,
  onderhoud_pv_per_kwp_per_jaar: 9,
  verzekering_deel_van_investering_per_jaar: 0.004,
  elektriciteitstarief_afname_per_kwh: 0.19,
  teruglevertarief_per_kwh: 0.05,
  batterij_investering_per_kwh: 410,
  ems_investering_per_locatie: 8500,
  monitoring_per_locatie_per_jaar: 480,
};

const VOLLEDIG = {
  aansluiting: '3x80A', transportvermogen_kw: 250, jaarverbruik_kwh: 480000,
  teruglevering_kwh: 12000,
  energiefacturen: { naam: 'jaarnota.pdf', bytes: 220000 },
  kwartierdata: { naam: 'kwartier.csv', bytes: 1800000, regels: 35040 },
  bestaande_zonnepanelen: 0, bestaande_batterij_kwh: 0, ems_aanwezig: false,
};

function proefregister() {
  const r = projectregister({
    prijzen: PROEFPRIJZEN, project: 'toets', door: 'de toetssuite', op: '2026-12-03',
  });
  assert.ok(r.ok, `het proefregister kon niet worden gebouwd: ${r.waarom}`);
  return r.register;
}

/* ============================================================================
   M06 · DE DIMENSIONERING STAAT OP DE ONDERGRENS
   ========================================================================== */
describe('de PV-dimensionering rekent op de ondergrens van de dakmeting', () => {
  test('een dak met bandbreedte levert de ONDERgrens als maat, niet de bovengrens', () => {
    assert.equal(DAK_MET_BAND.bandbreedte, true,
      'deze fixture hoort een bandbreedte te hebben, anders meet de toets hieronder niets:\n'
      + 'zonder splitsing plat/schuin zijn onder- en bovengrens gelijk en is elke mutatie '
      + 'op die keuze equivalent.');
    assert.equal(DAK_MET_BAND.kwp_onder, 75.6);
    assert.equal(DAK_MET_BAND.kwp_boven, 100.8);

    const pv = dimensioneerPv({ rapport: RAPPORT_MET_BAND, gegevens: {}, opbrengstPerKwp: 950 });
    assert.equal(pv.ok, true, pv.waarom);
    /* DE KERN VAN DEZE TOETS. "Een offerte op de bovengrens is een offerte op
       het gunstigste geval dat de bron toestaat, en dat is precies wat deze
       keten niet hoort te doen" — businesscase.mjs zegt dat zelf bij deze
       regel. Hier staat het als meting. */
    assert.equal(pv.kwp_totaal, 75.6,
      'de dimensionering hoort de ONDERGRENS te nemen. Gemeten bovengrens: '
      + `${pv.kwp_bovengrens}. Staat hier de bovengrens, dan draagt elke offerte, elke `
      + 'terugverdientijd en elke subsidieaanvraag een vermogen dat op dit dak niet is gemeten '
      + 'maar hoogstens mogelijk.');
    assert.equal(pv.kwp_bovengrens, 100.8, 'de bovengrens hoort er WEL bij te staan, als bandbreedte');
    assert.notEqual(pv.kwp_totaal, pv.kwp_bovengrens,
      'als maat en bovengrens gelijk zijn, meet deze toets niets meer');
    /* EN DE OPBRENGST VOLGT DE MAAT EN NIET DE BOVENGRENS. Zonder deze regel
       zou een mutatie die alleen het kWh-getal op de bovengrens zet, hier
       doorglippen. */
    assert.equal(pv.kwh_per_jaar, Math.round(75.6 * 950),
      'de jaaropbrengst hoort uit de gekozen maat te volgen');
  });

  test('bestaand vermogen wordt van de maat afgetrokken, ook met bandbreedte', () => {
    const pv = dimensioneerPv({
      rapport: RAPPORT_MET_BAND,
      gegevens: { bestaande_zonnepanelen: { waarde: 25 } },
      opbrengstPerKwp: 950,
    });
    assert.equal(pv.kwp_nieuw, Number((75.6 - 25).toFixed(1)),
      'wat er al ligt, kan niet nog een keer worden verkocht');
    assert.equal(pv.kwp_totaal, 75.6, 'het totaal blijft het totaal');
  });
});

/* ============================================================================
   M04 · DE NETTO CONTANTE WAARDE GEBRUIKT DE ANNUÏTEITENFACTOR
   ========================================================================== */
describe('de netto contante waarde disconteert werkelijk', () => {
  test('het bedrag is de GEDISCONTEERDE besparing minus de investering', () => {
    const uit = businesscase({
      rapport: RAPPORT_MET_BAND, gegevens: VOLLEDIG, analyse: { piek_kw: 310 },
      opbrengstPerKwp: 950, register: proefregister(),
    });
    assert.equal(uit.ok, true, uit.waarom);
    const ncw = uit.netto_contante_waarde;
    assert.equal(ncw.toonbaar, true, ncw.waarom);

    /* DE PARAMETERS KOMEN UIT DE UITKOMST — dat zijn de waarden waarmee de
       module werkelijk heeft gerekend — en DE FORMULE STAAT HIER. Dat is het
       hele punt: zou de formule uit de module komen, dan vergelijkt deze toets
       de module met zichzelf. */
    const stap = (wat) => ncw.stappen.find((s) => s.wat === wat);
    const jaren = stap('Beschouwingsperiode').waarde;
    const voet = stap('Disconteringsvoet').waarde;
    const investering = stap('Investering').waarde;
    const besparing = stap('Besparing per jaar').waarde;
    assert.ok(jaren > 1 && voet > 0,
      `een beschouwingsperiode van ${jaren} jaar bij ${voet} maakt de factor zinloos`);

    /* De contante waarde van een gelijke jaarlijkse stroom, met de hand:
       (1 − (1 + i)^−n) ÷ i. Bij 15 jaar en 6 % is dat 9,712 — tegenover een
       NOMINALE som van 15. Het verschil is ruim 35 %, en altijd in de gunstige
       richting als de factor wegvalt. */
    const factor = (1 - ((1 + voet) ** -jaren)) / voet;
    assert.ok(factor < jaren,
      `de annuïteitenfactor (${factor.toFixed(3)}) hoort KLEINER te zijn dan de periode (${jaren}); `
      + 'is hij dat niet, dan disconteert deze formule niet');

    assert.equal(ncw.bedrag, Math.round(besparing * factor - investering),
      'DE NCW HOORT DE GEDISCONTEERDE BESPARING MINUS DE INVESTERING TE ZIJN.\n'
      + `Gemeten: ${ncw.bedrag}. Met de factor: ${Math.round(besparing * factor - investering)}. `
      + `Zonder discontering (de nominale som) zou er ${Math.round(besparing * jaren - investering)} `
      + 'staan — en dat verschil is precies wat een klant op tafel krijgt.');

    /* EN DE AFGEDRUKTE FACTOR HOORT DEZELFDE TE ZIJN. Een module die met de
       nominale som rekent en de juiste factor afdrukt, is erger dan een module
       die fout rekent: het document spreekt zichzelf dan tegen zonder dat het
       opvalt. */
    assert.equal(stap('Annuïteitenfactor').waarde, Number(factor.toFixed(3)),
      'de afgedrukte annuïteitenfactor hoort de factor te zijn waarmee is gerekend');
  });

  test('de gevoeligheid voor de disconteringsvoet beweegt de goede kant op', () => {
    const uit = businesscase({
      rapport: RAPPORT_MET_BAND, gegevens: VOLLEDIG, analyse: { piek_kw: 310 },
      opbrengstPerKwp: 950, register: proefregister(),
    });
    const rijen = (uit.gevoeligheid || []).filter((g) => g.aanname === 'disconteringsvoet');
    assert.ok(rijen.length >= 2,
      'er horen minstens twee disconteringsvoeten te zijn, anders is er geen gevoeligheid');
    /* EEN HOGERE DISCONTERINGSVOET GEEFT EEN LAGERE CONTANTE WAARDE. Wie dat
       omdraait, heeft de factor niet in de formule. */
    const gesorteerd = [...rijen].sort((a, b) => a.waarde - b.waarde);
    for (let i = 1; i < gesorteerd.length; i += 1) {
      assert.ok(gesorteerd[i].netto_contante_waarde <= gesorteerd[i - 1].netto_contante_waarde,
        `bij een disconteringsvoet van ${gesorteerd[i].waarde} is de NCW `
        + `${gesorteerd[i].netto_contante_waarde} en bij ${gesorteerd[i - 1].waarde} is zij `
        + `${gesorteerd[i - 1].netto_contante_waarde}. Een hogere voet hoort een LAGERE contante `
        + 'waarde te geven; staat het omgekeerd, dan zit de factor niet in de formule.');
    }
  });
});

/* ============================================================================
   M01 · DE SUBSIDIE WORDT ÉÉN KEER AFGETROKKEN
   ========================================================================== */
describe('de terugverdientijd trekt de subsidie precies één keer af', () => {
  /* Een invoer die alle drie de SPRILA-posten raakt: zonvermogen, batterij en
     EMS, met een bedrijfsgrootte zodat `subsidiebedrag()` een bedrag oplevert.
     Zonder subsidie is de mutatie namelijk equivalent — `sBoven` is dan nul en
     twee keer nul is nog steeds nul. Dat is de reden dat de bestaande bundel
     haar niet vangt. */
  const INVOER = {
    pv: { kwp: 100, kwh_per_jaar: 95000 },
    batterij: { kwh: 200 },
    ems: true,
    bedrijfsgrootte: 'mkb',
    verbruik: { kwh_per_jaar: 480000, eigengebruiksdeel: 0.35 },
  };

  test('netto-investering = investering min subsidie, één keer', () => {
    const uit = bereken(INVOER, { register: proefregister(), testcontext: true });
    for (const sleutel of ['investeringsindicatie', 'besparing', 'subsidiebedrag', 'terugverdientijd']) {
      assert.equal(uit[sleutel].toonbaar, true, `${sleutel} is niet toonbaar: ${uit[sleutel].waarom}`);
    }
    const inv = uit.investeringsindicatie.bedrag;
    const sub = uit.subsidiebedrag.bedrag;
    const besp = uit.besparing.bedrag;
    assert.ok(sub > 0,
      'zonder subsidiebedrag is een dubbele aftrek niet te meten — twee keer nul is nul. '
      + 'Deze fixture hoort een SPRILA-bedrag op te leveren.');

    /* MET DE HAND: de netto-investering gedeeld door de besparing van het
       eerste jaar, op één decimaal — de grondslag die de module zelf noemt. */
    const verwacht = Number(((inv - sub) / besp).toFixed(1));
    assert.equal(uit.terugverdientijd.bedrag, verwacht,
      'DE SUBSIDIE HOORT ÉÉN KEER AF TE GAAN.\n'
      + `Gemeten terugverdientijd: ${uit.terugverdientijd.bedrag} jaar. Met één aftrek: `
      + `${verwacht} jaar. Met een dubbele aftrek zou er `
      + `${Number(((inv - sub * 2) / besp).toFixed(1))} jaar staan — een getal dat de klant bij de `
      + 'oplevering niet terugvindt.');

    /* EN DE STAPPEN MOETEN HETZELFDE ZEGGEN. Een terugverdientijd die klopt
       met een stappenlijst die iets anders aftrekt, is niet na te rekenen. */
    const stap = (re) => (uit.terugverdientijd.stappen || []).find((s) => re.test(String(s.wat)));
    const subsidiestap = stap(/subsidie/i);
    assert.ok(subsidiestap,
      'de afgetrokken subsidie hoort als STAP in het document te staan; zonder die regel is de '
      + 'terugverdientijd niet na te rekenen');
    /* HET BEDRAG IN DE STAP IS OPGEMAAKTE TEKST — gemeten: `'€ 17.000'` met
       Nederlandse scheidingstekens. Daarom wordt het GETAL eruit gelezen en
       niet met een getal vergeleken; een parser die daar geen rekening mee
       houdt, leest 17 uit 17.000. */
    const uitTekst = Number(String(subsidiestap.getal ?? subsidiestap.waarde)
      .replace(/[^0-9,.-]/g, '').replace(/\./g, '').replace(',', '.'));
    assert.equal(uitTekst, sub,
      `de afgetrokken subsidie in de stappenlijst (${subsidiestap.getal ?? subsidiestap.waarde}) hoort `
      + `hetzelfde bedrag te zijn als het subsidiebedrag (${sub})`);
  });

  test('zonder positieve besparing is er geen terugverdientijd maar een reden', () => {
    /* De omgekeerde kant van M02. Een opstelling die zich niet terugverdient,
       hoort dat te ZEGGEN; de formule zou anders door een niet-positief getal
       delen en een negatieve of oneindige tijd afdrukken. */
    const uit = bereken({
      ...INVOER,
      /* Een teruglevertarief hoger dan het afnametarief maakt eigen gebruik
         onvoordelig; hier wordt de besparing gedrukt met een extreem laag
         afnametarief. */
      verbruik: { kwh_per_jaar: 1000, eigengebruiksdeel: 0.01 },
    }, {
      register: projectregister({
        prijzen: { ...PROEFPRIJZEN, elektriciteitstarief_afname_per_kwh: 0.001, teruglevertarief_per_kwh: 0.0005 },
        project: 'toets-negatief', door: 'de toetssuite', op: '2026-12-03',
      }).register,
      testcontext: true,
    });
    const t = uit.terugverdientijd;
    if (t.toonbaar) {
      assert.ok(t.bedrag > 0,
        `een toonbare terugverdientijd hoort positief te zijn; gemeten ${t.bedrag}. Een negatieve `
        + 'of oneindige terugverdientijd in een klantdocument is erger dan een weigering.');
    } else {
      assert.ok(t.waarom && t.waarom.length > 20,
        'een weigering hoort haar reden te noemen, zodat de lezer weet wat er aan te leveren is');
    }
  });
});

/* ============================================================================
   M05 · HET EIGENGEBRUIKSDEEL BLIJFT ONDER DE FYSIEKE BOVENGRENS
   ----------------------------------------------------------------------------
   Deze mutatie werd al door de bestaande bundel gevangen; de toets staat hier
   omdat zij de EIGENSCHAP vastlegt in plaats van een getal, en omdat zij het
   geval meet waarin de bovengrens werkelijk BINDEND is. In de bestaande
   fixture is de bovengrens 100 % en bindt zij niet.
   ========================================================================== */
describe('het eigengebruiksdeel blijft onder de grens die twee jaartotalen toestaan', () => {
  test('bij meer opwek dan verbruik bindt de bovengrens, en die wordt niet overschreden', () => {
    /* 50.000 kWh verbruik tegen 200.000 kWh opwek: hoogstens een kwart van de
       opwek kan zelf worden gebruikt. De ontwerpaanname is hoger; de laagste
       van de twee hoort te gelden. */
    const eg = eigengebruik({
      gegevens: { jaarverbruik_kwh: { waarde: 50000 } },
      pvuitkomst: { kwh_per_jaar: 200000 },
    });
    assert.equal(eg.bovengrens_uit_jaartotalen, 0.25);
    assert.ok(eg.deel <= eg.bovengrens_uit_jaartotalen,
      `het eigengebruiksdeel (${eg.deel}) hoort niet boven de fysieke bovengrens `
      + `(${eg.bovengrens_uit_jaartotalen}) te liggen. Wie 200 MWh opwekt en 50 MWh verbruikt, kan `
      + 'onmogelijk meer dan een kwart zelf gebruiken — en de hele zonbusinesscase hangt aan dit deel.');
    assert.equal(eg.deel, 0.25, 'hier is de bovengrens bindend en dus de uitkomst');
    assert.ok(eg.voorbehoud, 'twee jaartotalen zeggen niets over gelijktijdigheid, en dat hoort erbij');
  });

  test('bij meer verbruik dan opwek bindt de ontwerpaanname', () => {
    const eg = eigengebruik({
      gegevens: { jaarverbruik_kwh: { waarde: 480000 } },
      pvuitkomst: { kwh_per_jaar: 71820 },
    });
    assert.equal(eg.bovengrens_uit_jaartotalen, 1);
    assert.equal(eg.deel, AANNAMES.eigengebruikZonderData.waarde,
      'als de bovengrens niet bindt, hoort de ontwerpaanname te gelden en niet 100 %');
    assert.ok(eg.deel < 1, 'een eigengebruiksdeel van 100 % zonder kwartierdata is geen aanname maar een wens');
  });
});

/* ============================================================================
   DE ANKERWACHT — WAT DIT GAT KAN LATEN TERUGKOMEN ZONDER DAT IEMAND HET ZIET
   ----------------------------------------------------------------------------
   G-03325e4d IS EEN GAT IN HET BEWIJS EN NIET IN DE CODE, en daarom kan hij
   terugkomen zonder dat er één regel rekenkunde verandert. Twee manieren, en
   beide zijn in deze repository al voorgekomen:

     1. HET ANKER VERLOOPT. B08 muteerde een regel in render.mjs die daar niet
        meer stond; K09 muteerde een regel die naar omgeving.js was verhuisd.
        Het harnas meldt zo'n mutatie als OVERLEVER — dus als een gat in de
        toetsen — en de aandacht gaat naar de verkeerde kant. Draagt M04 straks
        een anker dat businesscase.mjs niet meer heeft, dan staat de
        annuïteitenfactor weer ongemeten en leest de uitslag als een testgat.
     2. DE REKENMUTATIE VERDWIJNT EN DE POORTMUTATIES BLIJVEN. Dat is de stand
        die dit gat beschrijft: K16, K22 en K23/Q02 raken alle drie de
        PRIJSpoort — mag deze post, is hij goedgekeurd, mag hij naar buiten —
        en geen van drieën de rekenkunde.

   DE BESTAANDE ANKERWACHT DEKT DEZE MUTATIES NIET. Gemeten op 6 december 2026:
   `scripts/test/oplevering-consistentie.test.mjs` heeft een ankertoets, en die
   loopt over `KLASSEN_63` — niet over `AANVULLENDE_MUTATIES`, waar M01 tot M07
   staan. De bundelcontrole dáár dekt beide lijsten; de ANKERcontrole één.

   ──────────────────── WAT HIERONDER EEN EIGENSCHAP IS ──────────────────────
   GEEN AANTAL EN GEEN VINDPLAATS. Er staat hier niet "zeven rekenmutaties" en
   niet "M04 muteert regel 486 van businesscase.mjs". Wat er staat is het
   ONDERSCHEID dat dit gat benoemt: een POORTmutatie doodt een VOORWAARDE
   (`if (…)` → `if (false)`), een REKENmutatie verschuift een BEWERKING. Dat
   onderscheid is uit de mutatie zelf te lezen en veroudert niet wanneer er een
   achtste bijkomt. De tellingen worden AFGEDRUKT en niet vastgelegd.
   ========================================================================== */

/** Haalt `if (` en de buitenste haakjes weg: wat blijft staan is de bewerking. */
function isVoorwaardedoder(naar) {
  return /^\s*(\}\s*else\s+)?if\s*\(\s*(false|true)\s*\)/.test(naar);
}

/** Draagt deze tekst een rekenkundige bewerking, en niet alleen een naam? */
function heeftBewerking(tekst) {
  return /[*/]|\s[+-]\s|Math\.(min|max|round|abs|floor|ceil|pow|sqrt)\(/.test(tekst);
}

/**
 * Een REKENmutatie: zij doodt geen voorwaarde en zij verschuift een bewerking.
 *
 * BEIDE KANTEN MOETEN EEN BEWERKING DRAGEN. Een mutatie die een bewerking door
 * een constante vervangt, zou anders als rekenmutatie lezen terwijl zij de
 * rekenkunde WEGHAALT in plaats van verschuift — en dan meet de toets eronder
 * of de module nog rekent, niet of zij goed rekent.
 */
function isRekenmutatie(m) {
  if (m.overslaan) return false;
  if (isVoorwaardedoder(m.naar)) return false;
  return heeftBewerking(m.van) && heeftBewerking(m.naar);
}

describe('de mutatiedekking raakt de rekenkunde en niet alleen de prijspoort', () => {
  const draaiend = AANVULLENDE_MUTATIES.filter((m) => !m.overslaan);
  const rekenend = AANVULLENDE_MUTATIES.filter(isRekenmutatie);

  test('er is minstens één mutatie die een BEWERKING verschuift in plaats van een voorwaarde te doden', () => {
    console.log(`  rekenmutaties: ${rekenend.length} van de ${draaiend.length} draaiende mutaties`);
    console.log(`  ${rekenend.map((m) => m.id).join(', ') || '—'}`);
    assert.ok(rekenend.length > 0,
      'elke draaiende mutatie in deze lijst doodt een voorwaarde. Dat is precies de stand die '
      + 'G-03325e4d beschrijft: de dekking raakt de prijspoort — mag deze post, is hij '
      + 'goedgekeurd, mag hij naar buiten — en niet de rekenkunde. Een goedgekeurde prijs die '
      + 'verkeerd wordt vermenigvuldigd, levert een niveau-3-businesscase met een bedrag dat '
      + 'niemand kan narekenen, en geen van de poortmutaties zou dat merken.');
  });

  test('de rekenmutaties staan niet alle in één module', () => {
    const bestanden = [...new Set(rekenend.map((m) => m.bestand))];
    console.log(`  rekenkernmodules onder mutatie: ${bestanden.join(', ')}`);
    assert.ok(bestanden.length > 1,
      `alle rekenmutaties staan in ${bestanden[0] || 'geen enkel bestand'}. De rekenkunde van `
      + 'niveau 3 ligt over meer dan één module — de terugverdientijd en het intervalrekenen in '
      + 'de financiële laag, de annuïteitenfactor, het eigengebruiksdeel en de dimensionering in '
      + 'de businesscase — en dekking op één module laat de andere ongemeten.');
  });

  test('elk anker staat PRECIES ÉÉN keer in zijn bestand', () => {
    /* NUL TREFFERS LEEST ALS EEN OVERLEVER en TWEE verandert een andere plek
       dan bedoeld. Beide maken van een geslaagde reparatie een valse uitslag. */
    let gewogen = 0;
    for (const m of draaiend) {
      const pad = join(WORTEL, m.bestand);
      assert.ok(existsSync(pad),
        `mutatie '${m.id}' wijst naar '${m.bestand}' en dat bestand bestaat niet`);
      const n = readFileSync(pad, 'utf8').split(m.van).length - 1;
      assert.equal(n, 1,
        `het anker van '${m.id}' komt ${n} keer voor in ${m.bestand}. Bij nul treffers landt de `
        + 'mutatie niet en meldt het harnas een OVERLEVER die niets met de toetsen te maken heeft '
        + '— zo is B08 hier eerder als testgat gelezen terwijl de code was verhuisd. Bij twee '
        + 'treffers verandert de mutatie een andere plek dan bedoeld.');
      gewogen += 1;
    }
    console.log(`  ankers nagemeten: ${gewogen}`);
  });

  test('elke mutatie verandert werkelijk iets, en noemt een bundel die bestaat', () => {
    for (const m of draaiend) {
      assert.notEqual(m.naar, m.van,
        `mutatie '${m.id}' vervangt de tekst door zichzelf; zij kan nooit rood worden`);
      assert.ok(Array.isArray(m.bundels) && m.bundels.length > 0,
        `mutatie '${m.id}' noemt geen bundel, en draait dus tegen een lege opdracht`);
    }
  });
});
