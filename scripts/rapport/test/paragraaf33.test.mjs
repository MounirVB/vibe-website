/* ============================================================================
   TOETS — §33: VIJFTIEN VOORBEELDRAPPORTAGES, EN DE OVERGANG TUSSEN DE NIVEAUS
   ----------------------------------------------------------------------------
   WAT HIER WERD GEMETEN, vóór deze ronde:

     commerciële voorbeelden              12
     weigeringen                           2
     van de vijftien §33-posten gedekt     7
     voorbeelddocumenten van een
       niveauovergang                      0

   EN NA DE WOONPLAATSRONDE VAN 5 DECEMBER 2026 zijn het vijftien van de
   vijftien. De laatste post was nr 3, de WOONPLAATS, en die hing niet op een
   ontbrekend voorbeeld maar op een ontbrekende grensbron; zie
   test/woonplaats-grens.test.mjs voor wat daar werkelijk ontbrak.

   EN DE TELLING ZELF LIEP UIT ELKAAR. `docs/strategisch-dossier/requirements.mjs`
   schreef bij RPT-04 "veertien voorbeelden, waarvan drie weigeringen — dus elf
   commerciële. Vier van de vijftien gevraagde typen ontbreken." Gemeten waren
   het twee weigeringen, twaalf commerciële en acht ontbrekende posten. Drie
   getallen fout in één bewijsveld, allemaal uit een telling met de hand.

   DAAROM TOETST DIT BESTAND DE TELLING EN NIET HET GETAL. `PARAGRAAF33` is de
   lijst van §33, `PARAGRAAF33_DEKKING` zegt welk voorbeeld welke post dekt, en
   hieronder wordt dat gekruist met `VOORBEELDEN`. Een post zonder voorbeeld
   MOET een reden dragen; een reden als "nog niet gebouwd" is er geen, want dan
   zegt de tabel niets wat de afwezigheid niet al zei.

   WAT DEZE TOETS NIET DOET. Hij genereert geen rapportages: dat vraagt netwerk
   naar PDOK en een browser voor de PDF. Hij toetst de SAMENHANG tussen de drie
   lijsten, en dat is precies het gat waar de telling op omviel. Dat de
   documenten werkelijk GEREED opleveren, meet
   `node scripts/rapport/cli.mjs --voorbeelden`, en de uitslag van die run
   staat in het verslag van deze ronde.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  VOORBEELDEN, PARAGRAAF33_DEKKING, NIVEAUOVERGANGEN,
} from '../cli.mjs';
import { PARAGRAAF33, VASTGOEDTYPEN } from '../contracten.mjs';
import { INTENTIES } from '../intentie.mjs';
import { NIVEAU, NIVEAUVEREISTEN, GEGEVENS, valideer } from '../niveaus.mjs';
import { stelSamen } from '../engine.mjs';
import { niveau2signalen } from '../kansen/niveau2.mjs';
import { STATUS } from '../bronnen.mjs';

const BESTANDEN = new Set(VOORBEELDEN.map((v) => v.bestand));

/* ==========================================================================
   1 · DE DRIE LIJSTEN SLUITEN OP ELKAAR AAN
   ========================================================================== */
