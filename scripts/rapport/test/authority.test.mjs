/* ============================================================================
   AUTHORITY ENGINE — TESTS OP DE ADAPTER EN DE VIER POORTEN
   ----------------------------------------------------------------------------
   Een test die bewijst dat een functie BESTAAT, bewijst niets. Vrijwel elke
   test hieronder voert het VERKEERDE geval aan en eist dat het wordt
   afgekeurd. Dat is de enige vorm die iets zegt over een poort: een poort die
   nooit iets afkeurt, is geen poort maar een doorgeefluik.

   ALLES DRAAIT OFFLINE. De adapter krijgt zijn antwoorden via
   `_zetHaalVoorTests`, zodat een slechte dag bij KOOP geen rode suite geeft —
   en zodat de ontleedvallen met een nagebootst antwoord afdwingbaar zijn, wat
   met het echte register niet kan.

   De XML-fragmenten hieronder zijn OVERGENOMEN uit een echt antwoord van
   repository.overheid.nl van 29/30 november 2026. Er is geen veld bij
   verzonnen; dat is het hele punt van een fixture bij deze bron.
   ========================================================================== */
import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  _zetHaalVoorTests, zoekBesluiten, zoekAcmEnergie, bouwQuery, ontleed, ontXml,
  kenmerkUitTitel, isIsoDatum, ACM_ENERGIETERMEN, ENERGIEMETING, RECHTEN_KOOP_SRU,
  STATUS,
} from '../adapters/koop-sru.mjs';
import {
  maakItem, toetsItem, toetsLijst, uitSruRecord, POORTEN,
  GEEN_ACTIE, MINIMUM_CITAAT, ITEMVELDEN,
} from '../../authority/acm-besluiten.mjs';

afterEach(() => _zetHaalVoorTests(null));

function stub(antwoord) {
  const aanroepen = [];
  _zetHaalVoorTests(async (url) => { aanroepen.push(url); return antwoord; });
  return aanroepen;
}
const XMLOK = (body) => ({ ok: true, status: 200, ct: 'application/xml', body });

/* Twee records in de GEMETEN vorm. Het eerste draagt GEEN ACM-kenmerk in de
   titel (dat komt voor in 15 van de 49 recente energiepublicaties), het tweede
   wel. Juist die combinatie legt een uitlijnfout bloot. */
const TWEE_RECORDS = `<?xml version="1.0"?>
<sru:searchRetrieveResponse xmlns:sru="http://docs.oasis-open.org/ns/search-ws/sruResponse">
<sru:version>2.0</sru:version><sru:numberOfRecords>49</sru:numberOfRecords>
<sru:records>
<sru:record><sru:recordData><gzd:gzd><gzd:originalData><overheidwetgeving:meta><overheidwetgeving:owmskern>
<dcterms:identifier>stcrt-2025-41144</dcterms:identifier>
<dcterms:title>Mededeling inzake de vaststelling van de maximumtarieven van de regionale netbeheerders gas en elektriciteit 2026</dcterms:title>
<dcterms:creator scheme="OVERHEID.ZelfstandigBestuursorgaan">Autoriteit Consument en Markt</dcterms:creator>
<dcterms:modified>2025-11-27</dcterms:modified></overheidwetgeving:owmskern>
<overheidwetgeving:owmsmantel><dcterms:available>2025-11-27</dcterms:available><dcterms:date>2025-11-27</dcterms:date>
<dcterms:subject scheme="OVERHEID.TaxonomieBeleidsagenda">Economie | Markttoezicht</dcterms:subject></overheidwetgeving:owmsmantel>
<overheidwetgeving:tpmeta><c:product-area>officielepublicaties</c:product-area>
<overheidwetgeving:publicatienaam>Staatscourant</overheidwetgeving:publicatienaam>
<overheidwetgeving:publicatienummer>41144</overheidwetgeving:publicatienummer></overheidwetgeving:tpmeta>
</overheidwetgeving:meta></gzd:originalData><gzd:enrichedData>
<gzd:preferredUrl>https://zoek.officielebekendmakingen.nl/stcrt-2025-41144.html</gzd:preferredUrl>
<gzd:itemUrl manifestation="html">https://repository.overheid.nl/frbr/officielepublicaties/stcrt/2025/stcrt-2025-41144/1/html/stcrt-2025-41144.html</gzd:itemUrl>
</gzd:enrichedData></gzd:gzd></sru:recordData></sru:record>
<sru:record><sru:recordData><gzd:gzd><gzd:originalData><overheidwetgeving:meta><overheidwetgeving:owmskern>
<dcterms:identifier>stcrt-2026-18961</dcterms:identifier>
<dcterms:title>Besluit van de Autoriteit Consument en Markt van 21 mei 2026 met kenmerk ACM/UIT/657322 tot wijziging van de voorwaarden als bedoeld in artikel 3.121, derde lid, onder b van de Energiewet</dcterms:title>
<dcterms:creator scheme="OVERHEID.ZelfstandigBestuursorgaan">Autoriteit Consument en Markt</dcterms:creator>
<dcterms:modified>2026-05-27</dcterms:modified></overheidwetgeving:owmskern>
<overheidwetgeving:owmsmantel><dcterms:available>2026-05-27</dcterms:available><dcterms:date>2026-05-27</dcterms:date>
</overheidwetgeving:owmsmantel><overheidwetgeving:tpmeta><c:product-area>officielepublicaties</c:product-area>
<overheidwetgeving:publicatienaam>Staatscourant</overheidwetgeving:publicatienaam></overheidwetgeving:tpmeta>
</overheidwetgeving:meta></gzd:originalData><gzd:enrichedData>
<gzd:preferredUrl>https://zoek.officielebekendmakingen.nl/stcrt-2026-18961.html</gzd:preferredUrl>
</gzd:enrichedData></gzd:gzd></sru:recordData></sru:record>
</sru:records></sru:searchRetrieveResponse>`;

