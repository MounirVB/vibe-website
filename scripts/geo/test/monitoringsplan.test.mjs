/* ============================================================================
   POORT — HET MONITORINGSPLAN VAN §25 REGEL 800 BESTAAT EN IS REPRODUCEERBAAR
   ----------------------------------------------------------------------------
   Gemeten op 3 december 2026: een grep op "monitoringsplan" over de hele
   repository trof alleen de opdracht zelf, het bewijsveld van GEO-01 dat zegt
   dat het niet bestaat, twee opleverkopieen en twee reviewpassages. Het
   dichtstbijzijnde artefact — seo-meetplan-en-analytics.md in de
   opleverbundel — gaat over GTM, Clarity, de Meta-pixel en GSC-indexatie en
   noemt AI-zoekomgevingen in geen enkele regel.

   WAT DEZE POORT BEWAAKT, EN WAAROM JUIST DAT.
   Een plan is makkelijk te schrijven en daarna stil onwaar. Drie dingen
   worden hier daarom gemeten in plaats van gelezen:

     · DE VRAGEN BESTAAN ECHT. Elke vraag is letterlijk de vraag die een eigen
       pagina als direct antwoord stelt, en die pagina moet op INDEX staan en
       de vraag werkelijk dragen. Een vraag die nergens wordt beantwoord, meet
       de antwoordmachine en niet onze zichtbaarheid.
     · DE NIET-CONCLUSIES STAAN ER. FC §25 regel 798 verbiedt letterlijk
       onbewezen claims over AI-rankings te ontwikkelen. Een meting zonder een
       expliciete grens brengt precies zulke claims voort; de grens is daarom
       een EIS aan het plan en niet een hoffelijkheid.
     · HET PLAN BEVRAAGT NIETS BUITEN. Een runner die 84 verzoeken per ronde
       naar zeven externe partijen stuurt, is een belastingproef. Deze poort
       eist dat er in de runner geen netwerkaanroep staat.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { leesPlan, controleer, formulier, PLANPAD } from '../monitoringsplan.mjs';
import { zonderCommentaar } from '../../qa/statisch.mjs';

const WORTEL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const register = JSON.parse(readFileSync(join(WORTEL, 'data', 'seo', 'routes.json'), 'utf8'));

describe('het plan bestaat als artefact', () => {
  test('het planbestand staat op schijf en is geldige JSON', () => {
    assert.ok(
      existsSync(PLANPAD),
      'data/zichtbaarheid/monitoringsplan.json bestaat niet. FC paragraaf 25 regel 800 eist een\n'
      + 'reproduceerbaar monitoringsplan voor zichtbaarheid in zoekmachines EN AI-zoekomgevingen.'
    );
    assert.doesNotThrow(() => leesPlan(), 'het planbestand is geen geldige JSON');
  });

  test('het plan noemt de vier delen die het reproduceerbaar maken', () => {
    const { plan } = leesPlan();
    for (const [sleutel, waarom] of [
      ['vragen', 'welke vragen worden gesteld'],
      ['omgevingen', 'in welke zoekmachines en AI-zoekomgevingen wordt gekeken'],
      ['vastleggen', 'welke uitkomst per waarneming wordt vastgelegd'],
      ['vergelijkbaarheid', 'hoe een herhaalmeting met de vorige vergelijkbaar is'],
    ]) {
      assert.ok(Array.isArray(plan[sleutel]) && plan[sleutel].length > 0,
        `het plan zegt niet ${waarom} (sleutel \`${sleutel}\`)`);
    }
    assert.ok(plan.versie && plan.vastgesteld_op && plan.herhaalinterval_dagen,
      'het plan draagt geen versie, vaststellingsdatum of herhaalinterval; dan is een reeks niet te plaatsen');
  });

  test('AI-zoekomgevingen staan er werkelijk in en niet alleen zoekmachines', () => {
    /* Dit is de homoniemval waar het bestaande artefact in viel: een meetplan
       met het etiket GEO en met GTM, Clarity en GSC als inhoud. */
    const { plan } = leesPlan();
    const machines = plan.omgevingen.filter((o) => o.soort === 'antwoordmachine');
    assert.ok(
      machines.length >= 4,
      `het plan noemt ${machines.length} antwoordmachine(s). Een plan met alleen zoekmachines is het\n`
      + 'bestaande SEO-meetplan onder een andere naam, en dat is precies het gat.'
    );
    const metKoppeling = plan.omgevingen.filter((o) => o.waarneming === 'eigen koppeling');
    assert.ok(metKoppeling.length >= 1,
      'geen enkele omgeving heeft een eigen koppeling; dan is er geen herhaalbare bron van waarheid');
  });

  test('de rubriek met wat er NIET uit valt te concluderen is er, en zij noemt de ranglijst', () => {
    const { plan } = leesPlan();
    assert.ok(Array.isArray(plan.niet_concluderen) && plan.niet_concluderen.length >= 4,
      'het plan sluit minder dan vier conclusies uit; paragraaf 25 regel 798 verbiedt onbewezen claims over '
      + 'AI-rankings, en zonder deze rubriek brengt de meting die juist voort');
    const tekst = plan.niet_concluderen.join(' ').toLowerCase();
    for (const woord of ['ranglijst', 'steekproef', 'oorzaak']) {
      assert.ok(tekst.includes(woord),
        `de rubriek met niet-conclusies noemt "${woord}" niet. Dat is een van de drie manieren waarop uit deze\n`
        + 'meting een bewering wordt afgeleid die zij niet kan dragen.');
    }
  });
});

