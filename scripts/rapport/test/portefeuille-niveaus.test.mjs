/* ============================================================================
   G-45e6ee0e EN G-9630a74b — DE PORTEFEUILLE- EN DE CORPORATIEKANT
   ----------------------------------------------------------------------------
   G-45e6ee0e: *"Er is geen niveau 2, geen niveau 3 en geen offertevoorbereiding
   over een portefeuille: bij entiteit portefeuille draaien de gebouw- en
   dakmodule niet, dus er is geen dakoppervlak, geen PV-dimensionering en geen
   businesscase."*

   G-9630a74b: *"Het perspectief Woningcorporatie is niet gemeten en er is geen
   corporatiespecifieke invulling (bijvoorbeeld labelverdeling over het bezit
   als eigen uitkomst)."*

   WAT ER IS GEBOUWD, EN WAT MET OPZET NIET.
   De dakmodule is NIET bij entiteit portefeuille aangezet: die meet het dak van
   één pand uit de 3DBAG, en een portefeuille heeft geen één pand. Haar
   uitsluiting in `modules.mjs` blijft dus staan. Wat ontbrak was de tak in
   `businesscase.mjs · zonUit()` die het dak leest dat de EIGENAAR ZELF heeft
   aangeleverd — per pand, in zijn objectlijst, opgeteld met `somPotentieel()`.

   DAT IS HET VERSCHIL MET EEN GEBIED, en deze toets meet dat verschil: een
   gebiedsrapportage blijft weigeren, want daar zijn de daken die van derden en
   is er niets gemeten.

   GEEN GEPIND GETAL EN GEEN GEPIND BLADAANTAL. Het vermogen wordt gemeten als
   EIGENSCHAP — het is de som over de ontdubbelde panden en het verandert niet
   als hetzelfde pand twee keer in het bestand staat.

   AANTOONBAAR FALEND ZONDER DE REPARATIE, gemeten op 6 december 2026 door de
   tak in `zonUit()` tijdelijk terug te zetten op alleen de dakmodule en daarna
   terug te zetten:

     reparatie aan   8 van 8 geslaagd
     reparatie uit   6 van 8 geslaagd, 2 gefaald

   EN DE EERSTE TEGENPROEF VOND EEN VALSE GROENE. Met de reparatie uit stond
   "hetzelfde pand twee keer in de lijst verandert het vermogen niet" eerst
   gewoon groen: hij vergeleek twee keer `undefined`. Die toets eist nu eerst
   dat er een vermogen IS. Dat is precies waarvoor een tegenproef bestaat — een
   toets die groen blijft op een keten die niets oplevert, bewaakt niets.
   ========================================================================== */
import test from 'node:test';
import assert from 'node:assert/strict';

import { stelSamen } from '../engine.mjs';
import { businesscase } from '../businesscase.mjs';
import { verwerkPortefeuille } from '../portefeuille.mjs';
import { labelverdeling, isCorporatie } from '../module-labelverdeling.mjs';
import { MODULES } from '../modules.mjs';
import { MODULEVOLGORDE } from '../contracten.mjs';

const KOP = 'adres;postcode;plaats;bag_pand_id;dakoppervlak;label;vloeroppervlak;bouwjaar';

const LIJST = [
  KOP,
  'Westervoortsedijk 73;6827AV;Arnhem;0202100000123456;7317;C;5000;2008',
  'Vossenbeemd 101;5705CL;Helmond;0794100000111111;7194;D;6000;1999',
  'Nieuwe Binnenweg 100;3015BD;Rotterdam;0599100000222222;1800;F;2400;1965',
  'Kerkstraat 1;5431DS;Cuijk;;;;;1960',
].join('\n');

/* DEZELFDE LIJST met het eerste pand twee keer — twee adressen, één BAG-pand. */
const LIJST_MET_DUBBEL = [
  KOP,
  'Westervoortsedijk 73;6827AV;Arnhem;0202100000123456;7317;C;5000;2008',
  'Westervoortsedijk 73A;6827AV;Arnhem;0202100000123456;7317;C;800;2008',
  'Vossenbeemd 101;5705CL;Helmond;0794100000111111;7194;D;6000;1999',
  'Nieuwe Binnenweg 100;3015BD;Rotterdam;0599100000222222;1800;F;2400;1965',
  'Kerkstraat 1;5431DS;Cuijk;;;;;1960',
].join('\n');

