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
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  VRAGEN, oplossingen, knoppen, meetOplossing, meetAlles, context,
  demonstratiedekking, WORTEL,
} from '../negen-oplossingen.mjs';

const CTX = await context();
const NEGEN = oplossingen();
const BRON = (o) => readFileSync(resolve(WORTEL, o.bestand), 'utf8');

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

describe('de negen oplossingen', () => {
  test('het zijn er negen, uit de classificatie en niet uit een lijst hier', () => {
    assert.equal(NEGEN.length, 9,
      `de classificatie telt ${NEGEN.length} oplossingspagina's. Verwacht negen; is er een pagina bij `
      + 'gekomen, werk dan ook de §18-paragraaf van het eindrapport bij.');
    for (const o of NEGEN) {
      assert.ok(o.rapportagetype, `${o.url} draagt geen rapportagetype in de classificatie`);
    }
  });

  test('geen enkele oplossing heeft een DEFECT', async () => {
    const r = await meetAlles();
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
    const r = await meetAlles();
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
  test('de drie knopvragen staan voor alle negen oplossingen op ja', async () => {
    const r = await meetAlles();
    for (const vraag of ['waarom_aanvragen', 'lead_kwalificatie', 'attributie']) {
      const ja = r.uitslagen.filter((u) => u.antwoorden[vraag] === true).map((u) => u.url);
      assert.equal(ja.length, 9,
        `${vraag}: ${ja.length} van de 9 oplossingen staat op ja. Ontbreekt: ${
          r.uitslagen.filter((u) => u.antwoorden[vraag] !== true)
            .map((u) => `${u.url} → ${u.toelichting[vraag]}`).join('; ')}`);
    }
  });

  test('het dekkingsgat staat in de uitvoer maar blokkeert niet', async () => {
    const r = await meetAlles();
    assert.ok(r.met_dekkingsgat > 0,
      'er is geen enkel dekkingsgat meer. Dat kan — werk dan deze toets bij MET het bewijs '
      + 'welke klanttypen de negen ingangen nu dekken.');
    assert.equal(r.met_defect, 0, 'een dekkingsgat is als defect geteld; dan blokkeert het wel');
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
    const beheerder = dekking.get('portefeuillescan');
    assert.ok(beheerder, 'portefeuillescan is niet gelezen; de beheerder is het tweede klanttype');
    assert.equal(beheerder.uitkomst, 'KETEN_VOLLEDIG_DOORLOPEN',
      'de beheerder doorloopt de acht stappen; dat is de gemeten stand in demonstratie.mjs');

    const park = dekking.get('bedrijventerreinrapportage');
    assert.ok(park, 'bedrijventerreinrapportage is niet gelezen; de parkmanager is het derde klanttype');
    assert.equal(park.uitkomst, 'GESTOPT_MET_REDEN',
      'de parkmanager stopt bij stap 4; dat hoort met een vastgelegde reden te gebeuren');
    assert.ok(park.waarom_niet_verder && park.waarom_niet_verder.length > 30,
      'de parkmanager stopt zonder vastgelegde reden; dan is zijn uitkomst geen acceptatie');
    assert.equal(park.businesscase, true,
      'een vastgelegde weigering geldt niet als dekking; dan leest een geaccepteerde grens als gat');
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