/* Het ECHTE antwoord op een onbekende index: HTTP 200, een diagnose, en geen
   numberOfRecords. Letterlijk overgenomen uit de meting op
   `dt.verzonnenindex any "energiewet"`. */
const DIAGNOSE_XML = `<?xml version="1.0"?>
<sru:searchRetrieveResponse xmlns:sru="http://docs.oasis-open.org/ns/search-ws/sruResponse">
<ns3:diagnostics><ns3:diagnostic><ns3:uri>info:srw/diagnostic/1/16</ns3:uri>
<ns3:details>dt.verzonnenindex</ns3:details><ns3:message>Unsupported index</ns3:message>
</ns3:diagnostic></ns3:diagnostics></sru:searchRetrieveResponse>`;

const LEEG_XML = `<?xml version="1.0"?>
<sru:searchRetrieveResponse><sru:numberOfRecords>0</sru:numberOfRecords></sru:searchRetrieveResponse>`;

/* ======================================================= ADAPTER · ONTLEDEN */
describe('ontleed() — de vorm van het SRU-antwoord', () => {
  test('leest de velden die de bron ECHT draagt', () => {
    const u = ontleed(TWEE_RECORDS);
    assert.equal(u.totaal, 49);
    assert.equal(u.records.length, 2);
    const r = u.records[1];
    assert.equal(r.publicatie_id, 'stcrt-2026-18961');
    assert.equal(r.kenmerk, 'ACM/UIT/657322');
    assert.equal(r.datum, '2026-05-27');
    assert.equal(r.creator, 'Autoriteit Consument en Markt');
    assert.equal(r.link, 'https://zoek.officielebekendmakingen.nl/stcrt-2026-18961.html');
    assert.equal(r.publicatienaam, 'Staatscourant');
  });

  test('een record ZONDER kenmerk schuift de velden van het volgende niet op', () => {
    /* DE FOUT DIE DEZE TEST VANGT. Wie per veldnaam één lijst over het hele
       antwoord trekt en die lijsten aan elkaar rijgt, krijgt bij een ontbrekend
       veld alles één positie opgeschoven: dan staat het kenmerk van record 2
       bij de titel van record 1. Dat is een verkeerd kenmerk onder een juist
       besluit, en dat is erger dan geen kenmerk. */
    const u = ontleed(TWEE_RECORDS);
    assert.equal(u.records[0].kenmerk, null, 'record 1 draagt geen ACM-kenmerk in de titel');
    assert.equal(u.records[0].publicatie_id, 'stcrt-2025-41144');
    assert.equal(u.records[0].datum, '2025-11-27');
    assert.match(u.records[0].titel, /maximumtarieven/);
    assert.equal(u.records[1].kenmerk, 'ACM/UIT/657322');
    assert.equal(u.records[1].datum, '2026-05-27');
  });

  test('de diagnose wordt gelezen en numberOfRecords is dan null', () => {
    const u = ontleed(DIAGNOSE_XML);
    assert.equal(u.totaal, null);
    assert.match(u.diagnose, /Unsupported index/);
    assert.match(u.diagnose, /dt\.verzonnenindex/);
  });
});

