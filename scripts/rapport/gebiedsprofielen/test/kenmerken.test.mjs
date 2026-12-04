/* ============================================================================
   TOETS — DE §16-KENMERKEN VAN EEN GEBIEDSPROFIEL
   ----------------------------------------------------------------------------
   WAT HIER WORDT VASTGEPIND. §16 vraagt veertien gegevensgroepen in een
   gebiedsprofiel. Vóór deze ronde droeg het profiel er vier: gemeten over
   `data/gebiedsprofielen/gemeente` (342 bestanden) vulden `panden_totaal`,
   `bouwjaar_klassen`, `zon_geinstalleerd_kwp` en `zon_installaties` elk 342
   keer, en vulden `grondvlak_som_m2`, de drie dakvelden en
   `gebruiksdoel_posten` nul keer. Vijf groepen hadden in het hele veldenboek
   GEEN drager: netbeheerder, netcongestie, netuitbreidingen, bedrijfssectoren
   en lokale initiatieven. Een grep over die 342 bestanden gaf 0 treffers op
   congestie, netvlak, netbeheer, sector, bedrijfstak, initiatief en
   elektrificatie.

   DE FIXTURES ZIJN GEMETEN EN NIET VERZONNEN. De congestierijen komen uit
   `capaciteit/test/data`, en die rijen staan daar LETTERLIJK zoals de
   brondata-export ze op 30 november 2026 gaf — inclusief een gemeentecode als
   '1735,0' en kleurcodes als '0', '1' en '3'. Een kleur die de bron niet kent,
   komt in deze toetsen dus niet voor; dat is in deze repository eerder
   misgegaan.

   DEZE TOETSEN SCHRIJVEN NIETS. De registers worden gelezen, de voorraad wordt
   als rijen meegegeven via `bestandenUitRijen()`, en er gaat geen verzoek naar
   buiten.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  KENMERKEN, KENMERK_VELD16, maakKenmerk, vervallenKenmerk,
  gevuldeKenmerken, vervallenKenmerken,
  kenmerkNetbeheerder, kenmerkBedrijfssectoren, kenmerkNetcongestie,
  kenmerkNetuitbreidingen, kenmerkenInitiatieven, kenmerkenVoorGemeente,
} from '../kenmerken.mjs';
import { ROUTES } from '../bronmeting.mjs';
import { HERKOMST, RECHTEN } from '../../bronnen.mjs';
import { sleutelVoor } from '../../licentiepoort.mjs';
import { bestandenUitRijen, gebiedsstatusVoorGemeente } from '../../capaciteit/index.mjs';
import { uitbreidingenVoorGebied, dekkingsvoorbehoud } from '../../capaciteit/netuitbreidingen.mjs';
import { initiatievenVoor, OPLOSSINGEN_PER_SOORT } from '../../initiatieven.mjs';
import { rijenVan, PC6, TENNET, PROJECTEN, JAREN } from '../../capaciteit/test/hulp.mjs';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const lees = (...p) => JSON.parse(readFileSync(join(WORTEL, ...p), 'utf8'));

const NETBEHEERDERS = lees('data', 'bewijs', 'netbeheerders.json');
const BEDRIJFSTAKKEN = lees('data', 'bewijs', 'bedrijfstakken.json');

const BESTANDEN = bestandenUitRijen({
  pc6: rijenVan(PC6), tennet: rijenVan(TENNET),
  projecten: rijenVan(PROJECTEN), jaren: rijenVan(JAREN),
  bronversie: 'fixture-2026-11-30',
});

/* ========================================================================== */
describe('het kenmerkenboek dekt §16 en is door de licentiepoort te plaatsen', () => {
  test('elk kenmerk draagt een §16-veldnummer tussen 1 en 14, en geen twee hetzelfde', () => {
    const nrs = Object.values(KENMERK_VELD16);
    assert.equal(nrs.length, Object.keys(KENMERKEN).length);
    for (const n of nrs) {
      assert.ok(Number.isInteger(n) && n >= 1 && n <= 14, `'${n}' is geen §16-veldnummer`);
    }
    assert.equal(new Set(nrs).size, nrs.length, 'twee kenmerken claimen hetzelfde §16-veld');
  });

  test('elk kenmerk met een route heeft een bronnaam die L1 kan plaatsen én een post in RECHTEN', () => {
    const fout = [];
    for (const [sleutel, def] of Object.entries(KENMERKEN)) {
      if (!def.route) continue;
      const r = ROUTES[def.route];
      if (!r) { fout.push(`${sleutel}: route '${def.route}' bestaat niet`); continue; }
      const s = sleutelVoor(r.bronnaam);
      if (!s) { fout.push(`${sleutel}: '${r.bronnaam}' is door L1 niet te plaatsen`); continue; }
      if (!s.startsWith('_') && !RECHTEN[s]) fout.push(`${sleutel}: '${s}' staat niet in RECHTEN`);
    }
    assert.deepEqual(fout, [], fout.join('; '));
  });

  test('een kenmerk ZONDER route noemt waarom het niet te vullen is', () => {
    for (const [sleutel, def] of Object.entries(KENMERKEN)) {
      if (def.route) continue;
      assert.ok(def.niet_te_vullen && def.niet_te_vullen.length > 40,
        `${sleutel} draagt geen route en geen reden; dan is het een stilte en geen gat`);
    }
  });

  test('de route van elk kenmerk noemt dat kenmerk in `vult_overig`', () => {
    /* ZONDER DEZE TOETS KAN EEN ROUTE EEN KENMERK VULLEN DAT HIJ NIET CLAIMT,
       en dan is het bronregister geen register meer maar een losse lijst. */
    for (const [sleutel, def] of Object.entries(KENMERKEN)) {
      if (!def.route) continue;
      assert.ok((ROUTES[def.route].vult_overig || []).includes(sleutel),
        `route ${def.route} vult '${sleutel}' maar noemt hem niet in vult_overig`);
    }
  });

  test('een kenmerk uit de capaciteitskaart is NOOIT publiek', () => {
    /* DE TWEEDE REM IS DE ECHTE: `RECHTEN.capaciteitskaart.publiek` is false,
       en die rust op PER_GEBRUIKSVORM.SEO_PAGINA = GEWEIGERD. */
    assert.equal(RECHTEN.capaciteitskaart.publiek, false);
    for (const sleutel of ['netcongestie', 'netuitbreidingen']) {
      assert.equal(KENMERKEN[sleutel].publiek, false, `${sleutel} staat op publiek: true`);
    }
  });
});

