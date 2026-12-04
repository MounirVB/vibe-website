/* ============================================================================
   TOETS — DE NAAD VAN §17: CAPACITY EN NETBEHEERDER IN AREA INTELLIGENCE
   ----------------------------------------------------------------------------
   DIT IS DE REGRESSIETOETS VAN HET GAT, en hij meet door de ingangen die er
   VÓÓR deze ronde al waren: `voorRapportage()`, `voorSeo()` en
   `voorAuthority()` uit profiel.mjs. Dat is met opzet — een toets die
   uitsluitend een nieuw bestand aanroept, bewijst dat dat bestand bestaat en
   niet dat het gat dicht is.

   WAT ER GEMETEN IS VÓÓR DE REPARATIE, op 4 december 2026 in deze werkboom:

     · `data/gebiedsprofielen/gemeente` telt 342 bestanden. Een grep over alle
       342 geeft NUL treffers op congestie, netvlak, netbeheer, sector,
       bedrijfstak, initiatief en elektrificatie;
     · van de negen veldsleutels in die bestanden dragen vier er 342 keer een
       waarde en vijf er nul keer;
     · `voorSeo()` en `voorAuthority()` leverden geen enkel §16-kenmerk, want
       het begrip bestond niet: er was geen kenmerkenboek en geen veld in de
       projectie waarin een netbeheerder of een congestiestand kon staan.

   DRIE DINGEN DIE DEZE TOETS BEWAKEN, en alle drie zijn een EIS en geen
   voorkeur:

     1. een §16-kenmerk bereikt de drie projecties;
     2. de capaciteitskenmerken komen NOOIT in de SEO-projectie. Dat is niet
        een vlag in het kenmerkenboek maar `RECHTEN.capaciteitskaart.publiek`,
        die op haar beurt op `PER_GEBRUIKSVORM.SEO_PAGINA = GEWEIGERD` rust;
     3. de bron en de creditregel van een kenmerk komen in de bronnenlijst van
        het profiel. Een gerenderde waarde zonder bron is precies wat L4 van de
        licentiepoort tegenhoudt.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

/* EEN NAAMRUIMTE-IMPORT EN GEEN NAAMSIMPORT, en dat is geen stijlkeuze.
   `import { metKenmerken }` laat dit bestand op een profiel.mjs ZONDER die
   export al bij het laden stranden met een SyntaxError, en dan is de uitslag
   "het bestand bestaat niet" in plaats van "het profiel draagt geen
   §16-kenmerk". Een regressietoets moet het GAT kunnen noemen, niet alleen
   omvallen; daarom worden de vijf ingangen hieronder per stuk gemeten. */
import * as PROFIEL from '../profiel.mjs';
import { kenmerkenUitRegisters } from '../kenmerkregisters.mjs';
import { KENMERKEN } from '../kenmerken.mjs';
import { RECHTEN } from '../../bronnen.mjs';
import { gebruikteBronnen } from '../../licentiepoort.mjs';
import { bestandenUitRijen, gebiedsstatusVoorGemeente } from '../../capaciteit/index.mjs';
import { uitbreidingenVoorGebied } from '../../capaciteit/netuitbreidingen.mjs';
import { kenmerkenVoorGemeente } from '../kenmerken.mjs';
import { initiatievenVoor, OPLOSSINGEN_PER_SOORT } from '../../initiatieven.mjs';
import { rijenVan, PC6, TENNET, PROJECTEN, JAREN } from '../../capaciteit/test/hulp.mjs';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const profielVan = (bestand) => JSON.parse(
  readFileSync(join(WORTEL, 'data', 'gebiedsprofielen', 'gemeente', bestand), 'utf8'),
);
const lees = (...p) => JSON.parse(readFileSync(join(WORTEL, ...p), 'utf8'));

const BESTANDEN = bestandenUitRijen({
  pc6: rijenVan(PC6), tennet: rijenVan(TENNET),
  projecten: rijenVan(PROJECTEN), jaren: rijenVan(JAREN),
  bronversie: 'fixture-2026-11-30',
});

/**
 * De vijf ingangen van profiel.mjs, elk met een eigen faalboodschap.
 *
 * Mist er één, dan noemt de boodschap het GAT en niet de ontbrekende export.
 */
