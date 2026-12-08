/* ============================================================================
   TOETS — COMMERCIËLE ZOEKINTENTIE EN DE BELOFTE VAN EEN KNOP (§22)
   ----------------------------------------------------------------------------
   Drie dingen worden hier getoetst, en één ervan is een VAL die dit project al
   vier keer heeft geraakt.

   1  DE ELEMENTENLIJST KOMT UIT DE OPDRACHT EN NIET UIT EEN HANDBOEK.
      De eerste toets leest §22 van
      docs/strategisch-dossier/01-opdracht-final-completion.md LETTERLIJK en
      eist dat ELEMENTEN precies die elf punten dekt. Wie er een twaalfde bij
      verzint omdat het goed klinkt, maakt deze toets rood.

   2  DE BELOFTEREGELS MOGEN GEEN TWEEDE BELEIDSBESTAND WORDEN.
      De lijst toegestane productnamen wordt opgebouwd uit PROPOSITIES en uit
      de ACTIEVE vlaggen. Een toets zet een vlag synthetisch uit en eist dat
      zijn naam dan verdwijnt — zodat niemand de lijst kan bevriezen.

   3  DE HOMONIEMVAL. `netwerkbeheer` is in de meeste teksten ICT, `ems` is een
      fitnessapparaat en `kw` is een eenheid. Elke meting hier zit op een VORM:
      een markering die de generator zet, een structuur, of een getal MET een
      eenheid. De toetsen hieronder voeren die homoniemen met opzet aan en
      eisen dat er niets gebeurt.
   ============================================================================ */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  ELEMENTEN,
  BELOFTEVORM,
  WORTEL,
  toegestaneBeloften,
  typePerLabel,
  beoordeelKnoppen,
  meetElementen,
  interneRoutes,
  maakSamenvatting,
} from '../lib/commerciele-intentie.mjs';
import { PROPOSITIES } from '../lib/conversiepropositie.mjs';

const OPDRACHT = resolve(WORTEL, 'docs', 'strategisch-dossier', '01-opdracht-final-completion.md');

/* ------------------------------------------------------------------ fixtures
   Zo klein mogelijk, en altijd in de VORM die de generator werkelijk
   oplevert — anders toetst een fixture een opmaak die nergens bestaat. */
const bron = (naam, url, datum) =>
  `<p class="ve-small" data-bron>Bron: <a class="ve-link" href="${url}" rel="nofollow noopener" target="_blank">${naam}</a> (${datum})</p>`;

function pagina({ main = '', titel = null, desc = null, canonical = null, ogUrl = null, h1 = 1, dateModified = null } = {}) {
  const kop = [
    titel === null ? '' : `<title>${titel}</title>`,
    desc === null ? '' : `<meta name="description" content="${desc}">`,
    canonical === null ? '' : `<link rel="canonical" href="${canonical}">`,
    ogUrl === null ? '' : `<meta property="og:url" content="${ogUrl}">`,
    dateModified === null ? '' : `<script type="application/ld+json">{"dateModified":"${dateModified}"}</script>`,
  ].join('\n');
  const koppen = Array.from({ length: h1 }, (_, i) => `<h1>kop ${i + 1}</h1>`).join('\n');
  return `<html lang="nl"><head>${kop}</head><body>${koppen}<main>${main}</main></body></html>`;
}

const GOEDE_META = {
  titel: 'Laadpleinanalyse voor dealerbedrijven | Vibe Energy',
  desc:
    'Wat er aan laadinfrastructuur binnen de bestaande aansluiting van een dealerbedrijf past, '
    + 'en welke gegevens daarvoor nodig zijn.',
  canonical: 'https://www.vibeenergy.nl/sectoren/automotive',
  ogUrl: 'https://www.vibeenergy.nl/sectoren/automotive',
};

const ctx = () => {
  const vlaggen = JSON.parse(readFileSync(resolve(WORTEL, 'data', 'seo', 'vlaggen.json'), 'utf8'));
  return { toegestaan: toegestaneBeloften(vlaggen), typePerLabel: typePerLabel(vlaggen) };
};

