/* ============================================================================
   HET CONTRACT VAN DE ONTVANGENDE LEADROUTE — GEMETEN, EN HIER VASTGEZET
   ----------------------------------------------------------------------------
   WAT DEZE TOETS BESTAAT OM TE VOORKOMEN

   Op 7 december 2026 is de broncode van de ontvangende route gelezen
   (costa-select-dashboard, `origin/main`, `app/api/public/site/lead/route.ts`
   en `lib/site-lead/contract.ts`). Daaruit bleek dat dit lichaam voor een
   contract was gebouwd dat de route niet heeft: `keurWebsitelead()` eist voor
   merk `vibe` bij soort `contact` een NIET-LEEG `bericht`, en dat veld bestond
   hier niet. Met `CRM_MODUS=live` zou de keten dus HTTP 422 hebben gekregen op
   elke aanvraag — nul vastgelegde leads, wel een lijst afgekeurde pogingen, en
   een aanvrager die zijn rapportage keurig per e-mail ontving. Het ergste soort
   gat: alles ziet er aan onze kant goed uit.

   WAAROM DE TOETS DE ROUTE NIET IMPORTEERT

   Die broncode staat in een ANDERE repository, die niet in deze release zit en
   op een andere machine kan ontbreken. Een toets die hem importeert, is geen
   toets maar een toeval. Wat hier staat zijn daarom de EISEN zoals gemeten,
   met de vindplaats erbij, zodat de volgende lezer kan narekenen waar ze
   vandaan komen in plaats van ze te moeten geloven.

   WAT HIER MET OPZET NIET STAAT

   Geen enkele letterlijke verwachte TEKST van het bericht. Zou die hier staan,
   dan houdt deze toets de eerstvolgende verbetering van die tekst tegen — en
   dat is in deze repository drieëntwintig keer eerder gebeurd. Getoetst wordt
   wat WAAR moet blijven: dat er inhoud is, dat zij binnen de grens past, dat
   zij deterministisch is en dat zij niets draagt wat per poging verschilt.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

const {
  naarVerzoek, berichtVoorLead, pastBinnenGrens, verkleinVerzoek,
  LICHAAMSGRENS_BYTES, BERICHTGRENS, VELDEN_MET_EIGEN_PLEK, TOEGESTANE_SOORTEN,
} = await import('../adapters/crm.js');
const { naarLead } = await import('../rapport/leadmapping.js');

const CONTACT = {
  naam: 'Meting Tester', email: 'protest@attest.nl',
  telefoon: '0612345678', organisatie: 'Testbedrijf BV',
};

function proeflead({ rapport_id = 'R-CONTRACT', correlatie = 'cor-een', adres = true } = {}) {
  return naarLead({
    rapport_id,
    correlatie,
    aanvraag: {
      vastgoedtype: 'kantoorpand', rol: 'eigenaar', intentie: 'netcongestie',
      doelstelling: 'uitbreiden', herkomst_url: '/netcongestie', campagne: 'contracttoets',
    },
    contact: CONTACT,
    rapport: {
      titel: 'Utrechtseweg 310', dataversie: 'VR-2026-0001',
      pand_id: '0202100000000001', matchkwaliteit: 'A',
      adres: adres
        ? {
          adresregel: 'Utrechtseweg 310-B01, 6812AR Arnhem', postcode: '6812AR',
          woonplaats: 'Arnhem', huisnummer: '310', toevoeging: 'B01',
        }
        : null,
      gemeente: { naam: 'Arnhem', provincie: 'Gelderland' },
      modules: [
        {
          sleutel: 'gebouwkenmerken', status: 'GEREED',
          blokken: [{ regels: [
            { label: 'Bouwjaar', waarde: 1978, bron: 'BAG' },
            { label: 'Gebruiksdoel', waarde: 'kantoorfunctie', bron: 'BAG' },
            { label: 'Oppervlakte', waarde: 4199, bron: 'BAG' },
          ] }],
        },
        {
          sleutel: 'netbeheerder', status: 'GEREED',
          blokken: [{ regels: [{ label: 'Netbeheerder', waarde: 'Liander', bron: 'EAN-register' }] }],
        },
      ],
    },
  });
}

/* ============================================================================
   1 · DE EIS DIE DE HELE KETEN DROEG
   ========================================================================== */