describe('ontXml() — de ontsnappingsval', () => {
  test('&amp; wordt als LAATSTE ontdaan', () => {
    /* Doe je `&amp;` eerst, dan wordt `&amp;lt;` eerst `&lt;` en daarna `<`,
       en injecteert de brontekst opmaak in een klantdocument. */
    assert.equal(ontXml('&amp;lt;script&amp;gt;'), '&lt;script&gt;');
    assert.equal(ontXml('Tennet &amp; GTS'), 'Tennet & GTS');
    assert.equal(ontXml('&#39;s-Gravenhage'), "'s-Gravenhage");
  });
});

describe('kenmerkUitTitel() — het kenmerk is geen veld', () => {
  test('leest beide gemeten vormen', () => {
    assert.equal(
      kenmerkUitTitel('Besluit van de Autoriteit Consument en Markt van 21 mei 2026 met kenmerk ACM/UIT/657322 tot wijziging'),
      'ACM/UIT/657322'
    );
    assert.equal(
      kenmerkUitTitel('Besluit van 28 september 2017, kenmerk ACM/DE/2017/205439, tot wijziging'),
      'ACM/DE/2017/205439'
    );
  });

  test('geeft null bij een titel zonder kenmerk, en VERZINT er geen', () => {
    /* Gemeten: 15 van de 49 recente energiepublicaties hebben dit. De
       publicatie-id (stcrt-…) mag hier NIET als kenmerk terugkomen; dat is een
       ander nummer uit een ander stelsel. */
    const t = 'Terinzagelegging van een ontwerpbesluit tot wijziging van de codes elektriciteit, ACM';
    assert.equal(kenmerkUitTitel(t), null);
    assert.equal(kenmerkUitTitel('Mededeling inzake de vaststelling van de maximumtarieven, stcrt-2025-41144'), null);
    assert.equal(kenmerkUitTitel(null), null);
  });

  test('een ACM-achtig fragment zonder cijferstaart is geen kenmerk', () => {
    assert.equal(kenmerkUitTitel('beleidsregel ACM/UIT/ zonder nummer'), null);
  });
});

/* ========================================================= ADAPTER · QUERY */
describe('bouwQuery() — de vraag IS het gegeven', () => {
  test('bouwt de gemeten vorm met de OF-lijst en de datumgrenzen', () => {
    const q = bouwQuery({ titelWoorden: ['energiewet', 'gaswet'], vanaf: '2025-11-01', tot: '2026-11-29' });
    assert.equal(
      q,
      'c.product-area==officielepublicaties AND dt.creator=="Autoriteit Consument en Markt"'
      + ' AND dt.title any "energiewet gaswet" AND dt.date>=2025-11-01 AND dt.date<=2026-11-29'
    );
  });

  test('WEIGERT een zoekterm met een aanhalingsteken', () => {
    /* Een aanhalingsteken breekt de CQL-expressie, en een gebroken expressie
       geeft bij deze bron HTTP 200 met een diagnose. Stil vertalen zou een
       lege lijst opleveren, en een lege lijst leest als "er is niets
       besloten". */
    assert.throws(() => bouwQuery({ titelWoorden: ['energie" OR dt.creator=="x'] }), /geen geldige zoekterm/);
    assert.throws(() => bouwQuery({ creator: 'ACM" OR 1==1' }), /geen geldige CQL/);
  });

  test('WEIGERT een datumindex die niet is gemeten', () => {
    assert.throws(() => bouwQuery({ vanaf: '2025-01-01', datumIndex: 'dt.issued' }), /geen gemeten datumindex/);
  });

  test('WEIGERT een datum die geen kalenderdatum is', () => {
    assert.throws(() => bouwQuery({ vanaf: '2026-02-30' }), /geen ISO-datum/);
    assert.throws(() => bouwQuery({ tot: '29-11-2026' }), /geen ISO-datum/);
    assert.equal(isIsoDatum('2026-02-30'), false);
    assert.equal(isIsoDatum('2026-02-28'), true);
  });

  test('zoekAcmEnergie gebruikt de TIEN gemeten termen', () => {
    /* Het getal 977 hoort bij DEZE lijst. Verandert de lijst, dan is het getal
       niet meer het gemeten getal. */
    const aanroepen = stub(XMLOK(TWEE_RECORDS));
    return zoekAcmEnergie({ maximum: 2 }).then(() => {
      const url = decodeURIComponent(aanroepen[0]);
      assert.equal(ACM_ENERGIETERMEN.length, 10);
      for (const term of ACM_ENERGIETERMEN) assert.ok(url.includes(term), `${term} hoort in de vraag`);
      assert.ok(url.includes('dt.title any'));
    });
  });
});

