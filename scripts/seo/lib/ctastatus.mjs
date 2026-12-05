/* ============================================================================
   DE NEGEN CTA- EN STATUSVELDEN — oorspronkelijk, actueel, gewenst
   ----------------------------------------------------------------------------
   WAT HIER FOUT WAS, en het was één woord.

   De classificatie droeg één veld `cta_huidig`, gevuld met de knoppen zoals
   zij op dat moment op schijf stonden. `publicatiestatus` werd daaruit
   afgeleid. Zolang er niets aan de pagina's veranderde, was dat genoeg.

   Toen de conversie-integratie 395 knoppen herschreef, nam de volgende
   classificatierun die herschreven knoppen over — en daarmee was de
   beginsituatie weg. `publicatiestatus` kon niet meer uitdrukken dat een
   pagina verbetering nodig HAD, want de pagina was al verbeterd. De
   classificatie beschreef haar eigen uitvoer als uitgangspunt.

   DRIE TIJDEN, EN ZIJ ZIJN NIET UITWISSELBAAR:

     OORSPRONKELIJK  wat er stond voordat deze repository ingreep. Komt uit
                     data/seo/cta-nulmeting.json, met de herkomst erbij. Is
                     die niet te reconstrueren, dan ONBEKEND — niet geraden.
     ACTUEEL         wat er NU op schijf staat. Verandert bij elke integratie.
     GEWENST         wat er volgens de propositie hoort te staan. Hangt niet
                     van de schijf af en is dus de enige van de drie die een
                     generatorrun niet kan verschuiven.

   EN DRIE STATUSSEN DIE DAARUIT VOLGEN, plus drie die iets anders meten:

     conversiestatus_oorspronkelijk  had de bezoeker toen een weg?
     conversiestatus_actueel         heeft hij die nu?
     conversiestatus_gewenst         hoort hij die te hebben?
     implementatiestatus             is actueel == gewenst?
     publicatiestatus                moet er voor publicatie nog iets gebeuren?
                                     Afgeleid uit OORSPRONKELIJK, want dat is
                                     de vraag die dit veld altijd stelde.
     productiestatus                 staat dit live? Dat is in deze repository
                                     NIET te meten, en dus staat er
                                     NIET_GEMETEN met de reden erbij — geen
                                     'onbekend' dat als 'nee' leest.
   ========================================================================== */

/**
 * De statuswaarden van een conversieweg, van zwak naar sterk.
 *
 * DE LADDER HEEFT VIJF TREDEN EN NIET DRIE, en die correctie is door een
 * meting afgedwongen. Een eerste versie kende alleen GENERIEK en
 * MET_CONTEXT, waarbij "context" betekende: er staat `van=` in de URL. Over
 * de nulmeting gemeten gaf dat 351 pagina's MET_CONTEXT — bij een stand
 * waarin nog geen enkele pagina was aangesloten.
 *
 * Dat was geen meetfout maar een te grove definitie. De websitegenerator gaf
 * in `conversieVoor()` al jaren `van=` en `p=` mee naar `/energieadvies`. Wat
 * de integratie van ronde 3 TOEVOEGDE is iets anders: de bestemming werd de
 * aanvraagreis, en de knop draagt nu ook `rapportagetype`, `paginatype`,
 * `product` en `intentie`. Met de grove definitie zou de nulmeting er
 * uitzien alsof dat werk al gedaan was, en dat is precies de vertekening die
 * dit hele bestand moet voorkomen.
 */
export const CONVERSIESTATUS = {
  GEEN_WEG: 'GEEN_WEG',                       // geen formulier en geen knop erheen
  EXTERN: 'EXTERN',                           // alleen een externe agenda, ZONDER herkomst
  EXTERN_MET_HERKOMST: 'EXTERN_MET_HERKOMST', // een externe agenda die de bronpagina meedraagt
  GENERIEK: 'GENERIEK',                       // een weg zonder enige context
  MET_HERKOMST: 'MET_HERKOMST',               // draagt `van=` / `p=`: wél herkomst, GEEN rapportagetype
  EIGEN_FORMULIER: 'EIGEN_FORMULIER',         // een <form> op de pagina zelf — zie de waarschuwing hieronder
  MET_RAPPORTAGETYPE: 'MET_RAPPORTAGETYPE',   // draagt het rapportagetype: aangesloten op de rapportagemotor
  NIET_GEWENST: 'NIET_GEWENST',               // deze pagina hoort geen weg te hebben
  ONBEKEND: 'ONBEKEND',                       // niet vastgesteld
};

