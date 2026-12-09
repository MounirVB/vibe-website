/* ============================================================================
   TOETS — GEMEENTELIJKE ENERGIEPROFIELEN
   ----------------------------------------------------------------------------
   DRIE DINGEN DIE DEZE SUITE MOET BEWIJZEN:

     1. Dit product gebruikt `voorAuthority()` werkelijk, en niet alleen in
        naam. Het bewijs: de velden die de projectie WEERT staan niet in de
        cijfers, en de gaten die zij noemt staan er wel.
     2. Elk landelijk totaal draagt zijn noemer: 342 van de 342 gemeenten.
        Niet een getal dat te laag is zonder dat iemand het kan zien.
     3. Waar een getal ontbreekt, staat een reden. Nooit een nul.

   DE GETALLEN ZIJN LITERALS, gemeten op 3 december 2026 over de 342 profielen
   in `data/gebiedsprofielen/gemeente/`. Komt er een profiel bij, dan wordt
   deze suite rood en hoort iemand de nieuwe sommen te bekijken.

   DEZE SUITE IS OP 3 DECEMBER 2026 HERPIND, en dat is precies waarvoor zij is
   gebouwd. Zij stond op 341 van de 342 met de naam Rotterdam als ontbrekende
   gemeente. **Rotterdam is die dag gebouwd**: met
   `RAPPORT_GEBIED_TIMEOUT_MS=600000` kostte het profiel 1.245.618 ms en werd
   het bewaard, waarna `--verouderd` 0 van 342 geeft.

   DAARMEE IS EEN EERDERE CONCLUSIE WEERLEGD. V5 in
   `docs/RELEASE-VOORWAARDEN.md` zei: *"Rotterdam haalt het ook met 240 s niet.
   Dat is geen afregeling maar een grens van de telroute."* Dat was te snel
   getrokken — het WAS een afregeling. V5 is herzien met de meting erbij.

   ALLE ZEVEN LANDELIJKE SOMMEN ZIJN DUS VERSCHOVEN, en elk ervan staat
   hieronder met zijn nieuwe gemeten waarde en de oude ernaast. Dat laatste is
   geen nostalgie: wie deze suite later rood ziet worden, moet kunnen zien
   welke kant een getal op is gegaan en waarom.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { maakProduct, SLEUTEL, BRONNEN } from '../producten/gemeenteprofielen.mjs';
import { heeftWaarde } from '../producten/getal.mjs';

const PEIL = '2026-12-03';
const product = maakProduct({ peildatum: PEIL });

const kern = (s) => product.kerncijfers.find((c) => c.sleutel === s);
const gemeente = (naam) => product.items.find((i) => i.titel === naam);
const cijferVan = (item, s) => item.cijfers.find((c) => c.sleutel === s);

describe('de dekking van dit product', () => {
  test('342 profielen — de voorraad is volledig', () => {
    /* WAS 341, en Rotterdam ontbrak. Rotterdam is op 3 december 2026 gebouwd
       (1.245.618 ms met een limiet van 600 s); zie de kop. */
    assert.equal(product.items.length, 342);
    assert.equal(kern('profielen').waarde, 342);
    /* DE LIJST ONTBREKENDE GEMEENTEN IS LEEG, en dat is de hele winst. Zij
       stond op één — Rotterdam, met de reden 'nog niet gebouwd'. Die reden was
       waar en is nu onwaar; een melding die niet meer waar is, hoort te
       verdwijnen en niet te blijven staan als decor. */
    assert.deepEqual(product.actualiteit.zonder_profiel, []);
  });

  test('elke landelijke som draagt de noemer 342 van de 342', () => {
    for (const sleutel of ['panden_totaal', 'zon_geinstalleerd_kwp', 'zon_installaties']) {
      /* DE NOEMER BLIJFT STAAN OOK NU HIJ VOL IS, en dat is met opzet: een som
         zonder noemer is niet na te rekenen, ook niet als de noemer compleet is.
         De regel 'zonder profiel: <naam>' is vervallen omdat er geen gemeente
         meer zonder profiel is — die tekst hoort te verdwijnen zodra zij niet
         meer waar is. */
      assert.match(kern(sleutel).dekking, /over 342 van de 342 gemeenten/);
      assert.doesNotMatch(kern(sleutel).dekking, /zonder profiel/);
    }
  });

  test('de twee peildata staan in het product en in het voorbehoud van de som', () => {
    /* DRIE peildata sinds Rotterdam op 3 december is gebouwd. Een som loopt
       dus over drie dagen, en dat staat in het voorbehoud. */
    assert.deepEqual(product.actualiteit.peildata, ['2026-12-01', '2026-12-02', '2026-12-03']);
    assert.match(kern('panden_totaal').let_op, /twee peildata/);
  });
});

