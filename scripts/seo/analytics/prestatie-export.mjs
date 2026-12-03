#!/usr/bin/env node
/* ============================================================================
   VIBE ENERGY — LEZER VOOR HISTORISCHE PRESTATIE-EXPORTS (SEARCH CONSOLE + GA4)
   ----------------------------------------------------------------------------
     node scripts/seo/analytics/prestatie-export.mjs <export.csv> [meer.csv ...]

     --totaal <n>   het GEZAGHEBBENDE totaal voor deze export, overgenomen uit
                    het overzicht van de interface waar hij uit komt
     --json         de volledige uitkomst als JSON
     --help         de herkende profielen en kolomnamen

   WAAROM DIT BESTAAT, EN WAAROM HET NIET DE BESTAANDE IMPORTER IS

   `scripts/seo/gsc-import.mjs` leest de INDEXERINGSexport: de lijst
   niet-gevonden URL's. Hij kent ook een profiel `prestaties`, en dat profiel
   blijft daar staan — het schrijft naar `gsc_inventaris` in
   `data/seo/historische-urls.json` en dat is een URL-inventaris, geen
   verkeersreeks.

   Deze lezer doet iets anders: hij koppelt een LANDINGSPAGINA uit een
   prestatie-export aan de rapportage-aanvragen in de opslag. Daarvoor is GA4
   nodig naast Search Console, en GA4-kolomnamen horen niet in de
   indexeringsimporter — zie de toelichting bij `normaliseerKop` daar.

   WAT ER WEL IS HERGEBRUIKT, en dat is alles wat met lezen te maken heeft:
   `leesCsv()` (RFC 4180), `kiesScheiding()`, `geheelGetal()`, `kommaGetal()`,
   `normaliseerUrl()`, `normaliseerKop()` en `GSC_AFKAPGRENS` komen letterlijk
   uit `../gsc-import.mjs`. Er staat hier geen tweede CSV-ontleder en geen
   tweede URL-normalisatie.

   HEADERGESTUURD EN WEIGEREND BIJ TWIJFEL — dezelfde regel als daar

   De kolomnamen hieronder zijn INFERRED. Niemand in dit project heeft een
   echte Search Console-prestatie-export of een echte GA4-export gezien; de
   lijst dekt de Nederlandse en de Engelse interface en de vormen die Excel en
   Spreadsheets ervan maken. Herkent deze lezer de kopregel niet, dan WEIGERT
   hij en drukt hij de gevonden kopregel letterlijk af. Raden is hier erger dan
   weigeren: een verkeerd gelezen kolom levert verkeerscijfers onder de
   verkeerde pagina, en daar wordt vervolgens besloten waar het
   publicatiebudget naartoe gaat.

   ELKE TELLING IS EEN ONDERGRENS, TENZIJ ER EEN GEZAGHEBBEND TOTAAL IS

   Overgenomen uit `gsc-import.mjs`, en hier om twee REDENEN die apart gemeten
   zijn:

     1. DE RIJGRENS. De indexeringsexport kapt op `GSC_AFKAPGRENS` (1.000) af.
        Voor het tabblad Prestaties is diezelfde grens INFERRED en niet
        gemeten; voor een GA4-export is in deze sessie GEEN grens gemeten, en
        daarom staat `GA4_AFKAPGRENS` op null MET die reden, niet op een
        geschat getal.
     2. DE NULDREMPEL. `intelligence/docs/R2-GSC-TOEGANG.md` §6 stelt vast:
        "De GSC-export bevat alleen rijen met ≥ 1 vertoning." Een pagina die
        NIET in de export staat, heeft dus geen nul vertoningen — van die
        pagina is NIETS gemeten. Daarom draagt een ontbrekende pagina in de
        samenvoeging ONTBREEKT en nooit 0.
   ============================================================================ */
