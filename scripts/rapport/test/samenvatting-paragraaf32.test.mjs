/* ============================================================================
   TOETS — DE ZES PUNTEN DIE §32 VAN HET EERSTE INHOUDELIJKE BLAD EIST
   ----------------------------------------------------------------------------
   §32 noemt zes dingen die het eerste inhoudelijke blad onmiddellijk duidelijk
   moet maken. Gemeten op de blokkenlijst van `module-samenvatting.mjs`, vóór
   deze ronde:

     de belangrijkste feiten              de kerncijfertegels      · stond er
     welke lokale energieproblematiek     kerncijfer + kernzin     · stond er
     welke commerciële kansen bestaan     —                        · ONTBRAK
     welke technische beperkingen         alleen als voorbehoud    · ONTBRAK
     welke aanvullende gegevens nodig     —                        · ONTBRAK
     wat de aanbevolen vervolgstap is     op 1 van de 5 paden      · ONTBRAK

   DE VERVOLGSTAP VIEL WEG OP VIER VAN DE VIJF PADEN, en dat is de
   belangrijkste van de vier. `const vervolg` stond midden in `kernzin()` en
   werd alleen in de SLOTRETURN gebruikt; de vier vroege returns — gebied,
   portefeuille, toerekeningsweigering en geen gemeten dak — kwamen daar nooit.
   Juist de gebiedsrapportage, het instapproduct van de keten, had daarmee geen
   aanbevolen vervolgstap op blad 1.

   DRIE DINGEN DIE DEZE TOETS BEWAAKT en die geen van drieën uit §32 zelf
   volgen, maar uit wat in deze laag al een keer is misgegaan:

     1 · BLAD 1 EN HET KANSENBLAD NOEMEN DEZELFDE KANSEN. Twee aanroepen van
         `kansenmatrix()` met verschillende opties zouden twee verschillende
         bovenste kansen geven, en dan spreekt het rapport zichzelf tegen. De
         toets vergelijkt de twee lijsten.
     2 · ELKE REGEL DRAAGT EEN HERKOMST EN EEN BRON. Licentiepoort L4 bestaat
         omdat vier kenmerkregels met een waarde erin zonder bronopgave door
         alle poorten kwamen.
     3 · GEEN ADMINISTRATIEVE METADATA ALS COMMERCIEEL INZICHT — de slotregel
         van §32. De kerncijfers mogen geen BAG-identificatie, gemeentecode of
         rapportnummer zijn.

   DE FIXTURES GEBRUIKEN ALLEEN WAARDEN DIE DE BRON ECHT KAN GEVEN: `STATUS` en
   `KLEUR` uit de bronlaag, en geen verzonnen kleur of statusnaam.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { samenvattingModule, kerncijfers, vervolgstap } from '../module-samenvatting.mjs';
import { kansenModule, kansenVoorRapport, KLASSE } from '../module-kansen.mjs';
import { vervolgstappen } from '../modules.mjs';
import { STATUS } from '../bronnen.mjs';
import { MODULESTATUS } from '../contracten.mjs';

const KOP = 'Wat hier commercieel te halen valt';

/* De bloksoorten die `blokHtml()` in render.mjs kent. Een module die een
   soort gebruikt die daar niet staat, levert een leeg blad op zonder dat er
   iets rood wordt. */
const BLOKSOORTEN = new Set([
  'kenmerken', 'voorbehoud', 'rekenstap', 'tabel', 'cases', 'stappen', 'grafiek',
  'kpi', 'credit', 'credits',
]);

/** Een pand met een gemeten dak: het pad dat de slotreturn van kernzin haalt. */
function metDak(extra = {}) {
  return {
    dak: {
      status: STATUS.GEMETEN,
      waarde: { opp_dak_totaal_m2: 1200, opp_dak_plat_m2: 900, opp_dak_schuin_m2: 300 },
    },
    opbrengst: {
      status: STATUS.GEMETEN,
      waarde: { kwh_per_kwp_per_jaar: 950, modelversie: 'PVGIS 5.3' },
    },
    pand: { status: STATUS.GEMETEN, waarde: { bouwjaar: 1998 } },
    gemeente: { naam: 'Arnhem', provincie: 'Gelderland', gemeentecode: '0202' },
    ...extra,
  };
}

const zonderDak = (extra = {}) => ({ ...metDak(), dak: null, opbrengst: null, ...extra });

