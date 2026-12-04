/* ============================================================================
   DE VERZINSELPOORT — ROOD ZODRA EEN VERKEERSGETAL UIT EEN AANNAME KOMT
   ----------------------------------------------------------------------------
   §54 sluit af met vier woorden: "Geen fictieve actuele verkeersgegevens." Dat
   is geen aanbeveling maar het acceptatiecriterium van INT-05, en een
   criterium dat alleen in een commentaar staat, wordt op een dag overtreden
   door iemand die het commentaar niet leest.

   DEZE POORT MAAKT ER EEN TOETS VAN. Zij keurt een samenvoeging af op vijf
   regels, en elke regel komt uit een val die in dit project al eens is
   gemaakt of vastgelegd:

   1. EEN VERKEERSGETAL ZONDER BRON IS EEN VERZINSEL. Elk getal dat uit een
      export komt, draagt de BESTANDSNAAM waar het uit komt. Een getal zonder
      bronbestand is niet na te lopen, en wat niet na te lopen is, mag geen
      getal zijn.

   2. GEEN NUL WAAR NIETS IS GEMETEN. `intelligence/docs/R2-GSC-TOEGANG.md` §6
      stelt vast: "De GSC-export bevat alleen rijen met ≥ 1 vertoning." Een
      pagina die niet in de export staat, heeft dus GEEN nul vertoningen — van
      die pagina is niets gemeten. Een nul leest in elk rapport als een meting,
      en dan wordt er beleid gemaakt op een pagina die misschien prima liep.

      MAAR EEN NUL IN EEN BESTAANDE RIJ IS WEL GEMETEN, en die nuance kostte
      deze poort twee versies — zie de toelichting bij code V05. De grens ligt
      bij het BESTAAN van de rij, niet bij de waarde nul.

   3. EEN AFGEKAPTE EXPORT HEET ONDERGRENS. Overgenomen uit
      `scripts/seo/gsc-import.mjs`: wie een afgekapte telling als totaal leest,
      denkt dat het probleem in kaart is terwijl hij het grootste deel niet
      gezien heeft.

   4. EEN GETAL UIT DE OPSLAG IS GEEN VERKEERSGETAL. Aanvragen, leads,
      dossiers en offertevoorbereidingen worden GETELD in de rapportopslag; die
      telling is wél volledig voor die opslag en mag dus een nul dragen. De
      poort houdt die twee soorten getallen strikt gescheiden, want een
      aanvraagtelling naast een vertoningstelling zetten zonder dat onderscheid
      maakt van de ene de maatstaf van de andere.

   5. EEN GESCHATTE AFKAPGRENS IS GEEN AFKAPGRENS. Voor GA4 is in deze sessie
      geen rijgrens gemeten; `GA4_AFKAPGRENS` staat daarom op null. Een poort
      die een getal in dat veld toestaat, zou een geschatte grens laten
      doorgaan voor een gemeten grens.

   6. DE KANAALUITSPLITSING IS OOK VERKEER. De samenvoeging draagt sinds deze
      ronde per pagina `kanalen` met dezelfde maten per kanaalklasse. Dat is een
      tweede plek waar verkeersgetallen staan, en een tweede plek die deze poort
      niet keurt, is een gat waarlangs regel 1 te ontlopen is. Zie code V12.
   ========================================================================== */

/** De sleutels die een VERKEERSgetal dragen — uit een export, nooit uit de opslag. */
export const VERKEERSMATEN = Object.freeze([
  'vertoningen', 'klikken', 'sessies', 'gebruikers', 'weergaven',
  'betrokken_sessies', 'conversies', 'gebeurtenissen',
]);

/** De sleutels die een OPSLAGtelling dragen — volledig voor die opslag, dus nul mag. */
export const OPSLAGMATEN = Object.freeze([
  'aanvragen', 'leads', 'dossiers_niveau_2', 'dossiers_niveau_3', 'offerte_overdrachten',
]);

/** Het woord dat 'niet gemeten' betekent. Eén woord, overal hetzelfde. */
export const ONTBREEKT = 'ONTBREEKT';