/* SYNTHETISCHE KLANTGEGEVENS, zoals §33 ze toestaat met markering. */
const AANGELEVERD = Object.freeze({
  aansluiting: 'grootverbruik_tot_1750kVA',
  transportvermogen_kw: 1250,
  jaarverbruik_kwh: 1850000,
  teruglevering_kwh: 0,
  bestaande_zonnepanelen: 0,
  ems_aanwezig: false,
  /* DE VIER VEREISTEN VAN NIVEAU 2 staan er voluit. Zonder de jaarnota, de
     kwartierdata en de installaties komt `stand()` op niveau 1 en meet deze
     toets de verkeerde keten — gemeten op 6 december 2026: "het dossier komt op
     niveau 1" terwijl de PV-dimensionering wél slaagde. */
  energiefacturen: { naam: 'proefjaarnota.pdf', soort: 'application/pdf', bytes: 240000 },
  kwartierdata: { naam: 'proefkwartierdata.csv', soort: 'text/csv', bytes: 1200000, regels: 35040 },
  klimaatinstallaties: [{ soort: 'luchtbehandeling', bouwjaar: 2008, vermogen_kw: 180 }],
});

/**
 * Een portefeuillerapport ZONDER netwerk: `stelSamen()` op een feitenobject met
 * uitsluitend de velden die de portefeuilleroute nodig heeft.
 *
 * GEEN `maakRapport()`, en dat is met opzet: die haalt de gemeente en de
 * netbeheerder op en maakt van deze toets een netwerktoets. Wat hier wordt
 * gemeten is de keten portefeuille → zon → businesscase, en die raakt het
 * netwerk niet.
 */
function portefeuillerapport(csv, { vastgoedtype = 'portefeuille', rol = 'eigenaar' } = {}) {
  const r = stelSamen({
    _aanvraag: { vastgoedtype, rol, synthetisch: true },
    portefeuille: verwerkPortefeuille(csv),
    gemeente: { status: 'GEMETEN', waarde: { gemeentecode: 'GM0202', naam: 'Arnhem', provincie: 'Gelderland' } },
    /* DE MINIMUMSET MOET COMPLEET ZIJN, anders levert `stelSamen()`
       ONVOLDOENDE_DATA en meet deze toets niets. `netbeheerder` staat in
       `MODULES` op `minimumset: true`; zonder dit feit komt het rapport niet op
       GEREED en vergelijkt de dubbeltoets hieronder twee keer `null` — een
       groene toets die niets meet. Gemeten op 6 december 2026: zonder dit feit
       faalde "een portefeuille levert een PV-dimensionering" op "de minimumset
       is niet compleet: netbeheerder is leeg", terwijl de dubbeltoets ernaast
       groen stond. */
    netbeheerder: {
      status: 'GEMETEN',
      bron: 'EDSN netbeheerderregister',
      waarde: { netbeheerder: 'Liander', zekerheid: 'EENDUIDIG', verdeling: [] },
    },
  }, { generatiedatum: '2026-12-06' });
  assert.equal(r.status, 'GEREED', r.waarom || '');
  return r;
}

test('de portefeuillemodule draagt het machineleesbare zonveld', () => {
  const u = verwerkPortefeuille(LIJST);
  assert.equal(u.status, 'GEREED');
  assert.ok(u.potentieel.zon, 'de portefeuille-uitkomst draagt een zonveld');
  assert.ok(u.potentieel.oppervlak_m2 > 0);
  /* HET VELD HEET `zon`, net als op de dakmodule. `zonUit()` leest één naam en
     kent geen tweede variant; een eigen veldnaam zou daar een tweede tak
     afdwingen. */
  assert.ok('kwp_getoond' in u.potentieel.zon);
  assert.equal(u.potentieel.zon.berekeningsversie, u.potentieel.berekeningsversie);
});

test('het vermogen uit het veld zon is gelijk aan de som over de panden', () => {
  const u = verwerkPortefeuille(LIJST);
  /* DE KERN IS LINEAIR IN HET OPPERVLAK, en dat wordt hier GEMETEN in plaats
     van aangenomen: het vermogen op het opgetelde oppervlak moet gelijk zijn
     aan de som van de vermogens per pand. Loopt dat uiteen, dan staan er twee
     getallen in één document die hetzelfde zouden moeten zijn. */
  assert.ok(Math.abs(u.potentieel.zon.kwp_getoond - u.potentieel.som.kwp) < 0.1,
    `veld ${u.potentieel.zon.kwp_getoond} tegen som ${u.potentieel.som.kwp}`);
});

test('een portefeuille levert een PV-dimensionering en een businesscase', () => {
  const r = portefeuillerapport(LIJST);
  assert.equal(r.status, 'GEREED', r.waarom || '');
  const bc = businesscase({ rapport: r, gegevens: AANGELEVERD, op: '2026-12-06' });
  assert.equal(bc.ok, true, bc.waarom || '');
  assert.equal(bc.dimensies.pv.ok, true, bc.dimensies.pv.waarom || '');
  assert.ok(bc.dimensies.pv.kwp_nieuw > 0);
  assert.ok(bc.niveau >= 2, `het dossier komt op niveau ${bc.niveau}`);
  /* DE HERKOMST STAAT IN DE GROND, en zij noemt de objectlijst en niet "de
     rekenkern van uw eerste rapportage" — dat laatste zou een meting
     suggereren die er niet is. */
  assert.match(bc.dimensies.pv.grond.join(' '), /objectlijst/);
});