/* DE VIJF PADEN VAN `kernzin()`, elk met de context die hem kiest. */
const PADEN = [
  {
    naam: 'een gebiedsrapportage',
    feiten: zonderDak(),
    ctx: { entiteit: 'gebied', vastgoedtype: 'gebied', collectief: true, rol: 'gemeente' },
  },
  {
    naam: 'een portefeuillerapportage',
    feiten: zonderDak(),
    ctx: { entiteit: 'portefeuille', vastgoedtype: 'portefeuille', collectief: true, rol: 'ontwikkelaar' },
  },
  {
    naam: 'een object waarvan het dak niet mag worden toegerekend',
    feiten: zonderDak({ toerekening: { dak: { magToerekenen: false } } }),
    ctx: { entiteit: 'verblijfsobject', vastgoedtype: 'appartement', collectief: false, rol: 'bewoner' },
  },
  {
    naam: 'een pand zonder gemeten dak',
    feiten: zonderDak(),
    ctx: { entiteit: 'pand', vastgoedtype: 'bedrijfspand', collectief: false, rol: 'ondernemer' },
  },
  {
    naam: 'een pand met een gemeten dak',
    feiten: metDak(),
    ctx: { entiteit: 'pand', vastgoedtype: 'kantoorpand', collectief: false, rol: 'eigenaar' },
  },
];

const blokVan = (m) => (m.blokken || []).find((b) => b.kop === KOP) || null;

/* HET BLOK IS EEN TABEL VAN TWEE KOLOMMEN — vraag, antwoord. Zie de
   toelichting bij `commercieelBlok()`: als `kenmerken`-blok met een
   herkomstregel per regel mat het 110 tot 122 mm en schoof het van blad 1 af,
   en §32 eist deze punten juist OP blad 1. De toets leest dus rijen en geen
   kenmerkregels, en hij eist de bronopgave één keer in de voet in plaats van
   vier keer in de regels. */
const regelVan = (blok, label) => {
  const rij = (blok?.rijen || []).find((r) => String(r[0]).startsWith(label));
  return rij ? { label: rij[0], waarde: rij[1] } : null;
};

/* ==========================================================================
   1 · DE VIER ONTBREKENDE PUNTEN, OP ELK VAN DE VIJF PADEN
   ========================================================================== */
describe('§32 — de vier punten die op blad 1 ontbraken', () => {
  for (const pad of PADEN) {
    describe(pad.naam, () => {
      const m = samenvattingModule(pad.feiten, pad.ctx);

      test('het blad is GEREED en draagt het commerciële blok', () => {
        assert.equal(m.status, MODULESTATUS.GEREED);
        assert.ok(blokVan(m), `het blok '${KOP}' hoort op blad 1 te staan`);
      });

      test('welke commerciële kansen bestaan', () => {
        const r = regelVan(blokVan(m), 'Kans');
        assert.ok(r, 'er hoort een regel over de kansen te staan');
        assert.ok(String(r.waarde).trim().length > 0, 'en die regel hoort een antwoord te dragen');
      });

      test('welke technische beperkingen bekend zijn', () => {
        const r = regelVan(blokVan(m), 'Bekende technische beperking');
        assert.ok(r);
        assert.ok(String(r.waarde).trim().length > 0);
      });

      test('welke aanvullende gegevens nodig zijn', () => {
        const r = regelVan(blokVan(m), 'Nog nodig van u');
        assert.ok(r);
        assert.ok(String(r.waarde).trim().length > 0);
      });

      test('wat de aanbevolen vervolgstap is', () => {
        const r = regelVan(blokVan(m), 'Aanbevolen vervolgstap');
        assert.ok(r, 'ELK pad hoort een aanbevolen vervolgstap te dragen');
        assert.ok(String(r.waarde).trim().length > 20, 'en die stap hoort een zin te zijn');
        assert.equal(r.waarde, vervolgstap(pad.feiten, pad.ctx));
      });

      test('elke rij draagt een vraag en een antwoord, en geen van beide is leeg', () => {
        const blok = blokVan(m);
        assert.equal(blok.rijen.length, 4, 'vier van de zes punten van §32');
        for (const [vraag, antwoord] of blok.rijen) {
          assert.ok(String(vraag).trim().length > 0);
          assert.ok(String(antwoord).trim().length > 0, `'${vraag}' draagt geen antwoord`);
        }
      });

      test('de bronopgave staat in de voet van het blok — licentiepoort L4', () => {
        /* Een tabelrij draagt haar bron op MODULEniveau; L4 toetst dat de
           module bronnen heeft. De voet zegt het bovendien in het document dat
           de klant leest, zodat de lezer het oordeel kan wegen. */
        const blok = blokVan(m);
        assert.ok(blok.voet, 'het blok hoort een voet met de bronopgave te dragen');
        assert.match(blok.voet, /beoordeling van Vibe Energy/i);
      });

      test('de eigen beoordeling staat in de bronnenlijst van de module', () => {
        assert.ok(
          m.bronnen.some((b) => /eigen beoordeling van Vibe Energy/i.test(b)),
          'een blad met vier regels eigen oordeel hoort die bron te noemen',
        );
      });

      test('het blok gebruikt alleen bloksoorten die de renderer kent', () => {
        for (const b of m.blokken) assert.ok(BLOKSOORTEN.has(b.soort), `onbekende soort '${b.soort}'`);
      });
    });
  }
});

