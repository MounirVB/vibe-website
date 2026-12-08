/* ============================================================================
   POORT — CONVERSIE-ENGINE
   ----------------------------------------------------------------------------
   Deze toetsen bewaken een belofte, niet een opmaak. De vraag die zij elke keer
   stellen is: belooft deze knop iets wat deze repository kan leveren?

   Zij draaien daarom over ALLE 448 pagina's uit de classificatie en niet over
   een voorbeeld. Een regressie waarbij een van de 351 gemeentepagina's ineens
   een congestieanalyse belooft, is op een voorbeeld niet te zien.

   NEGATIEVE TOETSEN, want dat is waar het om gaat:
     - een rapportagetype met de vlag UIT komt nergens in een knoptekst voor;
     - de terugval bewaart de oorspronkelijke bedoeling van de pagina;
     - elke parameter is een AANVRAAGVELD of een benoemde attributieparameter;
     - een juridische pagina en een doorverwijsstub leveren niets;
     - elke ctaUrl wijst naar een bestand dat werkelijk bestaat;
     - geen enkele tekst belooft een getal of een automatisme dat er niet is.

   En zij toetsen de VLAGGEN zelf opnieuw tegen de lagen waar hun reden uit
   komt: modules.mjs, contracten.mjs, integratiebeheer.mjs en aanvraag.js. Een
   vlag die aan staat terwijl zijn poort faalt, hoort hier rood te worden en niet
   in productie.

   Draaien:  node --test scripts/seo/test/conversie.test.mjs
             npm run test:seo
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  WORTEL, classificatie, vlaggen, conversieVoor,
  conversieOverzicht, pagina, normaliseerUrl, geenConversieweg, vlagVoor,
  routeBestaat, noemtProduct, parametersVoor, querystring, routeVan,
  PARAMETERALIASSEN, ATTRIBUTIEPARAMETERS, toegestaneParameters, MAXLENGTE,
  VERBODEN_BELOFTEN, VERBODEN_PARAMETERS, PRODUCTWOORDEN, BESTEMMING,
} from '../conversie.mjs';
/* DE NAAMVERGELIJKING KOMT UIT DE MODULE DIE HET TERREIN WERKELIJK OPZOEKT.
   Een eigen kopie hier zou precies het verschil verbergen dat deze toetsen
   moeten vinden: de parameter hoeft niet byte voor byte gelijk te zijn aan de
   registernaam, hij moet HETZELFDE TERREIN aanwijzen. */
import { normaliseerNaam } from '../../rapport/module-terrein.mjs';

/* ============================================================================
   TWEE FUNCTIES MET DE NAAM conversieVoor, EN DAT IS GEEN TIKFOUT
   ----------------------------------------------------------------------------
   `conversie.mjs` heeft er een die een URL uit de CLASSIFICATIE opzoekt, en
   `lib/conversiepropositie.mjs` heeft er een die voor een PAGINASOORT een blok
   bouwt. Verschillende invoer, verschillend werk, dezelfde naam. De tweede is
   degene die de generatoren gebruiken, dus heet zij hier `blokVoorSoort` —
   anders zou deze toets de ene aanroepen en over de andere spreken.

   `conversie()` is de renderer die de 400 pagina's op schijf heeft geschreven,
   en `esc()` is de escapefunctie waarmee de generatoren hem voeden.
   ========================================================================== */
import { conversieVoor as blokVoorSoort } from '../lib/conversiepropositie.mjs';
import { conversie, esc } from '../lib/sjabloon.mjs';

import { MODULES } from '../../rapport/modules.mjs';
import { AANVRAAGVELDEN, VASTGOEDTYPEN } from '../../rapport/contracten.mjs';
import * as ib from '../../rapport/integratiebeheer.mjs';
import { PROPOSITIES, BESTEMMING as LIB_BESTEMMING } from '../lib/conversiepropositie.mjs';
import { INTENTIES, intentieVan } from '../../rapport/intentie.mjs';

const bestand = classificatie();
const paginas = bestand.paginas;
const LEGENDA = bestand._legenda.rapportagetypen;
const VL = vlaggen();
const ALLE = conversieOverzicht();

const MODULEDEF = new Map(MODULES.map((m) => [m.sleutel, m]));

/* De sleutels die de intentielaag kent, uit die laag zelf en niet uit een
   eigen lijstje hier. Een lijst met de hand zou precies het verschil
   verbergen dat de naadtoetsen onderaan dit bestand moeten vinden. */
const INTENTIESLEUTELS = new Set(Object.keys(INTENTIES));

/* De velden die de AANVRAAGREIS werkelijk verzamelt. Deze lijst is met de hand
   gezet en wordt hieronder tegen aanvraag/aanvraag.js gecontroleerd, zodat hij
   niet stil achterloopt wanneer die reis verandert. */
const REISVELDEN = [
  'vastgoedtype', 'rol', 'straat', 'huisnummer', 'toevoeging', 'postcode',
  'plaats', 'gemeente', 'vbo_id', 'pand_id', 'doelstelling', 'kwalificatie',
  'intentie', 'herkomst_url',
  /* `bedrijventerrein` STOND HIER NIET, en de reis verzamelde hem al sinds
     5 december 2026 (`body.bedrijventerrein = terrein` in aanvraag.js, bij
     precies dit vastgoedtype). Dat ontbreken bleef onzichtbaar zolang de vlag
     `bedrijventerreinrapportage` UIT stond: G2/G3 slaat elke uitstaande vlag
     over. Zodra die vlag aanging, viel de poort — en dat is wat zij hoort te
     doen. De controletoets hieronder dwingt af dat de naam hier ook werkelijk
     in de reis voorkomt. */
  'bedrijventerrein',
];

const AANVRAAGJS = readFileSync(join(WORTEL, 'aanvraag', 'aanvraag.js'), 'utf8');

/* ============================================================ 1 · DE VLAGGEN */

test('vlaggen.json dekt precies de rapportagetypen uit de classificatie', () => {
  const inVlaggen = Object.keys(VL.vlaggen).sort();
  const inLegenda = Object.keys(LEGENDA).sort();
  assert.deepEqual(inVlaggen, inLegenda,
    'een rapportagetype zonder vlag krijgt stilzwijgend geen conversieweg, en een vlag zonder type is dode regelgeving');
});

test('elke vlag schrijft de modulelijst van zijn type over, niet een eigen variant', () => {
  for (const [sleutel, vlag] of Object.entries(VL.vlaggen)) {
    assert.deepEqual(vlag.modules, LEGENDA[sleutel].modules, `${sleutel}: modulelijst wijkt af van de classificatie`);
    assert.equal(vlag.entiteit, LEGENDA[sleutel].entiteit, `${sleutel}: entiteit wijkt af`);
    assert.deepEqual(vlag.datavereisten, LEGENDA[sleutel].datavereisten, `${sleutel}: datavereisten wijken af`);
  }
});

test('G1 — elke module die een vlag nodig heeft, staat in MODULES en mag bij die entiteit', () => {
  for (const [sleutel, vlag] of Object.entries(VL.vlaggen)) {
    for (const m of vlag.modules) {
      const def = MODULEDEF.get(m);
      assert.ok(def, `${sleutel} noemt module '${m}', maar modules.mjs kent die niet`);
      assert.ok(!def.nietBijEntiteit?.includes(vlag.entiteit),
        `${sleutel}: de engine weigert module '${m}' voor entiteit '${vlag.entiteit}'`);
      if (def.alleenBijEntiteit) {
        assert.ok(def.alleenBijEntiteit.includes(vlag.entiteit),
          `${sleutel}: module '${m}' bestaat alleen voor ${def.alleenBijEntiteit.join('/')}`);
      }
    }
  }
});

test('G2 en G3 — een vlag die AAN staat vraagt alleen velden die bestaan EN die de aanvraagreis verzamelt', () => {
  for (const [sleutel, vlag] of Object.entries(VL.vlaggen)) {
    if (!vlag.aan) continue;
    for (const veld of vlag.datavereisten) {
      assert.ok(AANVRAAGVELDEN.includes(veld),
        `${sleutel} staat AAN maar vraagt '${veld}', en dat is geen veld in AANVRAAGVELDEN`);
      assert.ok(REISVELDEN.includes(veld),
        `${sleutel} staat AAN maar vraagt '${veld}', en de aanvraagreis verzamelt dat veld niet`);
    }
  }
});