/* ========================================================================== */
describe('maakKenmerk weigert wat een kenmerk onnavolgbaar maakt', () => {
  const geldig = {
    waarde: { netbeheerder: 'Liander' },
    methode: 'uit het netbeheerderregister',
    herkomst: HERKOMST.AFGELEID,
  };

  test('een onbekende sleutel', () => {
    const k = maakKenmerk('bestaat-niet', geldig);
    assert.equal(k.vervallen, true);
    assert.match(k.waarom, /kenmerkenboek/);
  });

  test('een kenmerk dat als niet te vullen is gemerkt, kan niet alsnog gevuld worden', () => {
    /* DIT IS DE WEIGERING DIE DE TWEE GATEN OPEN HOUDT. Zou `maakKenmerk()`
       hier doorlaten, dan kon iemand een energielabelverdeling of een
       elektrificatiegetal invullen zonder bron, en dan is §16-veld 8 of 12
       gevuld met iets dat nergens is gemeten. */
    for (const sleutel of ['energielabelverdeling', 'elektrificatie']) {
      const k = maakKenmerk(sleutel, { ...geldig, route: 'netbeheerder_register' });
      assert.equal(k.vervallen, true, `${sleutel} werd alsnog gevuld`);
      assert.ok(k.waarom.includes(KENMERKEN[sleutel].niet_te_vullen.slice(0, 30)));
    }
  });

  test('geen route uit bronmeting.mjs', () => {
    const k = maakKenmerk('netbeheerder', { ...geldig, route: 'verzonnen_route' });
    assert.equal(k.vervallen, true);
    assert.match(k.waarom, /geen gemeten route/);
  });

  test('geen methode', () => {
    const k = maakKenmerk('netbeheerder', { ...geldig, methode: '   ' });
    assert.equal(k.vervallen, true);
    assert.match(k.waarom, /geen methode/);
  });

  test('geen herkomstklasse uit HERKOMST', () => {
    const k = maakKenmerk('netbeheerder', { ...geldig, herkomst: 'VERZONNEN' });
    assert.equal(k.vervallen, true);
    assert.match(k.waarom, /herkomstklasse/);
  });

  test('een kaal getal hoort in VELDEN en niet hier', () => {
    const k = maakKenmerk('netbeheerder', { ...geldig, waarde: 42 });
    assert.equal(k.vervallen, true);
    assert.match(k.waarom, /telling/);
  });

  test('0, false, null, undefined, een leeg object en een lege tekst zijn alle zes GEEN waarde', () => {
    /* EXPLICIET ALLE ZES, want dit is de val waar deze repository al eens op
       is gevallen: een afwezige waarde die als waarde leest. `0` en `false`
       horen hier te vervallen omdat een kenmerk geen kaal getal en geen
       vlag is — niet omdat ze "leeg" zouden zijn. */
    for (const waarde of [0, false, null, undefined, {}, '   ']) {
      const k = maakKenmerk('netbeheerder', { ...geldig, waarde });
      assert.equal(k.vervallen, true, `${JSON.stringify(waarde)} kwam erdoor`);
    }
  });

  test('een verboden aansluituitspraak, op elk niveau', () => {
    /* DE HARDE GRENS VAN §11 EN §17 WORDT HIER UITGEOEFEND en niet herhaald:
       de patronen komen uit capaciteit/model.mjs. */
    const k = maakKenmerk('netbeheerder', {
      ...geldig,
      waarde: { netbeheerder: 'Liander', details: [{ gecontracteerd_vermogen_kw: 630 }] },
    });
    assert.equal(k.vervallen, true);
    assert.match(k.waarom, /aansluituitspraak/);
    assert.match(k.waarom, /gecontracteerd/);
  });

  test('een geldig kenmerk draagt het gebiedsvoorbehoud in de WAARDE', () => {
    const k = maakKenmerk('netbeheerder', geldig);
    assert.equal(k.vervallen, false);
    assert.equal(k.geldt_voor, 'GEBIED');
    assert.ok(Array.isArray(k.geldt_niet_voor) && k.geldt_niet_voor.length >= 4,
      'het voorbehoud reist niet mee in de uitkomst');
    assert.equal(k.bron, ROUTES.netbeheerder_register.bronnaam);
    assert.equal(k.veld16, 9);
  });

  test('vervallenKenmerk onderscheidt "niet gelezen" van "niets gevonden"', () => {
    assert.equal(vervallenKenmerk('iets').register_niet_gelezen, false);
    assert.equal(vervallenKenmerk('iets', { register_niet_gelezen: true }).register_niet_gelezen, true);
  });
});

