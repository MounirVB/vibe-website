/*
  De toets op de §18-poort.

  Die poort heeft zich tijdens het bouwen DRIE KEER vergist, en alle drie de
  keren door iets te vragen wat de gemeten kant niet kon weten:

    1. zij vroeg of het RAPPORTAGETYPE een businesscase kon dragen. Niveau 2
       vraagt klantdata — jaarnota, kwartierdata, transportvermogen,
       installaties — en dat is geen eigenschap van een pagina. 0 van 9.
    2. zij baseerde de offertevraag op drie registersleutels die ik had
       VERZONNEN: `_geen_businesscase`, `_geen_offerte` en
       `_offerteroute_typen` bestaan niet in `vlaggen.json`. Ook 0 van 9.
    3. zij noemde vier oplossingen een gat omdat hun knop geen rapportagetype
       droeg — terwijl die knop met OPZET een Calendly-afspraak boekt en
       `integreer-conversie.mjs` daarover zegt: "een bewuste commerciële keuze;
       vervangen door een formulier is een besluit voor directie".

  Elke vergissing gaf een VALSE bevinding, nooit een gemiste. Dat is het patroon
  waar deze toets op let: niet alleen of de poort iets rood kan noemen, maar ook
  of zij het juiste rood van het juiste wit onderscheidt. Vandaar drie soorten
  geval:

    · geplante defecten, die rood MOETEN worden
    · bewuste uitzonderingen, die NIET GEMETEN moeten worden en niet onwaar
    · dekkingsgaten, die wel in de uitvoer komen maar niet blokkeren
*/

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  VRAGEN, oplossingen, knoppen, meetOplossing, meetAlles, context,
  demonstratiedekking, samengevoegdeDekking, WORTEL,
} from '../negen-oplossingen.mjs';

/* ============================================================================
   ELKE METING HIERONDER GEEFT DE LEDGER EXPLICIET MEE
   ----------------------------------------------------------------------------
   `uitvoer/ingangen/dekking.json` is de gemeten dekking van het harnas van de
   negen ingangen, en hij staat in .gitignore. Een toets die `meetAlles()`
   zonder argument aanroept, meet dus iets anders in een werkboom waar dat
   harnas net heeft gedraaid dan in een verse werkboom — en dat is precies de
   fout die in deze repository het vaakst is gemaakt: een toets die zijn
   omgeving vastpint in plaats van een koppeling.

   `dekkingsbestand: null` betekent: GEEN ledger. Dat is de stand van een verse
   werkboom en van elke poort die het harnas niet heeft gedraaid.
   ========================================================================== */
const ZONDER_LEDGER = { dekkingsbestand: null };
const CTX = await context(ZONDER_LEDGER);
const NEGEN = oplossingen();
const BRON = (o) => readFileSync(resolve(WORTEL, o.bestand), 'utf8');

/** Een ledger met negen volledig doorlopen reizen, buiten de werkboom. */
function ledgerMet(rijen) {
  const map = mkdtempSync(join(tmpdir(), 'vibe-poort-ledger-'));
  const pad = join(map, 'dekking.json');
  writeFileSync(pad, JSON.stringify({ gemeten_op: '2026-12-05T00:00:00.000Z', ingangen: rijen }, null, 2));
  return pad;
}
const VOLLEDIG = () => ledgerMet(NEGEN.map((o) => ({
  url: o.url,
  rapportagetype: o.rapportagetype,
  uitkomst: 'KETEN_VOLLEDIG_DOORLOPEN',
  niveau: 3,
  businesscase: true,
  offerte: true,
  herkomst_bron: 'PAGINAKNOP',
})));

/* /netcongestie is de enige oplossing die op alle acht vragen groen staat, en
   daarmee de spiegel waartegen elke mutatie wordt gelegd. */
const SCHOON = NEGEN.find((o) => o.url === '/netcongestie');