/* ============================================================================
   WAAROM `EXTERN` IN TWEEËN IS GESPLITST — GEMETEN OP 5 DECEMBER 2026
   ----------------------------------------------------------------------------
   `EXTERN` betekende: "de enige weg is een externe agenda". Die ene trede
   dekte twee heel verschillende standen, en §14 gaat precies over het verschil
   ertussen.

   GEMETEN BEGINSITUATIE op commit a536e1c1: dertig pagina's dragen veertig
   afspraakknoppen, alle veertig naar letterlijk dezelfde URL, en nul van de
   veertig draagt een herkomstparameter. Een bezoeker die van /energy-hubs naar
   een afspraak ging, kwam bij sales aan zonder dat iemand wist waar hij
   vandaan kwam. In de classificatie stonden al die pagina's op `EXTERN` — en
   nadat de herkomst erop was gezet, stonden zij nog steeds op `EXTERN`. De
   reparatie was aan dat veld dus niet te zien, en een veld dat een reparatie
   niet kan laten zien, kan ook een terugval niet laten zien.

   DE SPLITSING IS GEEN ADMINISTRATIE. `EXTERN` blijft het gat: bij sales komt
   een afspraak binnen zonder bronpagina. `EXTERN_MET_HERKOMST` zegt dat de
   boeking aan een pagina toerekenbaar is.

   WAT GEEN VAN DE TWEE ZEGT, en dat hoort erbij: een externe boeking levert
   géén lead in dit platform. Er is in deze repository geen Calendly-webhook en
   geen Calendly-import — gemeten, `grep -rl calendly api/` geeft nul
   bestanden. Daarom staat `EXTERN_MET_HERKOMST` in de ladder ONDER
   `MET_RAPPORTAGETYPE` en niet ernaast: de herkomst is terug te vinden in
   Calendly, niet in de eigen keten. `implementatiestatusVan()` rekent hem
   daarom NIET als aangesloten.
   ========================================================================== */

/** Of de uitvoering overeenkomt met wat er gewenst is. */
export const IMPLEMENTATIESTATUS = {
  AANGESLOTEN: 'AANGESLOTEN',
  NIET_AANGESLOTEN: 'NIET_AANGESLOTEN',
  BEWUST_ANDERS: 'BEWUST_ANDERS',
  NIET_VAN_TOEPASSING: 'NIET_VAN_TOEPASSING',
  ONBEKEND: 'ONBEKEND',
};

export const PRODUCTIESTATUS = {
  NIET_GEMETEN: 'NIET_GEMETEN',
};

/**
 * De conversiestatus van één stand (een lijst knoppen plus een formulier).
 *
 * `bestemmingen` is de verzameling paden die als conversieweg gelden, en komt
 * van de aanroeper — deze module kent de site niet.
 *
 * `herkomstOpExtern` is om dezelfde reden óók van de aanroeper: een functie
 * `(href) => true|false|null` die zegt of een EXTERNE bestemming de bronpagina
 * meedraagt. Welke parameter een externe dienst terugmeldt, is kennis over die
 * dienst en niet over de site; in de praktijk is dit `draagtHerkomst()` uit
 * lib/boekingsherkomst.mjs. Zonder deze functie blijft de uitkomst `EXTERN`
 * met de grond dat het NIET GEMETEN is — en niet met de grond dat er geen
 * herkomst staat.
 */