/* ========================================================================== */
describe('§16-veld 9 — de netbeheerder, uit het register dat er al was', () => {
  test('een EENDUIDIGE gemeente levert een naam met zijn zekerheidsklasse', () => {
    const k = kenmerkNetbeheerder('0202', NETBEHEERDERS);
    assert.equal(k.vervallen, false, k.waarom);
    assert.equal(k.waarde.zekerheid, 'EENDUIDIG');
    assert.equal(k.waarde.netbeheerder, 'Liander');
    assert.equal(k.waarde.aandeel_grootste_pct, 100);
  });

  test('een VERDEELDE gemeente levert GEEN naam — dat schrijft het register zelf voor', () => {
    /* GEMETEN: gemeente 1696 is 53,5 % Liander en 46,5 % Stedin. Wie daar
       'Liander' afdrukt, noemt voor bijna de helft van het gebied de
       verkeerde partij. */
    assert.equal(NETBEHEERDERS.per_gemeente['1696'].zekerheid, 'VERDEELD');
    const k = kenmerkNetbeheerder('1696', NETBEHEERDERS);
    assert.equal(k.vervallen, true);
    assert.match(k.waarom, /verdeeld/i);
    assert.match(k.waarom, /53[.,]5/);
  });

  test('alle tien de VERDEELDE gemeenten vervallen, en de 332 andere niet', () => {
    const codes = Object.keys(NETBEHEERDERS.per_gemeente);
    const uit = codes.map((c) => ({ c, k: kenmerkNetbeheerder(c, NETBEHEERDERS) }));
    const verdeeld = codes.filter((c) => NETBEHEERDERS.per_gemeente[c].zekerheid === 'VERDEELD');
    assert.equal(verdeeld.length, 10, 'het register draagt niet tien VERDEELDE gemeenten');
    assert.equal(uit.filter((x) => x.k.vervallen).length, 10);
    assert.equal(uit.filter((x) => !x.k.vervallen).length, codes.length - 10);
  });

  test('een onbekende gemeentecode vervalt met de reden en geeft geen naam', () => {
    const k = kenmerkNetbeheerder('9999', NETBEHEERDERS);
    assert.equal(k.vervallen, true);
    assert.match(k.waarom, /9999/);
  });
});

