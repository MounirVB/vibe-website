/* ============================================================================
   POORT — DE STRUCTURED-DATALAAG ZELF, KNOOP VOOR KNOOP
   ----------------------------------------------------------------------------
   `scripts/seo/lib/schema.mjs` is de laag die de machineleesbare uitspraken
   van 431 pagina's maakt. Gemeten op 3 december 2026 had zij ÉÉN meethaak:
   `scripts/seo/test/schema-areaserved.test.mjs` importeert `dienst` en niets
   anders. De module exporteert tien functies; negen daarvan — organisatie,
   website, webpagina, kruimelpad, faq, artikel, nieuwsartikel, gebied en
   graaf — stonden zonder enige eenheidstoets.

   ONDER DIE NEGEN ZIT DE ENIGE INJECTIEBESCHERMING VAN DE HELE UITGIFTE.
   `graaf()` schrijft twaalf regels toelichting over `</script>`, U+2028 en
   U+2029, en die ontsnapping werkte — maar zonder vangnet. Wie de drie
   `.replace()`-aanroepen tot één JSON.stringify vereenvoudigt, krijgt van de
   toetsenset geen enkel signaal, en het gevolg staat in de <head> van elke
   pagina.

   WAT HIER OOK WORDT VASTGEPIND: HET VERSCHIL TUSSEN AFWEZIG EN LEEG. Een
   `gewijzigd: null` mag geen `dateModified: null` worden, een `sameAs: []` mag
   niet voor "deze entiteit heeft nergens een profiel" doorgaan, en een
   `bron` zonder url mag geen `url: undefined`-sleutel achterlaten. Dat
   onderscheid is in deze repository drie keer de oorzaak van een stille fout
   geweest, dus het staat hier per geval.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  BEDRIJF, ORG_ID, SITE_ID,
  organisatie, website, webpagina, kruimelpad, faq, dienst,
  artikel, nieuwsartikel, gebied, graaf, bronknoop,
} from '../../seo/lib/schema.mjs';
import { HOST } from '../../seo/lib/paden.mjs';

const U = `${HOST}/proef`;

/* ========================================================================== */
describe('organisatie() — de entiteit is aan een register te koppelen', () => {
  test('de knoop draagt het handelsregisternummer als PropertyValue', () => {
    /* §25 vraagt entiteitsrelaties. Het KvK-nummer stond sinds de eerste
       versie in BEDRIJF en werd door geen enkele knoop uitgegeven: gemeten op
       3 december 2026 kwam het op nul van de 431 pagina's in de JSON-LD voor.
       Het is in Nederland de sterkste sleutel om deze onderneming van een
       naamgenoot te scheiden. */
    const o = organisatie();
    assert.ok(Array.isArray(o.identifier), 'organisatie() geeft geen identifier-lijst');
    const kvk = o.identifier.find((i) => i.propertyID === 'KVK');
    assert.ok(kvk, 'er is geen identifier met propertyID KVK');
    assert.equal(kvk['@type'], 'PropertyValue',
      'een kale string is zonder naamruimte niet als handelsregisternummer te herkennen');
    assert.equal(kvk.value, BEDRIJF.kvk);
    assert.ok(kvk.name, 'de identifier noemt zijn register niet');
  });

  test('vatID blijft staan waar het stond', () => {
    /* De btw-verwijzing bestond al en werkt. Hem verplaatsen of vervangen zou
       bestaande functionaliteit verwijderen om een nieuwe eis te halen. */
    assert.equal(organisatie().vatID, BEDRIJF.btw);
  });

  test('ZONDER geverifieerd profiel staat er GEEN sameAs, ook niet als lege lijst', () => {
    /* `"sameAs": []` leest als "deze entiteit heeft nergens anders een
       profiel". Dat is een bewering die niemand heeft gedaan. Gemeten: in deze
       repository staat geen enkel extern profieladres van de onderneming, en
       in de kennislaag evenmin; een adres invullen zou het verzinnen zijn. */
    const o = organisatie();
    assert.equal('sameAs' in o, false,
      'organisatie() geeft een sameAs terwijl er geen geverifieerd profieladres is vastgelegd');
    const metLeeg = organisatie({ profielen: [] });
    assert.equal('sameAs' in metLeeg, false, 'een LEGE profielenlijst levert nog steeds een sameAs-sleutel op');
  });

  test('MET geverifieerde profielen reizen ze mee', () => {
    /* De doorgang moet bestaan, anders is de lege lijst geen keuze maar een
       ontbrekende mogelijkheid. */
    const o = organisatie({ profielen: ['https://voorbeeld.test/vibe-energy'] });
    assert.deepEqual(o.sameAs, ['https://voorbeeld.test/vibe-energy']);
  });

  test('de doorgegeven lijst wordt gekopieerd en niet gedeeld', () => {
    const lijst = ['https://voorbeeld.test/een'];
    const o = organisatie({ profielen: lijst });
    lijst.push('https://voorbeeld.test/twee');
    assert.equal(o.sameAs.length, 1, 'de knoop deelt zijn lijst met de aanroeper; een latere mutatie verandert de graaf');
  });

  test('identiteit, adres en dienstgebied staan er nog', () => {
    const o = organisatie();
    assert.equal(o['@id'], ORG_ID);
    assert.equal(o['@type'], 'Organization');
    assert.equal(o.legalName, BEDRIJF.rechtsvorm);
    assert.equal(o.address.postalCode, BEDRIJF.postcode);
    assert.deepEqual(o.areaServed, { '@type': 'Country', name: 'Nederland' });
  });
});

