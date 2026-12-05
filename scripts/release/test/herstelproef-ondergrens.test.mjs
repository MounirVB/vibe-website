/* ============================================================================
   TOETS — DE HERSTELPROEF KAN NIET MEER PASS ZEGGEN OVER EEN LEGE BRON
   ----------------------------------------------------------------------------
   DRIE GEMETEN GATEN IN DE PROEF VAN §60, en alle drie hebben dezelfde vorm:
   de proef mat iets kleiner dan wat zij beweerde te dekken, en zij zei dat
   nergens.

   1 · EEN VERDWENEN CONFIGURATIEPAD WERD STIL OVERGESLAGEN.
       `kopieerUitRepo()` deed `if (!existsSync(van)) continue;`. Verdween
       `data/prijzen` of `data/netbeheerders`, dan bleef het onderdeel
       'configuratie' PASS zeggen over `package.json` alleen. De enige haak was
       `begin.bestanden > 0`, en één bestand is meer dan nul.

   2 · DE GEOGRAFISCHE DATAVERSIES WERDEN OP VIJF VAN 342 PROFIELEN GEPROEFD.
       `readdirSync(map).sort().slice(0, 5)`. De toelichting noemde dat een
       snelheidskeuze; voor §60 'Geografische dataversies' bleven 337 profielen
       ongemeten, en een versiemigratiescenario — een profiel van de VORIGE
       vorm naast de huidige — kwam er helemaal niet in voor.

   3 · DE CAPACITY-MOMENTOPNAME HAD EEN VORM DIE HET PRODUCT NIET KENT.
       De proef fabriceerde `{gemeten_op, bron, gebieden:[{postcode, AFNAME,
       TERUGLEVERING}]}`. De ECHTE momentopname staat in
       `scripts/rapport/capaciteit/voorraad.mjs` en draagt
       `{_wat,_recht,_bron,bronversie,gemeten_op,fouten,niet_opgehaald,
       bestanden{…}}`. Een herstel van een vorm die nergens wordt
       weggeschreven, bewijst niets over de vorm die er wél staat.

   WAT DEZE TOETS METEN MOET, EN WAT NIET. Hij draait de negen herstelproeven
   NIET — dat doet `releasepoorten.test.mjs`, en daar hoort het ook, want die
   run kost een Postgres-cluster. Hier worden de EIGENSCHAPPEN gemeten die
   maken dat een PASS iets betekent: de ondergrens per onderdeel, de melding
   van een ontbrekend verplicht pad, de volledigheid van de profielkopie, en de
   koppeling met de echte lezer van de momentopname.

   DE NOEMER KOMT NERGENS UIT DEZE TOETS. Het aantal profielen wordt uit
   `data/gebiedsprofielen/index.json` geteld en niet opgeschreven: een getal
   hier zou bij de volgende profielronde rood worden op een UITBREIDING in
   plaats van op een verlies.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  readFileSync, existsSync, mkdtempSync, mkdirSync, rmSync, readdirSync, statSync, writeFileSync,
} from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

import { ALLE_ONDERDELEN, VRAAGT_POSTGRES, proef } from '../herstelproef.mjs';
import { PROFIELVERSIE, migreerVorm } from '../../rapport/gebiedsprofielen/profiel.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/** De mapproeven: alles behalve de twee die een database vragen. */
const MAPONDERDELEN = ALLE_ONDERDELEN.filter((o) => !VRAAGT_POSTGRES.includes(o.naam));

/** Hoeveel bestanden er in een map staan, recursief. */
function tel(map) {
  let n = 0;
  const loop = (m) => {
    for (const naam of readdirSync(m)) {
      const vol = join(m, naam);
      if (statSync(vol).isDirectory()) loop(vol); else n += 1;
    }
  };
  if (existsSync(map)) loop(map);
  return n;
}

/** Een wegwerpmap die na de toets weer weg is. */
function wegwerp(fn) {
  const map = mkdtempSync(join(tmpdir(), 'vibe-ondergrens-'));
  try { return fn(map); } finally { rmSync(map, { recursive: true, force: true }); }
}

/* ==========================================================================
   1 · ELK ONDERDEEL DRAAGT EEN ONDERGRENS
   ========================================================================== */
