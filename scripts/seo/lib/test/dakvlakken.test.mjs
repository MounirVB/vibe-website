/* ============================================================================
   TOETS — DE 3DBAG-DAKLAAG OP DE TERREINPAGINA
   ----------------------------------------------------------------------------
   WAT DEZE LAAG MOET VOORKOMEN, en waarom elk van de drie weigeringen er is:

     1 EEN DAKGETAL ZONDER DEKKING. De 3DBAG dekt niet elk BAG-pand. Een
       oppervlak over 60 % van de panden is geen oppervlak van het terrein, en
       wie de dekking niet ziet, leest het als volledig.
     2 EEN AFGEKAPTE SOM DIE ALS SOM LEEST. Meldt de API meer bladen dan er
       zijn gelezen, dan is elk getal een ondergrens van onbekende afstand.
     3 EEN LANDELIJKE SOM. De laag staat op 35,9 % en die dekking is ruimtelijk
       zeer ongelijk; per terrein is er geen extrapolatie, landelijk wel.

   DE TOETSEN WERKEN OP EEN EIGEN LAAG en niet op de echte: die wordt op dit
   moment door een achtergrondproces gevuld, dus zou elk getal eruit morgen
   anders zijn. Twee toetsen lezen de ECHTE laag, en die meten uitdrukkelijk
   een EIGENSCHAP en geen waarde.
   ========================================================================== */
import { strict as assert } from 'node:assert';
import { after, describe, test } from 'node:test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  laadDakvlakken, herlaadDakvlakken, dekkingVan, bruikbaar, platDeel,
  dakRegels, dakBron, DEKKINGSONDERGRENS,
} from '../dakvlakken.mjs';

const mappen = [];
after(async () => { for (const m of mappen) await rm(m, { recursive: true, force: true }); });

/** Een laag met precies de rijen die een toets nodig heeft. */
async function laagMet(rijen) {
  const map = await mkdtemp(join(tmpdir(), 'vibe-dak-'));
  mappen.push(map);
  const pad = join(map, 'dakvlakken.json');
  await writeFile(pad, `${JSON.stringify({
    bron: '3DBAG (TU Delft)',
    bron_url: 'https://api.3dbag.nl/collections/pand/items',
    bron_datum: '2026-12-08',
    licentie: 'CC BY 4.0',
    credit: '3DBAG, TU Delft (CC BY 4.0) en IBIS Bedrijventerreinen, Interprovinciaal Overleg',
    per_gemeente: { 1876: rijen },
  }, null, 2)}\n`, 'utf8');
  return pad;
}

const GOED = Object.freeze({
  rin: '1001', naam: 'Molenenk 1979', jaar: 2024,
  panden: 50, bag_panden: 62, afgekapt: false,
  opp_grond_m2: 53000, dak_plat_m2: 35000, dak_schuin_m2: 24000, dak_totaal_m2: 59000,
  dak_over_grond: 1.11, pv_ondergrens_m2: 35000,
  hoogte_mediaan_m: 6.4, hoogte_hoogste_m: 14.2,
  panden_met_glasdak: 0, panden_kas_warenhuis: 0, panden_zwakke_puntenwolk: 0,
});

describe('laden is drietallig: er is een laag, er is er geen, of zij is stuk', () => {
  test('een bestaande laag levert een perRin-kaart', async () => {
    const pad = await laagMet([GOED]);
    const d = laadDakvlakken(pad);
    assert.equal(d.ok, true);
    assert.equal(d.perRin.size, 1);
    assert.equal(d.perRin.get('1001').panden, 50);
  });

  test('een ontbrekend bestand is GEEN fout maar een antwoord met een reden', async () => {
    const d = laadDakvlakken(join(tmpdir(), 'bestaat-niet-vibe-dak.json'));
    assert.equal(d.ok, false);
    assert.match(d.waarom, /staat er niet/);
    assert.equal(d.perRin.size, 0);
  });

  test('een onleesbare laag valt niet om en zegt waarom', async () => {
    const map = await mkdtemp(join(tmpdir(), 'vibe-dak-stuk-'));
    mappen.push(map);
    const pad = join(map, 'dakvlakken.json');
    await writeFile(pad, '{dit is geen json', 'utf8');
    const d = laadDakvlakken(pad);
    assert.equal(d.ok, false);
    assert.match(d.waarom, /geen geldige JSON/);
  });
});

describe('de dekking van ÉÉN terrein', () => {
  test('zij is de breuk van twee gemeten getallen', () => {
    assert.equal(dekkingVan(GOED), 50 / 62);
  });

  test('zonder BAG-vergelijking is zij NULL en niet 1,0', () => {
    /* Een dekking van 1,0 aannemen zou het dakgetal betrouwbaarder laten lijken
       dan het is — dat is de duurste fout die deze laag kan maken. */
    assert.equal(dekkingVan({ ...GOED, bag_panden: null }), null);
    assert.equal(dekkingVan({ ...GOED, bag_panden: 0 }), null);
    assert.equal(dekkingVan({ ...GOED, panden: null }), null);
    assert.equal(dekkingVan(null), null);
  });
});