describe('§33 · de dekkingstabel en de voorbeeldenlijst lopen niet uit elkaar', () => {
  test('§33 heeft vijftien posten, in de volgorde van de opdracht', () => {
    assert.equal(PARAGRAAF33.length, 15);
    assert.deepEqual(PARAGRAAF33.map((p) => p.nr), [...Array(15)].map((_, i) => i + 1));
  });

  test('elke post van §33 staat in de dekkingstabel', () => {
    const ontbreekt = PARAGRAAF33.filter((p) => !PARAGRAAF33_DEKKING[p.sleutel]).map((p) => p.sleutel);
    assert.deepEqual(ontbreekt, [], 'deze §33-posten staan niet in PARAGRAAF33_DEKKING');
  });

  test('de dekkingstabel noemt geen post die §33 niet kent', () => {
    const bekend = new Set(PARAGRAAF33.map((p) => p.sleutel));
    const wezen = Object.keys(PARAGRAAF33_DEKKING).filter((s) => !bekend.has(s));
    assert.deepEqual(wezen, [], 'deze sleutels horen bij geen enkele post van §33');
  });

  test('elke genoemde bestandsnaam bestaat werkelijk in VOORBEELDEN', () => {
    /* DIT IS DE POORT DIE ONTBRAK. Een dekkingstabel die een bestand noemt dat
       niet wordt gegenereerd, telt een voorbeeld dat er niet is — en dat is
       precies de vorm waarin de telling van RPT-04 uit elkaar liep. */
    const fout = [];
    for (const [post, d] of Object.entries(PARAGRAAF33_DEKKING)) {
      for (const b of d.door) if (!BESTANDEN.has(b)) fout.push(`${post} → ${b}`);
    }
    assert.deepEqual(fout, [], 'deze dekkingen noemen een bestand dat niet in VOORBEELDEN staat');
  });

  test('een post zonder voorbeeld draagt een GEMETEN reden', () => {
    /* SINDS 5 DECEMBER 2026 LOOPT DEZE TOETS OVER NUL POSTEN, en dat is geen
       reden om hem weg te halen: hij is de eis waaraan een volgende ronde moet
       voldoen zodra zij een post terugzet op "geen voorbeeld". Wat de dekking
       van VANDAAG meet, staat hieronder in deel 2 — vijftien van de vijftien. */
    for (const p of PARAGRAAF33) {
      const d = PARAGRAAF33_DEKKING[p.sleutel];
      if (d.door.length) continue;
      assert.ok(d.reden, `'${p.sleutel}' heeft geen voorbeeld en geen reden`);
      assert.ok(d.reden.length > 80, `de reden bij '${p.sleutel}' is te kort om een reden te zijn`);
      /* EN HET IS GEEN TIJDSGEBREK EN GEEN PLAN. Een reden noemt wat er in de
         code ONTBREEKT; "nog niet gebouwd" is de afwezigheid zelf. */
      for (const verboden of [/nog niet gebouwd/i, /geen tijd/i, /komt later/i, /volgende ronde/i]) {
        assert.equal(verboden.test(d.reden), false,
          `de reden bij '${p.sleutel}' is geen meting: ${d.reden}`);
      }
    }
  });
});

/* ==========================================================================
   2 · DE DEKKING ZELF — WAT ER IS, EN WAT ER NIET IS
   --------------------------------------------------------------------------
   Deze twee tellingen zijn de meting van RPT-04. Zij staan hier zodat een
   volgende ronde die een voorbeeld toevoegt of weghaalt, het getal moet
   bijwerken in plaats van het te kunnen laten staan.
   ========================================================================== */
describe('de gemeten dekking van §33', () => {
  const gedekt = PARAGRAAF33.filter((p) => PARAGRAAF33_DEKKING[p.sleutel].door.length);
  const open = PARAGRAAF33.filter((p) => !PARAGRAAF33_DEKKING[p.sleutel].door.length);

  test('alle vijftien posten hebben een commercieel voorbeeld', () => {
    /* HET GETAL IS DE EIS ZELF. §33 vraagt vijftien voorbeeldrapportages; hier
       stond 14 met de woonplaats als enige open post, en die post is op
       5 december 2026 geleverd met `25-woonplaats-velp-rheden`. Deze toets kan
       dus alleen rood worden door dekking WEG te halen. */
    assert.equal(gedekt.length, PARAGRAAF33.length,
      `niet gedekt: ${open.map((p) => p.sleutel).join(', ') || 'geen'}`);
    assert.equal(PARAGRAAF33.length, 15);
  });

  test('er staat geen post meer open', () => {
    assert.deepEqual(open.map((p) => p.sleutel), []);
  });

  test('de woonplaats wordt gedekt door een woonplaatsrapportage', () => {
    /* NIET OP DE BESTANDSNAAM. Dat een voorbeeld werkelijk door de
       woonplaatsroute naar `bag:woonplaats` loopt — en niet een
       gemeenterapportage onder een andere naam is — wordt gemeten in
       test/woonplaats-grens.test.mjs, deel 4. Hier staat alleen de koppeling. */
    assert.deepEqual(PARAGRAAF33_DEKKING.woonplaats.door, ['25-woonplaats-velp-rheden']);
    const v = VOORBEELDEN.find((x) => x.bestand === '25-woonplaats-velp-rheden');
    assert.equal(v.aanvraag.vastgoedtype, 'gebied');
    assert.equal(v.aanvraag.gebiedsoort, 'woonplaats');
  });

  test('geen weigering dekt een post — §33 sluit dat uitdrukkelijk uit', () => {
    const weigeringen = VOORBEELDEN
      .map((v) => v.bestand)
      .filter((b) => /WEIGER/i.test(b) && !/WEIGERT-dak/.test(b));
    assert.ok(weigeringen.length >= 1, 'er is geen weigeringsvoorbeeld meer in de set');
    const gebruikt = Object.values(PARAGRAAF33_DEKKING).flatMap((d) => d.door);
    for (const w of weigeringen) {
      assert.equal(gebruikt.includes(w), false, `de weigering '${w}' wordt als dekking geteld`);
    }
  });

  test('een appartement met een dakweigering is GEEN weigeringsrapportage', () => {
    /* HET VERSCHIL DOET ERTOE, en het is een keer verkeerd geteld. 08 en 10
       dragen WEIGERT-dak in hun naam: de dakmodule weigert, het DOCUMENT is
       GEREED en commercieel. Een weigeringsrapportage is er een waarvan de
       hele rapportage ONVOLDOENDE_DATA is — 03 en 14. */
    assert.deepEqual(
      PARAGRAAF33_DEKKING.individueel_appartement.door,
      [
        '08-individueel-appartement-nijmegen-WEIGERT-dak',
        '10-appartement-havenstraat-1-hilversum-WEIGERT-dak',
      ],
    );
  });
});