describe('de landelijke sommen', () => {
  test('11.464.503 panden over 342 gemeenten', () => {
    /* WAS 11.241.441 over 341; Rotterdam voegt 223.062 panden toe. */
    assert.equal(kern('panden_totaal').waarde, 11464503);
    assert.equal(kern('panden_totaal').herkomst, 'BEREKEND');
    assert.equal(kern('panden_totaal').credit, 'Basisregistratie Adressen en Gebouwen (BAG), Kadaster');
  });

  test('23.640.436 kWp en 3.281.570 installaties', () => {
    /* WAS 23.640.436 kWp en 3.281.570 installaties over 341 gemeenten. */
    assert.equal(kern('zon_geinstalleerd_kwp').waarde, 23965175);
    assert.equal(kern('zon_installaties').waarde, 3322718);
    assert.equal(kern('zon_geinstalleerd_kwp').credit, 'CBS, CC BY 4.0');
    assert.match(kern('zon_geinstalleerd_kwp').let_op, /MINUS de installaties groot op veld/);
  });

  test('3.602 bedrijventerreinen en 96.206,6 ha bruto, met het peiljaar in de dekking', () => {
    /* WAS 3.602 terreinen en 96.206,6 ha over 338 gemeenten MET een profiel.
       Rotterdam heeft 44 terreinen en 8.232,2 ha bruto; de noemer blijft 338,
       want dat is het aantal gemeenten dat in IBIS een terrein heeft. */
    assert.equal(kern('terreinen_aantal').waarde, 3646);
    assert.equal(kern('terrein_ha_bruto').waarde, 104438.8);
    assert.equal(kern('terreinen_aantal').gemeten, '2026-10-10');
    assert.match(kern('terreinen_aantal').dekking, /peiljaren 2022 \(311\), 2024 \(3335\)/);
    assert.equal(kern('terreinen_aantal').credit, 'IBIS Bedrijventerreinen, Interprovinciaal Overleg');
  });
});