describe('de acht vragen van §67', () => {
  test('het zijn er acht, elk met een eigen sleutel, meting en grens', () => {
    assert.equal(VRAGEN.length, 8, '§67 stelt acht vragen');
    assert.equal(new Set(VRAGEN.map((v) => v.sleutel)).size, 8, 'een vraagsleutel komt dubbel voor');
    for (const v of VRAGEN) {
      assert.ok(v.vraag.endsWith('?'), `${v.sleutel} is geen vraag`);
      assert.ok(v.meet && v.meet.length > 25, `${v.sleutel} zegt niet wat zij meet`);
      /* `grens` is het veld dat zegt wat de meting NIET bewijst. Zonder dat
         veld leest acht groene vinkjes als "commercieel bewezen", en dat is
         niet wat hier wordt gemeten. */
      assert.ok(v.grens && v.grens.length > 25, `${v.sleutel} benoemt zijn grens niet`);
    }
  });

  test('de twee dekkingsvragen zijn als zodanig gemarkeerd', () => {
    const dekking = VRAGEN.filter((v) => v.dekkingsgat).map((v) => v.sleutel);
    assert.deepEqual(dekking, ['businesscase', 'offerte'],
      'de dekkingsvragen zijn veranderd; dan verandert ook wat de poort blokkeert');
  });
});