/* ========================================================================== */
describe('website() en webpagina() — de ketting van @id\'s sluit', () => {
  test('website() verwijst naar de organisatie als uitgever', () => {
    const w = website();
    assert.equal(w['@id'], SITE_ID);
    assert.deepEqual(w.publisher, { '@id': ORG_ID });
    assert.equal(w.inLanguage, 'nl-NL');
  });

  test('webpagina() hangt aan de site en aan haar eigen kruimelpad', () => {
    const p = webpagina({ url: U, titel: 'T', beschrijving: 'B' });
    assert.equal(p['@id'], `${U}#webpage`);
    assert.deepEqual(p.isPartOf, { '@id': SITE_ID });
    assert.deepEqual(p.breadcrumb, { '@id': `${U}#kruimels` });
    assert.equal(p['@type'], 'WebPage');
  });

  test('een EIGEN type overschrijft WebPage', () => {
    assert.equal(webpagina({ url: U, titel: 'T', beschrijving: 'B', type: 'CollectionPage' })['@type'], 'CollectionPage');
  });

  test('een AFWEZIGE wijzigingsdatum levert GEEN dateModified-sleutel op', () => {
    /* Dit is het gedrag waarop 35 pagina's zonder dateModified rusten, en het
       is HIER het juiste gedrag: een knoop die `dateModified: null` uitgeeft,
       belooft een datum en levert er geen. De oorzaak van die 35 zit bij de
       AANROEPER die `gewijzigd: null` meegeeft, niet bij deze knoop. */
    for (const leeg of [undefined, null, '', 0, false]) {
      const p = webpagina({ url: U, titel: 'T', beschrijving: 'B', gewijzigd: leeg });
      assert.equal('dateModified' in p, false,
        `webpagina() geeft een dateModified bij gewijzigd=${JSON.stringify(leeg)}; `
        + 'een leeg of ontbrekend veld mag geen datumbelofte worden');
    }
  });

  test('een ECHTE wijzigingsdatum komt er wel in', () => {
    assert.equal(webpagina({ url: U, titel: 'T', beschrijving: 'B', gewijzigd: '2026-12-03' }).dateModified, '2026-12-03');
  });
});

/* ========================================================================== */
describe('kruimelpad() — de posities beginnen bij 1 en lopen door', () => {
  test('drie kruimels leveren de posities 1, 2 en 3', () => {
    const k = kruimelpad(U, [
      { naam: 'Home', url: `${HOST}/` },
      { naam: "Regio's", url: `${HOST}/regios` },
      { naam: 'Arnhem', url: U },
    ]);
    assert.equal(k['@id'], `${U}#kruimels`);
    assert.deepEqual(k.itemListElement.map((x) => x.position), [1, 2, 3]);
    assert.equal(k.itemListElement[0].name, 'Home');
    assert.equal(k.itemListElement[2].item, U);
  });

  test('een LEGE kruimellijst levert een lege lijst en geen uitzondering', () => {
    assert.deepEqual(kruimelpad(U, []).itemListElement, []);
  });
});