function ingang(naam, watHetGatIs) {
  const fn = PROFIEL[naam];
  assert.equal(typeof fn, 'function', `profiel.mjs kent geen ${naam}(): ${watHetGatIs}`);
  return fn;
}
const metKenmerken = (...a) => ingang(
  'metKenmerken',
  'een gebiedsprofiel kan geen §16-kenmerk dragen, dus Capacity en Netbeheerder '
  + 'Intelligence zijn in Area Intelligence niet ontsloten',
)(...a);
const voorSeo = (...a) => ingang('voorSeo', 'er is geen SEO-projectie')(...a);
const voorAuthority = (...a) => ingang('voorAuthority', 'er is geen Authority-projectie')(...a);
const voorRapportage = (...a) => ingang('voorRapportage', 'er is geen rapportageprojectie')(...a);
const rechtenVoor = (...a) => ingang('rechtenVoor', 'er is geen rechtenafleiding')(...a);

/** Een echt bewaard profiel, verrijkt met de §16-kenmerken van zijn gemeente. */
async function verrijkt(bestand, gemeentecode) {
  const basis = profielVan(bestand);
  const { kenmerken } = await kenmerkenUitRegisters(gemeentecode);
  const uit = metKenmerken(basis, kenmerken);
  assert.equal(uit.ok, true, uit.waarom);
  return uit.profiel;
}

/** Hetzelfde, maar met de gemeten capaciteitsfixture erbij. */
async function verrijktMetVoorraad(bestand, gemeentecode) {
  const basis = profielVan(bestand);
  const congestie = await gebiedsstatusVoorGemeente(gemeentecode, { bestanden: BESTANDEN });
  const w = congestie.waarde;
  const kenmerken = kenmerkenVoorGemeente({
    gemeentecode,
    netbeheerders: lees('data', 'bewijs', 'netbeheerders.json'),
    bedrijfstakken: lees('data', 'bewijs', 'bedrijfstakken.json'),
    congestie,
    uitbreidingen: w
      ? uitbreidingenVoorGebied({
        voedingsgebieden: (w.voedingsgebieden || []).map((v) => v.identificatie),
        congestiegebieden: (w.tennetstations || []).map((t) => t.identificatie),
        projectrijen: rijenVan(PROJECTEN),
      })
      : null,
    initiatieven: initiatievenVoor({ gemeentecode }),
    oplossingen_per_soort: OPLOSSINGEN_PER_SOORT,
  });
  const uit = metKenmerken(basis, kenmerken);
  assert.equal(uit.ok, true, uit.waarom);
  return uit.profiel;
}

