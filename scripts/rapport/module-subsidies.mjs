/* ============================================================================
   MODULE — SUBSIDIES EN REGELINGEN
   ----------------------------------------------------------------------------
   De rapportagekant van `financieel.mjs`. Vandaag staat er één regeling in het
   prijsregister waarvan de bedragen zijn vastgesteld: SPRILA.

   DIT BLAD REKENT NIETS UIT, EN DAT IS EEN KEUZE.
   `bereken()` kan een subsidiebedrag opleveren, maar daarvoor moet bekend zijn
   hoeveel laadstations van welk vermogen er komen en hoe groot het bedrijf is.
   Die gegevens vraagt de aanvraagpagina niet — dat is het hele punt van deze
   rapportage: u krijgt iets voordat u iets aanlevert. Een bedrag verzinnen op
   een aangenomen aantal laadpunten zou precies de belofte breken die op blad
   één staat.

   Wat hier dus staat zijn de BEDRAGEN PER EENHEID zoals RVO ze publiceert, met
   het voorbehoud erbij. Dat is genoeg om te zien of het de moeite waard is om
   verder te praten, en het bevat geen enkel getal dat wij hebben bedacht.

   DE BEDRAGEN STAAN NIET IN DEZE MODULE. Zij komen uit
   `data/prijzen/prijsstaffels.json`, en die is gevuld uit
   `docs/implementatie-fase1/sprila-herverificatie.md` — een meting aan de
   RVO-pagina met datum, HTTP-status en bytegrootte erbij. Wie een bedrag wil
   wijzigen, wijzigt het register en niet de code.

   DRIE ROLLEN KRIJGEN DIT BLAD NIET. SPRILA sluit overheidsinstellingen
   expliciet uit. Een gemeenteambtenaar een blad voorhouden met bedragen
   waarop zijn organisatie geen recht heeft, is geen service maar ruis.

   EEN VERLOPEN BEDRAG KOMT ER NIET OP (§20, SUB-01, gat G-fb7b0dda). `post()`
   toetste alleen status en zichtbaarheid; de geldigheidsvelden
   `geldig_van`/`geldig_tot` werden niet gelezen, terwijl ALLE sprila-posten op
   `geldig_tot: 2026-12-18` staan. Vanaf 19 december 2026 bleef dit blad
   dezelfde bedragen tonen. De datumpoort staat nu ook hier, met de peildatum
   uit `ctx.peildatum` — die `bouwContext()` in `engine.mjs` al meeleverde.
   ========================================================================== */
import { MODULESTATUS } from './contracten.mjs';
import { laadPrijzen } from './financieel.mjs';
import { PRIJSSTATUS } from './contracten.mjs';
/* ============================================================================
   DE ZES REGELINGEN DIE GEEN REGISTER HADDEN — SUB-01
   ----------------------------------------------------------------------------
   Tot 5 december 2026 droeg dit blad ÉÉN regeling: SPRILA. §20 noemt zeven, en
   het bewijsveld van SUB-01 zei dat van de zes andere — Flex-e, EIA, SDE++,
   DUMAVA, SVVE en relevante lokale subsidies — geen eigen register bestond.

   data/subsidies/regelingen.json is dat register en
   `scripts/rapport/subsidieregelingen.mjs` is zijn keuring en zijn
   actualiteitscontrole. Dit blad is de afnemer: zonder afnemer is een register
   data en geen functionaliteit.
   ========================================================================== */
import {
  beoordeelRegelingen, scanSubsidiegaranties, REGELINGSTAND,
} from './subsidieregelingen.mjs';
/* De NALEVINGSpoort, niet de subsidiepoort. Het acceptatiecriterium van SUB-01
   verbiedt beide beloftes, en de twee patroonsets vangen elkaars zinnen niet —
   zie `klaar()` onderaan. */
import { scanVerbodenBeweringen } from './wetgeving.mjs';

const NAAM = 'Subsidies en regelingen';
const SLEUTEL = 'subsidies';

/* Rollen die SPRILA uitsluit. Gemeten voorwaarde uit de regeling: de
   aanvrager moet economische activiteiten uitvoeren; overheidsinstellingen
   (provincie, gemeente, waterschap, ZBO, openbaar lichaam) zijn uitgesloten. */
const UITGESLOTEN_ROLLEN = new Set(['gemeente']);

const euro = (n) => new Intl.NumberFormat('nl-NL', {
  style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 0,
}).format(n);

/* Welke posten op het blad komen, in welke volgorde, met het label dat de
   lezer herkent. Een sleutel die niet in het register staat of niet is
   goedgekeurd, valt vanzelf weg — zie `post()` hieronder. Hier stond
   `rijenVoor()`, en die functie bestaat in dit bestand niet; zij staat in
   module-infrastructuur.mjs en doet iets anders. */
const AC = [
  ['sprila_ac_11kw_enkel', 'AC-laadstation vanaf 11 kW, één laadpunt'],
  ['sprila_ac_11kw_duo', 'AC-duopaal, 2 × 11 kW'],
  ['sprila_ac_43kw_enkel', 'AC-laadstation vanaf 43 kW, één laadpunt'],
  ['sprila_ac_43kw_duo', 'AC-duopaal, 2 × 43 kW'],
];