/* ========================================================================== */
describe('faq() — het antwoord draagt zijn bron en zijn actualiteit', () => {
  test('zonder bron blijft de knoop precies zoals hij was', () => {
    /* De 46 bestaande FAQPage-knopen mogen niet veranderen doordat de
       mogelijkheid erbij komt. */
    const f = faq(U, [{ vraag: 'V?', antwoord: 'A.' }]);
    assert.equal(f['@type'], 'FAQPage');
    assert.equal(f['@id'], `${U}#faq`);
    assert.deepEqual(f.mainEntity[0], {
      '@type': 'Question',
      name: 'V?',
      acceptedAnswer: { '@type': 'Answer', text: 'A.' },
    });
  });

  test('MET een bron draagt het antwoord een citation met naam, url en datum', () => {
    /* Gemeten op 3 december 2026: 265 FAQ-antwoorden over 46 FAQPage-knopen,
       14 met een getal, 6 daarvan zonder jaartal en zonder bronwoord —
       waaronder wettelijke drempels. `citation` kwam op nul van de 431
       pagina's voor. Een FAQPage is juist de knoop die een antwoordmachine
       letterlijk overneemt. */
    const f = faq(U, [{
      vraag: 'Vanaf welk verbruik geldt de energiebesparingsplicht?',
      antwoord: 'Vanaf 50.000 kWh elektriciteit of 25.000 kubieke meter aardgas per jaar.',
      bronnen: [{ naam: 'RVO, energiebesparingsplicht', url: 'https://www.rvo.nl/', datum: '2026-12-01' }],
      gewijzigd: '2026-12-01',
    }]);
    const a = f.mainEntity[0].acceptedAnswer;
    assert.deepEqual(a.citation, [{
      '@type': 'CreativeWork',
      name: 'RVO, energiebesparingsplicht',
      url: 'https://www.rvo.nl/',
      dateAccessed: '2026-12-01',
    }]);
    assert.equal(a.dateModified, '2026-12-01',
      'de datum waarop de uitspraak voor het laatst is nagekeken, hoort op het ANTWOORD te staan');
    assert.equal(a.text, 'Vanaf 50.000 kWh elektriciteit of 25.000 kubieke meter aardgas per jaar.',
      'het antwoord zelf moet onveranderd blijven; poort 6 vergelijkt het met de zichtbare tekst');
  });

  test('de losse claimvorm bron/bron_url/bron_datum wordt ook gelezen', () => {
    /* Zo legt het claimregister in data/inhoud/**.json een bewering vast. Die
       vorm afdwingen in veertig inhoudsbestanden van een andere werkstroom is
       duurder dan hem hier lezen. */
    const a = faq(U, [{
      vraag: 'V?', antwoord: 'A.',
      bron: 'CBS, tabel 81575NED', bron_url: 'https://opendata.cbs.nl/', bron_datum: '2026-10-10',
    }]).mainEntity[0].acceptedAnswer;
    assert.equal(a.citation.length, 1);
    assert.equal(a.citation[0].name, 'CBS, tabel 81575NED');
    assert.equal(a.citation[0].dateAccessed, '2026-10-10');
  });

  test('`bronnen` wint van de losse vorm en er komt NOOIT een dubbele citation', () => {
    const a = faq(U, [{
      vraag: 'V?', antwoord: 'A.',
      bronnen: [{ naam: 'IBIS' }],
      bron: 'CBS',
    }]).mainEntity[0].acceptedAnswer;
    assert.equal(a.citation.length, 1, 'twee bronvormen op hetzelfde item leveren twee citations op');
    assert.equal(a.citation[0].name, 'IBIS');
  });

  test('een LEGE bronnenlijst levert GEEN citation-sleutel op', () => {
    for (const leeg of [undefined, null, []]) {
      const a = faq(U, [{ vraag: 'V?', antwoord: 'A.', bronnen: leeg }]).mainEntity[0].acceptedAnswer;
      assert.equal('citation' in a, false,
        `faq() geeft een citation bij bronnen=${JSON.stringify(leeg)}; een lege bronlijst is GEEN bron`);
    }
  });

  test('een LEGE wijzigingsdatum levert GEEN dateModified op', () => {
    for (const leeg of [undefined, null, '', 0, false]) {
      const a = faq(U, [{ vraag: 'V?', antwoord: 'A.', gewijzigd: leeg }]).mainEntity[0].acceptedAnswer;
      assert.equal('dateModified' in a, false, `faq() geeft een dateModified bij gewijzigd=${JSON.stringify(leeg)}`);
    }
  });

  test('meerdere vragen houden elk hun eigen bron', () => {
    const f = faq(U, [
      { vraag: 'Een?', antwoord: 'A.', bron: 'CBS' },
      { vraag: 'Twee?', antwoord: 'B.' },
      { vraag: 'Drie?', antwoord: 'C.', bron: 'IBIS' },
    ]);
    assert.equal(f.mainEntity.length, 3);
    assert.equal(f.mainEntity[0].acceptedAnswer.citation[0].name, 'CBS');
    assert.equal('citation' in f.mainEntity[1].acceptedAnswer, false,
      'een vraag zonder bron krijgt de bron van haar buur');
    assert.equal(f.mainEntity[2].acceptedAnswer.citation[0].name, 'IBIS');
  });
});