describe('de controle is een meting en geen belofte', () => {
  test('het plan is in orde tegen het echte routeregister en de echte bestanden', () => {
    const fouten = controleer(leesPlan(), register);
    assert.deepEqual(
      fouten, [],
      `de controle van het monitoringsplan geeft ${fouten.length} bevinding(en):\n  ${fouten.join('\n  ')}`
    );
  });

  test('elke vraag staat LETTERLIJK op haar eigen gepubliceerde pagina', () => {
    /* Niet via controleer() maar langs een eigen weg, zodat een fout in de
       controle niet door de toets wordt herhaald. */
    const { plan } = leesPlan();
    const indexRoutes = new Set(register.routes.filter((r) => r.staat === 'INDEX').map((r) => r.route));
    const stuk = [];
    for (const v of plan.vragen) {
      if (!indexRoutes.has(v.route)) { stuk.push(`${v.id}: /${v.route} staat niet op INDEX`); continue; }
      const pad = join(WORTEL, v.route === '' ? 'index.html' : `${v.route}.html`);
      if (!existsSync(pad)) { stuk.push(`${v.id}: geen bestand voor /${v.route}`); continue; }
      const vlak = readFileSync(pad, 'utf8')
        .replace(/&rsquo;|&#8217;/g, '’')
        .replace(/&amp;/g, '&')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ');
      if (!vlak.includes(v.anker.replace(/\s+/g, ' '))) stuk.push(`${v.id}: het anker staat niet op /${v.route}`);
    }
    assert.deepEqual(stuk, [], `${stuk.length} vraag/vragen zijn niet op hun pagina te vinden:\n  ${stuk.join('\n  ')}`);
  });

  test('een vraag met een verzonnen route valt WEL om', () => {
    /* Zonder deze regel bewijst de groene controle hierboven niets: een
       controle die nooit rood kan worden, meet niets. */
    const { plan, afdruk } = leesPlan();
    const kapot = { plan: { ...plan, vragen: [...plan.vragen, { id: 'VXX', route: 'bestaat-niet', anker: 'x' }] }, afdruk };
    const fouten = controleer(kapot, register);
    assert.ok(fouten.some((f) => f.includes('VXX')), 'een vraag met een niet-bestaande route levert geen bevinding op');
  });

  test('een vraag waarvan het anker NIET op de pagina staat, valt om', () => {
    const { plan, afdruk } = leesPlan();
    const kapot = {
      plan: { ...plan, vragen: [{ ...plan.vragen[0], anker: 'Deze kop staat op geen enkele pagina van deze site' }] },
      afdruk,
    };
    const fouten = controleer(kapot, register);
    assert.ok(fouten.some((f) => f.includes('anker')), 'een anker dat niet op de pagina staat, levert geen bevinding op');
  });

  test('alle twaalf vragen hebben een eigen id en geen dubbele', () => {
    const { plan } = leesPlan();
    const ids = plan.vragen.map((v) => v.id);
    assert.equal(new Set(ids).size, ids.length, `er zitten dubbele vraag-id's in het plan: ${ids.join(', ')}`);
    assert.ok(ids.length >= 10, `het plan draagt ${ids.length} vragen; te weinig om een laag te dekken`);
  });

  test('de vragen dekken meer dan één laag van de site', () => {
    /* Twaalf kennisartikelen meten alleen de kennislaag. De lagen die §25
       aanwijst zijn breder: oplossing, sector, toepassing en regio horen
       erbij. */
    const { plan } = leesPlan();
    const lagen = new Set(plan.vragen.map((v) => v.laag));
    assert.ok(lagen.size >= 4,
      `de vragen dekken ${lagen.size} laag/lagen (${[...lagen].join(', ')}); verwacht ten minste vier`);
  });
});

describe('de afdruk maakt een herhaalmeting vergelijkbaar', () => {
  test('de afdruk is stabiel bij herhaald lezen', () => {
    assert.equal(leesPlan().afdruk, leesPlan().afdruk, 'twee lezingen van hetzelfde bestand geven een andere afdruk');
  });

  test('de afdruk VERANDERT zodra er een byte in het plan verandert', () => {
    /* Zonder dit bewijst de afdruk niets: een constante zou ook stabiel zijn.
       NIET door het plan te wijzigen en terug te schrijven — een toets die in
       de werkboom schrijft terwijl er negen andere sessies in staan, is erger
       dan geen toets. De hash wordt hier op dezelfde manier opnieuw berekend
       als de module het doet, over een byte meer. */
    const ruw = readFileSync(PLANPAD, 'utf8');
    const eerste = leesPlan().afdruk;
    const eigen = createHash('sha256').update(ruw).digest('hex').slice(0, 16);
    assert.equal(eerste, eigen, 'de afdruk van de module is niet de SHA-256 over de ruwe bytes van het plan');
    const tweede = createHash('sha256').update(`${ruw} `).digest('hex').slice(0, 16);
    assert.notEqual(eerste, tweede, 'een extra byte in het plan geeft dezelfde afdruk; dan bewaakt de afdruk niets');
  });

  test('het meetformulier draagt de afdruk en de versie in zijn kop', () => {
    const gelezen = leesPlan();
    const f = formulier(gelezen);
    assert.ok(f.includes(gelezen.afdruk), 'het meetformulier noemt de afdruk niet; dan is een reeks niet te sluiten');
    assert.ok(f.includes(`versie ${gelezen.plan.versie}`), 'het meetformulier noemt de planversie niet');
  });

  test('het formulier heeft één rij per vraag per omgeving, met alle velden', () => {
    const gelezen = leesPlan();
    const regels = formulier(gelezen).split('\n').filter((r) => !r.startsWith('#'));
    const kop = regels[0].split('\t');
    assert.deepEqual(kop, gelezen.plan.vastleggen.map((v) => v.veld),
      'de kop van het formulier is niet de veldenlijst uit het plan');
    const verwacht = gelezen.plan.vragen.length * gelezen.plan.omgevingen.length;
    assert.equal(regels.length - 1, verwacht,
      `het formulier heeft ${regels.length - 1} rijen, verwacht ${verwacht} (${gelezen.plan.vragen.length} vragen x ${gelezen.plan.omgevingen.length} omgevingen)`);
    for (const r of regels.slice(1)) {
      assert.equal(r.split('\t').length, kop.length, `een rij heeft niet ${kop.length} velden: ${r.slice(0, 60)}`);
    }
  });

  test('de vraag staat LETTERLIJK in het formulier en niet geparafraseerd', () => {
    const gelezen = leesPlan();
    const f = formulier(gelezen);
    for (const v of gelezen.plan.vragen) {
      assert.ok(f.includes(v.anker), `het formulier draagt de letterlijke vraag van ${v.id} niet`);
    }
  });
});

describe('de runner bevraagt niets buiten deze repository', () => {
  const code = zonderCommentaar(readFileSync(join(WORTEL, 'scripts', 'geo', 'monitoringsplan.mjs'), 'utf8'));

  test('er staat geen netwerkaanroep in', () => {
    /* 84 waarnemingen per ronde over zeven partijen is een belastingproef, en
       geautomatiseerd bevragen staat in hun voorwaarden niet toe. Het plan
       zegt dat; hier wordt het afgedwongen. */
    for (const patroon of [/\bfetch\s*\(/, /node:https?/, /\baxios\b/, /XMLHttpRequest/, /node:net\b/]) {
      assert.equal(patroon.test(code), false,
        `scripts/geo/monitoringsplan.mjs bevat ${patroon} — de runner hoort geen enkele externe omgeving te bevragen`);
    }
  });

  test('en hij schrijft niets in de werkboom', () => {
    /* Het formulier gaat naar stdout. Een runner die bij elke controle een
       bestand wegschrijft, maakt de poort afhankelijk van schrijfrechten en
       levert ruis op in een werkboom waar negen andere sessies in staan. */
    for (const patroon of [/writeFileSync/, /createWriteStream/, /mkdirSync/]) {
      assert.equal(patroon.test(code), false,
        `scripts/geo/monitoringsplan.mjs bevat ${patroon} — de controle hoort alleen te lezen`);
    }
  });
});