/* ==========================================================================
   3 · DE ZEVEN NIEUWE VOORBEELDEN STAAN OP EEN BESTAANDE ROUTE
   --------------------------------------------------------------------------
   Een voorbeeld dat een route aanroept die niet bestaat, levert een FOUT op in
   plaats van een rapportage. Deze toetsen meten dat elk veld van elke aanvraag
   een bestaande sleutel aanspreekt, zodat een tikfout hier rood wordt en niet
   pas in een generatieronde van twintig minuten.
   ========================================================================== */
describe('elke aanvraag in VOORBEELDEN spreekt bestaande sleutels aan', () => {
  test('elk vastgoedtype bestaat', () => {
    for (const v of VOORBEELDEN) {
      assert.ok(
        VASTGOEDTYPEN[v.aanvraag.vastgoedtype],
        `'${v.bestand}' vraagt vastgoedtype '${v.aanvraag.vastgoedtype}'`,
      );
    }
  });

  test('elke intentie bestaat', () => {
    for (const v of VOORBEELDEN) {
      if (!v.aanvraag.intentie) continue;
      assert.ok(
        INTENTIES[v.aanvraag.intentie],
        `'${v.bestand}' vraagt intentie '${v.aanvraag.intentie}', en die staat niet in INTENTIES`,
      );
    }
  });

  test('de twee §33-posten die op een intentie rusten, noemen de juiste', () => {
    const vind = (b) => VOORBEELDEN.find((v) => v.bestand === b);
    assert.equal(
      vind(PARAGRAAF33_DEKKING.collectief_energieproject.door[0]).aanvraag.intentie,
      'collectieve-verkenning',
    );
    assert.equal(
      vind(PARAGRAAF33_DEKKING.netcongestieanalyse.door[0]).aanvraag.intentie,
      'netcongestieanalyse',
    );
  });

  test('elk bestand komt precies één keer voor', () => {
    const per = new Map();
    for (const v of VOORBEELDEN) per.set(v.bestand, (per.get(v.bestand) || 0) + 1);
    const dubbel = [...per.entries()].filter(([, n]) => n > 1).map(([b]) => b);
    assert.deepEqual(dubbel, [], 'deze bestandsnamen komen meer dan één keer voor');
  });

  test('de bestaande nummering 01-14 is onaangeroerd', () => {
    /* §5: geen bestaande afspraak omgooien. Deze namen staan in reviews, in
       een manifest met SHA-256 per bestand en in de basislijn van het
       bladbeeld; hernummeren laat elk van die verwijzingen stil naar een ander
       document wijzen. */
    const eerste14 = VOORBEELDEN.slice(0, 14).map((v) => v.bestand);
    assert.deepEqual(eerste14, [
      '01-gebiedsrapportage-arnhem',
      '02-bedrijventerrein-arnhem',
      '03-corporatiebezit-nijmegen-WEIGERT-zonder-objectlijst',
      '04-portefeuille-rotterdam-MET-objectlijst',
      '05-kantoorpand-utrechtseweg-310-arnhem',
      '06-kantoorpand-westblaak-180-rotterdam-beheerder',
      '07-kantoorpand-vijzelstraat-68-amsterdam',
      '08-individueel-appartement-nijmegen-WEIGERT-dak',
      '09-appartementencomplex-nijmegen',
      '10-appartement-havenstraat-1-hilversum-WEIGERT-dak',
      '11-vve-van-beethovenstraat-nijmegen',
      '12-winkelcentrum-nieuwe-binnenweg-100-rotterdam',
      '13-bedrijfspand-kerkstraat-1-cuijk',
      '14-WEIGERING-onbekende-gemeente',
    ]);
  });

  test('de objectlijst van de corporatie is ingelezen en draagt regels', () => {
    const v = VOORBEELDEN.find((x) => x.bestand === '19-corporatiebezit-nijmegen-MET-objectlijst');
    assert.ok(v, 'het corporatievoorbeeld bestaat niet');
    assert.ok(typeof v.aanvraag.portefeuille_csv === 'string');
    const regels = v.aanvraag.portefeuille_csv.split('\n').filter((r) => r && !r.startsWith('#'));
    assert.ok(regels.length > 50, `de objectlijst draagt ${regels.length} regels`);
    /* DE GEGEVENS ZIJN VERZONNEN EN ZEGGEN DAT ZELF. Een objectlijst met echte
       adressen zou een uitspraak over bestaande panden worden. */
    assert.match(v.aanvraag.portefeuille_csv, /VERZONNEN/);
  });
});

