/* ============================================================================
   TOETS — §8: WAT DE KERN HOUDT, WAT NAAR DE BIJLAGE GAAT, EN IN WELKE ORDE
   ----------------------------------------------------------------------------
   §8 van de directieopdracht van 5 december 2026 doet drie dingen die eerder
   ontbraken: hij geeft paginadoelen per rapportagesoort, hij noemt zes soorten
   inhoud die naar de technische bijlage MAG, en hij zegt dat de leesvolgorde
   zelfstandig mag worden aangepast. Deze toets bewaakt de drie wijzigingen die
   daaruit volgen.

   WAT ZIJ NIET DOET, en dat is met opzet. Zij pint geen bladaantal van de
   voorbeeldenset vast, geen millimeter en geen vindplaats. Acht keer eerder
   heeft een toets in deze repository de reparatie tegengehouden die hij moest
   bewaken, telkens door een getal vast te leggen dat daarna moest bewegen. Wat
   hier wordt getoetst is de EIGENSCHAP:

     1  de berekeningsverantwoording van het dak staat in de bijlage, de
        uitkomsten en de bronnen staan in de kern, en de kern zegt waar de
        herleiding is gebleven
     2  de reproductieverantwoording staat in de bijlage, de zekerheidsklasse
        van de adrestoewijzing staat in de kern — en alleen wanneer er een
        adrestoewijzing is
     3  de staart van het kernrapport staat in de orde die het commerciële slot
        bij elkaar houdt, en die orde kost MINDER bladen dan de oude
     4  de oppervlaktabel van een gebiedsrapportage volgt haar eigen inhoud:
        met een gemeten som in de kern, zonder som in de bijlage
     5  er staat geen codewoord in de voet van de subsidiebijlage

   PUNT 3 IS DE REGRESSIETOETS IN ENGERE ZIN, en hij meet een KANS en geen
   trekking: de twee helften van deze ronde — de verhuizing en de leesorde —
   winnen elk AFZONDERLIJK nul documenten tegen hun band en samen zes. Een
   toets die alleen de nieuwe orde zou vergelijken met zichzelf, zou dat niet
   zien. Daarom vergelijkt hij beide ordes op dezelfde meetkunde.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { STATUS, HERKOMST, capaciteitskaart } from '../bronnen.mjs';
import { dakEnOpbrengst } from '../modules.mjs';
import { gebiedModule, FEITSLEUTEL } from '../module-gebied.mjs';
import { METHODE } from '../adapters/bag-aggregatie.mjs';
import { stelSamen } from '../engine.mjs';
import {
  kernSecties, bijlageSecties, sectiesVoor, bladenVoor, voorschotVan,
  BLADVULLER_BUDGET_MM,
} from '../render.mjs';
import { subsidiesModule } from '../module-subsidies.mjs';

/* ---------------------------------------------------------------- feiten */
function feiten(over = {}) {
  return {
    _aanvraag: { vastgoedtype: 'bedrijfspand' },
    gemeente: { gemeentecode: '0202', naam: 'Arnhem', provincie: 'Gelderland', slug: 'arnhem' },
    geoBron: { bron: 'PDOK Bestuurlijke Gebieden (Kadaster), laag gemeentegebied', endpoint: 'https://example.invalid', ophaaldatum: '2026-10-10' },
    adres: {
      status: STATUS.GEMETEN, matchkwaliteit: 'A', bron: 'PDOK Locatieserver',
      herkomst: HERKOMST.VASTGESTELD_FEIT, opgehaald: '2026-11-29',
      waarde: {
        weergavenaam: 'Teststraat 1, 1234AB Arnhem', vbo_id: '0202010000000001',
        gemeentecode: '0202', gemeentenaam: 'Arnhem', provincienaam: 'Gelderland',
        postcode: '1234AB', straat: 'Teststraat', huisnummer: 1, woonplaats: 'Arnhem',
        coordinaat: 'POINT(5.9 51.98)', adressen_met_dit_huisnummer: 1,
      },
    },
    verblijfsobject: {
      status: STATUS.GEMETEN, bron: 'PDOK BAG WFS (bag:verblijfsobject)',
      herkomst: HERKOMST.VASTGESTELD_FEIT, opgehaald: '2026-11-29',
      waarde: {
        identificatie: '0202010000000001', pand_id: '0202100000000001',
        oppervlakte_m2: 500, gebruiksdoel: 'industriefunctie', bouwjaar: 1996,
        adresregel: 'Teststraat 1, 1234AB Arnhem', postcode: '1234AB', woonplaats: 'Arnhem',
      },
    },
    pand: {
      status: STATUS.GEMETEN, bron: 'PDOK BAG WFS (bag:pand)',
      herkomst: HERKOMST.VASTGESTELD_FEIT, opgehaald: '2026-11-29',
      waarde: { identificatie: '0202100000000001', bouwjaar: 1996, status: 'Pand in gebruik', gebruiksdoel: 'industriefunctie', oppervlakte_min: 500, oppervlakte_max: 500, aantal_verblijfsobjecten: 1 },
    },
    dak: {
      status: STATUS.GEMETEN, bron: '3DBAG', herkomst: HERKOMST.VASTGESTELD_FEIT, opgehaald: '2026-11-29',
      waarde: { opp_dak_plat_m2: 600, opp_dak_schuin_m2: 0, opp_dak_totaal_m2: 600, dak_type: 'horizontal', bouwlagen: 2, hoogte_boven_maaiveld_m: 8.2, opp_grondvlak_m2: 620, glasdak: false, kwaliteit_ok: true },
    },
    opbrengst: {
      status: STATUS.GEMETEN, bron: 'PVGIS (JRC, Europese Commissie)', herkomst: HERKOMST.INDICATIEVE_SCHATTING, opgehaald: '2026-11-29',
      waarde: { kwh_per_kwp_per_jaar: 1000, aannames: { hellingshoek_graden: 35, azimut_graden: 0, systeemverlies_procent: 14 }, modelversie: 'PVGIS-SARAH3' },
    },
    netbeheerder: {
      status: STATUS.GEMETEN, bron: 'Netbeheerderregister', herkomst: HERKOMST.AFGELEID, opgehaald: '2026-10-10',
      waarde: { netbeheerder: 'Liander', zekerheid: 'EENDUIDIG', alternatieven: [] },
    },
    projecten: { status: STATUS.ONBEKEND, waarde: null, waarom: 'nog geen project in dit gebied', bron: 'Eigen projectregister' },
    congestie: capaciteitskaart(),
    vestigingen: { status: STATUS.ONBEKEND, waarde: null },
    bedrijfstakken: { status: STATUS.ONBEKEND, waarde: null },
    _geweigerd: [],
    _bronhashes: {},
    ...over,
  };
}