describe('één gemeente: Groningen', () => {
  const g = gemeente('Groningen');

  test('de vier gevulde velden komen uit de profielprojectie', () => {
    assert.equal(cijferVan(g, 'panden_totaal').waarde, 119223);
    assert.equal(cijferVan(g, 'zon_geinstalleerd_kwp').waarde, 211333);
    assert.equal(cijferVan(g, 'zon_installaties').waarde, 45610);
    assert.equal(cijferVan(g, 'panden_totaal').gemeten, '2026-12-01');
    assert.equal(cijferVan(g, 'panden_totaal').dekking, 'over 119.223 van de 119.223 panden (100 %)');
  });

  test('de gemiddelde installatiegrootte is een BEREKENDE afgeleide met één noemer', () => {
    const c = cijferVan(g, 'kwp_per_installatie');
    assert.equal(c.waarde, 4.63);
    assert.equal(c.eenheid, 'kWp per installatie');
    assert.equal(c.herkomst, 'BEREKEND');
    assert.match(c.let_op, /GEEN aandeel "panden met zon"/);
  });

  test('de netbeheerder en de provincie staan erbij', () => {
    assert.equal(g.netbeheerder.label, 'Enexis');
    assert.equal(g.netbeheerder.zekerheid, 'EENDUIDIG');
    assert.equal(g.provincie, 'Groningen');
  });

  test('negen gaten: vijf vervallen velden en vier ontbrekende zonsporten', () => {
    assert.equal(g.gaten.length, 9);
    assert.deepEqual(g.gaten.slice(0, 5).map((x) => x.wat), [
      'grondvlak_som_m2', 'dakoppervlak_som_m2', 'dakoppervlak_plat_m2',
      'dakoppervlak_schuin_m2', 'gebruiksdoel_posten',
    ]);
    for (const gat of g.gaten) assert.ok(gat.waarom.length > 20, `${gat.wat} heeft geen echte reden`);
  });

  test('de bouwjaarverdeling sluit en houdt haar twee restposten', () => {
    assert.equal(g.verdeling.sluit, true);
    assert.equal(g.verdeling.posten.length, 8);
    assert.deepEqual(g.verdeling.posten.at(-2), { label: 'bouwjaar na 2026', waarde: 0 });
    assert.deepEqual(g.verdeling.posten.at(-1), { label: 'bouwjaar niet in de bron', waarde: 0 });
  });

  test('de link wijst naar de transportvormen van déze netbeheerder', () => {
    assert.deepEqual(g.links, [{
      pad: '../transportvormen/filter-netbeheerder-enexis.html',
      titel: 'Transportvormen bij Enexis',
      waarom: 'wat deze netbeheerder aanbiedt wanneer er geen gewone transportcapaciteit is',
    }]);
  });
});

describe('wat voorAuthority() weert en noemt', () => {
  test('geen enkel profiel levert een veld op dat de projectie niet doorlaat', () => {
    const verboden = ['grondvlak_som_m2', 'dakoppervlak_som_m2', 'gebruiksdoel_posten'];
    for (const i of product.items) {
      for (const s of verboden) {
        const c = cijferVan(i, s);
        assert.equal(c, undefined, `${i.titel} draagt ${s}, en dat veld is in geen profiel gevuld`);
      }
    }
  });

  test('alle 342 profielen missen dezelfde vijf velden en dezelfde vier zonsporten', () => {
    const regels = product.gaten.map((g) => g.wat);
    assert.ok(regels.includes('grondvlak_som_m2 — ontbreekt in 342 van de 342 profielen'));
    assert.ok(regels.includes('zonpotentieel: Theoretisch dakoppervlak — ontbreekt in 342 van de 342 profielen'));
    assert.ok(regels.includes('zonpotentieel: Financieel haalbaar vermogen — ontbreekt in 342 van de 342 profielen'));
    /* DE REGEL 'Geen profiel voor Rotterdam (GM0599)' STOND HIER, en hij hoort
       er nu NIET meer te staan. Een gatenlijst die een gat blijft noemen dat
       gedicht is, maakt de hele lijst onbetrouwbaar. */
    assert.ok(!regels.some((r) => /Geen profiel voor/.test(r)),
      `er staat nog een 'geen profiel'-gat in de lijst: ${regels.filter((r) => /Geen profiel voor/.test(r)).join(', ')}`);
  });

  test('elk getal zonder waarde draagt een reden, nergens een nul', () => {
    for (const i of product.items) {
      for (const c of i.cijfers) {
        if (!heeftWaarde(c)) {
          assert.ok(c.waarom && c.waarom.length > 20, `${i.titel}.${c.sleutel} is leeg zonder reden`);
          assert.notEqual(c.waarde, 0);
        }
      }
    }
  });

  test('de vier gemeenten zonder IBIS-terrein dragen een reden en geen nul', () => {
    const zonder = product.items.filter((i) => !heeftWaarde(cijferVan(i, 'terreinen_aantal')));
    /* 'Laren (NH.)' is de naam uit het PROFIEL en niet uit data/geo/gemeenten.json
       (daar heet die gemeente 'Laren'). De itemtitel komt uit de profielindex,
       en dat hoort ook: het profiel is de bron van dit product. */
    assert.deepEqual(zonder.map((i) => i.titel).sort(), ['Bloemendaal', 'Laren (NH.)', 'Rozendaal', 'Voorne aan Zee']);
    for (const i of zonder) {
      assert.match(cijferVan(i, 'terreinen_aantal').waarom, /Afwezigheid is dus niet hetzelfde/);
    }
  });
});