/* ==========================================================================
   4 · DE OVERGANG TUSSEN DE DRIE NIVEAUS
   --------------------------------------------------------------------------
   §33 sluit met "Genereer tevens representatieve voorbeelden van de overgang
   tussen de drie rapportageniveaus." Er bestond geen enkel document, en de
   oorzaak was geen ontbrekend voorbeeld: `kansen/niveau2.mjs` leest
   `ctx?.niveau2 ?? feiten?._niveau2`, en gemeten met een zoekopdracht over
   scripts en api werd geen van die twee velden ooit gezet.
   ========================================================================== */
describe('de drie niveaudocumenten over één object', () => {
  test('er zijn drie stappen, één per niveau, over hetzelfde object', () => {
    assert.equal(NIVEAUOVERGANGEN.stappen.length, 3);
    assert.deepEqual(NIVEAUOVERGANGEN.stappen.map((s) => s.niveau), [1, 2, 3]);
    assert.ok(VASTGOEDTYPEN[NIVEAUOVERGANGEN.aanvraag.vastgoedtype]);
    assert.equal(NIVEAUOVERGANGEN.aanvraag.synthetisch, true);
  });

  test('niveau 1 levert niets aan — NIVEAUVEREISTEN[1] is leeg', () => {
    assert.deepEqual([...NIVEAUVEREISTEN[NIVEAU.EERSTE_ANALYSE]], []);
    assert.equal(NIVEAUOVERGANGEN.stappen[0].niveau2, null);
  });

  test('elk aangeleverd gegeven is een bestaand §8-gegeven', () => {
    const bekend = new Set(GEGEVENS.map((g) => g.sleutel));
    for (const s of NIVEAUOVERGANGEN.stappen) {
      for (const sleutel of Object.keys(s.niveau2 || {})) {
        assert.ok(bekend.has(sleutel), `niveau ${s.niveau} levert '${sleutel}' aan, en dat is geen §8-gegeven`);
      }
    }
  });

  test('elk aangeleverd gegeven komt door zijn eigen validatie', () => {
    /* EEN SYNTHETISCH GEGEVEN DAT DE VORM NIET HEEFT, VERDWIJNT STIL.
       `niveau2signalen()` laat een ongeldige waarde vallen zonder melding, dus
       een tikfout in een fixture zou een niveau opleveren dat niet stijgt —
       en dan toont het voorbeeld geen overgang. */
    for (const s of NIVEAUOVERGANGEN.stappen) {
      for (const [sleutel, waarde] of Object.entries(s.niveau2 || {})) {
        const r = valideer(sleutel, waarde);
        assert.equal(r.ok, true, `niveau ${s.niveau}, '${sleutel}': ${r.waarom || r.fout}`);
        assert.notEqual(r.leeg, true, `niveau ${s.niveau}, '${sleutel}' leest als niet-aangeleverd`);
      }
    }
  });

  test('niveau 2 levert precies de vier vereisten van NIVEAUVEREISTEN[2]', () => {
    /* OP DE VEREISTEN EN NIET OP EEN LIJSTJE VELDEN. De koppeling
       gegeven → vereiste staat in `niveaus.mjs`; deze toets vraagt hem via de
       vereistennamen, zodat een hernoemd veld hier rood wordt. */
    const stap = NIVEAUOVERGANGEN.stappen[1];
    const nodig = NIVEAUVEREISTEN[NIVEAU.VERDIEPING];
    assert.deepEqual([...nodig].sort(), ['installaties', 'jaarnota', 'kwartierdata', 'transportvermogen']);
    /* De vier bijbehorende gegevens moeten alle vier in het pakket zitten. */
    for (const [vereiste, sleutels] of Object.entries({
      jaarnota: ['energiefacturen'],
      kwartierdata: ['kwartierdata'],
      transportvermogen: ['transportvermogen_kw', 'aansluiting'],
      installaties: ['bestaande_zonnepanelen', 'bestaande_batterij_kwh', 'laadinfrastructuur',
        'klimaatinstallaties', 'ems_aanwezig'],
    })) {
      assert.ok(
        sleutels.some((s) => s in stap.niveau2),
        `niveau 2 levert niets dat de vereiste '${vereiste}' vervult`,
      );
    }
  });

  test('niveau 3 voegt bestaande_opwek toe en leunt voor dakconstructie op de dakmodule', () => {
    const stap = NIVEAUOVERGANGEN.stappen[2];
    assert.deepEqual(
      [...NIVEAUVEREISTEN[NIVEAU.BUSINESSCASE]].sort(),
      ['bestaande_opwek', 'dakconstructie', 'kwartierdata', 'transportvermogen'],
    );
    assert.ok('bestaande_zonnepanelen' in stap.niveau2, 'bestaande_opwek wordt niet aangeleverd');
    /* `dakconstructie` staat NIET in het pakket, en dat is geen omissie: geen
       enkel §8-gegeven vervult hem. `stand()` vervult hem uit de dakmodule van
       niveau 1, met een voorbehoud. */
    const bekend = new Set(GEGEVENS.map((g) => g.sleutel));
    assert.equal(bekend.has('dakconstructie'), false,
      'er is een §8-gegeven dakconstructie bijgekomen; dan hoort het in het pakket');
  });

  test('de drie pakketten zijn verschillend — anders is er geen overgang', () => {
    const vormen = NIVEAUOVERGANGEN.stappen.map((s) => JSON.stringify(s.niveau2));
    assert.equal(new Set(vormen).size, 3, 'twee stappen leveren hetzelfde pakket aan');
    /* EN HET TWEEDE PAKKET IS EEN DEELVERZAMELING VAN HET DERDE. Een overgang
       waarbij een gegeven weer VERDWIJNT, is geen overgang maar een andere
       aanvraag. */
    const twee = Object.keys(NIVEAUOVERGANGEN.stappen[1].niveau2);
    const drie = new Set(Object.keys(NIVEAUOVERGANGEN.stappen[2].niveau2));
    const kwijt = twee.filter((s) => !drie.has(s));
    assert.deepEqual(kwijt, [], 'deze gegevens zijn tussen niveau 2 en 3 verdwenen');
  });

  test('de aangeleverde bestanden zijn als synthetisch gemarkeerd', () => {
    /* §33: "Gebruik expliciet gemarkeerde synthetische aanvullende
       klantgegevens voor niveau 2 en niveau 3." Een bestandsnaam die als een
       echte jaarnota leest, is dat niet. */
    for (const s of NIVEAUOVERGANGEN.stappen) {
      for (const waarde of Object.values(s.niveau2 || {})) {
        if (!waarde || typeof waarde !== 'object' || !waarde.naam) continue;
        assert.match(waarde.naam, /SYNTHETISCH/,
          `'${waarde.naam}' is niet als synthetisch gemarkeerd`);
      }
    }
  });

  test('de drie documenten dragen eigen bestandsnamen die nergens anders staan', () => {
    const namen = NIVEAUOVERGANGEN.stappen.map((s) => s.bestand);
    assert.equal(new Set(namen).size, 3);
    for (const n of namen) {
      assert.equal(BESTANDEN.has(n), false, `'${n}' staat ook in VOORBEELDEN`);
    }
  });
});

