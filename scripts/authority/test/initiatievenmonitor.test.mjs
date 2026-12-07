/* ============================================================================
   TOETS — MONITOR COLLECTIEVE ENERGIEPROJECTEN
   ----------------------------------------------------------------------------
   VIER DINGEN DIE DEZE SUITE MOET BEWIJZEN:

     1. Het product telt wat het register draagt, en elke telling telt
        PUBLICATIES — niet initiatieven. De verdenking van dubbeling staat erbij
        in plaats van stil te worden weggerekend.
     2. De NOEMER staat in het product. De bron meldde meer treffers dan er
        zijn vastgelegd; zonder dat getal leest elke telling als een landelijk
        totaal. Dit is de enige inhoudelijke eis die geen enkel ander product
        in deze laag heeft.
     3. Wat NIET is gemeten, staat als `niet gemeten` met een reden en niet als
        nul. Het register zegt zelf dat niemand de publicaties heeft gelezen;
        dat mag nergens als een gemeten nul verschijnen.
     4. De GEBRUIKSVOORWAARDE van de bron wordt NAGEKOMEN en niet alleen
        afgedrukt. `koop_sru` eist het publicatiekenmerk, de publicatiedatum en
        een directe link bij het gegeven; poort Q10 meet dat, en deze suite
        bewijst dat Q10 ook rood kan worden.

   DE PEILDATUM STAAT VAST. Twee kerncijfers zijn een afgeleide op de
   ophaaldatum van het register en niet op vandaag; een toets die `new Date()`
   laat meelopen, meet morgen iets anders.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  maakProduct, BRONNEN, SLEUTEL, SOORTLABEL, ophaaldatumVan, trefferTotaal,
} from '../producten/initiatievenmonitor.mjs';
import { bestandenVoor, renderProductMarkdown } from '../producten/render.mjs';
import { toetsProduct, toetsVoorwaarden, toetsElementen } from '../producten/poort.mjs';
import { laadInitiatieven, UITVOERENDE_STATUSSEN } from '../../rapport/initiatieven.mjs';
import { heeftWaarde } from '../producten/getal.mjs';

const PEIL = '2026-12-05';
const product = maakProduct({ peildatum: PEIL });
const bestanden = bestandenVoor(product);
const register = laadInitiatieven();

const kern = (sleutel) => product.kerncijfers.find((c) => c.sleutel === sleutel);
const item = (sleutel) => product.items.find((i) => i.sleutel === sleutel);
const plat = (s) => String(s).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('het register achter dit product', () => {
  test('tien bekendmakingen, drie soorten, zes gemeenten', () => {
    assert.equal(kern('publicaties_totaal').waarde, 10);
    assert.equal(kern('soorten').waarde, 3);
    assert.equal(kern('gemeenten_met_publicatie').waarde, 6);
    assert.equal(product.items.length, 10);
  });

  test('het register is op 2026-11-30 opgehaald, en dat is de meetdatum van elk getal', () => {
    assert.equal(ophaaldatumVan(register), '2026-11-30');
    for (const c of product.kerncijfers) {
      assert.equal(c.gemeten, '2026-11-30', `${c.sleutel} draagt een andere meetdatum`);
    }
  });

  test('twee regels zijn bij het laden geweigerd, en die staan niet in het product', () => {
    /* HET REGISTER BEWAART ZIJN EIGEN AFKEURINGEN. Beide vielen op poort I7:
       "null is geen soort uit SOORTEN". Zij horen in de bronmeting — een
       product dat zijn afkeuringen weglaat, laat de lezer denken dat de oogst
       volledig was. */
    assert.equal(product.bronmeting.geweigerd.length, 2);
    const geweigerd = product.bronmeting.geweigerd.map((g) => g.sleutel);
    for (const s of geweigerd) {
      assert.equal(product.items.some((i) => i.sleutel === s), false, `${s} staat tóch in het product`);
    }
    for (const g of product.bronmeting.geweigerd) {
      assert.ok(g.bevindingen.length >= 1, `${g.sleutel} is geweigerd zonder bevinding`);
    }
  });

  test('de registerpoort heeft alle tien getoetst en niets afgekeurd', () => {
    assert.equal(product.registerpoort.ok, true);
    assert.equal(product.registerpoort.getoetst, 10);
    assert.equal(product.registerpoort.afgekeurd, 0);
    assert.deepEqual(product.registerpoort.bevindingen, []);
  });
});