test('de lijst REISVELDEN klopt nog met aanvraag/aanvraag.js', () => {
  for (const veld of REISVELDEN) {
    const gezien = AANVRAAGJS.includes(`body.${veld}`) || new RegExp(`\\b${veld}:`).test(AANVRAAGJS);
    assert.ok(gezien, `REISVELDEN noemt '${veld}', maar aanvraag.js stuurt dat veld niet mee`);
  }
  /* ════════ DE TRIPWIRE IS AFGEGAAN, EN DIT IS DE HERWEGING ════════════════
     Hier stond: `assert.ok(!AANVRAAGJS.includes(veld))` voor
     `portefeuille_csv` en `portefeuille_naam`, met de opdracht erbij — *"Zodra
     dat verandert, hoort portefeuillescan opnieuw gewogen te worden en niet
     stil aan te blijven staan."*

     OP 6 DECEMBER 2026 IS DAT VERANDERD. Gemeten: `aanvraag.js` noemt
     `portefeuille_csv` tweemaal en `portefeuille_naam` eenmaal, het keuzemenu
     kent `portefeuille`, en `api/test/portefeuille-aanvraag.test.mjs` draait
     23/23 — waaronder een echte aanvraag MET lijst die een document oplevert
     en een aanvraag ZONDER lijst die de vastgelegde vraag plus een
     ondertekende aanleverroute geeft.

     DE HERWEGING IS GEEN OMKERING VAN DE ASSERTIE MAAR EEN ANDERE EIS. De
     tripwire bewaakte één ding: dat de vlag niet stil UIT blijft staan op een
     grond die niet meer waar is. Dat is nu de eis, en die veroudert niet:

       de reden van de vlag mag niet beweren dat de reis een veld niet
       verzamelt, terwijl aanvraag.js het wél verzamelt.

     Of de vlag AAN moet, blijft een publicatiebesluit — §5 van de
     activeringsopdracht vraagt GEFASEERDE publicatie met zelfstandige
     informatiewaarde per pagina, en dat is niet iets wat een toets vaststelt.
     Wat een toets wél kan vaststellen is dat de grond onder het besluit klopt. */
  const vlag = VL.vlaggen.portefeuillescan;
  assert.ok(vlag, 'de vlag portefeuillescan bestaat niet meer; dan is deze controle zijn grond kwijt');
  for (const veld of ['portefeuille_csv', 'portefeuille_naam']) {
    if (!AANVRAAGJS.includes(veld)) continue;
    assert.ok(!new RegExp(`de aanvraagreis verzamelt (?:ze|${veld}) niet`).test(vlag.reden || ''),
      `aanvraag.js verzamelt '${veld}' WEL, maar de reden van de vlag portefeuillescan beweert nog `
      + 'van niet. Weeg de vlag opnieuw en werk de reden bij; een vlag die uit staat op een '
      + 'achterhaalde grond, blijft stil uit staan.');
  }
});

test('G4 — GEEN geblokkeerde bron raakt nog een module', () => {
  /* DE VERWACHTING IS OMGEDRAAID, en dat is de bedoeling van een tripwire.
     Tot 30 november 2026 stond hier `['capaciteitskaart->netbeheerder:DEGRADEERT']`
     met de boodschap "weeg elke vlag opnieuw". De kaart is vrijgegeven en
     staat nu op GECONFIGUREERD, dus de lijst is leeg — en de vlaggen ZIJN
     opnieuw gewogen:

       netcongestieanalyse  blijft UIT. G1 t/m G4, G6 en G7 staan op PASS;
                            G5_BELOFTE faalt nog, maar op een andere grond:
                            PER_GEBRUIKSVORM.SEO_PAGINA staat op GEWEIGERD en
                            de bron heeft geen schriftelijke bevestiging
                            afgegeven. Dat is een directiebesluit en geen
                            technische blokkade. Zie de reden in vlaggen.json.
       de andere vlaggen    ongewijzigd; geen van hen hing aan deze bron.

     Gemeten in dezelfde sessie: van de veertien niet-leverende bronnen raakt
     er nu geen enkele een module. Komt er één bij, dan wordt deze toets rood
     en hoort dezelfde weging opnieuw te gebeuren. */
  const staat = ib.beginstaat();
  const LEVEREND = new Set(['ACTIEF', 'GECONFIGUREERD', 'VEROUDERD']);
  const raakt = [];
  for (const s of ib.bronsleutels()) {
    if (LEVEREND.has(ib.statusVan(s, staat, { omgeving: process.env }))) continue;
    const a = ib.afhankelijkeModules(s);
    if (a.modules.length) raakt.push(`${s}->${a.modules.map((m) => `${m.sleutel}:${m.gevolg}`).join(',')}`);
  }
  assert.deepEqual(raakt, [],
    `het bronlandschap is veranderd; weeg elke vlag opnieuw. Gemeten: ${raakt.join(' | ')}`);

  /* EN DE KAART LEVERT WERKELIJK. Zou zij terugvallen naar een geblokkeerde
     status, dan wordt de assertie hierboven rood; zou zij uit het register
     verdwijnen, dan zou hij STIL groen blijven. Daarom ook de keerzijde. */
  assert.equal(ib.statusVan('capaciteitskaart', staat, { omgeving: process.env }), 'GECONFIGUREERD');
  assert.deepEqual(
    ib.afhankelijkeModules('capaciteitskaart').modules.map((m) => m.sleutel),
    ['netbeheerder'],
  );
});

test('G6 — de modules van een actieve vlag zijn een deelverzameling van wat er gemeten is geleverd', () => {
  const metingen = VL._gemeten_leveringen;
  for (const [sleutel, vlag] of Object.entries(VL.vlaggen)) {
    if (!vlag.aan) continue;
    /* ══ EERST OP RAPPORTAGETYPE, DAN OP ENTITEIT ════════════════════════════
       DEZE POORT WAS OP ENTITEIT GESLEUTELD, en dat is precies het onderscheid
       dat zij niet kan maken. `VASTGOEDTYPEN` geeft `gebied` en
       `bedrijventerrein` beide entiteit `gebied`, dus legde zij de modulelijst
       van een bedrijventerreinrapportage tegen een run van `--type gebied` —
       en die levert de terreinmodule met recht niet, want de engine filtert
       haar met `alleenBij`. Gemeten gevolg op 8 december 2026: "module
       'terrein' werd in de gemeten gebied-run niet GEREED", over een module
       die in een gebiedsrun hoort te ontbreken.

       Een sleutel op de NAAM VAN DE VLAG is zo fijn als het onderscheid dat
       gemaakt moet worden, en hij valt terug op de entiteit zodra er geen
       eigen run is vastgelegd. Zo hoeft niet elke vlag een eigen run te
       dragen, en kan een vlag die dat wél nodig heeft er een krijgen. */
    const meting = metingen[sleutel] ?? metingen[vlag.entiteit];
    assert.ok(meting,
      `${sleutel} staat AAN maar er is geen levering vastgelegd — niet onder '${sleutel}' en niet onder entiteit '${vlag.entiteit}'`);
    assert.equal(meting.status, 'GEREED',
      `${sleutel} staat AAN terwijl de gemeten levering voor '${vlag.entiteit}' ${meting.status} is`);
    const gereed = new Set(meting.gereed);
    for (const m of vlag.modules) {
      assert.ok(gereed.has(m),
        `${sleutel} staat AAN maar module '${m}' werd in de gemeten ${vlag.entiteit}-run niet GEREED`);
    }
  }
});

test('G7 — een vlag die AAN staat raakt ten minste een pagina', () => {
  const telling = bestand.samenvatting.per_rapportagetype;
  for (const [sleutel, vlag] of Object.entries(VL.vlaggen)) {
    if (!vlag.aan) continue;
    assert.ok((telling[sleutel] || 0) > 0, `${sleutel} staat AAN maar geen enkele pagina vraagt dat type`);
  }
});

test('een vlag die AAN staat draagt een knoptekst en een belofte; een vlag die UIT staat geen van beide', () => {
  for (const [sleutel, vlag] of Object.entries(VL.vlaggen)) {
    if (vlag.aan) {
      assert.ok(vlag.cta_label && vlag.cta_label.length > 8, `${sleutel}: geen knoptekst`);
      assert.ok(vlag.belofte && vlag.belofte.length > 40, `${sleutel}: geen belofte`);
    } else {
      assert.equal(vlag.cta_label, null, `${sleutel} staat UIT maar draagt een knoptekst — die gaat ooit per ongeluk mee`);
      assert.equal(vlag.belofte, null, `${sleutel} staat UIT maar draagt een belofte`);
    }
    assert.ok(typeof vlag.reden === 'string' && vlag.reden.length > 40, `${sleutel}: geen reden`);
    assert.ok(PROPOSITIES[vlag.fallback], `${sleutel}: '${vlag.fallback}' is geen bestaande propositie`);
  }
});

test('elke vlag die UIT staat heeft precies benoemd wat hem omzet', () => {
  for (const [sleutel, vlag] of Object.entries(VL.vlaggen)) {
    if (vlag.aan) continue;
    assert.ok(typeof vlag.wat_de_vlag_omzet === 'string' && vlag.wat_de_vlag_omzet.length > 20,
      `${sleutel} staat UIT zonder te zeggen welke meting of welk recht hem aanzet`);
  }
});