/* ========================================================================== */
describe('§16-veld 7 — de bedrijfssectoren, met de noemer die het register zelf kiest', () => {
  test('de noemer is het SECTIETOTAAL en niet het CBS-totaal', () => {
    /* HET CBS RONDT PER SECTIE AF. Gemeten op gemeente 1507: totaal_cbs 5560
       en totaal_secties 5555, verschil -5. Een aandeel tegen het CBS-totaal
       sluit daardoor niet op 100 %. */
    const g = BEDRIJFSTAKKEN.per_gemeente['1507'];
    assert.equal(g.totaal_cbs, 5560);
    assert.equal(g.totaal_secties, 5555);
    const k = kenmerkBedrijfssectoren('1507', BEDRIJFSTAKKEN);
    assert.equal(k.vervallen, false, k.waarom);
    assert.equal(k.waarde.vestigingen_totaal, 5555);
    assert.equal(k.waarde.vestigingen_totaal_cbs, 5560);
    assert.equal(k.waarde.afronding_verschil, -5);
    assert.match(k.let_op, /afronding/);
  });

  test('een locatiequotiënt die het register niet publiceerbaar noemt, komt er niet in', () => {
    const fout = [];
    for (const code of Object.keys(BEDRIJFSTAKKEN.per_gemeente)) {
      const k = kenmerkBedrijfssectoren(code, BEDRIJFSTAKKEN);
      if (k.vervallen) continue;
      for (const s of k.waarde.sectoren) {
        if (s.locatiequotient !== null && s.locatiequotient_publiceerbaar !== true) {
          fout.push(`${code}/${s.letter}`);
        }
      }
    }
    assert.deepEqual(fout, [], `deze quotiënten mochten niet mee: ${fout.slice(0, 5).join(', ')}`);
  });

  test('en er is werkelijk ten minste één tak die niet publiceerbaar is — anders meet die regel niets', () => {
    /* Een toets die nul keer treft, meet niets. Dit is de haak die bewijst dat
       de regel hierboven iets te weigeren had. */
    let geweerd = 0;
    for (const code of Object.keys(BEDRIJFSTAKKEN.per_gemeente)) {
      const k = kenmerkBedrijfssectoren(code, BEDRIJFSTAKKEN);
      if (k.vervallen) continue;
      geweerd += k.waarde.sectoren.filter((s) => s.locatiequotient_publiceerbaar !== true).length;
    }
    assert.ok(geweerd > 0,
      'geen enkele tak staat op lq_publiceerbaar: false; dan toetst de regel hierboven niets');
  });

  test('alle 342 gemeenten leveren een sectorverdeling', () => {
    const codes = Object.keys(BEDRIJFSTAKKEN.per_gemeente);
    assert.equal(codes.length, 342);
    const gevuld = codes.filter((c) => kenmerkBedrijfssectoren(c, BEDRIJFSTAKKEN).vervallen === false);
    assert.equal(gevuld.length, 342, `${codes.length - gevuld.length} gemeenten leveren niets`);
  });

  test('zonder bruikbaar sectietotaal is er geen aandeel', () => {
    const k = kenmerkBedrijfssectoren('0202', {
      per_gemeente: { '0202': { totaal_secties: 0, takken: [{ letter: 'A', naam: 'x', vestigingen: 1 }] } },
    });
    assert.equal(k.vervallen, true);
    assert.match(k.waarom, /noemer/);
  });
});