describe('de noemer — dit is een steekproef en zegt dat zelf', () => {
  test('de bron meldde 205 treffers op twee zoekvragen; er zijn er 10 vastgelegd', () => {
    assert.equal(trefferTotaal(register), 205);
    assert.equal(kern('treffers_in_de_bron').waarde, 205);
    assert.equal(product.bronmeting.zoekvragen.length, 2);
    assert.ok(kern('treffers_in_de_bron').waarde > kern('publicaties_totaal').waarde);
  });

  test('de noemer staat als woord op de productpagina en in de citeerbare Markdown', () => {
    /* OP DE GERENDEERDE TEKST. Een noemer die alleen in het model staat,
       verdwijnt zodra iemand de Markdown in een mail plakt — en juist die vorm
       is gemaakt om geciteerd te worden. */
    const index = bestanden.find((b) => b.pad.endsWith('index.html'));
    const md = renderProductMarkdown(product);
    for (const tekst of [plat(index.inhoud), md]) {
      assert.match(tekst, /steekproef/);
      assert.match(tekst, /205 publicaties/);
    }
  });

  test('het gat "een landelijk beeld" staat er, met de twee getallen erin', () => {
    const gat = product.gaten.find((g) => g.wat === 'Een landelijk beeld');
    assert.ok(gat, 'het product noemt geen gat over het landelijke beeld');
    assert.match(gat.waarom, /205 treffers/);
    assert.match(gat.waarom, /10 zijn vastgelegd/);
  });
});

describe('publicaties zijn geen initiatieven', () => {
  test('twee groepen met samen vier publicaties staan onder verdenking', () => {
    assert.equal(kern('mogelijke_dubbelingen').waarde, 2);
    assert.match(kern('mogelijke_dubbelingen').dekking, /4 van de 10 publicaties/);
    assert.match(kern('mogelijke_dubbelingen').let_op, /VERDENKING en geen vaststelling/);
  });

  test('de verdenking staat op de itempagina van beide Twenterand-publicaties', () => {
    const a = item('gmb-2025-468361');
    const b = item('gmb-2024-436255');
    assert.deepEqual(a.initiatief.dubbeling.met, ['gmb-2024-436255']);
    assert.deepEqual(b.initiatief.dubbeling.met, ['gmb-2025-468361']);
    const pagina = bestanden.find((x) => x.pad.endsWith('gmb-2025-468361.html'));
    assert.match(plat(pagina.inhoud), /Mogelijk dezelfde zaak als gmb-2024-436255/);
  });

  test('de telling noemt zichzelf een telling van publicaties', () => {
    assert.match(kern('publicaties_totaal').let_op, /telling van PUBLICATIES en niet van initiatieven/);
  });
});