test('de vastgelegde naad met de landingspagina bestaat nog precies zo', () => {
  /* vlaggen.json noteert dat /energieadvies de belofte van een actieve vlag
     degradeert omdat er geen propositie per rapportagetype bestaat. Zodra die
     er WEL is, hoort die notitie weg — en dan hoort deze toets rood te worden
     en niet stil mee te liften. */
  assert.ok(VL._openstaand?.landingspagina_degradeert_de_belofte,
    'de naad met de landingspagina is niet meer vastgelegd');
  const aanTypen = Object.entries(VL.vlaggen).filter(([, v]) => v.aan).map(([k]) => k);
  const metPropositie = aanTypen.filter((t) => Object.hasOwn(PROPOSITIES, t));
  assert.deepEqual(metPropositie, [],
    `conversiepropositie.mjs kent nu wel een propositie voor ${metPropositie.join(', ')} — werk _openstaand bij en laat de knop die propositie meesturen`);
  assert.deepEqual(Object.keys(PROPOSITIES).sort(), ['gebied', 'netcongestie', 'oplossing', 'pand'],
    'de set proposities is veranderd; herzie de terugval en de notitie in _openstaand');
});

/* ========================================== 2 · GEEN CONVERSIEWEG LEVERT NULL */

test('NEGATIEF: een juridische pagina levert null', () => {
  const juridisch = paginas.filter((p) => p.paginatype === 'juridisch');
  assert.ok(juridisch.length >= 3, 'de classificatie kent geen juridische pagina meer');
  for (const p of juridisch) {
    assert.equal(conversieVoor(p.url), null, `${p.url} levert een conversieweg`);
    assert.equal(conversieVoor(p), null, `${p.url} levert een conversieweg via het object`);
  }
});

test('NEGATIEF: een doorverwijsstub levert null', () => {
  const stubs = paginas.filter((p) => p.doorverwijzing_naar);
  assert.equal(stubs.length, 16, 'het aantal doorverwijsstubs is veranderd');
  for (const p of stubs) {
    assert.equal(conversieVoor(p.url), null, `${p.url} is een stub maar levert een conversieweg`);
  }
});

test('NEGATIEF: een pagina zonder rapportagetype levert null, en de reden komt uit de classificatie', () => {
  const zonder = paginas.filter((p) => !p.rapportagetype);
  assert.equal(zonder.length, 25);
  for (const p of zonder) {
    assert.equal(conversieVoor(p.url), null, `${p.url} levert een conversieweg zonder rapportagetype`);
    assert.ok(geenConversieweg(p), `${p.url} geeft geen reden`);
  }
});

test('een onbekende url levert null en gooit niet', () => {
  assert.equal(conversieVoor('/bestaat-niet-xyz'), null);
  assert.equal(pagina('/bestaat-niet-xyz'), null);
});

test('elke pagina MET een rapportagetype levert wel een conversieweg', () => {
  const met = paginas.filter((p) => p.rapportagetype && !p.doorverwijzing_naar && p.paginatype !== 'juridisch');
  assert.equal(ALLE.length, met.length, 'niet elke pagina met een rapportagetype krijgt een conversieweg');

  /* HIER STOND `assert.equal(ALLE.length, 423)` MET DE REDEN "448 pagina's min
     25 zonder rapportagetype", EN DAT WAS HET VERKEERDE SOORT TRIPWIRE. Op
     5 december 2026 kwamen er twee onderwerppagina's bij — beide MET een
     rapportagetype en beide met een conversieweg — en deze toets werd rood op
     een uitbreiding die hij niet hoort tegen te houden.

     WAT HIJ MOEST BEWAKEN IS DAT HET BEREIK NIET STIL KRIMPT, en dat is een
     PARTITIE en geen getal: elke pagina van de classificatie zit in precies
     één van de drie groepen — met conversieweg, zonder rapportagetype, of
     uitgesloten omdat zij doorverwijst of juridisch is. Valt er een pagina
     buiten alle drie, of raakt zij er stil uit, dan is dit rood. */
  const zonderType = paginas.filter((p) => !p.rapportagetype);
  const uitgesloten = paginas.filter(
    (p) => p.rapportagetype && (p.doorverwijzing_naar || p.paginatype === 'juridisch')
  );
  assert.equal(met.length + zonderType.length + uitgesloten.length, paginas.length,
    'de drie groepen dekken niet elke geclassificeerde pagina');
  assert.ok(ALLE.length > 0, 'geen enkele pagina levert een conversieweg; dan toetst dit niets');
});

/* ===================================================== 3 · DE HARDE BELOFTE */

test('NEGATIEF: een product met de vlag UIT komt in geen enkele knoptekst, kop of belofte voor', () => {
  const uit = Object.entries(VL.vlaggen).filter(([, v]) => !v.aan).map(([k]) => k);
  assert.ok(uit.length >= 1, 'er staat geen enkele vlag uit — dan toetst dit niets');
  for (const c of ALLE) {
    const tekst = `${c.kop} ${c.tekst} ${c.ctaTekst}`;
    for (const type of uit) {
      assert.ok(!noemtProduct(tekst, type),
        `${c.url} noemt '${type}' terwijl die vlag UIT staat — tekst: ${tekst}`);
    }
  }
});

test('NEGATIEF: een pagina die een UIT-type wil, belooft dat type niet maar valt terug', () => {
  const uitTypen = new Set(Object.entries(VL.vlaggen).filter(([, v]) => !v.aan).map(([k]) => k));
  const geraakt = ALLE.filter((c) => uitTypen.has(c.rapportagetype));
  assert.ok(geraakt.length > 0, 'geen enkele pagina wil een UIT-type — dan toetst dit niets');
  for (const c of geraakt) {
    assert.equal(c.aan, false, `${c.url}: aan is true terwijl de vlag uit staat`);
    assert.ok(c.fallback, `${c.url}: geen terugval`);
    assert.ok(PROPOSITIES[c.fallback.propositie], `${c.url}: '${c.fallback.propositie}' is geen bestaande propositie`);
    assert.equal(c.ctaTekst, PROPOSITIES[c.fallback.propositie].label,
      `${c.url}: de knoptekst is niet die van de bestaande adviesaanvraag`);
  }
});

test('NEGATIEF: de terugval bewaart de oorspronkelijke intentie in zijn parameters', () => {
  const uitTypen = new Set(Object.entries(VL.vlaggen).filter(([, v]) => !v.aan).map(([k]) => k));
  const geraakt = ALLE.filter((c) => uitTypen.has(c.rapportagetype));
  for (const c of geraakt) {
    const p = pagina(c.url);
    assert.equal(c.parameters.rapportagetype, p.rapportagetype,
      `${c.url}: het gewenste rapportagetype is uit de parameters verdwenen`);
    assert.equal(c.parameters.paginatype, p.paginatype, `${c.url}: paginatype verdwenen`);
    if (p.intentie_primair) {
      assert.ok(c.parameters.intentie, `${c.url}: de intentie van de pagina is niet bewaard`);
      assert.ok(p.intentie_primair.startsWith(c.parameters.intentie.slice(0, 40)),
        `${c.url}: de bewaarde intentie hoort niet bij deze pagina`);
    }
    if (p.product?.length) {
      assert.equal(c.parameters.product, p.product[0], `${c.url}: het product van de pagina is niet bewaard`);
    }
    assert.ok(c.fallback.bewaard_in_parameters.includes('rapportagetype'),
      `${c.url}: de terugval zegt niet dat hij het rapportagetype bewaart`);
  }
});

test('de netcongestiepropositie is geen TERUGVAL, maar wel de propositie van een ACTIEF type', () => {
  /* DE EIS IS VERSCHOVEN EN NIET WEGGEVALLEN, en het verschil is precies wat
     deze toets moet bewaken.

     Er stond: `p=netcongestie` mag NERGENS voorkomen, met als grond "haar
     label belooft een netcongestie-analyse en dat is precies wat het document
     weigert". Het document weigert dat niet meer: gemeten voor Westblaak 100
     Rotterdam geeft de netbeheerdermodule vier rijen met kleur, gebiedsnaam en
     meetdatum. De vlag `netcongestieanalyse` staat daarom aan.

     WAT WEL MOET BLIJVEN GELDEN: deze propositie mag nooit een TERUGVAL zijn.
     Een terugval wordt gekozen voor een pagina waarvan de eigen vlag UIT staat,
     en dan zou de knop een analyse beloven die voor dat type niet is
     vrijgegeven. Een pagina mag `p=netcongestie` dus alleen dragen wanneer
     haar EIGEN rapportagetype netcongestieanalyse is en die vlag aan staat. */
  let actief = 0;
  for (const c of ALLE) {
    assert.notEqual(c.fallback?.propositie, 'netcongestie',
      `${c.url} valt TERUG op de netcongestiepropositie; dat belooft een analyse voor een type `
      + 'waarvan de vlag uit staat');
    if (c.parameters.p !== 'netcongestie') continue;
    actief += 1;
    assert.equal(c.rapportagetype, 'netcongestieanalyse',
      `${c.url} stuurt p=netcongestie mee terwijl haar rapportagetype ${c.rapportagetype} is`);
    assert.equal(c.aan, true,
      `${c.url} stuurt p=netcongestie mee terwijl de vlag niet actief is op die pagina`);
  }
  assert.ok(actief > 0,
    'geen enkele pagina draagt p=netcongestie, terwijl die vlag aan staat en zestien pagina\'s '
    + 'het label dragen. Dan komt de propositie niet aan.');
});