/**
 * Keurt een samenvoeging. Levert `{ rood, bevindingen }`.
 *
 * ROOD IS DE UITKOMST EN NIET EEN UITZONDERING: deze functie gooit niet. Een
 * poort die gooit, wordt met een try/catch uitgezet; een poort die een uitslag
 * teruggeeft, moet worden gelezen.
 */
export function keurVerkeersgetallen(samenvoeging) {
  const bevindingen = [];
  const meld = (code, waar, waarom, doen) => bevindingen.push({ code, waar, waarom, doen });

  /* GEEN `|| []` HIER, en dat is door de eigen toets gevonden. Met die
     terugval werd een ONTBREKENDE `landingspaginas` stil een lege array, de
     Array.isArray-test slaagde, en de poort werd GROEN op een object dat geen
     samenvoeging is. Een poort die je kunt omzeilen door hem het verkeerde
     object te geven, is geen poort. */
  const rijen = samenvoeging?.landingspaginas;

  if (!Array.isArray(rijen)) {
    meld('V00', 'samenvoeging',
      `de samenvoeging draagt geen array \`landingspaginas\` (gevonden: ${rijen === undefined ? 'niets' : typeof rijen})`,
      'geef de uitkomst van voegSamen() mee, niet een deel ervan');
    return { rood: true, bevindingen, gekeurd: 0 };
  }

  for (const r of rijen) {
    const waar = r.landingspagina || r.url || '(pagina zonder naam)';

    for (const maat of VERKEERSMATEN) {
      const v = r[maat];
      if (v === undefined) continue;

      /* REGEL 1 + 2 samen: een verkeersmaat is OF ONTBREEKT met een reden, OF
         een getal met een bronbestand. Een derde vorm bestaat niet. */
      if (v === ONTBREEKT) {
        if (!r.waarom_ontbreekt?.[maat]) {
          meld('V02', `${waar}.${maat}`,
            'de maat staat op ONTBREEKT zonder reden',
            `zet waarom_ontbreekt.${maat} op de reden waarom er geen meting is`);
        }
        continue;
      }
      if (v === null) {
        meld('V03', `${waar}.${maat}`,
          'de maat is null; null leest in een rapport als leeg en in een berekening als nul',
          `gebruik '${ONTBREEKT}' met een reden, of een getal met een bron`);
        continue;
      }
      if (typeof v !== 'number' || !Number.isFinite(v)) {
        meld('V04', `${waar}.${maat}`, `de maat is geen getal maar ${typeof v}`,
          `gebruik een getal met een bron, of '${ONTBREEKT}' met een reden`);
        continue;
      }
      const bron = r.bron?.[maat];
      if (!bron || !bron.bestand) {
        meld('V01', `${waar}.${maat}`,
          `de maat draagt het getal ${v} zonder bronbestand; een getal zonder bron is niet na te lopen`,
          `zet bron.${maat}.bestand op de bestandsnaam van de export waar dit getal uit komt`);
      }
      /* ==================================================================
         REGEL 2 IN ZIJN SCHERPSTE VORM — EN TWEE KEER BIJGESTELD
         ------------------------------------------------------------------
         EERSTE VERSIE, EN DIE WAS TE GROF: "een nul op een verkeersmaat is
         nooit gemeten, want een GSC-export bevat alleen rijen met ≥ 1
         vertoning". Deze poort keurde daarmee een ECHTE meting af. Gemeten op
         een GA4-fixture: de rij `/laadplein, Organic Search, 54, 51, 0` draagt
         0 belangrijke gebeurtenissen, en die nul is gemeten — de rij bestaat
         omdat er 54 sessies waren. Hetzelfde geldt in Search Console voor een
         pagina met 5 vertoningen en 0 klikken.

         DE JUISTE REGEL IS DUS NIET "geen nullen" MAAR "geen nul voor een rij
         die niet bestaat". De uitspraak uit R2-GSC-TOEGANG.md §6 gaat over het
         ONTBREKEN van een rij, niet over een nul in een bestaande rij:

           · de pagina staat IN de export  -> elke nul in die rij is gemeten
           · de pagina staat NIET in de export -> er is niets gemeten, dus
             ONTBREEKT en nooit 0

         Daarom test deze regel op `bron.rij_bestaat_in_export`. Een getal —
         nul of niet — dat beweert uit een export te komen zonder dat de bron
         zegt dat de rij er werkelijk in stond, is precies het soort stille
         aanname dat dit bestand moet tegenhouden. */
      if (v === 0 && bron?.bestand && bron.rij_bestaat_in_export !== true) {
        meld('V05', `${waar}.${maat}`,
          'de maat staat op 0 en noemt een exportbestand, maar de bron zegt niet dat de rij van '
          + 'deze pagina werkelijk IN die export stond. Een nul uit een bestaande rij is gemeten; '
          + 'een nul voor een pagina die niet in de export staat, is een aanname '
          + '(R2-GSC-TOEGANG.md §6: een GSC-export bevat alleen rijen met minstens één vertoning)',
          `zet bron.${maat}.rij_bestaat_in_export op true als de rij er stond, of gebruik '${ONTBREEKT}' met een reden`);
      }
    }

    /* REGEL 4: een OPSLAGmaat mag nul zijn, maar moet wel zeggen uit welke
       opslag hij komt. Anders is een 0 niet van 'niet gekeken' te onderscheiden.

       EN HIJ MAG OOK ONTBREKEN — die uitzondering is door deze poort zelf
       gevonden en niet bedacht. In de eerste versie van de samenvoeging stond
       `offerte_overdrachten` op ONTBREEKT, omdat er geen veld in de opslag is
       dat een gebouwde overdracht vastlegt. Deze regel keurde dat af met V06
       ("een opslagtelling is geen getal maar string"), en dat was de poort die
       de goede uitkomst afwees.

       DE JUISTE REGEL IS DUS: een opslagtelling is ÓF een getal met een opslag
       erbij, ÓF ONTBREEKT met een reden. De tweede vorm is nodig voor precies
       het geval waarin de opslag de vraag niet kan beantwoorden — en dat is
       iets anders dan nul. */
    /* ======================================================================
       REGEL 6 — DE KANAALUITSPLITSING IS OOK VERKEER
       ----------------------------------------------------------------------
       `kanalen` draagt per kanaalklasse dezelfde maten als de kolommen
       hierboven. Dat is een TWEEDE plek waar verkeersgetallen staan, en een
       tweede plek die deze poort niet keurt, is een gat: wie daar een getal
       neerzet zonder bron, ontloopt regel 1 volledig.

       DE EIS IS DAAROM GELIJK AAN DIE VAN DE KOLOM: staat er in een klasse een
       getal, dan moet er een bronbestand bij. Dat bestand mag op twee plekken
       staan — in de klasse zelf (`kanalen[klasse].bronbestand`) of in de bron
       van de kolom (`bron[maat].bestand`) — en die tweede plek is nodig omdat
       de kolom ONTBREEKT kan dragen terwijl de uitsplitsing wél getallen heeft.
       Dat is precies het geval waarin het kanaal niet te bepalen is: de kolom
       zwijgt dan met een reden en de uitsplitsing toont wat er wél is gemeten.
       Zonder die tweede plek zou deze regel juist de pagina's afkeuren waar de
       poort zijn werk goed doet. */
    for (const [klasse, maten] of Object.entries(r.kanalen || {})) {
      if (!maten || typeof maten !== 'object') continue;
      for (const maat of VERKEERSMATEN) {
        const v = maten[maat];
        if (v === null || v === undefined) continue;
        if (typeof v !== 'number' || !Number.isFinite(v)) {
          meld('V13', `${waar}.kanalen.${klasse}.${maat}`,
            `de kanaaluitsplitsing draagt ${typeof v} in plaats van een getal of null`,
            'gebruik een getal of null; null betekent NIET GEMETEN');
          continue;
        }
        if (!maten.bronbestand && !r.bron?.[maat]?.bestand) {
          meld('V12', `${waar}.kanalen.${klasse}.${maat}`,
            `de kanaaluitsplitsing draagt het getal ${v} zonder bronbestand; een getal zonder bron `
            + 'is niet na te lopen, ook niet als het in een uitsplitsing staat',
            `zet kanalen.${klasse}.bronbestand, of bron.${maat}.bestand, op de bestandsnaam van de `
            + 'export waar deze uitsplitsing uit komt');
        }
      }
    }

    for (const maat of OPSLAGMATEN) {
      const v = r[maat];
      if (v === undefined) continue;
      if (v === ONTBREEKT) {
        if (!r.waarom_ontbreekt?.[maat]) {
          meld('V11', `${waar}.${maat}`,
            'de opslagtelling staat op ONTBREEKT zonder reden. Juist bij een opslagtelling is dat '
            + 'erg: de opslag is normaal volledig, dus de lezer verwacht hier een getal',
            `zet waarom_ontbreekt.${maat} op de reden waarom de opslag deze vraag niet kan beantwoorden`);
        }
        continue;
      }
      if (typeof v !== 'number' || !Number.isFinite(v)) {
        meld('V06', `${waar}.${maat}`, `een opslagtelling is geen getal maar ${typeof v}`,
          `tel in de rapportopslag (die telling is volledig voor die opslag en mag 0 zijn), of zet '${ONTBREEKT}' met een reden`);
        continue;
      }
      if (!r.bron?.[maat]?.bestand && !r.bron?.[maat]?.opslag) {
        meld('V07', `${waar}.${maat}`,
          `de telling ${v} draagt niet uit welke opslag zij komt`,
          `zet bron.${maat}.opslag op de opslagwortel waarin is geteld`);
      }
    }
  }

  /* REGEL 3: het label van het geheel. */
  if (samenvoeging.telling_label !== 'ONDERGRENS' && samenvoeging.telling_label !== 'VOLLEDIG') {
    meld('V08', 'samenvoeging.telling_label',
      `'${samenvoeging.telling_label}' is geen bekend label`,
      "gebruik ONDERGRENS of VOLLEDIG; een afgekapte export is ONDERGRENS");
  }
  if (samenvoeging.afgekapt === true && samenvoeging.telling_label !== 'ONDERGRENS') {
    meld('V09', 'samenvoeging.telling_label',
      'de samenvoeging is afgekapt maar draagt niet het label ONDERGRENS',
      'zet telling_label op ONDERGRENS; een afgekapte telling die als totaal wordt gelezen, '
      + 'laat een gat van onbekende grootte onzichtbaar');
  }

  /* REGEL 5: een geschatte afkapgrens. */
  for (const e of samenvoeging.exports || []) {
    if (e.bron === 'GA4' && typeof e.afkapgrens === 'number') {
      meld('V10', `${e.bestand}.afkapgrens`,
        `de GA4-export draagt afkapgrens ${e.afkapgrens}, maar die grens is in dit project niet gemeten`,
        'laat afkapgrens op null staan; een geschatte grens leest als een gemeten grens');
    }
  }

  return { rood: bevindingen.length > 0, bevindingen, gekeurd: rijen.length };
}

/**
 * Dezelfde keuring, maar GOOIEND — voor de plek waar niet doorgegaan mag
 * worden. De foutmelding noemt de codes en de eerste bevinding, nooit een
 * getal dat niet naar buiten mag.
 */
export function eisGeenVerzinsel(samenvoeging, naam = 'samenvoeging') {
  const u = keurVerkeersgetallen(samenvoeging);
  if (!u.rood) return u;
  const fout = new Error(
    `${naam}: ${u.bevindingen.length} verkeersgetal(len) komen niet uit een export. `
    + `Eerste bevinding ${u.bevindingen[0].code} op ${u.bevindingen[0].waar}: ${u.bevindingen[0].waarom}. `
    + `Doen: ${u.bevindingen[0].doen}`,
  );
  fout.uitslag = u;
  throw fout;
}
