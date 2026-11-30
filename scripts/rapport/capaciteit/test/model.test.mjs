/* ============================================================================
   TOETS — HET DATAMODEL, DE VIJF WAARDESOORTEN EN DE HARDE GRENS
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { STATUS, HERKOMST } from '../../bronnen.mjs';
import {
  WAARDESOORT, RICHTING, NETVLAK, NIVEAU, KLEUR, KOLOM_PER_RICHTING,
  VERBODEN_VELDEN, GELDT_NIET_VOOR,
  kleurstatus, getalUitCel, jaarUitCel, maakWaarde, netvlakstatus, strengsteNetvlak,
  toetsGeenAansluituitspraak, aansluitvraag, verouderdheid,
} from '../model.mjs';
import { jaarrij } from './hulp.mjs';

describe('de kleurcodes, tegen de officiële legenda en definities', () => {
  test('de vijf codes die de bron documenteert, en geen zesde', () => {
    assert.deepEqual(Object.keys(KLEUR).sort(), ['-1', '0', '1', '2', '3']);
  });

  test('0 is transparant en betekent beschikbaar ZONDER wachtrij', () => {
    const s = kleurstatus('0');
    assert.equal(s.soort, WAARDESOORT.GEMETEN);
    assert.equal(s.kleur, 'TRANSPARANT');
    assert.equal(s.congestie, false);
    assert.equal(s.wachtrij_volgens_legenda, false);
    assert.equal(s.legenda, 'Transportcapaciteit beschikbaar zonder wachtrij');
  });

  test('1 is geel: GEEN wachtrij, maar wel onzeker — en dat is niet hetzelfde als congestie', () => {
    const s = kleurstatus('1');
    assert.equal(s.congestie, false);
    assert.equal(s.wachtrij_volgens_legenda, false);
    assert.match(s.definitie, /onzeker of capaciteit kan worden toegewezen/);
  });

  test('2 en 3 betekenen congestie MET wachtrij', () => {
    for (const c of ['2', '3']) {
      assert.equal(kleurstatus(c).congestie, true, c);
      assert.equal(kleurstatus(c).wachtrij_volgens_legenda, true, c);
    }
  });

  test('-1 is ONBEKEND en nooit een nul of een groene status', () => {
    const s = kleurstatus('-1');
    assert.equal(s.soort, WAARDESOORT.ONBEKEND);
    assert.equal(s.congestie, null, 'onbekend is niet "geen congestie"');
    assert.match(s.waarom, /onvoldoende/);
  });

  test('een LEGE cel is ONBEKEND met een ANDERE reden dan -1', () => {
    const leeg = kleurstatus('');
    const min1 = kleurstatus('-1');
    assert.equal(leeg.soort, WAARDESOORT.ONBEKEND);
    assert.notEqual(leeg.waarom, min1.waarom,
      'leeg en -1 zijn twee verschillende gebeurtenissen en krijgen twee verschillende redenen');
    assert.match(leeg.waarom, /de cel is leeg/);
  });

  test('een onbekende code wordt niet geraden', () => {
    const s = kleurstatus('7');
    assert.equal(s.soort, WAARDESOORT.ONBEKEND);
    assert.match(s.waarom, /geen kleurcode die de bron documenteert/);
  });

  test('rood draagt BEIDE officiële teksten, want de bron geeft er twee', () => {
    assert.equal(KLEUR[3].legenda, 'Tekort aan transportcapaciteit met wachtrij');
    assert.match(KLEUR[3].definitie, /geen \(extra\) congestiemanagement mogelijk/i);
    assert.notEqual(KLEUR[3].legenda, KLEUR[3].definitie);
  });
});

describe('de komma als decimaalteken', () => {
  test("'78,49' is 78,49 en niet 78", () => {
    assert.equal(getalUitCel('78,49'), 78.49);
    /* parseFloat zou hier 78 geven — stil, met een afwijking van 0,6 %, en op
       andere waarden van tientallen procenten. */
    assert.notEqual(getalUitCel('78,49'), Number.parseFloat('78,49'));
  });

  test('een PUNT is alleen duizendscheider als er ook een komma staat', () => {
    /* GEMETEN: nul cellen in de vier getalsbestanden bevatten een punt. Deze
       regel bestaat voor de dag waarop dat verandert: '1200.5' moet 1200,5
       worden en niet 12005. */
    assert.equal(getalUitCel('1.200,5'), 1200.5);
    assert.equal(getalUitCel('1200.5'), 1200.5);
    assert.equal(getalUitCel('1200'), 1200);
  });

  test('een leeg veld is null en geen nul', () => {
    assert.equal(getalUitCel(''), null);
    assert.equal(getalUitCel(null), null);
    assert.equal(getalUitCel(undefined), null);
    assert.notEqual(getalUitCel(''), 0);
  });

  test("een jaartal als '2029,0' wordt 2029", () => {
    assert.equal(jaarUitCel('2029,0'), 2029);
    assert.equal(jaarUitCel(''), null);
    assert.equal(jaarUitCel('abc'), null);
    assert.equal(jaarUitCel('12'), null, 'een getal buiten het jaarvenster is geen jaartal');
  });

  test('echte celwaarden uit de export', () => {
    const r = jaarrij('GO');
    assert.equal(getalUitCel(r.aanwezige_transportcapaciteit_afname), 72.2);
    assert.equal(jaarUitCel(r.jaartal_opgelost_afname), 2026);
    assert.equal(jaarUitCel(r.jaartal_opgelost_invoeding), 2030,
      'afname en teruglevering hebben in dit gebied een ANDER oplossingsjaar');
  });
});

