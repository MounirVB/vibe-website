/* ============================================================================
   TOETS — CAPACITY INTELLIGENCE *IN* NETBEHEERDER INTELLIGENCE, §17
   ----------------------------------------------------------------------------
   WAT HIER WERD GEMETEN, vóór deze ronde:

     transportvormen in het register                             39
     met geosoort ALLEEN_CONGESTIEGEBIED                          15  (de
                                                                  grootste van
                                                                  de negen
                                                                  geosoorten)
     imports uit capaciteit/ in module-infrastructuur.mjs          0
     imports uit netbeheerder-intelligence.mjs in capaciteit/      1
                                                     (koppeling.mjs)

   De afhankelijkheid liep dus precies de verkeerde kant op: de capaciteitslaag
   kende de netbeheerderlaag, en de rapportagekant van de netbeheerderlaag
   kende de capaciteitslaag niet. Vijftien van de negenendertig vormen konden
   daardoor nooit iets anders worden dan "wij kunnen het niet bepalen".

   EN DE REDEN DIE DE KLANT LAS, WAS ONWAAR GEWORDEN. `geldtHier()` geeft als
   grond: *"de capaciteitskaart is voor een commercieel rapport niet
   vrijgegeven"*. Gemeten in deze repository:

     capaciteit/bron.mjs   GEBRUIKSVORM.KLANTRAPPORT = TOESTEMMING.TOEGESTAAN
     bronnen.mjs           "DE CAPACITEITSKAART IS VRIJGEGEVEN DOOR DE DIRECTIE"

   Die zin staat in de DATALAAG en daar blijft hij voorlopig; wat deze toets
   afdwingt, is dat het KLANTDOCUMENT hem niet draagt en dat er in plaats
   daarvan staat wat wij werkelijk hebben gemeten.

   DRIE GRENZEN DIE DEZE TOETS BEWAAKT:

     1 · §11 — de uitkomst is een GEBIEDSSTAND en nooit een uitspraak over deze
         aansluiting. Het voorbehoud staat in dezelfde alinea.
     2 · §13 — de twee richtingen blijven apart. "congestie: ja" verliest welk
         gesprek het is.
     3 · `null` IS GEEN RUIMTE. Een grijze cel betekent dat de bron niets zegt,
         en dat is iets anders dan geen beperking. GRIJS is bovendien een
         waarheidsware string: hij viel eerder door naar "ruimte".

   DE KLEUREN IN DE FIXTURES KOMEN UIT `KLEUR` IN capaciteit/model.mjs.
   TRANSPARANT, GEEL, ORANJE, ROOD en GRIJS zijn de waarden die de bron
   werkelijk kan geven; een verzonnen kleur zou een fictie meten.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { zonderCommentaar } from '../../qa/statisch.mjs';
import { infrastructuurModule } from '../module-infrastructuur.mjs';
import {
  GEOSOORT, laadRegister, transportvormenVoorGemeente,
} from '../netbeheerder-intelligence.mjs';
import { KLEUR } from '../capaciteit/model.mjs';
import { KLEURNAAM_GEMETEN, KLEURNAAM_BEPERKEND } from '../capaciteit/index.mjs';
import { STATUS } from '../bronnen.mjs';
import { MODULESTATUS } from '../contracten.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
const BRONPAD = join(HIER, '..', 'module-infrastructuur.mjs');

/* Arnhem: een gemeente die in het register een netbeheerder heeft. */
const GEMEENTECODE = '0202';

const vlak = (netvlak, richting, kleur) => ({
  netvlak,
  richting,
  status: {
    soort: 'GEMETEN', kleur, legenda: `legenda ${kleur}`,
    congestie: KLEURNAAM_BEPERKEND.has(kleur),
  },
  gebied_naam: 'ESDV Arnhem Noord',
  vernieuwd_op: '2026-08-01',
});