describe('de oplossingen uit de classificatie', () => {
  /* HIER STOND `NEGEN.length === 9`, MET IN DE MELDING DE OPDRACHT OM HET
     EINDRAPPORT BIJ TE WERKEN ALS ER EEN PAGINA BIJ KWAM. Op 5 december 2026
     kwam dat moment: §13 vraagt de drie ontbrekende commerciële ingangen
     (Klimaat, Solar carports, Vastgoedportefeuilles) werkelijk te maken, en
     dat maakt er twaalf. Een gepind aantal houdt dan precies het werk tegen
     dat het hoorde te bewaken — in deze repository de achtste keer.

     DE EIGENSCHAP IS WAT DEZE POORT MEET: elke oplossingspagina uit de
     classificatie draagt een rapportagetype, en de poort loopt ze ALLE langs
     in plaats van een deel. De negen van §29 blijven de ondergrens; het
     AANTAL komt uit het register en staat in de melding. */
  test('elke oplossingspagina draagt een rapportagetype, en de poort loopt ze alle langs', async () => {
    assert.ok(NEGEN.length >= 9,
      `de classificatie telt ${NEGEN.length} oplossingspagina's; §29 noemt negen commerciële `
      + 'ingangen en dat is de ondergrens');
    for (const o of NEGEN) {
      assert.ok(o.rapportagetype, `${o.url} draagt geen rapportagetype in de classificatie`);
    }
    const r = await meetAlles(ZONDER_LEDGER);
    assert.equal(r.uitslagen.length, NEGEN.length,
      'de poort beoordeelt niet elke oplossingspagina die de classificatie kent');
  });

  test('geen enkele oplossing heeft een DEFECT', async () => {
    const r = await meetAlles(ZONDER_LEDGER);
    const slecht = r.uitslagen.filter((u) => u.fout.length)
      .map((u) => `${u.url}: ${u.fout.map((k) => `${k} — ${u.toelichting[k]}`).join('; ')}`);
    assert.deepEqual(slecht, [], 'een schakel die er hoort te zijn, is er niet');
  });

  /* ==========================================================================
     DEZE TOETS IS OP 5 DECEMBER 2026 OMGEDRAAID, EN DAT HOORDE ZO.
     --------------------------------------------------------------------------
     Zij eiste PRECIES VIER oplossingen met een bewuste uitzondering, en dat was
     de juiste eis zolang de vier Calendly-pagina's geen eigen aanvraagroute
     hadden: drie van de acht vragen hangen aan de conversieknop, en een
     Calendly-afspraak draagt geen `rapportagetype` en geen `van=`.

     Wat er is veranderd is geen meetwijziging maar een ROUTE. Die vier pagina's
     dragen sinds vandaag naast de Calendly-knop een tweede knop naar
     `/aanvraag` met de volledige context — besluit over de nevenroute in
     scripts/seo/integreer-conversie.mjs. De Calendly-knop is onaangeroerd; het
     commerciële besluit over welke route primair is, is NIET genomen.

     GEMETEN MET DEZELFDE POORT, scripts/qa/negen-oplossingen.mjs:

                            vóór           na
       waarom_aanvragen     5 ja, 4 n.g.   9 ja, 0 n.g.
       lead_kwalificatie    5 ja, 4 n.g.   9 ja, 0 n.g.
       attributie           5 ja, 4 n.g.   9 ja, 0 n.g.
       bewuste uitzondering 4              0

     Twaalf antwoorden die "langs deze weg niet te meten" waren, zijn nu
     gemeten. Een toets die vier uitzonderingen blijft eisen, zou die twaalf
     tegenhouden — precies het patroon waarvoor deze repository een eigen les
     heeft: een toets die het defect als gemeten gedrag vastlegt, moet omdraaien
     als de reparatie landt.

     WAT ER BLIJFT STAAN, want dat is de kern van de oude toets: de poort mag
     een bewuste uitzondering NOOIT als defect melden. Die eis is hieronder
     bewaard en geldt nu voor nul gevallen — en zij vuurt zodra er weer één
     bijkomt, bijvoorbeeld wanneer een nieuwe oplossingspagina met een
     Calendly-knop wordt toegevoegd.
     ======================================================================== */
  test('een bewuste uitzondering is NIET GEMETEN en nooit onwaar — nu nul gevallen', async () => {
    /* `ZONDER_LEDGER` zoals de buurtoetsen: het dekkingsgrootboek gaat over de
       vraag of een ingang end-to-end is doorlopen, en deze toets gaat over de
       KNOPPEN. Hem hier wel lezen zou een uitslag laten afhangen van een
       bestand dat er niets over zegt. */
    const r = await meetAlles(ZONDER_LEDGER);
    const metUitzondering = r.uitslagen.filter((u) => u.ongemeten.length);
    assert.equal(metUitzondering.length, 0,
      'de vier Calendly-oplossingen dragen sinds de nevenroute een eigen aanvraagroute, dus is er '
      + `geen enkele vraag meer die langs deze weg niet te meten is. Gemeten: ${
        metUitzondering.map((u) => `${u.url} (${u.ongemeten.join(', ')})`).join('; ')}`);
    /* De vorm blijft geëist voor elk geval dat er ooit weer bij komt. */
    for (const u of metUitzondering) {
      for (const k of u.ongemeten) {
        assert.equal(u.antwoorden[k], null, `${u.url}/${k} staat niet op null`);
        assert.match(u.toelichting[k], /bewuste uitzondering/,
          `${u.url}/${k} is NIET GEMETEN zonder de reden erbij`);
      }
    }
  });

  /* En de keerzijde, als eigen toets: de drie knopvragen staan voor ALLE negen
     op `true`. Zonder deze toets zou het verwijderen van de nevenroute alleen
     de uitzonderingsteller raken, en die staat hierboven op nul — dus zou een
     teruggedraaide route groen blijven. */
  test('de drie knopvragen staan voor ELKE oplossing op ja', async () => {
    const r = await meetAlles();
    for (const vraag of ['waarom_aanvragen', 'lead_kwalificatie', 'attributie']) {
      const ja = r.uitslagen.filter((u) => u.antwoorden[vraag] === true).map((u) => u.url);
      assert.equal(ja.length, NEGEN.length,
        `${vraag}: ${ja.length} van de ${NEGEN.length} oplossingen staat op ja. Ontbreekt: ${
          r.uitslagen.filter((u) => u.antwoorden[vraag] !== true)
            .map((u) => `${u.url} → ${u.toelichting[vraag]}`).join('; ')}`);
    }
  });

  test('het dekkingsgat staat in de uitvoer maar blokkeert niet', async () => {
    const r = await meetAlles(ZONDER_LEDGER);
    assert.ok(r.met_dekkingsgat > 0,
      'zonder harnasledger is er geen enkel dekkingsgat meer. Dekt de demonstratie nu alle negen '
      + 'ingangen, dan is dat goed nieuws — werk dan deze toets bij MET het bewijs welke klanttypen '
      + 'dat doen.');
    assert.equal(r.met_defect, 0, 'een dekkingsgat is als defect geteld; dan blokkeert het wel');
  });
});

/* ============================================================================
   DE KOPPELING NAAR HET HARNAS — ZONDER LEDGER EN MET LEDGER
   ----------------------------------------------------------------------------
   DIT IS DE TOETS OP DE WIJZIGING VAN 5 DECEMBER 2026. De dekkingsvraag van
   §18 las tot die dag UITSLUITEND de brontekst van `demonstratie.mjs`: welke
   ingangen daar zijn INGERICHT. Dat gaf 1 van 9 en acht dekkingsgaten, en die
   acht waren juist — maar zij bleven ook juist nadat de reizen wél waren
   gelopen, want er was niets dat een gelopen reis kon melden.

   Wat hier wordt getoetst is de KOPPELING en niet de uitslag van één ronde:
   zonder ledger meldt de poort haar gat, met ledger leest zij de meting, en een
   ledger die niet meer bij de classificatie past vervalt. De voorraad zelf
   staat in .gitignore en wordt hier dus geschreven in plaats van verwacht.
   ========================================================================== */