const DREMPELS = [
  ['sprila_ondergrens_per_locatie', 'Ondergrens subsidie per locatie'],
  ['sprila_min_subsidiabele_kosten_mkb', 'Minimale subsidiabele kosten, mkb'],
  ['sprila_min_subsidiabele_kosten_grootbedrijf', 'Minimale subsidiabele kosten, groot bedrijf'],
];

/**
 * Voegt hard afgebroken registerregels samen tot alinea's.
 *
 * Het prijsregister bewaart lange teksten als een lijst regels met een lege
 * regel op elke alineagrens; dat houdt het JSON-bestand leesbaar in een
 * diff. Wie de lijst één-op-één als blokken rendert, krijgt een blokje per
 * regel. Een enkele string blijft één alinea.
 */
export function alineas(ruw) {
  if (typeof ruw === 'string') return ruw.trim() ? [ruw.trim()] : [];
  if (!Array.isArray(ruw)) return [];
  const uit = [];
  let nu = [];
  for (const regel of ruw) {
    const r = String(regel ?? '').trim();
    if (!r) { if (nu.length) { uit.push(nu.join(' ')); nu = []; } continue; }
    nu.push(r);
  }
  if (nu.length) uit.push(nu.join(' '));
  return uit;
}

/* ============================================================================
   DE PEILDATUM — EEN VERLOPEN BEDRAG IS GEEN ACTUEEL BEDRAG (§20, SUB-01)
   ----------------------------------------------------------------------------
   GEMETEN GAT (G-fb7b0dda). `post()` toetste alleen de status en de
   zichtbaarheid en keek NIET naar `geldig_van`/`geldig_tot`. Alle zestien
   SPRILA-posten in het register staan op `geldig_tot: 2026-12-18`; vanaf 19
   december 2026 bleef dit blad diezelfde bedragen tonen zolang niemand met de
   hand de status op VERLOPEN zette.

   DE REGEL IS DIE VAN `financieel.mjs` EN NIET EEN TWEEDE REGEL. Daar staat
   hij als: geldigheid staat LOS van de status — een post die GOEDGEKEURD heet
   maar buiten zijn venster wordt opgevraagd, is niet goedgekeurd voor die
   datum, en beide richtingen tellen. Dezelfde vergelijking, hier op de
   bladkant. ISO-datums (JJJJ-MM-DD) zijn lexicografisch te vergelijken; dat
   doet de rekenkern ook.

   DE PEILDATUM IS NOOIT EEN AFWEZIGE WAARDE. `undefined > '2026-12-18'` is
   `false`, en dan is elke verlopen post weer geldig — de vierde van de
   dertien valkuilen van deze boom. `bepaalPeildatum()` valt daarom terug op
   de dag van vandaag en nooit op 'geen grens'.
   ========================================================================== */
const ISO_DATUM = /^\d{4}-\d{2}-\d{2}$/;

export function bepaalPeildatum(ruw) {
  if (typeof ruw === 'string' && ISO_DATUM.test(ruw.trim())) return ruw.trim();
  /* GEEN BRUIKBARE DATUM MEEGEKREGEN: de klok, en niet 'geen grens'. Een
     onleesbare peildatum is geen reden om de datumpoort uit te zetten. */
  return new Date().toISOString().slice(0, 10);
}

/** Valt deze post binnen zijn geldigheidsvenster op `op`? */
function geldigOp(p, op) {
  if (p.geldig_van && op < p.geldig_van) return false;
  if (p.geldig_tot && op > p.geldig_tot) return false;
  return true;
}

/**
 * Een post uit het register, maar alleen als hij werkelijk goedgekeurd is EN
 * op de peildatum geldig is.
 */
function post(reg, sleutel, op) {
  const p = (reg.posten || []).find((x) => x.sleutel === sleutel);
  if (!p) return null;
  if (p.status !== PRIJSSTATUS.GOEDGEKEURD) return null;
  if (p.zichtbaarheid && p.zichtbaarheid !== 'PUBLIEK') return null;
  if (!geldigOp(p, op)) return null;
  return p;
}

function acRijen(reg, op) {
  const rijen = [];
  for (const [basis, label] of AC) {
    const mkb = post(reg, `${basis}_mkb`, op);
    const groot = post(reg, `${basis}_grootbedrijf`, op);
    if (!mkb && !groot) continue;
    rijen.push([label, mkb ? euro(mkb.waarde) : '—', groot ? euro(groot.waarde) : '—']);
  }
  return rijen;
}

function dcRijen(reg, op) {
  const mkb = post(reg, 'sprila_dc_per_station_mkb', op);
  const groot = post(reg, 'sprila_dc_per_station_grootbedrijf', op);
  const staffel = mkb?.staffel || groot?.staffel;
  if (!Array.isArray(staffel)) return [];
  return staffel.map((band) => {
    const g = (groot?.staffel || []).find((x) => x.van === band.van);
    return [
      `DC-snellader vanaf ${new Intl.NumberFormat('nl-NL').format(band.van)} kW`,
      mkb ? euro(band.waarde) : '—',
      g ? euro(g.waarde) : '—',
    ];
  });
}