test('hetzelfde pand twee keer in de lijst verandert het vermogen niet', () => {
  const enkel = businesscase({
    rapport: portefeuillerapport(LIJST), gegevens: AANGELEVERD, op: '2026-12-06',
  });
  const dubbel = businesscase({
    rapport: portefeuillerapport(LIJST_MET_DUBBEL), gegevens: AANGELEVERD, op: '2026-12-06',
  });
  /* EERST DAT ER IETS IS. Zonder deze regel vergelijkt de toets bij een
     weigering twee keer `undefined` en staat hij groen op een keten die niets
     oplevert — gemeten in de tegenproef van 6 december 2026: met de
     portefeuilletak uit `zonUit()` gehaald bleef deze toets als enige van de
     drie ten onrechte groen. */
  assert.ok(enkel.dimensies.pv.ok, enkel.dimensies.pv.waarom || '');
  assert.ok(enkel.dimensies.pv.kwp_nieuw > 0);
  /* DE EIGENSCHAP EN NIET HET GETAL. Zou de ontdubbeling wegvallen, dan is het
     vermogen van `dubbel` hoger — welk getal het ook is. */
  assert.equal(dubbel.dimensies.pv.kwp_nieuw, enkel.dimensies.pv.kwp_nieuw);
});

test('een GEBIEDsrapportage blijft weigeren, met de reden die daarbij hoort', () => {
  /* HET VERSCHIL DAT DEZE REPARATIE MOET BEWAREN. Bij een gebied zijn de daken
     die van derden en is er niets gemeten; daar hoort een weigering en geen
     opgeteld vermogen. */
  const gebied = {
    status: 'GEREED',
    modules: [{ sleutel: 'gebied', status: 'GEREED', blokken: [] }],
  };
  const bc = businesscase({ rapport: gebied, gegevens: AANGELEVERD, op: '2026-12-06' });
  assert.equal(bc.dimensies.pv.ok, false);
  assert.match(bc.dimensies.pv.waarom, /GEBIED/);
});

test('de labelverdeling telt alleen leesbare labels en schat er geen', () => {
  const u = verwerkPortefeuille(LIJST);
  const v = labelverdeling(u.panden);
  assert.equal(v.van, u.panden.length);
  assert.equal(v.met_label + v.zonder_label + v.onleesbaar_label, v.van);
  /* DRIETALLIG: zonder één gemeten label is er geen aandeel, en dat is geen
     nul procent — een nul zou lezen als "geen enkel pand op E, F of G". */
  const leeg = labelverdeling([{ kenmerken: {} }]);
  assert.equal(leeg.onderkant_deel, null);
  assert.equal(leeg.met_label, 0);
  /* DE ONDERKANT IS AFGELEID EN NIET GEKOZEN: de laatste drie treden van
     dezelfde ladder waarop de score rekent. */
  assert.deepEqual(v.onderkant_treden, ['E', 'F', 'G']);
});

test('de corporatiekant is uit het contract gelezen en niet uit een naam', () => {
  assert.equal(isCorporatie({ _aanvraag: { vastgoedtype: 'corporatiebezit' } }), true);
  assert.equal(isCorporatie({ _aanvraag: { rol: 'corporatie' } }), true);
  assert.equal(isCorporatie({ _aanvraag: { vastgoedtype: 'portefeuille', rol: 'eigenaar' } }), false);
  assert.equal(isCorporatie({}), false);

  /* EN DE TEKST VERSCHILT. Een corporatie leest over woningen, een belegger
     over panden; dezelfde telling, een andere lezer. */
  const corp = portefeuillerapport(LIJST, { vastgoedtype: 'corporatiebezit', rol: 'corporatie' });
  const bel = portefeuillerapport(LIJST, { vastgoedtype: 'portefeuille', rol: 'eigenaar' });
  const tekst = (r) => JSON.stringify((r.modules || []).find((m) => m.sleutel === 'labelverdeling'));
  assert.ok(tekst(corp), 'de corporatierapportage draagt de labelverdelingmodule');
  assert.notEqual(tekst(corp), tekst(bel));
  assert.match(tekst(corp), /woning/);
});

test('de labelverdeling draait bij een portefeuille en nergens anders', () => {
  const m = MODULES.find((x) => x.sleutel === 'labelverdeling');
  assert.ok(m, 'de module staat in het register');
  assert.deepEqual(m.alleenBijEntiteit, ['portefeuille']);
  assert.equal(m.kern, true, 'voor een corporatie is dit het kerncijfer en geen bijlage');
  /* EN HET CONTRACT KENT HAAR. `ordenNaarVolgorde()` werpt bij een sleutel die
     niet in MODULEVOLGORDE staat; deze regel maakt die eis zichtbaar in plaats
     van alleen voelbaar bij het laden. */
  assert.ok(MODULEVOLGORDE.includes('labelverdeling'));
});