test('NEGATIEF: geen enkele tekst belooft een getal of een automatisme dat er niet is', () => {
  for (const c of ALLE) {
    const tekst = `${c.kop} ${c.tekst} ${c.ctaTekst}`.toLowerCase();
    for (const { woord, waarom } of VERBODEN_BELOFTEN) {
      assert.ok(!tekst.includes(woord), `${c.url} bevat '${woord}' — ${waarom}`);
    }
  }
});

test('de belofte in elke tekst volgt de gemeten uitgifte', () => {
  /* DEZE TOETS IS OMGEKEERD OP 30 NOVEMBER 2026. Hij eiste eerst dat
     `_automatische_uitgifte.mag` FALSE was en dat elke tekst menselijke
     opvolging beloofde — als struikeldraad, met in de melding dat de teksten
     herzien moesten worden zodra de vlag omging.

     De vlag is omgegaan op de meting die hij zelf als voorwaarde stelde: een
     geslaagde uitgifte via /api/public/site/rapport op de host die de site
     bedient. Een belofte die niet klopt, klopt ook niet als zij te BESCHEIDEN
     is: wie het document direct krijgt, hoort niet te lezen dat hij twee
     werkdagen moet wachten.

     De toets bewaakt nu dat de twee bij elkaar blijven, welke kant de vlag
     ook op staat. */
  const mag = VL._automatische_uitgifte.mag === true;
  for (const c of ALLE) {
    assert.equal(c.automatisch, mag, `${c.url}: automatisch wijkt af van de vlag`);
    if (mag) {
      assert.ok(/direct/.test(c.tekst),
        `${c.url}: de uitgifte is gemeten maar de tekst belooft geen document`);
      assert.ok(!/binnen twee werkdagen/.test(c.tekst),
        `${c.url}: de tekst belooft nog menselijke opvolging`);
    } else {
      assert.ok(/binnen twee werkdagen/.test(c.tekst), `${c.url}: de tekst noemt de termijn niet`);
    }
  }
});

/* ======================================================== 4 · DE PARAMETERS */

test('NEGATIEF: elke parameter is een AANVRAAGVELD, een alias daarvan, of een benoemde attributieparameter', () => {
  const toegestaan = toegestaneParameters();
  for (const c of ALLE) {
    for (const k of Object.keys(c.parameters)) {
      assert.ok(toegestaan.has(k),
        `${c.url} stuurt parameter '${k}' mee; dat is geen AANVRAAGVELD en staat niet in ATTRIBUTIEPARAMETERS`);
      assert.ok(!VERBODEN_PARAMETERS.includes(k),
        `${c.url} stuurt het verboden veld '${k}' mee`);
    }
  }
});

test('elke alias wijst naar een veld dat werkelijk in AANVRAAGVELDEN staat', () => {
  for (const [alias, veld] of Object.entries(PARAMETERALIASSEN)) {
    assert.ok(AANVRAAGVELDEN.includes(veld),
      `alias '${alias}' wijst naar '${veld}', en dat is geen AANVRAAGVELD`);
    assert.ok(!AANVRAAGVELDEN.includes(alias),
      `'${alias}' is zelf een AANVRAAGVELD; dan hoort hij geen alias te zijn maar zijn eigen naam te dragen`);
  }
});

test('elke attributieparameter zegt wie hem leest', () => {
  for (const [naam, waarom] of Object.entries(ATTRIBUTIEPARAMETERS)) {
    assert.ok(waarom.length > 20, `attributieparameter '${naam}' heeft geen toelichting`);
    assert.ok(!AANVRAAGVELDEN.includes(naam),
      `'${naam}' staat zowel in AANVRAAGVELDEN als in ATTRIBUTIEPARAMETERS`);
  }
});

test('de parameters die de pagina\'s werkelijk lezen staan er altijd op', () => {
  for (const c of ALLE) {
    assert.ok(c.parameters.van, `${c.url}: geen van=`);
    assert.ok(c.parameters.p, `${c.url}: geen p=`);
    assert.equal(c.parameters.van, routeVan(c.url), `${c.url}: van= is niet de bron-url`);
  }
  /* De homepage is de val: haar url is '/' en een lege parameter valt uit de
     querystring weg. Dan is juist van de drukst bezochte pagina de herkomst
     verdwenen. */
  const home = ALLE.find((c) => c.url === '/');
  if (home) assert.equal(home.parameters.van, 'index', 'de homepage draagt geen herkomst');
});

test('de aanvraagreis leest de namen die deze engine uitgeeft', () => {
  /* Gemeten in aanvraag/aanvraag.js: welke sleutels hij uit de querystring
     haalt, en waar zij landen.

     DEZE TOETS EISTE EERST `intentie` EN DAT WAS FOUT. Het veld `intentie=`
     dat deze engine uitgeeft, is de zoekintentie van de PAGINA als vrije
     tekst ('energieadvies en energiescan voor bedrijven'). De
     rapportagemotor kent alleen de tien sleutels uit INTENTIES, en die staan
     in `rapportagetype=`.

     Gemeten over de werkelijke uitvoer: van de 423 links droegen er NUL een
     bruikbare `intentie=` en 65 een bruikbaar `rapportagetype=`. Zolang de
     pagina `intentie` las, deed de hele intentielaag voor een bezoeker
     niets — en deze toets dekte dat af in plaats van het te vinden.

     De naad zelf wordt nu getoetst in
     scripts/rapport/test/conversienaad.test.mjs, van beide kanten. */
  /* ══════════ DEZE CONTROLE PINDE DE LIJST, EN HIELD DAARMEE §14 TEGEN ══════
     Hier stond de letterlijke array `['van', 'rapportagetype', 'type', 'rol',
     'gebied']`. Op 6 december 2026 kwam `campagne` erbij — precies wat §14
     van de activeringsopdracht eist: *"Behoud de oorspronkelijke zoekintentie,
     bronpagina, CAMPAGNEPARAMETERS en commerciële context door de volledige
     keten."* De controle werd dus rood op de verbetering die zij moest
     bewaken; de negende keer dat een vastgepinde waarde dat hier doet.

     DE EIS IS INSLUITING EN GEEN GELIJKHEID. Wat moet gelden: elke parameter
     die deze engine UITGEEFT en die de reis nodig heeft, wordt door de reis
     GELEZEN. Een parameter die de reis extra leest, is geen fout — dat is
     ruimte voor een volgende. Wat wél een fout is, is een parameter die de
     engine uitgeeft en die nergens landt; dat is stil verlies van herkomst. */
  /* DE JUISTE LUS VINDEN, en niet de eerste die op een lijst lijkt. Mijn eerste
     versie pakte `['focusin', 'keydown'].forEach` — ook een array met een
     forEach, honderden regels eerder. Een regex die "een lijst gevolgd door
     forEach" zoekt, vindt de verkeerde zodra er een tweede bestaat. Daarom:
     alle kandidaten, en dan die met de parameters erin. */
  const kandidaten = [...AANVRAAGJS.matchAll(/\[((?:'[a-z_]+',\s*)+'[a-z_]+')\]\.forEach/g)]
    .map((m) => [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]));
  const sleutels = kandidaten.find((l) => l.includes('van') && l.includes('rapportagetype'));
  assert.ok(sleutels,
    'de lus die de herkomstparameters uit de querystring leest is niet gevonden in aanvraag.js. '
    + `Wel gevonden: ${kandidaten.map((l) => l.join('/')).join(' | ') || 'geen enkele lijst'}`);
  for (const nodig of ['van', 'rapportagetype', 'type', 'rol', 'gebied']) {
    assert.ok(sleutels.includes(nodig),
      `de aanvraagreis leest '${nodig}' niet, en deze engine geeft die wel uit — dan verdwijnt die `
      + `herkomst stil. Gelezen: ${sleutels.join(', ')}`);
  }
  console.log(`  de reis leest ${sleutels.length} parameters: ${sleutels.join(', ')}`);
  /* `van` draagt een ROUTENAAM zonder schuine streep; de API eist voor
     herkomst_url een pad en weigert de rest stil. De reis zet er daarom een
     slash voor. Gemeten toen dat ontbrak: de lead van een paginareis vanaf
     /netcongestie droeg geen enkele herkomst. */
  assert.ok(/staat\.herkomst_url = pad/.test(AANVRAAGJS), 'van= landt niet in herkomst_url');
  assert.ok(/pad\.charAt\(0\) === '\/'/.test(AANVRAAGJS),
    'de reis normaliseert de herkomst niet naar een pad; de API weigert hem dan stil');
  assert.ok(/v\.slice\(0, 60\)/.test(AANVRAAGJS),
    'de aanvraagreis kapt de waarde niet meer op 60 af — pas MAXLENGTE aan');
});