/* ==========================================================================
   5 · DE AANSLUITING ZELF — DRIE DOCUMENTEN OF DRIEMAAL HETZELFDE DOCUMENT
   --------------------------------------------------------------------------
   DE MUTATIEPROEF DIE DEZE TOETS HEEFT GEBOUWD. Met de regel
   `feiten._niveau2 = niveau2;` in `stelSamen()` uitgezet, leverden de drie
   stappen van `NIVEAUOVERGANGEN` DEZELFDE dataversie op — `dv2-ada238a89ba255d9`
   driemaal, één unieke op drie documenten. Drie bestanden met dezelfde inhoud
   zijn geen voorbeeld van een overgang maar één voorbeeld, driemaal
   weggeschreven. Precies die situatie bestond vóór deze ronde.

   DE TOETS RAAKT GEEN NETWERK. `stelSamen()` is stap 3 van de motor en leest
   alleen feiten die al zijn verzameld; de fixture hieronder is het kleinste
   feitenobject dat een rapport oplevert.
   ========================================================================== */
const minimaleFeiten = () => ({
  _aanvraag: { vastgoedtype: 'bedrijfspand', gemeente: 'Arnhem', rol: 'ondernemer' },
  _generatiedatum: '2026-12-05',
  gemeente: { naam: 'Arnhem', provincie: 'Gelderland', gemeentecode: '0202' },
  netbeheerder: {
    status: STATUS.GEMETEN,
    waarde: { netbeheerder: 'Liander', zekerheid: 'EENDUIDIG', aandeel_grootste: 100 },
  },
});

