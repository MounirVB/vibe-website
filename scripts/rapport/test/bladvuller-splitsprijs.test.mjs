/* ============================================================================
   TOETS — DE PRIJS VAN EEN SPLITSING MAG MAAR ÉÉN KEER WORDEN GEREKEND
   ----------------------------------------------------------------------------
   WAAROM DIT BESTAND BESTAAT. `splitsBlok()` knipt een lijstblok op een
   itemgrens en geeft de delen terug. Elk deel draagt zijn eigen VASTE prijs —
   de koprij van de tabel, de kop van het blok — en dat is juist zolang die
   delen op verschillende bladen staan.

   Maar de vuller voegt de delen die hij NIET in het gat kwijt kan weer samen
   tot één blok, zodat hij ze opnieuw tegen een vol blad kan beoordelen. Daar
   ging het mis: de hoogte van dat samengevoegde blok was de SOM van de
   deelhoogtes, en die som bevat de vaste prijs k keer.

   GEMETEN GEVOLG op voorbeeld 07 (Vijzelstraat 68, kantoorpand), met de
   browsermeting van 6 december 2026. De kansentabel meet 201,7 mm — 26,6 vast,
   156,5 aan rijen, 18,6 voet. Gesplitst op een gat van 60 mm levert zij acht
   delen die samen 387,9 mm meten: 186,2 mm die niemand ooit afdrukt. De vuller
   zette dat samengevoegde restblok als ÉÉN plaatsing van 390 mm op blad 4 van
   een document van tien bladen in een band die er negen toestaat; `pdftotext`
   mat op datzelfde blad 191 mm. Dat blad was voor driekwart vrij en bleef
   dicht, omdat de vuller dacht dat het vol was.

   EN DE MEETWAARDEN REISDEN NIET MEE. Het samengevoegde restblok kreeg geen
   `items` terug, dus een tweede splitsing van dat blok viel terug op de ruwe
   tekenschatting `(hoogteVan(blok) - 12) / n` — dezelfde terugval die eerder de
   rekenreeks van Westblaak 100 op vier stappen afkapte en 97,5 mm liet liggen.

   WAT DEZE TOETS MEET, EN WAT ZIJ MET OPZET NIET MEET. Zij pint geen
   bladaantal, geen millimeter en geen vindplaats. Zij meet drie
   EIGENSCHAPPEN:

     1. de delen van een gesplitst blok, weer samengevoegd, hebben de hoogte
        van het ORIGINEEL — niet de som van de delen;
     2. een plaatsing die uit splitsbare blokken bestaat, wordt nooit hoger
        begroot dan het bladbudget van de vuller;
     3. de gemeten itemhoogtes overleven een splitsing, zodat een tweede
        splitsing van hetzelfde blok nog met de meting rekent.

   ZONDER DE REPARATIE VALT ZIJ OM. Gemeten op 6 december 2026: met
   `voegDelenSamen()` terug op de som van de deelhoogtes falen de toetsen 1 en
   2; met `splitsBlok()` terug op een teruggave zonder `items` faalt toets 3.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { bladenVoor, splitsBlok, BLADVULLER_BUDGET_MM } from '../render.mjs';
import { BLADVLAK_BUDGET_MM } from '../bladkeuring.mjs';

/* De GEMETEN rijhoogtes van de kansentabel van voorbeeld 07, zoals de browser
   ze op 6 december 2026 opgaf. Onregelmatige rijen zijn hier wezenlijk: met
   negen gelijke rijen valt het verschil tussen de som en het origineel toevallig
   anders uit, en dan meet deze bundel een gelijkmatige tabel in plaats van een
   echte. */
const GEMETEN_REEKS = [20.25, 15.06, 15.06, 15.06, 18.59, 27.88, 30.65, 15.06, 14.92];
/* TWEE KEER DIE REEKS, en dat is geen opsmuk. Een tabel die in TWEE delen gaat,
   laat één deel over en dan voegt `voegDelenSamen()` niets samen: de
   dubbeltelling begint bij DRIE delen. De rapportages hebben zulke tabellen —
   de bronnentabel van een gebiedsrapportage draagt achttien regels — en met
   één reeks zou deze bundel de fout alleen in haar milde vorm zien. */
const RIJHOOGTES = [...GEMETEN_REEKS, ...GEMETEN_REEKS];
const VAST = 26.6;   // de kop van het blok plus de koprij van de tabel
const VOET = 18.6;
const TABELHOOGTE = VAST + RIJHOOGTES.reduce((n, h) => n + h, 0) + VOET;