function batterijRijen(reg, op) {
  const mkb = post(reg, 'sprila_batterij_per_kwh_mkb', op);
  const groot = post(reg, 'sprila_batterij_per_kwh_grootbedrijf', op);
  const max = post(reg, 'sprila_batterij_max_kwh', op);
  const rijen = [];
  if (mkb || groot) {
    rijen.push([
      'Stationaire of geïntegreerde batterij, per kWh',
      mkb ? euro(mkb.waarde) : '—',
      groot ? euro(groot.waarde) : '—',
    ]);
  }
  if (max) {
    rijen.push([
      'Maximaal subsidiabel batterijvermogen',
      `${new Intl.NumberFormat('nl-NL').format(max.waarde)} kWh`,
      `${new Intl.NumberFormat('nl-NL').format(max.waarde)} kWh`,
    ]);
  }
  return rijen;
}

/**
 * Het subsidieblad.
 *
 * `opties.pad` GAAT DOOR NAAR `laadPrijzen()`, en dat is geen gemak maar een
 * meetvoorwaarde — dezelfde reden die bij `wetgevingModule()` staat. Met
 * uitsluitend het productieregister is één tak hieronder onbereikbaar: de
 * statuspoort in `post()`, die een post weglaat die niet GOEDGEKEURD of niet
 * PUBLIEK is. Gemeten op 4 december 2026 staan ALLE sprila-posten op
 * GOEDGEKEURD, dus die poort vuurt nooit en een toets erover zou nul keer
 * treffen. Mét dit doorgeefluik is zij met een wegwerpregister te meten, en
 * dat is precies wat `test/module-subsidies.test.mjs` doet.
 *
 * @param {object} feiten
 * @param {object} [ctx]     onder meer `rol`
 * @param {object} [opties]  `{ pad }` — het prijsregister dat gelezen wordt
 */
