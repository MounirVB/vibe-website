/* ============================================================================
   POORT — DE GEOGRAFISCHE HERBEREKENING REKENT WERKELIJK AAN DE GEMETEN VELDEN
   ----------------------------------------------------------------------------
   GEMETEN GAT (§35, regel 6). De geografische laag verzoende het
   gemeenteregister met de profielvoorraad en meldde zelf dat zij de GEMETEN
   velden van een gebiedsprofiel — panden, dakoppervlak, zonvermogen — niet
   opnieuw berekende. De grond die daarbij stond: die metingen staan niet in het
   bewaarde profiel, dus offline hermeten kan niet.

   DIE GROND IS NAGEMETEN EN HALF ONJUIST. De metingen zijn niet apart bewaard,
   maar zij zijn AFLEIDBAAR uit de bewaarde velden: waarde, noemer, route,
   methode en peildatum staan er per veld in, en bij een vervallen veld de
   reden. `metingenUitProfiel()` leest dat terug, `herberekenProfiel()` bouwt
   het profiel er opnieuw uit.

   WAT DEZE POORT MEET, en waarom zij niet op een aantal rust:

   DE EIGENSCHAP "ELK BEWAARD PROFIEL IS REPRODUCEERBAAR". Er staat geen 342 en
   geen 337 in deze toets. Gemeten wordt dat ELK gemeenteprofiel dat in deze
   boom staat op zijn eigen bewaarde `dataversie` uitkomt, en dat er meer dan
   nul zijn — want nul profielen zou deze toets groen maken zonder dat er iets
   is herberekend.

   EN DE NEGATIEVE PROEF STAAT ERNAAST. Een profiel waarvan één stukje
   meetinvoer onleesbaar is gemaakt, MOET op `bewezen: false` komen. Zonder die
   proef zou een afleiding die stilletjes iets anders oplevert hier groen zijn,
   en dan overschrijft de laag een gemeten profiel met een geschat getal.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync, mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  verzoenGeografie, herberekenProfiel, metingenUitProfiel,
  naamdelen, naamInkorting, NAAMBESLUIT,
} from '../lagen.mjs';
import { WORTEL } from '../opslag.mjs';
import { maakGebiedsprofiel } from '../../../rapport/gebiedsprofielen/profiel.mjs';

const PROFIELMAP = join(WORTEL, 'data', 'gebiedsprofielen');
const GEMEENTEMAP = join(PROFIELMAP, 'gemeente');
const REGISTER = join(WORTEL, 'data', 'geo', 'bestuurlijke-gebieden.json');

const bestanden = existsSync(GEMEENTEMAP)
  ? readdirSync(GEMEENTEMAP).filter((f) => f.endsWith('.json')).sort()
  : [];
const leesProfiel = (f) => JSON.parse(readFileSync(join(GEMEENTEMAP, f), 'utf8'));

describe('§35 · de meetinvoer is terug te lezen uit het bewaarde profiel', () => {
  test('er zijn gemeenteprofielen om op te meten', () => {
    /* ZONDER DEZE EIS MEET DE REST NIETS. In een boom zonder profielvoorraad
       zijn alle lussen hieronder leeg en dus groen. */
    assert.ok(bestanden.length > 0,
      'er staat geen enkel gemeenteprofiel in data/gebiedsprofielen/gemeente; '
      + 'dan is deze poort niet gedraaid maar leeggelopen');
  });

  test('ELK bewaard gemeenteprofiel komt uit zijn eigen meetinvoer op dezelfde dataversie', () => {
    const mis = [];
    for (const f of bestanden) {
      const r = herberekenProfiel(leesProfiel(f));
      if (!r.bewezen) mis.push([f, (r.waarom || '').slice(0, 160)]);
    }
    assert.deepEqual(mis, [],
      'deze profielen zijn niet uit hun eigen bewaarde velden te herberekenen; de afleiding '
      + 'in metingenUitProfiel() is dan onvolledig');
  });

  test('een profiel met onleesbaar gemaakte meetinvoer komt op bewezen: false', () => {
    /* DE NEGATIEVE PROEF. `minus` in de methode van de zonpost zegt dat het
       veldvermogen al is afgetrokken; zonder dat woord bouwt de zonladder de
       BRUTO-sport met een andere titel en waarschuwing. Precies dat verschil
       liet 240 van de profielen eerst op een andere dataversie uitkomen. */
    const p = leesProfiel(bestanden[0]);
    const kapot = JSON.parse(JSON.stringify(p));
    const zon = kapot.velden?.zon_geinstalleerd_kwp;
    assert.ok(zon && zon.vervallen === false, 'dit profiel draagt geen zonpost om te verstoren');
    zon.methode = String(zon.methode).replace(' minus ', ' MINUS ');
    const r = herberekenProfiel(kapot);
    assert.equal(r.bewezen, false);
    assert.equal(r.ok, false);
    assert.match(r.waarom, /onvolledig/);
  });

  test('een SOM over deelgebieden komt met zijn eigen reden terug en niet als fout getal', () => {
    const p = leesProfiel(bestanden[0]);
    const som = JSON.parse(JSON.stringify(p));
    som.velden.zon_geinstalleerd_kwp.methode = `som over 10 gemeenteprofielen; per gebied: ${som.velden.zon_geinstalleerd_kwp.methode}`;
    const inv = metingenUitProfiel(som);
    assert.equal(inv.ok, false);
    assert.match(inv.waarom, /SOM over deelgebieden/);
  });
});