export function conversiestatusVan({
  knoppen, heeftFormulier, bestemmingen, externPatroon, herkomstOpExtern = null,
}) {
  if (knoppen == null) return { status: CONVERSIESTATUS.ONBEKEND, grond: 'de knoppen van deze stand zijn niet vastgesteld' };

  const paden = knoppen.map((k) => String(k.href || ''));
  const intern = paden.filter((h) => bestemmingen.some((b) => b.test(h)));
  const extern = paden.filter((h) => externPatroon.test(h));

  if (heeftFormulier) {
    /* EEN EIGEN FORMULIER IS GEEN RAPPORTAGEROUTE, en die gelijkstelling heeft
       deze ronde al eerder geld gekost. `/energieadvies` draagt een <form> en
       dat is een BROCHUREformulier: geen adresmatching, geen rapportage. De
       393 zojuist aangesloten pagina's wezen daarheen, en daarmee brak de
       keten bij de eerste stap terwijl elke knop zijn context netjes meedroeg.

       Een formulier is dus wél een conversieweg en NIET per definitie de weg
       naar een document. Het krijgt daarom een eigen trede, los van de
       ladder, en `implementatiestatus` rekent hem niet als aangesloten. */
    return {
      status: CONVERSIESTATUS.EIGEN_FORMULIER,
      grond: 'de pagina draagt zelf een <form>; of dat een rapportage oplevert, zegt dit veld niet',
    };
  }
  if (intern.length) {
    /* De sterkste trede eerst. `rapportagetype=` is wat de knop aan de
       rapportagemotor hangt: aanvraag/aanvraag.js leest hem en maakt er de
       zoekintentie van, en de lead draagt hem. */
    const metType = intern.filter((h) => /(^|[?&])rapportagetype=/.test(h));
    if (metType.length) {
      const q = new URLSearchParams(metType[0].split('?')[1] || '');
      return {
        status: CONVERSIESTATUS.MET_RAPPORTAGETYPE,
        grond: `de knop draagt rapportagetype=${q.get('rapportagetype')} naar ${metType[0].split('?')[0]}`,
      };
    }
    /* Daaronder: wél herkomst, geen type. Dit is wat de generator al vóór
       ronde 3 deed (`/energieadvies?van=…&p=…`), en het is met opzet géén
       MET_RAPPORTAGETYPE — zie de toelichting bij CONVERSIESTATUS. */
    const metHerkomst = intern.filter((h) => /(^|[?&])(van|p)=/.test(h));
    if (metHerkomst.length) {
      return {
        status: CONVERSIESTATUS.MET_HERKOMST,
        grond: `de knop draagt herkomst mee naar ${metHerkomst[0].split('?')[0]}, maar geen rapportagetype`,
      };
    }
    return {
      status: CONVERSIESTATUS.GENERIEK,
      grond: `er is een weg naar ${intern.join(', ')}, maar zonder enige context over de pagina`,
    };
  }
  if (extern.length) {
    /* DE HERKOMST OP EEN EXTERNE BESTEMMING. De vraag wordt aan de aanroeper
       gestéld en niet hier beantwoord: deze module kent de site niet en weet
       dus ook niet welke dienst welke parameter terugmeldt. `herkomstOpExtern`
       is daarom een functie die de aanroeper meegeeft — in de praktijk
       `draagtHerkomst()` uit lib/boekingsherkomst.mjs, die het gemeten
       doorgeefcontract van Calendly kent.

       DRIETALLIG, en de derde stand doet het werk: `null` betekent NIET
       GEMETEN. Zonder die stand zou een ontbrekende meting als "geen herkomst"
       lezen, en dan meldt dit veld een gat waar alleen een onbekende staat. */
    const metHerkomst = herkomstOpExtern
      ? extern.filter((h) => herkomstOpExtern(h) === true)
      : [];
    const zonderHerkomst = herkomstOpExtern
      ? extern.filter((h) => herkomstOpExtern(h) === false)
      : [];
    if (metHerkomst.length && !zonderHerkomst.length) {
      return {
        status: CONVERSIESTATUS.EXTERN_MET_HERKOMST,
        grond: `de enige weg is extern en draagt de bronpagina mee: ${metHerkomst[0]}`,
      };
    }
    if (metHerkomst.length && zonderHerkomst.length) {
      /* DE ZWAKSTE VAN DE TWEE WINT. Eén knop zonder herkomst op dezelfde
         pagina maakt die pagina gedeeltelijk onmeetbaar, en een pagina die
         hierop als volledig toerekenbaar wordt geteld, verbergt dat. */
      return {
        status: CONVERSIESTATUS.EXTERN,
        grond: `${metHerkomst.length} van de ${extern.length} externe knoppen draagt de bronpagina `
          + `mee en ${zonderHerkomst.length} niet; de zwakste bepaalt deze stand`,
      };
    }
    if (!herkomstOpExtern) {
      return {
        status: CONVERSIESTATUS.EXTERN,
        grond: `de enige weg is extern: ${extern[0]}. Of hij herkomst meedraagt is NIET GEMETEN — `
          + 'de aanroeper gaf geen `herkomstOpExtern` mee',
      };
    }
    return { status: CONVERSIESTATUS.EXTERN, grond: `de enige weg is extern en draagt geen herkomst: ${extern[0]}` };
  }
  return {
    status: CONVERSIESTATUS.GEEN_WEG,
    grond: 'geen <form> en geen knop naar een conversiebestemming of de agenda',
  };
}