describe('de vijf waardesoorten, en vooral het verschil tussen de laatste drie', () => {
  test('GEMETEN: een getal uit de bron', () => {
    const w = maakWaarde({ ruw: '65,84', eenheid: 'MW', niveau: NIVEAU.VOEDINGSGEBIED });
    assert.equal(w.soort, WAARDESOORT.GEMETEN);
    assert.equal(w.waarde, 65.84);
  });

  test('GEMETEN_NUL: nul is een meting, met de afronding van de bron erbij', () => {
    const w = maakWaarde({ ruw: '0,0', eenheid: 'MW', niveau: NIVEAU.VOEDINGSGEBIED });
    assert.equal(w.soort, WAARDESOORT.GEMETEN_NUL);
    assert.equal(w.waarde, 0);
    assert.match(w.voorbehoud, /minder dan 0,5 MW/);
  });

  test('een nul in een AANTAL draagt geen MW-afronding', () => {
    const w = maakWaarde({ ruw: '0,0', eenheid: 'aantal', niveau: NIVEAU.VOEDINGSGEBIED });
    assert.equal(w.soort, WAARDESOORT.GEMETEN_NUL);
    assert.equal(w.voorbehoud, null);
  });

  test('ONBEKEND: een lege cel zonder bijzondere reden', () => {
    const w = maakWaarde({ ruw: '', eenheid: 'MW', niveau: NIVEAU.VOEDINGSGEBIED });
    assert.equal(w.soort, WAARDESOORT.ONBEKEND);
    assert.equal(w.waarde, null);
  });

  test('ONTBREKEND: de kolom bestaat en is nergens gevuld', () => {
    const w = maakWaarde({
      ruw: '', eenheid: 'MW', niveau: NIVEAU.VOEDINGSGEBIED, kolom_nooit_gevuld: true,
    });
    assert.equal(w.soort, WAARDESOORT.ONTBREKEND);
    assert.match(w.waarom, /in geen enkele rij gevuld/);
  });

  test('ONDERDRUKT: de bron HEEFT de waarde en houdt haar achter', () => {
    const w = maakWaarde({
      ruw: '', eenheid: 'MW', niveau: NIVEAU.VOEDINGSGEBIED, onderdrukt: true,
    });
    assert.equal(w.soort, WAARDESOORT.ONDERDRUKT);
    assert.equal(w.waarde, null);
    assert.match(w.waarom, /3 of minder partijen/);
    assert.match(w.waarom, /Er IS dus een wachtrij/);
  });

  test('ONDERDRUKT is geen GEMETEN_NUL — op een echte rij uit de export', () => {
    /* CM18, Stedin, Zeeland: twee unieke afnameverzoeken en een LEEG
       wachtrijveld. Wie dat als nul leest, zet "geen wachtrij" in een document
       voor een gebied met twee partijen in de rij. */
    const r = jaarrij('CM18');
    assert.equal(r.unieke_verzoeken_afname, '2,0');
    assert.equal(r.wachtrij_afname, '');
    const w = maakWaarde({
      ruw: r.wachtrij_afname, eenheid: 'MW', niveau: NIVEAU.VOEDINGSGEBIED, onderdrukt: true,
    });
    assert.equal(w.soort, WAARDESOORT.ONDERDRUKT);
    assert.notEqual(w.waarde, 0);

    /* En in dezelfde rij staat WEL een gemeten nul voor de andere richting. */
    assert.equal(r.wachtrij_invoeding, '0,0');
    assert.equal(r.unieke_verzoeken_invoeding, '0,0');
    const t = maakWaarde({
      ruw: r.wachtrij_invoeding, eenheid: 'MW', niveau: NIVEAU.VOEDINGSGEBIED, onderdrukt: false,
    });
    assert.equal(t.soort, WAARDESOORT.GEMETEN_NUL);
  });

  test('ONDERDRUKT bij 2 verzoeken: dan citeert de reden de regel van de bron', () => {
    const w = maakWaarde({
      ruw: '', eenheid: 'MW', niveau: NIVEAU.VOEDINGSGEBIED, onderdrukt: true, verzoeken: 2,
    });
    assert.equal(w.soort, WAARDESOORT.ONDERDRUKT);
    assert.match(w.waarom, /3 of minder partijen/);
  });

  test('ONDERDRUKT bij 5 verzoeken: dan zegt de reden EERLIJK dat wij hem niet kennen', () => {
    /* DE REGEL VAN DE BRON DEKT DIT GEVAL NIET. Zij geldt bij 3 of minder
       partijen. GEMETEN OP 2026-11-30 in voedingsgebieden_year_granularity.csv:
       bij invoeding staan 34 rijen met een leeg wachtrijveld en verzoeken > 0,
       en VIER daarvan dragen 5 verzoeken. Op die vier de regel van de bron
       citeren is een reden verzinnen — precies wat dit product niet doet. */
    const w = maakWaarde({
      ruw: '', eenheid: 'MW', niveau: NIVEAU.VOEDINGSGEBIED, onderdrukt: true, verzoeken: 5,
    });
    assert.equal(w.soort, WAARDESOORT.ONDERDRUKT, 'er staat iemand in de rij, dus niet ONBEKEND');
    /* De regel van de bron mag genoemd worden om te zeggen dat zij hier NIET
       geldt; zij mag niet als REDEN worden aangehaald. Het citaat is daarom
       waar de toets op kijkt. */
    assert.ok(!/risico op herleidbaarheid niet getoond/.test(w.waarom),
      'het citaat van de bron mag hier niet als reden staan — haar regel dekt dit geval niet');
    assert.match(w.waarom, /5 unieke verzoeken/);
    assert.match(w.waarom, /verklaart dit geval dus NIET/);
    assert.match(w.waarom, /zegt de bron niet/);
  });

  test('zonder bekend aantal verzoeken blijft de reden de regel van de bron', () => {
    /* De aanroeper die geen aantal meegeeft, krijgt de oude tekst. Dat is de
       veiligste keuze: zij is de regel die de bron publiceert. */
    const w = maakWaarde({
      ruw: '', eenheid: 'MW', niveau: NIVEAU.VOEDINGSGEBIED, onderdrukt: true,
    });
    assert.match(w.waarom, /3 of minder partijen/);
  });

  test('elke waarde draagt een niveau, en AANSLUITING bestaat niet', () => {
    assert.ok(!('AANSLUITING' in NIVEAU));
    assert.throws(
      () => maakWaarde({ ruw: '1', eenheid: 'MW', niveau: 'AANSLUITING' }),
      /AANSLUITING bestaat met opzet niet/,
    );
  });

  test('een waarde is bevroren', () => {
    const w = maakWaarde({ ruw: '1', eenheid: 'MW', niveau: NIVEAU.VOEDINGSGEBIED });
    assert.throws(() => { w.waarde = 999; });
  });
});