/* ========================================================================== */
describe('§16-veld 10 — de netcongestie, per gebied en per richting', () => {
  test('zonder voorraad vervalt het kenmerk met de opdracht om te vernieuwen, en het meldt zich als NIET GELEZEN', () => {
    const k = kenmerkNetcongestie(null);
    assert.equal(k.vervallen, true);
    assert.equal(k.register_niet_gelezen, true,
      'een ontbrekende voorraad moet als NIET GELEZEN herkenbaar zijn, niet als een leeg gebied');
    assert.match(k.waarom, /capaciteit-vernieuwen/);
    assert.match(k.waarom, /GEEN gebied zonder congestie/);
  });

  test('met de gemeten voorraad staat de stand per voedingsgebied én per richting apart', async () => {
    const st = await gebiedsstatusVoorGemeente('0153', { bestanden: BESTANDEN });
    const k = kenmerkNetcongestie(st);
    assert.equal(k.vervallen, false, k.waarom);
    const vg = k.waarde.voedingsgebieden;
    assert.ok(vg.length >= 1, 'geen enkel voedingsgebied in de uitkomst');
    for (const v of vg) {
      assert.ok(Array.isArray(v.kleurcodes_afname) && Array.isArray(v.kleurcodes_teruglevering),
        'afname en teruglevering staan niet apart');
    }
    /* GEMETEN GEVAL. Enschede/ESDV: afname kleurcode '3' (ROOD) en
       teruglevering '0' (TRANSPARANT). Zou deze laag één gemeentekleur maken,
       dan verdween juist dit verschil. */
    const esdv = vg.find((v) => v.identificatie === 'ESDV');
    assert.deepEqual(esdv.kleurcodes_afname, ['3']);
    assert.deepEqual(esdv.kleurcodes_teruglevering, ['0']);
  });

  test('er komt GEEN gemeentelijke congestiekleur uit — dat zou netvlakken samenvoegen', async () => {
    const st = await gebiedsstatusVoorGemeente('1735', { bestanden: BESTANDEN });
    const k = kenmerkNetcongestie(st);
    assert.equal(k.vervallen, false, k.waarom);
    const tekst = JSON.stringify(k.waarde);
    for (const verboden of ['kleur_gemeente', 'gemeentekleur', 'samengevat', 'strengste']) {
      assert.ok(!tekst.includes(verboden), `de uitkomst draagt '${verboden}'`);
    }
    assert.equal(k.waarde.een_gebied, false,
      'gemeente 1735 wordt door meer dan één gebied bediend; dat hoort zichtbaar te zijn');
    assert.match(k.let_op, /geen gekozen|geen\s+gekozen|er wordt er geen/);
  });

  test('een gemeente zonder postcode in de voorraad vervalt met de reden en niet met "geen congestie"', async () => {
    const st = await gebiedsstatusVoorGemeente('0202', { bestanden: BESTANDEN });
    const k = kenmerkNetcongestie(st);
    assert.equal(k.vervallen, true);
    assert.ok(!/geen congestie/i.test(k.waarom) || /geen uitspraak over congestie/i.test(k.waarom),
      `de reden leest als een uitspraak over congestie: ${k.waarom}`);
  });
});