const plat = (blokken) => JSON.stringify(blokken || []);

/* ====================================================================== 1 */
describe('§8 · de berekeningsverantwoording van het dak staat in de bijlage', () => {
  const m = dakEnOpbrengst(feiten(), { vastgoedtype: 'bedrijfspand' });

  test('de rekenstap staat NIET in de kernblokken en WEL in het bijlagedeel', () => {
    const inKern = (m.blokken || []).filter((b) => b.soort === 'rekenstap');
    assert.equal(inKern.length, 0,
      'de herleiding van de jaaropbrengst is berekeningsverantwoording; §8 zet die in de '
      + `technische bijlage (kern draagt nu: ${inKern.map((b) => b.kop).join(', ')})`);
    const inBijlage = (m.bijlage?.blokken || []).filter((b) => b.soort === 'rekenstap');
    assert.ok(inBijlage.length > 0,
      'de herleiding mag verhuizen maar niet verdwijnen; het bijlagedeel draagt haar niet');
  });

  test('de kern houdt het spoor naar de bijlage', () => {
    assert.match(plat(m.blokken), /technische bijlage/i,
      'de bijlage is een AFZONDERLIJK document (§28); zonder verwijzing in de kern is de '
      + 'verantwoording uit het kerndocument niet terug te vinden');
  });

  test('de bron van het stralingsmodel blijft in m.bronnen staan', () => {
    /* GEMETEN GAT: `ontleed()` in licentiepoort.mjs loopt over `m.blokken` en
       NIET over `m.bijlage.blokken`. Een bron die uitsluitend in de verhuisde
       rekenstap stond, zou daarmee uit de creditlijst van BEIDE documenten
       vallen. Deze toets bewaakt die naad op de EIGENSCHAP — er staat een
       bron naast de dakbron — en niet op de naam van één leverancier. */
    assert.ok((m.bronnen || []).length >= 2,
      'na de verhuizing draagt de module nog maar één bron; dan verdwijnt de credit van het '
      + `stralingsmodel uit de verantwoording (bronnen: ${JSON.stringify(m.bronnen)})`);
  });
});