/* ================================================= ADAPTER · STATUSKEUZES */
describe('zoekBesluiten() — een afgewezen vraag is GEEN lege uitkomst', () => {
  test('HTTP 200 met een diagnose wordt FOUT en niet nul besluiten', async () => {
    /* DE ERNSTIGSTE VAL VAN DEZE BRON. Een onbekende index geeft HTTP 200.
       Wie alleen numberOfRecords leest, krijgt null, en null geteld als nul is
       een POSITIEVE bewering over het register terwijl het register de vraag
       heeft afgewezen. */
    stub(XMLOK(DIAGNOSE_XML));
    const u = await zoekBesluiten({ titelWoorden: ['energiewet'] });
    assert.equal(u.status, STATUS.FOUT);
    assert.match(u.waarom, /wees de vraag af/);
    assert.match(u.waarom, /Unsupported index/);
  });

  test('HTTP 200 met HTML in plaats van XML wordt FOUT', async () => {
    /* Een proxy of onderhoudspagina antwoordt met 200 én HTML. Dan vindt de
       ontleder geen enkel record, en "geen records" zou als "de Staatscourant
       bevat geen ACM-energiebesluiten" in een publicatie belanden. */
    stub({ ok: true, status: 200, ct: 'text/html', body: '<html><body>Onderhoud</body></html>' });
    const u = await zoekBesluiten({ titelWoorden: ['energiewet'] });
    assert.equal(u.status, STATUS.FOUT);
    assert.match(u.waarom, /geen numberOfRecords/);
  });

  test('nul treffers is ONBEKEND met een reden, niet FOUT en niet GEMETEN', async () => {
    stub(XMLOK(LEEG_XML));
    const u = await zoekBesluiten({ titelWoorden: ['warmtewet'] });
    assert.equal(u.status, STATUS.ONBEKEND);
    assert.equal(u.waarde, null);
    assert.match(u.waarom, /geen publicaties die aan deze vraag voldoen/);
  });

  test('een onbouwbare vraag wordt FOUT en gooit niet door naar de aanroeper', async () => {
    const u = await zoekBesluiten({ titelWoorden: ['kapot"e term'] });
    assert.equal(u.status, STATUS.FOUT);
    assert.match(u.waarom, /de zoekvraag is niet gebouwd/);
  });

  test('een geslaagde meting draagt de telling, de rechten en het voorbehoud', async () => {
    stub(XMLOK(TWEE_RECORDS));
    const u = await zoekBesluiten({ titelWoorden: ['energiewet'], maximum: 2 });
    assert.equal(u.status, STATUS.GEMETEN);
    assert.equal(u.waarde.totaal, 49);
    assert.equal(u.waarde.teruggegeven, 2);
    assert.equal(u.waarde.met_kenmerk, 1, '1 van de 2 records draagt een kenmerk');
    assert.equal(u.mag, RECHTEN_KOOP_SRU);
    assert.match(u.mag.licentie, /CC0/);
    assert.match(u.voorbehoud, /geen besluittekst/);
  });
});