/* ========================================================================== */
describe('een bewaard gebiedsprofiel draagt na verrijking §16-kenmerken', () => {
  test('metKenmerken bestaat en levert alle acht kenmerken op een echt profiel', async () => {
    const p = await verrijkt('GM0202@2026.json', '0202');
    assert.equal(Object.keys(p.kenmerken).length, 8);

    /* ======================================================================
       DE GEVULDE VELDEN HANGEN AF VAN DE OMGEVING, EN DAT MAG EEN TOETS NIET
       VASTPINNEN.
       ----------------------------------------------------------------------
       Deze bewering stond op `deepEqual(…, [7, 9])` en werd rood bij de
       integratie: gemeten `[7, 9, 10, 11]`. Dat was GEEN defect maar meer
       dekking — velden 10 (`netcongestie`) en 11 (`netuitbreidingen`) komen
       uit `capaciteitskaart_voorraad`, en die voorraad was aanwezig.

       Op een machine ZONDER die voorraad zijn er twee, met de voorraad vier.
       Een `deepEqual` op de volledige lijst is daarmee een toets die op de ene
       machine groen is en op de andere rood — en een intermitterende toets is
       erger dan een ontbrekende: hij leert de lezer opnieuw draaien in plaats
       van kijken.

       De toets splitst daarom in twee beweringen die BEIDE deterministisch
       zijn: de velden die altijd kunnen (7 en 9) horen er altijd te zijn, en
       de voorraadvelden (10 en 11) horen er te zijn PRECIES wanneer de
       voorraad er is. Dat tweede is scherper dan de oude pin, want het meet
       de koppeling in plaats van een momentopname ervan.
       ====================================================================== */
    const gevuld = p.kenmerkdekking.velden16_gevuld;
    const { bestandenUitVoorraad } = await import('../../capaciteit/voorraad.mjs');
    const heeftVoorraad = bestandenUitVoorraad() !== null;

    for (const veld of [7, 9]) {
      assert.ok(gevuld.includes(veld),
        `§16-veld ${veld} hoort ALTIJD gevuld te zijn voor Arnhem — het komt niet uit de `
        + `capaciteitsvoorraad. Gemeten: ${JSON.stringify(gevuld)}`);
    }
    for (const veld of [10, 11]) {
      assert.equal(
        gevuld.includes(veld), heeftVoorraad,
        `§16-veld ${veld} komt uit capaciteitskaart_voorraad en hoort dus gevuld te zijn PRECIES `
        + `wanneer die voorraad er is. Voorraad aanwezig: ${heeftVoorraad}; veld gevuld: `
        + `${gevuld.includes(veld)}. Gemeten lijst: ${JSON.stringify(gevuld)}`,
      );
    }
    /* En niets BUITEN die vier, anders glipt een nieuw veld stil mee. */
    assert.deepEqual([...gevuld].sort((a, b) => a - b).filter((v) => ![7, 9, 10, 11].includes(v)), [],
      `er is een §16-veld gevuld dat deze toets niet kent: ${JSON.stringify(gevuld)}. Komt er een `
      + 'veld bij, werk deze toets dan bij in plaats van hem te verruimen.');
  });

  test('metKenmerken weigert een sleutel die niet in het kenmerkenboek staat', () => {
    const uit = metKenmerken({ velden: {} }, { verzonnen_kenmerk: { vervallen: false } });
    assert.equal(uit.ok, false);
    assert.match(uit.waarom, /kenmerkenboek/);
  });

  test('de bron van een kenmerk komt in de bronnenlijst van het profiel', async () => {
    const basis = profielVan('GM0202@2026.json');
    const p = await verrijkt('GM0202@2026.json', '0202');
    assert.ok(p.bronnen.length > basis.bronnen.length,
      'de bronnenlijst groeide niet; dan is er een gerenderde waarde zonder bron');
    assert.ok(p.bronnen.some((b) => /81575NED/.test(b)), 'de CBS-bedrijfstakkenbron ontbreekt');
    assert.ok(p.bronnen.some((b) => /netbeheerderregister/i.test(b)), 'de netbeheerderbron ontbreekt');
  });

  test('en de verplichte creditregel van die bron reist mee', async () => {
    const p = await verrijkt('GM0202@2026.json', '0202');
    for (const [, k] of Object.entries(p.kenmerken)) {
      if (k.vervallen) continue;
      const r = rechtenVoor(k.bron);
      assert.equal(r.ok, true, `de bron '${k.bron}' is door de licentiepoort niet te plaatsen`);
      if (r.credit) {
        assert.ok(p.credits.includes(r.credit),
          `de creditregel van '${k.bron}' staat niet in credits`);
      }
    }
  });

  test('een kenmerk met klantrapport: false levert een licentiebevinding en geen stilte', async () => {
    /* GEMETEN GRENS. Geen van de vijf kenmerkbronnen staat vandaag op
       `klantrapport: false`, dus deze tak zou nul keer treffen. Daarom wordt
       hij hier met een nagebootst kenmerk geraakt — anders meet de regel in
       metKenmerken() niets. */
    assert.equal(RECHTEN.ep_online.klantrapport, false);
    const uit = metKenmerken({ velden: {}, bronnen: [], credits: [] }, {
      netbeheerder: {
        vervallen: false, sleutel: 'netbeheerder', titel: 'x', veld16: 9,
        waarde: { netbeheerder: 'x' }, bron: 'EP-Online (RVO) — energielabels',
        route: 'netbeheerder_register', methode: 'nagebootst', herkomst: 'AFGELEID',
        publiek: false, geldt_voor: 'GEBIED', geldt_niet_voor: [],
      },
    });
    assert.equal(uit.ok, true);
    assert.equal(uit.profiel.licentiebevindingen.length, 1);
    assert.match(uit.profiel.licentiebevindingen[0].waarom, /klantrapport: false/);
  });
});