describe('wat niet is gemeten, is geen nul', () => {
  test('"menselijk nagelezen" is niet gemeten, met de reden van het register erbij', () => {
    const c = kern('menselijk_nagelezen');
    assert.equal(c.waarde, null);
    assert.equal(heeftWaarde(c), false);
    assert.match(c.waarom, /_tier/);
    assert.match(c.waarom, /geen redactieronde geweest/);
  });

  test('nul uitvoerende publicaties IS een meting, en zegt dat ook', () => {
    /* DRIETALLIG: dit is de andere kant. `uitvoerend` staat op 0 omdat er
       werkelijk nul zijn, en niet omdat er niet is gekeken. Het verschil met
       `menselijk_nagelezen` staat in de velden: 0 met een let_op tegenover
       null met een waarom. */
    const c = kern('uitvoerend');
    assert.equal(c.waarde, 0);
    assert.equal(heeftWaarde(c), true);
    assert.match(c.let_op, /Nul is hier een meting/);
    assert.equal(
      register.initiatieven.filter((i) => UITVOERENDE_STATUSSEN.includes(i.status)).length,
      0,
      'er is inmiddels wél een uitvoerende publicatie; dan meet deze toets het verkeerde',
    );
  });

  test('elke publicatie zonder plaats noemt dat als gat, zonder een plaats te verzinnen', () => {
    const zonderPlaats = product.items.filter((i) => i.initiatief.plaats === null);
    assert.equal(zonderPlaats.length, 10, 'het record draagt bij geen enkele publicatie een plaats');
    for (const i of zonderPlaats) {
      assert.ok(
        i.gaten.some((g) => g.wat === 'Plaats en bedrijventerrein'),
        `${i.sleutel} mist het gat over plaats en terrein`,
      );
    }
  });

  test('de twee provinciale publicaties dragen geen gemeente en zeggen waarom', () => {
    const provinciaal = product.items.filter((i) => i.initiatief.dekkingsniveau === 'PROVINCIE');
    assert.equal(provinciaal.length, 2);
    for (const i of provinciaal) {
      assert.equal(i.initiatief.gemeentecode, null);
      assert.equal(i.initiatief.provincie, null);
      assert.match(i.initiatief.provincie_waarom, /draagt geen gemeentecode/);
      /* EN GEEN LINK NAAR EEN GEMEENTEPROFIEL. Een provinciale dekking die op
         een gemeentepagina uitkomt, leest als een lokaal gegeven. */
      assert.equal(i.links.some((l) => l.pad.includes('gemeentelijke-energieprofielen')), false);
    }
  });
});