/* ==========================================================================
   2 · DE VERVOLGSTAP IS OP ELK PAD ANDERS EN NOOIT LEEG
   --------------------------------------------------------------------------
   Een vervolgstap die op alle paden dezelfde zin geeft, is een sjabloon en
   geen advies; een die leeg kan zijn, is het gat dat hier is gedicht.
   ========================================================================== */
describe('de aanbevolen vervolgstap per pad', () => {
  test('geen enkel pad levert een lege stap', () => {
    for (const pad of PADEN) {
      const s = vervolgstap(pad.feiten, pad.ctx);
      assert.equal(typeof s, 'string');
      assert.ok(s.trim().length > 20, `'${pad.naam}' levert '${s}'`);
    }
  });

  test('de vijf paden leveren vijf verschillende stappen', () => {
    const stappen = PADEN.map((p) => vervolgstap(p.feiten, p.ctx));
    assert.equal(new Set(stappen).size, stappen.length, 'twee paden geven dezelfde stap');
  });

  test('de beheerder krijgt de bestuurlijke stap en niet de jaarnota', () => {
    const s = vervolgstap(metDak(), { entiteit: 'pand', vastgoedtype: 'kantoorpand', rol: 'beheerder' });
    assert.match(s, /beheert dit object maar beslist er niet over/);
  });

  test('een collectief object krijgt de bestuurlijke stap, ongeacht de rol', () => {
    const s = vervolgstap(metDak(), { entiteit: 'pand', vastgoedtype: 'complex', collectief: true, rol: 'eigenaar' });
    assert.match(s, /bestuurlijk/);
  });

  test('zonder context en zonder feiten komt er nog altijd een stap uit', () => {
    assert.ok(vervolgstap({}, {}).trim().length > 20);
  });

  /* DE KRUISING MET DE MODULE DIE DE VOLLEDIGE STAPPEN DRAAGT. Blad 1 noemt
     ÉÉN stap; `vervolgstappen` noemt ze alle. Zij mogen niet uiteen lopen over
     wat de lezer als eerste moet doen. */
  test('het pandpad noemt hetzelfde eerste gegeven als de vervolgstappenmodule', () => {
    const ctx = { entiteit: 'pand', vastgoedtype: 'kantoorpand', collectief: false, rol: 'eigenaar' };
    const f = metDak({ adres: { status: STATUS.GEMETEN } });
    const mod = vervolgstappen(f, ctx);
    const stappen = mod.blokken.find((b) => b.soort === 'stappen').stappen;
    const eerste = stappen.find((s) => s.wie === 'u');
    assert.match(eerste.wat, /jaarnota|kwartierdata|jaarafrekening/i);
    assert.match(vervolgstap(f, ctx), /jaarnota|kwartierdata/i);
  });
});

/* ==========================================================================
   3 · BLAD 1 EN HET KANSENBLAD SPREKEN ELKAAR NIET TEGEN
   ========================================================================== */