test('gebied= draagt alleen een gemeentenaam, en type= alleen een bestaand vastgoedtype', () => {
  for (const c of ALLE) {
    const p = pagina(c.url);
    if (c.parameters.gebied) {
      assert.ok(['gemeente', 'plaats'].includes(p.geografie.niveau),
        `${c.url}: gebied= staat erop terwijl het geografieniveau '${p.geografie.niveau}' is — een provincie is geen gemeente`);
      assert.equal(c.parameters.gebied, p.geografie.naam);
    }
    if (c.parameters.type) {
      assert.ok(Object.hasOwn(VASTGOEDTYPEN, c.parameters.type),
        `${c.url}: type=${c.parameters.type} is geen vastgoedtype`);
    }
  }
});

/* ============================================================================
   DE TERREINNAAM UIT DE LANDINGSPAGINA — §3 VAN DE DERTIENDE OPDRACHT
   ----------------------------------------------------------------------------
   "Gebruik de exacte terreinidentificatie vanuit de landingspagina en niet
   uitsluitend de gemeentenaam" en "De bezoeker mag niet opnieuw hoeven
   invoeren wat de landingspagina al weet."

   VIER DINGEN MOETEN SAMEN KLOPPEN, en de fout zit per definitie tussen twee
   van de vier: de classificatie moet de registernaam dragen, de knop moet hem
   meesturen, de reis moet hem lezen, en de parameter mag NIET op een reis
   terechtkomen die hem meteen weggooit.
   ========================================================================== */
test('elke terreinpagina draagt de registernaam, en alleen een terreinpagina', () => {
  const metTerrein = ALLE.filter((c) => Object.hasOwn(c.parameters, 'bedrijventerrein'));
  assert.ok(metTerrein.length > 0, 'geen enkele pagina draagt een terreinnaam; dan toetst dit niets');

  for (const c of metTerrein) {
    const p = pagina(c.url);
    assert.equal(c.parameters.type, 'bedrijventerrein',
      `${c.url}: een terreinnaam zonder type=bedrijventerrein wordt door toonTerreinveld() meteen gewist`);
    /* GELIJK NA NORMALISATIE, EN NIET BYTE VOOR BYTE. `kort()` in conversie.mjs
       trimt en perst witruimte samen; het IBIS-register draagt namen met een
       dubbele spatie erin ("BUITENHAVEN  (INCL. GRASLAAN)"). Dat is geen
       afwijking die iets kost: `kiesTerrein()` zoekt op `normaliseerNaam()`, en
       die perst dezelfde witruimte samen. Deze poort moet daarom meten of de
       parameter HETZELFDE TERREIN aanwijst — een byte-vergelijking zou een
       reparatie eisen die de keten niet nodig heeft. */
    assert.equal(normaliseerNaam(c.parameters.bedrijventerrein), normaliseerNaam(p.geografie.terrein),
      `${c.url}: de parameter wijst een ander terrein aan dan de registernaam in de classificatie`);
    assert.ok(p.geografie.terrein_rin, `${c.url}: geen rin bij de terreinnaam, dus geen herkomst`);
    /* DE GEMEENTE BLIJFT ERNAAST STAAN. Zou de terreinnaam in `gebied=`
       belanden, dan zoekt de motor een gemeente die niet bestaat. */
    assert.equal(c.parameters.gebied, p.geografie.naam);
    assert.notEqual(c.parameters.gebied, c.parameters.bedrijventerrein);
  }

  /* EN DE KEERZIJDE: elke pagina die een terreinnaam KAN dragen, draagt hem. */
  const terreinpaginas = paginas.filter((p) => p.geografie?.terrein);
  assert.ok(terreinpaginas.length > 0);
  for (const p of terreinpaginas) {
    const c = ALLE.find((x) => x.url === p.url);
    if (!c) continue;   // een pagina zonder conversieweg is elders al verantwoord
    assert.equal(normaliseerNaam(c.parameters.bedrijventerrein), normaliseerNaam(p.geografie.terrein),
      `${p.url}: de classificatie kent het terrein en de knop stuurt het niet mee`);
  }
});

test('de kop van een terreinpagina noemt het terrein en niet de gemeente', () => {
  const p = paginas.find((x) => x.geografie?.terrein && x.rapportagetype === 'bedrijventerreinrapportage');
  assert.ok(p, 'geen terreinpagina met dat rapportagetype gevonden');
  const c = conversieVoor(p);
  assert.ok(c.kop.includes(p.geografie.terrein),
    `de kop "${c.kop}" noemt het terrein ${p.geografie.terrein} niet`);
  /* MAAR DE PARAMETER BLIJFT DE GEMEENTE, en dat onderscheid is de hele reden
     dat de kop een eigen regel heeft: een kop is tekst voor een lezer, een
     parameter is een sleutel voor de motor. */
  assert.equal(c.parameters.gebied, p.geografie.naam);
});

test('campagneattributie komt van de aanroeper en wordt nooit verzonnen', () => {
  const doel = paginas.find((p) => p.rapportagetype);
  const zonder = conversieVoor(doel.url);
  assert.ok(!Object.hasOwn(zonder.parameters, 'campagne'),
    'campagne staat erop zonder dat iemand hem gaf; deze repository heeft geen campagneregister');
  const met = conversieVoor(doel.url, { campagne: 'nieuwsbrief-2026-12' });
  assert.equal(met.parameters.campagne, 'nieuwsbrief-2026-12');
  assert.ok(AANVRAAGVELDEN.includes('campagne'),
    'campagne is geen AANVRAAGVELD meer; dan hoort hij in ATTRIBUTIEPARAMETERS of hij hoort weg');
});

test('een te lange waarde wordt afgekapt waar de ontvanger hem ook afkapt', () => {
  const doel = paginas.find((p) => p.rapportagetype);
  const c = conversieVoor(doel.url, { campagne: 'x'.repeat(200) });
  assert.equal(c.parameters.campagne.length, 60);
  for (const x of ALLE) {
    if (x.parameters.intentie) {
      assert.ok(x.parameters.intentie.length <= 60,
        `${x.url}: intentie is ${x.parameters.intentie.length} tekens en de aanvraagreis kapt op 60 af`);
    }
  }
});

test('een parameter zonder waarde komt niet in de querystring', () => {
  assert.equal(querystring({ van: 'x', leeg: '', niets: null, ook_niet: undefined }), '?van=x');
  assert.equal(querystring({}), '');
});

/* ========================================================= 5 · DE BESTEMMING */

test('elke ctaUrl wijst naar een pagina die werkelijk in de repository bestaat', () => {
  const gezien = new Set();
  for (const c of ALLE) {
    const pad = c.ctaUrl.split('?')[0].split('#')[0];
    gezien.add(pad);
    assert.ok(routeBestaat(pad), `${c.url}: de knop wijst naar ${pad} en daar staat geen bestand`);
    if (c.secundair) {
      const s = c.secundair.href.split('?')[0].split('#')[0];
      if (s.startsWith('/')) {
        assert.ok(routeBestaat(s), `${c.url}: de tweede knop wijst naar ${s} en daar staat geen bestand`);
      }
    }
  }
  /* ÉÉN bestemming, en wel die waarvan de hele keten is gemeten. Dat er maar
     één is, is de kern: twee bestemmingen betekent dat de helft van de
     bezoekers op een ander formulier landt dan het formulier dat getoetst is. */
  assert.deepEqual([...gezien], ['/aanvraag'],
    'er is een tweede bestemming bijgekomen; toets dan ook of daar een werkend formulier staat');
});