/* ========================================================================== */
describe('bronknoop() — één bronvorm voor de hele graaf', () => {
  test('naam, url en datum in die orde', () => {
    assert.equal(
      JSON.stringify(bronknoop({ naam: 'N', url: 'https://x.test/', datum: '2026-01-01' })),
      '{"@type":"CreativeWork","name":"N","url":"https://x.test/","dateAccessed":"2026-01-01"}'
    );
  });

  test('een bron ZONDER url laat de url-sleutel weg in plaats van hem leeg te zetten', () => {
    const b = bronknoop({ naam: 'N' });
    assert.equal('url' in b, false, 'bronknoop() laat een url-sleutel staan die niets bevat');
    assert.equal('dateAccessed' in b, false);
  });

  test('een LEGE url is een afwezige url en geen url met waarde ""', () => {
    /* Hier wijkt dit AF van de oude inline-vorm in nieuwsartikel(), en dat is
       een keuze: die zette `url: b.url` onvoorwaardelijk, waardoor een lege
       string als `"url": ""` in de graaf belandde. Een lege string is geen
       adres; een lezer die hem volgt komt op de pagina zelf uit. */
    assert.equal('url' in bronknoop({ naam: 'N', url: '' }), false);
  });
});

/* ========================================================================== */
describe('artikel() en nieuwsartikel() — auteur, uitgever en bronnen', () => {
  test('artikel() valt zonder wijzigingsdatum terug op de publicatiedatum', () => {
    const a = artikel(U, { titel: 'T', beschrijving: 'B', gepubliceerd: '2026-01-01' });
    assert.equal(a['@type'], 'TechArticle');
    assert.equal(a.datePublished, '2026-01-01');
    assert.equal(a.dateModified, '2026-01-01',
      'een artikel zonder wijziging is nog steeds actueel op zijn publicatiedatum');
    assert.deepEqual(a.author, { '@id': ORG_ID });
    assert.deepEqual(a.publisher, { '@id': ORG_ID });
  });

  test('artikel() neemt een echte wijzigingsdatum over', () => {
    assert.equal(
      artikel(U, { titel: 'T', beschrijving: 'B', gepubliceerd: '2026-01-01', gewijzigd: '2026-11-30' }).dateModified,
      '2026-11-30'
    );
  });

  test('nieuwsartikel() draagt geen verzonnen persoonsauteur', () => {
    /* De site heeft geen redactieleden met een profiel. De organisatie is
       auteur, en dat staat zo in de toelichting van de knoop. */
    const n = nieuwsartikel(U, { titel: 'T', beschrijving: 'B', gepubliceerd: '2026-01-01' });
    assert.deepEqual(n.author, { '@id': ORG_ID });
    assert.equal(n['@type'], 'NewsArticle');
  });

  test('nieuwsartikel() houdt exact de citationvorm die het al had', () => {
    /* De uitvoer van deze knoop mag niet veranderen doordat `faq()` dezelfde
       bronvorm is gaan gebruiken: één vorm betekent dat de BESTAANDE de maat
       is. Vandaar een vergelijking op de JSON en niet op de velden. */
    const n = nieuwsartikel(U, {
      titel: 'T', beschrijving: 'B', gepubliceerd: '2026-01-01',
      bronnen: [{ naam: 'Netbeheer Nederland', url: 'https://www.netbeheernederland.nl/', datum: '2026-11-01' }],
      eigenaarUrl: `${HOST}/netcongestie`,
    });
    assert.equal(
      JSON.stringify(n.citation),
      '[{"@type":"CreativeWork","name":"Netbeheer Nederland","url":"https://www.netbeheernederland.nl/",'
      + '"dateAccessed":"2026-11-01"}]'
    );
    assert.equal(n.isBasedOn, `${HOST}/netcongestie`);
  });

  test('nieuwsartikel() zonder bronnen laat citation en isBasedOn weg', () => {
    const n = nieuwsartikel(U, { titel: 'T', beschrijving: 'B', gepubliceerd: '2026-01-01', bronnen: [] });
    assert.equal('citation' in n, false);
    assert.equal('isBasedOn' in n, false);
  });
});