describe('de aangeleverde gegevens bereiken de motor en de dataversie', () => {
  test('stelSamen zet de aangeleverde gegevens op de feiten', () => {
    const feiten = minimaleFeiten();
    stelSamen(feiten, { niveau2: { transportvermogen_kw: 1250 } });
    assert.deepEqual(feiten._niveau2, { transportvermogen_kw: 1250 });
  });

  test('twee pakketten leveren twee verschillende dataversies', () => {
    /* ZONDER DIT IS HET ÉÉN DOCUMENT. De aangeleverde gegevens horen bij de
       identiteit van het rapport: het rapportnummer belooft dat dit document
       later met dezelfde uitkomsten te reproduceren is. */
    const zonder = stelSamen(minimaleFeiten(), {});
    const met = stelSamen(minimaleFeiten(), { niveau2: { transportvermogen_kw: 1250 } });
    const anders = stelSamen(minimaleFeiten(), { niveau2: { transportvermogen_kw: 800 } });
    const alle = [zonder.dataversie, met.dataversie, anders.dataversie];
    assert.equal(new Set(alle).size, 3, `drie pakketten, ${new Set(alle).size} dataversies: ${alle}`);
  });

  test('de drie stappen van NIVEAUOVERGANGEN leveren drie dataversies', () => {
    const dv = NIVEAUOVERGANGEN.stappen
      .map((s) => stelSamen(minimaleFeiten(), { niveau2: s.niveau2 }).dataversie);
    assert.equal(new Set(dv).size, 3,
      `de drie niveaudocumenten zijn ${new Set(dv).size} verschillende documenten: ${dv}`);
  });

  test('een waarde die geen object is, wordt niet doorgelaten', () => {
    for (const ruw of [null, undefined, 'x', [1], 42, true]) {
      const feiten = minimaleFeiten();
      stelSamen(feiten, { niveau2: ruw });
      assert.equal(feiten._niveau2, undefined, `'${JSON.stringify(ruw)}' kwam er wel in`);
    }
  });

  test('de pakketten leveren werkelijk signalen aan de kansenmatrix', () => {
    /* EEN PAKKET DAT GEEN SIGNAAL OPLEVERT, VERANDERT HET DOCUMENT NIET.
       `niveau2signalen()` laat een gegeven zonder signaalsleutel vallen; dan
       stijgt de dataversie wel en het niveau niet. */
    const nul = niveau2signalen({ _niveau2: NIVEAUOVERGANGEN.stappen[0].niveau2 }, {});
    assert.deepEqual(nul, [], 'niveau 1 levert signalen, en dat kan niet: het levert niets aan');
    const twee = niveau2signalen({ _niveau2: NIVEAUOVERGANGEN.stappen[1].niveau2 }, {});
    const drie = niveau2signalen({ _niveau2: NIVEAUOVERGANGEN.stappen[2].niveau2 }, {});
    assert.ok(twee.length >= 4, `niveau 2 levert ${twee.length} signalen`);
    assert.ok(drie.length > twee.length,
      `niveau 3 levert ${drie.length} signalen en niveau 2 ${twee.length}; dat is geen stijging`);
    for (const s of [...twee, ...drie]) {
      assert.ok(s.sleutel, 'een signaal zonder sleutel bereikt de matrix niet');
      assert.ok(s.tekst, 'een signaal zonder tekst komt niet op papier');
    }
  });
});