function stand({ afnameRnb, afnameTennet, terugRnb, terugTennet }) {
  return {
    status: STATUS.GEMETEN,
    bron: 'Capaciteitskaart elektriciteitsnet, Netbeheer Nederland',
    waarde: {
      per_richting: {
        AFNAME: {
          netvlakken: [
            vlak('MIDDENSPANNING_RNB', 'AFNAME', afnameRnb),
            vlak('HOOGSPANNING_TENNET', 'AFNAME', afnameTennet),
          ],
        },
        TERUGLEVERING: {
          netvlakken: [
            vlak('MIDDENSPANNING_RNB', 'TERUGLEVERING', terugRnb),
            vlak('HOOGSPANNING_TENNET', 'TERUGLEVERING', terugTennet),
          ],
        },
      },
    },
  };
}

const VRIJ = {
  afnameRnb: 'TRANSPARANT', afnameTennet: 'TRANSPARANT',
  terugRnb: 'TRANSPARANT', terugTennet: 'TRANSPARANT',
};

const MEERDUIDIG = {
  status: STATUS.GEMETEN,
  bron: 'Capaciteitskaart elektriciteitsnet, Netbeheer Nederland',
  waarde: { gebieden: [{ naam: 'ESDV A' }, { naam: 'ESDV B' }, { naam: 'ESDV C' }] },
};

const blad = (congestie) => infrastructuurModule(
  { gemeente: { gemeentecode: GEMEENTECODE }, congestie }, {},
);

/* Het blok dat de gebiedsstand naast de congestievormen zet. Het wordt
   gevonden op zijn INHOUD en niet op een vaste kop: een toets die op de kop
   zoekt, wordt groen zodra iemand de kop verandert en het blok leeghaalt. */
const congestieblok = (m) => (m.blokken || []).find(
  (b) => b.soort === 'voorbehoud' && /uitsluitend binnen een congestiegebied/.test(b.tekst || ''),
) || null;

/* ==========================================================================
   0 · DE AANLEIDING IS NOG STEEDS DE AANLEIDING
   ========================================================================== */
describe('de grootste groep vormen hangt aan een congestiegebied', () => {
  test('het register draagt vormen met geosoort ALLEEN_CONGESTIEGEBIED', () => {
    const vormen = laadRegister().transportvormen || [];
    const congestie = vormen.filter(
      (v) => v.geografische_beschikbaarheid?.soort === GEOSOORT.ALLEEN_CONGESTIEGEBIED,
    );
    assert.ok(vormen.length > 0, 'het register hoort vormen te dragen');
    assert.ok(
      congestie.length > 0,
      'zonder deze groep meet deze toets niets; zie de kop van dit bestand',
    );
  });

  test('de capaciteitslaag kent GRIJS als niet-gemeten en niet als ruimte', () => {
    assert.equal(KLEURNAAM_GEMETEN.has('GRIJS'), false);
    assert.equal(KLEURNAAM_GEMETEN.has('TRANSPARANT'), true);
    assert.equal(KLEUR.GRIJS ? true : Object.values(KLEUR).some((k) => k.naam === 'GRIJS'), true);
  });
});

/* ==========================================================================
   1 · DE NAAD BESTAAT, IN CODE
   ========================================================================== */