describe('§35 · de herberekening volgt het register en neemt niets weg', () => {
  /** Een wegwerpprofielmap met één echt profiel erin. */
  function eigenVoorraad() {
    const map = mkdtempSync(join(tmpdir(), 'herbereken-'));
    mkdirSync(join(map, 'gemeente'), { recursive: true });
    const f = bestanden[0];
    writeFileSync(join(map, 'gemeente', f), readFileSync(join(GEMEENTEMAP, f)));
    const p = leesProfiel(f);
    return { map, bestand: f, profiel: p, code: String(p.gebied.identificatie).replace(/^GM/, '') };
  }

  test('een gewijzigde registernaam wordt herberekend en pas met `schrijf` bewaard', () => {
    const v = eigenVoorraad();
    const register = { per_gemeente: { [v.code]: { naam: `${v.profiel.gebied.naam}-Noord` } } };

    const droog = verzoenGeografie(register, { wortel: v.map });
    assert.equal(droog.herberekening.bijgewerkt.length, 1);
    assert.equal(droog.herberekening.bijgewerkt[0].nu, `${v.profiel.gebied.naam}-Noord`);
    assert.notEqual(droog.herberekening.bijgewerkt[0].dataversie_nu,
      droog.herberekening.bijgewerkt[0].dataversie_was);
    assert.deepEqual(droog.herberekening.geschreven, [],
      'zonder `schrijf` hoort er niets naar schijf te gaan');
    assert.equal(JSON.parse(readFileSync(join(v.map, 'gemeente', v.bestand), 'utf8')).gebied.naam,
      v.profiel.gebied.naam, 'het bestand op schijf is onaangeroerd gebleven');

    const nat = verzoenGeografie(register, { wortel: v.map, schrijf: true });
    assert.equal(nat.herberekening.geschreven.length, 1);
    const na = JSON.parse(readFileSync(join(v.map, 'gemeente', v.bestand), 'utf8'));
    assert.equal(na.gebied.naam, `${v.profiel.gebied.naam}-Noord`);
    /* EN DE GEMETEN VELDEN ZIJN MEE HERBEREKEND EN NIET MEEGEKOPIEERD: de
       dataversie hangt aan gebied, velden en zonsporten. */
    assert.equal(na.dataversie, nat.herberekening.bijgewerkt[0].dataversie_nu);
    assert.equal(na.velden.panden_totaal.waarde, v.profiel.velden.panden_totaal.waarde);
    assert.equal(na.dekking.velden_gevuld, v.profiel.dekking.velden_gevuld);
  });

  test('een registernaam die het onderscheidende deel weglaat, wordt NIET overgenomen', () => {
    /* GEMETEN OP DE ECHTE VOORRAAD: vijf van de acht naamafwijkingen zijn van
       dit soort — 'Laren (NH.)' tegenover 'Laren'. Een profiel drukt zijn naam
       af in een klantdocument; het achtervoegsel weglaten is iets weghalen.

       EN SINDS §10 IS DIT EEN AFGEHANDELD BESLUIT EN GEEN MISLUKKING. Deze
       toets eiste tot 5 december 2026 `ok: false` met de grond "welke van de
       twee namen daar hoort te staan, is een inhoudsbesluit". §10 neemt dat
       besluit — "Behoud geografische achtervoegsels wanneer deze noodzakelijk
       zijn om ambiguïteit te voorkomen" — dus de herberekening is bruikbaar
       (`ok: true`) en alleen de NAAM blijft (`wijzigt: false`). */
    const v = eigenVoorraad();
    /* HET PROEFPROFIEL WORDT GEBOUWD EN NIET GEKNIPT. Een bestand waarin
       alleen de naam is overgeschreven, draagt de dataversie van de OUDE naam
       en komt daarmee terecht op `bewezen: false` — dan meet deze toets de
       afleiding in plaats van de naamgrens. */
    const inv = metingenUitProfiel(v.profiel);
    const gebouwd = maakGebiedsprofiel({
      gebied: { ...v.profiel.gebied, naam: `${v.profiel.gebied.naam} (NH.)` },
      metingen: inv.metingen,
      peildatum: v.profiel.peildatum,
    });
    assert.equal(gebouwd.ok, true);
    const metHaakje = gebouwd.profiel;
    const r = herberekenProfiel(metHaakje, { naam: v.profiel.gebied.naam });
    assert.equal(r.ok, true, '§10 heeft dit besloten; een genomen besluit is geen mislukking');
    assert.equal(r.wijzigt, false, 'het achtervoegsel blijft, dus de naam verandert niet');
    assert.equal(r.naambesluit, NAAMBESLUIT.ACHTERVOEGSEL_BEHOUDEN);
    assert.equal(r.profiel.gebied.naam, metHaakje.gebied.naam, 'het profiel houdt zijn eigen naam');
    assert.equal(r.bewezen, true, 'de herberekening zelf klopt; het is de NAAM die niet mag');
    assert.match(r.waarom, /onderscheidende deel/);
    /* en een schrijfwijzeverschil dat het achtervoegsel HOUDT, mag wel */
    const mag = herberekenProfiel(metHaakje, { naam: `${v.profiel.gebied.naam} (NH)` });
    assert.equal(mag.ok, true);
    assert.equal(mag.wijzigt, true);
    assert.equal(mag.naambesluit, NAAMBESLUIT.OFFICIELE_SCHRIJFWIJZE);
  });

  test('een achtervoegsel ZONDER haakjes wordt ook niet weggenomen', () => {
    /* ================================================================
       DE REGRESSIETOETS VAN DEZE RONDE, EN HET GAT DAT ZIJ MEET.
       ----------------------------------------------------------------
       De grens stond tot 5 december 2026 op de inhoud van de HAAKJES:
       `haakjes(bewaard).filter((h) => !haakjes(nieuw).includes(h))`.
       Dat dekt 'Laren (NH.)' → 'Laren' en dekt niets zonder haakjes.
       Gemeten met die oude proef:

         'Bergen op Zoom'                → 'Bergen'   kwijt: [] OVERGENOMEN
         'Nuenen, Gerwen en Nederwetten' → 'Nuenen'   kwijt: [] OVERGENOMEN
         'Súdwest-Fryslân'               → 'Sudwest'  kwijt: [] OVERGENOMEN

       Alle drie nemen een onderscheidend geografisch deel weg en alle
       drie zouden stilzwijgend in een klantdocument zijn beland. §10
       maakt geen uitzondering voor de schrijfwijze van het
       achtervoegsel, dus de grens staat nu op de NAAMDELEN.
       ================================================================ */
    const v = eigenVoorraad();
    const inv = metingenUitProfiel(v.profiel);
    const basis = v.profiel.gebied.naam;
    for (const [lang, kort] of [
      [`${basis} op Zoom`, basis],
      [`${basis}, Gerwen en Nederwetten`, basis],
      [`${basis}-Fryslân`, basis],
    ]) {
      const gebouwd = maakGebiedsprofiel({
        gebied: { ...v.profiel.gebied, naam: lang }, metingen: inv.metingen, peildatum: v.profiel.peildatum,
      });
      assert.equal(gebouwd.ok, true);
      const r = herberekenProfiel(gebouwd.profiel, { naam: kort });
      assert.equal(r.naambesluit, NAAMBESLUIT.ACHTERVOEGSEL_BEHOUDEN,
        `'${lang}' → '${kort}' neemt een geografisch deel weg en hoort niet te worden overgenomen`);
      assert.equal(r.wijzigt, false);
      assert.equal(r.profiel.gebied.naam, lang, 'het profiel houdt de volledige naam');
    }
  });

  test('`naamInkorting` scheidt een inkorting van een hernoeming, zonder woordenlijst', () => {
    /* DE EIGENSCHAP: elk deel van de nieuwe naam zit in de oude EN de oude heeft
       er een over. Een deel ERBIJ is geen inkorting maar een andere naam, en
       daar gaat deze grens niet over — anders zou een herindeling worden
       geweigerd. */
    assert.equal(naamInkorting('Laren (NH.)', 'Laren').kort, true);
    assert.equal(naamInkorting('Bergen op Zoom', 'Bergen').kort, true);
    assert.equal(naamInkorting('Súdwest-Fryslân', 'Sudwest').kort, true, 'diakrieten mogen het verschil niet maken');
    assert.equal(naamInkorting('Hengelo (O.)', 'Hengelo (O)').kort, false, 'dezelfde delen, andere schrijfwijze');
    assert.equal(naamInkorting('Arnhem', 'Arnhem-Noord').kort, false, 'een deel erbij is een hernoeming');
    assert.equal(naamInkorting('Arnhem', 'Arnhem (ketenproef)').kort, false,
      'de ketenproef doopt om door toe te voegen; die mag niet worden geweigerd');
    assert.deepEqual(naamdelen('Bergen op Zoom'), ['bergen', 'zoom'],
      'verbindingswoorden zijn geen geografisch onderscheid');
    assert.equal(naamInkorting('', 'Laren').kort, false, 'een lege naam is geen inkorting');
    assert.equal(naamInkorting('Laren', '').kort, false);
  });

  test('de laag meldt per profiel waarom er niet is herberekend, en niet één zin voor alles', () => {
    const v = eigenVoorraad();
    /* twee profielen: één dat kan en één dat niet kan */
    const stuk = JSON.parse(JSON.stringify(v.profiel));
    stuk.gebied = { ...stuk.gebied, identificatie: 'GM9999', sleutel: 'gemeente:GM9999' };
    stuk.velden.panden_totaal.waarde = v.profiel.velden.panden_totaal.waarde + 1;
    writeFileSync(join(v.map, 'gemeente', 'GM9999@2026.json'), `${JSON.stringify(stuk, null, 2)}\n`);
    const register = {
      per_gemeente: {
        [v.code]: { naam: v.profiel.gebied.naam },
        9999: { naam: 'Proefgemeente' },
      },
    };
    const r = verzoenGeografie(register, { wortel: v.map });
    assert.equal(r.herberekening.beoordeeld, 2);
    assert.equal(r.herberekening.bewezen, 1);
    assert.equal(r.herberekening.niet_te_herberekenen.length, 1);
    assert.equal(r.herberekening.niet_te_herberekenen[0].code, '9999');
    assert.match(r.herberekening.niet_te_herberekenen[0].waarom, /dataversie/);
  });

  test('`herbereken: false` laat de verzoening staan en meldt dat zij niet is gedraaid', () => {
    const v = eigenVoorraad();
    const r = verzoenGeografie(
      { per_gemeente: { [v.code]: { naam: v.profiel.gebied.naam } } },
      { wortel: v.map, herbereken: false }
    );
    assert.equal(r.herberekening.gedraaid, false);
    assert.equal(r.herberekening.bewezen, 0);
    assert.equal(r.gedekt, 1, 'de verzoening hoort ook zonder herberekening te werken');
  });
});

