/* ============================================================================
   REPORT ENGINE — LICENTIEPOORT OP HET GERENDERDE DOCUMENT
   ----------------------------------------------------------------------------
   WAAROM DEZE POORT BESTAAT. Een onafhankelijke beoordelaar vond vijf
   licentiefouten in een rapport waarvan de keten PASS gaf: een ontbrekende
   3DBAG-credit, een bron die als klantrapport-verboden staat maar toch
   rendert, een CC BY-bron zonder naamsvermelding, een herpublicatie onder de
   naam van de bron, en een verkeerd toegeschreven veld.

   Alle vier de taalpoorten (T1–T4) stonden groen, want die toetsen CLAIMS. De
   eindoordeelregel van de CLI keek alleen naar taalpoorten en de PDF-keuring.
   **Er was niets dat een ontbrekende bronvermelding tegenhield.**

   Dat is de klasse fout die zich herhaalt: een regel die alleen in een
   document staat, wordt een keer vergeten. Deze poort zet hem in code.

   DE VIJF CONTROLES

     L1  elke bron die in het document GEBRUIKT wordt, moet in RECHTEN staan
     L2  een bron met `klantrapport: false` mag nergens een waarde dragen
     L3  een bron met een verplichte `credit` moet die credit in het
         DOCUMENT hebben — niet in RECHTEN, niet in een register, maar in de
         tekst die de klant leest
     L4  elke FEITELIJKE WAARDE moet een bron kunnen bereiken
     L5  een EIGEN METING van een pagina is alleen geldig met haar URL en haar
         ophaaldatum in datzelfde document

   L3 is de controle die de gevonden fout had gevangen: `RECHTEN.drie_d_bag`
   had zijn creditveld, de dakmodule rendeerde hem, en de gebouwkenmerkenmodule
   gebruikte 3DBAG-data zonder hem.

   ────────────────────────── WAAROM L4 ERBIJ IS GEKOMEN ─────────────────────
   GEMETEN op 3 december 2026. Een rapportobject met één GEREED-module,
   `bronnen: []` en vijf verzonnen getallen — dakoppervlak, aantal panelen,
   jaaropbrengst, aansluitwaarde, terugverdientijd — kwam door ALLE poorten:
   taal PASS, licentie "PASS (0 bronnen)", lek PASS. De sectie "Gebruikte
   bronnen" rendeerde met een koprij en nul rijen.

   DAT IS GEEN TOEVAL MAAR DE VORM VAN L1 TOT L3: alle drie toetsen bronnen die
   GENOEMD worden. Nul genoemde bronnen was daarmee het GEMAKKELIJKSTE pad door
   de poort, want `ok: bevindingen.length === 0`.

   DE REPARATIE IS GEEN NIEUWE VORM. Zij staat twee keer in deze repo, en beide
   keren niet aan de klantrapportkant:

     scripts/authority/producten/licentiepoort.mjs  weigert een product zonder
       bronopgave met "een informatieproduct zonder bronopgave is geen product
       maar een bewering"
     scripts/seo/lib/commerciele-intentie.mjs       eist dat een sectie met een
       meetwaarde in diezelfde sectie een zichtbare bron draagt

   WAT L4 EEN WAARDE NOEMT, en dat is op de VELDEN en niet op `soort`: een
   kenmerkregel met een gevulde `waarde`, een rekenstap met een `getal`, een
   tabelrij, een kpi. Een nieuwe bloksoort die een van die vier velden gebruikt,
   valt daarmee automatisch onder L4.

   WAT L4 NIET KAN ZIEN, eerlijk opgeschreven: een `grafiek`-blok draagt zijn
   getallen in een al gerenderde SVG-string en heeft geen datavelden. De poort
   kan daar een staafdiagram van gemeten bouwjaren niet onderscheiden van de
   procestijdlijn van de vervolgstappenmodule, die niets over dit pand beweert.
   Gemeten: 18 grafiekblokken in de uitgeleverde set, 10 van hen die
   procestijdlijn. Een poort die daarop vuurt, laat de module-auteur een bron
   bijschrijven die er niet is — en dat is het tegendeel van wat L4 doet. Dit
   gat sluit pas met een datalaag in het blokcontract, en dat valt buiten dit
   bestand.

   L4 BETEKENT NIET DAT ELKE CLAIM EEN BRON KAN KRIJGEN. Mist een rapportage een
   noodzakelijke bron, dan is de keuze: een rechtmatige ALTERNATIEVE bron, een
   expliciete ONZEKERHEID, de claim WEGLATEN, of uitsluitend de betreffende
   BEREKENING weigeren. De tweede en de derde dragen geen waarde en vuren hier
   dus niet — een voorbehoudblok zonder getal komt door L4 heen. Een bron
   VERZINNEN is geen van de vier.

   ────────────────────────── WAAROM L5 ERBIJ HOORT ──────────────────────────
   L1 slaat elke sleutel met een onderstreep over, want `_gebruiker` en
   `_eigen` dragen geen recht van een derde. Zonder L5 zou een derde
   onderstreepsleutel — `_gemeten_pagina`, voor een bron die GEEN post in
   RECHTEN heeft — een vrijbrief zijn: een naam verzinnen en L4 is tevreden.

   L5 maakt die sleutel zelfdragend: de naam moet een URL en een ophaaldatum
   bevatten, en beide moeten in het document staan dat de klant leest. Dat is
   dezelfde eis als L3 stelt aan een credit, en het is letterlijk de voorwaarde
   die `BUITEN_RECHTEN.transportvormenregister` in
   scripts/authority/producten/licentiepoort.mjs stelt: de URL en de
   ophaaldatum eronder, en nooit een samenvatting die als uitspraak van de bron
   kan lezen.
   ========================================================================== */
