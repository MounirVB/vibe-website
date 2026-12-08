/* ============================================================================
   "PORTEFEUILLE: DYNAMISCH" — OP DE ECHTE MOTOR GEMETEN, NIET AANGENOMEN
   ----------------------------------------------------------------------------
   §30 zegt over een portefeuillerapportage één woord: "dynamisch". Dat woord
   geeft geen band, en zolang dat het hele antwoord was, bestond de eis in de
   code uitsluitend als het ONTBREKEN van een eis. `dynamischeBladregel()` in
   contracten.mjs maakt er een regel van zonder één getal te verzinnen: zij
   vergelijkt METINGEN bij verschillende omvangen. Deze toets is wat die regel
   op de ECHTE motor legt.

   WAT ER AL BESTOND, EN DUS HIER NIET OPNIEUW WORDT GEBOUWD. `binnenBladgrens()`
   heeft wél een functionele aanroeper: `bladkeuring.mjs` legt hem tegen het
   bladaantal van de GERENDERDE PDF, en `test/bladgrens-naad.test.mjs` pint die
   aanroeper vast. Dat is een strikt betere plek dan de renderer — daar is het
   bladaantal een schatting en in de PDF een feit. Een tweede aanroep ernaast
   zou de zwakste van de twee worden; zij staat er daarom niet.

   DE EERDERE METING DIE "NIET DYNAMISCH" CONCLUDEERDE, MAT DE EIGEN INVOER.
   Gemeten met een objectlijst zonder kenmerkkolommen levert deze motor bij
   1, 2, 3, 12 en 40 objecten hetzelfde document: 11 inhoudsbladen, dezelfde
   tabelrijen. Dat is juist en het is geen uitspraak over de motor — zonder
   dakoppervlak, vloeroppervlak, bouwjaar of label is geen pand RANGSCHIKBAAR
   (portefeuille.mjs, RANGSCHIKDREMPEL), en dan zet het document met recht geen
   volgorde neer. Deze toets meet daarom de KOPPELING: met kenmerken beweegt de
   lengte mee, zonder kenmerken niet, en in dat tweede geval zegt het document
   waarom.

   GEEN NETWERK. `lokaleBronnen()` levert uit de repository en de objectlijst
   komt uit deze toets zelf.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { verzamelFeiten, stelSamen, lokaleBronnen } from '../engine.mjs';
import { kernSecties, bladenVoor, hoogteVanModule } from '../render.mjs';
import {
  dynamischeBladregel, BLADSTAND, PARAGRAAF30, VASTGOEDTYPEN, BLADREGEL_ZONDER_GETAL,
} from '../contracten.mjs';
import { bladgrensVan, bladgrensBevinding, typeUitOmslag } from '../bladkeuring.mjs';

const KOP = 'straat,huisnummer,postcode,plaats,naam,dakoppervlak,vloeroppervlak,bouwjaar,energielabel';
const LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
const MET_KENMERKEN = (n) => `Utrechtseweg,${300 + n},6812AR,Arnhem,Pand ${n},${800 + n * 37},`
  + `${1500 + n * 60},${1970 + (n % 40)},${LABELS[n % 7]}`;
const ZONDER_KENMERKEN = (n) => `Utrechtseweg,${300 + n},6812AR,Arnhem,Pand ${n},,,,`;

const BRONNEN = lokaleBronnen();

async function meetPortefeuille(aantal, rij) {
  const csv = [KOP, ...Array.from({ length: aantal }, (_, i) => rij(i))].join('\n');
  const feiten = await verzamelFeiten(
    {
      vastgoedtype: 'portefeuille', gemeente: 'Arnhem',
      portefeuille_csv: csv, portefeuille_naam: 'toetslijst',
    },
    BRONNEN,
  );
  const rapport = stelSamen(feiten);
  assert.equal(rapport.status, 'GEREED', `omvang ${aantal}: ${rapport.waarom || ''}`);
  const module = rapport.modules.find((m) => m.sleutel === 'portefeuille');
  return {
    omvang: aantal,
    bladen: bladenVoor(kernSecties(rapport)).length,
    moduleMm: Math.round(hoogteVanModule(module)),
    rangschikbaar: (feiten.portefeuille.panden || [])
      .filter((p) => p.prioriteit?.rangschikbaar).length,
    module,
  };
}

describe('de lengte van een portefeuillerapportage beweegt mee met de omvang', () => {
  test('met kenmerken in de lijst: de regel is GEMETEN en gehaald', async () => {
    const metingen = [];
    for (const n of [1, 5, 10, 40]) metingen.push(await meetPortefeuille(n, MET_KENMERKEN));

    /* EERST HET MECHANISME. Elk pand is rangschikbaar, dus de voorrangstabel
       groeit werkelijk mee tot aan haar eigen plafond. Zonder deze regel zou
       een lengte die om een heel andere reden verschilt, de regel ook halen —
       en dan meet de regel niet wat zij belooft. */
    assert.deepEqual(metingen.map((m) => m.rangschikbaar), [1, 5, 10, 40],
      `rangschikbaar per omvang: ${JSON.stringify(metingen.map((m) => m.rangschikbaar))}`);
    assert.ok(
      metingen[0].moduleMm < metingen[1].moduleMm && metingen[1].moduleMm < metingen[2].moduleMm,
      `de portefeuillemodule groeit niet mee: ${metingen.map((m) => `${m.omvang}→${m.moduleMm}mm`).join(', ')}`,
    );

    const r = dynamischeBladregel(metingen.map(({ omvang, bladen }) => ({ omvang, bladen })));
    assert.equal(r.gemeten, true, r.waarom);
    assert.equal(r.ok, true,
      `${r.waarom} · gemeten: ${metingen.map((m) => `${m.omvang} objecten → ${m.bladen} bladen `
        + `(${m.moduleMm} mm)`).join(', ')}`);
    /* MELDT EN BLOKKEERT NIET: §30 verbiedt in dezelfde paragraaf om voor een
       paginagetal informatie weg te halen. */
    assert.equal(r.blokkerend, false);
    /* De gemeten bladaantallen staan in de uitvoer en NIET in een gelijkheid.
       De bladindeling is een eigenschap van de opmaak; zij mag veranderen
       zonder dat deze regel iets anders betekent. Vandaar ">= 2 verschillende"
       en geen vaste 11 en 12. */
    assert.ok(r.bladen.length >= 2, JSON.stringify(r));
    assert.deepEqual(r.omvangen, [1, 5, 10, 40]);
  });

  test('ZONDER kenmerken beweegt de lengte niet — en het document zegt waarom', async () => {
    const metingen = [];
    for (const n of [1, 40]) metingen.push(await meetPortefeuille(n, ZONDER_KENMERKEN));

    /* DE ANDERE KANT VAN DE KOPPELING. Geen kolom om op te rangschikken, dus
       geen pand rangschikbaar, dus bij elke omvang hetzelfde document. */
    assert.deepEqual(metingen.map((m) => m.rangschikbaar), [0, 0]);
    const r = dynamischeBladregel(metingen.map(({ omvang, bladen }) => ({ omvang, bladen })));
    assert.equal(r.gemeten, true);
    assert.equal(r.ok, false,
      `zonder kenmerken verschilt de lengte tóch: ${JSON.stringify(metingen.map((m) => m.bladen))}`);

    /* EN HET DOCUMENT ZWIJGT ER NIET OVER. De module zet geen volgorde neer die
       zij niet kan onderbouwen, en zegt dat in een voorbehoud. Zonder deze
       regel zou "de lengte beweegt niet mee" een bevinding zijn over een
       document dat juist het eerlijke antwoord geeft. */
    const voorbehouden = (metingen[1].module.blokken || [])
      .filter((b) => b.soort === 'voorbehoud').map((b) => b.kop).join(' | ');
    assert.match(voorbehouden, /volgorde/i,
      `de portefeuillemodule meldt niet dat zij niet kan rangschikken: ${voorbehouden}`);
  });

  test('één omvang is GEEN meting, en de regel zegt dat ook', async () => {
    const een = await meetPortefeuille(1, MET_KENMERKEN);
    const r = dynamischeBladregel([{ omvang: een.omvang, bladen: een.bladen }]);
    assert.equal(r.gemeten, false);
    assert.equal(r.ok, true, 'niet gemeten is geen afkeuring');
    assert.match(r.waarom, /NIET GEMETEN/);
  });
});

