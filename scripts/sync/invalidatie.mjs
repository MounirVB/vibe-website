/* ============================================================================
   SYNC — CACHE-INVALIDATIE PER BRON: WAT MOET ER OPNIEUW?
   ----------------------------------------------------------------------------
   DATA-04 is al gebouwd. `scripts/rapport/actualisatie.mjs` doet het moeilijke
   deel: een inhoudshash die ophaaldata negeert, een index die per bron weet
   welke RAPPORTAGES hem gebruiken, en een short-circuit die bij gelijke inhoud
   geen enkele rapportage aanraakt. Daar wordt hier niets van nagebouwd; dit
   bestand roept het aan.

   WAT ER ONTBRAK, en waarom dat de helft van het antwoord is.
   Die module kent RAPPORTAGES. De acquisitie-engine levert daarnaast 431
   geïndexeerde PAGINA'S, en die worden door een keten van scripts gemaakt:

     data/bewijs/vestigingen.json
       → scripts/seo/bouw-routes.mjs      schrijft data/seo/routes.json
         → scripts/seo/genereer.mjs       schrijft de HTML en gegenereerd.json
           → scripts/seo/sitemap.mjs      schrijft de sitemaps
         → scripts/seo/classificeer.mjs   schrijft paginaclassificatie.json

   Die keten staat in de code — elk script noemt zijn invoer- en uitvoerpaden —
   en `herbouwketen()` leidt hem daaruit af. Een beheerder die een CBS-cijfer
   vervangt, krijgt dus niet "er moet iets opnieuw" maar de scripts in de
   volgorde waarin ze moeten draaien.

   DE HARDE GRENS: DIT BESTAND DRAAIT NIETS.
   Geen cron, geen daemon, geen watcher, geen `spawn`. De opdrachten zijn
   TEKST. Dat is geen voorzichtigheid maar de kern van de opdracht: de
   generatiescripts schrijven gecommitte bestanden en HTML in de
   repositoriewortel, en in een werkboom waar meerdere sessies tegelijk
   werken is het starten van zo'n keten een beslissing van een mens. De
   `draaiboek()` hieronder zegt WAT er zou moeten draaien en met welke
   frequentie; het uitvoeren blijft bij de hoofdsessie en de directie.
   ========================================================================== */
import {
  nieuweIndex, voegRapportageToe, actualiseer, geraakteRapportages,
  sleutelsUitRapport, inhoudshash, isGewijzigd,
} from '../rapport/actualisatie.mjs';
import { BRONREGISTER, bronsleutels, bron as bronUit, GROND } from '../rapport/integratiebeheer.mjs';
import { bouwGraaf, isScript, uitvoerpaden } from './graaf.mjs';
import { lees } from './codelezer.mjs';
import { leesDataset } from './datasetherkomst.mjs';
import { staatUitSchijf, actualiteitPerBron, ACTUALITEIT, peilmoment } from './actualiteit.mjs';

/* Alles wat deze laag kan aanraden, is een van deze drie. Een opdracht die
   hier niet onder valt, hoort niet in een plan. */
export const SOORT = {
  SCRIPT: 'SCRIPT',           // een script dat een dataset of pagina's herbouwt
  RAPPORTAGES: 'RAPPORTAGES', // rapportages die opnieuw moeten worden gebouwd
  MENS: 'MENS',               // een handeling die geen script kan doen
};

/* ====================================================== de herbouwketen */

/**
 * Van een gewijzigde dataset naar de scripts die daarop volgen, in draaiorde.
 *
 * De keten wordt met een breedte-eerst wandeling door de graaf gebouwd:
 * dataset → wie leest hem → wat schrijft die → wie leest DAT weer. Een script
 * komt pas in de lijst nadat alles waarvan het afhangt erin staat, zodat de
 * uitvoer in de gegeven volgorde kan.
 *
 * `scripts/seo/qa-*.mjs` en `audit.mjs` komen NIET in de keten terecht: zij
 * lezen de uitvoer om hem te keuren en schrijven geen dataset. Dat onderscheid
 * volgt uit de code (zij doen geen `writeFileSync` naar een datapad) en niet
 * uit een lijst namen hier.
 */