describe('ENERGIEMETING — de vastgelegde meting is intern samenhangend', () => {
  test('34 met kenmerk + 15 zonder = 49 in de laatste twaalf maanden', () => {
    assert.equal(
      ENERGIEMETING.met_acm_kenmerk_in_titel + ENERGIEMETING.zonder_acm_kenmerk_in_titel,
      ENERGIEMETING.laatste_12_maanden
    );
  });
  test('het energiedeel is kleiner dan het geheel', () => {
    assert.ok(ENERGIEMETING.energie_totaal < ENERGIEMETING.acm_totaal);
    assert.ok(ENERGIEMETING.laatste_12_maanden < ENERGIEMETING.energie_totaal);
    assert.ok(ENERGIEMETING.brede_variant > ENERGIEMETING.energie_totaal);
  });
});

/* ===================================================== VORM · VIER VELDEN */
const BASIS = {
  besluit: 'De ACM stelde de maximumtarieven van de regionale netbeheerders voor 2026 vast.',
  voor_wie: 'Afnemers met een grootverbruikaansluiting op een regionaal elektriciteitsnet.',
  handeling: GEEN_ACTIE,
  bron: {
    kenmerk: 'ACM/UIT/657322',
    datum: '2026-05-27',
    link: 'https://zoek.officielebekendmakingen.nl/stcrt-2026-18961.html',
  },
};
const item = (over = {}) => {
  const u = maakItem({ ...BASIS, ...over, bron: { ...BASIS.bron, ...(over.bron || {}) } });
  assert.ok(u.ok, u.waarom);
  return u.item;
};
/** Welke poortcodes vuurden. Houdt een test op ÉÉN poort gericht. */
const codes = (u) => [...new Set(u.bevindingen.map((b) => b.code))].sort();

describe('maakItem() — vier velden en geen vijfde', () => {
  test('het basisitem is geldig', () => {
    assert.deepEqual(Object.keys(maakItem(BASIS).item).sort(), [...ITEMVELDEN].sort());
  });

  test('WEIGERT een vijfde veld', () => {
    /* Elk extra veld is een plek waar een bewering het item binnenkomt die
       geen bron heeft. */
    const u = maakItem({ ...BASIS, relevantie: 'hoog' });
    assert.equal(u.ok, false);
    assert.match(u.waarom, /vier velden en geen vijfde/);
    assert.match(u.waarom, /relevantie/);
  });

  test('WEIGERT een vierde veld in de bron', () => {
    const u = maakItem({ ...BASIS, bron: { ...BASIS.bron, toelichting: 'zie pagina 3' } });
    assert.equal(u.ok, false);
    assert.match(u.waarom, /kenmerk, datum en link en niets anders/);
  });

  test('WEIGERT een ontbrekende handeling, ook als lege string', () => {
    /* Een leeg veld leest als "er is niets aan de hand", en dat is een bewering
       over het besluit. */
    assert.match(maakItem({ ...BASIS, handeling: '' }).waarom, /handeling ontbreekt/);
    assert.match(maakItem({ ...BASIS, handeling: '   ' }).waarom, /handeling ontbreekt/);
    const zonder = { ...BASIS }; delete zonder.handeling;
    assert.match(maakItem(zonder).waarom, /handeling ontbreekt/);
  });

  test('WEIGERT een ontbrekende doelgroep', () => {
    assert.match(maakItem({ ...BASIS, voor_wie: '' }).waarom, /voor_wie ontbreekt/);
  });

  test('WEIGERT iets dat geen object is', () => {
    assert.equal(maakItem(null).ok, false);
    assert.equal(maakItem([BASIS]).ok, false);
    assert.equal(maakItem('een besluit').ok, false);
  });
});