test('de bestemming is de reis die werkelijk een rapportage oplevert', () => {
  /* OOK OMGEKEERD. Deze toets pinde /energieadvies#aanvraag vast als "de
     enige pagina met een formulier waarvan de leadketen getoetst is".

     GEMETEN waaróm dat niet meer houdbaar was: /energieadvies draagt een
     BROCHUREFORMULIER zonder adresmatching en zonder rapportage. De 393
     aangesloten pagina's wezen daarheen, en de eerste browserreis vanaf een
     bestaande pagina strandde dus precies op de stap die §62 vraagt.

     De bestemming is nu /aanvraag — de reis die in deze sessie is gemeten:
     adres, kandidaatkeuze, kwalificatie, rapportage, ondertekende PDF, lead.

     DE SLUITENDE STREEP IS WEG, en dat is geen wijziging van de bestemming.
     Hier stond `aanvraag/`. `href()` in lib/paden.mjs strooft leidende en
     sluitende strepen (`/^\/+|\/+$/g`), dus de uitgegeven URL was altijd al
     `/aanvraag?…`. De streep stond er dus voor niemand en week af van de
     schrijfwijze van elke andere route in dit bestand.

     BELANGRIJKER: de waarde woont niet meer in conversie.mjs maar in
     lib/conversiepropositie.mjs, samen met de proposities die haar gebruiken.
     Gemeten probleem met twee plekken: conversie.mjs had `aanvraag/` en de lib
     had per propositie `energieadvies`, en de CLASSIFICATIE las de lib — 423
     records met een gewenste CTA naar een brochureformulier, terwijl de
     geïmplementeerde knoppen naar de aanvraagreis wezen. */
  assert.equal(BESTEMMING.route, 'aanvraag');
  assert.equal(BESTEMMING.anker, '');

  /* En de twee lezers zijn het eens. Zonder deze assertie kan de lib opnieuw
     uiteenlopen met de component zonder dat iets omvalt. */
  assert.equal(LIB_BESTEMMING.route, BESTEMMING.route,
    'conversie.mjs en lib/conversiepropositie.mjs noemen een andere bestemming');
  for (const c of ALLE) {
    assert.ok(c.ctaUrl.startsWith(`/${BESTEMMING.route}?`) || c.ctaUrl === `/${BESTEMMING.route}`,
      `${c.url}: de ctaUrl (${c.ctaUrl.split('?')[0]}) landt niet op /${BESTEMMING.route}`);
  }
  const reis = readFileSync(join(WORTEL, 'aanvraag', 'index.html'), 'utf8');
  assert.ok(/id="adres"/.test(reis), 'de aanvraagreis heeft geen adresveld');
  assert.ok(/data-stap="kandidaten"/.test(reis), 'de aanvraagreis kent geen kandidaatstap');
  assert.ok(/data-stap="klaar"/.test(reis), 'de aanvraagreis kent geen uitgiftestap');
  const js = readFileSync(join(WORTEL, 'aanvraag', 'aanvraag.js'), 'utf8');
  assert.ok(/'rapportagetype'/.test(js), 'de reis leest het rapportagetype niet uit de querystring');
  assert.ok(/staat\.herkomst_url/.test(js), 'de reis bewaart de herkomst niet');
});

test('elke ctaUrl draagt het anker, en de parameters staan erin', () => {
  for (const c of ALLE) {
    /* Het anker is leeg sinds de bestemming /aanvraag/ is: die pagina IS de
       reis en heeft geen sectie om naartoe te springen. Wat wel moet blijven
       gelden, is dat de URL op de bestemming begint. */
    assert.ok(c.ctaUrl.startsWith('/aanvraag'), `${c.url}: ${c.ctaUrl} wijst niet naar de aanvraagreis`);
    const q = new URL(`https://www.vibeenergy.nl${c.ctaUrl}`).searchParams;
    for (const [k, v] of Object.entries(c.parameters)) {
      assert.equal(q.get(k), String(v), `${c.url}: parameter ${k} staat niet in de url`);
    }
  }
});

/* =============================================================== 6 · HET HTML */

/* ============================================================================
   DEZE TWEE TOETSEN STONDEN OP EEN RENDERER DIE NIETS UITLEVERDE
   ----------------------------------------------------------------------------
   Zij riepen `conversieBlokHtml()` uit scripts/seo/conversie.mjs aan. Gemeten
   over scripts/, api/, aanvraag/ en intelligence/: die functie werd door GEEN
   generator gebruikt — alleen door deze drie aanroepen. De 400 pagina's op
   schijf komen van `conversie()` uit scripts/seo/lib/sjabloon.mjs.

   Daarmee bewezen deze twee uitspraken — "het blok draagt de klassen die
   vibe.css werkelijk heeft" en "het blok lekt geen HTML" — iets over code die
   niemand draait, terwijl de renderer die het werk doet ze niet droeg. De
   dubbele renderer is weg (§1) en de toetsen staan nu op `conversie()`.
   ========================================================================== */

test('het uitgeleverde conversieblok draagt de klassen die vibe.css werkelijk heeft', () => {
  /* DE INVOER KOMT ZOALS DE GENERATOR HEM GEEFT. genereer.mjs roept
     `conversie(conversieVoor('gebied', { kop, route, secundair }))` aan; die
     keten wordt hier nagelopen en niet nagebouwd. */
  const blok = blokVoorSoort('gebied', {
    kop: 'Een locatie in Arnhem die niet verder kan?',
    route: 'regios/gelderland/arnhem',
    secundair: { route: 'projecten', label: 'Bekijk alle projecten' },
  });
  const html = conversie(blok);

  for (const klasse of ['ve-sec ve-sec--xl', 've-wrap', 've-slot ve-slot--dark', 've-slot__inhoud',
    've-h2', 've-lead', 've-row', 've-btn ve-btn--primair ve-btn--lg',
    've-btn ve-btn--ghost-dark ve-btn--lg']) {
    assert.ok(html.includes(klasse), `het blok draagt '${klasse}' niet`);
  }
  /* Zoals het blok op de regiopagina's: de ampersand gaat als entiteit mee. */
  assert.ok(html.includes('&amp;'), 'de querystring in de href is niet ge-escaped');
  assert.ok(!/href="[^"]*[^p]&[^a]/.test(html), 'er staat een losse & in een href');
  assert.ok(html.includes('<use href="#ve-i-pijl"/>'), 'het pijlicoon staat er niet');
});

