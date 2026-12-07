/* ============================================================================
   TOETSEN — DE INTERNE LINKS VAN §24 VOLGEN EEN GEMETEN RELATIE
   ----------------------------------------------------------------------------
   Controle 7 van §24 ('Interne links') hield op 5 december 2026 zes van de acht
   goedgekeurde pagina's tegen. De ondergrens was niet het probleem: zij staat op
   `INTERNE_LINKS.ondergrens` = de laagste waarde van de 397 gegenereerde
   pagina's, en zij is in deze ronde niet aangeraakt. Het probleem was dat drie
   GEMETEN relaties de linkbouwer niet bereikten:

     1 · `data/wetgeving/verplichtingen.json` draagt per verplichting
         `relevante_oplossingen` in exact de `PRODUCTSLEUTELS` van
         scripts/seo/classificeer.mjs, en `verplichtingen()` zette
         `product: []` als vaste waarde. Regel 2 van `interneLinksVoor()` kiest
         juist op dat veld.
     2 · `OPLOSSINGSROUTE_PER_PRODUCT` noemde `peakshaving` en `flexibiliteit`
         niet, terwijl `kennis/peak-shaving` en
         `kennis/energiehandel-en-flexibiliteit` beide als INDEX in
         data/seo/routes.json staan. De tabel zegt zelf "alleen sleutels
         waarvoor zo'n route bestaat"; die twee hielden zich niet aan hun eigen
         regel.
     3 · er was geen regel voor de route WAARONDER een pagina hangt, dus vond
         /subsidies/flex-e geen link naar /subsidies.

   WAT DEZE TOETSEN MET OPZET NIET DOEN: EEN AANTAL VASTPINNEN. Geen enkele
   assertie hieronder noemt een getal links, een getal pagina's of een url als
   verwachte uitkomst. Een toets die 'zeven van de elf' vastlegt, wordt rood door
   juist de reparatie die hij moest bewaken — een familie erbij hoort die
   getallen te veranderen. Wat hier staat zijn REGELS: bestaat er een route voor
   deze sleutel, dan hoort de tabel hem te kennen; draagt het register een
   relatie, dan hoort de kandidaat hem te dragen; hangt een route onder een
   INDEX-route, dan hoort er een link naar te staan.

   DE ONDERGRENS ZELF STAAT OOK IN EEN TOETS, en dat is de §5-grendel: zij
   verbiedt een gunstiger uitkomst door het acceptatiecriterium te verzetten.
   Zakt `ondergrens` onder de gemeten laagste waarde van de ijkpopulatie, dan is
   deze toets rood — ook al zouden er dan meer pagina's 'publicatiegereed' heten.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { WORTEL, verplichtingen, maatregelenVan } from '../entiteiten.mjs';
import { alleKandidaten } from '../kandidaten.mjs';
import {
  OPLOSSINGSROUTE_PER_PRODUCT, INTERNE_LINKS, interneLinksVoor, indexRoutes, indexRijen,
} from '../publicatiegereed.mjs';
import { PRODUCTSLEUTELS } from '../../classificeer.mjs';

const KANDIDATEN = alleKandidaten();

/* De slug zonder streepjes, zodat 'kennis/peak-shaving' de productsleutel
   'peakshaving' bevat. Zonder die normalisatie vindt een letterlijke
   `includes()` juist de twee gevallen niet die hier gemeten moesten worden. */
const platteSlug = (route) => String(route).replace(/[^a-z0-9]/gi, '').toLowerCase();

/* De soorten routes waaruit regel 2 en regel 3 van `interneLinksVoor()` kiezen. */
const ONDERWERPSOORTEN = new Set(['oplossing', 'kennis', 'toepassing']);

/* ========================================================================== */

test('bestaat er een INDEX-route voor een productsleutel, dan kent de oplossingstabel hem', () => {
  /* DE REGEL VAN DE TABEL ZELF, MACHINAAL. Zij staat er als commentaar
     ("Alleen sleutels waarvoor zo'n route bestaat") en werd niet nagekomen:
     peakshaving en flexibiliteit ontbraken terwijl hun kennispagina bestaat.

     ÉÉNRICHTING, EN DAT IS EEN GEMETEN KEUZE. Een sleutel MAG in de tabel staan
     zonder dat een slug zijn naam bevat: `collectief` wijst naar `energy-hubs`
     en dat is een inhoudelijke keuze, geen woordtreffer. De omgekeerde richting
     is wel verplicht, want daar gaat een bestaande verwante pagina verloren. */
  const rijen = indexRijen().filter((r) => ONDERWERPSOORTEN.has(r.subsoort));
  for (const p of PRODUCTSLEUTELS) {
    const treffers = rijen.filter((r) => platteSlug(r.route).includes(p));
    if (!treffers.length) continue;
    assert.ok(
      Object.prototype.hasOwnProperty.call(OPLOSSINGSROUTE_PER_PRODUCT, p),
      `de productsleutel '${p}' heeft een INDEX-route (${treffers.map((r) => r.route).join(', ')}) `
      + 'maar geen post in OPLOSSINGSROUTE_PER_PRODUCT'
    );
  }
});

test('elke post in de oplossingstabel wijst naar een route die als INDEX bestaat', () => {
  const index = indexRoutes();
  for (const [p, route] of Object.entries(OPLOSSINGSROUTE_PER_PRODUCT)) {
    assert.ok(index.has(`/${route}`), `${p} → /${route} is geen INDEX-route`);
  }
});

/* ========================================================================== */