/* ==========================================================================
   DE GEVOLGEN VAN DE GROEPSINDELING, VIA DE ECHTE AANROEPER
   --------------------------------------------------------------------------
   `bladgrensVan()` in bladkeuring.mjs is de functionele aanroeper van
   `binnenBladgrens()`. Hij leest het type van de OMSLAG van de PDF, dus deze
   toets legt de indeling van §30 langs precies de weg waar zij in de poort
   terechtkomt — en niet langs een eigen aanroep van het contract.
   ========================================================================== */
const omslagVan = (type) => `Vibe Energy\n${VASTGOEDTYPEN[type].label.toUpperCase()}\n`
  + `Proefdocument\n${VASTGOEDTYPEN[type].label} · 6812AR Arnhem\nOPGEMAAKT\nGELDIG TOT\n`;

describe('de poort ziet een portefeuillerapportage als §30-genoemd zonder getal', () => {
  for (const type of ['portefeuille', 'corporatiebezit']) {
    test(`'${type}': de omslag leest, de groep is ZONDER_GETAL, en §30 wordt geciteerd`, () => {
      assert.equal(typeUitOmslag(omslagVan(type)).type, type);
      const u = bladgrensVan(omslagVan(type), 16);
      assert.equal(u.type, type);
      assert.equal(u.stand, BLADSTAND.NIET_GETOETST);
      assert.equal(u.paragraaf30, PARAGRAAF30.ZONDER_GETAL,
        `'${type}' valt in groep ${u.paragraaf30}; §30 noemt een portefeuillerapportage wél, `
        + 'zonder getal');
      assert.equal(u.grens, null, 'er is geen band, en er wordt er geen verzonnen');
      assert.ok(u.waarom.includes(BLADREGEL_ZONDER_GETAL[type]),
        `de melding citeert §30 niet: ${u.waarom}`);
      /* En de melding beweert NIET meer dat §30 dit type niet noemt. */
      assert.equal(/noemt geen paginabereik/.test(u.waarom), false, u.waarom);
      /* GEEN BEVINDING: er is niets te melden waar §30 geen band geeft. Een
         LET_OP per document voor "hier is geen band" is ruis. */
      assert.equal(bladgrensBevinding(u, 16), null);
    });
  }

  /* OMGEDRAAID OP 5 DECEMBER 2026. Deze test eiste NIET_GENOEMD voor
     `kantoorpand`, en legde daarmee vast dat drie van de twaalf commerciële
     voorbeelden tegen geen band werden gelegd. Een kantoorpand is een
     bedrijfspand en §30 noemt dat bereik; zie `BLADSOORT` in contracten.mjs.
     Wat deze test nog wél toetst, is dat de keuring dat ook op de OMSLAG ziet
     en niet alleen in de contractfunctie. */
  test('een kantoorpand leest van de omslag als bedrijfspand van §30', () => {
    const u = bladgrensVan(omslagVan('kantoorpand'), 16);
    assert.equal(u.type, 'kantoorpand', 'de omslag blijft het eigen type noemen');
    assert.equal(u.paragraaf30, PARAGRAAF30.MET_GETAL);
    assert.deepEqual({ ...u.grens }, { min: 6, max: 9 });
    assert.equal(u.stand, BLADSTAND.BOVEN_STREEF, `gemeten ${u.inhoud} inhoudsbladen`);
  });

  test('een type MET een band wordt nog steeds echt getoetst', () => {
    const u = bladgrensVan(omslagVan('bedrijfspand'), 16);
    assert.equal(u.paragraaf30, PARAGRAAF30.MET_GETAL);
    assert.deepEqual({ ...u.grens }, { min: 6, max: 9 });
    /* 16 bladen is 15 inhoudsbladen tegen een band van 6–9: een MELDING, geen
       afkeuring. Het getal staat hier als bewijsmateriaal in de uitvoer; de
       eis is de STAND en niet de lengte van dit proefdocument. */
    assert.equal(u.stand, BLADSTAND.BOVEN_STREEF, `gemeten ${u.inhoud} inhoudsbladen`);
    assert.equal(u.blokkerend, false);
    assert.ok(bladgrensBevinding(u, 16), 'een stand boven de streefwaarde levert geen melding');
  });
});