describe('het verzoek draagt wat de route VERPLICHT stelt', () => {
  const verzoek = naarVerzoek(proeflead());

  test('soort `contact` draagt een niet-leeg `bericht` — anders is het 422', () => {
    /* `lib/site-lead/contract.ts` r282: bij soort `contact` levert een leeg
       `bericht` de fout "schrijf kort waar we je mee kunnen helpen" en daarmee
       HTTP 422 op de hele aanvraag. Dit is de regel waarop de keten stond. */
    assert.equal(verzoek.lead_type, 'contact');
    assert.equal(typeof verzoek.bericht, 'string');
    assert.ok(verzoek.bericht.trim().length > 0,
      'het verzoek draagt geen bericht; de route wijst de hele aanvraag dan af met 422');
  });

  test('de soort staat in de lijst die de route voor merk `vibe` kent', () => {
    /* `SOORTEN_PER_MERK.vibe` is ['netcongestie','contact','brochure'] en
       `TOEGESTANE_SOORTEN` hier hoort daar gelijk aan te zijn. Een soort die
       de route niet kent, levert "dit formulier hoort niet bij deze website"
       en opnieuw 422. */
    assert.ok(TOEGESTANE_SOORTEN.includes(verzoek.lead_type));
    assert.deepEqual([...TOEGESTANE_SOORTEN].sort(), ['brochure', 'contact', 'netcongestie']);
  });

  test('het merk staat EXPLICIET in het lichaam, want er is geen Origin', () => {
    /* De route leidt het bedrijf af uit de Origin en heeft GEEN stilzwijgende
       terugval op één merk. Serververkeer draagt geen Origin, dus zonder
       `site` in het lichaam is het antwoord 403 en geen lead. */
    assert.equal(typeof verzoek.site, 'string');
    assert.ok(verzoek.site.length > 0, 'zonder `site` weigert de route serververkeer met 403');
  });

  test('de twee botpoorten staan waar de route ze leest', () => {
    /* `honeypotGevuld()` leest `metadata.company` en `teSnelVerzonden()` leest
       `metadata.elapsed_ms`. Beide gaven bij een treffer ANTWOORD 200 ZONDER
       SCHRIJFACTIE — een geslaagde aanvraag zonder lead. Een leeg
       `company`-veld moet dus aanwezig zijn en de tijd boven de drempel. */
    assert.equal(verzoek.metadata.company, '');
    assert.equal(typeof verzoek.metadata.elapsed_ms, 'number');
    assert.ok(verzoek.metadata.elapsed_ms >= 1200,
      'onder MIN_ELAPSED_MS (1200) antwoordt de route 200 en schrijft NIETS weg');
  });
});

/* ============================================================================
   2 · WAT DE OPVOLGER WERKELIJK TE ZIEN KRIJGT
   ========================================================================== */