export function subsidiesModule(feiten, ctx = {}, opties = {}) {
  /* DE PEILDATUM STAAT BOVENAAN, zodat elke uitgang hem kan noemen. Een blad
     dat niet zegt tegen welke datum het is beoordeeld, is niet na te rekenen. */
  const op = bepaalPeildatum(ctx.peildatum);

  if (!feiten || feiten._blokkade) {
    return {
      naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [],
      peildatum: op,
      waarom: 'Er is geen rapportage opgesteld, dus er is ook geen regeling bij te zoeken.',
    };
  }

  /* ======================= DE ROLPOORT IS PER REGELING EN NIET PER BLAD =====
     HIER STOND EEN VROEGE UITGANG: rol 'gemeente' → het hele blad LEEG, met de
     reden dat SPRILA overheidsinstellingen uitsluit. Dat was juist zolang dit
     blad UITSLUITEND SPRILA droeg.

     Sinds het blad zeven regelingen draagt, is dezelfde uitgang een verlies:
     de gemeten doelgroep van DUMAVA noemt letterlijk 'gebouwen van decentrale
     overheden' en 'openbare lichamen die door gemeenten, provincies of
     waterschappen zijn ingesteld'. Een gemeenteambtenaar een leeg blad geven
     verbergt dan precies de regeling die voor hem is gemaakt.

     DE BESCHERMING BLIJFT, EN DIE IS WAT ZIJ WAS: geen SPRILA-bedrag voor een
     uitgesloten rol. Zie `sprilaUitgesloten` hieronder — de SPRILA-tabel, de
     drempels en het registervoorbehoud vervallen dan, met de reden als
     voorbehoudblok op het blad. De regelingen waarvoor de rol niet is
     uitgesloten, blijven staan. */
  const sprilaUitgesloten = UITGESLOTEN_ROLLEN.has(ctx.rol);

  /* DE ZES REGELINGEN WORDEN EERST GEBOUWD, want elke uitgang hieronder moet
     ze kunnen meenemen. Een SPRILA die wegvalt, maakt de andere zes niet
     onwaar — en een blad dat op LEEG gaat omdat één van de zeven regelingen
     buiten haar venster valt, verbergt de zes die er wél staan. */
  const regelingen = regelingdeel(ctx, opties, op);

  let reg;
  try {
    reg = opties.pad ? laadPrijzen(opties.pad) : laadPrijzen();
  } catch (e) {
    return klaar({
      op,
      blokken: regelingen.blokken,
      bronnen: regelingen.bronnen,
      bijlage: regelingen.bijlage,
      regelingen,
      /* HET PRIJSREGISTER IS ONLEESBAAR EN DAT BLIJFT EEN REDEN. Hij is niet
         meer de hele uitkomst: de zes andere regelingen komen uit een ánder
         register en zijn wel gelezen. */
      waarom: `Het prijsregister is niet te lezen: ${e.message}`,
      waarom_soort: 'PRIJSREGISTER_ONLEESBAAR',
    });
  }

  const groep = reg.groepen?.sprila;
  const groepBronUrl = groep?.bron_url || null;
  const groepGemeten = groep?.gemeten_op || null;
  const rijen = [...acRijen(reg, op), ...dcRijen(reg, op), ...batterijRijen(reg, op)];
  const drempels = DREMPELS
    .map(([s, label]) => [label, post(reg, s, op)])
    .filter(([, p]) => p)
    /* ELKE KENMERKREGEL DRAAGT ZIJN BRON. Acceptatiecriterium A1.3, en de
       toets eronder vuurde meteen: hier stond alleen label en waarde. Een
       bedrag zonder herkomst is in dit document precies wat niet mag. */
    .map(([label, p]) => ({
      label, waarde: euro(p.waarde),
      herkomst: 'VASTGESTELD_FEIT',
      bron: 'RVO — SPRILA',
      bron_url: groepBronUrl,
      opgehaald: groepGemeten,
    }));

  /* ================= DE SPRILA-UITSLUITING, NU ALS BLOK EN NIET ALS UITGANG */
  if (sprilaUitgesloten) {
    return klaar({
      op,
      blokken: [
        {
          soort: 'voorbehoud',
          kop: 'SPRILA staat niet op dit blad',
          tekst:
            'SPRILA sluit overheidsinstellingen uit — provincie, gemeente, waterschap, ZBO en '
            + 'openbaar lichaam. U vraagt deze rapportage aan namens een gemeente, dus laten wij de '
            + 'bedragen van die regeling weg in plaats van ze voor te houden. De regelingen '
            + 'hieronder sluiten uw organisatievorm niet uit.',
        },
        ...regelingen.blokken,
      ],
      bronnen: regelingen.bronnen,
      bijlage: regelingen.bijlage,
      regelingen,
      waarom:
        'SPRILA sluit overheidsinstellingen uit — provincie, gemeente, waterschap, ZBO en '
        + 'openbaar lichaam. U vraagt deze rapportage aan namens een gemeente, dus laten wij de '
        + 'bedragen van die regeling weg in plaats van ze voor te houden.',
      waarom_soort: 'ROL_UITGESLOTEN',
    });
  }

  if (!rijen.length) {
    /* ======================================================================
       TWEE LEGE STATEN DIE NIET DEZELFDE ZIJN
       ----------------------------------------------------------------------
       'er staat niets in het register' en 'wat er staat is buiten zijn
       geldigheidsvenster' sturen de lezer naar een andere handeling: het
       eerste vraagt een vastgesteld bedrag, het tweede een HERMETING bij de
       bron. Eén gezamenlijke tekst zou het tweede als het eerste laten lezen,
       en dan wacht iemand op RVO terwijl er een meting openstaat.

       DE REDEN KOMT UIT HET REGISTER EN NIET UIT EEN AANNAME: hij wordt pas
       'buiten de geldigheid' genoemd wanneer er werkelijk sprila-posten zijn
       die op de peildatum zouden zijn weggevallen.
       ====================================================================== */
    const sprilaPosten = (reg.posten || []).filter((p) => String(p.sleutel).startsWith('sprila_'));
    const goedgekeurd = sprilaPosten.filter(
      (p) => p.status === PRIJSSTATUS.GOEDGEKEURD
        && (!p.zichtbaarheid || p.zichtbaarheid === 'PUBLIEK'),
    );
    const buitenVenster = goedgekeurd.filter((p) => !geldigOp(p, op));

    if (goedgekeurd.length && buitenVenster.length === goedgekeurd.length) {
      const tot = goedgekeurd.map((p) => p.geldig_tot).filter(Boolean).sort().at(-1) || null;
      const van = goedgekeurd.map((p) => p.geldig_van).filter(Boolean).sort()[0] || null;
      const verlopen = Boolean(tot) && op > tot;
      const waarom = verlopen
        ? 'De bedragen van deze regeling zijn verlopen: zij golden tot en met '
          + `${tot}, en dit document heeft peildatum ${op}. Wij houden u geen bedrag voor dat `
          + 'buiten zijn geldigheid valt. Zodra de regeling bij de bron is hermeten, staat het '
          + 'nieuwe bedrag hier met zijn meetdatum erbij.'
        : `De bedragen van deze regeling gaan pas gelden vanaf ${van}, en dit document heeft `
          + `peildatum ${op}. Een bedrag van volgende week is vandaag net zo onbruikbaar als een `
          + 'bedrag van vorig jaar, dus wij laten het weg.';
      return klaar({
        op,
        blokken: [
          /* DE REDEN STAAT OP HET BLAD EN NIET ALLEEN IN HET VELD. Zij was de
             hele uitkomst toen dit blad één regeling droeg; nu staat zij als
             blok bóven de zes andere, zodat een lezer ziet dat SPRILA
             ontbreekt en waarom. */
          {
            soort: 'voorbehoud',
            kop: verlopen
              ? 'De SPRILA-bedragen staan niet op dit blad: zij zijn verlopen'
              : 'De SPRILA-bedragen staan niet op dit blad: zij gelden nog niet',
            tekst: waarom,
          },
          ...regelingen.blokken,
        ],
        bronnen: regelingen.bronnen,
        bijlage: regelingen.bijlage,
        regelingen,
        waarom,
        waarom_soort: verlopen ? 'VERLOPEN' : 'NOG_NIET_GELDIG',
        extra: { geldig_van: van, geldig_tot: tot },
      });
    }

    const waarom =
      'Er staat op dit moment geen regeling met vastgestelde bedragen in het prijsregister. Dat is '
      + 'een lege staat met een reden en geen nul: zodra een bedrag is vastgesteld, staat het '
      + 'hier met dezelfde herkomstregels als de rest van deze rapportage.';
    return klaar({
      op,
      blokken: [
        { soort: 'voorbehoud', kop: 'Er staan geen SPRILA-bedragen in het register', tekst: waarom },
        ...regelingen.blokken,
      ],
      bronnen: regelingen.bronnen,
      bijlage: regelingen.bijlage,
      regelingen,
      waarom,
      waarom_soort: 'GEEN_VASTGESTELDE_BEDRAGEN',
    });
  }

  const blokken = [
    {
      soort: 'tabel',
      kop: 'SPRILA — wat de regeling per eenheid uitkeert',
      kolommen: ['Waarvoor', 'Mkb', 'Groot bedrijf'],
      rijen,
      voet:
        `Bedragen zoals RVO ze publiceert, gemeten op ${groep?.gemeten_op || 'de meetdatum in het register'}. ` +
        'Voor het mkb is het bedrag doorgaans het dubbele van dat voor een groot bedrijf. ' +
        /* DE PEILDATUM IN DE VOET, en dat is geen opsmuk: zonder die regel is
           van een afgedrukt blad niet te zien tegen welke datum de geldigheid
           is beoordeeld, en een PDF overleeft zijn geldigheidsvenster. */
        `Beoordeeld op geldigheid tegen peildatum ${op}.`,
    },
  ];

  if (drempels.length) {
    blokken.push({ soort: 'kenmerken', kop: 'Drempels die de regeling stelt', regels: drempels });
  }

  blokken.push({
    soort: 'voorbehoud',
    kop: 'Waarom hier geen bedrag voor úw situatie staat',
    tekst:
      'Een subsidiebedrag volgt uit het aantal laadpunten, hun vermogen en de omvang van uw ' +
      'bedrijf. Die gegevens hebben wij niet gevraagd — u hoeft niets aan te leveren voordat u ' +
      'iets terugkrijgt. Zodra bekend is wat u wilt plaatsen, rekenen wij het bedrag uit met ' +
      'precies de tabel hierboven, en dan staat elke stap in de berekening in het document.',
  });

  /* HET VOORBEHOUD UIT HET REGISTER, LETTERLIJK. Niet samengevat: het bevat
     een overtekening met peildatum en drie uitsluitingsgronden, en elke
     verkorting daarvan maakt de regeling gunstiger dan zij is.

     Het register bewaart zulke teksten als HARD AFGEBROKEN REGELS met een
     lege regel tussen de alinea's — dezelfde vorm als `toelichting`. Hier
     stond een lus over de losse regels, en dat leverde veertien omkaderde
     blokjes van één regel op in plaats van vier alinea's. */
  const voorbehouden = alineas(groep?.voorbehoud);
  if (voorbehouden.length) {
    /* ÉÉN kader met vier alinea's, niet vier kaders. Vier omlijnde blokken
       onder elkaar lezen als vier afzonderlijke waarschuwingen en kosten
       bovendien drie bladen; het is één voorbehoud met vier onderdelen.
       `alinea()` in de renderer splitst op regelovergangen. */
    blokken.push({
      soort: 'voorbehoud',
      kop: 'Wat u over deze regeling moet weten voordat u erop rekent',
      tekst: voorbehouden.join('\n\n'),
    });
  }

  return klaar({
    op,
    blokken: [...blokken, ...regelingen.blokken],
    bronnen: [groep?.bron || 'RVO — SPRILA', ...regelingen.bronnen],
    bijlage: regelingen.bijlage,
    regelingen,
  });
}

