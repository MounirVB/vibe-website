/* ============================================================================
   REPORT ENGINE — LEKPOORT OP HET GERENDERDE DOCUMENT (FIN-02)
   ----------------------------------------------------------------------------
   WAAROM DEZE POORT BESTAAT, EN WAAROM HIJ NIET HETZELFDE IS ALS
   `controleerLek()`.

   `financieel.mjs` heeft al een lekcontrole: `controleerLek()`. Die loopt een
   JAVASCRIPT-OBJECT af en is goed in wat hij doet. Hij wordt op precies één
   plek aangeroepen: `bewaakPubliekeUitkomst()` binnen `bereken()`.

   HERMETEN OP 3 DECEMBER 2026, en de uitkomst is veranderd. Tot die dag riep
   geen enkele productiemodule `bereken()` aan; de enige productie-invoer uit
   `financieel.mjs` was `laadPrijzen` in `module-subsidies.mjs`. De stand nu,
   gemeten over scripts/ en api/ buiten de toetsen en buiten deze map:

     businesscase.mjs                      { bereken, vandaag }
     module-subsidies.mjs                  { laadPrijzen }
     authority/producten/poort.mjs         { laadPrijzen }
     authority/producten/wetgevingsmonitor { laadPrijzen }

   ÉÉN daarvan roept de rekenkern aan — `businesscase.mjs` — en de andere drie
   LEZEN het prijsregister. Dat verschil doet ertoe: `laadPrijzen` is leesrecht
   op een register, `bereken()` is een uitkomst met bedragen die door
   `bewaakPubliekeUitkomst()` gaat. De objectcontrole zit dus in het pad van
   een businesscase, en niet in dat van de drie lezers.

   DAT MAAKT DEZE POORT NIET OVERBODIG, en de reden staat in de tabel
   hieronder: een DOCUMENT is geen object. `controleerLek()` past zijn lijst
   verdachte VELDNAMEN alleen op objectsleutels toe, en een HTML-document heeft
   geen objectsleutels — vijf van de zes documentvormige lekken glippen er
   daarom door. De objectcontrole in het pad is dus een TOEVOEGING en geen
   vervanging: zij bewaakt de uitkomst van de rekenkern, deze poort bewaakt het
   bestand dat de klant in handen krijgt.

   WAT ER WEL VERANDERT, EN DAT IS BINDEND. Een businesscase draagt bedragen,
   en zodra een module hem RENDERT, moet dat document door deze poort.

   DIE VERANDERING IS OP 6 DECEMBER 2026 GEKOMEN, en de haak in
   `test/naden.test.mjs` heeft haar aangewezen zoals aangekondigd. HIER STOND:
   *"Op het moment van deze meting rendert geen enkele module een businesscase
   — hij bestaat als object en wordt door `cli.mjs` noch door `modules.mjs`
   opgemaakt."* Dat is niet meer waar en de nieuwe stand is deze:

     `scripts/rapport/niveaudocument.mjs`  stelt de documenten van niveau 2,
                                           niveau 3 en de offerte SAMEN. Hij
                                           levert niets uit — nul voorkomens
                                           van `writeFileSync` — en haalt zijn
                                           bedragen uit `rekenMetGoedkeuring()`.
     `scripts/rapport/render.mjs`          maakt er HTML van, en draagt met
                                           `klantregelHtml()` de WITTE lijst:
                                           `maakKlantregel()` staat vóór het
                                           eerste teken HTML van een blok met
                                           een bedrag.
     `scripts/rapport/cli.mjs`             schrijft het bestand, en daar staat
                                           `toetsLek()` ervóór — dezelfde weg
                                           als een niveau-1-rapport.

   DE POORT IS DUS AANGESLOTEN OP HET NIEUWE PAD, en er zijn nu DRIE lagen in
   plaats van twee: de objectcontrole in de rekenkern, de witte lijst op de
   uitgaande regel, en deze documentpoort op het bestand. De tabel hieronder
   verandert daar niets aan — vijf van de zes documentvormige lekken glippen
   nog steeds langs een objectcontrole, en daarom blijft deze poort de laatste.

   DE DOCTRINE IS OP 3 DECEMBER 2026 OMGEDRAAID, en dat is het belangrijkste
   dat in deze kop staat. Hier stond: deze poort hangt op ÉÉN plek. Dat was
   waar zolang er één plek bestond waar bedragen naar buiten gingen — het
   klantdocument. Inmiddels zijn er DRIE uitgaande wegen, en een regel die
   "één plek" eist zou de tweede en derde weg verbieden in plaats van te eisen
   dat zij de poort dragen. Een uitgaande weg zonder poort is precies het lek
   dat deze map moet voorkomen.

   DE DRIE UITGANGEN, en wat elk ervan uitlevert:

     1 · `scripts/rapport/cli.mjs` — HET KLANTDOCUMENT. Roept `toetsLek()` aan
         vóór de wegschrijving; de volgorde is gepind in `naden.test.mjs`.
     2 · `api/rapport/intern-niveaus.js` — DE BUSINESSCASE EN DE
         OFFERTE-OVERDRACHT, als JSON. Het antwoordlichaam van een route IS
         wat er uitgaat, dus gaat dat langs `eisGeenLek({ json: … })`.
     3 · `api/rapport/opvolging.js` — DE OPVOLGSJABLONEN. Een sjabloontekst
         die een bedrag draagt, gaat naar een klant.

   `scripts/rapport/financieel/test/naden.test.mjs` pint die drie als literal
   EN meet dat elk van de drie de poort niet alleen invoert maar ook AANROEPT.
   Dat tweede kon de oude vorm niet: een module die `eisGeenLek` importeert en
   nooit aanroept, kwam er eerder gewoon door.

   TWEE PADEN DIE GEEN UITGANG ZIJN, en waarom niet:

     · DE OFFERTEREGELS (`offerte/contract.mjs`) dragen een prijs per eenheid
       en gaan naar een adapter in het geheugen. Zij worden door deze map niet
       opgemaakt; de route die ze uitlevert — uitgang 2 — draagt de poort.
     · DE AUTHORITY-PRODUCTEN renderen een OPENBAAR document met
       subsidiebedragen. Zij filteren op GOEDGEKEURD én PUBLIEK — de
       SPRILA-staffel die RVO zelf publiceert — en dat is precies de klasse die
       openbaar mag. Een intern of synthetisch bedrag komt nooit door die
       filter.

   Die meting verjaart niet in proza: `test/naden.test.mjs` doet haar bij elke
   run opnieuw en wordt rood zodra er een vierde productiemodule bijkomt.

   En een document is geen object. Gemeten met zes documentvormige lekken tegen
   `controleerLek()` op een HTML-string — de tabel hieronder wordt bij elke run
   hermeten door 'controleerLek() op een DOCUMENT' in `test/lekpoort.test.mjs`:

     HTML-commentaar met kostprijs .................... GEMIST
     zichtbare proza-inkoopprijs ...................... GEMIST
     data-attribuut met brutomarge .................... GEMIST
     zichtbaarheid INTERN in een ingebed JSON-blok .... GEMIST
     verborgen element met kostprijs .................. GEMIST
     interne postsleutel in commentaar ................ gevonden

   Vijf van de zes. Dat komt niet doordat `controleerLek()` slecht is, maar
   doordat hij iets anders toetst: zijn lijst met verdachte VELDNAMEN wordt
   alleen op objectsleutels toegepast en nooit op tekst, en een document heeft
   geen objectsleutels. Deze poort vult dat gat aan de uitgang.

   DE VIJF CONTROLES, elk met een positieve EN een negatieve toets

     F1  een interne prijspost komt nergens voor — ook niet als naam, ook niet
         in een attribuut, ook niet in commentaar
     F2  interne prijslogica (inkoop, kostprijs, marge, kortingsruimte) staat
         in geen enkele zone van het document
     F3  een interne of vertrouwelijke markering staat niet in het document
     F4  een synthetische prijs verlaat de testcontext niet
     F5  een bedrag in het document draagt de prijsversie waarmee het is
         berekend — dezelfde leer als L3 van de licentiepoort: een regel die
         alleen in een register staat, staat niet in het document

   DE POORT WEIGERT, HIJ WAARSCHUWT NIET. `toetsLek()` meet; `eisGeenLek()`
   gooit; `schrijfAlsSchoon()` schrijft het bestand NIET bij een treffer. Eén
   treffer verwerpt het HELE document en niet de regel waarin hij staat: wie
   een lek per regel weghaalt, laat de oorzaak staan.

   DE FOUTMELDING IS GEREDIGEERD, EN DAT IS GEEN NETHEID.
   Gemeten in deze sessie: `bewaakPubliekeUitkomst()` gooit met de interne
   sleutel voluit in de tekst —

     "… INTERNE_POST op $.investeringsindicatie.stappen[0].bron —
      de tekst noemt de interne prijspost 'brutomarge_doel_deel'"

   Deze repository is publiek (zo staat het in `.github/workflows/poort.yml`),
   dus een poort die de treffer in zijn foutmelding herhaalt, publiceert de
   interne postnamen in een openbaar CI-logboek. Dan heeft de poort het lek
   verplaatst in plaats van gestopt. Daarom noemt een bevinding standaard de
   CODE, de ZONE en de POSITIE, plus een korte vingerafdruk waarmee twee runs
   te vergelijken zijn — en niet de aangetroffen tekst. Met
   `redactie: false` kan dat lokaal wél; die vlag hoort nergens in een
   werkstroom te staan.

   DE RUWE SCAN IS DE BODEM. De poort ontleedt zones (commentaar, script,
   stijl, attribuut, verborgen, ingebed JSON, data-URI) omdat een bevinding
   met een zone bruikbaar is en een bevinding zonder zone niet. Maar elke
   ontleding kan falen op een document dat net anders is gevormd, en een poort
   die stilvalt op wat hij niet begrijpt, is geen poort. Daarom gaat dezelfde
   patroonlijst ALTIJD ook over de hele ruwe tekst. Een zone die niet te
   ontleden is, kan daardoor een treffer nooit verbergen; hij levert alleen een
   minder precieze vindplaats op.

   WAT DIE BODEM VASTHOUDT, en wat niet. Tot deze ronde stond hier "dat is met
   een toets vastgelegd" en dat was ONWAAR. De vier toetsen onder 'een zone die
   niet te ontleden is, kan een lek niet verbergen' meten de UITKOMST, en die
   uitkomst levert de zone `tekst` net zo goed. Gemeten met een mutatieproef in
   een kopie van de werkboom: `duw('ruw', bron, null)` uit `zonesUit()` halen
   liet de suite zoals zij er toen stond VOLLEDIG groen — alle 175 toetsen. De
   bodem was onbewaakte redundantie.

   Sinds deze ronde pinnen drie toetsen hem wél, en zij hangen aan een document
   waarin de bodem de ENIGE zone is die het lek nog ziet: één onontsnapte `<`
   (een `&lt;` die niet is ontsnapt) laat de tagstripper van de zichtbare tekst
   alles tot de volgende `>` opeten, en de attribuutontleding slaat het over
   omdat er een spatie achter de `<` staat. Dezelfde mutatieproef op de suite
   van NA deze ronde: zonder de bodem passeert dat lek de poort (`ok: true`) en
   vallen die drie toetsen om — gemeten 194 van 197 op dat moment. Met de bodem
   valt het lek als F1 in zone `ruw`. Zie 'een onontsnapte < eet de zone op' in
   `test/lekpoort.test.mjs`.

   WAT DEZE POORT NIET VINDT, gemeten en niet vergeten:
     - een LOS GETAL dat gelijk is aan een interne prijs. Dezelfde grens als
       `controleerLek()` noemt, en om dezelfde reden: zolang de interne posten
       op ONTBREEKT staan is er niets om tegen te matchen, en zodra ze gevuld
       zijn is matchen op getal onbetrouwbaar;
     - de TEKSTLAAG VAN EEN PDF. Deze poort leest HTML en JSON. Dat de PDF uit
       diezelfde HTML komt, maakt het aannemelijk dat hij schoon is, maar
       aannemelijk is niet gemeten. Zie `scripts/rapport/pdf.mjs` voor de weg
       waarlangs dat alsnog kan;
     - binaire `data:`-URI's (fonts, afbeeldingen). Die staan in
       `niet_gescand` en zetten `volledig` op false. Ze BLOKKEREN niet, want
       een poort die elk ingebed font afkeurt, wordt uitgezet — en een
       uitgezette poort vindt niets.
   ========================================================================== */
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { PRIJSSTATUS, PRIJSZICHTBAARHEID } from '../contracten.mjs';
import { plat } from '../taalpoorten.mjs';
import {
  laadPrijzen, internePosten, controleerLek,
  MARKERING_SYNTHETISCH, MARKERING_VERTROUWELIJK,
} from '../financieel.mjs';

