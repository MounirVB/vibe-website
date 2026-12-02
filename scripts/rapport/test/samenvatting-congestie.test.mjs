/* ============================================================================
   TOETS — DE TRANSPORTCAPACITEIT IN DE MANAGEMENTSAMENVATTING
   ----------------------------------------------------------------------------
   WAAROM DIT BESTAAT. §49 vraagt een managementsamenvatting die commercieel
   overtuigt. Gemeten op de voorbeeldenset stond de netcongestie in geen enkel
   kerncijfer: zij stond op het infrastructuurblad, drie bladen verder. Voor een
   bedrijfspand is "kan ik er nog vermogen bij vragen" de vraag die de hele
   businesscase bepaalt, en dat blad is het blad waarop een directielid in tien
   seconden besluit of hij verder leest.

   DRIE GRENZEN DIE DEZE TOETS AFDWINGT, en alle drie zijn ergens al een keer
   fout gegaan in deze laag:

     1 · §13 — de twee netvlakken blijven apart, en de twee richtingen ook. Een
         kerncijfer dat "congestie: ja" zegt, verliest welk gesprek het is.
     2 · §11 — een gebiedsstand is nooit een uitspraak over de aansluiting.
         Daarom staat het gebied in de waarde en de meetdatum in de herkomst.
     3 · GEEN CIJFER UIT DE BRON. Geen kleur, geen MW, geen wachtrij. Dat zijn
         precies de getallen die, aan één adres gehangen, de grens van §11
         overschrijden.

   EN DE VIERDE: niet-gemeten is geen kerncijfer. Een vak met "onbekend" erin
   leest als "wij weten niets", en deze module laat met opzet liever drie
   cijfers zien dan vier met een streepje.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { kerncijfers, samenvattingModule } from '../module-samenvatting.mjs';
import { STATUS } from '../bronnen.mjs';

/** Een feitenset met een dak, zodat de andere drie kerncijfers er zijn. */
function feiten(congestie) {
  return {
    dak: {
      status: STATUS.GEMETEN,
      waarde: { opp_dak_totaal_m2: 1200, opp_dak_plat_m2: 900, opp_dak_schuin_m2: 300 },
    },
    opbrengst: { status: STATUS.GEMETEN, waarde: { kwh_per_kwp_per_jaar: 950, modelversie: 'PVGIS 5.3' } },
    netbeheerder: {
      status: STATUS.GEMETEN, bron: 'netbeheerderregister',
      waarde: { netbeheerder: 'Enexis', zekerheid: 'EENDUIDIG' },
    },
    pand: { status: STATUS.GEMETEN, waarde: { bouwjaar: 1998 } },
    congestie,
  };
}

const vlak = (netvlak, richting, kleur) => ({
  netvlak, richting,
  status: { soort: 'GEMETEN', kleur, legenda: `legenda ${kleur}`, congestie: kleur !== 'TRANSPARANT' },
  gebied_naam: 'ESDV Enschede Vechtstraat', vernieuwd_op: '2026-08-01',
});

/** Twee richtingen, elk twee netvlakken, met de kleuren die je meegeeft. */
function stand({ afnameRnb, afnameTennet, terugRnb, terugTennet }) {
  return {
    status: STATUS.GEMETEN,
    bron: 'Capaciteitskaart elektriciteitsnet, Netbeheer Nederland',
    waarde: {
      per_richting: {
        AFNAME: { netvlakken: [vlak('MIDDENSPANNING_RNB', 'AFNAME', afnameRnb), vlak('HOOGSPANNING_TENNET', 'AFNAME', afnameTennet)] },
        TERUGLEVERING: { netvlakken: [vlak('MIDDENSPANNING_RNB', 'TERUGLEVERING', terugRnb), vlak('HOOGSPANNING_TENNET', 'TERUGLEVERING', terugTennet)] },
      },
    },
  };
}

const ALLES_VRIJ = {
  afnameRnb: 'TRANSPARANT', afnameTennet: 'TRANSPARANT',
  terugRnb: 'TRANSPARANT', terugTennet: 'TRANSPARANT',
};

const kpi = (lijst, label) => lijst.find((k) => k.label === label) || null;