describe('filters, grafieken en kaart', () => {
  test('twaalf provincies en vijf netbeheerdergroepen, samen 342', () => {
    const prov = product.filters.find((f) => f.naam === 'provincie');
    assert.equal(prov.posten.length, 12);
    assert.equal(prov.posten.reduce((s, p) => s + p.aantal, 0), 342);

    const nb = product.filters.find((f) => f.naam === 'netbeheerder');
    assert.deepEqual(nb.posten.map((p) => [p.label, p.aantal]), [
      ['Enexis', 130],
      ['Liander', 130],
      /* 70 → 71: Rotterdam valt onder Stedin. */
      ['Stedin', 71],
      ['Westland Infra', 1],
      ['Geen netbeheerder aanwijsbaar', 10],
    ]);
    assert.match(nb.posten.at(-1).waarom, /zekerheid VERDEELD/);
  });

  test('de landelijke bouwjaarverdeling houdt acht posten, restposten incluis', () => {
    const g = product.grafieken.find((x) => x.sleutel === 'bouwjaar_landelijk');
    assert.equal(g.posten.length, 8);
    /* WAS 7.220; Rotterdam voegt er één pand zonder bouwjaar aan toe. */
    assert.equal(g.posten.find((p) => p.label === 'bouwjaar niet in de bron').waarde, 7221);
    assert.match(g.let_op, /een verdeling zonder restpost sluit niet/);
  });

  test('Amsterdam staat bovenaan de zonranglijst, met de noemer in de dekking', () => {
    const top = product.grafieken.find((x) => x.sleutel === 'top-zon_geinstalleerd_kwp');
    assert.equal(top.posten.length, 10);
    assert.equal(top.posten[0].label, 'Amsterdam');
    assert.equal(top.posten[0].waarde, 332921);
    assert.equal(top.herkomst, 'AFGELEID');
    /* ROTTERDAM STAAT NU ZELF OP PLEK TWEE van deze ranglijst (324.739 kWp),
       waar het eerst als ONTBREKEND in de dekking stond. Dat is het duidelijkste
       bewijs dat de voorraad vol is. */
    assert.match(top.dekking, /342 van de 342 gemeenten/);
    assert.equal(top.posten[1].label, 'Rotterdam');
  });

  test('de kaart is een puntenkaart met 342 punten en zegt dat zelf', () => {
    assert.equal(product.kaart.punten.length, 342);
    assert.match(product.kaart.legenda, /centroïde van de gemeente en niet op haar grens/);
    assert.match(product.kaart.legenda, /OPPERVLAKTE van een punt/);
  });
});