/**
 * De implementatiestatus: komt ACTUEEL overeen met GEWENST?
 *
 * `uitzondering` is de reden uit de integratiematrix wanneer de pas deze
 * pagina met opzet heeft overgeslagen. Dan is de uitkomst BEWUST_ANDERS en
 * niet NIET_AANGESLOTEN — het verschil tussen "nog niet gedaan" en "niet
 * doen", en dat is precies wat directie moet kunnen wegen.
 */
export function implementatiestatusVan({ actueel, gewenst, uitzondering = null }) {
  if (!gewenst) {
    return {
      status: IMPLEMENTATIESTATUS.NIET_VAN_TOEPASSING,
      grond: 'deze pagina hoort geen conversieweg te hebben, dus er is niets aan te sluiten',
    };
  }
  if (actueel.status === CONVERSIESTATUS.ONBEKEND) {
    return { status: IMPLEMENTATIESTATUS.ONBEKEND, grond: 'de actuele stand is niet vastgesteld' };
  }
  if (actueel.status === CONVERSIESTATUS.MET_RAPPORTAGETYPE) {
    return {
      status: IMPLEMENTATIESTATUS.AANGESLOTEN,
      grond: 'de actuele knop draagt het rapportagetype mee naar de aanvraagreis',
    };
  }
  if (uitzondering) {
    return { status: IMPLEMENTATIESTATUS.BEWUST_ANDERS, grond: uitzondering };
  }
  return {
    status: IMPLEMENTATIESTATUS.NIET_AANGESLOTEN,
    grond: `de actuele stand is ${actueel.status} en geen MET_CONTEXT: ${actueel.grond}`,
  };
}

/**
 * De publicatiestatus, afgeleid uit de OORSPRONKELIJKE stand.
 *
 * DIT IS DE REPARATIE. Hiervoor werd dit veld uit de ACTUELE stand afgeleid,
 * en daarmee verdween de vraag die het stelt — "moet hier voor publicatie nog
 * iets gebeuren?" — zodra de integratie had gelopen.
 */
export function publicatiestatusVan({ oorspronkelijk, gewenst, doorverwijzing }) {
  if (doorverwijzing) {
    return {
      status: 'bestaand',
      grond: `doorverwijsstub naar ${doorverwijzing}: zijn functie is een oude URL in leven houden, niet converteren`,
    };
  }
  if (oorspronkelijk.status === CONVERSIESTATUS.ONBEKEND) {
    return {
      status: 'onbekend',
      grond: 'de oorspronkelijke stand van deze pagina is niet te reconstrueren; '
        + 'zie data/seo/cta-nulmeting.json',
    };
  }
  if (!gewenst) {
    return {
      status: 'bestaand',
      grond: 'zonder rapportagetype is er geen propositie om de knop aan af te meten',
    };
  }
  if (oorspronkelijk.status === CONVERSIESTATUS.GEEN_WEG) {
    return {
      status: 'bestaand-zonder-conversieweg',
      grond: `bij de nulmeting had deze pagina geen conversieweg: ${oorspronkelijk.grond}`,
    };
  }
  if (oorspronkelijk.status !== CONVERSIESTATUS.MET_RAPPORTAGETYPE) {
    return {
      status: 'bestaand-te-verbeteren',
      grond: `bij de nulmeting was de conversieweg ${oorspronkelijk.status}: ${oorspronkelijk.grond}`,
    };
  }
  return {
    status: 'bestaand',
    grond: 'bij de nulmeting droeg de knop al het rapportagetype',
  };
}

/** Waarom de productiestatus in deze repository niet te meten is. */
export function productiestatusVan() {
  return {
    status: PRODUCTIESTATUS.NIET_GEMETEN,
    grond:
      'deze repository weet niet wat er live staat. Publicatie gebeurt door een merge naar main '
      + '(ADR-001) en deze branch is niet gepusht. Een read-only controle op de productiehost is '
      + 'een aparte handeling met een eigen procedure; tot die is gedraaid, staat hier '
      + 'NIET_GEMETEN en met opzet geen "nee".',
  };
}