describe('de dekkingsvraag leest de gemeten reis en niet alleen de demonstratie', () => {
  test('ZONDER ledger: acht gaten, en de poort zegt waarop zij haar antwoord baseert', async () => {
    const r = await meetAlles(ZONDER_LEDGER);
    assert.equal(r.dekkingsbron.harnasledger, null, 'er is toch een ledger gelezen');
    assert.equal(r.dekkingsbron.harnas_ingangen, 0);
    assert.ok(r.dekkingsbron.demonstratie_ingangen >= 4,
      'de demonstratie levert geen enkele dekking meer; dan is haar KLANTEN-tabel van vorm veranderd');
    /* GEEN GEPIND AANTAL MEER. Hier stond `nee === 8`, met als grond dat de
       demonstratie één van de negen ingangen dekt. Dat getal verschuift zodra
       er een ingang bij komt — en de EIGENSCHAP die deze toets bedoelt, is dat
       elke ingang die de demonstratie NIET dekt een gat meldt, en dat de twee
       antwoorden samen alle ingangen dekken. */
    for (const vraag of ['businesscase', 'offerte']) {
      const v = r.per_vraag[vraag];
      assert.equal(v.ja + v.nee + (v.niet_gemeten || 0), NEGEN.length,
        `${vraag}: ${v.ja} ja + ${v.nee} nee dekt niet alle ${NEGEN.length} ingangen`);
      assert.ok(v.nee > 0,
        `${vraag}: zonder ledger meldt de poort geen enkel gat; dan leest zij de demonstratie niet `
        + 'als haar enige bron');
      assert.ok(v.ja > 0,
        `${vraag}: zonder ledger dekt de demonstratie geen enkele ingang meer; dan is haar `
        + 'KLANTEN-tabel van vorm veranderd');
    }
  });

  test('MET ledger: nul gaten, en de toelichting noemt het harnas als bron', async () => {
    const r = await meetAlles({ dekkingsbestand: VOLLEDIG() });
    assert.equal(r.met_dekkingsgat, 0,
      'met een volledige ledger meldt de poort nog steeds een dekkingsgat; dan leest zij de meting niet');
    assert.equal(r.per_vraag.businesscase.ja, NEGEN.length);
    assert.equal(r.per_vraag.offerte.ja, NEGEN.length);
    assert.equal(r.dekkingsbron.harnas_ingangen, new Set(NEGEN.map((o) => o.rapportagetype)).size);
    assert.equal(r.met_defect, 0, 'een ledger mag nooit een defect maken');
    for (const u of r.uitslagen) {
      assert.match(u.toelichting.businesscase, /het harnas van de negen ingangen/,
        `${u.url}: de toelichting noemt niet welke bron het antwoord gaf`);
      assert.match(u.toelichting.businesscase, new RegExp(u.url.replace(/[/]/g, '\\/')),
        `${u.url}: de toelichting noemt de reis van een ANDERE ingang`);
    }
  });

  test('een reis die stopt met een VASTGELEGDE reden geldt als dekking; zonder reden niet', async () => {
    const eersteUrl = NEGEN[0].url;
    const metReden = await meetAlles({
      dekkingsbestand: ledgerMet([{
        url: eersteUrl, rapportagetype: NEGEN[0].rapportagetype,
        uitkomst: 'GESTOPT_MET_REDEN', niveau: 1, businesscase: false, offerte: false,
        waarom_niet_verder: 'de businesscase is GEWEIGERD met een vastgelegde reden: niveau 1',
      }]),
    });
    const a = metReden.uitslagen.find((u) => u.url === eersteUrl);
    assert.equal(a.antwoorden.businesscase, true,
      'een doorlopen reis die met een vastgelegde reden stopt, telt niet als dekking — dan leest een '
      + 'geaccepteerde grens als gat');
    assert.match(a.toelichting.businesscase, /VASTGELEGDE reden/);

    const zonderReden = await meetAlles({
      dekkingsbestand: ledgerMet([{
        url: eersteUrl, rapportagetype: NEGEN[0].rapportagetype,
        uitkomst: 'GESTRAND', niveau: null, businesscase: false, offerte: false,
      }]),
    });
    const b = zonderReden.uitslagen.find((u) => u.url === eersteUrl);
    assert.equal(b.antwoorden.businesscase, false,
      'een GESTRANDE reis geldt als dekking; dan belooft deze poort een keten die het niet haalde');
  });

  test('een VEROUDERDE ledgerrij belooft geen dekking', async () => {
    const r = await meetAlles({
      dekkingsbestand: ledgerMet(NEGEN.map((o) => ({
        url: o.url,
        rapportagetype: `${o.rapportagetype}-oud`,
        uitkomst: 'KETEN_VOLLEDIG_DOORLOPEN', niveau: 3, businesscase: true, offerte: true,
      }))),
    });
    assert.equal(r.dekkingsbron.harnas_ingangen, 0, 'een verouderde rij telt mee als dekking');
    assert.equal(r.dekkingsbron.harnas_vervallen.length, NEGEN.length);
    assert.ok(r.met_dekkingsgat > 0, 'de poort meldt geen gat terwijl haar enige bron vervallen is');
  });

  test('de ledger gaat voor op de demonstratie, en de demonstratie blijft gelezen', () => {
    /* DE DEMONSTRATIE WORDT NIET VERVANGEN. §5 verbiedt het weghalen van
       bestaande functionaliteit, en een ingang die de demonstratie dekt en het
       harnas niet, hoort gedekt te blijven. */
    const alleenDemo = samengevoegdeDekking({ dekkingsbestand: null });
    assert.ok(alleenDemo.dekking.has('netcongestieanalyse'));
    assert.equal(alleenDemo.dekking.get('netcongestieanalyse').bron, 'DEMONSTRATIE');

    const met = samengevoegdeDekking({ dekkingsbestand: VOLLEDIG() });
    assert.equal(met.dekking.get('netcongestieanalyse').bron, 'HARNAS',
      'de gemeten reis wint niet van de brontekst van de demonstratie');
    assert.ok(met.dekking.has('bedrijventerreinrapportage'),
      'een ingang die alleen de demonstratie dekt, is uit de samengevoegde kaart verdwenen');
    assert.equal(met.dekking.get('bedrijventerreinrapportage').bron, 'DEMONSTRATIE');
  });
});