describe('het kerncijfer transportcapaciteit', () => {
  test('bij een beperkte afname en vrije teruglevering staan beide richtingen er apart', () => {
    const k = kerncijfers(feiten(stand({ ...ALLES_VRIJ, afnameRnb: 'ROOD' })));
    const t = kpi(k, 'Transportcapaciteit');
    assert.ok(t, 'het kerncijfer hoort erbij te staan');
    assert.match(t.waarde, /afname beperkt/);
    assert.match(t.waarde, /terug ruimte/);
    assert.ok(!/congestie: ja|beperkt$/.test(t.waarde),
      'één samengevat woord verliest welk gesprek het is — §13');
  });

  test('en omgekeerd kantelt de regel volledig', () => {
    const k = kerncijfers(feiten(stand({ ...ALLES_VRIJ, terugRnb: 'ROOD' })));
    const t = kpi(k, 'Transportcapaciteit');
    assert.match(t.waarde, /afname ruimte/);
    assert.match(t.waarde, /terug beperkt/);
  });

  test('de tegel blijft KORT; het gebied en het voorbehoud staan in de kernzin', () => {
    /* GEMETEN WAAROM DE TEGEL KORT IS. De eerste versie zette het
       voedingsgebied, de meetdatum én het voorbehoud van §11 in de
       `herkomst` van het kerncijfer — 98 tekens in een tegel van een kwart
       blad. Die tekst brak over vier regels en maakte het kerncijferblok
       tientallen millimeters hoger; op de voorbeeldenset liep het
       samenvattingsblad daardoor over (6 van de 14 FAIL).

       De meetdatum blijft in de tegel, want zonder datum is een
       congestiestand misleidend. Het GEBIED en het VOORBEHOUD staan in de
       kernzin, op volle breedte, waar zij een paar millimeter kosten in
       plaats van tientallen — en zij staan daarmee nog steeds op hetzelfde
       blad, wat §11 vraagt. */
    const t = kpi(kerncijfers(feiten(stand({ ...ALLES_VRIJ, afnameRnb: 'ROOD' }))), 'Transportcapaciteit');
    assert.match(t.herkomst, /gebiedsstand/);
    assert.match(t.herkomst, /2026-08-01/, 'zonder datum is een congestiestand misleidend');
    assert.ok(t.herkomst.length <= 40,
      `de herkomst is ${t.herkomst.length} tekens; boven de veertig breekt de tegel over `
      + 'te veel regels en loopt het blad over');

    /* En de twee dingen die uit de tegel zijn gehaald, staan in de zin. */
    const m = samenvattingModule(feiten(stand({ ...ALLES_VRIJ, afnameRnb: 'ROOD' })), { entiteit: 'pand', rol: 'eigenaar' });
    const zin = (m.blokken || []).find((b) => b.soort === 'voorbehoud')?.tekst || '';
    assert.match(zin, /ESDV/, 'zonder gebied is het een uitspraak zonder plaats');
    assert.match(zin, /geen uitspraak over uw aansluiting/,
      'dit is de letterlijke grens van §11 en hij hoort op het blad te staan');
  });

  test('er komt geen kleur, geen vermogen en geen wachtrij in het cijfer', () => {
    const t = kpi(kerncijfers(feiten(stand({ afnameRnb: 'ROOD', afnameTennet: 'GEEL', terugRnb: 'ORANJE', terugTennet: 'ROOD' }))), 'Transportcapaciteit');
    const tekst = `${t.waarde} ${t.herkomst}`;
    for (const woord of ['ROOD', 'GEEL', 'ORANJE', 'TRANSPARANT', 'MW', 'wachtrij', 'MIDDENSPANNING', 'HOOGSPANNING']) {
      assert.ok(!tekst.includes(woord), `het kerncijfer draagt '${woord}'`);
    }
    assert.ok(!/\d+\s*(MW|MVA|kW)/.test(tekst), 'het kerncijfer draagt een vermogen');
  });

  test('zonder congestiemeting komt er GEEN vak met onbekend in', () => {
    for (const geen of [undefined, null, { status: STATUS.NIET_MEETBAAR, waarom: 'geen voorraad' }]) {
      const k = kerncijfers(feiten(geen));
      assert.equal(kpi(k, 'Transportcapaciteit'), null,
        'een vak met "onbekend" leest als "wij weten niets"; dan liever drie cijfers');
    }
  });

  test('de gemeenteroute noemt het aantal gebieden en GEEN richting', () => {
    /* §10: op de gemeenteroute kiest de keten met opzet geen gebied. Dan mag
       hier geen richting staan — ook niet "niet vastgesteld", want dat zou
       suggereren dat er één stand bij hoort die wij niet kennen. */
    const k = kerncijfers(feiten({
      status: STATUS.GEMETEN,
      bron: 'Capaciteitskaart elektriciteitsnet, Netbeheer Nederland',
      waarde: { gebieden: [{}, {}, {}, {}, {}, {}, {}] },
    }));
    const t = kpi(k, 'Transportcapaciteit');
    assert.ok(t, 'ook de meerduidige stand is een kerncijfer waard');
    assert.match(t.waarde, /7 gebieden/);
    assert.ok(!/afname|teruglevering/.test(t.waarde),
      'op de gemeenteroute hoort geen richting te staan');
  });

  test('het kerncijfer verdringt de NETBEHEERDER, en niet het dak', () => {
    /* DE PRIORITEIT STAAT HIER VAST, want zij is de hele keuze. De module
       levert maximaal vier cijfers. Met een gemeten dak zijn drie daarvan
       dakoppervlak, vermogen en opbrengst — dat is waarom iemand de rapportage
       aanvraagt — en de vierde plaats was van de netbeheerdersNAAM.

       Gemeten: op de bedrijfspandvoorbeelden stond daar 'Enexis' en verdween de
       congestiestand volledig van dit blad. Een naam is een WIE, de
       transportcapaciteit een KAN, en de drie dakcijfers zijn alle drie een
       bovengrens die alleen betekenis heeft als er transport voor is. De naam
       staat voluit op het infrastructuurblad; de congestiestand staat nergens
       anders in één regel. */
    const k = kerncijfers(feiten(stand({ ...ALLES_VRIJ, afnameRnb: 'ROOD' })));
    assert.equal(k.length, 4);
    assert.deepEqual(k.map((x) => x.label),
      ['Dakoppervlak', 'Indicatief vermogen', 'Indicatieve opbrengst', 'Transportcapaciteit'],
      'de volgorde IS de prioriteit; verandert zij, dan is dat een redactionele keuze');
    assert.equal(kpi(k, 'Netbeheerder'), null);
    assert.equal(kpi(k, 'Bouwjaar'), null);
  });

  test('en zonder congestiestand schuift de netbeheerder vanzelf weer terug', () => {
    /* De keerzijde, en zij hoort gemeten te zijn: het wegvallen van de
       congestiestand mag geen leeg vierde vak opleveren. */
    const k = kerncijfers(feiten(null));
    assert.deepEqual(k.map((x) => x.label),
      ['Dakoppervlak', 'Indicatief vermogen', 'Indicatieve opbrengst', 'Netbeheerder']);
  });
});