describe('de harde grens, als structuur en niet als voetnoot', () => {
  test('toetsGeenAansluituitspraak betrapt de vier verboden uitspraken', () => {
    const gevallen = [
      { aansluitwaarde: 250 },
      { gecontracteerd_vermogen: 400 },
      { wachtrijpositie: 3 },
      { teruglevering_gegarandeerd: true },
    ];
    for (const g of gevallen) {
      const r = toetsGeenAansluituitspraak(g);
      assert.equal(r.ok, false, JSON.stringify(g));
      assert.equal(r.bevindingen.length, 1);
      assert.ok(r.bevindingen[0].waarom.length > 20);
    }
  });

  test('ook diep in een lijst', () => {
    const r = toetsGeenAansluituitspraak({ a: { b: [{ c: { aansluitcapaciteit: 1 } }] } });
    assert.equal(r.ok, false);
    assert.equal(r.bevindingen[0].pad, 'a.b[0].c.aansluitcapaciteit');
  });

  test('een gewoon gebiedsobject komt er doorheen', () => {
    const r = toetsGeenAansluituitspraak({
      postcode: '6441CV',
      capaciteit: { AFNAME: { aanwezig: { waarde: 65.84, eenheid: 'MW', niveau: 'VOEDINGSGEBIED' } } },
    });
    assert.equal(r.ok, true);
    assert.deepEqual(r.bevindingen, []);
  });

  test('VERBODEN_VELDEN noemt de vier die de opdracht noemt', () => {
    const tekst = VERBODEN_VELDEN.map((v) => v.patroon.source).join(' ');
    for (const woord of ['aansluitwaarde', 'gecontracteerd', 'wachtrijpositie', 'gegarandeerd']) {
      assert.match(tekst, new RegExp(woord));
    }
  });

  test('GELDT_NIET_VOOR noemt alle vier uitspraken in mensentaal', () => {
    const t = GELDT_NIET_VOOR.join(' ').toLowerCase();
    for (const woord of ['aansluitwaarde', 'gecontracteerde', 'wachtrij', 'garantie']) {
      assert.ok(t.includes(woord), woord);
    }
  });

  test('de aansluitvraag bestaat en geeft ALTIJD een weigering met een alternatief', () => {
    const a = aansluitvraag('het gecontracteerde transportvermogen');
    assert.equal(a.status, STATUS.GEWEIGERD);
    assert.equal(a.waarde, null);
    assert.match(a.waarom, /doet geen uitspraak over/);
    assert.match(a.wat_wel, /transportindicatie|netcheck/);
    assert.match(a.wat_wel, /EAN/);
  });
});