/* ========================================================================== */
describe('de drie projecties, en het verschil tussen klantrapport en openbaar', () => {
  test('voorAuthority noemt de §16-groepen die GEEN bron hebben bij naam', async () => {
    const p = await verrijkt('GM0202@2026.json', '0202');
    const a = voorAuthority(p);
    assert.equal(a.ok, true);
    const sleutels = a.niet_gemeten.map((x) => x.sleutel);
    for (const s of ['energielabelverdeling', 'elektrificatie']) {
      assert.ok(sleutels.includes(s),
        `een Authority-product dat '${s}' niet als gat noemt, is een brochure`);
    }
  });

  test('de SEO-projectie draagt de publieke kenmerken', async () => {
    const p = await verrijkt('GM0202@2026.json', '0202');
    const s = voorSeo(p);
    assert.equal(s.ok, true);
    const nrs = s.kenmerken.map((k) => k.veld16).sort((a, b) => a - b);
    assert.deepEqual(nrs, [7, 9], `gemeten: ${JSON.stringify(nrs)}`);
  });

  test('en de congestie komt er NOOIT in, ook niet met een gemeten voorraad', async () => {
    /* DE KERN VAN §17 AAN DE PUBLIEKE KANT. Enschede draagt met de fixture een
       gemeten congestiestand én geplande netuitbreidingen; beide moeten in de
       SEO-projectie geweerd worden op grond van het RECHT en niet van een
       vlag. */
    const p = await verrijktMetVoorraad('GM0153@2026.json', '0153');
    assert.equal(p.kenmerken.netcongestie.vervallen, false, 'de fixture levert geen congestiestand');
    const s = voorSeo(p);
    const nrs = s.kenmerken.map((k) => k.veld16);
    assert.ok(!nrs.includes(10), 'de congestiestand staat in de SEO-projectie');
    assert.ok(!nrs.includes(11), 'de netuitbreidingen staan in de SEO-projectie');
    const geweerd = s.geweerd.map((x) => x.veld);
    assert.ok(geweerd.includes('netcongestie'), 'de weigering is niet gemeld');
    assert.ok(geweerd.includes('netuitbreidingen'), 'de weigering is niet gemeld');
    /* EN DE TEKST VAN DE UITKOMST DRAAGT GEEN KLEURCODE. */
    assert.ok(!JSON.stringify(s.kenmerken).includes('kleurcodes_afname'));
  });

  test('de SEO-weigering rust op RECHTEN en niet op de vlag in het kenmerkenboek', async () => {
    /* MEETBAAR ONDERSCHEID. Zou iemand `publiek: true` zetten in het
       kenmerkenboek, dan moet het RECHT het kenmerk nog tegenhouden. Dat
       wordt hier geraakt door de vlag in een KOPIE van het kenmerk om te
       zetten en te meten dat de weigering blijft. */
    const p = await verrijktMetVoorraad('GM0153@2026.json', '0153');
    const alsPubliek = {
      ...p,
      kenmerken: {
        ...p.kenmerken,
        netcongestie: { ...p.kenmerken.netcongestie, publiek: true },
      },
    };
    const s = voorSeo(alsPubliek);
    assert.ok(!s.kenmerken.some((k) => k.sleutel === 'netcongestie'),
      'met publiek: true kwam de congestiestand alsnog op een openbare pagina');
    const w = s.geweerd.find((x) => x.veld === 'netcongestie');
    assert.match(w.waarom, /publiek: false/);
    assert.equal(RECHTEN.capaciteitskaart.publiek, false);
    assert.equal(KENMERKEN.netcongestie.publiek, false, 'de vlag in het boek hoort false te blijven');
  });

  test('voorRapportage blijft onveranderd werken op een verrijkt profiel', async () => {
    /* GEEN OORSPRONKELIJKE FUNCTIONALITEIT WEGHALEN. De rapportageprojectie
       levert de WAARDE-vorm van bag-aggregatie.mjs; die mag door de kenmerken
       niet van vorm veranderen. */
    const p = await verrijkt('GM0202@2026.json', '0202');
    const r = voorRapportage(p);
    assert.equal(r.status, 'GEMETEN');
    assert.equal(typeof r.waarde.panden_totaal, 'number');
    assert.ok(r.waarde.gebied.uit_profiel);
  });
});

/* ========================================================================== */
describe('de licentiepoort ziet de kenmerkbronnen van een verrijkt profiel', () => {
  test('een module die de kenmerken van een profiel draagt, noemt hun bronnen', async () => {
    /* DE NAAD NAAR L1 EN L4. `gebruikteBronnen()` leest `m.bronnen`; een
       rapportagemodule die een kenmerk rendert, moet die namen dus uit de
       bronnenlijst van het profiel overnemen. Deze toets meet dat de namen
       daar STAAN en door de poort te plaatsen zijn — niet dat een module ze
       al rendert. */
    const p = await verrijkt('GM0202@2026.json', '0202');
    const rapport = {
      status: 'GEREED',
      modules: [{
        naam: 'Dit gebied in cijfers', sleutel: 'locatieprofiel', status: 'GEREED',
        blokken: [{
          soort: 'kenmerken',
          regels: Object.entries(p.kenmerken)
            .filter(([, k]) => !k.vervallen)
            .map(([, k]) => ({ label: k.titel, waarde: 'ja', bron: k.bron })),
        }],
        bronnen: p.bronnen,
      }],
    };
    const gebruikt = gebruikteBronnen(rapport);
    for (const [, k] of Object.entries(p.kenmerken)) {
      if (k.vervallen) continue;
      assert.ok(gebruikt.some((g) => g.bron === k.bron),
        `de poort ziet de bron '${k.bron}' niet`);
    }
  });
});