/** De vijf regels, in dezelfde vorm als TAALPOORTEN en de L-reeks. */
export const LEKPOORTEN = [
  {
    code: 'F1',
    regel: 'Een interne prijspost komt nergens in een klantdocument voor — ook niet als naam.',
  },
  {
    code: 'F2',
    regel: 'Interne prijslogica (inkoop, kostprijs, marge, kortingsruimte) staat in geen enkele zone van het document.',
  },
  {
    code: 'F3',
    regel: 'Een interne of vertrouwelijke markering staat niet in een klantdocument.',
  },
  {
    code: 'F4',
    regel: 'Een synthetische prijs verlaat de testcontext niet.',
  },
  {
    code: 'F5',
    regel: 'Een bedrag in het document draagt de prijsversie waarmee het is berekend.',
  },
];

/* ------------------------------------------------------------------- F2
   DE WOORDENSCHAT VAN DE INKOOPKANT, en wat er met opzet NIET in staat.

   `controleerLek()` legt in zijn eigen koptekst uit waarom het kale woord
   `marge` er niet in mag: `pdf.mjs` exporteert `A4_PT = { breedte, hoogte,
   marge }` — een paginamarge. Die les geldt hier dubbel, want een document
   draagt ook zijn eigen CSS. Gemeten in `uitvoer/rapporten/rapport.html`, een
   echt gerenderd rapport van 77 kB:

     `margin`  47 treffers (CSS)
     `marge`    1 treffer — in een CSS-commentaar: "VALKUIL 1 — nul marge;
                elke pagina draagt zijn eigen padding"

   Een poort die op `marge` of op `margin` vuurt, staat vanaf de eerste run
   rood op een schoon document en is binnen een week uitgezet. Daarom alleen
   samenstellingen die ondubbelzinnig over geld gaan, plus de VELDVORM
   `marge: <getal>` — dat is machine-uitvoer en geen proza.

   Niet opgenomen, elk om een gemeten reden:
     - `opslag`: in deze repository betekent dat batterij-energieopslag;
     - `marge van <getal>`: in een technisch rapport is dat een tolerantie;
     - `markup`: dat is HTML;
     - het kale `vertrouwelijk`: een klantdocument mag "Vertrouwelijk — alleen
       voor de geadresseerde" op blad 1 zetten. Zie F3. */