/* ============================================================================
   DE AFSLUITING — ÉÉN UITGANG MET ÉÉN POORT EROP
   ----------------------------------------------------------------------------
   Elke uitgang van dit blad loopt hierlangs, en dat is geen netheid maar de
   enige manier waarop de toezeggingspoort iets waard is. `module-wetgeving.mjs`
   doet hetzelfde met `scanVerbodenBeweringen`, en met dezelfde reden erbij:
   een belofte die in deze module ONTSTAAT, raakt een scan op het register
   niet.

   EEN BLAD IS LEEG WANNEER ER NIETS OP STAAT, en niet wanneer één van de zeven
   regelingen wegvalt. Dat verschil is precies wat er met SUB-01 is veranderd:
   zolang dit blad uitsluitend SPRILA droeg, waren 'SPRILA valt weg' en 'het
   blad is leeg' hetzelfde — nu niet meer.
   ========================================================================== */
function klaar({
  op, blokken = [], bronnen = [], bijlage = null, regelingen = null,
  waarom = null, waarom_soort = null, extra = {},
}) {
  /* EEN BLAD DAT ALLEEN REDENEN DRAAGT, IS EEN LEEG BLAD. Daarom wordt de
     inhoud geteld VOORDAT de foutmelding van het subsidieregister erbij komt:
     anders zou een blad met twee foutmeldingen en nul regelingen op GEREED
     staan. */
  const inhoud = blokken.length;
  const alles = [...blokken];
  if (regelingen?.fout && inhoud) {
    alles.push({
      soort: 'voorbehoud',
      kop: 'De overige regelingen staan niet op dit blad',
      tekst: `Het subsidieregister is niet te gebruiken: ${regelingen.fout}`,
    });
  }

  const redenen = [waarom, regelingen?.fout ? `Het subsidieregister is niet te gebruiken: ${regelingen.fout}` : null]
    .filter(Boolean).join(' ');

  const uit = {
    naam: NAAM,
    sleutel: SLEUTEL,
    status: inhoud ? MODULESTATUS.GEREED : MODULESTATUS.LEEG,
    blokken: inhoud ? alles : [],
    bronnen: inhoud ? [...new Set(bronnen.filter(Boolean))] : [],
    peildatum: op,
    ...(redenen ? { waarom: redenen } : {}),
    ...(waarom_soort ? { waarom_soort } : {}),
    ...(bijlage && inhoud ? { bijlage } : {}),
    ...extra,
  };

  /* ======================= TWEE POORTEN OP DE EIGEN UITVOER =================
     Het acceptatiecriterium van SUB-01 noemt er twee: "geen gegarandeerde
     subsidie OF COMPLIANCE geclaimd". Dat zijn twee verschillende beloftes en
     dus twee poorten:

       scanSubsidiegaranties   S1..S6 — een toezegging over een subsidie
       scanVerbodenBeweringen  W1..W6 — een uitspraak over naleving

     ZIJ VANGEN ELKAARS ZINNEN NIET. Gemeten: 'u krijgt de subsidie zodra u
     aanvraagt' komt door alle zes W-patronen heen, en 'uw pand voldoet aan de
     wet' door alle zes S-patronen. Eén van de twee hier aanroepen zou de helft
     van het criterium onbewaakt laten.

     Een lijst bevindingen; leeg is schoon. Vuurt een van de twee, dan gaat het
     blad eruit en staat de bevinding in de reden — een belofte doorlaten is
     erger dan een leeg blad. */
  const bevindingen = [
    ...scanSubsidiegaranties({ blokken: uit.blokken, bijlage: uit.bijlage }, 'module-subsidies'),
    ...scanVerbodenBeweringen({ blokken: uit.blokken, bijlage: uit.bijlage }, 'module-subsidies'),
  ];
  if (bevindingen.length) {
    return {
      naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [],
      peildatum: op,
      waarom:
        'Dit blad is tegengehouden door de eigen controle op subsidietoezeggingen en '
        + 'nalevingsbeweringen: '
        + `${bevindingen.map((b) => `${b.code} op ${b.pad} ("${b.tekst}") — ${b.waarom}`).join('; ')}.`,
      waarom_soort: 'TOEZEGGING_GEBLOKKEERD',
    };
  }

  if (regelingen) {
    uit.regelingen = {
      versie: regelingen.versie,
      peildatum: regelingen.peildatum,
      aantallen: regelingen.aantallen,
      verlopen: regelingen.verlopen,
      uitgesloten: regelingen.uitgesloten,
      fout: regelingen.fout,
    };
  }
  return uit;
}