describe('netvlak en richting blijven gescheiden', () => {
  test('de kolomnamen per richting staan op één plek', () => {
    assert.equal(KOLOM_PER_RICHTING[RICHTING.AFNAME].kleur, 'afname');
    assert.equal(KOLOM_PER_RICHTING[RICHTING.TERUGLEVERING].kleur, 'opwek',
      "de bron noemt teruglevering 'opwek' in de kleurkolom");
    assert.equal(KOLOM_PER_RICHTING[RICHTING.TERUGLEVERING].aanwezig, 'aanwezige_transportcapaciteit_invoeding',
      "en 'invoeding' in de capaciteitskolommen — twee namen voor één richting");
  });

  test('een netvlakcel draagt haar eigen voorbehoud over het andere netvlak', () => {
    const a = netvlakstatus({ netvlak: NETVLAK.MIDDENSPANNING_RNB, richting: RICHTING.AFNAME, kleurcel: '0' });
    const b = netvlakstatus({ netvlak: NETVLAK.HOOGSPANNING_TENNET, richting: RICHTING.AFNAME, kleurcel: '3' });
    assert.match(a.geldt_voor_netvlak_waarom, /TenneT kan op hetzelfde adres een andere status hebben/);
    assert.match(b.geldt_voor_netvlak_waarom, /regionale netbeheerder kan op hetzelfde adres/);
  });

  test('een onbekend netvlak of een onbekende richting wordt geweigerd', () => {
    assert.throws(() => netvlakstatus({ netvlak: 'LAAGSPANNING', richting: RICHTING.AFNAME, kleurcel: '0' }));
    assert.throws(() => netvlakstatus({ netvlak: NETVLAK.MIDDENSPANNING_RNB, richting: 'OPWEK', kleurcel: '0' }));
  });

  test('afname en teruglevering mogen niet in één afleiding worden gegooid', () => {
    const a = netvlakstatus({ netvlak: NETVLAK.MIDDENSPANNING_RNB, richting: RICHTING.AFNAME, kleurcel: '0' });
    const b = netvlakstatus({ netvlak: NETVLAK.HOOGSPANNING_TENNET, richting: RICHTING.TERUGLEVERING, kleurcel: '3' });
    assert.throws(() => strengsteNetvlak([a, b]), /mogen niet worden gecombineerd/);
  });

  test('de afleiding neemt de STRENGSTE en zegt welk netvlak bepalend is', () => {
    const rnb = netvlakstatus({ netvlak: NETVLAK.MIDDENSPANNING_RNB, richting: RICHTING.AFNAME, kleurcel: '0' });
    const tn = netvlakstatus({ netvlak: NETVLAK.HOOGSPANNING_TENNET, richting: RICHTING.AFNAME, kleurcel: '3' });
    const s = strengsteNetvlak([rnb, tn]);
    assert.equal(s.kleur, 'ROOD');
    assert.equal(s.bepalend_netvlak, NETVLAK.HOOGSPANNING_TENNET);
    assert.equal(s.herkomst, HERKOMST.AFGELEID, 'een afleiding is nooit een vastgesteld feit van de bron');
    assert.match(s.waarom, /nog steeds sprake van congestie/);
    assert.match(s.voorbehoud, /niet de overzichtslaag van de capaciteitskaart zelf/);
  });

  test('een onbekend netvlak maakt de afleiding onzeker en nooit milder', () => {
    const rnb = netvlakstatus({ netvlak: NETVLAK.MIDDENSPANNING_RNB, richting: RICHTING.AFNAME, kleurcel: '0' });
    const tn = netvlakstatus({ netvlak: NETVLAK.HOOGSPANNING_TENNET, richting: RICHTING.AFNAME, kleurcel: '-1' });
    const s = strengsteNetvlak([rnb, tn]);
    assert.equal(s.volledig, false);
    assert.deepEqual(s.onbekende_netvlakken, [NETVLAK.HOOGSPANNING_TENNET]);
    assert.match(s.waarom, /kan te mild zijn/);
  });

  test('zonder enig gemeten netvlak is de afleiding ONBEKEND en niet transparant', () => {
    const a = netvlakstatus({ netvlak: NETVLAK.MIDDENSPANNING_RNB, richting: RICHTING.AFNAME, kleurcel: '-1' });
    const s = strengsteNetvlak([a]);
    assert.equal(s.soort, WAARDESOORT.ONBEKEND);
    assert.equal(s.kleur, null);
  });
});

describe('de veroudering per netbeheerder', () => {
  test('een netbeheerder zonder gepubliceerde datum is ONBEKEND en niet vers', () => {
    const v = verouderdheid(null);
    assert.equal(v.soort, WAARDESOORT.ONBEKEND);
    assert.equal(v.verouderd, null, 'onbekend is geen "niet verouderd"');
    assert.match(v.waarom, /niet hetzelfde als vers/);
  });

  test('Enexis op 2026-08-01 is op 2026-11-30 net binnen de grens en in 2027 erbuiten', () => {
    const a = verouderdheid('2026-08-01', { nu: '2026-11-30', max_dagen: 122 });
    assert.equal(a.dagen, 121);
    assert.equal(a.verouderd, false);
    const b = verouderdheid('2026-08-01', { nu: '2027-01-15', max_dagen: 122 });
    assert.equal(b.verouderd, true);
    assert.match(b.waarom, /minimaal één keer per kwartaal/);
  });

  test('een onzinnige datum geeft ONBEKEND en geen negatief aantal dagen', () => {
    const v = verouderdheid('gisteren');
    assert.equal(v.soort, WAARDESOORT.ONBEKEND);
    assert.equal(v.dagen, null);
  });
});