describe('de stand en de soort zijn afgeleid, met het bewijswoord erbij', () => {
  test('een publicatie met een stand draagt het bewijswoord; een ONBEKENDE draagt er geen', () => {
    /* EN DAT IS DE GOEDE KANT OP. Poort I2 één laag lager laat een stand alleen
       staan met een bewijswoord uit de brontekst; staat er geen woord, dan is de
       stand ONBEKEND. Een toets die bij ELKE publicatie een bewijswoord eist,
       zou die regel omdraaien en een verzonnen woord uitlokken. */
    const metStand = product.items.filter((i) => i.initiatief.status !== 'ONBEKEND');
    const zonderStand = product.items.filter((i) => i.initiatief.status === 'ONBEKEND');
    assert.equal(metStand.length, 7);
    assert.equal(zonderStand.length, 3);
    for (const i of metStand) {
      assert.ok(i.initiatief.status_bewijs, `${i.sleutel} draagt een stand zonder bewijswoord`);
    }
    for (const i of zonderStand) {
      assert.equal(i.initiatief.status_bewijs, null, `${i.sleutel} is ONBEKEND en draagt tóch een bewijswoord`);
      assert.match(i.initiatief.status_label, /onbekend/i);
    }
    /* DE BRONTEKST STAAT ER WEL BIJ ALLE TIEN. Die is de tekst waarop de
       afleiding is gedraaid, en zij bestaat ook wanneer de afleiding niets
       vond — juist dan wil een lezer haar kunnen zien. */
    for (const i of product.items) {
      assert.ok(i.initiatief.brontekst, `${i.sleutel} draagt geen brontekst`);
    }
  });

  test('de pagina van een ONBEKENDE stand zegt dat er geen bewijswoord is gevonden', () => {
    /* EN DRAAGT TOCH DE BRONTEKST. Dat was eerst niet zo: de pagina toonde
       `status_bewijs.fragment`, en dat veld is bij een ONBEKENDE stand leeg.
       De pagina waarop een lezer het hardst wil zien WAAROP niets is gevonden,
       was daarmee de enige zonder brontekst. */
    const i = product.items.find((x) => x.initiatief.status === 'ONBEKEND');
    const tekst = plat(bestanden.find((b) => b.pad.endsWith(`${i.sleutel}.html`)).inhoud);
    assert.match(tekst, /Er is geen bewijswoord voor een stand in de brontekst gevonden/);
    assert.match(tekst, /De brontekst waarop de afleiding rust/);
    assert.ok(tekst.includes(plat(i.initiatief.brontekst)), 'de brontekst staat niet op de pagina');
  });

  test('het bewijswoord staat op de gerenderde pagina, niet alleen in het model', () => {
    const i = item('gmb-2026-129332');
    assert.equal(i.initiatief.status_bewijs, 'ontwerp');
    assert.equal(i.initiatief.soort_bewijs, 'warmteprogramma');
    const tekst = plat(bestanden.find((b) => b.pad.endsWith('gmb-2026-129332.html')).inhoud);
    assert.match(tekst, /Afgeleid uit het woord ontwerp in de brontekst/);
    assert.match(tekst, /afgeleid uit het woord warmteprogramma/);
  });

  test('de paginakop is een samengesteld label en de brontitel staat voluit', () => {
    /* DE REDEN STAAT IN HET REGISTER: `redactie` noemt het inkorten van de
       titel als werk dat nog MOET gebeuren. Een ingekorte titel hier zou dat
       werk doen zonder de publicatie te hebben gelezen. */
    const i = item('gmb-2025-468361');
    assert.match(i.titel, /^Energy hub — Twenterand \(gmb-2025-468361\)$/);
    assert.equal(i.initiatief.naam, register.initiatieven.find((x) => x.sleutel === 'gmb-2025-468361').naam);
    const tekst = plat(bestanden.find((b) => b.pad.endsWith('gmb-2025-468361.html')).inhoud);
    assert.match(tekst, /Titel van de bekendmaking, ongewijzigd/);
    assert.ok(tekst.includes('Energiehub Twenterand Mobiliteit onbemand tankstation'));
  });

  test('de soortlabels dekken alle elf soorten die de afleidingsregels kennen', () => {
    assert.equal(Object.keys(SOORTLABEL).length, 11);
    for (const i of product.items) {
      assert.ok(SOORTLABEL[i.initiatief.soort], `soort '${i.initiatief.soort}' heeft geen label`);
    }
  });
});

describe('de rechten van dit product', () => {
  test('twee bronnen, beide publiek, dus openbaar zou mogen', () => {
    assert.deepEqual(BRONNEN.map((b) => b.sleutel), ['koop_sru', 'cbs_gebiedsindelingen']);
    assert.equal(product.uitgifte.stand, 'INTERN');
    assert.equal(product.uitgifte.publicatie_mogelijk, true);
    assert.deepEqual(product.uitgifte.posten.map((p) => p.publiek), [true, true]);
  });

  test('de CC0-licentie van het register staat in de bronmeting, letterlijk', () => {
    assert.match(product.bronmeting.licentie, /^CC0 1\.0/);
    assert.match(product.bronmeting.credit, /KOOP \(repository\.overheid\.nl\) — CC0 1\.0/);
    assert.match(product.bronmeting.voorwaarde, /publicatie-identificatie en de publicatiedatum/);
  });

  test('de twee voorgeschreven creditregels staan in ELK bestand van het product', () => {
    assert.deepEqual(product.uitgifte.credits, [
      'Officiële bekendmakingen via KOOP (repository.overheid.nl) — CC0 1.0',
      'CBS Gebiedsindelingen — CC BY 4.0',
    ]);
    for (const b of bestanden) {
      for (const c of product.uitgifte.credits) {
        assert.ok(b.inhoud.includes(c), `${b.pad} mist "${c}"`);
      }
    }
  });

  test('de sleutel ligt vast; daar hangt de map aan', () => {
    assert.equal(SLEUTEL, 'collectieve-energieprojecten');
    assert.equal(product.sleutel, SLEUTEL);
  });
});