/* ====================================================================== 2 */
describe('§8 · reproductie naar de bijlage, de zekerheidsklasse in de kern', () => {
  const r = stelSamen(feiten());

  const sectie = (lijst) => lijst.find((s) => s.sleutel === '_reproductie') || null;

  test('de kern draagt de zekerheidsklasse en niet de reproductie-uitleg', () => {
    const k = sectie(sectiesVoor(r, { bijlage: false }));
    assert.ok(k, 'met een gemeten adrestoewijzing hoort die klasse in de kern te staan');
    assert.match(plat(k.blokken), /zekerheidsklasse/i);
    assert.doesNotMatch(plat(k.blokken), /kunnen reproduceren/i,
      'de reproductieverantwoording is §8-bijlagestof en hoort niet meer in de kern');
  });

  test('de bijlage draagt ze allebei en verliest dus niets', () => {
    const b = sectie(sectiesVoor(r, { bijlage: true }));
    assert.ok(b, 'de bijlage mist de sectie helemaal');
    assert.match(plat(b.blokken), /kunnen reproduceren/i);
    assert.match(plat(b.blokken), /zekerheidsklasse/i);
  });

  test('zonder adrestoewijzing staat er in de kern geen klasse "n.v.t."', () => {
    /* Een gebiedsrapportage heeft geen adres. Daar stond twee zinnen uitleg
       over klasse A en B bij een klasse die er niet is. */
    const zonder = { ...r, matchkwaliteit: null };
    const k = sectie(sectiesVoor(zonder, { bijlage: false }));
    assert.equal(k, null,
      'zonder gemeten adrestoewijzing hoort deze sectie in de kern te vervallen in plaats van '
      + 'een klasse "n.v.t." te melden');
  });
});