/* ========================================================================== */
describe('de elementenlijst komt letterlijk uit §22 van de opdracht', () => {
  /** De opsomming onder "Verbeter:" in §22, letterlijk uit het dossier. */
  const punten = (() => {
    const tekst = readFileSync(OPDRACHT, 'utf8');
    const begin = tekst.indexOf('## 22. Bestaande SEO-pagina');
    assert.ok(begin > 0, '§22 staat niet in het opdrachtdossier');
    const eind = tekst.indexOf('\n## ', begin + 4);
    const paragraaf = tekst.slice(begin, eind === -1 ? undefined : eind);
    const na = paragraaf.indexOf('Verbeter:');
    assert.ok(na > 0, '§22 noemt geen "Verbeter:"');
    return [...paragraaf.slice(na).matchAll(/^- (.+?)\.$/gm)].map((m) => m[1]);
  })();

  test('§22 somt precies elf te verbeteren punten op', () => {
    assert.equal(punten.length, 11, `gevonden: ${punten.join(' · ')}`);
  });

  test('ELEMENTEN heeft er precies evenveel', () => {
    assert.equal(Object.keys(ELEMENTEN).length, punten.length);
  });

  test('elk punt uit §22 hoort bij precies één element, en elk element bij een punt', () => {
    /* De koppeling staat in het veld `eis`, dat het punt LETTERLIJK citeert.
       Zo is er geen interpretatieruimte tussen de opdracht en de meting. */
    const geciteerd = Object.values(ELEMENTEN).map((e) => {
      const m = /§22 "(.+)"$/.exec(e.eis);
      assert.ok(m, `eis '${e.eis}' citeert §22 niet in de vorm §22 "<punt>"`);
      return m[1];
    });
    assert.deepEqual([...geciteerd].sort(), [...punten].sort());
  });

  test('elk element noemt een VORM en een GROND, en de grond wijst naar bestaande bestanden', () => {
    for (const [naam, e] of Object.entries(ELEMENTEN)) {
      assert.ok(e.vorm && e.vorm.length > 10, `${naam} heeft geen bruikbare vorm`);
      assert.ok(e.grond && e.grond.length > 10, `${naam} heeft geen grond`);
      const paden = [...e.grond.matchAll(/((?:scripts|data|docs)\/[A-Za-z0-9_./-]*[A-Za-z0-9_])/g)].map((m) => m[1]);
      assert.ok(paden.length, `de grond van ${naam} noemt geen enkel bestand`);
      for (const p of paden) {
        assert.ok(existsSync(resolve(WORTEL, p)), `de grond van ${naam} wijst naar ${p}, dat niet bestaat`);
      }
    }
  });
});

/* ========================================================================== */
describe('het productregister wordt opgebouwd en niet onderhouden', () => {
  test('elk label uit PROPOSITIES is toegestaan', () => {
    const t = toegestaneBeloften(JSON.parse(readFileSync(resolve(WORTEL, 'data', 'seo', 'vlaggen.json'), 'utf8')));
    for (const p of Object.values(PROPOSITIES)) assert.ok(t.has(p.label), `${p.label} ontbreekt`);
  });

  test('een vlag die UIT staat levert geen toegestane naam', () => {
    const synthetisch = { vlaggen: { testtype: { aan: false, cta_label: 'Vraag de testrapportage aan' } } };
    assert.equal(toegestaneBeloften(synthetisch).has('Vraag de testrapportage aan'), false);
    assert.equal(typePerLabel(synthetisch).has('Vraag de testrapportage aan'), false);
  });

  test('dezelfde naam verdwijnt zodra de vlag omgaat — de lijst is dus geen tweede beleid', () => {
    const aan = { vlaggen: { testtype: { aan: true, cta_label: 'Vraag de testrapportage aan' } } };
    const uit = { vlaggen: { testtype: { aan: false, cta_label: 'Vraag de testrapportage aan' } } };
    assert.ok(toegestaneBeloften(aan).has('Vraag de testrapportage aan'));
    assert.ok(!toegestaneBeloften(uit).has('Vraag de testrapportage aan'));
  });

  test('het echte register noemt de drie uitstaande typen niet', () => {
    const vlaggen = JSON.parse(readFileSync(resolve(WORTEL, 'data', 'seo', 'vlaggen.json'), 'utf8'));
    const uit = Object.entries(vlaggen.vlaggen).filter(([, v]) => v.aan !== true).map(([k]) => k);
    assert.ok(uit.length >= 1, 'geen enkele vlag staat uit; is dit nog de gemeten stand?');
    const labels = typePerLabel(vlaggen);
    for (const type of uit) assert.ok(![...labels.values()].includes(type), `${type} staat uit maar heeft een toegestane naam`);
  });
});