const INTERNE_WOORDENSCHAT = [
  [/\binkoop(?:prijs|prijzen|tarief|tarieven|korting|kortingen|waarde|bedrag|som)\b/i, 'een inkoopprijs'],
  [/\binkoop\s+per\b/i, 'een inkoopprijs per eenheid'],
  [/\bkostprijs(?:en)?\b|\bkostprijzen\b/i, 'een kostprijs'],
  [/\b(?:bruto|netto|winst)\s?marge\b/i, 'een brutomarge of winstmarge'],
  [/\bmarge(?:percentage|deel|doel|opslag)\b/i, 'een margeveld'],
  [/\bmarge\s*[:=]\s*-?\d/i, 'een margeveld met een getal'],
  [/\bmarge\b[^.\n]{0,12}€\s*-?\d/i, 'een marge in euro'],
  [/\bkortingsruimte\b/i, 'de kortingsruimte'],
  [/\binterne?\s+(?:uurtarief|tarief|tarieven|prijs|prijzen|kostprijs|calculatie|calculaties)\b/i, 'een intern tarief'],
  [/\buurtarief[_\s-]?intern\b/i, 'een intern uurtarief'],
  [/\b(?:dealer|leveranciers)(?:prijs|prijzen|korting|kortingen)\b/i, 'een leveranciersprijs'],
  [/\b(?:gross|profit)[_\s-]?margin\b/i, 'een marge (Engelse veldnaam)'],
  [/\b(?:cost|purchase|buying)[_\s-]?price\b/i, 'een inkoopprijs (Engelse veldnaam)'],
];

/* ------------------------------------------------------------------- F3/F4
   De markeringen komen UIT `financieel.mjs` en worden hier niet herhaald.
   Stond de tekst hier ook, dan zou een wijziging daar deze poort stil blind
   maken — en een blinde poort meldt groen. */
const MARKERINGSPATRONEN = [
  [/"?zichtbaarheid"?\s*[:=]\s*"?INTERN"?/i, 'F3', `een prijspost met zichtbaarheid ${PRIJSZICHTBAARHEID.INTERN}`],
  [/"?vertrouwelijk"?\s*[:=]\s*"?true"?/i, 'F3', 'een als vertrouwelijk gemarkeerd object'],
  [/\bsynthetische\s+prijzen\b/i, 'F4', 'de aanduiding van synthetische prijzen'],
  [/"?status"?\s*[:=]\s*"?SYNTHETISCH"?/i, 'F4', `een uitkomst met status ${PRIJSSTATUS.SYNTHETISCH}`],
  [/"?synthetisch"?\s*[:=]\s*"?true"?/i, 'F4', 'een als synthetisch gemarkeerde waarde'],
];

/* HOOFDLETTERGEVOELIG, en dat is de hele truc. `synthetisch` in kleine letters
   komt in een energierapport voor in "synthetische brandstof"; `SYNTHETISCH`
   in kapitalen is een statuswaarde uit PRIJSSTATUS en nooit proza. */
const SYNTHETISCH_KAPITAAL = /\bSYNTHETISCH\b/;