function tabelblok() {
  return {
    soort: 'tabel', kop: 'Gebruikte bronnen', kolommen: ['Bron', 'Waarvoor'],
    rijen: RIJHOOGTES.map((_, i) => [`bron ${i}`, `waarvoor ${i}`]),
    voet: 'v'.repeat(120),
  };
}

describe('de vaste prijs van een gesplitst deel wordt één keer gerekend', () => {
  test('de delen samen zijn hoger dan het origineel — dat is de prijs van splitsen', () => {
    /* De TEGENPROEF, en zij hoort vóór de eis. Zonder haar zou een
       `splitsBlok()` die alles in één deel teruggeeft, elke andere toets in
       deze bundel groen laten staan. */
    const delen = splitsBlok(tabelblok(), TABELHOOGTE, 60, RIJHOOGTES, VOET);
    assert.ok(delen.length > 1, 'een tabel van negen rijen hoort op een gat van 60 mm te breken');
    const som = delen.reduce((n, d) => n + d.hoogte, 0);
    assert.ok(som > TABELHOOGTE,
      `de som van de delen (${som.toFixed(1)}) hoort hoger te zijn dan het origineel `
      + `(${TABELHOOGTE.toFixed(1)}): elk deel draagt zijn eigen koprij`);
  });

  test('elk deel noemt de vaste prijs die het heeft gerekend', () => {
    /* Zonder dit getal kan de vuller de dubbeltelling niet terugdraaien, en
       dan is er geen reparatie mogelijk — alleen een schatting erbovenop. */
    const delen = splitsBlok(tabelblok(), TABELHOOGTE, 60, RIJHOOGTES, VOET);
    for (const d of delen) {
      assert.equal(typeof d.vast, 'number',
        'een deel zonder `vast` laat de aanroeper raden wat de splitsing kostte');
      assert.ok(d.vast > 0, 'een tabel met een koprij heeft een vaste prijs boven nul');
    }
    /* En die prijs, k−1 keer teruggedraaid, geeft het origineel terug. Dat is
       de rekenregel waarop `voegDelenSamen()` staat. */
    const som = delen.reduce((n, d) => n + d.hoogte, 0);
    const terug = som - (delen.length - 1) * delen[0].vast;
    assert.ok(Math.abs(terug - TABELHOOGTE) < 0.5,
      `de delen minus ${delen.length - 1} keer de vaste prijs geeft ${terug.toFixed(1)} mm en het `
      + `origineel is ${TABELHOOGTE.toFixed(1)} mm`);
  });

  test('de gemeten itemhoogtes overleven de splitsing', () => {
    const delen = splitsBlok(tabelblok(), TABELHOOGTE, 60, RIJHOOGTES, VOET);
    const samen = delen.flatMap((d) => {
      assert.ok(Array.isArray(d.items),
        'een deel zonder `items` dwingt een tweede splitsing terug op de tekenschatting');
      return d.items;
    });
    assert.deepEqual(samen.map((h) => Number(h.toFixed(2))), RIJHOOGTES,
      'de itemhoogtes van de delen, achter elkaar, horen de gemeten reeks te zijn');
  });

  test('zonder meting draagt een deel GEEN itemhoogtes — null en niet een schatting', () => {
    /* DRIETALLIG. Zou de schatting hier als `items` terugkomen, dan leest een
       tweede splitsing haar als meting. */
    /* Of zij hier BREEKT, hangt af van de tekenschatting en is niet de vraag:
       de vraag is wat er in `items` staat als zij breekt. Een voorwaarde op het
       aantal delen zou deze toets aan die schatting vastpinnen. */
    const delen = splitsBlok(tabelblok(), TABELHOOGTE, 60, null, VOET);
    for (const d of delen) {
      assert.equal(d.items, null,
        'zonder browsermeting is de itemhoogte NIET GEMETEN, en dat is geen getal');
    }
  });
});