/* ========================================================================== */
describe('de belofteVORM, en niet een woordenlijst', () => {
  test('herkent de constructie "Vraag <een|de> <naam> aan"', () => {
    assert.equal(BELOFTEVORM.exec('Vraag de laadpleinanalyse aan')[1], 'laadpleinanalyse');
    assert.equal(BELOFTEVORM.exec('Vraag een energieadvies voor uw pand aan')[1], 'energieadvies voor uw pand');
  });

  test('navigatieknoppen zijn geen belofte', () => {
    for (const t of [
      'Bekijk gerealiseerde projecten',
      'Hoe het wordt gedimensioneerd',
      'Terug naar de kennisbank',
      'Plan een gesprek',
      'Waarom het aantal punten niet de vraag is',
    ]) {
      assert.equal(BELOFTEVORM.test(t), false, `"${t}" wordt onterecht als belofte gelezen`);
    }
  });

  test('HOMONIEMVAL: een knop met netwerkbeheer, ems of kw erin is geen belofte zonder de vorm', () => {
    for (const t of ['Over netwerkbeheer', 'Zo werkt een ems', 'kW is niet kWh', 'Lees over 50 kW']) {
      assert.equal(BELOFTEVORM.test(t), false, `"${t}" wordt onterecht als belofte gelezen`);
    }
  });
});

/* ========================================================================== */
describe('R1 — een knop mag geen product noemen dat nergens bestaat', () => {
  test('een verzonnen productnaam levert een R1-bevinding met die naam erin', () => {
    const u = beoordeelKnoppen(
      { url: '/sectoren/retail', cta_actueel: [{ href: '/contact', tekst: 'Vraag een retailanalyse aan' }] },
      ctx()
    );
    assert.equal(u.bevindingen.length, 1);
    assert.equal(u.bevindingen[0].regel, 'R1');
    assert.equal(u.bevindingen[0].product, 'retailanalyse');
  });

  test('een geregistreerd label met context levert geen bevinding', () => {
    const u = beoordeelKnoppen(
      {
        url: '/sectoren/retail',
        cta_actueel: [{ href: '/aanvraag?van=sectoren%2Fretail&p=pandadvies&rapportagetype=vastgoedenergieanalyse', tekst: 'Vraag de vastgoedenergieanalyse aan' }],
      },
      ctx()
    );
    assert.deepEqual(u.bevindingen, []);
    assert.equal(u.beloften.length, 1);
    assert.equal(u.beloften[0].gedekt, true);
  });

  test('een label van een rapportagetype met een UITSTAANDE vlag is ongedekt', () => {
    /* Synthetisch, want de echte vlaggen hebben voor een uitstaand type geen
       cta_label. De regel moet ook werken als iemand dat label wél zet. */
    const vlaggen = {
      vlaggen: {
        portefeuillescan: { aan: false, cta_label: 'Vraag de portefeuillescan aan' },
      },
    };
    const u = beoordeelKnoppen(
      { url: '/toepassingen/meerdere-locaties', cta_actueel: [{ href: '/aanvraag?p=pandadvies', tekst: 'Vraag de portefeuillescan aan' }] },
      { toegestaan: toegestaneBeloften(vlaggen), typePerLabel: typePerLabel(vlaggen) }
    );
    assert.equal(u.bevindingen.length, 1);
    assert.equal(u.bevindingen[0].regel, 'R1');
  });
});