export function herbouwketen(gewijzigdeDatasets, { graaf = null, maxRondes = 8 } = {}) {
  const g = graaf || bouwGraaf();
  const stappen = [];
  const overgeslagen = [];
  const bibliotheken = [];
  const gezien = new Set();
  let vers = new Set(gewijzigdeDatasets);
  let ronde = 0;

  while (vers.size && ronde < maxRondes) {
    ronde += 1;
    const volgende = new Set();
    /* Welke scripts lezen iets uit `vers`? */
    const kandidaten = new Map();
    for (const [pad, info] of g.datasets) {
      if (!vers.has(pad)) continue;
      for (const script of info.gelezen_door) {
        if (!kandidaten.has(script)) kandidaten.set(script, new Set());
        kandidaten.get(script).add(pad);
      }
    }
    for (const [script, omdat] of [...kandidaten].sort((a, b) => a[0].localeCompare(b[0]))) {
      const schrijft = [...g.datasets.values()]
        .filter((d) => d.geschreven_door.includes(script))
        .map((d) => d.dataset);
      /* Ook de uitvoer die GEEN dataset is telt mee voor de vraag of dit een
         stap of een keuring is: `sitemap.mjs` schrijft sitemap.xml. */
      const overigeUitvoer = uitvoerpaden(script).filter((p) => !schrijft.includes(p));
      if (gezien.has(script)) {
        /* Een script dat al in de keten staat maar nu om een nieuwe reden
           terugkomt, hoeft niet twee keer te draaien. Wel de reden
           bijschrijven, zodat een lezer ziet waarom hij erin staat. */
        const bestaand = stappen.find((s) => s.script === script);
        if (bestaand) bestaand.omdat = [...new Set([...bestaand.omdat, ...omdat])];
        continue;
      }
      gezien.add(script);

      /* EEN BIBLIOTHEEK IS GEEN STAP. `engine.mjs` leest vier datasets, maar
         `node scripts/rapport/engine.mjs` doet niets: het bestand wordt
         geïmporteerd. Zulke bestanden horen in `bibliotheken`, zodat een
         lezer ziet dat zij meeveranderen zonder dat er iets te draaien valt. */
      if (!isScript(script)) {
        bibliotheken.push({ bestand: script, omdat: [...omdat] });
        continue;
      }

      /* EEN OPHAALSCRIPT HOORT NIET IN DE BENEDENSTROOM.
         `haal-netbeheerder.mjs` leest `data/geo/gemeenten.json` om zijn
         afgeleide te maken, dus hij komt in de wandeling terecht zodra het
         gemeenteregister verandert. Hem dan opnieuw laten draaien betekent een
         ronde verzoeken naar een externe dienst, en dat is iets anders dan het
         herbouwen van een afgeleide. Herkenbaar in de code: een ophaalscript
         doet `fetch(`. Hij staat wél in `overgeslagen`, met de reden — zodat
         een beheerder zelf kan besluiten hem mee te nemen. */
      if ((schrijft.length || overigeUitvoer.length) && isOphaalscript(script)) {
        overgeslagen.push({
          script,
          opdracht: `node ${script}`,
          omdat: [...omdat],
          schrijft,
          waarom: 'dit script haalt bij een externe bron op (het bevat een fetch-aanroep). '
            + 'Opnieuw ophalen is een verversing van die bron en geen herbouw van deze keten; '
            + 'neem hem alleen mee als u die bron werkelijk wilt verversen.',
        });
        continue;
      }

      stappen.push({
        soort: SOORT.SCRIPT,
        ronde,
        script,
        opdracht: `node ${script}`,
        omdat: [...omdat],
        schrijft,
        overige_uitvoer: overigeUitvoer,
        /* Een script zonder enige uitvoer is een LEZER en geen stap in de
           keten: een keuring of een rapportje. Dat staat erbij in plaats van
           hem weg te laten, want een beheerder wil weten dat hij bestaat. */
        is_keuring: schrijft.length === 0 && overigeUitvoer.length === 0,
      });
      for (const pad of schrijft) volgende.add(pad);
    }
    vers = volgende;
  }

  return {
    stappen: stappen.filter((s) => !s.is_keuring),
    keuringen: stappen.filter((s) => s.is_keuring),
    overgeslagen,
    bibliotheken,
    rondes: ronde,
    afgekapt: vers.size > 0,
  };
}