describe('de velden die de route BEWAART, staan op hun eigen plek', () => {
  const lead = proeflead();
  const verzoek = naarVerzoek(lead);

  test('bedrijf, postcode, huisnummer, toevoeging, product en onderwerp zijn gevuld', () => {
    /* `notitieVan()` bouwt de notitie van de opvolger uit precies deze velden.
       Stonden zij alleen in `metadata.velden`, dan leest de route ze niet en
       ziet de verkoper een lead met alleen naam, e-mail en telefoon. */
    assert.equal(verzoek.bedrijf, 'Testbedrijf BV');
    assert.equal(verzoek.postcode, '6812AR');
    assert.equal(verzoek.huisnummer, '310');
    assert.equal(verzoek.toevoeging, 'B01');
    assert.ok(verzoek.product && verzoek.product.length > 0);
    assert.ok(verzoek.onderwerp && verzoek.onderwerp.length > 0);
  });

  test('geen enkel veld met een eigen plek staat ook in metadata.velden', () => {
    for (const naam of Object.keys(VELDEN_MET_EIGEN_PLEK)) {
      assert.equal(Object.hasOwn(verzoek.metadata.velden, naam), false,
        `'${naam}' staat zowel op ${VELDEN_MET_EIGEN_PLEK[naam]} als in metadata.velden; `
        + 'dan zijn er twee waarden die uiteen kunnen lopen');
    }
  });

  test('elk veld met een eigen plek DRAAGT daar zijn waarde', () => {
    /* Een pad in het register dat niets bevat is erger dan geen register: het
       belooft een plek die leeg is. */
    const lees = (pad) => pad.replace(/^verzoek\./, '').split('.')
      .reduce((x, d) => (x == null ? x : x[d]), verzoek);
    const leeg = [];
    for (const [naam, pad] of Object.entries(VELDEN_MET_EIGEN_PLEK)) {
      const waarde = lead.velden[naam]?.waarde;
      if (waarde === null || waarde === undefined || waarde === '') continue;
      if (lees(pad) === null || lees(pad) === undefined) leeg.push(`${naam} → ${pad}`);
    }
    assert.deepEqual(leeg, [], `deze velden hebben een waarde in de lead maar niet op hun plek `
      + `in het verzoek: ${leeg.join(', ')}`);
  });

  test('de attributie staat waar de route hem leest, met snake_case sleutels', () => {
    /* De route leest de herkomst uit `attributie` (canoniek), uit `utm` en uit
       `referrer`/`landing_page`/`page_url` op het hoogste niveau — NIET uit
       `metadata`. §29 eist dat de campagne tot in de CRM-lead komt. */
    assert.equal(typeof verzoek.attributie, 'object');
    assert.equal(verzoek.attributie.utm_campaign, 'contracttoets');
    assert.equal(verzoek.attributie.landing_page, '/netcongestie');
    assert.equal(verzoek.landing_page, '/netcongestie');
  });

  test('er reist GEEN verzonnen utm-waarde mee', () => {
    /* De aanvraag kent een campagne en een herkomst-URL en geen utm_source,
       utm_medium, utm_term of utm_content. Die vier horen dus AFWEZIG te zijn:
       `schoon()` maakt van een ontbrekende sleutel een lege tekst, en dat is
       het juiste antwoord. Een verzonnen 'website' of 'organic' zou in het CRM
       als gemeten herkomst worden gelezen. */
    for (const sleutel of ['utm_source', 'utm_medium', 'utm_term', 'utm_content', 'gclid', 'fbclid']) {
      assert.equal(Object.hasOwn(verzoek.attributie, sleutel), false,
        `attributie.${sleutel} is niet gemeten en hoort dus niet mee te reizen`);
    }
  });

  test('`referrer` blijft null zolang de keten hem niet kent', () => {
    /* Hem met `page_url` vullen zou de pagina van het formulier als verwijzer
       opschrijven: een waarde die klopt als veld en liegt als feit. */
    assert.equal(verzoek.referrer, null);
  });
});

/* ============================================================================
   3 · DE TEKST — DRIE EISEN DIE ELKAAR BIJTEN
   ========================================================================== */