/* ========================================================================== */
describe('R2 — een genoemd product mag niet op een contextvrije bestemming landen', () => {
  test('een geregistreerd label naar een kale /contact is een R2-bevinding', () => {
    const u = beoordeelKnoppen(
      { url: '/netcongestie', cta_actueel: [{ href: '/contact', tekst: 'Vraag een netcongestieanalyse aan' }] },
      ctx()
    );
    assert.equal(u.bevindingen.filter((b) => b.regel === 'R2').length, 1);
  });

  test('een anker op de pagina zelf is uitgezonderd', () => {
    const u = beoordeelKnoppen(
      {
        url: '/sectoren/automotive',
        cta_actueel: [
          { href: '#aanvragen', tekst: 'Vraag de laadpleinanalyse aan' },
          { href: '/aanvraag?p=oplossingadvies&rapportagetype=laadpleinanalyse', tekst: 'Vraag de laadpleinanalyse aan' },
        ],
      },
      ctx()
    );
    assert.deepEqual(u.bevindingen, []);
  });

  test('een boekings-URL is uitgezonderd — dat besluit staat in integreer-conversie.mjs', () => {
    const u = beoordeelKnoppen(
      {
        url: '/industrie-residentieel',
        cta_actueel: [
          { href: 'https://calendly.com/vibeenergy-sales/30min?hide_gdpr_banner=1', tekst: 'Vraag een energieadvies aan' },
        ],
      },
      ctx()
    );
    assert.deepEqual(u.bevindingen, []);
  });

  test('&amp; in de href wordt gelezen als parameterscheiding en niet als tekst', () => {
    const u = beoordeelKnoppen(
      { url: '/x', cta_actueel: [{ href: '/aanvraag?van=x&amp;p=pandadvies&amp;rapportagetype=vastgoedenergieanalyse', tekst: 'Vraag de vastgoedenergieanalyse aan' }] },
      ctx()
    );
    assert.deepEqual(u.bevindingen, []);
    assert.equal(u.landing_degradeert, 1);
  });
});

/* ========================================================================== */
describe('R3 — een genoemd rapportagetype moet op die pagina bereikbaar zijn', () => {
  test('een anker zonder enige knop die het type meedraagt is een R3-bevinding', () => {
    const u = beoordeelKnoppen(
      { url: '/sectoren/automotive', cta_actueel: [{ href: '#aanvragen', tekst: 'Vraag de laadpleinanalyse aan' }] },
      ctx()
    );
    assert.equal(u.bevindingen.length, 1);
    assert.equal(u.bevindingen[0].regel, 'R3');
    assert.equal(u.bevindingen[0].product, 'laadpleinanalyse');
  });

  test('een propositielabel valt niet onder R3 — het is geen rapportagetype', () => {
    const u = beoordeelKnoppen(
      { url: '/x', cta_actueel: [{ href: '#aanvragen', tekst: 'Vraag een energieadvies voor uw pand aan' }] },
      ctx()
    );
    assert.deepEqual(u.bevindingen, []);
  });
});