/* =========================================================== POORT A1 */
describe('A1 — zonder kenmerk of brondatum gaat het item niet door', () => {
  test('keurt een item ZONDER kenmerk af', () => {
    const u = toetsItem(item({ bron: { kenmerk: null } }));
    assert.equal(u.ok, false);
    assert.deepEqual(codes(u), ['A1']);
    assert.match(u.bevindingen[0].waarom, /geen kenmerk/);
  });

  test('keurt een item ZONDER brondatum af', () => {
    const u = toetsItem(item({ bron: { datum: null } }));
    assert.equal(u.ok, false);
    assert.deepEqual(codes(u), ['A1']);
    assert.match(u.bevindingen[0].waarom, /geen datum/);
  });

  test('keurt VRIJE TEKST als kenmerk af', () => {
    /* "zie bijlage" wijst geen document aan, en A1 bestaat om te waarborgen
       dat een lezer het besluit kan opvragen. */
    const u = toetsItem(item({ bron: { kenmerk: 'zie bijlage' } }));
    assert.equal(u.ok, false);
    assert.match(u.bevindingen[0].waarom, /geen ACM-kenmerk en geen Staatscourant-publicatie-id/);
  });

  test('keurt een brondatum in de TOEKOMST af', () => {
    const u = toetsItem(item({ bron: { datum: '2099-01-01' } }));
    assert.equal(u.ok, false);
    assert.match(u.bevindingen[0].waarom, /ligt in de toekomst/);
  });

  test('keurt een datum af die geen kalenderdatum is', () => {
    assert.match(toetsItem(item({ bron: { datum: '2026-02-30' } })).bevindingen[0].waarom, /JJJJ-MM-DD/);
    assert.match(toetsItem(item({ bron: { datum: '27 mei 2026' } })).bevindingen[0].waarom, /JJJJ-MM-DD/);
  });

  test('keurt een link naar acm.nl af — dat is niet de CC0-bron', () => {
    /* Op acm.nl is geen hergebruiksverklaring gelezen. Een item dat erheen
       wijst, leunt op materiaal waarvan het recht niet vaststaat. */
    const u = toetsItem(item({ bron: { link: 'https://www.acm.nl/nl/publicaties/besluit-x' } }));
    assert.equal(u.ok, false);
    assert.match(u.bevindingen[0].waarom, /geen CC0-bronhost/);
  });

  test('keurt een ontbrekende of kapotte link af', () => {
    assert.match(toetsItem(item({ bron: { link: null } })).bevindingen[0].waarom, /geen link/);
    assert.match(toetsItem(item({ bron: { link: 'stcrt-2026-18961' } })).bevindingen[0].waarom, /geen geldige URL/);
  });

  test('laat beide gemeten kenmerkvormen door', () => {
    assert.equal(toetsItem(item({ bron: { kenmerk: 'ACM/DE/2017/205439', datum: '2017-10-02' } }), {}).ok, true);
    assert.equal(toetsItem(item({ bron: { kenmerk: 'stcrt-2025-42323-n1' } })).ok, true);
  });
});

/* =========================================================== POORT A2 */
describe('A2 — een handelingsadvies volgt letterlijk uit het besluit', () => {
  const BESLUITTEKST = 'Netbeheerders dienen hun codevoorstel uiterlijk 1 januari 2027 '
    + 'bij de ACM in te dienen op grond van artikel 3.121 van de Energiewet.';

  test('keurt een PLAUSIBEL advies zonder citaat af', () => {
    /* Het gevaarlijkste geval: het klinkt alsof het uit het besluit volgt en
       is niet te weerleggen zonder het besluit ernaast te leggen. */
    const u = toetsItem(
      item({ handeling: 'Vraag tijdig een nieuwe transportovereenkomst aan bij uw netbeheerder.' }),
      { besluittekst: BESLUITTEKST }
    );
    assert.equal(u.ok, false);
    assert.deepEqual(codes(u), ['A2']);
    assert.match(u.bevindingen[0].waarom, /eigen gevolgtrekking/);
  });

  test('keurt een VERZONNEN citaat af dat niet in het besluit staat', () => {
    const u = toetsItem(
      item({ handeling: 'Het besluit schrijft voor: "hun codevoorstel uiterlijk 1 december 2026 bij de ACM in te dienen".' }),
      { besluittekst: BESLUITTEKST }
    );
    assert.equal(u.ok, false);
    assert.match(u.bevindingen[0].waarom, /staat niet in de besluittekst/);
  });

  test('keurt een te kort citaat af', () => {
    const u = toetsItem(
      item({ handeling: 'U moet dit doen volgens "de ACM".' }),
      { besluittekst: BESLUITTEKST }
    );
    assert.ok(codes(u).includes('A2'));
    assert.ok(u.bevindingen.some((b) => b.waarom.includes(`korter dan ${MINIMUM_CITAAT}`)));
  });

  test('keurt ELK advies af wanneer er geen besluittekst is om het aan te toetsen', () => {
    /* Een onbeslisbare poort hoort af te keuren, niet door te laten. */
    const u = toetsItem(
      item({ handeling: 'Het besluit schrijft voor: "hun codevoorstel uiterlijk 1 januari 2027 bij de ACM in te dienen".' }),
      {}
    );
    assert.equal(u.ok, false);
    assert.match(u.bevindingen[0].waarom, /zonder besluittekst/);
  });

  test('laat de vaste GEEN_ACTIE-zin door, ook zonder besluittekst', () => {
    assert.equal(toetsItem(item({ handeling: GEEN_ACTIE }), {}).ok, true);
  });

  test('laat een LETTERLIJK citaat uit het besluit door', () => {
    const u = toetsItem(
      item({ handeling: 'Het besluit vraagt netbeheerders "hun codevoorstel uiterlijk 1 januari 2027 bij de ACM in te dienen" (artikel 3.121).' }),
      { besluittekst: BESLUITTEKST }
    );
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen));
  });
});