import { RECHTEN } from './bronnen.mjs';
import { MODULESTATUS } from './modules.mjs';

/**
 * Van een bronnaam zoals hij in het rapport staat naar zijn sleutel in RECHTEN.
 * De namen in het rapport zijn leesbaar ('PDOK BAG WFS (bag:pand)'); RECHTEN
 * is per bron gesleuteld. Deze tabel is de enige plek waar die twee elkaar
 * raken, en een onbekende bronnaam is een BEVINDING en geen stilte.
 */
export const BRONSLEUTEL = [
  /* ==========================================================================
     EERST, EN DAT IS GEEN SMAAKKWESTIE — EEN PAGINA DIE WIJ ZELF HEBBEN GEMETEN
     --------------------------------------------------------------------------
     Voor sommige bronnen is er GEEN post in RECHTEN en is er ook geen
     licentieverklaring gemeten. Het transportvormenregister
     (`data/netbeheerders/transportvormen.json`) is daarvan het gemeten geval:
     39 posten, elk met `bron.url`, `bron.opgehaald`, `http_status` en `bytes`,
     en nul posten met een licentie. De enige vastgelegde rechtspositie staat
     als `BUITEN_RECHTEN.transportvormenregister` in
     scripts/authority/producten/licentiepoort.mjs, met `uitkomst: ONBEVESTIGD`,
     `publiek: false` en `credit: null`.

     ZO'N BRON MAG NIET OP EEN REGISTERPATROON VALLEN. Die Authority-post
     waarschuwt er bij naam voor: `sleutelVoor()` zou "transportvormenregister
     van de netbeheerders" via `/netbeheerder/i` op `netbeheerder_register`
     laten vallen, en dan stond de licentie van de GEBIEDENafleiding onder de
     voorwaarden van een netbeheerderpagina. Dat is de mis-toeschrijving
     waarvoor L1 bestaat.

     DAAROM STAAT DIT PATROON VOORAAN, en daarom is het ANKEREND: alleen een
     naam die begint met "Eigen meting van de pagina " gevolgd door een
     http-URL komt hier uit. "Eigen meting van de pagina van Stedin" niet — dan
     is er niets na te gaan, en dan hoort L1 te vuren.

     EN DAAROM IS ER L5. Deze sleutel begint met een onderstreep, dus L1 slaat
     hem over; zonder L5 was dat een vrijbrief. L5 eist de URL én de
     ophaaldatum in het document dat de klant leest. */
  [/^eigen meting van de pagina https?:\/\/\S+/i, '_gemeten_pagina'],
  [/3dbag/i, 'drie_d_bag'],
  [/pvgis/i, 'pvgis'],
  [/bag wfs|bag:pand|bag:verblijfsobject|basisregistratie adressen/i, 'pdok_bag_wfs'],
  [/locatieserver/i, 'pdok_locatieserver'],
  [/bestuurlijke gebieden/i, 'bestuurlijke_gebieden'],
  /* VOOR de algemene cbs-regel. 'CBS Gebiedsindelingen' zou anders op `cbs`
     uitkomen — de OData-statistiektabellen — en dan stond er de verkeerde
     licentie onder een kaartlaag. Volgorde is hier betekenis. */
  [/gebiedsindelingen/i, 'cbs_gebiedsindelingen'],
  [/\bcbs\b/i, 'cbs'],
  [/netbeheerder/i, 'netbeheerder_register'],
  [/projectregister/i, 'projecten_eigen'],
  /* De wetgevingsmodule noemt de regeling bij naam met het achtervoegsel
     '(wetgeving, …)'. Dat achtervoegsel is de sleutel: zonder vaste vorm zou
     elke nieuwe regeling een eigen patroon vragen. */
  [/\(wetgeving,/i, 'wetten_overheid'],
  /* NA de wetgevingsregel, en dat is geen smaakkwestie.
     De initiatievenmodule noemt haar bron per publicatie: 'KOOP SRU
     (officiële publicaties, Gemeenteblad)'. Zonder dit patroon herkent L1 die
     naam niet en weigert hij ELK document waarin een initiatief staat —
     gemeten op Twenterand.

     Maar de wetgevingsmodule schrijft 'Besluit activiteiten leefomgeving
     (wetgeving, geraadpleegd via KOOP)', en daar staat het woord KOOP óók in.
     Stond dit patroon ervóór, dan kreeg de wettekst de licentie van de
     bekendmakingen in plaats van die van wetten.overheid.nl. Dat is precies
     gebeurd toen dit patroon werd toegevoegd, en het is hier gemeten: vijf
     wetgevingsbronnen in 23 rapportages sloegen om naar koop_sru.

     BRONSLEUTEL wordt op volgorde doorlopen en de eerste treffer wint. Een
     specifieker patroon hoort dus eerder. */
  [/\bkoop\b|repository\.overheid\.nl|officiële (publicaties|bekendmakingen)/i, 'koop_sru'],
  /* VOOR de RVO-regel, en dat is dezelfde ordeningsval als die hierboven voor
     KOOP en de wetgeving is opgeschreven — nu met een gemeten gevolg dat de
     verkeerde kant op valt.

     GEMETEN op 3 december 2026: `sleutelVoor('EP-Online (RVO)')` gaf
     `rvo_subsidies`, want `/\brvo\b/` stond ervóór. `RECHTEN.ep_online` staat
     op `klantrapport: false` en `RECHTEN.rvo_subsidies` op
     `klantrapport: true`. Een VERBODEN bron werd dus gelezen als een
     TOEGESTANE zodra haar naam het woord RVO bevatte — en de eigen canonieke
     naam in deze repo is `integratiebeheer.mjs: 'EP-Online (RVO) —
     energielabels'`.

     Vandaag levert EP-Online in fase 1 nul waarden, dus het gat was latent.
     Een latent gat in een licentiepoort is er een die wacht op de eerste
     energielabelwaarde. */
  [/ep-online/i, 'ep_online'],
  [/\brvo\b|sprila/i, 'rvo_subsidies'],
  [/capaciteitskaart/i, 'capaciteitskaart'],
  [/ibis/i, 'ibis'],
  /* Gegevens die de AANVRAGER zelf heeft aangeleverd. Die horen niet in
     RECHTEN: het gebruiksrecht volgt uit het aanleveren zelf en niet uit een
     licentie van een registerhouder, en een post in RECHTEN zou dode
     configuratie zijn — wie daar `klantrapport: false` zet, verandert niets,
     want L1 slaat elke sleutel met een onderstreep over.

     De objectlijst van een portefeuillerapportage valt hieronder. Wat NIET
     hieronder valt, is een gegeven dat wij bij een register hebben opgehaald
     omdat de klant ons het adres gaf: dat is een registergegeven en draagt de
     licentie van dat register. */
  [/door u opgegeven|door de aanvrager|uw objectlijst|objectlijst van/i, '_gebruiker'],
  /* EIGEN REDENERING. Een aanname, een berekening of een BEOORDELING van
     Vibe Energy zelf. Daar rust geen recht van een derde op, en de bron is
     navolgbaar omdat de redenering in het document staat.
     `eigen beoordeling` is er bijgekomen toen de kansenmatrix uitsluitingen
     ging tonen: "dit hoeft u niet" is geen meting en geen berekening maar
     ons oordeel, en dat hoort als zodanig benoemd te worden. */
  [/aanname van vibe|berekend uit de stappen|eigen berekening|eigen beoordeling van vibe/i, '_eigen'],
];

export function sleutelVoor(bronnaam) {
  const n = String(bronnaam || '');
  for (const [patroon, sleutel] of BRONSLEUTEL) if (patroon.test(n)) return sleutel;
  return null;
}

/**
 * Een bronnaam zoals de poort hem leest, of `''` wanneer er geen naam is.
 *
 * EEN LEGE, AFWEZIGE OF NULL-BRON IS GEEN BRON. Hier stond
 * `if (bron) uit.push(...)`, en dat liet een regel met `bron: ''`,
 * `bron: null` of zonder bronveld STIL wegvallen: ongetoetst, geen bevinding,
 * en `ok: true`. Een afwezige rechtwaarde viel daarmee OPEN, en dat is de
 * verkeerde kant om voor een poort. De aanwezigheid van een naam is nu een
 * uitkomst waar L4 op rekent, niet een stilte.
 */
function bronnaam(bron) {
  return typeof bron === 'string' ? bron.trim() : '';
}

/** Draagt dit veld een feitelijke waarde? `0` en `false` zijn waarden. */
function heeftWaarde(v) {
  if (v == null) return false;
  if (typeof v === 'string') return v.trim() !== '';
  return true;
}

/**
 * Het rapportobject uiteengelegd in wat de vijf controles nodig hebben.
 *
 *   gebruikt      bronnamen die een WAARDE dragen        → L1, L2, L3, L5
 *   vermeldingen  bronnamen van een module ZONDER waarde → L1
 *   zonderBron    waardeplekken die geen bron bereiken   → L4
 *
 * WAAROM `vermeldingen` EEN EIGEN CATEGORIE IS. Een module die zegt "wij
 * hebben dit niet", noemt zijn bron wél maar publiceert er niets uit. Die mag
 * geen L2-overtreding zijn — anders wordt de poort afgezet. Maar hij mag ook
 * niet onzichtbaar blijven: `render.mjs` vult de tabel "Gebruikte bronnen" uit
 * `m.bronnen` ZONDER naar de status te kijken, dus die naam staat in het
 * klantdocument. Daarom gaat een vermelding wél door L1 (de naam moet bekend
 * zijn) en niet door L2 (er is geen waarde gepubliceerd).
 *
 * EN DE UITZONDERING IS SMAL, met TWEE voorwaarden samen: de module staat NIET
 * op GEREED, EN zij draagt geen enkel waardedragend blok. Een GEREED-module
 * gaat altijd volledig door L1, L2 en L3, ook wanneer haar blokken geen
 * machineleesbare waarde dragen — GEREED betekent dat zij iets publiceert, en
 * een voorbehoudtekst kan een uitspraak in woorden zijn. Gemeten wat er
 * gebeurt zonder die tweede voorwaarde: de gebiedsrapportage Arnhem ging van
 * 9 naar 6 getoetste bronsleutels, en dat zijn drie bronnen die niet meer door
 * L2 en L3 kwamen. Een poort die bij een reparatie minder gaat meten, is geen
 * reparatie.
 *
 * WAT HIER WEG IS: `if (m.status === MODULESTATUS.LEEG) continue`. Die ene
 * regel maakte de STATUS beslissend in plaats van de INHOUD, en dus kon een
 * module op LEEG, GEWEIGERD of NIET_RELEVANT blokken met waarden dragen die
 * nergens langs kwamen. Gemeten op de uitgeleverde set: alle drie de
 * LEEG-modules hebben nul blokken, dus deze verscherping keurt daar niets af.
 */
function ontleed(rapport) {
  const gebruikt = [];
  const vermeldingen = [];
  const zonderBron = [];

  for (const m of rapport.modules || []) {
    const sleutel = m.sleutel || '(module zonder sleutel)';
    const moduleBronnen = (m.bronnen || []).map(bronnaam).filter(Boolean);
    const dekt = moduleBronnen.length > 0;
    let moduleHeeftWaarde = false;

    const mist = (waar, wat) => {
      if (!dekt) zonderBron.push({ waar, wat });
    };

    for (const [i, b] of (m.blokken || []).entries()) {
      const blok = `${sleutel}.blok${i}`;
      let blokHeeftWaarde = false;

      for (const r of b.regels || []) {
        const bron = bronnaam(r.bron);
        const waar = `${blok}.${r.label ?? '(regel zonder label)'}`;
        if (bron) gebruikt.push({ bron, waar });
        if (!heeftWaarde(r.waarde)) continue;
        blokHeeftWaarde = true;
        if (!bron) mist(waar, `de kenmerkregel '${r.label ?? '(zonder label)'}' draagt een waarde`);
      }

      /* `if (s.getal != null)` STOND HIER, en maakte het toetsen van een stap
         afhankelijk van een getal. Een rekenstap die in woorden een uitspraak
         van een bron weergeeft — "het label is C volgens EP-Online" — viel
         daarmee buiten elke controle. Een bron die een stap draagt, wordt nu
         getoetst; de waardeplicht hangt nog wél aan het getal, want een stap
         zonder getal beweert geen cijfer. */
      for (const s of b.stappen || []) {
        const bron = bronnaam(s.bron);
        const waar = `${blok}.${s.wat ?? '(stap zonder naam)'}`;
        if (bron) gebruikt.push({ bron, waar });
        if (s.getal == null) continue;
        blokHeeftWaarde = true;
        if (!bron) mist(waar, `de rekenstap '${s.wat ?? '(zonder naam)'}' draagt een getal`);
      }

      /* TABELRIJEN EN KPI'S HEBBEN GEEN EIGEN BRONVELD, en dat is hun
         contract: zij dragen hun bron in `m.bronnen`. Precies daardoor vielen
         zij buiten de poort — gemeten: 575 tabelrijen in de kernmodules van de
         uitgeleverde set waarvan `gebruikteBronnen()` er geen enkele zag. */
      const rijen = (b.rijen || []).filter((r) => (r || []).some(heeftWaarde)).length;
      if (rijen) {
        blokHeeftWaarde = true;
        mist(blok, `${rijen} tabelrij(en) onder "${b.kop ?? 'zonder kop'}"`);
      }
      const kpis = (b.kpis || []).filter((k) => heeftWaarde(k?.waarde)).length;
      if (kpis) {
        blokHeeftWaarde = true;
        mist(blok, `${kpis} kerncijfer(s) onder "${b.kop ?? 'zonder kop'}"`);
      }

      if (blokHeeftWaarde) moduleHeeftWaarde = true;
    }

    const publiceert = moduleHeeftWaarde || m.status === MODULESTATUS.GEREED;
    const doel = publiceert ? gebruikt : vermeldingen;
    for (const b of moduleBronnen) doel.push({ bron: b, waar: `${sleutel}.bronnen` });
  }

  return { gebruikt, vermeldingen, zonderBron };
}

/** Elke bronnaam die in het rapportobject een WAARDE draagt, met vindplaats. */
export function gebruikteBronnen(rapport) {
  return ontleed(rapport).gebruikt;
}

/** Alle tekst van het gerenderde document, voor de creditcontrole. */
function documenttekst(html) {
  return String(html || '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ');
}

/**
 * Toetst een rapportobject plus het gerenderde document.
 * @param {object} rapport
 * @param {string} html  het gerenderde document; zonder dit kunnen L3 en L5
 *                       niet draaien
 * @returns {{ok: boolean, bevindingen: Array, bronnen: string[],
 *            getoetst: number, gemeten: object}}
 */
export function toetsLicenties(rapport, html = null) {
  const bevindingen = [];
  const { gebruikt, vermeldingen, zonderBron } = ontleed(rapport);
  const perSleutel = new Map();
  const eigenMetingen = [];
  /* Eén keer platslaan voor L3 en L5. Dit is op een kernrapport een string van
     ruim honderd kilobyte; twee keer hetzelfde werk doen is hier zichtbaar. */
  const tekst = html === null ? null : documenttekst(html);

  /* ---- L1 · kent RECHTEN deze bron? ----
     Ook de VERMELDINGEN gaan hierlangs: hun naam staat in het klantdocument,
     dus een onbekende naam is daar net zo goed een bevinding. */
  for (const { bron, waar, vermelding } of [
    ...gebruikt,
    ...vermeldingen.map((v) => ({ ...v, vermelding: true })),
  ]) {
    const sleutel = sleutelVoor(bron);
    if (!sleutel) {
      bevindingen.push({
        code: 'L1', ernst: 'BLOKKEREND', bron, waar,
        waarom: 'deze bron staat niet in RECHTEN, dus zijn gebruiksrecht is niet vastgelegd',
      });
      continue;
    }
    if (sleutel === '_gemeten_pagina') { eigenMetingen.push({ bron, waar }); continue; }
    if (sleutel.startsWith('_')) continue; // eigen gegeven of gebruikersinvoer
    /* Een vermelding draagt geen waarde en gaat dus niet door L2 en L3. */
    if (vermelding) continue;
    if (!perSleutel.has(sleutel)) perSleutel.set(sleutel, []);
    perSleutel.get(sleutel).push(waar);
  }

  /* ---- L2 · mag deze bron in een klantrapport? ---- */
  for (const [sleutel, plekken] of perSleutel) {
    const r = RECHTEN[sleutel];
    if (!r) {
      bevindingen.push({
        code: 'L1', ernst: 'BLOKKEREND', bron: sleutel, waar: plekken[0],
        waarom: `BRONSLEUTEL wijst naar '${sleutel}' maar dat staat niet in RECHTEN`,
      });
      continue;
    }
    if (!r.klantrapport) {
      bevindingen.push({
        code: 'L2', ernst: 'BLOKKEREND', bron: sleutel, waar: plekken.join(', '),
        waarom: `deze bron staat op klantrapport: false — ${r.licentie}`,
      });
    }
  }

  /* ---- L3 · staat de verplichte bronvermelding in het DOCUMENT? ---- */
  if (tekst !== null) {
    for (const [sleutel, plekken] of perSleutel) {
      const r = RECHTEN[sleutel];
      const credit = r?.credit_print || r?.credit;
      if (!credit) continue;
      /* De kern van de creditregel, zonder leestekens die in HTML anders
         kunnen zijn gecodeerd. Een credit die half klopt is geen credit. */
      const kern = credit.split(/\s+[—-]\s+/)[0].trim();
      if (!tekst.includes(kern)) {
        bevindingen.push({
          code: 'L3', ernst: 'BLOKKEREND', bron: sleutel, waar: plekken.join(', '),
          waarom: `de verplichte bronvermelding "${kern}" staat niet in het document, ` +
            'terwijl gegevens van deze bron er wel in staan',
        });
      }
    }
  }

  /* ---- L4 · draagt elke feitelijke waarde een bron? ---- */
  for (const { waar, wat } of zonderBron) {
    bevindingen.push({
      code: 'L4', ernst: 'BLOKKEREND', bron: '(geen)', waar,
      waarom: `${wat}, en noemt geen bron — niet op de regel en niet op de module. Een `
        + 'rapportage zonder bronopgave is geen rapportage maar een bewering. Kies: een '
        + 'rechtmatige alternatieve bron, een expliciete onzekerheid, de claim weglaten, of '
        + 'uitsluitend deze berekening weigeren',
    });
  }

  /* ---- L5 · is een eigen meting na te gaan in DIT document? ----
     Dezelfde vorm als L3: zonder document kan deze controle niet draaien. */
  if (tekst !== null && eigenMetingen.length) {
    for (const { bron, waar } of eigenMetingen) {
      /* ALLE URL'S EN ALLE DATUMS, niet de eerste. Een naam die twee pagina's
         noemt en waarvan alleen de eerste wordt nagegaan, is een naam waarin
         de tweede gratis mee reist. */
      const urls = bron.match(/https?:\/\/[^\s),;]+/g) || [];
      const datums = bron.match(/\b20\d\d-\d\d-\d\d\b/g) || [];
      if (!urls.length || !datums.length) {
        bevindingen.push({
          code: 'L5', ernst: 'BLOKKEREND', bron, waar,
          waarom: 'een eigen meting draagt haar URL en haar ophaaldatum in haar naam; deze mist '
            + `${!urls.length ? 'de URL' : 'de ophaaldatum'}`,
        });
        continue;
      }
      const mist = [];
      for (const url of new Set(urls)) if (!tekst.includes(url)) mist.push(`de URL ${url}`);
      for (const datum of new Set(datums)) if (!tekst.includes(datum)) mist.push(`de ophaaldatum ${datum}`);
      if (mist.length) {
        bevindingen.push({
          code: 'L5', ernst: 'BLOKKEREND', bron, waar,
          waarom: `${mist.join(' en ')} staat niet in het document, terwijl deze bron er een `
            + 'uitspraak in draagt. Voor deze bron is geen gebruiksrecht vastgelegd; het enige wat '
            + 'haar navolgbaar maakt, is de pagina en de datum waarop wij haar hebben gelezen',
        });
      }
    }
  }

  return {
    ok: bevindingen.length === 0,
    bevindingen,
    bronnen: [...perSleutel.keys()].sort(),
    getoetst: gebruikt.length,
    /* Wat de poort heeft GEZIEN, zodat een PASS narekenbaar is. Een "PASS (0
       bronnen)" op nul waardeplekken en een PASS op 215 getoetste plekken zijn
       niet dezelfde uitslag, en tot vandaag stonden ze er hetzelfde. */
    gemeten: {
      waardeplekken: gebruikt.length + zonderBron.length,
      vermeldingen: vermeldingen.length,
      eigen_metingen: eigenMetingen.length,
      zonder_bron: zonderBron.length,
    },
  };
}
