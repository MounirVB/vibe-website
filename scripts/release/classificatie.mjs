#!/usr/bin/env node
/* ============================================================================
   §45 REPOSITORYBEVEILIGING — ELK GEVOLGD BESTAND IN ÉÉN CATEGORIE
   ----------------------------------------------------------------------------
     node scripts/release/classificatie.mjs [--json] [--categorie <naam>]

   §45 letterlijk: "Controleer welke onderdelen geschikt zijn voor de publieke
   website-repository. Maak onderscheid tussen: Publieke websitecode, Interne
   commerciële intelligence, Vertrouwelijke prijsconfiguratie,
   Beveiligingsdocumentatie, Databronconfiguratie, CRM-configuratie, Interne
   onderzoeksdossiers, Persoonsgegevens, Operationele infrastructuur. Bereid
   een veilige scheiding voor. Push geen vertrouwelijke gegevens."

   WAT ER ONTBRAK, EN WAAROM DAT ONZICHTBAAR WAS.

   §45 bestond in deze boom alleen als opdrachtregel. De scheiding die er WEL
   is — `scripts/release/releasebranch.mjs` controle 2 — gebruikt de
   HOSTING-uitsluitlijst van `railpack.json` als noemer en zoekt uitsluitend
   in `set.publiek`. Daardoor is `docs/**` per definitie buiten beeld: dat valt
   in `set.intern` en wordt dus nooit beoordeeld.

   DIE NOEMER IS DE VERKEERDE VRAAG. `railpack.json` beslist wat de STATISCHE
   HOST uitlevert. Het beslist niets over wat er in de GIT-REPOSITORY staat —
   en deze repository is PUBLIEK (gemeten 10 oktober 2026: `gh repo view` geeft
   visibility PUBLIC). Een bestand dat de host niet uitlevert, staat daarmee
   nog steeds voor iedereen leesbaar op de hostingpartij van de repository.

   Gemeten in deze werkboom: `git ls-files docs/strategisch-dossier` volgt 19
   bestanden, waaronder de volledige opdracht en het kostenmodel, en
   `git ls-tree origin/main` levert daar 0 bestanden. Zij zijn dus gevolgd,
   niet uitgeleverd door de host, en nog niet gepusht. Precies de categorie
   waar §45 "Push geen vertrouwelijke gegevens" over gaat.

   ----------------------------------------------------------------------------
   DRIE DINGEN DIE DIT SCRIPT MET OPZET NIET DOET

   HET SCANT GEEN GEHEIMEN. Dat doen `intelligence/ops/geheimenscan.mjs` en
   `scripts/release/secretaudit.mjs`, elk met hun eigen patroontabel en hun
   eigen detectieproef. Een derde tabel hier wordt onvermijdelijk de zwakste
   van de drie. Dit script classificeert; waar de uitkomst van een INHOUD
   afhangt, verwijst het naar die twee.

   HET VERWIJDERT NIETS EN VERPLAATST NIETS. §45 vraagt een scheiding VOOR te
   bereiden; bestanden uit de geschiedenis halen is onomkeerbaar en valt onder
   §5.

   HET LEEST DE NEGEN CATEGORIEËN UIT DE OPDRACHT. Een eigen lijst hier zou
   kunnen gaan afwijken van §45 zonder dat iets rood wordt — dezelfde val die
   de herstelproef zeven van negen onderdelen heeft gekost.
   ========================================================================== */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const DIT_BESTAND = fileURLToPath(import.meta.url);
export const WORTEL = resolve(dirname(DIT_BESTAND), '..', '..');
export const OPDRACHTPAD = join(WORTEL, 'docs', 'strategisch-dossier', '01-opdracht-final-completion.md');

/* ----------------------------------------------------------------------------
   DE NEGEN CATEGORIEËN, UIT §45 VAN DE OPDRACHT
-------------------------------------------------------------------------- */
/**
 * Leest de opsomming onder "Maak onderscheid tussen:" in §45.
 *
 * Ontbreekt de paragraaf of de opsomming, dan is dat een MEETFOUT en geen
 * lege lijst: een classificatie zonder categorieën zou elk bestand
 * goedkeuren.
 */