/* =========================================================== POORT A3 */
describe('A3 — een oud besluit noemt zijn eigen ouderdom', () => {
  const PERIODE = { periode: { vanaf: '2026-11-01', tot: '2026-11-30' } };
  const OUD = {
    besluit: 'De ACM wijzigde de tarievencode elektriciteit.',
    bron: { kenmerk: 'ACM/DE/2017/205439', datum: '2017-10-02' },
  };

  test('keurt een besluit van vóór de periode af als de ouderdom er niet bij staat', () => {
    const u = toetsItem(item(OUD), PERIODE);
    assert.equal(u.ok, false);
    assert.deepEqual(codes(u), ['A3']);
    assert.match(u.bevindingen[0].waarom, /2017-10-02/);
    assert.match(u.bevindingen[0].waarom, /vanaf 2026-11-01/);
  });

  test('laat hetzelfde besluit door zodra het jaartal in de tekst staat', () => {
    const u = toetsItem(item({ ...OUD, besluit: 'Dit besluit uit 2017 wijzigde de tarievencode elektriciteit.' }), PERIODE);
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen));
  });

  test('laat een expliciete ouderdomszin ook door', () => {
    const u = toetsItem(item({ ...OUD, besluit: 'Een ouder besluit, dat dateert uit een eerdere codeperiode, wijzigde de tarievencode.' }), PERIODE);
    assert.ok(!codes(u).includes('A3'), JSON.stringify(u.bevindingen));
  });

  test('vuurt NIET zonder periode — dan is er niets om oud tegen te zijn', () => {
    assert.equal(toetsItem(item(OUD), {}).ok, true);
  });

  test('vuurt NIET voor een besluit binnen de periode', () => {
    const u = toetsItem(item({ bron: { datum: '2026-11-27' } }), PERIODE);
    assert.ok(!codes(u).includes('A3'));
  });
});

/* =========================================================== POORT A4 */
describe('A4 — moet, verplicht of boete nooit zonder artikelverwijzing', () => {
  test('keurt "moeten" zonder artikelverwijzing af', () => {
    const u = toetsItem(item({ besluit: 'Netbeheerders moeten hun tarieven per 1 januari aanpassen.' }));
    assert.equal(u.ok, false);
    assert.deepEqual(codes(u), ['A4']);
    assert.match(u.bevindingen[0].waarom, /zonder artikelverwijzing/);
  });

  test('keurt "boete" en "verplichting" zonder artikelverwijzing af', () => {
    assert.ok(codes(toetsItem(item({ besluit: 'De ACM kan een boete opleggen bij overtreding.' }))).includes('A4'));
    assert.ok(codes(toetsItem(item({ voor_wie: 'Partijen met een verplichting tot het aanwijzen van een netbeheerder.' }))).includes('A4'));
  });

  test('een artikelverwijzing in een ANDERE zin dekt de verplichting niet', () => {
    /* Per zin en niet per item. Een verwijzing hoort bij de verplichting die
       zij onderbouwt; staat zij in een andere zin, dan onderbouwt zij niets. */
    const u = toetsItem(item({
      besluit: 'Het besluit is gebaseerd op artikel 3.121 van de Energiewet. Netbeheerders moeten hun tarieven aanpassen.',
    }));
    assert.equal(u.ok, false);
    assert.deepEqual(codes(u), ['A4']);
  });

  test('laat de verplichting door MET artikelverwijzing in dezelfde zin', () => {
    const u = toetsItem(item({
      besluit: 'Netbeheerders moeten hun tarieven aanpassen op grond van artikel 3.121 van de Energiewet.',
    }));
    assert.equal(u.ok, true, JSON.stringify(u.bevindingen));
  });

  test('"de wet" is geen artikelverwijzing', () => {
    const u = toetsItem(item({ besluit: 'Netbeheerders moeten hun tarieven aanpassen op grond van de wet.' }));
    assert.ok(codes(u).includes('A4'));
  });

  test('de GEEN_ACTIE-zin raakt A4 niet', () => {
    assert.equal(toetsItem(item({ handeling: GEEN_ACTIE })).ok, true);
  });
});