describe('blad 1 noemt dezelfde kansen als het kansenblad', () => {
  for (const pad of PADEN) {
    test(pad.naam, () => {
      const blok = blokVan(samenvattingModule(pad.feiten, pad.ctx));
      const r = regelVan(blok, 'Kans');

      const { kansen } = kansenVoorRapport(pad.feiten, pad.ctx);
      const teDoen = kansen.filter(
        (k) => k.klasse === KLASSE.CONCREET || k.klasse === KLASSE.KANSRIJK
          || k.klasse === KLASSE.COLLECTIEF,
      );

      if (!teDoen.length) {
        assert.match(String(r.waarde), /Geen enkele oplossing/);
        return;
      }
      /* De eerste drie namen staan voluit op blad 1; de rest is geteld. */
      for (const k of teDoen.slice(0, 3)) {
        assert.ok(String(r.waarde).includes(k.naam), `'${k.naam}' hoort op blad 1 te staan`);
      }
      assert.match(r.label, new RegExp(`\\(${teDoen.length}\\)|De kans hier`));
    });
  }

  test('de kansenmodule en blad 1 krijgen dezelfde lijst in dezelfde volgorde', () => {
    const pad = PADEN[4];
    const uitModule = kansenModule(pad.feiten, pad.ctx).kansen.map((k) => k.naam);
    const uitDeel = kansenVoorRapport(pad.feiten, pad.ctx).kansen.map((k) => k.naam);
    assert.deepEqual(uitDeel, uitModule);
  });
});

/* ==========================================================================
   4 · DE SLOTREGEL VAN §32
   ========================================================================== */
describe('geen administratieve metadata als commercieel inzicht', () => {
  const ADMINISTRATIEF = /bag[-: ]|identificatie|gemeentecode|rapportnummer|dataversie|verblijfsobjectid/i;

  test('geen enkel kerncijfer is een administratief gegeven', () => {
    for (const pad of PADEN) {
      for (const k of kerncijfers(pad.feiten)) {
        assert.equal(
          ADMINISTRATIEF.test(`${k.label} ${k.waarde}`), false,
          `kerncijfer '${k.label}: ${k.waarde}' op ${pad.naam}`,
        );
      }
    }
  });

  test('het commerciële blok staat NA de kerncijfers en NA de kernzin', () => {
    for (const pad of PADEN) {
      const blokken = samenvattingModule(pad.feiten, pad.ctx).blokken;
      const i = blokken.findIndex((b) => b.kop === KOP);
      const kpi = blokken.findIndex((b) => b.soort === 'kpi');
      const zin = blokken.findIndex((b) => b.kop === 'Wat deze rapportage zegt');
      assert.ok(i > kpi && i > zin, `op ${pad.naam}: ${i} tegen ${kpi} en ${zin}`);
    }
  });

  test('de kerncijfers staan VOOROP en niet het adresblok', () => {
    /* De slotregel van §32. Dit blad past niet op één vel — 195 tot 281 mm op
       een budget van 189 — en de bladvuller zet de blokken in volgorde neer.
       Staat het adresblok vooraan, dan schuift het commerciële inzicht van
       blad 1 af, en dan staat het niet op het eerste inhoudelijke blad. */
    for (const pad of PADEN) {
      const blokken = samenvattingModule(pad.feiten, pad.ctx).blokken;
      assert.equal(blokken[0].soort, 'kpi', `op ${pad.naam} begint het blad met '${blokken[0].kop || blokken[0].soort}'`);
      const adres = blokken.findIndex((b) => b.kop === 'Waar deze rapportage over gaat');
      const i = blokken.findIndex((b) => b.kop === KOP);
      if (adres !== -1) {
        assert.ok(i < adres, `op ${pad.naam} staat het adresblok (${adres}) voor het inzicht (${i})`);
      }
    }
  });

  test('het adres draagt zijn bron nog, waar het ook staat', () => {
    const pad = PADEN[4];
    const f = { ...pad.feiten, verblijfsobject: { status: STATUS.GEMETEN, waarde: { adresregel: 'Utrechtseweg 310, Arnhem' } } };
    const blok = samenvattingModule(f, pad.ctx).blokken
      .find((b) => b.kop === 'Waar deze rapportage over gaat');
    assert.ok(blok, 'het adresblok hoort er te zijn zolang er een adres is');
    const regel = blok.regels.find((r) => r.label === 'Adres');
    assert.match(regel.bron, /Basisregistratie Adressen en Gebouwen/);
  });

  test('een geblokkeerde aanvraag levert geen commercieel blok op', () => {
    const m = samenvattingModule({ _blokkade: 'geen gemeente vastgesteld' }, {});
    assert.equal(m.status, MODULESTATUS.LEEG);
    assert.equal(blokVan(m), null);
    assert.deepEqual(m.bronnen, []);
  });

  test('een object zonder enig kerncijfer levert geen commercieel blok op', () => {
    const m = samenvattingModule({}, { entiteit: 'pand', vastgoedtype: 'bedrijfspand' });
    assert.equal(m.status, MODULESTATUS.LEEG);
    assert.equal(blokVan(m), null);
  });
});
