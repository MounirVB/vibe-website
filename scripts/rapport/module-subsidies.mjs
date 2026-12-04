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
   ========================================================================== */
import { MODULESTATUS } from './contracten.mjs';
import { laadPrijzen } from './financieel.mjs';
import { PRIJSSTATUS } from './contracten.mjs';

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

/** Een post uit het register, maar alleen als hij werkelijk goedgekeurd is. */
function post(reg, sleutel) {
  const p = (reg.posten || []).find((x) => x.sleutel === sleutel);
  if (!p) return null;
  if (p.status !== PRIJSSTATUS.GOEDGEKEURD) return null;
  if (p.zichtbaarheid && p.zichtbaarheid !== 'PUBLIEK') return null;
  return p;
}

function acRijen(reg) {
  const rijen = [];
  for (const [basis, label] of AC) {
    const mkb = post(reg, `${basis}_mkb`);
    const groot = post(reg, `${basis}_grootbedrijf`);
    if (!mkb && !groot) continue;
    rijen.push([label, mkb ? euro(mkb.waarde) : '—', groot ? euro(groot.waarde) : '—']);
  }
  return rijen;
}

function dcRijen(reg) {
  const mkb = post(reg, 'sprila_dc_per_station_mkb');
  const groot = post(reg, 'sprila_dc_per_station_grootbedrijf');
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

function batterijRijen(reg) {
  const mkb = post(reg, 'sprila_batterij_per_kwh_mkb');
  const groot = post(reg, 'sprila_batterij_per_kwh_grootbedrijf');
  const max = post(reg, 'sprila_batterij_max_kwh');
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
  if (!feiten || feiten._blokkade) {
    return {
      naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [],
      waarom: 'Er is geen rapportage opgesteld, dus er is ook geen regeling bij te zoeken.',
    };
  }

  if (UITGESLOTEN_ROLLEN.has(ctx.rol)) {
    return {
      naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [],
      waarom:
        'SPRILA sluit overheidsinstellingen uit — provincie, gemeente, waterschap, ZBO en ' +
        'openbaar lichaam. U vraagt deze rapportage aan namens een gemeente, dus laten wij de ' +
        'bedragen weg in plaats van ze voor te houden.',
    };
  }

  let reg;
  try {
    reg = opties.pad ? laadPrijzen(opties.pad) : laadPrijzen();
  } catch (e) {
    return {
      naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [],
      waarom: `Het prijsregister is niet te lezen: ${e.message}`,
    };
  }

  const groep = reg.groepen?.sprila;
  const groepBronUrl = groep?.bron_url || null;
  const groepGemeten = groep?.gemeten_op || null;
  const rijen = [...acRijen(reg), ...dcRijen(reg), ...batterijRijen(reg)];
  const drempels = DREMPELS
    .map(([s, label]) => [label, post(reg, s)])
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

  if (!rijen.length) {
    return {
      naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.LEEG, blokken: [], bronnen: [],
      waarom:
        'Er staat op dit moment geen regeling met vastgestelde bedragen in het register. Dat is ' +
        'een lege staat met een reden en geen nul: zodra een bedrag is vastgesteld, staat het ' +
        'hier met dezelfde herkomstregels als de rest van deze rapportage.',
    };
  }

  const blokken = [
    {
      soort: 'tabel',
      kop: 'SPRILA — wat de regeling per eenheid uitkeert',
      kolommen: ['Waarvoor', 'Mkb', 'Groot bedrijf'],
      rijen,
      voet:
        `Bedragen zoals RVO ze publiceert, gemeten op ${groep?.gemeten_op || 'de meetdatum in het register'}. ` +
        'Voor het mkb is het bedrag doorgaans het dubbele van dat voor een groot bedrijf.',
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

  return {
    naam: NAAM, sleutel: SLEUTEL, status: MODULESTATUS.GEREED, blokken,
    bronnen: [groep?.bron || 'RVO — SPRILA'],
  };
}