/* ======================================================= POORTEN · GEHEEL */
describe('de vier poorten samen', () => {
  test('er zijn er precies vier, met de codes A1 tot en met A4', () => {
    assert.deepEqual(POORTEN.map((p) => p.code), ['A1', 'A2', 'A3', 'A4']);
  });

  test('één item kan op meer poorten tegelijk vallen', () => {
    const u = toetsItem(
      item({
        besluit: 'Netbeheerders moeten dit doorvoeren.',
        handeling: 'Pas uw contract aan.',
        bron: { kenmerk: null },
      }),
      { besluittekst: 'Een besluittekst zonder die woorden.' }
    );
    assert.deepEqual(codes(u), ['A1', 'A2', 'A4']);
  });

  test('toetsLijst zegt WELK item is afgekeurd', () => {
    const u = toetsLijst([item(), item({ bron: { kenmerk: null } }), item()]);
    assert.equal(u.ok, false);
    assert.equal(u.getoetst, 3);
    assert.equal(u.afgekeurd, 1);
    assert.equal(u.per.filter((x) => !x.ok)[0].index, 1);
  });
});

/* ================================================= GEEN AUTOMATISCHE UITGIFTE */
describe('uitSruRecord() — metadata levert geen publicabel item op', () => {
  const record = ontleed(TWEE_RECORDS).records[1];

  test('laat voor_wie en handeling LEEG in plaats van ze te schatten', () => {
    /* De SRU-respons draagt geen besluittekst — gemeten: geen
       dcterms:description en geen dcterms:abstract. Een doelgroep uit een titel
       afleiden is een geschatte doelgroep, en dat is precies wat de vorm
       verbiedt. */
    const u = uitSruRecord(record);
    assert.equal(u.klaar, false);
    assert.equal(u.concept.voor_wie, null);
    assert.equal(u.concept.handeling, null);
    assert.equal(u.concept.bron.kenmerk, 'ACM/UIT/657322');
    assert.equal(u.concept.bron.datum, '2026-05-27');
    assert.ok(u.ontbreekt.some((x) => /lees de doelgroep uit het besluit/.test(x)));
    assert.ok(u.ontbreekt.some((x) => /haal de voorgeschreven handeling letterlijk aan/.test(x)));
  });

  test('het concept komt NIET door de vormcontrole — publicatie vraagt een mens', () => {
    /* Dit is de test die "geen automatische uitgifte" afdwingt in code in
       plaats van in een afspraak. Zou dit ooit slagen, dan is er een pad
       waarlangs een onzichtbaar gelezen besluit naar buiten kan. */
    const u = maakItem(uitSruRecord(record).concept);
    assert.equal(u.ok, false);
    assert.match(u.waarom, /voor_wie ontbreekt/);
  });

  test('een record zonder ACM-kenmerk valt terug op de publicatie-id en meldt dat', () => {
    const zonder = ontleed(TWEE_RECORDS).records[0];
    const u = uitSruRecord(zonder);
    assert.equal(u.concept.bron.kenmerk, 'stcrt-2025-41144');
    assert.ok(u.ontbreekt.some((x) => /ACM-kenmerk staat niet in de titel/.test(x)));
  });

  test('het tekstadres voor poort A2 reist mee', () => {
    const u = uitSruRecord(ontleed(TWEE_RECORDS).records[0]);
    assert.match(u.tekst_url, /repository\.overheid\.nl.*\.html$/);
  });
});