/* ========================================================================== */
describe('§16-veld 11 — de netuitbreidingen', () => {
  test('zonder voorraad: NIET GELEZEN', () => {
    const k = kenmerkNetuitbreidingen(null);
    assert.equal(k.vervallen, true);
    assert.equal(k.register_niet_gelezen, true);
  });

  test('een lege lijst vervalt MET het dekkingsvoorbehoud en niet met aantal 0', () => {
    /* EEN LEGE LIJST IS GEEN LEEG GEBIED: Liander publiceert alleen
       uitbreidingen bij een BESTAAND knelpunt. */
    const leeg = uitbreidingenVoorGebied({ voedingsgebieden: ['BESTAAT-NIET'], projectrijen: rijenVan(PROJECTEN) });
    assert.equal(leeg.aantal, 0);
    const k = kenmerkNetuitbreidingen(leeg, { voorbehoud: dekkingsvoorbehoud('liander') });
    assert.equal(k.vervallen, true);
    assert.match(k.waarom, /BESTAAND knelpunt|bestaand knelpunt/i);
  });

  test('met gemeten projecten staat de hardheid van de bron erbij', async () => {
    const st = await gebiedsstatusVoorGemeente('0153', { bestanden: BESTANDEN });
    const u = uitbreidingenVoorGebied({
      voedingsgebieden: st.waarde.voedingsgebieden.map((v) => v.identificatie),
      congestiegebieden: st.waarde.tennetstations.map((t) => t.identificatie),
      projectrijen: rijenVan(PROJECTEN),
    });
    const k = kenmerkNetuitbreidingen(u);
    assert.equal(k.vervallen, false, k.waarom);
    assert.ok(k.waarde.aantal >= 1);
    assert.ok(k.waarde.per_stand && Object.keys(k.waarde.per_stand).length >= 1,
      'de standen van de projecten staan niet in de uitkomst');
    assert.match(k.let_op, /indicatie en geen garantie/);
  });
});