/* ========================================================================== */
describe('gebied() — het bestuurlijke gebied en zijn ouder', () => {
  test('een gemeente draagt haar CBS-code en een City-additionalType', () => {
    const g = gebied(U, { naam: 'Arnhem', soort: 'gemeente', code: '0202', ouderNaam: 'Gelderland' });
    assert.equal(g['@type'], 'AdministrativeArea');
    assert.equal(g.identifier, '0202');
    assert.equal(g.additionalType, 'https://schema.org/City');
    assert.deepEqual(g.containedInPlace, { '@type': 'AdministrativeArea', name: 'Gelderland' });
  });

  test('een provincie krijgt State in plaats van City', () => {
    assert.equal(
      gebied(U, { naam: 'Gelderland', soort: 'provincie', code: 'PV25' }).additionalType,
      'https://schema.org/State'
    );
  });

  test('zonder ouder en zonder centroide blijven die sleutels WEG', () => {
    const g = gebied(U, { naam: 'Arnhem', soort: 'gemeente', code: '0202' });
    assert.equal('containedInPlace' in g, false);
    assert.equal('geo' in g, false);
  });

  test('een centroide levert GeoCoordinates met beide getallen', () => {
    const g = gebied(U, { naam: 'Arnhem', soort: 'gemeente', code: '0202', centroide: { lat: 51.98, lon: 5.91 } });
    assert.deepEqual(g.geo, { '@type': 'GeoCoordinates', latitude: 51.98, longitude: 5.91 });
  });
});

/* ========================================================================== */
describe('dienst() — de knoop die al een poort had, blijft werken', () => {
  test('zonder gebied staat areaServed op Nederland', () => {
    /* Deze regel heeft een eigen poort in scripts/seo/test/schema-areaserved.test.mjs
       en wordt hier alleen aangeraakt zodat een hervorming van schema.mjs niet
       per ongeluk aan één kant groen blijft. */
    assert.deepEqual(
      dienst(U, { naam: 'N', beschrijving: 'B' }).areaServed,
      { '@type': 'Country', name: 'Nederland' }
    );
  });
});