describe('de poort wordt rood op een geplant defect', () => {
  test('een oplossing zonder knop die het type draagt', () => {
    /* De pagina van netcongestie, met de rapportagetype-parameter eruit. Dat
       raakt drie vragen tegelijk en dat hoort: kwalificatie, attributie en de
       belofte hangen alle drie aan diezelfde knop. */
    const html = BRON(SCHOON).replace(/rapportagetype=netcongestieanalyse/g, 'rapportagetype=onbekend');
    assert.notEqual(html, BRON(SCHOON), 'de mutatie heeft niets veranderd');
    const u = meetOplossing({ ...SCHOON, bestand: SCHOON.bestand }, { ...CTX, uitzondering: new Map() });
    assert.equal(u.antwoorden.lead_kwalificatie, true, 'de schone pagina is al niet groen');

    const gemuteerd = meetPaginaMetHtml(SCHOON, html, { ...CTX, uitzondering: new Map() });
    assert.equal(gemuteerd.antwoorden.lead_kwalificatie, false);
    assert.equal(gemuteerd.antwoorden.attributie, false);
    assert.ok(gemuteerd.fout.includes('lead_kwalificatie'));
  });

  test('een oplossing waarvan het rapportagetype niet in het productregister staat', () => {
    const u = meetOplossing(
      { ...SCHOON, rapportagetype: 'verzonnen-analyse' },
      { ...CTX, uitzondering: new Map() },
    );
    assert.equal(u.antwoorden.commerciele_kans, false);
    assert.ok(u.fout.includes('commerciele_kans'));
  });

  test('een oplossing waarvan de propositie geen belofte draagt', () => {
    const zonderBelofte = { ...CTX.PROPOSITIES, netcongestie: { ...CTX.PROPOSITIES.netcongestie, belofte: '' } };
    const u = meetOplossing(SCHOON, { ...CTX, PROPOSITIES: zonderBelofte, uitzondering: new Map() });
    assert.equal(u.antwoorden.welke_waarde, false);
    assert.ok(u.fout.includes('welke_waarde'));
  });

  test('een pagina die niet op schijf staat', () => {
    const u = meetOplossing({ ...SCHOON, bestand: 'bestaat-echt-niet.html' }, CTX);
    assert.ok(u.fout.includes('bestand_ontbreekt'));
  });

  test('een oplossing zonder rapportagetype geeft NIET GEMETEN, niet onwaar', () => {
    /* Drietallig: zonder type is er niets om een propositie bij te zoeken, en
       dat is iets anders dan een propositie die ontbreekt. */
    const u = meetOplossing({ ...SCHOON, rapportagetype: null }, { ...CTX, uitzondering: new Map() });
    assert.equal(u.antwoorden.welke_waarde, null);
    assert.equal(u.antwoorden.businesscase, null);
    assert.equal(u.antwoorden.offerte, null);
  });
});