/* ============================================================================
   DE ZES REGELINGEN OP HET BLAD
   ----------------------------------------------------------------------------
   DE TABEL TELT, DE BIJLAGE VERTELT. Dat is de gemeten les uit
   `module-wetgeving.mjs`: daar zette de eerste opzet alle open punten per
   verplichting in één tabelcel, en de langste cel werd 947 tekens. De
   doelgroepomschrijving van DUMAVA is 340 tekens; die hoort niet in een cel
   van een tabel met vier kolommen. Op het kernblad staan dus korte, harde
   feiten — stand, periode, meetdatum — en de omschrijvingen staan in de
   bijlage.

   EEN VERLOPEN REGELING LEVERT GEEN BEDRAGEN. `beoordeelRegelingen()` laat ze
   al weg en zegt hoeveel; dit blad noemt dat getal, want een weglating zonder
   telling is een stille bewering dat er niets was.
   ========================================================================== */
const datumNl = (iso) => {
  if (!iso) return null;
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
};

function bedragTekst(b) {
  if (b.soort === 'PERCENTAGE') return `${new Intl.NumberFormat('nl-NL').format(b.waarde)}%`;
  return euro(b.waarde);
}

function periodeTekst(u) {
  if (u.open_van && u.open_tot) return `${datumNl(u.open_van)} t/m ${datumNl(u.open_tot)}`;
  if (u.open_tot) return `tot en met ${datumNl(u.open_tot)}`;
  if (u.open_van) return `vanaf ${datumNl(u.open_van)}`;
  return 'niet gemeten';
}