describe('de vuller begroot geen plaatsing boven zijn eigen bladbudget', () => {
  /* Een module met één splitsbare tabel, achter een module die precies zoveel
     ruimte overlaat dat de tabel moet breken. De hoogtes zijn afgeleid van het
     budget en niet vastgepind: verschuift de reserve onder het bladvlak, dan
     verschuift deze opstelling mee. */
  function opstelling() {
    const voor = { sleutel: 'voor', naam: 'Voor', blokken: [{ soort: 'voorbehoud', tekst: 'a'.repeat(200) }] };
    const tabel = { sleutel: 'tabel', naam: 'Tabel', blokken: [tabelblok()] };
    const KOP = 13;
    /* Laat een gat van ruim een derde blad over: groot genoeg dat de tabel
       erin breekt, te klein om haar heel te dragen. */
    const hoogteVoor = BLADVULLER_BUDGET_MM - (KOP + VAST + 90);
    const gemeten = {
      voor: hoogteVoor, 'voor#0': hoogteVoor - KOP,
      tabel: KOP + TABELHOOGTE, 'tabel#0': TABELHOOGTE, 'tabel#0@voet': VOET,
    };
    RIJHOOGTES.forEach((h, i) => { gemeten[`tabel#0@${i}`] = h; });
    return { modules: [voor, tabel], gemeten };
  }

  test('de tabel breekt werkelijk — anders meet de eis hieronder niets', () => {
    const { modules, gemeten } = opstelling();
    const bladen = bladenVoor(modules, 0, gemeten);
    const delen = bladen.flat().filter((x) => x.module.sleutel === 'tabel');
    assert.ok(delen.length > 1,
      `de tabel hoort over meer dan één plaatsing te gaan; zij staat nu in ${delen.length}`);
  });

  test('geen enkele plaatsing wordt hoger begroot dan het bladbudget', () => {
    /* DIT IS DE EIGENSCHAP DIE DE DUBBELTELLING ZICHTBAAR MAAKT. Een plaatsing
       die uit SPLITSBARE blokken bestaat, kan altijd kleiner worden gemaakt;
       dat zij boven het budget wordt begroot, kan dus alleen een rekenfout
       zijn. Een onsplitsbaar blok dat zelf hoger is dan een blad valt hier
       buiten: dat is een ontwerpprobleem en geen rekenfout, en de PDF-poort
       meldt het. */
    const { modules, gemeten } = opstelling();
    for (const groep of bladenVoor(modules, 0, gemeten)) {
      for (const x of groep) {
        if (!Array.isArray(x.blokken)) continue;
        const splitsbaarDeel = x.blokken.every(
          (b) => Array.isArray(b.rijen) || Array.isArray(b.stappen) || Array.isArray(b.regels));
        if (!splitsbaarDeel) continue;
        assert.ok(x.hoogteMm <= BLADVULLER_BUDGET_MM + 0.5,
          `een plaatsing van '${x.module.sleutel}' wordt begroot op ${Math.round(x.hoogteMm)} mm `
          + `terwijl het bladbudget ${BLADVULLER_BUDGET_MM} mm is. De blokken erin zijn splitsbaar, `
          + 'dus dit is geen te groot blok maar een te hoog getal — de vaste prijs van een '
          + 'gesplitst deel is meer dan één keer geteld');
      }
    }
  });

  test('de begrote hoogte van alle delen samen blijft binnen het origineel plus de koppen', () => {
    /* ======================================================================
       DE BOVENGRENS WORDT UIT DE OPSTELLING GEREKEND EN NIET OPGESCHREVEN.

       Wat de vuller mag begroten is: de tabel zelf, plus per PLAATSING een
       modulekop, plus per STUK na het eerste een koprij. Die twee aantallen
       zijn niet hetzelfde — één plaatsing kan twee stukken van dezelfde tabel
       dragen — en daarom worden ze beide uit de uitkomst geteld in plaats van
       uit elkaar afgeleid. Alles boven die som is dubbel gerekend.
       ================================================================== */
    const { modules, gemeten } = opstelling();
    const delen = bladenVoor(modules, 0, gemeten).flat()
      .filter((x) => x.module.sleutel === 'tabel');
    const begroot = delen.reduce((n, x) => n + x.hoogteMm, 0);
    const stukken = delen.reduce((n, x) => n + (Array.isArray(x.blokken) ? x.blokken.length : 1), 0);
    const KOP = 13;
    /* DE SPELING IS DE BLOKSCHALING EN GEEN AFRONDING. `schaalVoor()` rekt de
       blokken op tot de gemeten modulehoogte, om de marges tussen de blokken
       mee te nemen die `getBoundingClientRect()` niet geeft. Dat is bij deze
       opstelling ruim een half procent. Eén procent is daar ruim boven en ligt
       twee ordes onder de dubbeltelling die deze toets moet vangen: die was op
       voorbeeld 07 186 mm op een blok van 202. */
    const speling = (KOP + TABELHOOGTE) * 0.01;
    const grens = TABELHOOGTE + delen.length * KOP + (stukken - 1) * VAST + speling;
    assert.ok(begroot <= grens,
      `de tabel staat in ${delen.length} plaatsing(en) en ${stukken} stuk(ken) en wordt samen op `
      + `${Math.round(begroot)} mm begroot; de bovengrens is ${Math.round(grens)} mm — de tabel `
      + `(${Math.round(TABELHOOGTE)}) plus een modulekop per plaatsing plus een koprij per extra stuk`);
  });
});