/**
 * Doet dit script een netwerkaanroep?
 *
 * Gemeten over de hele SEO-keten: de vier `haal-*.mjs`-scripts en
 * `haal-bestuurlijke-gebieden.mjs` bevatten `fetch(`; `bouw-routes.mjs`,
 * `genereer.mjs`, `classificeer.mjs`, `sitemap.mjs` en `vrijgeven-r31.mjs`
 * niet. Dat is dus geen naamconventie maar een eigenschap van de code, en hij
 * blijft kloppen als iemand een script omdoopt.
 */
export function isOphaalscript(relpad) {
  const { code } = lees(relpad);
  return /\bfetch\s*\(/.test(code);
}

/* ================================================== het plan voor één bron */

/**
 * Wat moet er opnieuw als deze bron verandert?
 *
 * `nieuweWaarde` is optioneel. Mét waarde wordt de inhoudshash vergeleken en
 * kan het antwoord "niets" zijn — dat is de short-circuit van
 * `actualisatie.mjs` en de reden dat verversen hier goedkoop is. Zónder waarde
 * is dit het plan VOOR HET GEVAL de bron wijzigt, en dan staat er in
 * `gewijzigd: null` dat er niets is vergeleken.
 *
 * `index` en `staat` zijn de bestaande structuren uit `actualisatie.mjs`. Geeft
 * de aanroeper ze niet mee, dan is het rapportagedeel van het plan leeg met de
 * reden erbij — niet "nul rapportages geraakt", want dat is een bewering over
 * een voorraad die wij niet hebben gezien.
 */
export function invalidatieplan(bronsleutel, {
  nieuweWaarde = undefined, index = null, staat = null, graaf = null, nu = peilmoment(),
} = {}) {
  const b = bronUit(bronsleutel);              // weigert een onbekende bron
  const g = graaf || bouwGraaf();
  const info = g.bronnen.get(bronsleutel);
  const eigenDatasets = info ? info.datasets : [];

  /* ---- 1 · is er werkelijk iets gewijzigd? ---- */
  let gewijzigd = null;
  let hash = null;
  let vorige = null;
  if (nieuweWaarde !== undefined) {
    const vorigeStaat = staat || staatUitSchijf({ nu }).staat;
    vorige = vorigeStaat?.[bronsleutel]?.dataversie || null;
    const uitkomst = isGewijzigd(vorige, nieuweWaarde);
    gewijzigd = uitkomst.gewijzigd;
    hash = uitkomst.hash;
  }

  /* ---- 2 · de rapportages, via de bestaande index ---- */
  let rapportages = null;
  if (index) {
    rapportages = nieuweWaarde !== undefined && staat
      ? actualiseer(index, staat, bronsleutel, nieuweWaarde, { nu })
      : geraakteRapportages(index, bronsleutel);
  }

  /* ---- 3 · de datasets en pagina's, via de graaf ---- */
  const keten = eigenDatasets.length
    ? herbouwketen(eigenDatasets, { graaf: g })
    : { stappen: [], keuringen: [], rondes: 0, afgekapt: false };

  /* STAP NUL: wie HAALT deze dataset op? Dat is het script dat hem schrijft,
     en het moet vóór de herbouw draaien. Zonder deze stap begint het plan bij
     het hergenereren van pagina's uit de data die net verouderd bleek. */
  const producenten = [...new Set(eigenDatasets.flatMap(
    (p) => g.datasets.get(p)?.geschreven_door || []
  ))].map((script) => ({
    soort: SOORT.SCRIPT,
    ronde: 0,
    script,
    opdracht: `node ${script}`,
    omdat: eigenDatasets.filter((p) => (g.datasets.get(p)?.geschreven_door || []).includes(script)),
    schrijft: eigenDatasets.filter((p) => (g.datasets.get(p)?.geschreven_door || []).includes(script)),
    is_keuring: false,
  }));

  /* ---- 4 · het handwerk ---- */
  const mensenwerk = [];
  if (!info || (!info.adapters.length && !eigenDatasets.length)) {
    mensenwerk.push({
      soort: SOORT.MENS,
      wat: `${bronsleutel} heeft geen adapter en geen gecommit bestand; er is niets te herbouwen. `
        + 'Aansluiten is ontwikkelwerk en geen verversing.',
    });
  }
  if (b.secretnaam) {
    mensenwerk.push({
      soort: SOORT.MENS,
      wat: `deze bron leest de sleutel \`${b.secretnaam}\` uit de omgeving. Zonder die sleutel `
        + 'levert verversen niets op.',
    });
  }
  if (b.actualisatie?.grond === GROND.GEEN_KLOK) {
    mensenwerk.push({
      soort: SOORT.MENS,
      wat: 'het register geeft deze bron geen actualisatiefrequentie (GEEN_KLOK). Hij verloopt dus '
        + 'nooit automatisch; wanneer hij opnieuw gemeten moet worden, is een besluit.',
    });
  }

  return {
    bron: bronsleutel,
    naam: b.naam,
    gewijzigd,
    hash,
    vorige_hash: vorige,
    /* NIETS DOEN IS EEN GELDIGE UITKOMST, en de meest voorkomende. Bij een
       gelijke inhoudshash wordt de klok verzet en verandert er geen enkel
       document. */
    conclusie: gewijzigd === false
      ? 'de inhoud is gelijk: de bron is opnieuw bevestigd en er hoeft NIETS opnieuw'
      : gewijzigd === null
        ? 'er is geen nieuwe waarde meegegeven; dit is het plan VOOR HET GEVAL deze bron wijzigt'
        : 'de inhoud is gewijzigd; de stappen hieronder moeten in deze volgorde',
    datasets: eigenDatasets,
    modules: info ? info.modules.map((m) => m.module) : [],
    /* De ophaalstap (ronde 0) staat vooraan; daarna de herbouw in
       ketenvolgorde. Bij een gelijke inhoudshash is de lijst leeg. */
    stappen: gewijzigd === false ? [] : [...producenten, ...keten.stappen.filter((s2) => !producenten.some((p2) => p2.script === s2.script))],
    keuringen: keten.keuringen,
    overgeslagen: keten.overgeslagen,
    bibliotheken: keten.bibliotheken || [],
    rapportages: rapportages
      ? {
        geraakt: rapportages.ids?.length ?? 0,
        bezocht: rapportages.bezocht ?? 0,
        voorraad: rapportages.voorraad ?? 0,
        ids: (rapportages.ids || []).slice(0, 25),
      }
      : {
        geraakt: null,
        waarom: 'er is geen rapportage-index meegegeven. Hoeveel rapportages deze bron gebruiken, '
          + 'is daarmee NIET GEMETEN — geef een index uit actualisatie.mjs mee om dat te bepalen.',
      },
    mensenwerk,
    /* Wat deze laag NIET doet, in het plan zelf. Zo kan niemand de uitkomst
       lezen als "het is al gebeurd". */
    uitgevoerd: false,
    uitvoering: 'NIET UITGEVOERD. Deze laag draait geen enkel script: de stappen hierboven zijn '
      + 'tekst. De generatiescripts schrijven gecommitte bestanden en HTML in de repositoriewortel.',
  };
}

/* ====================================================== de volle ronde */

/**
 * Een index vullen uit gerenderde rapportobjecten.
 *
 * Dit is de brug die in de praktijk ontbreekt: `actualisatie.mjs` kan precies
 * uitrekenen welke rapportages een bron gebruiken, maar iemand moet de
 * rapportages eerst aanmelden. `sleutelsUitRapport()` doet de omzetting van
 * leesbare bronnamen naar registersleutels; wat die functie niet kent, komt
 * hier terug in `onbekend` en wordt NIET weggelaten — een bron die in geen
 * index staat, invalideert nooit en toont straks maanden een oud getal.
 */
export function indexUitRapporten(rapporten) {
  const index = nieuweIndex();
  const onbekend = [];
  for (const { id, rapport } of rapporten) {
    const s = sleutelsUitRapport(rapport);
    if (s.onbekend.length) onbekend.push({ id, bronnen: s.onbekend });
    voegRapportageToe(index, id, {
      modules: s.modules,
      bronnen: s.bronnen,
      dataversie: s.dataversie,
    });
  }
  return { index, onbekend };
}

/**
 * HET DRAAIBOEK — wat er zou moeten draaien, en hoe vaak.
 *
 * Dit is met opzet een BESCHRIJVING en geen planning. Er wordt niets
 * ingeschreven in een cron, geen proces gestart en geen timer gezet; de
 * uitvoering is een beslissing van de hoofdsessie en de directie.
 *
 * De frequenties komen uit `BRONREGISTER[x].actualisatie`, met de GROND erbij:
 * `GEMETEN_IN_REGISTER` betekent dat de bron zelf zegt hoe vaak hij verandert,
 * `BELEID` dat wij de horizon hebben gekozen, en `GEEN_KLOK` dat er geen
 * frequentie is. Dat onderscheid hoort in het draaiboek, want alleen het
 * eerste is een feit.
 */
export function draaiboek({ nu = peilmoment(), graaf = null } = {}) {
  const g = graaf || bouwGraaf();
  const actualiteit = actualiteitPerBron({ nu, graaf: g });
  const perBron = new Map(actualiteit.rijen.map((r) => [r.bron, r]));

  const regels = [];
  for (const sleutel of bronsleutels()) {
    const b = BRONREGISTER[sleutel];
    const r = perBron.get(sleutel);
    const info = g.bronnen.get(sleutel);
    const plan = invalidatieplan(sleutel, { graaf: g, nu });

    regels.push({
      bron: sleutel,
      naam: b.naam,
      frequentie_dagen: b.actualisatie?.dagen ?? null,
      grond: b.actualisatie?.grond ?? GROND.GEEN_KLOK,
      /* Een frequentie zonder grond is een getal waar niemand op kan sturen;
         een BELEID-frequentie mag een beheerder veranderen, een
         GEMETEN_IN_REGISTER-frequentie niet zonder nieuwe meting. */
      mag_beheerder_wijzigen: b.actualisatie?.grond === GROND.BELEID,
      laatste_meting: r?.meetdatum ?? null,
      oordeel: r?.oordeel ?? null,
      nu_aan_de_orde: r?.oordeel === ACTUALITEIT.VEROUDERD || r?.oordeel === ACTUALITEIT.GEEN_MEETDATUM,
      gevolg_van_wegvallen: b.gevolg,
      modules: info ? info.modules.map((m) => m.module) : [],
      ophalen: b.adapter || (info && info.adapters.length)
        ? `de adapter(s) ${(info?.adapters || []).map((a) => `${a.functie}()`).join(', ') || b.adapter} aanroepen en de uitkomst door actualiseer() halen`
        : plan.stappen.filter((s2) => s2.ronde === 0).map((s2) => s2.opdracht).join(' ; ')
          || 'geen adapter en geen haalscript: deze bron wordt met de hand ververst',
      daarna: plan.stappen.map((s) => s.opdracht),
      keuringen: plan.keuringen.map((s) => s.opdracht),
    });
  }

  const nuAan = regels.filter((r) => r.nu_aan_de_orde);
  return {
    peildatum: new Date(nu).toISOString().slice(0, 10),
    /* De zwaarste gevolgen bovenaan. Wie dit van boven naar beneden afwerkt,
       repareert eerst de bron die een rapport laat omvallen. */
    nu_aan_de_orde: nuAan.sort((a, b) => zwaarte(b.gevolg_van_wegvallen) - zwaarte(a.gevolg_van_wegvallen)),
    regels,
    uitvoering: 'NIET GEPLAND EN NIET GESTART. Dit draaiboek beschrijft wat er zou moeten draaien. '
      + 'Er is geen cron, geen daemon en geen watcher aangemaakt; dat is een beslissing van de '
      + 'directie en de hoofdsessie.',
    waarschuwingen: actualiteit.waarschuwingen,
  };
}

const ZWAARTE = ['RAPPORT_VALT_OM', 'POORT_VALT_OM', 'MODULE_LEEG', 'DEGRADEERT', 'GEEN'];
const zwaarte = (g) => ZWAARTE.length - ZWAARTE.indexOf(g);

/** De inhoudshash van een dataset op schijf, voor een vergelijking met de staat. */
export function datasethash(relpad) {
  const json = leesDataset(relpad);
  if (json === null) return null;
  return inhoudshash(json);
}