function regelingdeel(ctx, opties, op) {
  let uitkomst;
  try {
    uitkomst = beoordeelRegelingen({
      peildatum: op,
      rol: ctx.rol || null,
      register: opties.subsidieregister || null,
      pad: opties.subsidiepad || null,
    });
  } catch (e) {
    /* GEEN STILTE, EN OOK GEEN BLAD DAT ALLEEN UIT REDENEN BESTAAT. De fout
       gaat als `fout` terug; `klaar()` zet hem als voorbehoud op het blad
       zodra er inhoud is om hem bij te zetten, en laat het blad LEEG met de
       reden wanneer er niets anders is. Een blad met twee foutmeldingen en
       nul regelingen is geen gevuld blad. */
    return {
      blokken: [],
      bronnen: [],
      bijlage: null,
      versie: null,
      peildatum: op,
      aantallen: null,
      verlopen: [],
      uitgesloten: [],
      fout: e.message,
    };
  }

  /* WAT ER NIET OP HET BLAD KOMT, EN WAAROM. Drie categorieën en elk met een
     eigen behandeling:
       · rol UITGESLOTEN  → niet in de tabel, wel bij naam genoemd
       · VERLOPEN         → wel in de tabel met de stand, maar zonder bedragen
       · SPRILA           → staat al in zijn eigen tabel hierboven */
  const uitgesloten = uitkomst.uitkomsten.filter((u) => u.rol_past === false);
  const tonen = uitkomst.uitkomsten.filter((u) => u.rol_past !== false && u.sleutel !== 'sprila');
  const verlopen = uitkomst.uitkomsten.filter((u) => u.stand === REGELINGSTAND.VERLOPEN);

  const blokken = [];
  if (tonen.length) {
    blokken.push({
      soort: 'tabel',
      kop: 'Regelingen waarnaar het waard is te kijken',
      kolommen: ['Regeling', 'Stand van het loket', 'Aanvraagperiode', 'Bron gelezen op'],
      rijen: tonen.map((u) => [
        u.afkorting || u.naam,
        u.stand_label,
        periodeTekst(u),
        datumNl(u.bron?.opgehaald) || 'onbekend',
      ]),
      voet:
        `Beoordeeld tegen peildatum ${op}; register ${uitkomst.versie}, opgesteld `
        + `${uitkomst.opgesteld}${uitkomst.dagen_oud === null ? '' : ` (${uitkomst.dagen_oud} dagen vóór deze peildatum)`}. `
        + 'Een gesloten loket staat er met opzet bij: weten dat een ronde voorbij is, is iets anders '
        + 'dan niet weten dat de regeling bestaat. Wat elke regeling vraagt en van wie, staat in de '
        + 'technische bijlage.',
    });
  }

  /* DE BEDRAGEN PER EENHEID, met per regel de bron en de peildatum ernaast —
     dezelfde eis die de SPRILA-drempels hierboven dragen. */
  const bedragregels = tonen.flatMap((u) => (u.bedragen || []).map((b) => ({
    label: `${u.afkorting || u.naam} — ${b.wat}`,
    waarde: bedragTekst(b),
    herkomst: 'VASTGESTELD_FEIT',
    bron: u.bron?.naam || null,
    bron_url: u.bron?.url || null,
    opgehaald: u.bron?.opgehaald || null,
  })));
  if (bedragregels.length) {
    blokken.push({
      soort: 'kenmerken',
      kop: 'Wat deze regelingen per eenheid uitkeren',
      regels: bedragregels,
    });
  }

  if (verlopen.length) {
    blokken.push({
      soort: 'voorbehoud',
      kop: `${verlopen.length === 1 ? 'Eén regeling draagt' : `${verlopen.length} regelingen dragen`} een uitspraak die niet meer actueel is`,
      tekst:
        verlopen
          .map((u) => `· ${u.afkorting || u.naam}: ${u.stand_waarom} `
            + `${u.bedragen_weggelaten ? `De ${u.bedragen_weggelaten} gemeten bedragen zijn van dit blad weggelaten.` : 'Er stonden geen bedragen bij.'}`)
          .join('\n')
        + '\n\nWij laten zo\'n bedrag met opzet weg in plaats van het te tonen: een bedrag dat bij '
        + 'een verstreken termijn hoort, leest als een bedrag van vandaag.',
    });
  }

  if (uitgesloten.length) {
    blokken.push({
      soort: 'voorbehoud',
      kop: `${uitgesloten.length === 1 ? 'Eén regeling sluit' : `${uitgesloten.length} regelingen sluiten`} uw organisatievorm uit`,
      tekst: uitgesloten.map((u) => `· ${u.afkorting || u.naam}: ${u.rol_waarom}`).join('\n'),
    });
  }

  if (blokken.length) {
    blokken.push({
      soort: 'voorbehoud',
      kop: 'Wat hierboven NIET staat',
      tekst: uitkomst.geen_garantie,
    });
  }

  const bijlage = tonen.length ? {
    blokken: [
      {
        soort: 'tabel',
        kop: 'Per regeling: voor wie zij is en waar wij het hebben gelezen',
        kolommen: ['Regeling', 'Voor wie de bron haar bedoelt', 'Vindplaats'],
        rijen: tonen.map((u) => [
          u.naam,
          u.doelgroep,
          [u.bron?.url, u.bron?.opgehaald].filter(Boolean).join(' · ') || '—',
        ]),
        /* NIET "LETTERLIJK VAN DE BRON", en dat is een licentiegrens en geen
           bescheidenheid. `RECHTEN.rvo_subsidies` zegt: "Overgenomen zijn de
           BEDRAGEN uit een gepubliceerde subsidieregeling, niet de
           paginatekst." Een doelgroepomschrijving als citaat opvoeren zou het
           gebruiksrecht oprekken dat hier is vastgelegd. De omschrijving is
           dus ONZE weergave van een gemeten gegeven, en dat staat erbij. */
        voet:
          'Deze doelgroepomschrijvingen zijn onze weergave van wat de bron over haar doelgroep '
          + 'zegt, en geen citaat: het vastgelegde gebruiksrecht op deze bron gaat over de '
          + 'bedragen uit een gepubliceerde regeling en niet over de paginatekst. De grond per '
          + 'regeling staat in data/subsidies/regelingen.json. Of uw organisatie binnen de '
          + 'omschrijving valt, stelt deze rapportage niet vast — lees daarvoor de regeling zelf '
          + 'via de vindplaats hiernaast. Van de lokale en provinciale regelingen staan het '
          + 'publicatiekenmerk, de publicatiedatum en de directe link per bekendmaking op het '
          + 'blad "Wat er in dit gebied speelt"; dat is de voorwaarde die de bron van die '
          + 'bekendmakingen stelt.',
      },
      /* WAT ER NIET IS GEMETEN, PER REGELING. Dit is geen bijzaak: een lezer
         die een percentage ziet en geen maximum, moet kunnen zien dat het
         maximum niet op de gelezen pagina stond — en niet dat er geen maximum
         is. */
      ...(tonen.some((u) => (u.niet_gemeten || []).length)
        ? [{
          soort: 'tabel',
          kop: 'Wat wij per regeling NIET hebben kunnen meten',
          kolommen: ['Regeling', 'Niet gemeten'],
          rijen: tonen
            .filter((u) => (u.niet_gemeten || []).length)
            .map((u) => [u.afkorting || u.naam, u.niet_gemeten.join(' · ')]),
          /* ================================================================
             EEN CODEWOORD IN EEN KLANTDOCUMENT, EN DE POORT HAD GELIJK
             ----------------------------------------------------------------
             HIER STOND: "Een niet gemeten gegeven staat in het register op
             null en niet op nul." GEMETEN op de voorbeeldenset van
             5 december 2026: de bladkeuring gaf daarop FOUT
             `onopgeloste_waarde` op ELK van de twintig technische bijlagen —
             twintig van de twintig, en dus EINDOORDEEL = FAIL op
             `keur-bladen.mjs` ongeacht wat er verder op de bladen stond.

             MIJN EERSTE REPARATIE WAS DE VERKEERDE. Ik heb de controle een
             uitzondering gegeven voor een woord dat 'in lopende tekst' staat,
             en `scripts/rapport/test/bladkeuring.test.mjs` wees meteen aan
             waarom dat fout is: zij eist dat 'Het dak meet undefined m².' een
             bevinding blijft, en dat staat net zo goed in lopende tekst. Een
             uitzondering die de ene zin doorlaat, laat de andere ook door.

             DE POORT HAD DUS GELIJK EN DE ZIN WAS DE FOUT. `null` is een
             woord uit de code; in een document dat een klant leest hoort
             Nederlands te staan. De uitspraak zelf blijft woord voor woord
             overeind — zij ging nooit over het woord maar over het
             ONDERSCHEID tussen een ontbrekende meting en een bedrag van nul,
             en dat onderscheid staat er nu zonder het codewoord.

             DE POORT IS NIET AANGERAAKT. `onopgeloste_waarde` is nog precies
             zo streng als zij was; er is geen patroon verruimd en geen
             uitzondering bijgekomen. */
          voet:
            'Een gegeven dat wij niet hebben kunnen meten, ONTBREEKT in het register. Dat is iets '
            + 'anders dan een bedrag van nul, en dat verschil staat hier omdat het de lezer naar '
            + 'een andere handeling stuurt: een ontbrekende meting vraagt een blik op de bron, een '
            + 'bedrag van nul vraagt dat niet.',
        }]
        : []),
      ...(tonen.some((u) => u.budget)
        ? [{
          soort: 'tabel',
          kop: 'Budget en budgetstand per regeling',
          kolommen: ['Regeling', 'Budget', 'Stand per', 'Toelichting'],
          rijen: tonen.filter((u) => u.budget).map((u) => [
            u.afkorting || u.naam,
            u.budget.totaal === null ? 'niet gemeten' : euro(u.budget.totaal),
            u.budget.stand_per ? datumNl(u.budget.stand_per) : 'niet gemeten',
            u.budget.toelichting || '—',
          ]),
          voet:
            'Een budgetstand verandert per dag. Zonder de datum ernaast is niet te zien of u naar '
            + 'vorige week of naar vorig jaar kijkt, en daarom staat die kolom er. Een overtekend '
            + 'budget betekent dat er meer is aangevraagd dan er beschikbaar is.',
        }]
        : []),
      ...(tonen.some((u) => u.wijziging_aangekondigd)
        ? [{
          soort: 'kenmerken',
          kop: 'Aangekondigde wijzigingen',
          regels: tonen.filter((u) => u.wijziging_aangekondigd).map((u) => ({
            label: `${u.afkorting || u.naam} — per ${datumNl(u.wijziging_aangekondigd.per)}`,
            waarde: u.wijziging_aangekondigd.wat,
            herkomst: 'VASTGESTELD_FEIT',
            bron: u.bron?.naam || null,
            bron_url: u.wijziging_aangekondigd.bron || u.bron?.url || null,
            opgehaald: u.bron?.opgehaald || null,
          })),
        }]
        : []),
    ],
  } : null;

  return {
    blokken,
    bronnen: tonen.map((u) => u.bron?.naam).filter(Boolean),
    bijlage,
    versie: uitkomst.versie,
    opgesteld: uitkomst.opgesteld,
    peildatum: uitkomst.peildatum,
    aantallen: uitkomst.aantallen,
    verlopen: verlopen.map((u) => u.sleutel),
    uitgesloten: uitgesloten.map((u) => u.sleutel),
    fout: null,
  };
}