/* ============================================================================
   DE RESERVE ONDER HET BLADVLAK — EEN GROOTHEID EN GEEN GETAL
   ----------------------------------------------------------------------------
   De vuller vult hoogstens `BLADVULLER_BUDGET_MM` van een bladvlak dat
   `BLADVLAK_BUDGET_MM` hoog is. Het verschil is de reserve voor het verschil
   tussen meetmoment en printmoment, en zij is afgeleid uit de GEMETEN
   bovengrens van de post die de blokmeting niet draagt: de witruimte tussen
   twee secties op hetzelfde blad.

   DEZE TOETS PINT DIE WAARDE NIET. Zij meet de drie eigenschappen die er
   werkelijk op staan — de reserve is positief, zij is klein genoeg dat het
   bladvlak niet grotendeels onbenut blijft, en de reeks is van buiten na te
   meten. Een toets met `=== 239` erin zou precies deze ronde hebben
   tegengehouden; die stond er, drie keer, en viel drie keer om.
   ========================================================================== */
describe('de reserve onder het bladvlak is na te meten en niet vastgepind', () => {
  test('de vuller vult minder dan het bladvlak fysiek kan dragen', () => {
    assert.ok(BLADVULLER_BUDGET_MM < BLADVLAK_BUDGET_MM,
      `het budget van de vuller (${BLADVULLER_BUDGET_MM}) hoort onder het fysieke tekstvlak `
      + `(${BLADVLAK_BUDGET_MM}) te liggen: zonder reserve kan een blad overlopen, en dan krijgt `
      + 'de PDF een pagina zonder voetregel');
  });

  test('en de reserve eet geen tiende blad op', () => {
    /* DE ANDERE KANT, want een reserve die groeit tot zij veilig voelt, is een
       document dat een blad langer wordt. De grens is een BREUKDEEL en geen
       millimeter: een reserve boven een tiende blad hoort een meting bij zich
       te hebben en geen gevoel. */
    const reserve = BLADVLAK_BUDGET_MM - BLADVULLER_BUDGET_MM;
    assert.ok(reserve <= BLADVLAK_BUDGET_MM * 0.1,
      `de reserve is ${reserve.toFixed(1)} mm op een bladvlak van ${BLADVLAK_BUDGET_MM.toFixed(1)} `
      + 'mm, meer dan een tiende blad. Over negen bladen is dat bijna een heel vel, en §30 '
      + 'rekent documenten op bladen af');
  });

  test('het budget is van buiten na te meten, zonder een kopie van de vuller', () => {
    const maak = (s) => ({ sleutel: s, naam: s, blokken: [{ soort: 'voorbehoud', tekst: 'x'.repeat(200) }] });
    const mods = [maak('m'), maak('n')];
    const gemeten = { m: 150, 'm#0': 137, n: 150, 'n#0': 137 };
    /* Twee modules van 150 mm: op een krap budget horen zij op twee bladen te
       belanden en op een ruim budget op één. Dat is de EIGENSCHAP dat de optie
       wordt gelezen; er staat geen bladaantal in de eis. */
    const krap = bladenVoor(mods, 0, gemeten, { bladBudgetMm: 160 }).length;
    const ruim = bladenVoor(mods, 0, gemeten, { bladBudgetMm: 320 }).length;
    assert.ok(krap > ruim,
      `een krap bladbudget hoort meer bladen te geven dan een ruim budget (${krap} tegen ${ruim}); `
      + 'is dat niet zo, dan leest de vuller `bladBudgetMm` niet en is de reserve niet na te meten');
  });

  test('zonder opgave rekent de vuller met zijn eigen budget', () => {
    /* De optie is er voor de MEETREEKS en niet om het document elders anders
       te laten rekenen. Zonder opgaaf hoort de uitkomst gelijk te zijn aan de
       uitkomst met de waarde die in de module staat. */
    const maak = (s) => ({ sleutel: s, naam: s, blokken: [{ soort: 'voorbehoud', tekst: 'x'.repeat(200) }] });
    const mods = [maak('a'), maak('b'), maak('c')];
    const gemeten = {};
    for (const s of ['a', 'b', 'c']) { gemeten[s] = 120; gemeten[`${s}#0`] = 107; }
    assert.equal(
      bladenVoor(mods, 0, gemeten).length,
      bladenVoor(mods, 0, gemeten, { bladBudgetMm: BLADVULLER_BUDGET_MM }).length,
      'een aanroeper die niets opgeeft, hoort dezelfde indeling te krijgen als het document',
    );
    assert.equal(
      bladenVoor(mods, 0, gemeten).length,
      bladenVoor(mods, 0, gemeten, { bladBudgetMm: 0 }).length,
      'een ongeldige opgave (nul) is NIET MEEGEGEVEN en geen budget van nul',
    );
  });
});