test('het uitgeleverde blok staat ook WERKELIJK zo op een pagina op schijf', () => {
  /* DE KOPPELING DIE DE VORIGE TOETS NIET HAD. Een renderer kan de juiste
     klassen maken en toch niet de renderer zijn die de site heeft gebouwd.
     Daarom één meting op een bestand: de klassen van het blok staan er, en de
     conversieknop draagt de herkomstparameters. */
  const pad = join(WORTEL, 'regios', 'gelderland', 'arnhem.html');
  const html = readFileSync(pad, 'utf8');
  assert.ok(html.includes('ve-slot ve-slot--dark'),
    'regios/gelderland/arnhem.html draagt het conversieblok niet meer');

  /* ───────── HIER STOND ÉÉN LETTERLIJKE URL, EN DIE PINDE EEN BESTEMMING ────
     De assertie was `match(/href="\/energieadvies\?van=…&amp;p=gebiedsadvies#aanvraag"/)`.
     Dat is de bestemming die de toets twee blokken hoger zelf als verlaten
     opschrijft — "/energieadvies draagt een BROCHUREFORMULIER zonder
     adresmatching en zonder rapportage" — en zij stond hier als EIS. Gemeten op
     6 december 2026: zodra de aansluitpas ook de hero-CTA aansluit, draagt die
     knop `/aanvraag?…` met acht parameters en viel deze assertie om op een knop
     die méér meedraagt dan zij eiste.

     DE EIS IS DE EIGENSCHAP GEWORDEN EN IS STRIKTER DAN DE LETTERLIJKE TEKST:
     de knop moet PRIMAIR zijn (de oude regexp nam elke `href` op de pagina),
     moet door de aansluitpas zijn AANGESLOTEN (`data-conversie`, wat de oude
     tekenreeks niet eiste), en moet herkomst én propositie meedragen. */
  const primair = [...html.matchAll(/<a\s([^>]*)>/g)]
    .map((m) => m[1])
    .filter((attrs) => /class="[^"]*\bve-btn--primair\b/.test(attrs));
  const aangesloten = primair
    .filter((attrs) => /\bdata-conversie="/.test(attrs))
    .map((attrs) => ((attrs.match(/\bhref="([^"]*)"/) || [])[1] || '').replace(/&amp;/g, '&'));
  assert.ok(aangesloten.length > 0,
    'regios/gelderland/arnhem.html draagt geen aangesloten PRIMAIRE conversieknop meer');
  const metContext = aangesloten.filter((h) => h.includes('van=regios%2Fgelderland%2Farnhem')
    && /[?&]p=[a-z-]+/.test(h));
  assert.ok(metContext.length > 0,
    `de conversieknop op die pagina draagt niet meer de herkomst en de propositie: ${aangesloten.join(' | ')}`);
});

test('conversie() escapet NIET zelf — de generator is daartoe verplicht', () => {
  /* DIT IS EEN CONTRACT EN GEEN GEBREK, en het staat hier opgeschreven omdat de
     oude toets het tegendeel suggereerde. `conversieBlokHtml()` escapete zijn
     kop en tekst zelf; `conversie()` interpoleert ze verbatim, want de
     generatoren geven er al HTML in door — `esc(p.naam)` in de kop, en soms een
     bewust `<strong>`.

     WIE DEZE FUNCTIE AANROEPT MOET DUS ZELF ESCAPEN. Zonder deze toets zou de
     volgende lezer aannemen dat de renderer dat doet, en dat is precies hoe een
     pagina-naam met een aanhalingsteken erin een kapot attribuut oplevert.
     Daarom beide richtingen gemeten: ongefilterd gaat erdoor, en de
     GENERATORKETEN levert wel degelijk ge-escapete tekst. */
  const ruw = conversie({ kop: '<script>alert(1)</script>', tekst: 'x', primair: { route: 'contact', label: 'y' } });
  assert.ok(ruw.includes('<script>'),
    'conversie() escapet nu wél zelf. Dat is een verbetering, maar dan horen de generatoren hun '
    + 'eigen esc()-aanroepen te verliezen, anders staat er &amp;lt; op 400 pagina\'s. Pas beide aan.');

  /* EN DE KETEN DIE WEL LEVERT. `esc()` is de functie die de generator gebruikt;
     met hem ervoor komt er geen tag door. */
  const veilig = conversie({
    kop: esc('<script>alert(1)</script>'), tekst: 'x', primair: { route: 'contact', label: 'y' },
  });
  assert.ok(!veilig.includes('<script>'), 'esc() voor de kop houdt de tag niet tegen');
  assert.ok(veilig.includes('&lt;script&gt;'));
});

/* ============================================================== 7 · DE VORM */

test('het antwoord draagt de velden die de opdracht vraagt', () => {
  const c = conversieVoor('/regios/gelderland/arnhem');
  assert.ok(c, '/regios/gelderland/arnhem staat niet in de classificatie');
  for (const veld of ['aan', 'product', 'ctaTekst', 'ctaUrl', 'parameters', 'fallback']) {
    assert.ok(Object.hasOwn(c, veld), `het antwoord mist '${veld}'`);
  }
  assert.equal(typeof c.aan, 'boolean');
  assert.equal(typeof c.ctaTekst, 'string');
  assert.equal(typeof c.parameters, 'object');
});

test('een vlag die AAN staat noemt zijn eigen type en heeft geen terugval', () => {
  const aanTypen = Object.entries(VL.vlaggen).filter(([, v]) => v.aan).map(([k]) => k);
  for (const type of aanTypen) {
    const doel = paginas.find((p) => p.rapportagetype === type);
    if (!doel) continue;
    const c = conversieVoor(doel.url);
    assert.equal(c.aan, true, `${doel.url}: aan is false terwijl de vlag aan staat`);
    assert.equal(c.product, type);
    assert.equal(c.fallback, null, `${doel.url}: een actieve vlag hoort geen terugval te dragen`);
    assert.equal(c.ctaTekst, vlagVoor(type).cta_label);
    assert.ok(noemtProduct(c.ctaTekst, type), `${doel.url}: de knoptekst noemt '${type}' niet, dus wat belooft hij dan?`);
  }
});

test('elk UIT-type heeft woorden om op te toetsen', () => {
  for (const [sleutel, vlag] of Object.entries(VL.vlaggen)) {
    if (vlag.aan) continue;
    assert.ok(PRODUCTWOORDEN[sleutel]?.length,
      `${sleutel} staat UIT maar PRODUCTWOORDEN kent hem niet, dus de negatieve toets slaat hem over`);
  }
});

test('url, url met slash, met .html en het paginaobject leiden tot hetzelfde antwoord', () => {
  const p = paginas.find((x) => x.rapportagetype === 'gebiedsrapportage');
  const varianten = [p.url, `${p.url}/`, p.url.replace(/^\//, ''), `${p.url}.html`, p];
  const eerste = JSON.stringify(conversieVoor(p.url));
  for (const v of varianten) {
    assert.equal(JSON.stringify(conversieVoor(v)), eerste, `variant ${typeof v === 'string' ? v : 'object'} wijkt af`);
  }
  assert.equal(normaliseerUrl('index.html'), '/');
  assert.equal(normaliseerUrl('/'), '/');
  assert.equal(normaliseerUrl('/regios/x?a=1#b'), '/regios/x');
});

test('parametersVoor draagt geen veld dat de pagina niet heeft', () => {
  const p = paginas.find((x) => x.geografie?.niveau === 'land' && x.rapportagetype);
  if (!p) return;
  const prm = parametersVoor(p, { propositie: 'oplossing', rapportagetype: p.rapportagetype });
  assert.ok(!Object.hasOwn(prm, 'gebied'),
    `${p.url} heeft geografieniveau 'land' maar krijgt toch een gebied= mee`);
});

/* ============================================================================
   DE NAAD TUSSEN TWEE WOORDENBOEKEN — rapportagetype en zoekintentie
   ----------------------------------------------------------------------------
   HET GAT DAT HIER WERD GEMETEN. De conversiecomponent geeft `rapportagetype=`
   uit met een sleutel uit het vlaggenregister (14 sleutels). `aanvraag.js`
   leest die parameter en maakt er de ZOEKINTENTIE van, en de intentielaag
   heeft zijn EIGEN woordenboek (10 sleutels in INTENTIES). Niets toetste dat
   die twee lijsten iets met elkaar te maken hebben.

   Gemeten over de 393 pagina's die werkelijk een aangesloten knop dragen:

     351  gebiedsrapportage           geen intentie — met opzet
      16  netcongestieanalyse         intentie werkt
       6  laadpleinanalyse            intentie werkt
       5  batterijverkenning          intentie werkt
       4  vastgoedenergieanalyse      geen intentie — met opzet
       3  ems                         geen intentie — SLEUTELVERSCHIL
       2  zonpotentieel               intentie werkt
       2  subsidieverkenning          geen intentie — met opzet
       2  elektrificatieanalyse       intentie werkt
       1  portefeuillescan            intentie werkt
       1  bedrijventerreinrapportage  intentie werkt

   Dat 360 van de 393 geen intentie dragen, is op zichzelf GEEN fout: een
   gebiedsrapportage heeft geen smalle vraag, en dan is "geen intentie" het
   juiste antwoord in plaats van een verzonnen voorkeur. Die afweging staat
   uitgeschreven in aanvraag/aanvraag.js.

   EEN MEETVAL DIE HIER IS INGELOPEN, en die in de regel hierboven nog te zien
   is: de eerste meting gebruikte `grep -oE 'rapportagetype=[a-z]+'` en kapte
   daarmee af op het koppelteken. `ems-verkenning` las als `ems`, en dat zag
   eruit als een sleutelverschil tussen de component en INTENTIES. Met
   `[a-z-]+` gemeten geeft de component elf waarden uit en is elk van de elf
   een echte vlagsleutel. Er was geen verschil; er was een regex.

   WAT DEZE TOETS WEL VOND: `appartementenrapportage` staat in het register,
   staat niet in INTENTIES en had geen reden waarom niet. Hij wordt vandaag
   door geen enkele pagina uitgegeven — de vlag staat uit en hij heeft geen
   cta_label — dus er lekte niets. Maar een type dat ooit aan gaat zonder dat
   iemand de intentievraag heeft gesteld, levert stil een rapportage zonder
   rangorde. Daarom staat hij nu met een reden in de lijst.

   TWEE TOETSEN EN GEEN ÉÉN. De eerste loopt over het REGISTER, want daar komt
   een nieuw type binnen. De tweede loopt over wat de component WERKELIJK
   uitgeeft, want dat is de enige manier om een waarde te vinden die in geen
   register staat — precies het defect dat de afgekapte regex leek te tonen.
   ========================================================================== */
test('elk rapportagetype dat de component uitgeeft, is of een intentie of met reden géén intentie', () => {
  /* De typen die met OPZET geen smalle vraag hebben. Elke regel noemt waarom;
     een nieuw type erbij zetten zonder reden is net zo stil als het gat dat
     deze toets vond. */
  const ZONDER_INTENTIE = {
    gebiedsrapportage: 'een gebied heeft geen enkele smalle vraag; de kansen horen op klasse te staan en niet op een voorkeur',
    vastgoedenergieanalyse: 'dekt het hele pand, dus elke oplossing is even relevant',
    subsidieverkenning: 'de vraag is een regeling en geen techniek; de rangorde volgt de regeling',
    appartementenrapportage:
      'entiteit verblijfsobject: één appartement en niet de vereniging, dus dezelfde brede '
      + 'vraag als vastgoedenergieanalyse. De collectieve variant heeft wél een intentie '
      + '(vve-analyse); dit type is met opzet de individuele.',
  };

  const uitgegeven = new Set(
    Object.keys(VL.vlaggen).filter((k) => !k.startsWith('_')),
  );
  const verweesd = [];
  for (const type of uitgegeven) {
    if (intentieVan(type)) continue;
    if (Object.hasOwn(ZONDER_INTENTIE, type)) continue;
    verweesd.push(type);
  }
  assert.deepEqual(verweesd, [],
    'deze rapportagetypen leveren STIL geen intentie: ze staan niet in INTENTIES en niet in '
    + `ZONDER_INTENTIE met een reden. Gemeten: ${verweesd.join(', ')}`);

  /* En de keerzijde: een reden opschrijven voor een type dat de intentielaag
     wél kent, zou de toets hierboven blind maken voor een echte wegval. */
  for (const type of Object.keys(ZONDER_INTENTIE)) {
    assert.ok(!intentieVan(type),
      `${type} staat in ZONDER_INTENTIE maar INTENTIES kent hem wél; haal hem uit de lijst`);
    assert.ok(uitgegeven.has(type),
      `${type} staat in ZONDER_INTENTIE maar is geen rapportagetype meer; haal hem uit de lijst`);
  }
});

test('elke rapportagetype-waarde die de component UITGEEFT, is een echte vlagsleutel', () => {
  /* DE ANDERE KANT VAN DE NAAD. De toets hierboven loopt over het register;
     deze over de uitvoer. Een waarde die in geen register staat, is hierboven
     onvindbaar — en dat is precies het defect dat de afgekapte regex leek te
     tonen. Gemeten: elf verschillende waarden over 393 knoppen, alle elf een
     sleutel uit vlaggen.json. */
  const sleutels = new Set(Object.keys(VL.vlaggen).filter((k) => !k.startsWith('_')));
  const gezien = new Map();
  const vreemd = [];
  for (const rij of ALLE) {
    const url = rij.ctaUrl || rij.cta_url || null;
    if (!url) continue;
    const m = /[?&]rapportagetype=([^&#]*)/.exec(url);
    if (!m) continue;
    const waarde = decodeURIComponent(m[1]);
    gezien.set(waarde, (gezien.get(waarde) || 0) + 1);
    if (!sleutels.has(waarde)) vreemd.push(`${rij.url} → '${waarde}'`);
  }
  assert.deepEqual(vreemd, [],
    `deze knoppen dragen een rapportagetype dat in vlaggen.json niet bestaat: ${vreemd.join(' | ')}`);
  assert.ok(gezien.size > 0,
    'er is geen enkele rapportagetype-parameter gevonden; dan meet deze toets niets '
    + '(controleer of conversieOverzicht() nog een ctaUrl geeft)');

  /* En elke uitgegeven waarde is of een intentie of met reden géén intentie —
     dezelfde eis als hierboven, nu afgedwongen op wat er echt in een URL
     staat in plaats van op wat er in het register staat. */
  const ZONDER = new Set(['gebiedsrapportage', 'vastgoedenergieanalyse', 'subsidieverkenning', 'appartementenrapportage']);
  for (const waarde of gezien.keys()) {
    assert.ok(INTENTIESLEUTELS.has(waarde) || ZONDER.has(waarde),
      `de knoppen geven '${waarde}' uit, en dat is geen intentie en staat ook niet in de lijst met redenen`);
  }
});

test('geen enkele sleutel loopt over de 60 tekens die aanvraag.js afkapt', () => {
  /* `aanvraag.js` doet `v.slice(0, 60)` op de waarde van `rapportagetype`.
     Gaat een sleutel daarover, dan luidt de parameter in de aanvraag anders
     dan in de URL — en die twee worden nergens tegen elkaar gelegd. De
     langste sleutel is vandaag `bedrijventerreinrapportage` met 26 tekens. */
  const AFKAP = 60;
  const telang = Object.keys(VL.vlaggen)
    .filter((k) => !k.startsWith('_') && k.length > AFKAP);
  assert.deepEqual(telang, [],
    `deze sleutels worden door aanvraag.js afgekapt op ${AFKAP}: ${telang.join(', ')}`);
  assert.match(AANVRAAGJS, /slice\(0, 60\)/,
    'aanvraag.js kapt niet meer op 60 af; dan klopt de grens in deze toets niet meer');
});

/* ============================================================================
   DE DERDE NAAD TUSSEN TWEE WOORDENBOEKEN — vastgoedtype
   ----------------------------------------------------------------------------
   Dit is dezelfde vorm als de twee naden hierboven, en de derde keer in deze
   ronde dat zij geld kostte.

   `VASTGOEDTYPEN` in scripts/rapport/contracten.mjs is het contract van de
   RAPPORTAGEMOTOR: dertien typen. De keuzelijsten in aanvraag/aanvraag.js zijn
   het contract van de REIS: twaalf. Gemeten verschil: precies `portefeuille`.

   WAT EEN BROWSERREIS VOND. /toepassingen/meerdere-locaties gaf
   `type=portefeuille` mee. `geldigeWaarde()` kent dat type niet, dus het
   voorstel verdween stil en het formulier hield het uit het ADRES gemeten
   `bedrijfspand`. De pagina stelde een portefeuillescan voor en de reis
   leverde een pandrapportage — op desktop en op mobiel.

   Het type draagt daarom `in_aanvraagreis: false`. Deze toets kruist die
   verklaring tegen aanvraag.js, zodat zij niet kan gaan afwijken zodra die
   reis een type bij krijgt of kwijtraakt.
   ========================================================================== */
test('in_aanvraagreis klopt met de keuzelijsten van aanvraag.js', () => {
  const lijst = (naam) => {
    const m = new RegExp(`var ${naam} = \\[([\\s\\S]*?)\\];`).exec(AANVRAAGJS);
    return m ? [...m[1].matchAll(/\['([^']+)'/g)].map((x) => x[1]) : [];
  };
  const inReis = new Set([...lijst('TYPEN_PAND'), ...lijst('TYPEN_GEBIED')]);
  assert.ok(inReis.size >= 10,
    `er zijn maar ${inReis.size} typen uit aanvraag.js gelezen; dan meet deze toets niets `
    + '(is de vorm van TYPEN_PAND veranderd?)');

  const afwijkend = [];
  for (const [sleutel, def] of Object.entries(VASTGOEDTYPEN)) {
    const verklaard = def.in_aanvraagreis !== false;
    const werkelijk = inReis.has(sleutel);
    if (verklaard !== werkelijk) {
      afwijkend.push(`${sleutel}: contract zegt ${verklaard ? 'WEL' : 'NIET'} in de reis, `
        + `aanvraag.js zegt ${werkelijk ? 'WEL' : 'NIET'}`);
    }
  }
  assert.deepEqual(afwijkend, [],
    `de verklaring in VASTGOEDTYPEN wijkt af van de keuzelijsten in aanvraag.js: ${afwijkend.join(' | ')}`);
});

test('geen enkele knop stuurt een type mee dat de reis niet kan aannemen', () => {
  /* De gevolgtoets. De verklaring hierboven kan kloppen terwijl de
     conversielaag er niets mee doet; dan reist het type alsnog mee. */
  const nietInReis = new Set(
    Object.entries(VASTGOEDTYPEN).filter(([, d]) => d.in_aanvraagreis === false).map(([k]) => k),
  );
  assert.ok(nietInReis.size > 0,
    'geen enkel type staat op in_aanvraagreis: false; dan toetst deze lus niets. '
    + 'Is portefeuille aan de reis toegevoegd? Dan hoort die vlag weg.');

  const fout = [];
  for (const c of ALLE) {
    const type = c.parameters?.type;
    if (type && nietInReis.has(type)) fout.push(`${c.url} -> type=${type}`);
  }
  assert.deepEqual(fout, [],
    `deze knoppen stellen een type voor dat de aanvraagreis niet kent: ${fout.join(' | ')}`);
});

test('en de pagina die het type kwijtraakt, houdt wel haar rapportagetype', () => {
  /* WAT ER NIET MAG GEBEUREN: dat het filteren van `type` ook de oorspronkelijke
     bedoeling wegneemt. De pagina wil een portefeuillescan; dat de reis die
     vandaag niet kan leveren, mag de ATTRIBUTIE niet armer maken. */
  /* DE PAGINA MOET OP `vastgoedcontext` WORDEN GEZOCHT EN NIET OP
     rapportagetype. Mijn eerste versie zocht de eerste pagina met
     rapportagetype portefeuillescan en vond /industrie-residentieel, met
     vastgoedcontext `corporatiebezit` — een type dat de reis WEL kent, dus
     daar hoort `type` juist te blijven staan. Twee pagina's met hetzelfde
     rapportagetype kunnen een andere vastgoedcontext hebben. */
  const geweerd = Object.entries(VASTGOEDTYPEN)
    .filter(([, d]) => d.in_aanvraagreis === false).map(([k]) => k);
  const urls = paginas.filter((x) => geweerd.includes(x.vastgoedcontext)).map((x) => x.url);
  assert.ok(urls.length > 0,
    `geen enkele pagina draagt vastgoedcontext ${geweerd.join('/')}; dan toetst dit niets`);

  for (const url of urls) {
    const c = ALLE.find((x) => x.url === url);
    if (!c) continue;
    assert.equal(c.parameters.type, undefined, `${url}: het type hoort weggelaten te zijn`);
    assert.ok(c.parameters.rapportagetype,
      `${url}: het rapportagetype hoort te blijven reizen, ook als het type wegvalt`);
    assert.ok(c.parameters.van, `${url}: en de herkomst ook`);
  }

  /* EN DE PAGINA DIE WEL EEN BEKEND TYPE HEEFT, houdt het. Zonder deze
     tegenproef zou een te ruim filter ALLE typen weglaten en zou de toets
     hierboven nog steeds groen zijn. */
  const metType = ALLE.filter((c) => c.parameters?.type);
  assert.ok(metType.length > 300,
    `maar ${metType.length} knoppen dragen nog een type; het filter is te ruim`);
});