/* ========================================================================== */
describe('de elementmetingen zitten op een vorm', () => {
  const basis = {
    indexRoutes: new Set(['kennis', 'projecten', 'sectoren/retail', 'project-ratio-16']),
    projectRoutes: new Set(['project-ratio-16', 'project-hedin-alkmaar']),
    grootboek: { 'sectoren/automotive': { hash: 'x', gewijzigd: '2026-12-03' } },
    route: 'sectoren/automotive',
  };
  const meet = (main, extra = {}) =>
    meetElementen({ ...basis, ...extra, html: pagina({ main, ...GOEDE_META, ...(extra.kop || {}) }), klassificatie: extra.klassificatie || {} });

  test('direct_antwoord hangt aan de markering en niet aan het woord "antwoord"', () => {
    assert.equal(meet('<section><p>Het antwoord op uw vraag staat hieronder.</p></section>').direct_antwoord.aan, false);
    assert.equal(meet('<section><div data-direct-antwoord><p>x</p></div></section>').direct_antwoord.aan, true);
  });

  test('technische_inhoud eist drie dt/dd-paren of een tabel met drie rijen', () => {
    const spec = (n) =>
      `<section><div class="ve-spec ve-measure-wide"><dl>${'<dt>t</dt><dd>w</dd>'.repeat(n)}</dl></div></section>`;
    assert.equal(meet(spec(2)).technische_inhoud.aan, false);
    assert.equal(meet(spec(3)).technische_inhoud.aan, true);
    assert.equal(meet('<section><table><tr><td>1</td></tr><tr><td>2</td></tr></table></section>').technische_inhoud.aan, false);
    assert.equal(meet('<section><table><tr><td>1</td></tr><tr><td>2</td></tr><tr><td>3</td></tr></table></section>').technische_inhoud.aan, true);
  });

  test('HOMONIEMVAL: relevante_data eist een GETAL bij de eenheid, niet het woord', () => {
    assert.equal(meet('<section><p>Een kW is geen kWh, en netwerkbeheer is iets anders.</p></section>').relevante_data.aan, false);
    assert.equal(meet('<section><p>De aansluiting draagt 51 kW.</p></section>').relevante_data.aan, true);
    assert.equal(meet('<section><p>De batterij levert 157 kWh.</p></section>').relevante_data.aan, true);
  });

  test('onderbouwing vraagt een bron IN dezelfde sectie als de meetwaarde', () => {
    const zonder = '<section><p>De aansluiting draagt 51 kW.</p></section>';
    const met = `<section><p>De aansluiting draagt 51 kW.</p>${bron('PDOK', 'https://pdok.nl', '2026-11-29')}</section>`;
    const elders = `<section><p>De aansluiting draagt 51 kW.</p></section><section>${bron('PDOK', 'https://pdok.nl', '2026-11-29')}</section>`;
    assert.equal(meet(zonder).onderbouwing.aan, false);
    assert.equal(meet(met).onderbouwing.aan, true);
    assert.equal(meet(elders).onderbouwing.aan, false, 'een bron in een andere sectie dekt de meetwaarde niet');
  });

  test('praktijkvoorbeelden telt alleen een link naar een ECHT project', () => {
    assert.equal(meet('<section><a href="/projecten">Alle projecten</a></section>').praktijkvoorbeelden.aan, false);
    assert.equal(meet('<section><a href="/project-ratio-16">Ratio 16</a></section>').praktijkvoorbeelden.aan, true);
  });

  test('interne_links telt geen link die ook in de vaste navigatie staat', () => {
    assert.equal(meet('<section><a href="/kennis">Kennisbank</a></section>').interne_links.aan, false);
    assert.equal(meet('<section><a href="/sectoren/retail">Retail</a></section>').interne_links.aan, true);
  });

  test('metadata gebruikt de grenzen van poort 4 en meldt wat er mis is', () => {
    const goed = meet('<section></section>');
    assert.equal(goed.metadata.aan, true);
    const kort = meetElementen({
      ...basis,
      html: pagina({ main: '', ...GOEDE_META, titel: 'Te kort' }),
      klassificatie: {},
    });
    assert.equal(kort.metadata.aan, false);
    assert.match(kort.metadata.meting, /titellengte 7/);
    const tweeH1 = meetElementen({ ...basis, html: pagina({ main: '', ...GOEDE_META, h1: 2 }), klassificatie: {} });
    assert.equal(tweeH1.metadata.aan, false);
    assert.match(tweeH1.metadata.meting, /2 h1-elementen/);
  });

  test('bronvermeldingen eist een externe link EN een datum', () => {
    assert.equal(meet(`<section>${bron('PDOK', 'https://pdok.nl', '2026-11-29')}</section>`).bronvermeldingen.aan, true);
    assert.equal(meet('<section><p class="ve-small" data-bron>Bron: eigen meting</p></section>').bronvermeldingen.aan, false);
    assert.equal(
      meet('<section><p class="ve-small" data-bron>Bron: <a class="ve-link" href="https://pdok.nl">PDOK</a></p></section>').bronvermeldingen.aan,
      false,
      'een bron zonder datum is geen bronvermelding'
    );
  });

  test('actualiteit eist dat pagina en grootboek dezelfde dag noemen', () => {
    const gelijk = meetElementen({
      ...basis,
      html: pagina({ main: '', ...GOEDE_META, dateModified: '2026-12-03' }),
      klassificatie: {},
    });
    assert.equal(gelijk.actualiteit.aan, true);
    const anders = meetElementen({
      ...basis,
      html: pagina({ main: '', ...GOEDE_META, dateModified: '2026-10-10' }),
      klassificatie: {},
    });
    assert.equal(anders.actualiteit.aan, false);
    const geen = meetElementen({ ...basis, html: pagina({ main: '', ...GOEDE_META }), klassificatie: {} });
    assert.equal(geen.actualiteit.aan, false);
  });

  test('conversie en zoekintentie komen uit de classificatie en niet uit de tekst', () => {
    const u = meetElementen({
      ...basis,
      html: pagina({ main: '<section></section>', ...GOEDE_META }),
      klassificatie: { conversiestatus_actueel: 'MET_RAPPORTAGETYPE', intentie_primair: 'zakelijke batterij', rapportagetype: 'batterijverkenning' },
    });
    assert.equal(u.conversie.aan, true);
    assert.equal(u.zoekintentie.aan, true);
    const leeg = meetElementen({ ...basis, html: pagina({ main: '', ...GOEDE_META }), klassificatie: { conversiestatus_actueel: 'GENERIEK' } });
    assert.equal(leeg.conversie.aan, false);
    assert.equal(leeg.zoekintentie.aan, false);
  });
});