test('het product van een verplichting is wat het register als maatregel noemt', () => {
  /* DE RELATIE KOMT UIT HET BESTAND EN NIET UIT DEZE TOETS. De verwachting
     wordt per verplichting uit data/wetgeving/verplichtingen.json gelezen, dus
     een nieuwe verplichting met andere maatregelen hoeft hier niet te worden
     bijgeschreven. Zonder de reparatie is `product` een lege lijst en is deze
     toets rood voor elke verplichting die een maatregel noemt. */
  const reg = JSON.parse(readFileSync(join(WORTEL, 'data', 'wetgeving', 'verplichtingen.json'), 'utf8'));
  const perSleutel = new Map((reg.verplichtingen || []).map((v) => [v.sleutel, v]));
  const gemeten = verplichtingen();
  assert.ok(gemeten.length > 0, 'er zijn geen verplichtingen; dan toetst dit niets');

  let metMaatregel = 0;
  for (const e of gemeten) {
    const v = perSleutel.get(e.sleutel);
    assert.ok(v, `${e.sleutel} hoort bij geen rij in het register`);
    const verwacht = maatregelenVan(v).product;
    assert.deepEqual([...e.product].sort(), [...verwacht].sort(),
      `${e.sleutel}: product ${JSON.stringify(e.product)} ≠ register ${JSON.stringify(verwacht)}`);
    if (verwacht.length) metMaatregel += 1;
  }
  assert.ok(metMaatregel > 0,
    'geen enkele verplichting draagt een maatregel; dan meet deze toets de reparatie niet');
});

test('een maatregel die geen productsleutel is, gaat eruit en niet stil mee', () => {
  /* DRIETALLIG GEDACHT: toegestaan, afgekeurd, en de reden waarom. Een onbekende
     waarde zou via de kandidaat in OPLOSSINGSROUTE_PER_PRODUCT worden opgezocht,
     daar niets vinden en geen link opleveren — een stille nul. */
  const uit = maatregelenVan({ relevante_oplossingen: ['zon', 'bestaatniet', 'ems'] });
  assert.deepEqual(uit.product, ['zon', 'ems']);
  assert.deepEqual(uit.onbekend, ['bestaatniet']);
  /* En een verplichting zonder het veld levert twee lege lijsten en geen fout. */
  assert.deepEqual(maatregelenVan({}), { product: [], onbekend: [] });
});

test('geen enkele verplichting in het register noemt een maatregel buiten het vocabulaire', () => {
  /* Dit is de meting waarop de reparatie rust: `relevante_oplossingen` gebruikt
     EXACT de PRODUCTSLEUTELS van de classificatie. Zou dat niet meer waar zijn,
     dan is de koppeling een aanname geworden en hoort iemand dat te zien. */
  const reg = JSON.parse(readFileSync(join(WORTEL, 'data', 'wetgeving', 'verplichtingen.json'), 'utf8'));
  for (const v of reg.verplichtingen || []) {
    assert.deepEqual(maatregelenVan(v).onbekend, [],
      `${v.sleutel} noemt een maatregel die geen productsleutel is`);
  }
});

/* ========================================================================== */

test('hangt een route onder een INDEX-route, dan staat die ouder bij de links', () => {
  /* REGEL 1b. Over ALLE kandidaten en niet over één url: welke families een
     bestaande ouder hebben, hoort uit het routeregister te volgen en niet uit
     een lijst in deze toets. Zonder de regel is dit rood voor elke kandidaat
     waarvan de ouder bestaat. */
  const index = indexRoutes();
  let metOuder = 0;
  for (const k of KANDIDATEN) {
    const ouder = String(k.route).split('/').slice(0, -1).join('/');
    if (!ouder || !index.has(`/${ouder}`)) continue;
    metOuder += 1;
    const routes = interneLinksVoor(k).map((l) => l.route);
    assert.ok(routes.includes(ouder),
      `${k.url} hangt onder /${ouder}, een INDEX-route, maar linkt er niet naar`);
  }
  assert.ok(metOuder > 0,
    'geen enkele kandidaat heeft een ouder die een INDEX-route is; dan meet deze toets niets');
});

test('elke interne link is een INDEX-route, en nooit de pagina zelf', () => {
  const index = indexRoutes();
  for (const k of KANDIDATEN) {
    const links = interneLinksVoor(k);
    const gezien = new Set();
    for (const l of links) {
      assert.ok(index.has(l.url), `${k.url} linkt naar ${l.url}, geen INDEX-route`);
      assert.notEqual(l.url, `/${k.route}`, `${k.url} linkt naar zichzelf`);
      assert.equal(gezien.has(l.url), false, `${k.url} linkt twee keer naar ${l.url}`);
      gezien.add(l.url);
      assert.ok(l.waarom && l.tekst, `${k.url} → ${l.url} draagt geen reden of geen tekst`);
    }
  }
});

test('de ondergrens van controle 7 is niet verlaagd om pagina\'s te laten passeren', () => {
  /* DE §5-GRENDEL. Deze ronde bracht controle 7 van 2 naar 7 geslaagde
     bestanden; dat mag alleen doordat er links BIJ zijn gekomen en niet doordat
     de eis omlaag ging. `ondergrens` hoort gelijk te zijn aan de gemeten
     laagste waarde van de ijkpopulatie, en die populatie zijn de GEGENEREERDE
     pagina's — de 34 handgeschreven pagina's staan er met een gemeten reden
     niet in (hun navigatie staat buiten <main>). */
  assert.equal(INTERNE_LINKS.ondergrens, INTERNE_LINKS.gegenereerd_laagste);
  assert.ok(INTERNE_LINKS.ondergrens >= 1, 'een ondergrens van nul is geen eis');
  assert.ok(INTERNE_LINKS.gegenereerd_laagste <= INTERNE_LINKS.gegenereerd_mediaan);
  assert.ok(INTERNE_LINKS.gegenereerd_mediaan <= INTERNE_LINKS.gegenereerd_hoogste);
});