describe('het bericht is deterministisch, past, en bevat geen puntbrackets', () => {
  test('twee keer dezelfde lead geeft LETTERLIJK dezelfde tekst', () => {
    /* De idempotentiesleutel van de route dekt het bericht. Varieerde deze
       tekst per poging, dan maakte elke herkansing een NIEUWE lead aan. */
    const lead = proeflead();
    assert.equal(berichtVoorLead(lead), berichtVoorLead(lead));
  });

  test('de correlatie reist NIET mee — die verschilt per poging', () => {
    const een = berichtVoorLead(proeflead({ correlatie: 'cor-een' }));
    const twee = berichtVoorLead(proeflead({ correlatie: 'cor-twee' }));
    assert.equal(een, twee,
      'de tekst verandert met de correlatie; dan is elke herkansing een nieuwe lead');
    assert.equal(een.includes('cor-een'), false);
  });

  test('er staat geen tijdstip in', () => {
    const tekst = berichtVoorLead(proeflead());
    assert.equal(/\d{4}-\d{2}-\d{2}T\d{2}:/.test(tekst), false,
      'een tijdstip in de tekst maakt van elke poging een eigen lead');
  });

  test('twee verschillende rapportages geven VERSCHILLENDE tekst', () => {
    /* De andere kant van dezelfde regel: wie na een gesprek een tweede
       rapportage aanvraagt, vraagt iets nieuws en hoort geen stil duplicaat te
       worden. Het rapport-id en het rapportnummer dragen dat verschil. */
    const een = berichtVoorLead(proeflead({ rapport_id: 'R-EEN' }));
    const twee = berichtVoorLead(proeflead({ rapport_id: 'R-TWEE' }));
    assert.notEqual(een, twee);
  });

  test('de tekst blijft binnen de grens die de route stelt', () => {
    const tekst = berichtVoorLead(proeflead());
    assert.ok(tekst.length <= BERICHTGRENS,
      `de tekst is ${tekst.length} tekens; de route kapt stil af op ${BERICHTGRENS}`);
  });

  test('er staat geen `<` of `>` in', () => {
    /* `schoon()` verwijdert alles tussen die twee tekens. Eén `<` in een regel
       eet de rest van de tekst op tot het volgende `>` — en dan mist de
       opvolger informatie zonder dat iets dat meldt. */
    assert.equal(/[<>]/.test(berichtVoorLead(proeflead())), false);
  });

  test('bij een te kleine grens valt een sectie weg EN wordt dat gezegd', () => {
    /* Een afkapping die zichzelf niet opschrijft, leest als een storing. */
    const krap = berichtVoorLead(proeflead(), { grens: 400 });
    assert.ok(krap.length <= 400);
    assert.match(krap, /Niet meegestuurd wegens de tekstgrens/);
  });

  test('een lead ZONDER adres levert nog steeds een geldige tekst', () => {
    /* Een rapportage waarvan het adres niet is bevestigd, mag geen lege tekst
       opleveren: dan is het alsnog 422 en is de lead weg. */
    const tekst = berichtVoorLead(proeflead({ adres: false }));
    assert.ok(tekst.trim().length > 0);
  });
});

/* ============================================================================
   4 · DE LICHAAMSGRENS
   ========================================================================== */
describe('het lichaam blijft onder MAX_BODY_BYTES van de route', () => {
  test('een gewone lead past ruim', () => {
    const uit = pastBinnenGrens(naarVerzoek(proeflead()));
    assert.equal(uit.ok, true, `het lichaam is ${uit.bytes} bytes en de route neemt er ${uit.grens}`);
    assert.equal(uit.grens, LICHAAMSGRENS_BYTES);
  });

  test('boven de grens vallen precies de projecties weg die de route NIET leest', () => {
    /* Boven 20.000 bytes antwoordt de route 400 en schrijft niets weg. De
       verkleining mag dus niets kosten wat aankomt — en precies dat is hier
       de eis: naam, e-mail, telefoon, bedrijf, postcode, product, onderwerp,
       bericht en de attributie blijven staan. */
    const verzoek = naarVerzoek(proeflead());
    const uit = verkleinVerzoek(verzoek, { grens: 500 });
    assert.equal(uit.verkleind, true);
    assert.ok(uit.weggelaten.length > 0);
    for (const sleutel of uit.weggelaten) {
      assert.equal(Object.hasOwn(uit.verzoek.metadata, sleutel), false);
    }
    for (const veld of ['naam', 'email', 'telefoon', 'bedrijf', 'postcode', 'product',
      'onderwerp', 'bericht', 'attributie', 'site', 'lead_type']) {
      assert.deepEqual(uit.verzoek[veld], verzoek[veld],
        `'${veld}' is bij de verkleining veranderd, en dat is wat de route WEL leest`);
    }
    assert.equal(uit.verzoek.metadata.company, '');
    assert.equal(uit.verzoek.metadata.elapsed_ms, verzoek.metadata.elapsed_ms);
  });

  test('de verkleining schrijft op DAT zij is gebeurd', () => {
    const uit = verkleinVerzoek(naarVerzoek(proeflead()), { grens: 500 });
    assert.ok(uit.verzoek.metadata.ingekort,
      'een verkleining die zichzelf niet opschrijft, leest als een keten die deze velden nooit stuurde');
    assert.match(uit.verzoek.metadata.ingekort.waarom, /bytes/);
  });

  test('onder de grens verandert er NIETS', () => {
    const verzoek = naarVerzoek(proeflead());
    const uit = verkleinVerzoek(verzoek);
    assert.equal(uit.verkleind, false);
    assert.deepEqual(uit.verzoek, verzoek);
  });
});