describe('Q10 — de gebruiksvoorwaarde wordt nagekomen en niet alleen afgedrukt', () => {
  test('op de echte uitgifte staat Q10 groen', () => {
    assert.deepEqual(toetsVoorwaarden(product, bestanden).bevindingen, []);
    assert.deepEqual(toetsProduct(product, bestanden).bevindingen, []);
    assert.deepEqual(toetsElementen(product, bestanden).bevindingen, []);
  });

  test('elke publicatie declareert de drie dingen die koop_sru eist', () => {
    for (const i of product.items) {
      assert.equal(i.licentieplicht.bron, 'koop_sru');
      assert.equal(i.licentieplicht.verplichte_tekst.length, 3);
      for (const t of i.licentieplicht.verplichte_tekst) {
        assert.ok(String(t).trim(), `${i.sleutel} declareert een lege verplichte waarde`);
      }
    }
    assert.deepEqual(item('gmb-2025-468361').licentieplicht.verplichte_tekst, [
      'gmb-2025-468361',
      '2025-11-05',
      'https://zoek.officielebekendmakingen.nl/gmb-2025-468361.html',
    ]);
  });

  /* ──────────────── EN NU DE ANDERE KANT: Q10 MOET ROOD KUNNEN ──────────────
     Een poort die alleen groen kan worden, bewijst niets. Deze drie gevallen
     laten de voorwaarde onnagekomen op drie manieren die in de praktijk
     voorkomen: de datum valt uit de weergave, de link valt eruit, en iemand
     declareert een plicht zonder inhoud. */

  test('Q10a wordt rood wanneer de publicatiedatum van de pagina verdwijnt', () => {
    const gestript = bestanden.map((b) => (b.pad.endsWith('gmb-2025-468361.html')
      ? { ...b, inhoud: b.inhoud.replace(/2025-11-05/g, '') }
      : b));
    const uit = toetsVoorwaarden(product, gestript);
    assert.equal(uit.ok, false);
    assert.equal(uit.bevindingen.length, 1);
    assert.equal(uit.bevindingen[0].deelcode, 'Q10a');
    assert.match(uit.bevindingen[0].waarom, /eist "2025-11-05" op deze pagina/);
    assert.match(uit.bevindingen[0].waarom, /publicatiekenmerk en de publicatiedatum/);
  });

  test('Q10a wordt rood wanneer de directe link naar de publicatie verdwijnt', () => {
    const url = 'https://zoek.officielebekendmakingen.nl/gmb-2024-3103.html';
    const gestript = bestanden.map((b) => (b.pad.endsWith('gmb-2024-3103.html')
      ? { ...b, inhoud: b.inhoud.split(url).join('') }
      : b));
    const uit = toetsVoorwaarden(product, gestript);
    assert.equal(uit.ok, false);
    assert.ok(uit.bevindingen.some((b) => b.deelcode === 'Q10a' && b.waarom.includes(url)));
  });

  test('een lege plicht keurt niet stil goed', () => {
    const kapot = {
      ...product,
      items: [{
        ...item('gmb-2024-3103'),
        licentieplicht: { bron: 'koop_sru', voorwaarde: 'iets', verplichte_tekst: [] },
      }],
    };
    const uit = toetsVoorwaarden(kapot, bestanden);
    assert.equal(uit.ok, false);
    assert.match(uit.bevindingen[0].waarom, /licentieplicht zonder verplichte tekst/);
  });

  test('Q10b wordt rood wanneer de voorwaardetekst uit de Markdown verdwijnt', () => {
    const voorwaarde = product.uitgifte.voorwaarden[0];
    assert.ok(voorwaarde, 'dit product draagt geen voorwaarde; dan meet Q10b hier niets');
    const gestript = bestanden.map((b) => (b.pad.endsWith('.md')
      ? { ...b, inhoud: b.inhoud.split(voorwaarde).join('') }
      : b));
    const uit = toetsVoorwaarden(product, gestript);
    assert.equal(uit.ok, false);
    assert.ok(uit.bevindingen.some((b) => b.deelcode === 'Q10b' && b.waar.endsWith('.md')));
  });
});