describe('§35 · de echte voorraad tegenover het echte register', () => {
  test('elk profiel is beoordeeld en de uitkomst draagt geen enkele onverklaarde post', () => {
    /* DE LAAG OP DE ECHTE GEGEVENS, zonder te schrijven. Hier staat geen
       getal: de eis is dat BEOORDEELD gelijk is aan het aantal profielen in de
       voorraad en dat elke post die niet is herberekend een reden draagt. */
    if (!existsSync(REGISTER)) return;
    const register = JSON.parse(readFileSync(REGISTER, 'utf8'));
    const r = verzoenGeografie(register, { wortel: PROFIELMAP });
    const h = r.herberekening;
    assert.equal(h.gedraaid, true);
    assert.equal(h.schrijft, false);
    assert.deepEqual(h.geschreven, []);
    assert.equal(h.beoordeeld, r.gemeenteprofielen_in_voorraad);
    assert.equal(h.bewezen + h.niet_te_herberekenen.length, h.beoordeeld,
      'elk profiel hoort óf bewezen herberekend te zijn óf met een reden niet');
    for (const post of [...h.niet_te_herberekenen, ...h.naam_niet_overgenomen]) {
      assert.ok(post.waarom && post.waarom.length > 20, `${post.code} draagt geen bruikbare reden`);
    }
    /* en elke naamafwijking is OF overgenomen OF met reden niet overgenomen */
    assert.equal(h.bijgewerkt.length + h.naam_niet_overgenomen.length, r.naamafwijkingen.length);
  });
});