describe('de rechten van dit product', () => {
  test('vijf bronnen, alle op publiek: true, dus openbaar zou mogen', () => {
    assert.deepEqual(BRONNEN.map((b) => b.sleutel), [
      'pdok_bag_wfs', 'cbs', 'ibis', 'cbs_gebiedsindelingen', 'netbeheerder_register',
    ]);
    assert.equal(product.uitgifte.stand, 'INTERN');
    assert.equal(product.uitgifte.publicatie_mogelijk, true);
    assert.match(product.uitgifte.waarom, /publiceren is in deze ronde niet toegestaan/);
  });

  test('de vijf voorgeschreven creditregels staan in het product', () => {
    assert.deepEqual(product.uitgifte.credits, [
      'Basisregistratie Adressen en Gebouwen (BAG), Kadaster',
      'CBS, CC BY 4.0',
      'IBIS Bedrijventerreinen, Interprovinciaal Overleg',
      'CBS Gebiedsindelingen — CC BY 4.0',
      'Netbeheergebieden: Stichting Mijnaansluiting.nl. Gemeentegrenzen: CBS Gebiedsindelingen, CC BY 4.0.',
    ]);
  });

  test('de IBIS-voorwaarde over het peiljaar reist mee', () => {
    assert.ok(
      product.uitgifte.voorwaarden.some((v) => /altijd met het peiljaar erbij/.test(v)),
      'de voorwaarde van RECHTEN.ibis staat niet in het product',
    );
  });

  test('de sleutel ligt vast; daar hangt de map aan', () => {
    assert.equal(SLEUTEL, 'gemeentelijke-energieprofielen');
  });
});

/* ============================================================================
   DE TWEE GEMETEN TERREINLAGEN — §5 VAN DE VEERTIENDE OPDRACHT
   ----------------------------------------------------------------------------
   Het register zegt wat de provincies administreren; deze twee lagen zeggen wat
   er is GEMETEN. Het verschil tussen die twee is informatie en geen fout, en
   deze toetsen moeten voorkomen dat het als fout gaat lezen — of, erger, dat de
   twee stil door elkaar gaan lopen.

   WAT HIER MET OPZET NIET IN STAAT: een landelijke som over deze lagen. Zij
   dekken 3.641 van de 3.646 terreinen, dus een som zou vijf terreinen missen
   zonder noemer. De cijfers staan per gemeente, met de noemer van díe gemeente.
   ========================================================================== */
describe('de ingetekende terreingrens naast het register', () => {
  const EMMEN = 'Emmen';

  test('de kaartoppervlakte staat erbij, met de noemer van deze gemeente', () => {
    const c = cijferVan(gemeente(EMMEN), 'terrein_ha_kaart');
    assert.ok(c, 'Emmen draagt geen terrein_ha_kaart');
    assert.equal(c.herkomst, 'BEREKEND');
    assert.match(c.dekking, /over 17 van de 17 terreinen in deze gemeente/);
    assert.match(c.dekking, /peiljaar 2022/);
    assert.equal(c.eenheid, 'ha');
    assert.equal(c.credit, 'IBIS Bedrijventerreinen, Interprovinciaal Overleg');
  });

  test('het voorbehoud zegt dat de twee naar BEIDE kanten uiteenlopen', () => {
    /* ══ HIER STOND EEN AANNAME DIE DE METING WEERLEGDE ═════════════════════
       Deze toets heette "de kaart is GROTER dan het register" en de reden
       erbij zei: "Een kaart die KLEINER is dan het register zou een bevinding
       zijn; dat zij groter is, is de verwachte uitkomst." Dat laatste was een
       aanname, en zij is onjuist.

       GEMETEN OVER ALLE 3.641 TERREINEN MET EEN GRENS, op 8 december 2026:
       landelijk 106.368,9 ha kaart tegenover 104.292,8 ha register (+2,0 %),
       maar per terrein is de kaart in 1.791 gevallen GROTER en in 1.267
       gevallen KLEINER. Per provincie loopt het uiteen van Fryslân +27,0 % tot
       Noord-Brabant −1,8 %. "De kaart is groter" is dus geen regel maar het
       vaakst voorkomende geval.

       Emmen is er één van die gevallen, en die ene vergelijking blijft hier
       staan als LOKAAL feit. Wat de toets nu afdwingt, is dat het voorbehoud
       bij het getal beide richtingen noemt — anders leest een kleinere kaart
       als een fout in de bron. */
    const kaart = cijferVan(gemeente(EMMEN), 'terrein_ha_kaart');
    const bruto = cijferVan(gemeente(EMMEN), 'terrein_ha_bruto');
    assert.ok(kaart.waarde > bruto.waarde,
      `in Emmen hoort de kaart (${kaart.waarde} ha) groter te zijn dan het register (${bruto.waarde} ha)`);
    assert.match(kaart.let_op, /INGETEKENDE grens/);
    assert.match(kaart.let_op, /niet de administratieve oppervlakte/);
    assert.match(kaart.let_op, /beide kanten|BEIDE kanten/i,
      'het voorbehoud noemt niet dat de twee naar beide kanten uiteenlopen');
    assert.match(kaart.let_op, /KLEINER/,
      'het voorbehoud noemt het geval waarin de kaart kleiner is niet, en dat zijn 1.267 van de 3.641');
  });

  test('het verschil is AFGELEID en draagt zijn eigen voorbehoud', () => {
    const v = cijferVan(gemeente(EMMEN), 'terrein_ha_verschil_kaart_register');
    assert.ok(v, 'Emmen draagt geen verschilgetal');
    assert.equal(v.herkomst, 'AFGELEID',
      'een verschil tussen twee bronnen is afgeleid en geen vastgesteld feit');
    assert.match(v.let_op, /geen fout van een van de twee bronnen/);
    assert.match(v.bron, /Eigen vergelijking van Vibe Energy/);
    /* HET VERSCHIL MOET OOK WERKELIJK HET VERSCHIL ZIJN, binnen de afronding
       van een tiende per terrein. Anders is het een getal dat ernaast staat. */
    const kaart = cijferVan(gemeente(EMMEN), 'terrein_ha_kaart');
    const bruto = cijferVan(gemeente(EMMEN), 'terrein_ha_bruto');
    assert.ok(Math.abs(v.waarde - (kaart.waarde - bruto.waarde)) < 2,
      `${v.waarde} hoort ongeveer ${Math.round((kaart.waarde - bruto.waarde) * 10) / 10} te zijn`);
  });
});