/* ---------------------------------------------------------------- normaliseren
   Een lek dat door codering onvindbaar is, is nog steeds een lek. Drie wegen
   zijn gemeten als ontsnapping en worden alle drie dichtgezet:

     1. HTML-entiteiten — `&#107;ostprijs` leest als `kostprijs`;
     2. onzichtbare stuurcodes — `kost&#8203;prijs` breekt elk woordpatroon;
     3. koppeltekens en spaties — `data-bruto-marge` en "bruto marge" zijn
        dezelfde veldnaam als `brutomarge`.

   Voor 1 en 2 ontcijferen wij eerst; voor 3 leggen wij naast de platte tekst
   een tweede, onderstreepte vorm aan en laten de patronen over BEIDE lopen. */
const ENTITEITEN = {
  amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', euro: '€',
  eacute: 'é', euml: 'ë', hellip: '…', mdash: '—', ndash: '–', shy: '',
};

export function ontcijfer(s) {
  return String(s ?? '')
    .replace(/&([a-zA-Z]+);/g, (heel, naam) => (naam.toLowerCase() in ENTITEITEN ? ENTITEITEN[naam.toLowerCase()] : heel))
    .replace(/&#x([0-9a-fA-F]+);/g, (heel, hex) => {
      const n = parseInt(hex, 16);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : heel;
    })
    .replace(/&#(\d+);/g, (heel, dec) => {
      const n = Number(dec);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : heel;
    });
}

/**
 * De twee vormen waarin een zone wordt getoetst.
 * `plat()` komt uit `taalpoorten.mjs` en doet al wat hier nodig is:
 * stuurcodes weg, koppeltekens gelijk, witruimte samen, kleine letters.
 */
function vormen(ruw) {
  const ontcijferd = ontcijfer(ruw);
  const kleine = plat(ontcijferd);
  return {
    ruw: ontcijferd,
    kleine,
    /* RUNS INEENSCHUIVEN, niet één voor één vervangen. Gemeten met een eigen
       aanvalsproef: `pv_inkoop<span>_per_kwp` levert na het strippen van de
       tag de tekst `pv_inkoop _per_kwp`, en die werd met een losse vervanging
       `pv_inkoop__per_kwp` — twee onderstrepen, geen treffer. Vier van de
       negen aanvallen kwamen zo door de poort: gesplitst over twee tags,
       gesplitst door een leeg element, gesplitst door een commentaar, en een
       sleutel met een dubbele onderstreep erin. */
    onderstreept: kleine.replace(/[\s_-]+/g, '_'),
  };
}

/* ------------------------------------------------------------ base64-blobs
   EEN RAPPORTOBJECT IN EEN ATTRIBUUT. Gemeten als ontsnapping: een JSON-blob
   base64 in `data-state="…"` of in een scriptvariabele kwam er ongezien door.
   Dat is geen vergezochte aanval maar de gewone vorm waarin een pagina zijn
   staat meeneemt.

   De moeilijkheid is dat dit document ook VIER woff2-fonts als base64 draagt.
   Die decoderen naar binair, en daarom laten wij alleen blobs door de patronen
   gaan die na decodering grotendeels LEESBAAR zijn. Zonder die zeef zou de
   poort elk ingebed font als zone behandelen, met vier nutteloze zones per
   document. */
const BASE64_BLOB = /[A-Za-z0-9+/]{32,}={0,2}/g;
const MAX_BLOB = 200000;

function leesbaar(s) {
  if (s.length < 16) return false;
  let goed = 0;
  for (const teken of s) {
    const c = teken.codePointAt(0);
    if (c === 9 || c === 10 || c === 13 || (c >= 32 && c <= 126) || (c >= 160 && c <= 0x2122)) goed += 1;
  }
  return goed / s.length > 0.9;
}

function base64Zones(bron) {
  const uit = [];
  BASE64_BLOB.lastIndex = 0;
  let m;
  while ((m = BASE64_BLOB.exec(bron)) !== null) {
    if (m[0].length > MAX_BLOB) continue;
    let ontcijferd;
    try { ontcijferd = Buffer.from(m[0], 'base64').toString('utf8'); }
    catch { continue; }
    if (!leesbaar(ontcijferd)) continue;
    uit.push({ zone: 'base64', tekst: ontcijferd, positie: m.index, waar: 'een base64-blob in het document' });
  }
  return uit;
}

/* ------------------------------------------------------------------ zones */

const BINAIRE_MIMES = /^(?:image|font|audio|video|application\/(?:octet-stream|pdf|zip|font))/i;

/**
 * Hakt een HTML-document in benoemde zones, elk met zijn beginpositie in het
 * oorspronkelijke document. De posities zijn er zodat een bevinding te vinden
 * is zonder dat de melding de tekst hoeft te herhalen.
 */