/* ========================================================================== */
describe('relatieve hrefs worden opgelost zoals een browser dat doet', () => {
  test("'contact' op een geneste pagina wijst niet naar /contact", () => {
    const r = interneRoutes('<a href="contact">x</a>', 'kennis/peak-shaving');
    assert.ok(r.has('kennis/contact'));
    assert.ok(!r.has('contact'));
  });

  test("'contact' op een wortelpagina wijst wel naar /contact", () => {
    const r = interneRoutes('<a href="contact">x</a>', 'systeem-energieopslag');
    assert.ok(r.has('contact'));
  });

  test('de eigen route telt niet mee', () => {
    const r = interneRoutes('<a href="/sectoren/retail">zelf</a>', 'sectoren/retail');
    assert.equal(r.size, 0);
  });

  test('een externe, mailto-, tel- of ankerlink is geen interne link', () => {
    const r = interneRoutes(
      '<a href="https://pdok.nl">a</a><a href="mailto:x@y.nl">b</a><a href="tel:+310">c</a><a href="#bewijs">d</a>',
      'x'
    );
    assert.equal(r.size, 0);
  });
});

/* ========================================================================== */
describe('de samenvatting telt wat zij zegt te tellen', () => {
  test('een niet-commerciële pagina valt buiten de elementtelling, met reden', () => {
    const paginas = [
      {
        url: '/privacy',
        gemeten: false,
        commercieel: false,
        commercieel_grond: 'geen rapportagetype — niets te verkopen',
        niet_gemeten_reden: 'geen commerciële zoekintentie',
        elementen: null,
      },
      {
        url: '/sectoren/retail',
        gemeten: true,
        soort: 'nationaal',
        aantal_aan: 2,
        elementen: Object.fromEntries(Object.keys(ELEMENTEN).map((n, i) => [n, { aan: i < 2, meting: '' }])),
        ongedekte_beloften: [],
        landing_degradeert: 1,
      },
    ];
    const s = maakSamenvatting(paginas);
    assert.equal(s.aantal_paginas, 2);
    assert.equal(s.commercieel, 1);
    assert.equal(s.niet_commercieel, 1);
    assert.equal(s.niet_commercieel_redenen['geen rapportagetype — niets te verkopen'], 1);
    assert.equal(s.bevindingen, 0);
    assert.equal(s.landing_degradeert, 1);
    assert.equal(Object.values(s.per_element).reduce((a, b) => a + b.draagt, 0), 2);
  });
});