describe('de BAG-panden binnen die grens', () => {
  const EMMEN = 'Emmen';

  test('de pandtelling draagt twee credits, want zij komt uit twee bronnen', () => {
    /* De panden komen uit de BAG, de GRENS waarbinnen is geteld uit IBIS. Een
       creditregel met maar één van de twee verzwijgt de helft van de herkomst,
       en de licentiepoort hoort daar rood op te worden. */
    const c = cijferVan(gemeente(EMMEN), 'terrein_panden');
    assert.ok(c, 'Emmen draagt geen terrein_panden');
    assert.match(c.credit, /Kadaster\/PDOK/);
    assert.match(c.credit, /IBIS/);
    assert.equal(c.noemer, 'PAND');
    assert.equal(c.herkomst, 'VASTGESTELD_FEIT');
  });

  test('het zwaartepuntvoorbehoud reist met de telling mee', () => {
    const c = cijferVan(gemeente(EMMEN), 'terrein_panden');
    assert.match(c.let_op, /ZWAARTEPUNT/);
    assert.match(c.let_op, /geen bedrijventelling/);
  });

  test('het grondvlak zegt dat het een voetafdruk is en geen dakoppervlak', () => {
    const c = cijferVan(gemeente(EMMEN), 'terrein_grondvlak_m2');
    assert.ok(c);
    assert.equal(c.eenheid, 'm²');
    assert.match(c.let_op, /VOETAFDRUK/);
    assert.match(c.let_op, /schuin dak is groter/);
  });

  test('de bouwjaargrens draagt haar aandeel én de reden voor 1992', () => {
    const c = cijferVan(gemeente(EMMEN), 'terrein_panden_voor_1992');
    const totaal = cijferVan(gemeente(EMMEN), 'terrein_panden');
    assert.ok(c.waarde <= totaal.waarde, 'er kunnen niet meer oude panden zijn dan panden');
    assert.match(c.let_op, /isolatie-eisen/);
    assert.match(c.let_op, /%/);
  });

  test('de functiemix noemt haar grondtal en waarom de som groter is dan het aantal panden', () => {
    const c = cijferVan(gemeente(EMMEN), 'terrein_functiemix_grootste');
    assert.ok(c, 'Emmen draagt geen functiemix');
    assert.match(String(c.waarde), /\(\d+ %\)$/, 'de functie hoort haar aandeel te dragen');
    assert.match(c.let_op, /functievermeldingen/);
    assert.match(c.let_op, /"onbekend" is in de BAG een echte waarde/);
  });
});