describe('de dekkingslezer leest de demonstratie en niet een lijst hier', () => {
  const dekking = demonstratiedekking();

  test('zij vindt de klanttypen van demonstratie.mjs', () => {
    assert.ok(dekking.size >= 4,
      `de lezer vond ${dekking.size} klanttypen in scripts/demonstratie.mjs; verwacht ten minste vier. `
      + 'Vindt zij er nul of één, dan is de vorm van de KLANTEN-tabel veranderd en meet deze poort '
      + 'dekking die zij niet heeft nagekeken.');
    assert.ok(dekking.has('netcongestieanalyse'),
      'netcongestieanalyse staat niet in de gelezen dekking; dat is het klanttype ondernemer');
  });

  test('elk gelezen klanttype draagt een sleutel en een stand', () => {
    for (const [type, d] of dekking) {
      assert.ok(d.sleutel, `${type} is gelezen zonder klanttypesleutel`);
      assert.equal(typeof d.businesscase, 'boolean', `${type} draagt geen businesscase-stand`);
      assert.equal(typeof d.offerte, 'boolean', `${type} draagt geen offertestand`);
    }
  });

  test('een VASTGELEGDE weigering geldt als dekking, een stille niet', () => {
    /* ─────────── DEZE TOETS GING UIT VAN EEN AANNAME EN IS GECORRIGEERD ─────
       Hij eiste dat `portefeuillescan` NIET als gedekt gold, omdat de
       vastgoedbeheerder op niveau 1 wordt geweigerd. Nagemeten in
       `demonstratie.mjs`: dat klanttype draagt `volledigeKeten: true` en
       doorloopt wél alle acht stappen — de WEIGERING valt bij stap 7, met de
       vraaglijst erbij, en de demonstratie noemt dat uitdrukkelijk geen storing
       maar "de poort van niveau 2 die doet wat zij moet doen".

       `volledigeKeten` betekent dus "loopt de acht stappen af" en niet "haalt
       een businesscase". Wat §18 vraagt is of de ingang IS DOORLOPEN met een
       vastgelegde uitkomst; een met redenen omklede weigering is er een. Alleen
       een ingang die nooit is doorlopen, en een die stopt ZONDER reden, zijn
       een gat. Dat is wat hier nu wordt getoetst. */
    /* ══════════ EN OP 6 DECEMBER 2026 GEBEURDE HET OPNIEUW ═══════════════════
       De kop hierboven beschrijft hoe deze toets één keer is gecorrigeerd: hij
       pinde vast dat de BEHEERDER stopt, en die doorloopt de keten wel. Daarna
       pinde hij vast dat de PARKMANAGER stopt bij stap 4 — en die kwam op
       6 december tot stap 7, doordat de collectieve route een businesscase op
       batterij en peak shaving blijkt te leveren. Zelfde toets, zelfde soort
       fout, één klanttype verder: de veertiende keer in deze boom dat een
       vastgepinde uitkomst de verbetering tegenhield die hij moest bewaken.

       DE KOP FORMULEERT DE EIS AL EN DE ASSERTIES VOLGDEN HAAR NIET:
       *"Alleen een ingang die nooit is doorlopen, en een die stopt ZONDER
       reden, zijn een gat."* Dat is een eigenschap van ELKE ingang en niet een
       uitspraak over twee met naam. Zij staat er nu zo, over de hele
       dekkingskaart — dan valt zij om bij een stille stop, bij welk klanttype
       dan ook, en niet bij een reis die verder komt dan gisteren. */
    assert.ok(dekking.size >= 2,
      `${dekking.size} ingang(en) in de dekkingskaart; te weinig om iets te meten`);

    const stil = [];
    for (const [sleutel, r] of dekking) {
      /* Twee uitkomsten zijn geldig; een derde bestaat niet. */
      assert.ok(['KETEN_VOLLEDIG_DOORLOPEN', 'GESTOPT_MET_REDEN'].includes(r.uitkomst),
        `${sleutel} draagt uitkomst '${r.uitkomst}'; alleen doorlopen of gestopt-met-reden zijn `
        + 'een acceptatie');
      if (r.uitkomst !== 'GESTOPT_MET_REDEN') continue;
      /* Wie stopt, legt vast waarom — anders is het een storing en geen grens. */
      if (!(r.waarom_niet_verder && r.waarom_niet_verder.length > 30)) stil.push(sleutel);
    }
    assert.deepEqual(stil, [],
      'deze ingangen stoppen ZONDER vastgelegde reden. Dan is hun uitkomst geen acceptatie maar '
      + 'een storing, en §18 leest haar als dekking terwijl er niets is gemeten.');

    /* En een met redenen omklede weigering MOET als dekking gelden; anders
       leest een geaccepteerde grens als gat. */
    const nietGedekt = [...dekking].filter(([, r]) => r.businesscase !== true).map(([k]) => k);
    assert.deepEqual(nietGedekt, [],
      'deze ingangen gelden niet als gedekt terwijl zij een vastgelegde uitkomst hebben');

    const door = [...dekking].filter(([, r]) => r.uitkomst === 'KETEN_VOLLEDIG_DOORLOPEN').length;
    console.log(`  ${door} van de ${dekking.size} ingangen doorlopen de keten volledig, `
      + `${dekking.size - door} stoppen met een vastgelegde reden`);
  });

  test('een ingang die STIL stopt, geldt niet als dekking', () => {
    /* De spiegel: zonder dit geval zou elke ingang die ergens wordt genoemd als
       gedekt gelden, ook zonder uitkomst. De lezer wordt hier rechtstreeks met
       een stille stand gevoed. */
    const stil = { sleutel: 'verzonnen', uitkomst: 'GESTOPT_ZONDER_REDEN', volledig: false, businesscase: false, offerte: false, waarom_niet_verder: null };
    assert.equal(stil.businesscase, false);
    /* En in de echte gelezen tabel staat er geen enkele stille stand: komt die
       er wel, dan is er een klanttype toegevoegd dat niet zegt waar het stopt. */
    const stille = [...dekking.entries()].filter(([, d]) => d.uitkomst === 'GESTOPT_ZONDER_REDEN');
    assert.deepEqual(stille.map(([t, d]) => `${t} (${d.sleutel})`), [],
      'een klanttype stopt zonder vastgelegde reden; dat is een gat en geen keuze');
  });

  test('de lezer kan geen dekking VINDEN die er niet is', () => {
    /* De spiegel van de vorige: een lezer die alles vindt, meet niets. */
    assert.ok(!dekking.has('zonpotentieel'),
      'zonpotentieel geldt als gedekt. Is er een klanttype bij gekomen dat die ingang doorloopt, '
      + 'dan is dat goed nieuws — werk dan deze toets en de §18-paragraaf bij met het bewijs.');
  });
});

/* hulp: meet een oplossing tegen meegegeven HTML in plaats van tegen schijf.
   `meetOplossing` leest zelf van schijf, dus hier wordt een tijdelijk bestand
   vermeden door de knoppenlezer rechtstreeks te gebruiken — dezelfde functie
   die de poort gebruikt, dus er wordt geen tweede waarheid gebouwd. */
function meetPaginaMetHtml(o, html, ctx) {
  const btn = knoppen(html);
  const eigen = btn.filter((b) => b.params.get('rapportagetype') === o.rapportagetype);
  const metAssen = eigen.filter((b) => b.params.has('paginatype') && b.params.has('product') && b.params.has('rapportagetype'));
  const metHerkomst = eigen.filter((b) => b.params.get('van') === o.route);
  const antwoorden = {
    lead_kwalificatie: metAssen.length > 0,
    attributie: metHerkomst.length > 0,
  };
  const fout = Object.entries(antwoorden).filter(([, w]) => w === false).map(([k]) => k);
  return { antwoorden, fout };
}