/* ========================================================================== */
describe('de gemeten stand van deze repository', () => {
  const uitvoer = resolve(WORTEL, 'data', 'seo', 'commerciele-intentie.json');

  test('de nulmeting staat op schijf en noemt geen zoekvolume', () => {
    assert.ok(existsSync(uitvoer), 'data/seo/commerciele-intentie.json ontbreekt; draai scripts/seo/commercieel.mjs --schrijf');
    const j = JSON.parse(readFileSync(uitvoer, 'utf8'));
    assert.match(j._geen_zoekvolume, /INT-05/);
    /* Een VELD dat als zoekvolume, positie, impressie of klik leest, hoort
       hier niet te staan: er is geen Search Console-verbinding. De toets zoekt
       daarom op sleutelnamen en niet op woorden in een toelichting — de
       toelichting `_geen_zoekvolume` moet het woord juist wel mogen noemen. */
    const sleutels = new Set();
    (function loop(x) {
      if (Array.isArray(x)) { for (const i of x) loop(i); return; }
      if (!x || typeof x !== 'object') return;
      for (const [k, v] of Object.entries(x)) { sleutels.add(k); loop(v); }
    })(j);
    for (const verboden of [/^zoekvolume$/i, /^volume$/i, /^posities?$/i, /^impressies$/i, /^klikken$/i, /^ctr$/i]) {
      const treffer = [...sleutels].find((k) => verboden.test(k));
      assert.equal(treffer, undefined, `de nulmeting draagt het veld '${treffer}'`);
    }
    assert.ok(sleutels.has('_geen_zoekvolume'), 'de toelichting die het ontbreken van GSC vastlegt, is verdwenen');
  });

  test('geen enkele pagina draagt vandaag nog een ongedekte belofte', () => {
    const j = JSON.parse(readFileSync(uitvoer, 'utf8'));
    assert.deepEqual(j.samenvatting.bevindingen_paginas, []);
    assert.equal(j.samenvatting.bevindingen, 0);
  });

  test('de elf elementen staan in de uitvoer, met hun grond', () => {
    const j = JSON.parse(readFileSync(uitvoer, 'utf8'));
    assert.deepEqual(Object.keys(j._elementen), Object.keys(ELEMENTEN));
  });

  test('de negen gecorrigeerde pagina\'s wijzen hun hero-CTA naar het aanvraagblok op de pagina zelf', () => {
    const routes = [
      'laadplein', 'netcongestie', 'verduurzaming-bedrijfspanden',
      'sectoren/automotive', 'sectoren/parkeren', 'sectoren/retail',
      'sectoren/opslag-en-distributie', 'sectoren/bedrijventerreinen',
      'toepassingen/meerdere-locaties',
    ];
    for (const r of routes) {
      const html = readFileSync(resolve(WORTEL, `${r}.html`), 'utf8');
      assert.match(html, /<section class="ve-sec ve-sec--xl" id="aanvragen">/, `${r} heeft geen aanvraagblok met id`);
      const hero = /<a class="ve-btn ve-btn--primair ve-btn--lg" href="([^"]+)">\s*([^<]+?)\s*</.exec(html);
      assert.ok(hero, `${r} heeft geen primaire hero-knop`);
      assert.equal(hero[1], '#aanvragen', `${r}: de hero-knop wijst naar ${hero[1]}`);
    }
  });

  test('de twee handgeschreven pagina\'s doen dezelfde belofte als hun aanvraagknop', () => {
    for (const [bestand, label] of [
      ['systeem-energieopslag.html', 'Vraag de batterijverkenning aan'],
      ['systeem-zonnepanelen.html', 'Vraag de zonpotentieelrapportage aan'],
    ]) {
      const html = readFileSync(resolve(WORTEL, bestand), 'utf8');
      assert.match(html, /<section id="aanvragen"/, `${bestand} heeft geen aanvraagblok met id`);
      const knoppen = [...html.matchAll(/<a class="ve-btn ve-btn--primair[^"]*" href="([^"]+)"[^>]*>\s*([^<]+?)\s*</g)];
      assert.ok(knoppen.length >= 2, `${bestand} heeft minder dan twee primaire knoppen`);
      assert.equal(knoppen[0][1], '#aanvragen');
      assert.equal(knoppen[0][2], label);
      assert.equal(knoppen[knoppen.length - 1][2], label, `${bestand}: de hero-belofte wijkt af van de aanvraagknop`);
    }
  });
});