export function categorieenUitOpdracht(pad = OPDRACHTPAD) {
  if (!existsSync(pad)) {
    return { ok: false, waarom: `de opdracht staat niet op ${'docs/strategisch-dossier'}`, namen: [] };
  }
  const regels = readFileSync(pad, 'utf8').split('\n');
  const start = regels.findIndex((r) => /^##\s*45\./.test(r));
  if (start === -1) return { ok: false, waarom: 'paragraaf 45 staat niet in de opdracht', namen: [] };
  const rest = regels.slice(start + 1);
  const einde = rest.findIndex((r) => /^##\s/.test(r));
  const blok = einde === -1 ? rest : rest.slice(0, einde);
  const namen = blok
    .filter((r) => /^-\s+\S/.test(r))
    .map((r) => r.replace(/^-\s+/, '').replace(/\.\s*$/, '').trim());
  if (!namen.length) return { ok: false, waarom: 'paragraaf 45 draagt geen opsomming', namen: [] };
  return { ok: true, namen };
}

/* ----------------------------------------------------------------------------
   GESCHIKTHEID VOOR EEN PUBLIEKE REPOSITORY — DRIE WAARDEN, GEEN TWEE
   ----------------------------------------------------------------------------
   JA                      hoort hier; dit is de website zelf
   NEE                     hoort hier niet, ongeacht de inhoud
   ALLEEN_ZONDER_WAARDEN   mag publiek zijn zolang er geen gevulde sleutel,
                           geen persoonsgegeven en geen interne prijs in staat
                           — en dat is een INHOUDSvraag die de twee bestaande
                           scanners al beantwoorden

   WAAROM DIE DERDE WAARDE BESTAAT. Een configuratiebestand als
   `.env.voorbeeld` of `railpack.json` is publiek prima; hetzelfde bestand met
   een gevulde waarde is dat niet. Een tweewaardige classificatie zou die twee
   gevallen gelijkstellen, en dan is de uitkomst óf te streng (elke
   configuratie afkeuren) óf te ruim (elke configuratie goedkeuren). Beide
   maken de controle onbruikbaar.
-------------------------------------------------------------------------- */
export const GESCHIKT = Object.freeze({
  JA: 'JA',
  NEE: 'NEE',
  VOORWAARDELIJK: 'ALLEEN_ZONDER_WAARDEN',
});

/* ----------------------------------------------------------------------------
   DE TOEWIJZING — GEORDEND, EERSTE TREFFER WINT
   ----------------------------------------------------------------------------
   DE ORDE IS DE REGEL EN GEEN TOEVAL. Het SPECIFIEKE staat vóór het
   ALGEMENE: `data/prijzen/**` is vertrouwelijke prijsconfiguratie en moet dus
   vóór `data/**` staan, anders leest het als databronconfiguratie. Elke regel
   draagt daarom een `waarom`, en de toets eist dat elke regel minstens één
   gevolgd bestand dekt — een regel die niets dekt, is dode vracht die een
   latere lezer verkeerd voorlicht.

   OP ÉÉN SOORT REGEL GELDT DIE EIS NIET, en die draagt daarom een `vangnet`
   met de reden erin. Twee vormen:

     · een pad dat er NOOIT hoort te staan (`.rapporten/`, genegeerd in git).
       Zo'n regel moet nul dekken; dekt hij wél iets, dan is dat de bevinding.
     · een TERUGVAL onder een map die al specifieke regels heeft (`data/`).
       Zonder hem komt een nieuwe submap als ONGECLASSIFICEERD binnen en
       blijft dus onbeoordeeld — stiller dan een verkeerde categorie.

   Een regel zonder `vangnet` die nul dekt, blijft een bevinding. Zonder dat
   onderscheid zou de enige manier om de controle groen te krijgen zijn: het
   vangnet weghalen, en dat is precies de verkeerde beweging.

   ELK PATROON WORDT OP HET REPOSITORYPAD GELEGD en nooit op de inhoud.
-------------------------------------------------------------------------- */
export const TOEWIJZING = [
  /* ---------------------------------------------------------- persoonsgegeven */
  {
    patroon: /^\.rapporten\//,
    categorie: 'Persoonsgegevens',
    geschikt: GESCHIKT.NEE,
    vangnet: 'de map staat in .gitignore en is dus nooit gevolgd; deze regel bestaat om een '
      + 'handmatige toevoeging te vangen',
    waarom: 'de standaardopslag van de API; een rapportage draagt het adres van een pand '
      + 'en bij een woonadres is dat een persoonsgegeven. Staat in .gitignore — deze regel '
      + 'is het vangnet voor wie hem er met de hand in zet',
  },
  {
    patroon: /^uitvoer\/rapporten\//,
    categorie: 'Persoonsgegevens',
    geschikt: GESCHIKT.VOORWAARDELIJK,
    waarom: 'uitgeleverde rapportages; synthetisch materiaal mag, een echte aanvrager niet',
  },
  {
    patroon: /^uitvoer\/browserreizen\//,
    categorie: 'Persoonsgegevens',
    geschikt: GESCHIKT.VOORWAARDELIJK,
    waarom: 'reisrapporten van het browserharnas; commit 23def60 nam hier een beheersleutel '
      + 'plus 48 reisrapporten mee',
  },

  /* ------------------------------------------------- vertrouwelijke prijzen */
  {
    patroon: /^data\/prijzen\//,
    categorie: 'Vertrouwelijke prijsconfiguratie',
    geschikt: GESCHIKT.NEE,
    waarom: 'de prijsstaffels; dit is handelsbeleid en geen websitemateriaal',
  },
  {
    /* ========================================================================
       DEZE REGEL STOND OP `NEE` EN DAT MAAKTE DE RELEASE ONSTARTBAAR.
       ------------------------------------------------------------------------
       Gemeten op 5 december 2026 door `scripts/release/herkeuring.mjs`, en
       daarna hard bewezen door de boom van de releasecommit uit te pakken en
       `node api/server.js` te starten:

         Error [ERR_MODULE_NOT_FOUND]: Cannot find module
           …/scripts/rapport/financieel/lekpoort.mjs
           imported from …/scripts/rapport/cli.mjs

       vóór `listen()`. `api/server.js` importeert statisch
       `api/rapport/intern-niveaus.js`, en die importeert statisch
       `../../scripts/rapport/financieel/projectprijzen.mjs` en
       `../../scripts/rapport/financieel/lekpoort.mjs`. Met deze map op NEE
       draagt de schone release de acquisitie-engine wél en kan hij niet
       starten — en §25 noemt werkende rapportageaanvragen de eerste
       commerciële prioriteit.

       EN DE STAND WAS OOK VEILIGHEIDSKUNDIG DE VERKEERDE. `lekpoort.mjs` is
       de poort die interne prijzen uit een klantdocument houdt;
       `scripts/rapport/financieel.mjs` — de rekenkern waar zij op zit — stond
       al op VOORWAARDELIJK en ging dus mee. Een boom met de rekenkern maar
       zonder zijn lekpoort is niet schoner, hij is onbewaakt.

       WAT HIER NIET VERANDERT: `data/prijzen/**` blijft NEE. Daar staan de
       waarden, en §3 (A1) zegt *"Publiceer geen interne prijsstaffels"*.
       Nagemeten op `data/prijzen/prijsstaffels.json`: 32 posten, 14 met een
       numerieke waarde, en geen van die 14 draagt `zichtbaarheid: INTERN`.
       Deze vijf modules dragen nul bedragen; zij rekenen met het register dat
       buiten de release blijft. Het gevolg daarvan staat als V14 in
       `docs/RELEASE-VOORWAARDEN.md`.
       ====================================================================== */
    patroon: /^scripts\/rapport\/financieel\//,
    categorie: 'Vertrouwelijke prijsconfiguratie',
    geschikt: GESCHIKT.VOORWAARDELIJK,
    waarom: 'de projectprijsmodules en de lekpoort die interne prijzen binnenhoudt; de CODE mag '
      + 'publiek — zij draagt nul bedragen en rekent met een register — en de WAARDEN niet. Die '
      + 'staan in data/prijzen/**, en die map blijft NEE. Zonder deze modules start api/server.js '
      + 'niet: gemeten als ERR_MODULE_NOT_FOUND op lekpoort.mjs vóór listen()',
  },
  {
    patroon: /kostenmodel\.md$/,
    categorie: 'Vertrouwelijke prijsconfiguratie',
    geschikt: GESCHIKT.NEE,
    waarom: 'het kostenmodel van de engine zelf',
  },

  /* ------------------------------------------------ beveiligingsdocumentatie */
  {
    patroon: /^docs\/RELEASE-VOORWAARDEN\.md$/,
    categorie: 'Beveiligingsdocumentatie',
    geschikt: GESCHIKT.NEE,
    waarom: 'de blokkerende productievoorwaarden, inclusief de sleutelrotatie',
  },
  {
    patroon: /^scripts\/release\//,
    categorie: 'Beveiligingsdocumentatie',
    geschikt: GESCHIKT.VOORWAARDELIJK,
    waarom: 'de releasepoorten en de secretaudit; de patroontabellen mogen publiek zijn, '
      + 'een gevulde waarde erin nooit',
  },
  {
    patroon: /^intelligence\/ops\//,
    categorie: 'Beveiligingsdocumentatie',
    geschikt: GESCHIKT.VOORWAARDELIJK,
    waarom: 'de CI-poorten, waaronder de geheimenscan met haar patroontabel',
  },

  /* ------------------------------------------- interne onderzoeksdossiers */
  {
    patroon: /^docs\/strategisch-dossier\//,
    categorie: 'Interne onderzoeksdossiers',
    geschikt: GESCHIKT.NEE,
    waarom: 'de opdracht, de requirementmatrix, de reviewbevindingen en de directie-actielijst',
  },
  {
    patroon: /^uitvoer\/reviews-ronde\d+\//,
    categorie: 'Interne onderzoeksdossiers',
    geschikt: GESCHIKT.NEE,
    waarom: 'de reviewverslagen, met hun geplante proefwaarden en hun open bevindingen',
  },
  {
    patroon: /^uitvoer\//,
    categorie: 'Interne onderzoeksdossiers',
    geschikt: GESCHIKT.NEE,
    waarom: 'de overige opleveruitvoer: metingen, demonstraties en authority-materiaal',
  },
  {
    patroon: /^docs\//,
    categorie: 'Interne onderzoeksdossiers',
    geschikt: GESCHIKT.NEE,
    waarom: 'de interne documentatie: architectuur, QA-verslagen en implementatienota\'s',
  },

  /* ------------------------------------------ interne commerciële intelligence */
  {
    patroon: /^intelligence\/(?!ops\/)/,
    categorie: 'Interne commerciële intelligence',
    geschikt: GESCHIKT.VOORWAARDELIJK,
    waarom: 'het intelligence-platform met zijn bronnen, besluiten en migraties; '
      + 'de code mag publiek, de goedkeuringen en het auditspoor staan in de database '
      + 'en horen daar te blijven',
  },
  {
    patroon: /^scripts\/(authority|rapport|seo|sync|qa|browsertest)\//,
    categorie: 'Interne commerciële intelligence',
    geschikt: GESCHIKT.VOORWAARDELIJK,
    waarom: 'de engine die de rapportage, de authority-laag en de SEO-keten draait',
  },
  {
    patroon: /^data\/(bewijs|bedrijventerreinen|initiatieven|inhoud)\//,
    categorie: 'Interne commerciële intelligence',
    geschikt: GESCHIKT.VOORWAARDELIJK,
    waarom: 'de bewijsregisters en de bedrijventerreinen; het gebruiksRECHT per register '
      + 'beslist of een waarde publiek mag, en dat is de licentiepoort',
  },

  /* --------------------------------------------------- CRM-configuratie */
  {
    patroon: /^api\/adapters\/(crm|mail)\.js$/,
    categorie: 'CRM-configuratie',
    geschikt: GESCHIKT.VOORWAARDELIJK,
    waarom: 'de CRM- en mailadapter; de code mag publiek, een token nooit',
  },

  /* ------------------------------------------------ databronconfiguratie */
  {
    patroon: /^data\/(geo|netbeheerders|wetgeving|gebiedsprofielen|seo|voorbeeld)\//,
    categorie: 'Databronconfiguratie',
    geschikt: GESCHIKT.VOORWAARDELIJK,
    waarom: 'de bronregisters en hun versies; publiek toegestane bronwaarden mogen, '
      + 'een geweigerd gebruiksrecht niet',
  },
  {
    patroon: /^data\//,
    categorie: 'Databronconfiguratie',
    geschikt: GESCHIKT.VOORWAARDELIJK,
    vangnet: 'terugval voor een NIEUWE submap onder data/; zonder haar zou die als '
      + 'ONGECLASSIFICEERD binnenkomen en dus onbeoordeeld blijven',
    waarom: 'het overige materiaal onder data/',
  },

  /* --------------------------------------------- operationele infrastructuur */
  {
    patroon: /^\.github\//,
    categorie: 'Operationele infrastructuur',
    geschikt: GESCHIKT.VOORWAARDELIJK,
    waarom: 'de CI-poorten; de workflow mag publiek, een secret hoort in de secretstore',
  },
  {
    patroon: /^(railpack\.json|package(-lock)?\.json|\.gitignore)$/,
    categorie: 'Operationele infrastructuur',
    geschikt: GESCHIKT.VOORWAARDELIJK,
    waarom: 'de hostingconfiguratie en het afhankelijkhedenmanifest van de wortel',
  },
  {
    patroon: /^api\//,
    categorie: 'Operationele infrastructuur',
    geschikt: GESCHIKT.VOORWAARDELIJK,
    waarom: 'de API-dienst; haar code mag publiek, haar beheersleutel komt uit de omgeving',
  },
  {
    patroon: /^beheer\//,
    categorie: 'Operationele infrastructuur',
    geschikt: GESCHIKT.NEE,
    waarom: 'het beheerscherm; een beheerroute op de publieke host is §58-controle 9',
  },
  {
    patroon: /^scripts\//,
    categorie: 'Operationele infrastructuur',
    geschikt: GESCHIKT.VOORWAARDELIJK,
    waarom: 'de overige scripts: start, oplevering, toetsloper en gereedschap',
  },

  /* ---------------------------------------------------- publieke websitecode */
  {
    patroon: /^(assets|img|vibe|aanvraag)\//,
    categorie: 'Publieke websitecode',
    geschikt: GESCHIKT.JA,
    waarom: 'de assets, de afbeeldingen, het ontwerpsysteem en de aanvraagreis',
  },
  /* DEZE LIJST BLIJFT EXPLICIET, en dat is een keuze met een reden.
     `subsidies` kwam er op 7 december 2026 bij, toen /subsidies/sprila als
     eerste pagina in een nieuwe map werd gepubliceerd. De verleiding is om
     hier een afgeleide regel te zetten — bijvoorbeeld "elk pad dat als INDEX
     in data/seo/routes.json staat" — zodat er nooit meer een map bij hoeft.
     Dat is hier NIET gedaan: die regel zou de vertrouwelijkheidsgrens laten
     bepalen door een gegenereerd registerbestand, en wie dat register vult,
     bepaalt dan wat er naar buiten mag.
     De kosten van expliciet blijven zijn één regel per nieuwe paginamap, en
     die kosten zijn afgedekt: controle 3 van schonebranch.mjs ("geen enkel
     gevolgd bestand is onbeoordeeld") maakt de release ROOD op elk pad zonder
     §45-regel. Zo is vergeten onmogelijk en blijft de grens een mensenbesluit.
     Gemeten: die controle wees subsidies/sprila.html bij naam aan. */
  {
    patroon: /^(regios|sectoren|toepassingen|kennis|subsidies|bedrijventerreinen|netbeheerders|transportvormen|verplichtingen)\//,
    categorie: 'Publieke websitecode',
    geschikt: GESCHIKT.JA,
    waarom: 'de gegenereerde publieke pagina\'s',
  },
  {
    patroon: /^[^/]+\.(html|css|js|mjs|txt|xml|webmanifest|ico|png|jpe?g|webp|svg|woff2?|mp4)$/i,
    categorie: 'Publieke websitecode',
    geschikt: GESCHIKT.JA,
    waarom: 'de pagina\'s en middelen in de wortel die de statische host uitlevert',
  },
  {
    patroon: /^[^/]+\.md$/,
    categorie: 'Publieke websitecode',
    geschikt: GESCHIKT.JA,
    vangnet: 'er staat vandaag geen .md in de wortel; deze regel vangt een latere README',
    waarom: 'de leesmij-bestanden in de wortel',
  },
];

/** De categorie van één pad, of null als geen enkele regel hem dekt. */
export function classificeer(pad) {
  for (const r of TOEWIJZING) {
    if (r.patroon.test(pad)) return r;
  }
  return null;
}

/* ----------------------------------------------------------------------------
   DE METING
-------------------------------------------------------------------------- */
function git(wortel, ...args) {
  const r = spawnSync('git', args, { cwd: wortel, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return { ok: r.status === 0, uit: (r.stdout || '').trim() };
}

/** Elk gevolgd bestand met zijn categorie, plus de bevindingen van §45. */
export function meet({ wortel = WORTEL, opdracht = OPDRACHTPAD } = {}) {
  const cat = categorieenUitOpdracht(opdracht);
  const gevolgd = git(wortel, 'ls-files').uit.split('\n').filter(Boolean);
  /* WAT origin/main AL DRAAGT. "Push geen vertrouwelijke gegevens" gaat over
     het verschil tussen wat hier gevolgd is en wat daar al staat. Is er geen
     origin/main, dan is dat NIET GEMETEN en niet "niets gepusht". */
  const opMain = git(wortel, 'ls-tree', '-r', '--name-only', 'origin/main');
  const mainSet = opMain.ok ? new Set(opMain.uit.split('\n').filter(Boolean)) : null;

  const perBestand = gevolgd.map((pad) => {
    const r = classificeer(pad);
    return {
      pad,
      categorie: r ? r.categorie : null,
      geschikt: r ? r.geschikt : null,
      regel: r ? r.patroon.source : null,
    };
  });

  const ongeclassificeerd = perBestand.filter((b) => b.categorie === null).map((b) => b.pad);
  /* EEN CATEGORIE DIE §45 NOEMT EN DE TOEWIJZING NIET KENT, is een gat in de
     classificatie — en omgekeerd een categorie die de toewijzing verzint maar
     §45 niet noemt. Beide kanten worden gemeten. */
  const gebruikt = new Set(TOEWIJZING.map((r) => r.categorie));
  const zonderRegel = cat.namen.filter((n) => !gebruikt.has(n));
  const vreemd = [...gebruikt].filter((n) => !cat.namen.includes(n));

  const perCategorie = cat.namen.map((naam) => {
    const leden = perBestand.filter((b) => b.categorie === naam);
    return {
      categorie: naam,
      aantal: leden.length,
      geschikt: [...new Set(leden.map((b) => b.geschikt))],
      /* WAT HIERVAN NOG NIET OP origin/main STAAT. Dat is de kant van §45 die
         over PUSHEN gaat, en zij is alleen te meten als origin/main bestaat. */
      nog_niet_gepusht: mainSet ? leden.filter((b) => !mainSet.has(b.pad)).map((b) => b.pad) : null,
    };
  });

  /* DE BEVINDING: een bestand dat NOOIT in een publieke repository hoort en
     toch gevolgd is. Dat is wat §45 wil weten, en de noemer is `git ls-files`
     en niet de uitsluitlijst van de host. */
  const nietGeschiktEnGevolgd = perBestand.filter((b) => b.geschikt === GESCHIKT.NEE);
  const nietGeschiktEnGepusht = mainSet
    ? nietGeschiktEnGevolgd.filter((b) => mainSet.has(b.pad))
    : null;

  /* EN DE REGELS DIE NIETS DEKKEN. Dode vracht licht een latere lezer
     verkeerd voor en kan nooit rood worden. */
  const dekking = TOEWIJZING.map((r) => ({
    regel: r.patroon.source,
    categorie: r.categorie,
    vangnet: r.vangnet || null,
    dekt: gevolgd.filter((p) => classificeer(p) === r).length,
  }));
  /* EEN VANGNET MAG NUL DEKKEN; een gewone regel niet. En een vangnet dat
     WÉL dekt op een pad dat er nooit hoort te staan, is de bevinding
     waarvoor het is gezet. */
  const dodeRegels = dekking
    .filter((d) => d.dekt === 0 && !d.vangnet)
    .map((d) => `${d.categorie}: ${d.regel}`);
  const vangnetGeraakt = dekking
    .filter((d) => d.dekt > 0 && d.vangnet && /nooit/.test(d.vangnet))
    .map((d) => `${d.categorie}: ${d.regel} dekt ${d.dekt} bestand(en)`);

  return {
    ok: cat.ok && ongeclassificeerd.length === 0 && zonderRegel.length === 0
      && vreemd.length === 0 && dodeRegels.length === 0 && vangnetGeraakt.length === 0,
    categorieen: cat,
    gevolgd: gevolgd.length,
    per_categorie: perCategorie,
    ongeclassificeerd,
    categorieen_zonder_regel: zonderRegel,
    regels_met_vreemde_categorie: vreemd,
    niet_geschikt_en_gevolgd: nietGeschiktEnGevolgd.map((b) => b.pad),
    niet_geschikt_en_gepusht: nietGeschiktEnGepusht ? nietGeschiktEnGepusht.map((b) => b.pad) : null,
    origin_main_gemeten: Boolean(mainSet),
    dekking,
    dode_regels: dodeRegels,
    vangnet_geraakt: vangnetGeraakt,
  };
}

/* ---------------------------------------------------------------------- CLI */
const IS_HOOFDMODULE = Boolean(process.argv[1])
  && resolve(process.argv[1]) === resolve(DIT_BESTAND);

if (IS_HOOFDMODULE) {
  const r = meet();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(r, null, 2));
    process.exit(r.ok ? 0 : 1);
  }
  console.log('');
  console.log('§45 REPOSITORYBEVEILIGING — classificatie van elk GEVOLGD bestand');
  console.log('='.repeat(92));
  console.log('');
  if (!r.categorieen.ok) {
    console.log(`  NIET GEMETEN: ${r.categorieen.waarom}`);
    process.exit(1);
  }
  console.log(`  gevolgde bestanden   ${r.gevolgd}`);
  console.log(`  categorieën uit §45  ${r.categorieen.namen.length}`);
  console.log(`  origin/main gemeten  ${r.origin_main_gemeten ? 'ja' : 'NEE — de pushkant is NIET GEMETEN'}`);
  console.log('');
  for (const c of r.per_categorie) {
    const nog = c.nog_niet_gepusht;
    console.log(`  ${String(c.aantal).padStart(5)}  ${c.categorie}`);
    console.log(`         geschikt voor een publieke repository: ${c.geschikt.join(', ') || '(geen bestanden)'}`);
    console.log(`         nog niet op origin/main: ${nog === null ? 'NIET GEMETEN' : nog.length}`);
  }
  console.log('');
  if (r.ongeclassificeerd.length) {
    console.log(`  ONGECLASSIFICEERD  ${r.ongeclassificeerd.length} bestand(en) — zij kunnen niet worden beoordeeld:`);
    for (const p of r.ongeclassificeerd.slice(0, 25)) console.log(`    ${p}`);
    if (r.ongeclassificeerd.length > 25) console.log(`    … en ${r.ongeclassificeerd.length - 25} meer`);
    console.log('');
  }
  if (r.categorieen_zonder_regel.length) {
    console.log(`  CATEGORIE ZONDER REGEL  ${r.categorieen_zonder_regel.join(', ')}`);
  }
  if (r.regels_met_vreemde_categorie.length) {
    console.log(`  REGEL MET VREEMDE CATEGORIE  ${r.regels_met_vreemde_categorie.join(', ')}`);
  }
  if (r.dode_regels.length) {
    console.log(`  DODE REGEL (dekt nul bestanden en is geen vangnet)  ${r.dode_regels.length}`);
    for (const d of r.dode_regels) console.log(`    ${d}`);
  }
  if (r.vangnet_geraakt.length) {
    console.log(`  VANGNET GERAAKT — een pad dat er nooit hoort te staan, staat er  ${r.vangnet_geraakt.length}`);
    for (const d of r.vangnet_geraakt) console.log(`    ${d}`);
  }
  console.log('');
  console.log(`  NIET GESCHIKT EN TOCH GEVOLGD  ${r.niet_geschikt_en_gevolgd.length} bestand(en)`);
  console.log('  Dit is de kern van §45: deze repository is PUBLIEK, dus "de host levert het niet uit"');
  console.log('  is geen scheiding. Zij staan hier zodat de directie de scheiding kan voorbereiden.');
  if (r.niet_geschikt_en_gepusht === null) {
    console.log('  AL GEPUSHT: NIET GEMETEN — er is geen origin/main in deze werkboom');
  } else {
    console.log(`  waarvan AL op origin/main: ${r.niet_geschikt_en_gepusht.length}`);
  }
  console.log('');
  console.log('='.repeat(92));
  console.log(r.ok
    ? 'UITSLAG = CLASSIFICATIE VOLLEDIG — elk gevolgd bestand heeft precies één §45-categorie'
    : 'UITSLAG = CLASSIFICATIE ONVOLLEDIG — zie de regels hierboven');
  console.log('');
  process.exit(r.ok ? 0 : 1);
}