/* ====================================================================== 3 */
describe('§8 · de leesvolgorde van de staart kost minder bladen dan de oude', () => {
  const r = stelSamen(feiten());
  const staart = sectiesVoor(r, { bijlage: false }).map((s) => s.sleutel)
    .filter((s) => s.startsWith('_'));

  test('het commerciële slot staat bij elkaar: contact vóór de verantwoording', () => {
    assert.ok(staart.indexOf('_contact') < staart.indexOf('_bronnen'),
      `de vervolgstappen worden gevolgd door bladen verantwoording voordat het telefoonnummer `
      + `komt (staartorde: ${staart.join(' > ')})`);
  });

  test('de splitsbare verantwoording staat vóór de onsplitsbare slotsectie', () => {
    /* DIT IS DE PAKKENDE EIGENSCHAP en geen smaak. `_bronnen` is de enige
       grote sectie van de staart die op een tabelrij kan breken; `_grenzen`
       is één stappenblok dat dat niet kan. Staat de onsplitsbare laatst, dan
       landt zij in het restgat van de splitsbare. Andersom krijgt zij een
       eigen blad en betaalt het document daar een vel voor. */
    assert.ok(staart.indexOf('_bronnen') < staart.indexOf('_grenzen'),
      `de onsplitsbare slotsectie staat vóór de splitsbare verantwoording (${staart.join(' > ')})`);
  });

  test('over een reeks bladindelingen kost de nieuwe orde nooit een blad méér', () => {
    /* ======================================================================
       DIT MEET EEN KANS EN GEEN TREKKING, en dat is met reden.

       Een toets die ÉÉN bladindeling nabouwt, meet één trekking. Of de staart
       een blad wint, hangt af van hoeveel ruimte de modules ervóór overlaten,
       en dat verschilt per document. Daarom een REEKS: de lus varieert de
       hoogte van de modules vóór de staart over het hele bereik waarin zij in
       de echte documenten liggen, en levert zo de verdeling in plaats van één
       punt.

       ----------------------------------------------------------------------
       DE EIS WAS "ERGENS BETER" EN DAT IS WEERLEGD — GEMETEN, 6 DEC 2026
       ----------------------------------------------------------------------
       Hier stond ook `assert.ok(beter > 0)`, met als grond: *"gemeten over de
       twintig voorbeelden van 5 december 2026 wint deze orde bij 8 documenten
       een blad."* Die meting is gedaan op de bladvuller van vóór twee
       reparaties: `voegDelenSamen()` rekende de vaste prijs van een gesplitst
       deel k keer in plaats van één keer, en de snipperdrempel toetste de
       beschikbare RUIMTE in plaats van de inhoud die er landt.

       Na die twee is deze reeks opnieuw gelopen, en zij scheidt de twee ordes
       niet meer: over 216 bladindelingen is `beter` nul, `slechter` nul en het
       bladtotaal van beide ordes gelijk. Dat geldt ook met de ECHTE gemeten
       sectiehoogtes van voorbeeld 01 erin — tabel van negen rijen, credits van
       negen regels, slotsectie van drie stappen — en met een reeks over het
       voorschot erbij: 600 indelingen, 3.900 bladen in beide ordes.

       WAT DE BESLISSING WÉL NOG DRAAGT, en dat is op de echte documenten
       gemeten en niet op een nabouw: over de twintig momentopnamen geeft deze
       staartorde 183 bladen en de oude 185 — beter bij 3 documenten, slechter
       bij 1 (de portefeuillerapportage Rotterdam). De orde is dus nog steeds
       de betere van de twee, maar niet meer per document en niet meer met een
       marge die een nabouw kan vangen.

       DAAROM MEET DEZE TOETS NU DE KANT DIE WEL BINDEND IS: de nieuwe orde mag
       nooit een blad MEER kosten, en in totaal nooit meer bladen dan de oude.
       De orde zelf wordt rechtstreeks vastgehouden door de twee toetsen
       hierboven — die zijn sterker dan een gevolg in bladaantallen, want zij
       vallen om op de verwisseling zelf en niet op haar uitkomst.
       ================================================================== */
    const rijen = Array.from({ length: 12 }, (_, i) => [`bron ${i}`, `waarvoor ${i}`]);
    const bronnen = {
      sleutel: '_bronnen', naam: 'Verantwoording',
      blokken: [{ soort: 'tabel', kop: 'Gebruikte bronnen', kolommen: ['Bron', 'Waarvoor'], rijen }],
    };
    const contact = { sleutel: '_contact', naam: 'Contact', blokken: [{ soort: 'voorbehoud', tekst: 'y'.repeat(200) }] };
    const grenzen = { sleutel: '_grenzen', naam: 'Grenzen', blokken: [{ soort: 'voorbehoud', tekst: 'z'.repeat(200) }] };

    let slechter = 0;
    let nieuwTotaal = 0;
    let oudTotaal = 0;
    /* ======================================================================
       DE REEKS LOOPT MEE MET HET BLADBUDGET EN STAAT NIET VASTGEPIND
       ----------------------------------------------------------------------
       Hier stond `for (let h = 150; h <= 230; h += 2)`. Die 150 en 230 waren
       gekozen bij een bladbudget van 239 mm, en het budget van de vuller is in
       deze repository een NAGEMETEN grootheid: de reserve onder het bladvlak
       wordt afgeleid uit de gemeten schatfout. Verschuift zij, dan verschuift
       het gat dat de modules overlaten — en dan meet een vaste reeks hoogtes
       niet meer het bereik waarin de staartorde iets uitmaakt.

       De reeks is nu een BREUKDEEL van het budget — van ruwweg de helft tot
       vlak onder een vol blad — en dekt dus hetzelfde bereik, bij welk budget
       ook.
       ================================================================== */
    const laagste = Math.round(BLADVULLER_BUDGET_MM * 0.55);
    const hoogste = BLADVULLER_BUDGET_MM - 4;
    for (let h = laagste; h <= hoogste; h += 2) {
      for (const n of [3, 4, 5, 6]) {
        const body = [];
        const gemeten = {};
        for (let i = 0; i < n; i += 1) {
          const s = `body${i}`;
          body.push({ sleutel: s, naam: s, blokken: [{ soort: 'voorbehoud', tekst: 'x'.repeat(400) }] });
          gemeten[s] = h;
          gemeten[`${s}#0`] = h - 13;
        }
        gemeten._bronnen = 13 + rijen.length * 26;
        gemeten['_bronnen#0'] = rijen.length * 26;
        rijen.forEach((_, i) => { gemeten[`_bronnen#0@${i}`] = 26; });
        for (const s of ['_contact', '_grenzen']) {
          gemeten[s] = 64;
          gemeten[`${s}#0`] = 51;
        }
        const oud = bladenVoor([...body, bronnen, grenzen, contact], 0, gemeten).length;
        const nieuw = bladenVoor([...body, contact, bronnen, grenzen], 0, gemeten).length;
        nieuwTotaal += nieuw;
        oudTotaal += oud;
        if (nieuw > oud) slechter += 1;
      }
    }

    assert.equal(slechter, 0,
      `de nieuwe staartorde kost bij ${slechter} bladindelingen een blad MEER dan de oude; `
      + 'een leesvolgorde die soms een vel kost is geen winst maar een ruil');
    assert.ok(nieuwTotaal <= oudTotaal,
      `de nieuwe staartorde kost over de hele reeks ${nieuwTotaal} bladen en de oude ${oudTotaal}; `
      + 'zij mag er in totaal nooit meer kosten. Staat dit rood, dan is de bladvuller veranderd '
      + 'op een manier die de staartorde duurder maakt, en hoort de orde opnieuw te worden '
      + 'gemeten op de echte voorbeeldenset — niet op deze nabouw');
  });
});