describe('de rapportagekant kent de capaciteitslaag', () => {
  const code = zonderCommentaar(readFileSync(BRONPAD, 'utf8'));

  test('module-infrastructuur.mjs leest de capaciteitslaag', () => {
    assert.match(code, /from '\.\/capaciteit\//);
    assert.match(code, /machineleesbareStand\s*\(/);
  });

  test('en hij kent de geosoort waar de groep aan hangt', () => {
    assert.match(code, /GEOSOORT\.ALLEEN_CONGESTIEGEBIED/);
  });
});

/* ==========================================================================
   2 · WAT HET BLAD ZEGT, PER GEMETEN STAND
   ========================================================================== */
describe('de gebiedsstand naast de congestievormen', () => {
  test('bij een beperking in één richting is dat de boodschap, met de richting erbij', () => {
    const b = congestieblok(blad(stand({ ...VRIJ, terugRnb: 'ROOD' })));
    assert.ok(b, 'het blok hoort op het blad te staan');
    assert.match(b.tekst, /beperking op de teruglevering/);
    assert.equal(/beperking op de afname/.test(b.tekst), false, '§13: niet de andere richting');
    assert.match(b.tekst, /ESDV Arnhem Noord/);
    assert.match(b.tekst, /2026-08-01/, 'de capaciteitskaart eist de meetdatum erbij');
    assert.match(b.tekst, /geen uitspraak over uw aansluiting/, '§11');
  });

  test('beide richtingen beperkt noemt ze beide, apart', () => {
    const b = congestieblok(blad(stand({
      afnameRnb: 'ROOD', afnameTennet: 'TRANSPARANT',
      terugRnb: 'ORANJE', terugTennet: 'TRANSPARANT',
    })));
    assert.match(b.tekst, /de afname en de teruglevering/);
  });

  test('GEEL is beperkend, ook al staat congestie bij die kleur op false', () => {
    const b = congestieblok(blad(stand({ ...VRIJ, afnameRnb: 'GEEL' })));
    assert.match(b.tekst, /beperking op de afname/);
  });

  test('alles gemeten en niets knelt is een UITKOMST en geen stilte', () => {
    const b = congestieblok(blad(stand(VRIJ)));
    assert.ok(b);
    assert.match(b.tekst, /geen van beide richtingen een beperking/);
    assert.match(b.tekst, /hier waarschijnlijk niet aan de orde/);
  });

  test('één niet-gemeten netvlak is GEEN ruimte', () => {
    const b = congestieblok(blad(stand({ ...VRIJ, afnameTennet: 'GRIJS' })));
    assert.ok(b);
    assert.match(b.tekst, /niet vastgesteld/);
    assert.match(b.tekst, /geen vrije capaciteit/);
    assert.equal(/geen van beide richtingen een beperking/.test(b.tekst), false);
  });

  test('zonder gemeten gebiedsstand staat de REDEN er, en niet een bewering over rechten', () => {
    const b = congestieblok(blad(null));
    assert.ok(b);
    assert.match(b.tekst, /geen gebiedsstand .* vastgesteld/);
    assert.match(b.tekst, /niet hetzelfde als/);
  });

  test('de gemeenteroute noemt het aantal gebieden en GEEN richting', () => {
    const b = congestieblok(blad(MEERDUIDIG));
    assert.ok(b);
    assert.match(b.tekst, /3 verschillende gebieden/);
    assert.equal(/beperking op de/.test(b.tekst), false, '§10: hier wordt geen gebied gekozen');
  });

  test('de alinea begint met een hoofdletter', () => {
    for (const c of [null, MEERDUIDIG, stand(VRIJ), stand({ ...VRIJ, terugRnb: 'ROOD' })]) {
      const b = congestieblok(blad(c));
      assert.match(b.tekst, /^[A-Z]/, b.tekst.slice(0, 40));
    }
  });
});

/* ==========================================================================
   3 · DE ONWARE REDEN KOMT NIET IN HET KLANTDOCUMENT
   --------------------------------------------------------------------------
   De zin wordt hier NIET letterlijk opgeschreven buiten dit patroon om: een
   toets die de verboden tekst in zijn eigen toelichting zet, treft zichzelf
   zodra iemand het bestand doorzoekt. Het patroon staat één keer.
   ========================================================================== */
describe('de weerlegde reden staat niet meer in het klantdocument', () => {
  /* HET PATROON STOPT VÓÓR HET LAATSTE WOORD, en dat is gemeten en geen
     slordigheid. `korteReden()` kapt op 170 tekens af, en in de uitgeleverde
     bijlagen stond de zin daardoor als "… voor een commercieel rapport niet …":
     een AFGEKAPTE onware bewering. Een patroon dat het slotwoord eist, trof
     die 24 bestanden niet. Gemeten op de voorbeeldenset van deze ronde vóór de
     reparatie: 12 bijlage-HTML's en 12 rapport-JSON's. */
  const VERBODEN = /capaciteitskaart is voor een commercieel rapport niet/i;

  const alleTekst = (m) => JSON.stringify([m.blokken || [], m.bijlage?.blokken || []]);

  /* HET ANKER IS OMGEGAAN, EN DAT IS WAT HET ZELF VROEG. Hier stond: "de
     datalaag draagt die zin nog — anders meet deze toets niets", met de regel
     *"de zin is uit de datalaag verdwenen; dan hoort dit filter mee te
     verdwijnen."* Bij G-d3bade66 is de zin bij de wortel weggehaald:
     `geldtHier()` geeft voor een congestiegebiedvorm nu
     `congestiegebiedUitspraak()`, die de GEMETEN gebiedsstand gebruikt in
     plaats van een reden die onwaar was geworden. Daarmee is het filter
     `ONWARE_ZINNEN` in de module dode code geworden en is het verwijderd.

     WAT DEZE TOETS NU VASTLEGT is de andere kant van dezelfde eis: de zin komt
     niet meer in het klantdocument OMDAT de datalaag hem niet meer geeft, en
     niet omdat een filter hem onderweg wegpoetst. Dat is de sterkere van de
     twee. De uitkomst van de datalaag wordt gelezen en niet haar bron: in de
     bron stond de zin over twee samengevoegde tekstdelen verdeeld, en een
     patroon op het bestand zou nul keer treffen. */
  test('de datalaag geeft die zin niet meer — en de module filtert hem niet weg', () => {
    const uit = transportvormenVoorGemeente(GEMEENTECODE);
    const alle = [...(uit.lokaal || []), ...(uit.mogelijk || []), ...(uit.uitgesloten || []), ...(uit.landelijk || [])];
    const congestie = alle.filter(
      (v) => v.geografische_beschikbaarheid?.soort === GEOSOORT.ALLEEN_CONGESTIEGEBIED,
    );
    assert.ok(congestie.length > 0, 'deze gemeente hoort congestiegebiedvormen te hebben');
    for (const v of congestie) {
      assert.equal(VERBODEN.test(String(v.geldt_hier_waarom || '')), false,
        `${v.sleutel} draagt de weerlegde reden nog in de DATALAAG: ${v.geldt_hier_waarom}`);
    }
    /* EN HET FILTER IS WEG. Een vervangregel die nul keer treft, is dode code
       die de lezer laat denken dat de datalaag nog ongerepareerd is. */
    const code = zonderCommentaar(readFileSync(BRONPAD, 'utf8'));
    assert.equal(/ONWARE_ZINNEN/.test(code), false,
      'het filter staat er nog terwijl de datalaag de zin niet meer geeft; dan is het dode code');
  });

  test('geen enkel blok van het blad draagt hem, kern noch bijlage', () => {
    for (const c of [null, stand(VRIJ), stand({ ...VRIJ, terugRnb: 'ROOD' }), MEERDUIDIG]) {
      const m = blad(c);
      assert.equal(m.status, MODULESTATUS.GEREED);
      assert.equal(VERBODEN.test(alleTekst(m)), false);
    }
  });

  test('het WARE deel van die reden blijft wel staan', () => {
    const m = blad(stand(VRIJ));
    assert.match(
      alleTekst(m), /binnen een congestiegebied/,
      'dat deze vormen een congestiegebied vragen, is waar en hoort er te staan',
    );
  });
});

/* ==========================================================================
   4 · DE BRON REIST MEE
   ========================================================================== */
describe('de capaciteitskaart staat in de bronnenlijst zodra zij iets zegt', () => {
  test('bij een gemeten gebiedsstand staat zij erin', () => {
    const m = blad(stand({ ...VRIJ, terugRnb: 'ROOD' }));
    assert.ok(m.bronnen.some((b) => /Capaciteitskaart/i.test(b)));
  });

  test('en zonder gemeten gebiedsstand staat zij er NIET in', () => {
    const m = blad(null);
    assert.equal(m.bronnen.some((b) => /Capaciteitskaart/i.test(b)), false);
  });

  test('de eigen gemeten pagina\'s blijven in de lijst staan', () => {
    const m = blad(stand(VRIJ));
    assert.ok(m.bronnen.some((b) => /^Eigen meting van de pagina https?:\/\//.test(b)));
  });
});