/* ========================================================================== */
describe('§16-velden 13 en 14 — de initiatieven en de collectieve oplossingen', () => {
  test('een gemeente met bekendmakingen levert publicaties MET identificatie en link', () => {
    const uit = initiatievenVoor({ gemeentecode: '1700' });
    const k = kenmerkenInitiatieven(uit, OPLOSSINGEN_PER_SOORT);
    assert.equal(k.lokale_initiatieven.vervallen, false, k.lokale_initiatieven.waarom);
    for (const p of k.lokale_initiatieven.waarde.publicaties) {
      assert.ok(p.identificatie, 'een publicatie zonder identificatie — de licentie eist die');
      assert.match(p.url || '', /^https:\/\//, 'een publicatie zonder directe link');
      assert.ok(p.publicatiedatum, 'een publicatie zonder datum');
    }
  });

  test('de collectieve oplossingen zijn ONZE afleiding en dragen HERKOMST.AFGELEID', () => {
    const uit = initiatievenVoor({ gemeentecode: '1700' });
    const k = kenmerkenInitiatieven(uit, OPLOSSINGEN_PER_SOORT);
    assert.equal(k.collectieve_oplossingen.vervallen, false, k.collectieve_oplossingen.waarom);
    assert.equal(k.collectieve_oplossingen.herkomst, HERKOMST.AFGELEID);
    assert.equal(k.lokale_initiatieven.herkomst, HERKOMST.VASTGESTELD_FEIT,
      'een bekendmaking is een feit en geen afleiding');
    assert.deepEqual(k.collectieve_oplossingen.waarde.uit_soorten, ['energy-hub']);
  });

  test('een gemeente zonder treffer vervalt met de reden van het register', () => {
    const uit = initiatievenVoor({ gemeentecode: '0202' });
    const k = kenmerkenInitiatieven(uit, OPLOSSINGEN_PER_SOORT);
    assert.equal(k.lokale_initiatieven.vervallen, true);
    assert.match(k.lokale_initiatieven.waarom, /niet dat er in dit gebied niets speelt/);
    assert.equal(k.lokale_initiatieven.register_niet_gelezen, false,
      'het register IS gelezen; dit gebied staat er alleen niet in');
  });

  test('zonder soort-naar-oplossing vervalt veld 14 maar blijft veld 13 staan', () => {
    const uit = initiatievenVoor({ gemeentecode: '1700' });
    const k = kenmerkenInitiatieven(uit, {});
    assert.equal(k.lokale_initiatieven.vervallen, false);
    assert.equal(k.collectieve_oplossingen.vervallen, true);
    assert.match(k.collectieve_oplossingen.waarom, /geen enkele oplossing/);
  });
});

/* ========================================================================== */
describe('kenmerkenVoorGemeente levert alle acht, en een ontbrekend register is geen leeg gebied', () => {
  test('zonder enig register vervallen alle acht, en zes melden zich als NIET GELEZEN', () => {
    const k = kenmerkenVoorGemeente({ gemeentecode: '0202' });
    assert.equal(Object.keys(k).length, 8);
    assert.equal(gevuldeKenmerken(k).length, 0);
    assert.equal(vervallenKenmerken(k).length, 8);
    const nietGelezen = Object.values(k).filter((x) => x.register_niet_gelezen === true).length;
    assert.equal(nietGelezen, 6,
      'de twee kenmerken die GEEN bron hebben, horen niet als "niet gelezen" te melden — '
      + 'die zijn niet te vullen, en dat is iets anders');
  });

  /** Alle registers voor één gemeente, met de gemeten voorraadfixture erbij. */
  async function alles(gemeentecode) {
    const congestie = await gebiedsstatusVoorGemeente(gemeentecode, { bestanden: BESTANDEN });
    const w = congestie.waarde;
    const uitbreidingen = w
      ? uitbreidingenVoorGebied({
        voedingsgebieden: (w.voedingsgebieden || []).map((v) => v.identificatie),
        congestiegebieden: (w.tennetstations || []).map((t) => t.identificatie),
        projectrijen: rijenVan(PROJECTEN),
      })
      : null;
    return kenmerkenVoorGemeente({
      gemeentecode,
      netbeheerders: NETBEHEERDERS,
      bedrijfstakken: BEDRIJFSTAKKEN,
      congestie,
      uitbreidingen,
      initiatieven: initiatievenVoor({ gemeentecode }),
      oplossingen_per_soort: OPLOSSINGEN_PER_SOORT,
    });
  }

  test('Enschede draagt met de gemeten voorraad §16-veld 7, 9, 10 en 11', async () => {
    /* VIER VAN DE VIJF GROEPEN DIE VOOR DEZE RONDE GEEN DRAGER HADDEN. De
       vijfde (13/14) hangt aan een bekendmaking, en het register draagt er
       voor Enschede geen. */
    const k = await alles('0153');
    const nrs = gevuldeKenmerken(k).map(([, v]) => v.veld16).sort((a, b) => a - b);
    assert.deepEqual(nrs, [7, 9, 10, 11], `gemeten: ${JSON.stringify(nrs)}`);
  });

  test('Twenterand draagt §16-veld 7, 9, 13 en 14 — en 10 vervalt omdat de voorraad die gemeente niet dekt', async () => {
    const k = await alles('1700');
    const nrs = gevuldeKenmerken(k).map(([, v]) => v.veld16).sort((a, b) => a - b);
    assert.deepEqual(nrs, [7, 9, 13, 14], `gemeten: ${JSON.stringify(nrs)}`);
    assert.equal(k.netcongestie.vervallen, true);
    assert.equal(k.netcongestie.register_niet_gelezen, false,
      'de voorraad IS gelezen; deze gemeente staat er alleen niet in');
  });

  test('de twee groepen zonder bron blijven in elk gebied leeg', async () => {
    for (const code of ['0153', '1700', '0202']) {
      const k = await alles(code);
      assert.equal(k.energielabelverdeling.vervallen, true, `veld 8 gevuld in ${code}`);
      assert.equal(k.elektrificatie.vervallen, true, `veld 12 gevuld in ${code}`);
    }
  });

  test('de volgorde is die van §16 zelf, zodat de opsomming na te leggen is', () => {
    const k = kenmerkenVoorGemeente({ gemeentecode: '0202' });
    const nrs = Object.keys(k).map((s) => KENMERK_VELD16[s]);
    assert.deepEqual(nrs, [...nrs].sort((a, b) => a - b), `de volgorde is ${JSON.stringify(nrs)}`);
  });
});