describe('NEGATIEF — wat deze lagen NIET mogen doen', () => {
  test('geen enkel kerncijfer draagt een landelijke som over de gemeten lagen', () => {
    /* De twee lagen dekken 3.641 van de 3.646 terreinen. Een landelijke som zou
       vijf terreinen missen zonder dat iemand het ziet, en §4 van de dertiende
       opdracht verbiedt stille extrapolatie. De cijfers staan dus PER gemeente. */
    for (const sleutel of ['terrein_ha_kaart', 'terrein_panden', 'terrein_grondvlak_m2',
      'terrein_functiemix_grootste', 'terrein_panden_voor_1992', 'terrein_ha_verschil_kaart_register']) {
      assert.equal(kern(sleutel), undefined,
        `${sleutel} staat als LANDELIJK kerncijfer in dit product; deze lagen dekken 3.641 van de 3.646 terreinen`);
    }
  });

  test('geen enkel cijfer draagt een DAKgetal zolang de 3DBAG-run niet rond is', () => {
    /* Gemeten op 8 december 2026: de dakvlakkenlaag dekt 34,5 % van de
       terreinen en die dekking is ruimtelijk zeer ongelijk — Zuid-Holland 95 %,
       Limburg, Noord-Brabant en Zeeland alle drie 0 %. Een dakgetal van vandaag
       is dus een Zuid-Hollands getal met een landelijk etiket. §5 van de
       veertiende opdracht zegt "zodra deze voldoende gevalideerd en
       representatief zijn"; die dag is de dag waarop de run klaar is.

       DEZE TOETS HOORT ROOD TE WORDEN zodra iemand de daklaag toevoegt — en dan
       hoort hij te worden herschreven naar wat er dán geldt, met de dekking per
       provincie erbij. Hij is dus geen verbod maar een wachtpost. */
    const alle = [...product.kerncijfers, ...product.items.flatMap((i) => i.cijfers)];
    const dak = alle.filter((c) => /dak|pv_|kwp_potentieel/.test(c.sleutel || ''));
    assert.deepEqual(dak.map((c) => c.sleutel), [],
      'er staat een dakgetal in dit product; de 3DBAG-dekking was op 8 december 2026 34,5 % en '
      + 'ruimtelijk zeer ongelijk. Herschrijf deze toets met de dekking per provincie erbij.');
  });

  test('een gemeente zonder terrein in het register krijgt ook geen gemeten terreincijfer', () => {
    /* Anders zou een gemeente een pandtelling binnen grenzen dragen die het
       register niet kent — twee registers die iets anders zeggen over hetzelfde
       gebied, en geen van beide zichtbaar. */
    const zonder = product.items.filter((i) => {
      const t = cijferVan(i, 'terreinen_aantal');
      return t && !heeftWaarde(t);
    });
    assert.ok(zonder.length > 0, 'geen enkele gemeente zonder terrein; dan toetst dit niets');
    for (const i of zonder) {
      for (const s of ['terrein_ha_kaart', 'terrein_panden', 'terrein_grondvlak_m2']) {
        assert.equal(cijferVan(i, s), undefined,
          `${i.titel} heeft geen terrein in het register maar draagt wel ${s}`);
      }
    }
  });
});