export function zonesUit(html) {
  const bron = String(html ?? '');
  const zones = [];
  const nietGescand = [];
  const duw = (zone, tekst, positie, waar = null) => {
    if (typeof tekst === 'string' && tekst.trim()) zones.push({ zone, tekst, positie, waar });
  };

  /* 1 — commentaar. Eerst, want de inhoud ervan mag niet nóg eens als
     zichtbare tekst meelopen; een dubbele bevinding op dezelfde plek maakt een
     uitslag onleesbaar. */
  for (const m of bron.matchAll(/<!--([\s\S]*?)(?:-->|$)/g)) {
    duw('commentaar', m[1], m.index);
    if (!m[0].endsWith('-->')) {
      nietGescand.push({ zone: 'commentaar', positie: m.index, waarom: 'het commentaar is niet afgesloten; de zonegrens is geschat' });
    }
  }

  /* 2 — script en stijl. Hun inhoud is geen zichtbare tekst maar reist wel
     mee in het bestand, en een ingebed JSON-blok is de klassieke plek waar de
     volledige rapportstaat belandt. */
  for (const m of bron.matchAll(/<script([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    duw('script', m[2], m.index);
    const soort = /type\s*=\s*["']?([^"'\s>]+)/i.exec(m[1] || '');
    if (soort && /json/i.test(soort[1])) {
      try {
        const ontleed = JSON.parse(m[2]);
        zones.push({ zone: 'ingebed_json', tekst: null, positie: m.index, object: ontleed });
      } catch (e) {
        /* GEEN BLOKKADE EN GEEN STILTE. De ruwe scan heeft deze bytes al
           gehad, dus er kan niets verborgen blijven; wat wij kwijt zijn, is de
           mogelijkheid om er als OBJECT naar te kijken. Dat staat erbij. */
        nietGescand.push({ zone: 'ingebed_json', positie: m.index, waarom: `het ingebedde JSON-blok is niet te ontleden (${e.name}); alleen als tekst getoetst` });
      }
    }
  }
  for (const m of bron.matchAll(/<style([^>]*)>([\s\S]*?)<\/style\s*>/gi)) {
    duw('stijl', m[2], m.index);
  }

  /* 2b — EEN SCRIPT- OF STIJLBLOK ZONDER SLUITTAG. Gemeten in de
     herstelronde: zo'n blok matcht de twee patronen hierboven niet, dus de
     zone viel stil weg terwijl `volledig` op true bleef staan. De BYTES waren
     gedekt — de zichtbare tekst en de bodem hebben ze — maar een poort die
     niet noemt wat hij kwijt is, meldt groen over iets wat hij niet heeft
     gelezen, en dat is precies de blinde poort waar de koptekst van dit
     bestand tegen waarschuwt. */
  for (const tag of ['script', 'style']) {
    const open = new RegExp(`<${tag}(?:\\s[^>]*)?>`, 'gi');
    const sluit = new RegExp(`</${tag}\\s*>`, 'i');
    let m;
    while ((m = open.exec(bron)) !== null) {
      if (sluit.test(bron.slice(m.index + m[0].length))) continue;
      nietGescand.push({
        zone: tag === 'script' ? 'script' : 'stijl',
        positie: m.index,
        waarom: `<${tag}> heeft geen sluittag; de zonegrens is onbekend en dit blok is alleen als zichtbare tekst en via de ruwe scan getoetst`,
      });
    }
  }

  /* 3 — attributen. Naam EN waarde. `data-brutomarge="0.23"` lekt in de naam,
     `title="kostprijs 42000"` in de waarde, en een tracker-URL lekt in een
     percentgecodeerde queryparameter. */
  for (const m of bron.matchAll(/<([a-zA-Z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g)) {
    const blok = m[2] || '';
    if (!blok.trim()) continue;
    for (const a of blok.matchAll(/([\w:.@-]+)\s*(?:=\s*("[^"]*"|'[^']*'|[^\s>]+))?/g)) {
      const naam = a[1];
      const waarde = (a[2] || '').replace(/^["']|["']$/g, '');
      duw('attribuut', naam, m.index, `<${m[1]} ${naam}>`);
      if (waarde) {
        duw('attribuut', waarde, m.index, `<${m[1]} ${naam}="…">`);
        if (/%[0-9a-fA-F]{2}/.test(waarde)) {
          try { duw('attribuut', decodeURIComponent(waarde), m.index, `<${m[1]} ${naam}="…"> (percentgedecodeerd)`); }
          catch { /* een onvolledige codering is geen zone; de ruwe scan heeft hem al */ }
        }
      }
    }
  }

  /* 4 — verborgen elementen. Tekst die op het scherm niet staat, staat wél in
     de tekstlaag van de PDF en in wat een lezer kopieert. Dat is precies de
     plek waar een debugregel blijft hangen. */
  for (const z of verborgenZones(bron, nietGescand)) duw('verborgen', z.tekst, z.positie, z.waar);

  /* 5 — data-URI's. Tekstachtige inhoud ontcijferen wij en toetsen wij;
     binaire inhoud noemen wij bij naam in plaats van hem stil over te slaan. */
  for (const m of bron.matchAll(/data:([a-zA-Z0-9/+.-]+)?(;charset=[^;,]+)?(;base64)?,([^"')\s]{0,200000})/g)) {
    const mime = m[1] || 'text/plain';
    const isBase64 = Boolean(m[3]);
    if (BINAIRE_MIMES.test(mime)) {
      nietGescand.push({ zone: 'data_uri', positie: m.index, waarom: `een binaire data-URI van het type ${mime} is niet gescand` });
      continue;
    }
    if (!isBase64) { duw('data_uri', m[4], m.index, `data:${mime}`); continue; }
    try {
      duw('data_uri', Buffer.from(m[4], 'base64').toString('utf8'), m.index, `data:${mime};base64`);
    } catch {
      nietGescand.push({ zone: 'data_uri', positie: m.index, waarom: `een data-URI van het type ${mime} is niet te ontcijferen` });
    }
  }

  /* 5b — base64-blobs, waar ze ook staan. Zie `base64Zones()`. */
  for (const z of base64Zones(bron)) duw(z.zone, z.tekst, z.positie, z.waar);

  /* 6 — de zichtbare tekst. Zelfde bewerking als `documenttekst()` in de
     licentiepoort: tags eruit, entiteiten terug. Posities kloppen hierna niet
     meer, en dat staat als zodanig in de bevinding. */
  const zichtbaar = bron
    .replace(/<!--[\s\S]*?(?:-->|$)/g, ' ')
    .replace(/<script[^>]*>[\s\S]*?<\/script\s*>/gi, ' ')
    .replace(/<style[^>]*>[\s\S]*?<\/style\s*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');
  duw('tekst', zichtbaar, null);

  /* 7 — DE BODEM. Het hele document, ongeparseerd. Hier kan geen ontleding
     falen, dus hier kan geen lek wegvallen. */
  duw('ruw', bron, null);

  return { zones, nietGescand };
}

/* De drie manieren waarop iets in dit huis verborgen wordt. `sr-only` en
   `visually-hidden` staan erbij omdat ze voor een schermlezer juist WEL tekst
   zijn — en dus zeker in de tekstlaag belanden. */
const VERBORGEN_TAG = /<([a-zA-Z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
const VERBORGEN_KENMERK = /(?:style\s*=\s*["'][^"']*display\s*:\s*none|(?:^|\s)hidden(?:\s|=|$)|aria-hidden\s*=\s*["']?true|class\s*=\s*["'][^"']*\b(?:sr-only|visually-hidden|screen-reader|print-verborgen)\b)/i;

function verborgenZones(bron, nietGescand) {
  const uit = [];
  VERBORGEN_TAG.lastIndex = 0;
  let m;
  while ((m = VERBORGEN_TAG.exec(bron)) !== null) {
    const tag = m[1];
    const blok = m[2] || '';
    if (!VERBORGEN_KENMERK.test(blok)) continue;
    if (/\/\s*$/.test(blok)) continue; // zelfsluitend: geen inhoud
    const na = m.index + m[0].length;
    const eind = sluitPositie(bron, tag, na);
    if (eind === -1) {
      /* Geen sluittag gevonden. De ruwe scan dekt deze bytes, dus er gaat
         niets verloren; wat wij kwijt zijn, is het label 'verborgen'. */
      nietGescand.push({ zone: 'verborgen', positie: m.index, waarom: `<${tag}> met een verbergend kenmerk heeft geen vindbare sluittag; alleen via de ruwe scan getoetst` });
      continue;
    }
    uit.push({ tekst: bron.slice(na, eind).replace(/<[^>]+>/g, ' '), positie: na, waar: `<${tag}> (verborgen)` });
  }
  return uit;
}

/** De positie van de sluittag die bij een opening hoort, met nesting geteld. */
function sluitPositie(bron, tag, vanaf) {
  const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'gi');
  re.lastIndex = vanaf;
  let diep = 1;
  let m;
  while ((m = re.exec(bron)) !== null) {
    diep += m[1] ? -1 : 1;
    if (diep === 0) return m.index;
  }
  return -1;
}

/* --------------------------------------------------------------- vingerafdruk
   Acht hex-tekens van de treffer. Genoeg om twee runs te vergelijken en om te
   zien dat een herstelpoging dezelfde treffer niet heeft geraakt; te weinig om
   de tekst uit terug te lezen. */
function vingerafdruk(s) {
  return createHash('sha256').update(String(s)).digest('hex').slice(0, 8);
}

/* ------------------------------------------------------------------ toetsLek */

/**
 * Toetst een gerenderd document, zijn JSON-bijlage en het rapportobject.
 *
 * @param {object}  arg
 * @param {object}  [arg.rapport]   het rapportobject, voor F5 en voor de
 *                                  objectcontrole van `controleerLek()`
 * @param {string}  [arg.html]      het gerenderde document
 * @param {string|object} [arg.json] de JSON-bijlage zoals hij wordt weggeschreven
 * @param {object}  [arg.register]   een al geladen prijsregister
 * @param {string}  [arg.naam]       een naam voor de uitslag
 * @param {boolean} [arg.redactie]   false laat de aangetroffen tekst meekomen;
 *                                   alleen lokaal, nooit in een werkstroom
 * @returns {{ok: boolean, bevindingen: Array, volledig: boolean,
 *            niet_gescand: Array, getoetst: object, interne_posten: number}}
 */
export function toetsLek({
  rapport = null, html = null, json = null, register = null,
  naam = 'document', redactie = true,
} = {}) {
  const reg = register || laadPrijzen();
  const intern = internePosten(reg);
  const bevindingen = [];
  const nietGescand = [];
  const getoetst = { zones: 0, tekens: 0, objecten: 0 };

  const meld = (code, zone, { waar = null, positie = null, waarom, sleutel = null, treffer = null }) => {
    const b = {
      code, ernst: 'BLOKKEREND', zone, waar, positie, waarom,
      vingerafdruk: treffer == null ? null : vingerafdruk(treffer),
    };
    /* De SLEUTEL is bruikbaar in het proces en gevaarlijk in een logboek.
       Daarom staat hij er alleen bij als de aanroeper de redactie uitzet. */
    if (!redactie) {
      if (sleutel) b.sleutel = sleutel;
      if (treffer != null) b.treffer = String(treffer).slice(0, 160);
    }
    bevindingen.push(b);
  };

  /* ---- het document, zone voor zone ---- */
  if (html !== null) {
    const { zones, nietGescand: nz } = zonesUit(html);
    nietGescand.push(...nz);
    for (const z of zones) {
      if (z.object !== undefined) {
        /* Een ingebed JSON-blok is een OBJECT, en dan is `controleerLek()` het
           juiste gereedschap. Hergebruiken in plaats van namaken. */
        getoetst.objecten += 1;
        neemObjectbevindingen(controleerLek(z.object, { register: reg }), `ingebed_json`, z.positie, meld);
        continue;
      }
      getoetst.zones += 1;
      getoetst.tekens += z.tekst.length;
      toetsZone(z, intern, meld);
    }
  }

  /* ==========================================================================
     HET WORTELSTEMPEL WORDT UIT DE TEKST GEHAALD VOORDAT F4 ERLANGS GAAT
     --------------------------------------------------------------------------
     `$.synthetisch` op de wortel is de markering "dit is een voorbeeld en is
     niet aan een klant uitgebracht". De structurele controle in
     `controleerLek()` zondert dat pad uit; de TEKSTUELE F4-regel kan dat niet,
     want die leest een geserialiseerde string en ziet geen paden.

     GEMETEN: de voorbeeldenset van veertien directierapportages werd hierdoor
     geweigerd, met twee F4-bevindingen per rapport die beide naar diezelfde
     wortelsleutel wezen. Er was geen synthetische prijs in het spel.

     ALLEEN DE EXACTE WORTELSLEUTEL WORDT VERWIJDERD, en alleen wanneer het
     rapportobject hem ook werkelijk op de wortel draagt. Een `synthetisch:
     true` ergens anders in de JSON blijft staan en vuurt F4 onverminderd —
     dat is te meten: de regex loopt daarna nog over de rest van de tekst. */
  const stempelOpWortel = rapport !== null
    && typeof rapport === 'object'
    && rapport.synthetisch === true;

  const zonderStempel = (s) => (stempelOpWortel
    ? String(s).replace(/,?\s*"synthetisch"\s*:\s*true(?=\s*[,}])/, '')
    : s);

  /* ---- de JSON-bijlage ---- */
  if (json !== null) {
    if (typeof json === 'string') {
      getoetst.zones += 1;
      getoetst.tekens += json.length;
      toetsZone({ zone: 'json', tekst: zonderStempel(json), positie: null, waar: 'de JSON-bijlage' }, intern, meld);
      try {
        getoetst.objecten += 1;
        neemObjectbevindingen(controleerLek(JSON.parse(json), { register: reg }), 'json', null, meld);
      } catch (e) {
        nietGescand.push({ zone: 'json', positie: null, waarom: `de JSON-bijlage is niet te ontleden (${e.name}); alleen als tekst getoetst` });
      }
    } else {
      getoetst.objecten += 1;
      neemObjectbevindingen(controleerLek(json, { register: reg }), 'json', null, meld);
      toetsZone({ zone: 'json', tekst: veiligeTekst(json), positie: null, waar: 'de JSON-bijlage' }, intern, meld);
    }
  }

  /* ---- het rapportobject ---- */
  if (rapport !== null) {
    getoetst.objecten += 1;
    neemObjectbevindingen(controleerLek(rapport, { register: reg }), 'rapportobject', null, meld);
  }

  /* ==========================================================================
     EEN GESTEMPELD DOCUMENT MOET DAT STEMPEL OOK TONEN — F6
     --------------------------------------------------------------------------
     De uitzondering hierboven laat `$.synthetisch` op de wortel passeren. Dan
     moet die markering wél bij de LEZER aankomen: een stempel dat alleen in de
     metadata staat, is voor wie het document opent onzichtbaar, en dan is een
     voorbeeld niet van een echte rapportage te onderscheiden.

     Dit is de prijs van de uitzondering en zij hoort erbij: zonder deze eis
     zou de uitzondering een gat zijn in plaats van een onderscheid. */
  if (stempelOpWortel && html !== null) {
    const tekst = vormen(String(html)).kleine;
    if (!/voorbeeld|synthetis|niet aan een klant|niet uitgebracht/i.test(tekst)) {
      meld('F6', 'document', {
        waar: 'het hele document',
        waarom: 'dit rapport is op de wortel als synthetisch gemarkeerd, maar het document zelf '
          + 'noemt dat nergens. Een voorbeeld dat niet zegt dat het een voorbeeld is, is van een '
          + 'echte rapportage niet te onderscheiden.',
      });
    }
  }

  /* ---- F5 · draagt elk bedrag zijn prijsversie IN HET DOCUMENT? ---- */
  if (rapport !== null && html !== null) {
    const versies = prijsversiesVanBedragen(rapport);
    const tekst = vormen(html).kleine;
    for (const v of versies) {
      if (!tekst.includes(plat(v))) {
        meld('F5', 'document', {
          waar: naam,
          waarom: `het rapport toont een bedrag dat met prijsversie '${v}' is berekend, maar die versie staat niet in het document. Een bedrag zonder herleidbare prijsversie is niet te verantwoorden`,
          treffer: v,
        });
      }
    }
  }

  const uniek = ontdubbel(bevindingen);
  return {
    ok: uniek.length === 0,
    bevindingen: uniek,
    volledig: nietGescand.length === 0,
    niet_gescand: nietGescand,
    getoetst,
    interne_posten: intern.length,
    naam,
  };
}

/** Eén zone langs F1, F2, F3 en F4. */
function toetsZone(z, intern, meld) {
  const v = vormen(z.tekst);

  /* F1 — de interne postsleutels, in de platte EN in de onderstreepte vorm.
     `data-pv-inkoop-per-kwp` en "pv inkoop per kwp" zijn dezelfde naam. */
  for (const sleutel of intern) {
    const gezocht = plat(sleutel);
    const gezochtOnder = gezocht.replace(/[\s-]+/g, '_');
    const index = v.kleine.indexOf(gezocht);
    const indexOnder = v.onderstreept.indexOf(gezochtOnder);
    if (index === -1 && indexOnder === -1) continue;
    meld('F1', z.zone, {
      waar: z.waar,
      positie: z.positie === null || index === -1 ? z.positie : z.positie + index,
      waarom: 'hier staat de naam van een interne prijspost',
      sleutel,
      treffer: sleutel,
    });
  }

  /* F2 — de woordenschat van de inkoopkant. */
  for (const [patroon, wat] of INTERNE_WOORDENSCHAT) {
    const m = patroon.exec(v.kleine);
    if (!m) continue;
    meld('F2', z.zone, {
      waar: z.waar,
      positie: z.positie === null ? null : z.positie + m.index,
      waarom: `hier staat ${wat}, en dat is interne prijslogica`,
      treffer: m[0],
    });
  }

  /* F3 en F4 — de markeringen. */
  for (const [patroon, code, wat] of MARKERINGSPATRONEN) {
    const m = patroon.exec(v.kleine);
    if (!m) continue;
    meld(code, z.zone, {
      waar: z.waar,
      positie: z.positie === null ? null : z.positie + m.index,
      waarom: `hier staat ${wat}`,
      treffer: m[0],
    });
  }
  /* De twee markeringsteksten letterlijk, uit `financieel.mjs`. */
  if (v.kleine.includes(plat(MARKERING_VERTROUWELIJK))) {
    meld('F3', z.zone, { waar: z.waar, positie: z.positie, waarom: 'hier staat de markering van een interne berekening', treffer: 'MARKERING_VERTROUWELIJK' });
  }
  if (v.kleine.includes(plat(MARKERING_SYNTHETISCH))) {
    meld('F4', z.zone, { waar: z.waar, positie: z.positie, waarom: 'hier staat de markering van een synthetische prijs', treffer: 'MARKERING_SYNTHETISCH' });
  }
  /* Hoofdlettergevoelig op de ONTCIJFERDE, niet-verkleinde vorm. */
  const kap = SYNTHETISCH_KAPITAAL.exec(v.ruw);
  if (kap) {
    meld('F4', z.zone, {
      waar: z.waar,
      positie: z.positie === null ? null : z.positie + kap.index,
      waarom: `hier staat de statuswaarde ${PRIJSSTATUS.SYNTHETISCH}`,
      treffer: kap[0],
    });
  }
}

/** De bevindingen van `controleerLek()` in de vorm van deze poort. */
function neemObjectbevindingen(uitslag, zone, positie, meld) {
  const naarCode = { INTERNE_POST: 'F1', VERTROUWELIJK: 'F3', SYNTHETISCH: 'F4', DIEPTE: 'F1' };
  for (const b of uitslag.bevindingen) {
    meld(naarCode[b.code] || 'F1', zone, {
      waar: b.waar, positie,
      waarom: b.code === 'DIEPTE'
        ? 'de objectcontrole kon dit object niet volledig doorzoeken; een deel is ongezien gebleven'
        : b.waarom.replace(/'[^']*'/g, "'…'"),
      sleutel: b.sleutel || null,
      treffer: b.sleutel || b.waar,
    });
  }
}

/**
 * JSON van een object maken zonder te struikelen over een `toJSON` die gooit.
 * `maakInterneOpbouw()` in `klantregel.mjs` gooit met opzet bij serialiseren;
 * de poort moet daar niet op klappen maar het MELDEN — en dat doet hij, want
 * de objectcontrole heeft dat object dan al gezien.
 */
function veiligeTekst(o) {
  try { return JSON.stringify(o) ?? ''; }
  catch { return ''; }
}

/** Alle prijsversies waarmee in dit rapport een TOONBAAR bedrag is berekend. */
export function prijsversiesVanBedragen(rapport, maxDiepte = 24) {
  const uit = new Set();
  const gezien = new WeakSet();
  const loop = (node, diepte) => {
    if (!node || typeof node !== 'object' || diepte > maxDiepte) return;
    if (gezien.has(node)) return;
    gezien.add(node);
    if (Array.isArray(node)) { for (const k of node) loop(k, diepte + 1); return; }
    const draagtBedrag = node.toonbaar === true && ('bedrag' in node || ('onder' in node && 'boven' in node));
    if (draagtBedrag && typeof node.prijsversie === 'string' && node.prijsversie.trim()) {
      uit.add(node.prijsversie);
    }
    for (const w of Object.values(node)) loop(w, diepte + 1);
  };
  /* HET HELE RAPPORT, niet alleen de zes sleutels van `UITKOMSTSLEUTELS`. Een
     module die één financieel blok overneemt, hangt die uitkomst in haar eigen
     blokken, en daar moet F5 hem ook vinden. De herkenningsvorm is streng
     genoeg om niet op een willekeurig `toonbaar`-veld te vuren: er moet een
     bedrag of een bandbreedte in staan ÉN een prijsversie. */
  loop(rapport, 0);
  return [...uit];
}

/**
 * Dezelfde treffer uit twee zones is één bevinding. De SPECIFIEKE zone wint
 * van `ruw` en `tekst`, want "in een HTML-commentaar" is bruikbaar en "ergens
 * in het bestand" niet.
 */
function ontdubbel(bevindingen) {
  const rang = (z) => (z === 'ruw' ? 0 : z === 'tekst' ? 1 : 2);
  const beste = new Map();
  for (const b of bevindingen) {
    const sleutel = `${b.code}|${b.vingerafdruk ?? ''}|${b.sleutel ?? ''}`;
    const vorige = beste.get(sleutel);
    if (!vorige || rang(b.zone) > rang(vorige.zone)) beste.set(sleutel, b);
  }
  const orde = { F1: 0, F3: 1, F4: 2, F2: 3, F5: 4 };
  return [...beste.values()].sort((a, b) => (orde[a.code] - orde[b.code]) || rang(b.zone) - rang(a.zone));
}

/* ----------------------------------------------------------- de poort zelf */

/**
 * Gooit bij de eerste bevinding. HET HELE DOCUMENT wordt verworpen, niet de
 * regel waarin de treffer staat.
 *
 * De melding is geredigeerd: code, zone, vindplaats en vingerafdruk. Wie de
 * tekst wil zien, draait `toetsLek()` lokaal met `redactie: false`.
 */
export function eisGeenLek(arg = {}) {
  const u = toetsLek(arg);
  if (!u.ok) {
    const regels = u.bevindingen.map((b) => `${b.code} in zone ${b.zone}${b.waar ? ` (${b.waar})` : ''}${b.positie === null ? '' : ` op positie ${b.positie}`} — ${b.waarom} [${b.vingerafdruk || 'geen'}]`);
    const fout = new Error(
      `LEKPOORT VERWERPT ${u.naam}: ${u.bevindingen.length} bevinding(en). `
      + 'Het document is NIET vrijgegeven. '
      + `Draai toetsLek({ redactie: false }) lokaal om de vindplaatsen voluit te zien.\n  ${regels.join('\n  ')}`
    );
    fout.uitslag = u;
    throw fout;
  }
  return u;
}

/**
 * Schrijft een document alleen wanneer de poort het doorlaat.
 *
 * WAT DEZE FUNCTIE NIET DOET: een bestaand bestand op dat pad opruimen. Een
 * poort die bestanden verwijdert, verwijdert een keer het verkeerde. Staat er
 * nog een oudere versie, dan NOEMT de melding dat, zodat niemand een verouderd
 * schoon document voor het nieuwe aanziet.
 */
export function schrijfAlsSchoon(pad, inhoud, opties = {}) {
  const bestondAl = existsSync(pad);
  try {
    const u = eisGeenLek({ ...opties, html: opties.html ?? inhoud, naam: opties.naam ?? pad });
    mkdirSync(dirname(pad), { recursive: true });
    writeFileSync(pad, inhoud);
    return { geschreven: true, pad, uitslag: u };
  } catch (e) {
    if (bestondAl) {
      e.message += `\n  LET OP: op ${pad} staat nog een OUDERE versie. Die is niet aangeraakt en is niet de uitkomst van deze run.`;
    }
    throw e;
  }
}

/** Dezelfde poort op een bestand dat al op schijf staat. */
export function toetsBestand(pad, opties = {}) {
  return toetsLek({ ...opties, html: readFileSync(pad, 'utf8'), naam: opties.naam ?? pad });
}