import { readFileSync, existsSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import {
  leesCsv, kiesScheiding, geheelGetal, kommaGetal, normaliseerUrl, normaliseerKop,
  GSC_AFKAPGRENS, HOOFDHOST,
} from '../gsc-import.mjs';

export { GSC_AFKAPGRENS, HOOFDHOST };

/* DE RIJGRENS VAN EEN GA4-EXPORT IS NIET GEMETEN, en daarom staat hier null en
   geen getal. Een geschatte grens zou in het rapport als een gemeten grens
   worden gelezen, en dan zou `afgekapt: false` kunnen opduiken op grond van
   een vergelijking met een verzonnen plafond. Met null is er precies één
   gevolg: een GA4-export is ALTIJD afgekapt tenzij de eigenaar een
   gezaghebbend totaal meegeeft dat gelijk is aan het aantal rijen. */
export const GA4_AFKAPGRENS = null;
export const GA4_AFKAPGRENS_REDEN =
  'de rijgrens van een GA4-export is in deze sessie niet gemeten; daarom is een GA4-export '
  + 'altijd ONDERGRENS tenzij er een gezaghebbend totaal (--totaal) bij is dat gelijk is aan '
  + 'het aantal ingelezen rijen';

/* ============================================================== KOLOMNAMEN ===
   INFERRED, niet gemeten. Elke naam hieronder is een naam die wij HERKENNEN.
   Staat de echte naam er niet bij, dan weigert deze lezer met de gevonden
   kopregel erbij — dan is deze lijst te smal en moet hij worden aangevuld met
   de ECHTE naam, niet omzeild.
   ========================================================================== */
export const KOLOMNAMEN = Object.freeze({
  /* De pagina. Search Console noemt dit op het tabblad Pagina's "Bovenste
     pagina's"; GA4 noemt het "Bestemmingspagina" of "Landingspagina". */
  pagina: [
    'url', 'urls', "url's", 'volledige url', 'page', 'pages', 'pagina', "pagina's",
    "bovenste pagina's", 'bovenste paginas', 'top pages', "belangrijkste pagina's",
    "meest voorkomende pagina's", 'adres', 'address',
    'landingspagina', 'landing page', 'bestemmingspagina',
    'landing page + query string', 'landingspagina + queryreeks',
    'landingspagina + zoekreeks', 'paginapad', 'page path',
    'paginapad en queryreeks', 'page path and query string',
    'paginapad + queryreeks', 'page path + query string',
    'paginapad en schermklasse', 'page path and screen class',
  ],
  /* Search Console-maten. */
  klikken: ['clicks', 'klikken', 'aantal klikken', 'totaal aantal klikken', 'total clicks'],
  vertoningen: [
    'impressions', 'vertoningen', 'weergaven in de zoekresultaten', 'aantal vertoningen',
    'totaal aantal vertoningen', 'total impressions',
  ],
  ctr: [
    'ctr', 'klikfrequentie', 'doorklikratio', 'click through rate', 'clickthrough rate',
    'gemiddelde ctr', 'average ctr', 'gem. ctr',
  ],
  positie: ['position', 'positie', 'average position', 'gemiddelde positie', 'gem. positie'],
  /* GA4-maten. */
  sessies: ['sessions', 'sessies', 'aantal sessies', 'sessies totaal'],
  gebruikers: [
    'users', 'gebruikers', 'totaal aantal gebruikers', 'total users',
    'actieve gebruikers', 'active users', 'nieuwe gebruikers', 'new users',
  ],
  weergaven: [
    'views', 'weergaven', 'paginaweergaven', 'page views', 'pageviews',
    'screen page views', 'weergaven van pagina of scherm',
  ],
  betrokken_sessies: ['engaged sessions', 'sessies met betrokkenheid', 'betrokken sessies'],
  conversies: [
    'conversions', 'conversies', 'key events', 'belangrijke gebeurtenissen',
    'aantal belangrijke gebeurtenissen', 'key event count',
  ],
  gebeurtenissen: ['event count', 'gebeurtenissen', 'aantal gebeurtenissen', 'events'],
  /* De kanaalgroep. Onmisbaar om ORGANISCH verkeer van de rest te scheiden —
     §54 vraagt naar organische acquisitie, niet naar alle sessies. */
  kanaal: [
    'session default channel group', 'session default channel grouping',
    'standaardkanaalgroepering van sessie', 'sessiekanaalgroepering',
    'standaard kanaalgroepering', 'default channel group', 'default channel grouping',
    'kanaalgroepering', 'channel group',
  ],
  /* De periode, als de export hem per rij draagt. */
  datum: ['date', 'datum', 'dag', 'day', 'maand', 'month', 'week'],
  /* Een zoekterm. Een prestatie-export op het tabblad ZOEKOPDRACHTEN draagt
     deze kolom en GEEN pagina — dat is een eigen profiel, want een zoekterm
     koppelt niet aan een landingspagina en mag er dus ook niet aan worden
     gekoppeld. */
  zoekterm: ['query', 'queries', 'zoekopdracht', 'zoekopdrachten', 'zoekterm', 'zoektermen', 'search query'],
});

/* ================================================================ PROFIELEN ===
   De volgorde is betekenisvol, net als in `gsc-import.mjs`: het profiel dat
   NIET bruikbaar is staat vooraan, zodat een export die alleen zoektermen
   draagt niet als een pagina-export wordt gelezen. Een kolomnaam als
   "Pagina's" komt in beide interfaces voor en betekent niet overal hetzelfde.
   ========================================================================== */
export const PROFIELEN = Object.freeze([
  {
    naam: 'gsc-prestaties-zoekopdrachten',
    bron: 'SEARCH_CONSOLE',
    omschrijving: "Prestaties, tabblad Zoekopdrachten: zoektermen met klikken en vertoningen, ZONDER pagina.",
    bruikbaar: false,
    nodig: ['zoekterm'],
    verboden: ['pagina'],
    weigering:
      'Dit is het tabblad Zoekopdrachten. Het draagt zoektermen en geen landingspagina, dus er is '
      + 'geen pagina om een aanvraag aan te koppelen. Search Console geeft die koppeling ook niet: '
      + 'een zoekterm en een pagina staan in twee aparte tabbladen en de kruistabel zit niet in de '
      + "export. Gebruik het tabblad Pagina's voor de attributie; deze export is bruikbaar voor "
      + 'zoekintentie en NIET voor pagina-attributie.',
  },
  {
    naam: 'gsc-prestaties-paginas',
    bron: 'SEARCH_CONSOLE',
    omschrijving: "Prestaties, tabblad Pagina's: pagina met klikken, vertoningen, CTR en positie.",
    bruikbaar: true,
    nodig: ['pagina', 'vertoningen'],
    /* GEEN EXTRA EIS BOVEN pagina + vertoningen, en dat is bijgesteld na een
       eigen proef. De eerste versie eiste daarnaast minstens een van klikken,
       CTR of positie. Gevolg: een export uit het tabblad Pagina's waarin de
       eigenaar alleen vertoningen had aangevinkt, werd geweigerd als ONBEKENDE
       KOPREGEL — en dat is een onware reden, want de kopregel was volkomen
       herkenbaar.

       DE VEILIGHEID ZIT NIET IN DEZE EIS MAAR IN TWEE ANDERE SLOTEN:
       `normaliseerUrl()` weigert elke cel die geen URL of pad is, en de derde
       slotcontrole weigert de hele export zodra de paginakolom meer onleesbare
       dan leesbare waarden levert. Een overzichtsblad met tellingen in de
       kolom "Pagina's" loopt daarop vast met een reden die de lezer naar de
       juiste handeling stuurt. */
    minstens_een_van: [],
    verboden: ['sessies', 'gebruikers', 'weergaven'],
    afkapgrens: GSC_AFKAPGRENS,
    afkapgrens_herkomst: 'INFERRED — overgenomen uit GSC_AFKAPGRENS in scripts/seo/gsc-import.mjs',
  },
  {
    naam: 'ga4-landingspaginas',
    bron: 'GA4',
    omschrijving: 'GA4, bestemmings-/landingspagina met sessies, gebruikers of weergaven.',
    bruikbaar: true,
    nodig: ['pagina'],
    minstens_een_van: ['sessies', 'gebruikers', 'weergaven', 'betrokken_sessies', 'conversies', 'gebeurtenissen'],
    verboden: ['vertoningen'],
    afkapgrens: GA4_AFKAPGRENS,
    afkapgrens_herkomst: GA4_AFKAPGRENS_REDEN,
  },
]);

/** Welke logische velden zitten in deze kopregel, en in welke kolom? */
export function duidKopregel(kopcellen) {
  const kolomVan = {};
  kopcellen.forEach((cel, i) => {
    const n = normaliseerKop(cel);
    if (!n) return;
    for (const [veld, namen] of Object.entries(KOLOMNAMEN)) {
      if (namen.includes(n) && kolomVan[veld] === undefined) kolomVan[veld] = i;
    }
  });
  return kolomVan;
}

export function kiesProfiel(kolomVan) {
  for (const p of PROFIELEN) {
    const heeftNodig = p.nodig.every((v) => kolomVan[v] !== undefined);
    const heeftEen = !p.minstens_een_van?.length || p.minstens_een_van.some((v) => kolomVan[v] !== undefined);
    const geenVerbodene = (p.verboden || []).every((v) => kolomVan[v] === undefined);
    if (heeftNodig && heeftEen && geenVerbodene) return p;
  }
  return null;
}

/* ======================================================= DE AANLOOPREGELS ===
   Een GA4-CSV begint met commentaarregels die met `#` beginnen: de
   rapportnaam, de periode, de property. Dit is INFERRED gedrag — in deze
   sessie is geen echte GA4-export gelezen — maar het overslaan ervan kan NOOIT
   een stil verkeerde inlezing opleveren: er wordt daarna nog steeds een
   HERKENDE kopregel geëist, en zonder die kopregel weigert deze lezer.

   De overgeslagen regels worden WEL bewaard en teruggegeven, want ze dragen de
   periode van de export en dat is precies wat een lezer moet weten voordat hij
   een getal gebruikt.
   ========================================================================== */
export function splitsAanloop(rijen) {
  const aanloop = [];
  let i = 0;
  while (i < rijen.length) {
    const eerste = String(rijen[i][0] ?? '').trim();
    const leeg = rijen[i].every((c) => String(c ?? '').trim() === '');
    if (!eerste.startsWith('#') && !leeg) break;
    aanloop.push(rijen[i].join(' ').trim());
    i += 1;
  }
  return { aanloop, rest: rijen.slice(i) };
}

/* ============================================= RIJEN DIE GEEN PAGINA ZIJN ===
   Een export sluit vaak af met een totaalrij, en GA4 schrijft `(not set)` of
   `(other)` waar een dimensie ontbreekt. Die rijen zijn GEEN fout en ook geen
   pagina: zij worden apart geteld met hun letterlijke waarde erbij, zodat de
   derde slotcontrole ("meer onleesbare dan leesbare waarden") niet afgaat op
   iets wat we herkennen.

   INFERRED, en het staat hier als een KORTE lijst met opzet: alles wat niet in
   deze lijst staat en geen URL of pad is, wordt GEWEIGERD en niet stilgezwegen.
   ========================================================================== */
export const BEKENDE_NIET_PAGINAS = Object.freeze([
  'totaal', 'totals', 'total', 'totalen', 'eindtotaal', 'grand total',
  '(not set)', '(niet ingesteld)', '(other)', '(overig)', '(overige)',
]);

const isBekendeNietPagina = (ruw) => BEKENDE_NIET_PAGINAS.includes(
  String(ruw ?? '').trim().replace(/^["']|["']$/g, '').toLowerCase(),
);

/* ==================================================== DE EXPORT INLEZEN === */
/**
 * Leest één prestatie-export.
 *
 * @param {string} pad        het CSV-bestand
 * @param {object} [opties]
 * @param {number|null} [opties.totaal]  het gezaghebbende totaal, als de
 *        eigenaar dat uit het overzicht van de interface heeft meegenomen
 * @returns {object} `{ok:true, ...}` of `{ok:false, weigering, kopregel}`
 */
export function leesPrestatieExport(pad, { totaal = null } = {}) {
  if (!existsSync(pad)) {
    return { ok: false, bestand: pad, weigering: `het bestand bestaat niet: ${pad}` };
  }
  const ruw = readFileSync(pad);

  /* EEN ZIP IS GEEN CSV, en de prestatie-export van Search Console is er een.
     Dezelfde weigering als in `gsc-import.mjs`, want het is dezelfde val. */
  if (ruw.length >= 2 && ruw[0] === 0x50 && ruw[1] === 0x4b) {
    return {
      ok: false,
      bestand: pad,
      weigering:
        'Dit is een ZIP-bestand. De Prestaties-export van Search Console is een ZIP met meerdere '
        + "CSV's erin. Pak hem uit en geef het bestand mee dat de pagina's bevat (meestal Pages.csv "
        + "of Pagina's.csv).",
    };
  }

  const tekst = ruw.toString('utf8').replace(/^﻿/, '');
  if (!tekst.trim()) return { ok: false, bestand: pad, weigering: 'het bestand is leeg' };

  /* Het scheidingsteken wordt gemeten op de eerste regel die GEEN aanloopregel
     is. Een GA4-aanloopregel als "# Start date: 20260101" bevat geen komma en
     zou de meting naar het verkeerde teken trekken. */
  const regels = tekst.split('\n');
  const eersteEcht = regels.find((r) => r.trim() !== '' && !r.trim().startsWith('#')) ?? regels[0];
  const { scheiding } = kiesScheiding(eersteEcht);

  const alleRijen = leesCsv(tekst, scheiding);
  if (!alleRijen.length) return { ok: false, bestand: pad, weigering: 'geen leesbare rijen gevonden' };

  const { aanloop, rest } = splitsAanloop(alleRijen);
  if (!rest.length) {
    return {
      ok: false,
      bestand: pad,
      weigering: `het bestand bevat alleen aanloopregels (${aanloop.length}) en geen kopregel`,
      aanloop,
    };
  }

  const kopcellen = rest[0];
  const kolomVan = duidKopregel(kopcellen);
  const profiel = kiesProfiel(kolomVan);
  const kopregel = kopcellen.join(scheiding === '\t' ? ' | ' : scheiding);

  if (!profiel) {
    return {
      ok: false,
      bestand: pad,
      kopregel,
      aanloop,
      onbekende_kop: true,
      weigering:
        'de kopregel is niet herkend; er wordt niet geraden. Hieronder staat wat er stond en wat '
        + 'deze lezer wel herkent',
      herkende_profielen: PROFIELEN.map((p) => ({ naam: p.naam, bron: p.bron, omschrijving: p.omschrijving, bruikbaar: p.bruikbaar })),
      herkende_kolomnamen: KOLOMNAMEN,
    };
  }
  if (!profiel.bruikbaar) {
    return {
      ok: false, bestand: pad, profiel: profiel.naam, bron: profiel.bron, kopregel, aanloop,
      weigering: profiel.weigering,
    };
  }

  const paginas = [];
  const geweigerd = [];
  const overgeslagen = [];
  const gezien = new Map();

  for (let i = 1; i < rest.length; i += 1) {
    const r = rest[i];
    const cel = (veld) => (kolomVan[veld] === undefined ? null : (r[kolomVan[veld]] ?? null));
    const paginaRuw = cel('pagina');

    if (isBekendeNietPagina(paginaRuw)) {
      overgeslagen.push({ regel: i + 1, waarde: String(paginaRuw).trim(), waarom: 'herkende niet-paginarij (totaalrij of lege dimensie)' });
      continue;
    }

    const n = normaliseerUrl(paginaRuw);
    if (!n.ok) {
      geweigerd.push({ regel: i + 1, bestand: basename(pad), ruw: paginaRuw, fout: n.fout });
      continue;
    }

    /* `null` BETEKENT NIET IN DE EXPORT, nooit 0. Een kolom die er niet staat
       levert null; een kolom die er staat met een lege cel levert ook null,
       want `geheelGetal('')` geeft null. Dat onderscheid is het hele punt van
       deze lezer: een GA4-export zonder vertoningenkolom mag nergens als
       "0 vertoningen" verschijnen. */
    const maat = (veld, lezer) => (kolomVan[veld] === undefined ? null : lezer(cel(veld)));

    const rij = {
      url: n.url,
      sleutel: n.sleutel,
      pad: n.pad,
      query: n.query,
      ruwe_url: n.ruwe_url,
      buiten_hoofdhost: n.buiten_hoofdhost,
      had_afsluitende_streep: n.had_afsluitende_streep,
      had_html_extensie: n.had_html_extensie,
      klikken: maat('klikken', geheelGetal),
      vertoningen: maat('vertoningen', geheelGetal),
      ctr: maat('ctr', kommaGetal),
      positie: maat('positie', kommaGetal),
      sessies: maat('sessies', geheelGetal),
      gebruikers: maat('gebruikers', geheelGetal),
      weergaven: maat('weergaven', geheelGetal),
      betrokken_sessies: maat('betrokken_sessies', geheelGetal),
      conversies: maat('conversies', geheelGetal),
      gebeurtenissen: maat('gebeurtenissen', geheelGetal),
      kanaal: kolomVan.kanaal === undefined ? null : (String(cel('kanaal') ?? '').trim() || null),
      datum: kolomVan.datum === undefined ? null : (String(cel('datum') ?? '').trim() || null),
      bronbestand: basename(pad),
      bronprofiel: profiel.naam,
      bronsysteem: profiel.bron,
    };

    /* Dubbele pagina's binnen één export zijn geen fout maar wel een feit:
       zij maken het verschil tussen "500 rijen" en "500 verschillende
       pagina's". Een export met een datumkolom heeft per definitie dubbele
       pagina's — dan worden de MATEN opgeteld en niet weggegooid, want anders
       verdwijnt het verkeer van alle dagen op één na. */
    const eerder = gezien.get(n.url);
    if (eerder) {
      eerder.rij_aantal += 1;
      for (const veld of ['klikken', 'vertoningen', 'sessies', 'gebruikers', 'weergaven', 'betrokken_sessies', 'conversies', 'gebeurtenissen']) {
        if (rij[veld] !== null) eerder[veld] = (eerder[veld] ?? 0) + rij[veld];
      }
      /* CTR en positie worden NIET opgeteld en ook niet gemiddeld. Een
         gemiddelde van gemiddelden is fout zodra de dagen verschillende
         vertoningsaantallen hebben — dezelfde les die
         `intelligence/docs/R2-GSC-TOEGANG.md` §6 vastlegt bij positie_som.
         Bij meer dan één rij per pagina gaan ze daarom op null met een
         markering erbij. */
      if (eerder.rij_aantal > 1) {
        eerder.ctr = null;
        eerder.positie = null;
        eerder.ctr_positie_weggelaten =
          'deze pagina staat in meer dan één rij (bijvoorbeeld per dag). Een gemiddelde van '
          + 'gemiddelden is fout zodra de rijen verschillende vertoningsaantallen hebben, en de '
          + 'export draagt geen positiesom. CTR en positie zijn daarom weggelaten in plaats van '
          + 'verkeerd berekend.';
      }
      continue;
    }
    gezien.set(n.url, { ...rij, rij_aantal: 1 });
    paginas.push(n.url);
  }

  const rijen = [...gezien.values()].sort((a, b) => a.url.localeCompare(b.url));

  /* DERDE SLOT — dezelfde regel als in `gsc-import.mjs`: de uitkomst moet zelf
     kloppen, niet alleen de kopregel. Leverde de kolom die wij voor de
     paginakolom hielden meer onleesbare dan leesbare waarden, dan hielden wij
     hem voor het verkeerde ding. Een halve reeks ziet er in een rapport uit
     als een volledige. */
  if (!rijen.length || geweigerd.length > rijen.length) {
    return {
      ok: false,
      bestand: pad,
      profiel: profiel.naam,
      bron: profiel.bron,
      kopregel,
      aanloop,
      weigering:
        `de kolom "${kopcellen[kolomVan.pagina]}" is als paginakolom gelezen, maar leverde `
        + `${rijen.length} leesbare en ${geweigerd.length} onleesbare waarden op`
        + `${geweigerd.length ? ` (eerste: ${geweigerd[0].fout})` : ''}. Dat is geen paginakolom.`,
    };
  }

  /* AFGEKAPT IS DE STANDAARD, en hij gaat alleen uit als er een gezaghebbend
     totaal is meegegeven dat GELIJK is aan het aantal pagina's, EN geen enkele
     pagina de afkapgrens van dit profiel raakt. Voor GA4 is die grens null;
     dan hangt het alleen aan het totaal. */
  const grens = profiel.afkapgrens;
  const raaktGrens = grens !== null && rijen.length >= grens;
  const afgekapt = raaktGrens || totaal === null || rijen.length !== totaal;
  const dekking = totaal ? Math.round((rijen.length / totaal) * 1000) / 10 : null;

  return {
    ok: true,
    bestand: pad,
    bestandsnaam: basename(pad),
    profiel: profiel.naam,
    bron: profiel.bron,
    scheiding: scheiding === '\t' ? 'tab' : scheiding,
    kopregel,
    aanloop,
    gevonden_kolommen: Object.fromEntries(
      Object.entries(kolomVan).map(([k, v]) => [k, kopcellen[v]]),
    ),
    rijen_in_bestand: rest.length - 1,
    aantal_paginas: rijen.length,
    rijen,
    overgeslagen,
    geweigerd,
    afgekapt,
    telling_label: afgekapt ? 'ONDERGRENS' : 'VOLLEDIG',
    afkapgrens: grens,
    afkapgrens_herkomst: profiel.afkapgrens_herkomst,
    gezaghebbend_totaal: totaal,
    dekking_procent: dekking,
    reden_label: afgekapt
      ? [
        raaktGrens
          ? `Het aantal pagina's (${rijen.length}) raakt de afkapgrens ${grens} van profiel ${profiel.naam}, dus er zijn pagina's die niet in deze export staan.`
          : null,
        totaal === null
          ? 'Er is geen gezaghebbend totaal meegegeven (--totaal), dus is niet vast te stellen hoe groot het deel is dat ontbreekt.'
          : (rijen.length !== totaal
            ? `Gezaghebbend totaal ${totaal}, ingelezen ${rijen.length}.`
            : null),
        grens === null ? `${GA4_AFKAPGRENS_REDEN.charAt(0).toUpperCase()}${GA4_AFKAPGRENS_REDEN.slice(1)}.` : null,
        'Elke telling uit deze export is daarom een ONDERGRENS.',
      ].filter(Boolean).join(' ')
      : `Het aantal pagina's (${rijen.length}) is gelijk aan het gezaghebbende totaal (${totaal})`
        + `${grens === null ? '' : ` en raakt de afkapgrens ${grens} niet`}. Deze export is volledig voor de meegegeven periode.`,
  };
}

/* =========================================================== DE SAMENVATTING ===
   Meerdere exports samen, met per pagina de hoogste gemeten waarde per maat.
   NIET de som: twee exports over dezelfde periode zouden dan dubbel tellen, en
   twee exports over verschillende periodes zijn niet op te tellen zonder dat
   de periode per rij bekend is. Het maximum is de veilige ondergrens, en dat
   is precies wat het label al zegt.
   ========================================================================== */
export const MATEN = Object.freeze([
  'klikken', 'vertoningen', 'sessies', 'gebruikers', 'weergaven',
  'betrokken_sessies', 'conversies', 'gebeurtenissen',
]);

export function voegExportsSamen(uitkomsten) {
  const bruikbaar = uitkomsten.filter((u) => u.ok);
  const perUrl = new Map();
  for (const u of bruikbaar) {
    for (const r of u.rijen) {
      const bestaand = perUrl.get(r.url) || {
        url: r.url, pad: r.pad, bronnen: [], bronbestanden: [],
        ...Object.fromEntries(MATEN.map((m) => [m, null])),
        ctr: null, positie: null,
      };
      for (const m of MATEN) {
        if (r[m] === null) continue;
        bestaand[m] = bestaand[m] === null ? r[m] : Math.max(bestaand[m], r[m]);
      }
      if (r.ctr !== null && bestaand.ctr === null) bestaand.ctr = r.ctr;
      if (r.positie !== null && bestaand.positie === null) bestaand.positie = r.positie;
      if (!bestaand.bronnen.includes(r.bronsysteem)) bestaand.bronnen.push(r.bronsysteem);
      if (!bestaand.bronbestanden.includes(r.bronbestand)) bestaand.bronbestanden.push(r.bronbestand);
      perUrl.set(r.url, bestaand);
    }
  }
  return {
    exports: uitkomsten.map((u) => ({
      bestand: u.bestandsnaam || basename(u.bestand || '?'),
      ok: u.ok,
      profiel: u.profiel || null,
      bron: u.bron || null,
      aantal_paginas: u.aantal_paginas ?? 0,
      afgekapt: u.afgekapt ?? null,
      telling_label: u.telling_label || null,
      weigering: u.weigering || null,
    })),
    /* AFGEKAPT ALS ER ÉÉN AFGEKAPT IS. Een reeks waarvan één deel is afgekapt,
       is als geheel afgekapt; het tegendeel aannemen zou de ondergrens als
       totaal laten lezen. */
    afgekapt: bruikbaar.length === 0 ? true : bruikbaar.some((u) => u.afgekapt),
    telling_label: bruikbaar.length && !bruikbaar.some((u) => u.afgekapt) ? 'VOLLEDIG' : 'ONDERGRENS',
    aantal_paginas: perUrl.size,
    paginas: [...perUrl.values()].sort((a, b) => a.url.localeCompare(b.url)),
  };
}

/* ================================================================== CLI === */
function hulp() {
  console.log(`LEZER VOOR HISTORISCHE PRESTATIE-EXPORTS (Search Console + GA4)

  node scripts/seo/analytics/prestatie-export.mjs <export.csv> [meer.csv ...] [opties]

  --totaal <n>  gezaghebbend totaal voor deze export, uit het overzicht van de
                interface waar hij uit komt
  --json        de volledige uitkomst als JSON
  --help        deze tekst

HERKENDE PROFIELEN`);
  for (const p of PROFIELEN) {
    console.log(`\n  ${p.naam}  [${p.bron}]${p.bruikbaar ? '' : '  (herkend maar NIET bruikbaar)'}`);
    console.log(`    ${p.omschrijving}`);
    console.log(`    nodig: ${p.nodig.join(', ')}${p.minstens_een_van?.length ? ` + minstens een van: ${p.minstens_een_van.join(', ')}` : ''}`);
    if (p.verboden?.length) console.log(`    mag niet dragen: ${p.verboden.join(', ')}`);
    if (p.afkapgrens !== undefined) console.log(`    afkapgrens: ${p.afkapgrens === null ? 'NIET GEMETEN' : p.afkapgrens} — ${p.afkapgrens_herkomst}`);
  }
  console.log('\nHERKENDE KOLOMNAMEN (Nederlands en Engels, INFERRED — niet gemeten)');
  for (const [veld, namen] of Object.entries(KOLOMNAMEN)) {
    console.log(`  ${veld.padEnd(18)} ${namen.join(' · ')}`);
  }
  console.log('\nEen kopregel die hier niet in staat, wordt GEWEIGERD met de gevonden kopregel erbij.');
  console.log('Vul dan KOLOMNAMEN aan met de ECHTE naam; omzeilen mag niet.');
}

function main() {
  const argv = process.argv.slice(2);
  const bestanden = [];
  let totaal = null;
  let alsJson = false;
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--help' || a === '-h') { hulp(); process.exit(0); }
    else if (a === '--totaal') totaal = geheelGetal(argv[++i]);
    else if (a === '--json') alsJson = true;
    else if (a.startsWith('--')) { console.error(`onbekende optie: ${a}`); process.exit(2); }
    else bestanden.push(resolve(process.cwd(), a));
  }
  if (!bestanden.length) { hulp(); process.exit(2); }

  const uitkomsten = bestanden.map((b) => leesPrestatieExport(b, { totaal }));
  const samen = voegExportsSamen(uitkomsten);

  if (alsJson) {
    console.log(JSON.stringify({ uitkomsten, samen }, null, 2));
    process.exit(uitkomsten.every((u) => u.ok) ? 0 : 2);
  }

  console.log('='.repeat(78));
  console.log('HISTORISCHE PRESTATIE-EXPORTS');
  console.log('='.repeat(78));

  for (const u of uitkomsten) {
    if (!u.ok) {
      console.error(`\nGEWEIGERD  ${basename(u.bestand)}`);
      console.error(`  ${u.weigering}`);
      if (u.kopregel) console.error(`  gevonden kopregel: ${u.kopregel}`);
      if (u.aanloop?.length) console.error(`  aanloopregels: ${u.aanloop.length}`);
      if (u.onbekende_kop) {
        console.error('\n  Deze lezer herkent:');
        for (const p of PROFIELEN) console.error(`    · ${p.naam} [${p.bron}]${p.bruikbaar ? '' : ' (niet bruikbaar)'} — ${p.omschrijving}`);
        console.error('\n  Herkende kolomnamen:');
        for (const [veld, namen] of Object.entries(KOLOMNAMEN)) console.error(`    ${veld.padEnd(18)} ${namen.join(' · ')}`);
      }
      continue;
    }
    console.log(`\nINGELEZEN  ${u.bestandsnaam}`);
    console.log(`  profiel            ${u.profiel}  [${u.bron}]`);
    console.log(`  scheidingsteken    ${u.scheiding}`);
    console.log(`  kopregel           ${u.kopregel}`);
    if (u.aanloop.length) for (const a of u.aanloop) console.log(`  aanloop            ${a}`);
    console.log('  kolomtoewijzing');
    for (const [veld, naam] of Object.entries(u.gevonden_kolommen)) console.log(`    ${veld.padEnd(18)} <- "${naam}"`);
    console.log(`  rijen              ${u.rijen_in_bestand} in het bestand · ${u.aantal_paginas} pagina's · ${u.overgeslagen.length} herkend-niet-pagina · ${u.geweigerd.length} onleesbaar`);
    console.log(`  afgekapt           ${u.afgekapt ? 'JA' : 'NEE'} · label ${u.telling_label}`);
    console.log(`                     ${u.reden_label}`);
    for (const g of u.geweigerd.slice(0, 5)) console.log(`    regel ${g.regel}: ${g.fout}`);
    if (u.geweigerd.length > 5) console.log(`    ... en nog ${u.geweigerd.length - 5} onleesbare regels`);
  }

  console.log(`\n${'-'.repeat(78)}`);
  console.log(`samen              ${samen.aantal_paginas} verschillende pagina's · label ${samen.telling_label}`);
  console.log('Koppel deze pagina\'s aan de aanvragen in de opslag met:');
  console.log('  node scripts/seo/analytics/samenvoeging.mjs --opslag <pad> --export <export.csv>');
  process.exit(uitkomsten.every((u) => u.ok) ? 0 : 2);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