/* ========================================================================== */
describe('graaf() — de enige injectiebescherming van de uitgifte', () => {
  const inHtml = (json) => `<script type="application/ld+json">${json}</script>`;

  test('de knoop komt na parse letterlijk terug', () => {
    const j = graaf([organisatie(), website()]);
    const terug = JSON.parse(j);
    assert.equal(terug['@context'], 'https://schema.org');
    assert.equal(terug['@graph'].length, 2);
    assert.equal(terug['@graph'][0]['@id'], ORG_ID);
  });

  test('een titel met </script> sluit het scriptblok NIET af', () => {
    const vuil = 'Arnhem</script><script>alert(1)</script>';
    const j = graaf([webpagina({ url: U, titel: vuil, beschrijving: 'B' })]);
    assert.equal(j.includes('</script>'), false,
      'graaf() laat een letterlijke </script> in het JSON-blok staan. Alles na dat punt is voor de\n'
      + 'browser gewone HTML: een injectie die geen enkele JSON-controle ziet, in de <head> van elke pagina.');
    assert.ok(j.includes('<\\/script>'), 'de ontsnapping `<\\/` staat er niet');

    /* DE SLUITENDE TAG IS DE ENIGE DIE TELT, en dat is geen versoepeling van
       de eis. Een scriptblok eindigt bij `</script>`; een OPENENDE `<script`
       binnen de JSON-string is voor de parser gewone tekst en sluit niets af.
       Gemeten: de HTML eromheen houdt precies één sluitende tag, terwijl de
       openende tweemaal in de bytes staat — de wrapper plus de letterlijke
       tekst in de titel. Zou deze toets ook de openende tag op één eisen, dan
       zou zij een regel afdwingen die schema.mjs niet heeft en niet nodig
       heeft, en dat is een lat die niemand heeft gevraagd. */
    assert.equal((inHtml(j).match(/<\/script>/g) || []).length, 1,
      'het ld+json-blok wordt meer dan een keer afgesloten; alles na de eerste sluiting is gewone HTML');
    /* En de betekenis is onveranderd: `<\/` is binnen een JSON-string gelijk
       aan `</`, dus de parser leest exact de invoer terug. */
    assert.equal(JSON.parse(j)['@graph'][0].name, vuil);
  });

  /* DE TWEE TEKENS MET EEN \u-ESCAPE EN NIET LETTERLIJK, om precies de reden
     die schema.mjs zelf noemt: U+2028 en U+2029 zijn in JavaScript
     regelafsluiters. Een letterlijke vorm is in een diff niet te zien, en een
     onzichtbaar stuurteken in een TOETS is daarmee de volgende stille fout in
     plaats van de meting ervan. */
  const LS = '\u2028';
  const PS = '\u2029';

  test('U+2028 en U+2029 worden ontsnapt, want dit blok wordt door een scriptparser gelezen', () => {
    const vuil = `regel een${LS}regel twee${PS}regel drie`;
    const j = graaf([webpagina({ url: U, titel: vuil, beschrijving: 'B' })]);
    assert.equal(j.includes(LS), false,
      'U+2028 staat letterlijk in de uitvoer. Dat is geldige JSON maar een ongeldig JavaScript-stringteken,\n'
      + 'en dit blok wordt door een scriptparser gelezen.');
    assert.equal(j.includes(PS), false, 'U+2029 staat letterlijk in de uitvoer');
    assert.ok(j.includes('\\u2028') && j.includes('\\u2029'), 'de \\u-ontsnappingen staan er niet');
    assert.equal(JSON.parse(j)['@graph'][0].name, vuil, 'de ontsnapping verandert de betekenis');
  });

  test('ALLE voorkomens worden ontsnapt en niet alleen het eerste', () => {
    /* Een `.replace()` zonder /g-vlag vervangt er een. Dat is de stilste
       variant van deze fout: de eerste treffer gaat goed en de tweede sluit
       het blok. */
    const vuil = `a</script>b</script>c${LS}d${LS}e`;
    const j = graaf([webpagina({ url: U, titel: vuil, beschrijving: 'B' })]);
    assert.equal(j.includes('</script>'), false);
    assert.equal(j.includes(LS), false);
    assert.equal((j.match(/<\\\/script>/g) || []).length, 2, 'niet beide </script> zijn ontsnapt');
    assert.equal((j.match(/\\u2028/g) || []).length, 2, 'niet beide U+2028 zijn ontsnapt');
  });

  test('een ontsnapping in een SLEUTEL en diep in de knoop wordt ook geraakt', () => {
    /* De ontsnapping gaat over de hele JSON-tekst en niet over een veldenlijst.
       Een regel die alleen `name` zou schoonmaken, laat dit staan. */
    const j = graaf([{ '@type': 'Thing', diep: { lijst: ['x</script>y'] } }]);
    assert.equal(j.includes('</script>'), false);
    assert.equal(JSON.parse(j)['@graph'][0].diep.lijst[0], 'x</script>y');
  });

  test('null en undefined in de knopenlijst vallen eruit en maken geen lege knoop', () => {
    /* `knopen.filter(Boolean)` — een voorwaardelijke knoop die niet van
       toepassing is, komt als null binnen. Die mag geen `null` in de @graph
       worden: een lezer die over de graaf loopt, krijgt dan een knoop zonder
       @type. */
    const terug = JSON.parse(graaf([organisatie(), null, undefined, false, website()]));
    assert.equal(terug['@graph'].length, 2);
    for (const k of terug['@graph']) assert.ok(k && k['@type'], 'er staat een knoop zonder @type in de graaf');
  });

  test('een LEGE knopenlijst levert een geldige graaf met een lege @graph', () => {
    const terug = JSON.parse(graaf([]));
    assert.deepEqual(terug['@graph'], []);
    assert.equal(terug['@context'], 'https://schema.org');
  });
});