/* ====================================================================== 4 */
describe('§8 · de oppervlaktabel van een gebiedsrapportage volgt haar inhoud', () => {
  const gebiedsfeiten = (aggregatie) => ({
    ...feiten({ _aanvraag: { vastgoedtype: 'gebied' } }),
    [FEITSLEUTEL]: {
      status: STATUS.GEMETEN, bron: 'PDOK BAG WFS (bag:pand)', opgehaald: '2026-12-01',
      herkomst: HERKOMST.VASTGESTELD_FEIT,
      waarde: {
        panden_totaal: 1200,
        gebied: { methode: METHODE.POLYGOON },
        peildatum: '2026-12-01',
        bouwjaar: null,
        ...aggregatie,
      },
      voorbehoud: 'Elk getal in dit profiel is in dít gebied geteld',
    },
  });

  const kop = (blokken) => (blokken || []).map((b) => b.kop || '').join(' | ');

  /* DEZE TWEE TOETSEN MOETEN EERST IETS MÉTEN. Mijn eerste versie had
     `if (m.status !== 'GEREED') return;` en de module kwam met een verkeerd
     gevormde aggregatie op LEEG uit — de toets stond groen met de reparatie
     eruit. Een lege terugval is hier dus een FOUT en geen overslaan. */
  const gereed = (m) => {
    assert.equal(m.status, 'GEREED',
      `de gebiedsmodule komt niet op GEREED uit, dus deze toets meet niets: ${m.waarom}`);
    return m;
  };

  test('zonder gemeten som staat zij in de bijlage en niet in de kern', () => {
    const m = gereed(gebiedModule(gebiedsfeiten({
      grondvlak: { som_m2: null, waarom: 'de aggregatie levert voor dit gebied geen som' },
      dakoppervlak: { som_m2: null, waarom: 'de BAG draagt geen dakoppervlak' },
    }), { vastgoedtype: 'gebied', entiteit: 'gebied' }));
    assert.doesNotMatch(kop(m.blokken), /Oppervlak: wat wij hebben/,
      'met twee streepjes draagt deze tabel geen kerncijfer maar uitsluitend de technische reden '
      + 'waarom er niets staat, en die staat voluit in het voorbehoud eronder');
    assert.match(kop(m.bijlage?.blokken), /Oppervlak: wat wij hebben/,
      'zij mag verhuizen maar niet verdwijnen');
  });

  test('met een gemeten som blijft zij in de kern', () => {
    const m = gereed(gebiedModule(gebiedsfeiten({
      grondvlak: {
        som_m2: 84000, panden_gemeten: 1200, methode: 'som van de pandcontouren',
      },
      dakoppervlak: { som_m2: null, waarom: 'de BAG draagt geen dakoppervlak' },
    }), { vastgoedtype: 'gebied', entiteit: 'gebied' }));
    assert.match(kop(m.blokken), /Oppervlak: wat wij hebben/,
      'met een gemeten som draagt deze tabel kerncijfers, en §8 houdt kerncijfers in de kern');
  });

  test('de twee voorbehouden zeggen niet twee keer hetzelfde', () => {
    /* GEMETEN op de gebiedsrapportage Arnhem: het blok "Waar dit blad op
       rust" herhaalde woordelijk wat het voorbehoud van de adapter er twee
       zinnen eerder al zei. Deze toets meet de EIGENSCHAP — geen zin staat er
       twee keer — en niet een bepaalde formulering. */
    const m = gereed(gebiedModule(gebiedsfeiten({
      grondvlak: { som_m2: null, waarom: 'geen som' },
      dakoppervlak: { som_m2: null, waarom: 'geen dak' },
    }), { vastgoedtype: 'gebied', entiteit: 'gebied' }));
    const blok = (m.blokken || []).find((b) => b.kop === 'Waar dit blad op rust');
    assert.ok(blok, 'het voorbehoud van dit blad ontbreekt');
    const zinnen = String(blok.tekst).split(/(?<=\.)\s+/)
      .map((z) => z.trim().toLowerCase().replace(/\s+/g, ' ')).filter(Boolean);
    const gezien = new Set();
    for (const z of zinnen) {
      assert.ok(!gezien.has(z), `deze zin staat twee keer in hetzelfde voorbehoud: "${z}"`);
      gezien.add(z);
    }
    /* En ook niet in bijna-identieke vorm: het gemeten geval zei hetzelfde met
       'objecten' tegen 'panden'. Twee zinnen die allebei zeggen dat er in dít
       gebied is geteld, is één zin te veel. */
    const geteld = zinnen.filter((z) => /in d[íi]t gebied/.test(z) && /geteld/.test(z));
    assert.ok(geteld.length <= 1,
      `${geteld.length} zinnen zeggen dat er in dit gebied is geteld: ${geteld.join(' // ')}`);
  });
});

/* ====================================================================== 5 */
describe('§8 · de subsidiebijlage zet geen codewoord op het blad', () => {
  test('de voet bij de niet-gemeten gegevens noemt geen literal uit de code', () => {
    const m = subsidiesModule(feiten(), { vastgoedtype: 'bedrijfspand' });
    const alles = `${plat(m.blokken)} ${plat(m.bijlage?.blokken)}`;
    assert.doesNotMatch(alles, /\b(null|undefined|NaN)\b/,
      'een woord uit de code op een blad dat een klant leest; de bladkeuring meldt dat als '
      + 'FOUT `onopgeloste_waarde` en zette daarmee de hele poort onvoorwaardelijk rood');
  });
});