describe('de vorm van het product', () => {
  test('negentien bestanden: 1 productpagina, 1 markdown, 10 publicaties, 7 filters', () => {
    assert.equal(bestanden.length, 19);
    assert.equal(bestanden.filter((b) => b.pad.startsWith(`${SLEUTEL}/filter-`)).length, 7);
    assert.equal(bestanden.filter((b) => b.pad.endsWith('.md')).length, 1);
  });

  test('drie filters: 3 soorten, 2 standen, 2 dekkingsniveaus', () => {
    assert.deepEqual(product.filters.map((f) => [f.naam, f.posten.length]), [
      ['soort', 3],
      ['stand', 2],
      ['dekking', 2],
    ]);
    for (const f of product.filters) {
      assert.equal(f.posten.reduce((n, p) => n + p.aantal, 0), 10, `${f.naam} telt niet op tot tien`);
    }
  });

  test('vier grafieken, die elk op tien publicaties sluiten', () => {
    assert.deepEqual(product.grafieken.map((g) => g.sleutel), ['per_soort', 'per_status', 'per_provincie', 'per_jaar']);
    for (const g of product.grafieken) {
      assert.equal(g.posten.reduce((n, p) => n + p.waarde, 0), 10, `${g.sleutel} sluit niet op tien`);
    }
  });

  test('de vergelijking is oplossing x soort en legt uit wat leeg betekent', () => {
    assert.equal(product.vergelijking.kolommen.length, 3);
    assert.equal(product.vergelijking.rijen.length, 7);
    /* HET REGIONALE PROGRAMMA HEEFT MET OPZET GEEN ENKELE OPLOSSING, en dat is
       de hele reden dat `lege_cel_betekent` bestaat: een lege kolom zou anders
       lezen als "niet gemeten". */
    const kolom = product.vergelijking.kolommen.findIndex((k) => k.sleutel === 'regionaal-programma');
    assert.ok(kolom >= 0);
    assert.ok(product.vergelijking.rijen.every((r) => r.cellen[kolom].leeg === true));
    assert.match(product.vergelijking.lege_cel_betekent, /geen uitspraak over een afzonderlijk project/);
  });

  test('de kaart draagt zes punten en zegt wat een gemeente zonder cirkel betekent', () => {
    assert.equal(product.kaart.punten.length, 6);
    assert.equal(product.kaart.punten.reduce((n, p) => n + p.waarde, 0), 8);
    assert.match(product.kaart.dekking, /2 publicaties staan niet op de kaart/);
    assert.match(product.kaart.legenda, /niet hetzelfde als geen initiatief/);
  });

  test('de CTA belooft geen initiatief en geen toegang tot een hub', () => {
    assert.match(product.cta.tekst, /geen aanbod en geen toezegging/);
    assert.deepEqual(product.cta.handelingen.map((h) => h.pad), [
      '/energy-hubs.html',
      '/regios.html',
      '/aanvraag/index.html',
    ]);
    assert.deepEqual(product.cta.handelingen.map((h) => h.conversie), [false, false, true]);
  });

  test('het voorbehoud zegt dat Vibe Energy hier niet bij betrokken is', () => {
    assert.equal(product.voorbehoud.length, 3);
    assert.match(product.voorbehoud[0], /bij geen van deze bekendmakingen betrokken/);
    assert.equal(register.initiatieven.some((i) => i.vibe_betrokken === true), false);
  });
});