describe('de kernzin', () => {
  const zin = (congestie) => {
    const m = samenvattingModule(feiten(congestie), { entiteit: 'pand', rol: 'eigenaar' });
    const v = (m.blokken || []).find((b) => b.soort === 'voorbehoud');
    return v?.tekst || '';
  };

  test('bij beperkte teruglevering gaat de zin over eigen gebruik en opslag', () => {
    const t = zin(stand({ ...ALLES_VRIJ, terugRnb: 'ROOD' }));
    assert.match(t, /is de teruglevering beperkt/);
    assert.match(t, /vol dak levert dan niet/);
    assert.ok(!/wachtrij/.test(t), 'de wachtrij hoort bij een beperkte AFNAME, niet hier');
  });

  test('bij beperkte afname gaat de zin over vermogen vragen en de wachtrij', () => {
    const t = zin(stand({ ...ALLES_VRIJ, afnameRnb: 'ROOD' }));
    assert.match(t, /is de afname beperkt/);
    assert.match(t, /wachtrij/);
    assert.ok(!/is de teruglevering beperkt/.test(t), 'de terugleverzin hoort hier niet ook te staan');
  });

  test('beide beperkt is een DERDE zin en niet de twee achter elkaar', () => {
    const t = zin(stand({ afnameRnb: 'ROOD', afnameTennet: 'TRANSPARANT', terugRnb: 'ROOD', terugTennet: 'TRANSPARANT' }));
    assert.match(t, /knellen afname en teruglevering beide/);
    assert.ok(!/is de afname beperkt\./.test(t), 'dan staan de losse zinnen er ook nog');
  });

  test('geen beperking krijgt een zin MET het voorbehoud erbij', () => {
    const t = zin(stand(ALLES_VRIJ));
    assert.match(t, /geen van beide richtingen/);
    assert.match(t, /geen uitspraak over uw aansluiting/,
      '"geen congestie" zonder voorbehoud leest als een garantie');
  });

  test('zonder meting staat er niets over het net', () => {
    const t = zin(null);
    assert.ok(!/afname|teruglevering|netbeheerder meldt/.test(t),
      'niet gemeten is geen uitspraak, ook niet een voorzichtige');
  });
});

describe('de bron reist mee', () => {
  test('de capaciteitskaart staat in de bronnenlijst zodra zij een cijfer levert', () => {
    /* Een bron die een blad vult maar niet in de lijst staat, komt langs
       licentiepoort L1 zonder dat haar voorwaarden worden getoetst — en haar
       recht draagt een creditplicht. Hetzelfde gat als bij CBS
       Gebiedsindelingen in de vorige ronde. */
    const m = samenvattingModule(feiten(stand({ ...ALLES_VRIJ, afnameRnb: 'ROOD' })), { entiteit: 'pand' });
    assert.ok((m.bronnen || []).some((b) => /Capaciteitskaart/.test(b)),
      `de bronnenlijst is ${JSON.stringify(m.bronnen)}`);
  });

  test('en zij staat er NIET in als zij niets heeft geleverd', () => {
    const m = samenvattingModule(feiten(null), { entiteit: 'pand' });
    assert.ok(!(m.bronnen || []).some((b) => /Capaciteitskaart/.test(b)),
      'een bron noemen die niets leverde, is een bronvermelding zonder gegeven');
  });
});