describe('elk maponderdeel noemt zijn eigen ondergrens', () => {
  test('er zijn mapproeven om te meten', () => {
    assert.ok(MAPONDERDELEN.length > 0, 'er is geen enkel maponderdeel; dan meet deze bundel niets');
  });

  for (const o of MAPONDERDELEN) {
    test(`${o.naam} · zetKlaar levert een ondergrens en een lijst ontbrekende paden`, () => {
      wegwerp((map) => {
        const bron = join(map, 'bron');
        mkdirSync(bron, { recursive: true });
        const klaar = o.zetKlaar(bron);
        assert.ok(klaar && typeof klaar === 'object',
          `${o.naam}: zetKlaar geeft geen uitkomst terug; dan is er geen ondergrens te lezen`);
        assert.ok(Number.isInteger(klaar.ondergrens) && klaar.ondergrens >= 1,
          `${o.naam}: zetKlaar noemt geen ondergrens (${JSON.stringify(klaar.ondergrens)}). `
          + 'Zonder ondergrens blijft de proef PASS zeggen zodra er één bestand overblijft.');
        assert.ok(Array.isArray(klaar.ontbreekt),
          `${o.naam}: zetKlaar noemt geen lijst ontbrekende paden; een verdwenen bron is dan stil`);
        const gezet = tel(bron);
        assert.ok(gezet >= klaar.ondergrens,
          `${o.naam}: er zijn ${gezet} bestanden klaargezet en de ondergrens is ${klaar.ondergrens}`);
      });
    });
  }

  test('een onderdeel dat een VERPLICHT pad mist, komt niet door stap 1', () => {
    /* De mutatieproef van deze bundel: een onderdeel dat één bestand neerzet
       en meldt dat er een pad ontbreekt, hoort te MISLUKKEN — ook al is dat
       ene bestand meer dan nul. Precies het geval waarin de oude proef PASS
       zei over `package.json` alleen. */
    const r = proef({
      naam: 'proefonderdeel met een verdwenen pad',
      wat: 'de mutatieproef van de ondergrens',
      dekt: null,
      zetKlaar: (bron) => {
        writeFileSync(join(bron, 'overgebleven.json'), '{}\n');
        return { toelichting: 'één bestand over', ondergrens: 2, ontbreekt: ['data/verdwenen-register'] };
      },
      maakStuk: (bron) => {
        rmSync(join(bron, 'overgebleven.json'));
        return 'het laatste bestand verwijderd';
      },
    });
    assert.equal(r.ok, false,
      'een onderdeel met een ontbrekend verplicht pad kwam door de proef; dan meldt §60 een '
      + 'herstel over een bron die niet volledig was');
    const stap1 = r.stappen.find((s) => s.hoe === 'klaarzetten');
    assert.ok(stap1, 'er is geen stap klaarzetten meer');
    assert.equal(stap1.ok, false);
    assert.match(stap1.toelichting, /verdwenen-register/,
      `de melding noemt het ontbrekende pad niet: ${stap1.toelichting}`);
  });

  test('een onderdeel ONDER zijn ondergrens komt niet door stap 1', () => {
    const r = proef({
      naam: 'proefonderdeel onder de ondergrens',
      wat: 'de tweede mutatieproef van de ondergrens',
      dekt: null,
      zetKlaar: (bron) => {
        writeFileSync(join(bron, 'een.json'), '{}\n');
        return { toelichting: 'één bestand', ondergrens: 5, ontbreekt: [] };
      },
      maakStuk: (bron) => { rmSync(join(bron, 'een.json')); return 'weg'; },
    });
    assert.equal(r.ok, false, 'één bestand kwam door een ondergrens van vijf');
    const stap1 = r.stappen.find((s) => s.hoe === 'klaarzetten');
    assert.match(stap1.toelichting, /ondergrens/i,
      `de melding noemt de ondergrens niet: ${stap1.toelichting}`);
  });

  test('een onderdeel dat zijn ondergrens HAALT, komt er wel door', () => {
    /* Zonder dit geval zou de bundel ook groen staan als stap 1 altijd faalt,
       en dan meet hij niets. */
    const r = proef({
      naam: 'proefonderdeel dat klopt',
      wat: 'de positieve kant van de ondergrens',
      dekt: null,
      zetKlaar: (bron) => {
        for (const n of ['a', 'b', 'c']) writeFileSync(join(bron, `${n}.json`), `{"n":"${n}"}\n`);
        return { toelichting: 'drie bestanden', ondergrens: 3, ontbreekt: [] };
      },
      maakStuk: (bron) => { rmSync(join(bron, 'b.json')); return 'één verwijderd'; },
    });
    assert.equal(r.ok, true,
      `een kloppend onderdeel mislukte: ${r.stappen.map((s) => `${s.hoe}: ${s.toelichting}`).join(' | ')}`);
  });
});

/* ==========================================================================
   2 · DE GEOGRAFISCHE DATAVERSIES GAAN OVER ALLE PROFIELEN
   ========================================================================== */