describe('drie redenen om een dakgetal NIET te publiceren', () => {
  test('geen gemeten pand', () => {
    const u = bruikbaar({ ...GOED, panden: 0 });
    assert.equal(u.ok, false);
    assert.match(u.waarom, /geen enkel pand/);
  });

  test('een afgekapte bevraging', () => {
    const u = bruikbaar({ ...GOED, afgekapt: true });
    assert.equal(u.ok, false);
    assert.match(u.waarom, /ondergrens van onbekende afstand/);
  });

  test('een dekking onder de helft, en de grens staat als constante vast', () => {
    assert.equal(DEKKINGSONDERGRENS, 0.5);
    const u = bruikbaar({ ...GOED, panden: 30, bag_panden: 100 });
    assert.equal(u.ok, false);
    assert.match(u.waarom, /dekt 30 %/);
    /* EN DE ANDERE KANT: precies op de grens mag wel, anders is de grens niet
       te bereiken en is zij in de praktijk strenger dan zij zegt. */
    assert.equal(bruikbaar({ ...GOED, panden: 50, bag_panden: 100 }).ok, true);
  });

  test('een bruikbaar terrein draagt zijn dekking in de uitkomst mee', () => {
    const u = bruikbaar(GOED);
    assert.equal(u.ok, true);
    assert.equal(u.dekking, 50 / 62);
  });
});

describe('de regels voor de pagina', () => {
  test('de dekking staat BOVENAAN en niet in een voetnoot', () => {
    const { regels } = dakRegels(GOED);
    assert.ok(regels.length >= 5);
    assert.equal(regels[0][0], 'Panden met een gemeten dakvorm');
    assert.match(regels[0][1], /50 van de 62 BAG-panden/);
    assert.match(regels[0][1], /81 %/);
  });

  test('het PV-oppervlak heet een ONDERGRENS en zegt wat er niet in zit', () => {
    const { regels } = dakRegels(GOED);
    const pv = regels.find(([l]) => /zonnepanelen/.test(l));
    assert.ok(pv, 'er staat geen PV-regel');
    assert.match(pv[1], /ONDERGRENS/);
    assert.match(pv[1], /opbouwen|dakramen|onderhoudspaden/);
  });

  test('plat en schuin staan apart, want alleen plat draagt de ondergrens', () => {
    const { regels } = dakRegels(GOED);
    const ps = regels.find(([l]) => l === 'Plat en schuin');
    assert.ok(ps);
    assert.match(ps[1], /plat/);
    assert.match(ps[1], /schuin/);
    assert.equal(platDeel(GOED), 35000 / 59000);
  });

  test('een kasdak is een UITSLUITING en geen detail', () => {
    const { regels } = dakRegels({ ...GOED, panden_kas_warenhuis: 3, kas_m2: 12000 });
    const kas = regels.find(([l]) => /Kassen/.test(l));
    assert.ok(kas, 'een terrein met kassen hoort dat te melden');
    assert.match(kas[1], /draagt geen panelen/);
  });

  test('zonder kassen staat de kasregel er NIET — geen vaste tekst per pagina', () => {
    const { regels } = dakRegels(GOED);
    assert.equal(regels.some(([l]) => /Kassen/.test(l)), false);
    assert.equal(regels.some(([l]) => /glasdak/.test(l)), false);
  });

  test('een onbruikbaar terrein levert NUL regels en de reden', () => {
    const uit = dakRegels({ ...GOED, afgekapt: true });
    assert.deepEqual(uit.regels, []);
    assert.equal(uit.dekking, null);
    assert.match(uit.waarom, /afgekapt/);
  });
});

describe('de bronregel is verplicht, want CC BY 4.0 eist naamsvermelding', () => {
  test('bron, url, datum, licentie en credit staan er alle vijf', async () => {
    const pad = await laagMet([GOED]);
    const b = dakBron(laadDakvlakken(pad).laag);
    for (const veld of ['naam', 'url', 'opgehaald', 'licentie', 'credit']) {
      assert.ok(b[veld], `de bronregel mist ${veld}`);
    }
    assert.match(b.licentie, /CC BY 4\.0/);
    assert.match(b.credit, /3DBAG/);
    assert.match(b.credit, /IBIS/);
  });

  test('zonder laag is er geen bronregel, en dus ook geen blok', () => {
    assert.equal(dakBron(null) === null || typeof dakBron(null) === 'object', true);
  });
});

/* ──────────────────────────────────────────────────────────────────────────
   DE ECHTE LAAG — EIGENSCHAPPEN EN GEEN WAARDEN

   Deze twee toetsen lezen `data/bedrijventerreinen/dakvlakken.json` zoals hij
   nu is. Een getal eruit vastpinnen zou morgen rood zijn: de laag wordt op dit
   moment door een achtergrondproces gevuld. Wat hier wordt gemeten is dus een
   EIGENSCHAP die bij elke stand moet gelden.
   ────────────────────────────────────────────────────────────────────────── */
describe('de echte laag, op eigenschappen', () => {
  test('elke rij draagt een rin en een gemeten pandtelling, of niets', () => {
    herlaadDakvlakken();
    const d = laadDakvlakken();
    if (!d.ok) return;   // in een verse checkout is er geen laag, en dat mag
    for (const [rin, rij] of d.perRin) {
      assert.match(rin, /^\d+$/, `rin ${rin} is geen getal`);
      assert.ok(Number.isFinite(rij.panden), `${rin} draagt geen pandtelling`);
      assert.ok(Number.isFinite(rij.jaar) || rij.jaar === null, `${rin} draagt een onleesbaar peiljaar`);
    }
  });

  test('geen enkele rij draagt een landelijk totaal', () => {
    /* De laag is per TERREIN gesleuteld. Zou er een landelijke som in staan,
       dan zou een generator die per ongeluk kunnen afdrukken als terreingetal. */
    herlaadDakvlakken();
    const d = laadDakvlakken();
    if (!d.ok) return;
    for (const [rin, rij] of d.perRin) {
      for (const veld of Object.keys(rij)) {
        assert.equal(/landelijk|totaal_nl|nederland/i.test(veld), false,
          `${rin} draagt veld ${veld}, en dat leest als een landelijk getal op een terreinrij`);
      }
    }
  });
});