describe('geografische dataversies: alle profielen, en een vorige vorm ernaast', () => {
  const INDEX = join(WORTEL, 'data', 'gebiedsprofielen', 'index.json');
  const onderdeel = ALLE_ONDERDELEN.find((o) => o.dekt === 'Geografische dataversies');

  /** Hoeveel profielen de index zelf claimt. De noemer komt uit de bron. */
  const uitIndex = () => {
    const j = JSON.parse(readFileSync(INDEX, 'utf8'));
    const lijst = Array.isArray(j) ? j : (j.profielen || []);
    return lijst.length;
  };

  test('het onderdeel bestaat en de index is te lezen', () => {
    assert.ok(onderdeel, "geen onderdeel dekt §60 'Geografische dataversies'");
    assert.ok(existsSync(INDEX), 'data/gebiedsprofielen/index.json ontbreekt; dan is er geen noemer');
    assert.ok(uitIndex() > 5,
      `de index noemt ${uitIndex()} profielen; onder de zes meet deze toets het verschil niet`);
  });

  test('de proef zet ELK profiel uit de index klaar, niet de eerste vijf', () => {
    wegwerp((map) => {
      const bron = join(map, 'bron');
      mkdirSync(bron, { recursive: true });
      const klaar = onderdeel.zetKlaar(bron);
      /* ====================================================================
         DE TELLING GAAT OVER ALLE SOORTMAPPEN EN NIET OVER `gemeente` ALLEEN.
         --------------------------------------------------------------------
         Hier stond `tel(.../gemeente)`, en dat was juist zolang de profielmap
         één soort droeg. Gemeten op 5 december 2026 draagt zij er DRIE: 342
         gemeenten, 12 provincies en 4 netgebieden, samen 358 in de index. De
         oude telling gaf 343 van de 358 — de 342 gemeenten plus het
         migratiebestand — en maakte deze toets rood terwijl `zetKlaar()` alle
         358 correct had gekopieerd en `ontbreekt` leeg was.

         DIT IS EEN TOETS DIE ZIJN OMGEVING VASTPINDE in plaats van de
         koppeling: hij nam de MAPSTRUCTUUR aan in plaats van de index te
         volgen. De eis is onveranderd — élk profiel uit de index staat klaar —
         en zij wordt nu soortonafhankelijk gemeten.
         ==================================================================== */
      const wortel = join(bron, 'data', 'gebiedsprofielen');
      const profielen = readdirSync(wortel, { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .reduce((som, e) => som + tel(join(wortel, e.name)), 0);
      assert.ok(profielen >= uitIndex(),
        `${profielen} van de ${uitIndex()} profielen uit de index zijn klaargezet. Een proef over een `
        + 'steekproef van vijf zegt niets over de andere; §60 vraagt de geografische dataversies.');
      assert.deepEqual(klaar.ontbreekt, [],
        `de index noemt profielen die niet op schijf staan: ${JSON.stringify(klaar.ontbreekt)}`);
    });
  });

  test('er staat een profiel van de VORIGE vorm naast de huidige', () => {
    /* HET VERSIEMIGRATIESCENARIO. Zonder een bestand van vorm 1 bewijst het
       herstel niets over een boom waarin twee vormen naast elkaar staan — en
       dat is precies de toestand tijdens een migratie. */
    wegwerp((map) => {
      const bron = join(map, 'bron');
      mkdirSync(bron, { recursive: true });
      onderdeel.zetKlaar(bron);
      const gemeente = join(bron, 'data', 'gebiedsprofielen', 'gemeente');
      const vormen = readdirSync(gemeente)
        .filter((n) => n.endsWith('.json'))
        .map((n) => ({ n, v: Number(JSON.parse(readFileSync(join(gemeente, n), 'utf8')).profielversie) }));
      const oud = vormen.filter((x) => x.v < PROFIELVERSIE);
      const nieuw = vormen.filter((x) => x.v === PROFIELVERSIE);
      assert.ok(nieuw.length > 0, 'er staat geen profiel van de HUIDIGE vorm klaar');
      assert.ok(oud.length > 0,
        `er staat geen profiel van een vorige vorm klaar (huidige vorm is ${PROFIELVERSIE}); `
        + 'een versiemigratiescenario wordt dan niet geproefd');
    });
  });

  test('dat profiel van de vorige vorm is een vorm die de code KENT', () => {
    /* VALKUIL 3: een toets die een fictie meet. `profielversie: 0` zou hier
       ook 'een vorige vorm' zijn en door de migratie worden geweigerd. De
       echte migratiefunctie is de meetlat. */
    wegwerp((map) => {
      const bron = join(map, 'bron');
      mkdirSync(bron, { recursive: true });
      onderdeel.zetKlaar(bron);
      const gemeente = join(bron, 'data', 'gebiedsprofielen', 'gemeente');
      const oud = readdirSync(gemeente)
        .filter((n) => n.endsWith('.json'))
        .map((n) => JSON.parse(readFileSync(join(gemeente, n), 'utf8')))
        .filter((p) => Number(p.profielversie) < PROFIELVERSIE);
      assert.ok(oud.length > 0, 'er is geen profiel van een vorige vorm om te migreren');
      for (const p of oud) {
        const m = migreerVorm(p);
        assert.equal(m.ok, true,
          `migreerVorm weigert het klaargezette profiel van vorm ${p.profielversie}: ${m.waarom}`);
        assert.equal(Number(m.profiel.profielversie), PROFIELVERSIE);
      }
    });
  });
});

/* ==========================================================================
   3 · DE CAPACITY-MOMENTOPNAME WORDT DOOR HET PRODUCT GELEZEN
   ========================================================================== */
describe('Capacity-momentopname: de vorm die het product werkelijk wegschrijft', () => {
  const onderdeel = ALLE_ONDERDELEN.find((o) => o.dekt === 'Capacity Intelligence-snapshots');

  test('het onderdeel bestaat', () => {
    assert.ok(onderdeel, "geen onderdeel dekt §60 'Capacity Intelligence-snapshots'");
  });

  test('de klaargezette momentopname draagt de velden van de echte voorraad', () => {
    /* De veldnamen komen uit `vernieuwVoorraad()` in
       scripts/rapport/capaciteit/voorraad.mjs. Zij staan hier als lijst omdat
       deze toets juist moet vallen als de proef een EIGEN vorm verzint. */
    wegwerp((map) => {
      const bron = join(map, 'bron');
      mkdirSync(bron, { recursive: true });
      onderdeel.zetKlaar(bron);
      const pad = join(bron, 'capaciteit', 'voorraad.json');
      assert.ok(existsSync(pad),
        `de momentopname staat niet op ${join('capaciteit', 'voorraad.json')} — dat is het pad dat `
        + 'voorraadpad() oplevert, en een proef op een ander pad wordt door de echte lezer nooit gezien');
      const v = JSON.parse(readFileSync(pad, 'utf8'));
      for (const veld of ['_wat', '_recht', '_bron', 'bronversie', 'gemeten_op', 'fouten', 'niet_opgehaald', 'bestanden']) {
        assert.ok(Object.hasOwn(v, veld),
          `de klaargezette momentopname mist '${veld}'. De echte voorraad draagt dat veld; een `
          + 'herstel van een vorm die nergens wordt weggeschreven, bewijst niets.');
      }
      assert.ok(Object.keys(v.bestanden).length > 0,
        'de momentopname draagt nul brondossiers; dan is er niets om terug te zetten');
    });
  });

  test('het onderdeel heeft een leeshaak die de ECHTE lezer gebruikt', () => {
    assert.equal(typeof onderdeel.leest, 'function',
      'het onderdeel draagt geen `leest`-haak. Zonder die haak meet de proef alleen bytes en niet '
      + 'of het PRODUCT de teruggezette momentopname nog kan gebruiken.');
  });

  test('de leeshaak zegt JA op de klaargezette stand en NEE op de beschadigde', () => {
    /* VALKUIL 10: meet de KOPPELING en niet de omgeving. Zonder voorraad dit,
       met voorraad dat — in één en dezelfde wegwerpmap. */
    wegwerp((map) => {
      const bron = join(map, 'bron');
      mkdirSync(bron, { recursive: true });
      onderdeel.zetKlaar(bron);
      const heel = onderdeel.leest(bron);
      assert.equal(heel.ok, true,
        `de echte lezer kan de klaargezette momentopname niet gebruiken: ${heel.toelichting}`);

      onderdeel.maakStuk(bron);
      const stuk = onderdeel.leest(bron);
      assert.equal(stuk.ok, false,
        'de echte lezer vindt de BESCHADIGDE momentopname nog bruikbaar. Dan meet de leeshaak '
        + `niets: ${stuk.toelichting}`);
    });
  });

  test('de hele proef van dit onderdeel komt door alle stappen', () => {
    const r = proef(onderdeel);
    assert.equal(r.ok, true,
      `de Capacity-proef mislukte: ${r.stappen.map((s) => `${s.hoe}: ${s.toelichting}`).join(' | ')}`);
    /* En de leesstappen staan er werkelijk in; een haak die nooit wordt
       aangeroepen, meet niets (valkuil 9). */
    const leesstappen = r.stappen.filter((s) => /lee[sz]/i.test(s.hoe));
    assert.ok(leesstappen.length >= 2,
      `${leesstappen.length} leesstap(pen) in de uitkomst; verwacht er twee: na de schade en na het `
      + `herstel. Stappen: ${r.stappen.map((s) => s.hoe).join(', ')}`);
  });
});
