#!/usr/bin/env node
/* ============================================================================
   DE SCHONE RELEASEBRANCH — NIET GEKEURD MAAR GEBOUWD
   ----------------------------------------------------------------------------
     node scripts/release/schonebranch.mjs                  bouwen en keuren
     node scripts/release/schonebranch.mjs --maak-tak       plus een LOKALE tak
     node scripts/release/schonebranch.mjs --vervolg=<sha>  een VOLGENDE release
     node scripts/release/schonebranch.mjs --json

   WAT ER AL WAS, EN WAT ER ONTBRAK. `scripts/release/releasebranch.mjs` draait
   elf controles over de HUIDIGE boom en geeft PASS; `classificatie.mjs` deelt
   elk gevolgd bestand in negen §45-categorieën in. Beide zijn metingen. Maar
   de uitkomst van die meting, letterlijk uit de eigen uitvoer van 5 december
   2026, is:

     NIET GESCHIKT EN TOCH GEVOLGD  621 bestand(en)
     waarvan AL op origin/main      40

   Een boom met 621 bestanden die niet in een publieke repository horen, is
   geen schone releasebranch. §43 vraagt *"Bereid een veilige releasebranch
   voor die geen secrets of vertrouwelijke onderzoeksdocumenten bevat"* — en
   dat is een BOOM en geen oordeel over een boom. Dit script bouwt die boom.

   HOE, EN WAAROM ZO.

   GEEN HERSCHREVEN HISTORIE. De order verbiedt destructieve wijzigingen aan
   bestaande branches, en §43 zegt het ook: *"Behoud de bestaande
   ontwikkelingshistorie veilig."* Er wordt hier dus niets herschreven,
   niets verwijderd en geen bestaande ref verplaatst.

   EEN WORTELCOMMIT ZONDER OUDER. Dat is het enige wat tegelijk (a) de
   ontwikkelhistorie ongemoeid laat en (b) commit `23def60` en commit
   `1a48485` buiten de releasebranch houdt. Een `git switch -c` vanaf HEAD zou
   die twee commits meenemen — zij zijn voorouders — en dan staan de
   beheersleutel en de 26 pandadressen in de historie van de releasebranch.
   V7 en V12 in docs/RELEASE-VOORWAARDEN.md noemen dat allebei als blokkerend
   voor een push; een wortelcommit neemt die blokkade weg zonder iets te
   vernietigen.

   VIA EEN EIGEN INDEX, NOOIT VIA DE WERKBOOM. `GIT_INDEX_FILE` wijst naar een
   wegwerpbestand in de tijdelijke map. Daardoor raakt dit script de index van
   de werkboom niet aan, hoeft er niets te worden uitgecheckt, en kan het
   draaien terwijl tientallen andere werkbomen van deze repository openstaan.
   Gemeten reden: `git stash` en `git read-tree` op de echte index zijn
   repobreed, en op deze machine draaien meerdere sessies.

   DE TAK WORDT ALLEEN OP OPDRACHT GEMAAKT. Zonder `--maak-tak` bestaan de
   objecten wel — de boom en de commit zijn werkelijk geschreven en de keuring
   is op die commit gedaan — maar wijst er geen ref naar. Dat is met opzet:
   `releasebranch.mjs` heeft vastgelegd dat de directie zelf de tak maakt, en
   een script dat stil een release/-tak neerzet in een repository met
   vijfenvijftig werkbomen is een verrassing. Er wordt NOOIT gepusht; dit
   script kent het woord `push` niet als actie.

   DE KEURING DRAAIT OP DE GEBOUWDE COMMIT EN NIET OP DE WERKBOOM. Dat is het
   verschil met elke bestaande poort hier: zij meten de boom die er al staat.
   Zeven vragen, elk met zijn eigen uitslag, en alle zeven gesteld aan
   `git ls-tree` van de nieuwe commit. De zevende kwam er op 7 december 2026
   bij, vlak voor de eerste echte push, en zij vond meteen drie bestanden; zie
   het blok boven `draagtNietOpenbaarRecht()`.

   ══════════════════════ `--vervolg` — DE HERHAALBARE WEG ═════════════════════
   §4 (A2) vraagt niet alleen een schone release maar ook: *"zorg dat alle
   nieuwe geaccepteerde wijzigingen EVENEENS VEILIG WORDEN OPGENOMEN."*

   WAT ER ZONDER `--vervolg` GEBEURT, en waarom dat niet genoeg is. Elke draai
   van dit script bouwt een NIEUWE wortelcommit. Twee wortelcommits hebben geen
   gemeenschappelijke voorouder, dus is de tweede geen vooruitgang op de
   eerste: een releasetak die van de eerste naar de tweede gaat, kan niet
   vooruitspoelen. Publiceren vraagt dan elke keer een `--force`, en dat is een
   destructieve wijziging aan een bestaande tak — precies wat §4 verbiedt. De
   weg was dus herhaalbaar in de bouw en niet in de PUBLICATIE.

   WAT `--vervolg=<sha>` DOET. Het bouwt dezelfde schone boom, maar met de
   VORIGE schone releasecommit als ouder. Gevolg: de releasetak spoelt vooruit,
   er is geen force nodig, en er komt nog steeds geen enkele
   ONTWIKKELcommit in de historie — de ouder is zelf een releasecommit.

   WAT DAT KOST, EN WAAROM HET TOCH DE GOEDE KANT OP IS. Een keten houdt de
   oude BOMEN in de historie. Zou release N een vertrouwelijk bestand hebben
   meegenomen, dan staat dat er in release N+1 nog — de V7/V12-situatie,
   opnieuw opgebouwd op de releasetak. Daarom is de keten alleen veilig onder
   één voorwaarde, en die wordt hier GEMETEN in plaats van aangenomen:

     ELKE COMMIT IN DE KETEN DRAAGT ZELF EEN GEKEURDE SCHONE BOOM.

   Controle 5 meet dat. Zij vroeg eerst "nul ouders"; dat is de bijzondere
   vorm van dezelfde eis en niet de eis zelf. De waardemeting per voorouder —
   draagt een voorouder iets wat de tip niet draagt — staat in
   `scripts/release/herkeuring.mjs`, want die module kent de waarden uit de
   ontwikkelhistorie en dit script met opzet niet.
   ========================================================================== */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { classificeer, GESCHIKT } from './classificatie.mjs';

const DIT = fileURLToPath(import.meta.url);
export const WORTEL = resolve(dirname(DIT), '..', '..');

/* De twee commits die deze branch met opzet NIET mag kunnen bereiken. Zij
   staan hier met hun korte vorm zoals docs/RELEASE-VOORWAARDEN.md ze noemt. */
export const VERBODEN_VOOROUDERS = Object.freeze([
  { commit: '23def60', waarom: 'V7 — een beheersleutel staat in de historie van deze commit' },
  { commit: '1a48485', waarom: 'V12 — 26 pandadressen en een machinepad in deze commit' },
]);

function git(args, opties = {}) {
  const r = spawnSync('git', args, {
    cwd: WORTEL, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, ...opties,
  });
  return { ok: r.status === 0, uit: (r.stdout || '').trim(), fout: (r.stderr || '').trim() };
}

/* ----------------------------------------------------------------------------
   WAT ER IN DE SCHONE BOOM HOORT
   ----------------------------------------------------------------------------
   DE NOEMER KOMT UIT `classificatie.mjs` EN WORDT HIER NIET NAGEMAAKT. Een
   tweede toewijzingstabel naast de bestaande loopt uiteen zodra er een map
   bijkomt, en dan laat de releasebranch iets door wat de classificatie
   afkeurt. Deze functie doet precies één ding dat de classificatie niet doet:
   zij kiest, per uitslag, of het bestand MEEGAAT.

     JA                    -> mee
     ALLEEN_ZONDER_WAARDEN -> mee ALS de inhoud werkelijk geen niet-openbaar
                              brongegeven draagt, en anders GEWEIGERD. De naam
                              zegt het: geschikt zolang er geen waarden in
                              staan. Tot 7 december 2026 stond hier dat die
                              vraag "niet aan dit script" was en bij controle 1
                              en 3 van releasebranch.mjs hoorde. Dat was onjuist
                              en het kostte bijna een publicatie; zie het blok
                              boven `draagtNietOpenbaarRecht()`.
     NEE                   -> NIET mee
     null (geen regel)     -> NIET mee, en dat is een BEVINDING en geen keuze.
                              Een bestand dat geen enkele regel dekt, is
                              onbeoordeeld; onbeoordeeld materiaal in een
                              publieke repository is precies wat §45 verbiedt.
                              Het wordt daarom geweigerd EN apart gemeld.
-------------------------------------------------------------------------- */
/* ============================================================================
   DE VOORWAARDE VAN `ALLEEN_ZONDER_WAARDEN` WORDT NU AFGEDWONGEN
   ----------------------------------------------------------------------------
   HET GAT, GEMETEN OP 7 DECEMBER 2026 VLAK VOOR DE EERSTE PUSH. De toelichting
   hierboven zei: "ALLEEN_ZONDER_WAARDEN -> mee. De naam zegt het: geschikt
   zolang er geen waarden in staan, en dat staat niet aan dit script om te
   beoordelen — het is de vraag die controle 1 en 3 van releasebranch.mjs en
   secretaudit.mjs al stellen, op de inhoud."

   Die uitbesteding klopte niet. Controle 3 van releasebranch.mjs doorzoekt
   `set.publiek`, en dat is `git ls-files` MINUS de exclude-lijst van
   railpack.json — dus minus `api/**`, `data/**`, `docs/**`, `intelligence/**`,
   `scripts/**` en `uitvoer/**`. Gemeten: 873 bestanden doorzocht van 3.767
   gevolgde. Die poort meet de WEBSITEBUNDEL, want dat was de enige
   blootstelling die er was.

   EEN PUSH NAAR EEN PUBLIEKE GIT-REPOSITORY IS EEN ANDERE BLOOTSTELLING.
   `MounirVB/vibe-website` is PUBLIC (gemeten met `gh repo view`), dus elk
   bestand in de boom is wereldwijd leesbaar — ook de 1.228 die de website niet
   serveert. De voorwaarde werd dus gedelegeerd aan een poort die er niet naar
   kon kijken, en drie bestanden gingen mee die dat niet mogen:

     scripts/seo/pseo/data/momentopnamen/dv2-1e5eb181b1c61a04.json
     scripts/seo/pseo/data/momentopnamen/dv2-6759184d44be973b.json
     uitvoer/rapporten/momentopnamen/dv1-58be9e8ad2d892c6.json

   DE TOETS IS HET RECHT DAT DE DATA ZELF DRAAGT, en dat is sterker dan een
   patroon op een veldnaam en sterker dan een lijst die kan verouderen. Elk
   brongegeven in deze repository draagt een `mag`-object uit `RECHTEN` in
   scripts/rapport/bronnen.mjs. In die drie bestanden staat
   `feiten.congestie.mag.publiek = false` ("Capaciteitskaart elektriciteitsnet,
   Netbeheer Nederland — GEEN licentieverklaring op de bron") en
   `feiten.*.mag.publiek = false` voor de PDOK Locatieserver, die evenmin een
   licentie draagt. De bestanden zeggen zélf dat zij niet openbaar mogen.

   Nagemeten over beide bomen: `origin/main` draagt er NUL van de 798
   tekstbestanden, de schone boom DRIE van de 1.607. Deze push zou die drie dus
   nieuw publiek maken; dat is geen bestaande toestand die wordt voortgezet.

   WAT ER NIET GEBEURT: de categorie omzetten naar NEE. Een momentopname ZONDER
   waarden is wel geschikt — dat is precies wat ALLEEN_ZONDER_WAARDEN zegt — en
   een categorie die alles weigert, zou een latere lezer verkeerd voorlichten.
   Geweigerd wordt het BESTAND dat de waarden werkelijk draagt.
   ========================================================================== */

/** Draagt deze inhoud een brongegeven dat zichzelf als niet-openbaar merkt? */
export function draagtNietOpenbaarRecht(tekst) {
  return /"publiek"\s*:\s*false/.test(String(tekst ?? ''));
}

/** De vormen waarvan de inhoud wordt gelezen. Een PDF draagt geen `mag`-veld. */
const INHOUD_TE_LEZEN = /\.(?:json|md|txt|js|mjs|cjs|ts|html?|csv|xml)$/i;

/** Een toetsbestand draagt fixtures en geen brongegeven. Zie controle 3. */
const isToetsbestand = (p) => /(^|\/)(test|__tests__)\//.test(p) || /\.test\.[a-z]+$/.test(p);

export function verdeel(perBestand, { lees = null } = {}) {
  const mee = [];
  const geweigerd = [];
  const onbeoordeeld = [];
  /* De voorwaardelijke bestanden die op hun INHOUD zijn afgekeurd. Apart, want
     dit is een andere uitslag dan 'de categorie keurt dit pad af' en een lezer
     hoort te zien welke van de twee het was. */
  const nietOpenbaar = [];
  for (const b of perBestand) {
    if (b.geschikt === GESCHIKT.JA) {
      mee.push(b.pad);
    } else if (b.geschikt === GESCHIKT.VOORWAARDELIJK) {
      /* ZONDER LEZER GAAT HIJ MEE, en dat is met opzet geen stille terugval:
         `voorbereiden()` geeft de lezer altijd mee. Een losse aanroep van
         `verdeel()` zonder lezer meet de PADEN en niet de inhoud, en dat is
         precies wat de bestaande toetsen van deze module doen. */
      const tekst = (lees && INHOUD_TE_LEZEN.test(b.pad) && !isToetsbestand(b.pad))
        ? lees(b.pad) : null;
      if (tekst !== null && draagtNietOpenbaarRecht(tekst)) {
        nietOpenbaar.push(b.pad);
        geweigerd.push({ ...b, categorie: `${b.categorie} — inhoud draagt publiek:false` });
      } else {
        mee.push(b.pad);
      }
    } else if (b.geschikt === GESCHIKT.NEE) {
      geweigerd.push(b);
    } else {
      onbeoordeeld.push(b.pad);
      geweigerd.push({ ...b, categorie: b.categorie ?? 'ONGECLASSIFICEERD' });
    }
  }
  return {
    mee: mee.sort(), geweigerd, onbeoordeeld: onbeoordeeld.sort(),
    nietOpenbaar: nietOpenbaar.sort(),
  };
}

/* ----------------------------------------------------------------------------
   DE BOUW
-------------------------------------------------------------------------- */

/**
 * Bouwt de schone boom en een wortelcommit, en geeft hun hashes terug.
 *
 * RAAKT DE WERKBOOM EN DE INDEX NIET AAN. `GIT_INDEX_FILE` wijst naar een
 * wegwerpbestand; er wordt niets uitgecheckt en geen bestaande ref verplaatst.
 */
export function bouw({
  paden, basis, boodschap, ouder = null,
}) {
  const werkmap = mkdtempSync(join(tmpdir(), 'vibe-schonebranch-'));
  const indexpad = join(werkmap, 'index');
  const omgeving = { ...process.env, GIT_INDEX_FILE: indexpad };
  try {
    /* 1 · DE INDEX VAN DE BASISCOMMIT, in het wegwerpbestand. */
    const lees = git(['read-tree', basis], { env: omgeving });
    if (!lees.ok) return { ok: false, waarom: `read-tree faalde: ${lees.fout}` };

    /* 2 · ALLES WAT NIET MEEGAAT, ERUIT. Met `-z` en via stdin, want een
       padlijst van duizenden namen gaat niet in een argumentenlijst en een
       pad kan een spatie dragen. */
    const alles = git(['ls-files'], { env: omgeving });
    const inIndex = new Set(alles.uit.split('\n').filter(Boolean));
    const weg = [...inIndex].filter((p) => !paden.includes(p));
    if (weg.length) {
      const uit = git(['update-index', '--force-remove', '-z', '--stdin'], {
        env: omgeving, input: `${weg.join('\0')}\0`,
      });
      if (!uit.ok) return { ok: false, waarom: `update-index faalde: ${uit.fout}` };
    }

    /* 3 · DE BOOM. */
    const boom = git(['write-tree'], { env: omgeving });
    if (!boom.ok) return { ok: false, waarom: `write-tree faalde: ${boom.fout}` };

    /* 4 · DE COMMIT. ZONDER `-p` is dat een WORTELcommit, en dat is de
       standaard en de hele reden dat dit script bestaat: geen ouder betekent
       geen voorouders, en dus geen 23def60 en geen 1a48485.

       MET `ouder` wordt het een VERVOLGcommit, en die ouder MOET zelf een
       schone releasecommit zijn. Dat wordt hier niet aangenomen: controle 5
       meet de hele keten. Een ouder die geen commit is, is een fout en geen
       terugval naar een wortelcommit — stil een andere vorm bouwen dan de
       bediener vroeg, is hier het gevaarlijkste wat dit script kan doen. */
    const berichtpad = join(werkmap, 'boodschap.txt');
    writeFileSync(berichtpad, boodschap);
    const argumenten = ['commit-tree', boom.uit];
    if (ouder) {
      const soort = git(['cat-file', '-t', ouder]);
      if (!soort.ok || soort.uit !== 'commit') {
        return { ok: false, waarom: `de opgegeven ouder '${ouder}' is in deze kloon geen commit` };
      }
      argumenten.push('-p', ouder);
    }
    argumenten.push('-F', berichtpad);
    const commit = git(argumenten, { env: omgeving });
    if (!commit.ok) return { ok: false, waarom: `commit-tree faalde: ${commit.fout}` };

    return {
      ok: true, boom: boom.uit, commit: commit.uit, verwijderd: weg.length, ouder: ouder || null,
    };
  } finally {
    try { rmSync(werkmap, { recursive: true, force: true }); } catch { /* laat staan */ }
  }
}

/* ----------------------------------------------------------------------------
   DE KEURING — ZES VRAGEN, GESTELD AAN DE GEBOUWDE COMMIT
-------------------------------------------------------------------------- */

/* ----------------------------------------------------------------------------
   DE PATRONEN DIE EEN LOKAAL MACHINEPAD VERRADEN
   ----------------------------------------------------------------------------
   DE LOOKBEHIND IS GEEN VERFIJNING MAAR DE CORRECTIE VAN EEN GEMETEN VALSE
   MELDING. Mijn eerste versie gebruikte `/\/home\/[a-z]/i` en meldde dertien
   treffers, waaronder `index.html`. De werkelijke inhoud daar is:

     srcset="assets/home/hero-960.webp 960w"

   Dat is de eigen afbeeldingsmap van de site en geen thuismap van een
   machine. Een poort die het WOORD meet in plaats van het DING, is in deze
   boom twaalf keer de oorzaak geweest; dit was de dertiende.

   WAT EEN MACHINEPAD ONDERSCHEIDT van een relatief pad op de site, is dat het
   ABSOLUUT is: vóór de schuine streep staat geen SEGMENTNAAM. `(?<![\w.-])`
   legt dat vast — `assets/home/` valt er daardoor buiten (er staat een `s`
   voor) en `"/home/mounir/"` erbinnen.

   DE SCHUINE STREEP ZELF MAG ER WEL VOOR STAAN, en dat is geen detail maar
   een gemeten gat in mijn eigen eerste poging. Met `(?<![\w/.-])` viel
   `file:///Users/<naam>/projects/...` BUITEN het patroon — precies de vorm
   waarin een stacktrace van node een absoluut pad afdrukt, en dus precies de
   vorm die deze ronde in `api/server.js` is gerepareerd. Een patroon dat de
   bekendste verschijningsvorm van de bevinding mist, is geen patroon.

   EN ER STAAT EEN TWEEDE SEGMENT ACHTER. `/home/` of `/Users/` zonder
   gebruikersnaam erachter is een pad op een server, niet op een laptop.
-------------------------------------------------------------------------- */
export const MACHINEPADEN = [
  /(?<![\w.-])\/Users\/[A-Za-z][\w.-]*\//,
  /(?<![\w.-])\/home\/[a-z][\w.-]*\//,
  /[A-Z]:\\Users\\[A-Za-z]/,
  /(?<![\w.-])\/private\/tmp\/claude-/,
  /\.claude\/worktrees\//,
];

/* DEZELFDE VRAAG IN ERE, VOOR `git grep`. Een ERE kent geen lookbehind, dus
   staat hier een CONSUMERENDE klasse voor het pad: `[^A-Za-z0-9/._-]` of het
   regelbegin. Die vorm is RUIMER dan de lookbehind hierboven — zij mag dat
   zijn, want zij levert alleen kandidaten en de nauwe vorm beslist. Een
   voorfilter dat nauwer is dan de toets erachter, zou treffers verbergen; dit
   is de goede kant op. */
export const MACHINEPAD_ERE = '(^|[^A-Za-z0-9._-])'
  + '(/Users/[A-Za-z][A-Za-z0-9._-]*/'
  + '|/home/[a-z][A-Za-z0-9._-]*/'
  + '|/private/tmp/claude-)'
  + '|[A-Z]:\\\\Users\\\\[A-Za-z]'
  + '|\\.claude/worktrees/';

export function keur({ commit, geweigerd, onbeoordeeld, mee }) {
  const controles = [];
  const inBoom = git(['ls-tree', '-r', '--name-only', commit]);
  const boomSet = new Set(inBoom.uit.split('\n').filter(Boolean));

  /* 1 · ELK GEWEIGERD BESTAND IS WERKELIJK AFWEZIG. */
  const tochAanwezig = geweigerd.map((g) => g.pad).filter((p) => boomSet.has(p));
  controles.push({
    /* ELKE CONTROLE DRAAGT EEN `sleutel`, EN DAT IS DE CORRECTIE VAN EEN
       GEMETEN FOUT. De toetsen zochten hun controle met
       `naam.includes('WORTELcommit')`. Toen controle 5 van vorm veranderde —
       van "nul ouders" naar "elke commit in de keten is schoon" — vielen twee
       toetsen om op een TypeError: zij vonden de controle niet meer. Dat is
       les B van deze boom: een toets die de VINDPLAATS vastpint, houdt de
       reparatie tegen die hij moet bewaken. De sleutel is stabiel, de naam mag
       veranderen. */
    sleutel: 'geweigerd-afwezig',
    naam: 'elk §45-geweigerd bestand is afwezig in de boom',
    goed: tochAanwezig.length === 0,
    meting: `${geweigerd.length} geweigerd, ${tochAanwezig.length} toch aanwezig`,
    details: tochAanwezig.slice(0, 10),
  });

  /* 2 · ELK TOEGELATEN BESTAND IS WERKELIJK AANWEZIG. Zonder deze kant zou
     een lege boom de schoonste releasebranch zijn. */
  const ontbreekt = mee.filter((p) => !boomSet.has(p));
  controles.push({
    sleutel: 'toegelaten-aanwezig',
    naam: 'elk toegelaten bestand is aanwezig — een lege boom is geen release',
    goed: ontbreekt.length === 0 && boomSet.size === mee.length,
    meting: `${mee.length} toegelaten, ${boomSet.size} in de boom, ${ontbreekt.length} ontbreekt`,
    details: ontbreekt.slice(0, 10),
  });

  /* 3 · GEEN ONBEOORDEELD BESTAND. */
  controles.push({
    sleutel: 'niets-onbeoordeeld',
    naam: 'geen enkel gevolgd bestand is onbeoordeeld',
    goed: onbeoordeeld.length === 0,
    meting: `${onbeoordeeld.length} bestand(en) zonder §45-regel`,
    details: onbeoordeeld.slice(0, 10),
  });

  /* 4 · DE TWEE VERBODEN COMMITS ZIJN GEEN VOOROUDER. Dit is V7 en V12. */
  const voorouders = [];
  for (const v of VERBODEN_VOOROUDERS) {
    const bestaat = git(['cat-file', '-t', v.commit]);
    if (!bestaat.ok || bestaat.uit !== 'commit') {
      /* NIET GEMETEN is een derde uitkomst en geen GOED. Staat de commit niet
         in deze kloon, dan kan dit script niet zeggen dat hij geen voorouder
         is — hij is dan onvindbaar, en dat is iets anders. */
      voorouders.push({ ...v, uitslag: 'NIET_GEMETEN', waarom_niet: 'de commit bestaat niet in deze kloon' });
      continue;
    }
    const is = git(['merge-base', '--is-ancestor', v.commit, commit]);
    voorouders.push({ ...v, uitslag: is.ok ? 'IS_VOOROUDER' : 'GEEN_VOOROUDER' });
  }
  controles.push({
    sleutel: 'verboden-voorouders',
    naam: 'commit 23def60 (V7) en 1a48485 (V12) zijn geen voorouder',
    goed: voorouders.every((v) => v.uitslag === 'GEEN_VOOROUDER'),
    meting: voorouders.map((v) => `${v.commit}=${v.uitslag}`).join(', '),
    details: voorouders.filter((v) => v.uitslag !== 'GEEN_VOOROUDER'),
  });

  /* 5 · ELKE COMMIT IN DE KETEN DRAAGT EEN SCHONE BOOM. De vorige controle
     meet het gevolg; deze meet de oorzaak, en zij is onafhankelijk van welke
     commits er in deze kloon bestaan.

     DEZE CONTROLE VROEG EERST "NUL OUDERS", EN DAT WAS DE BIJZONDERE VORM VAN
     DEZE EIS EN NIET DE EIS ZELF. Een wortelcommit haalt haar altijd, want een
     lege verzameling voorouders draagt niets. Maar zij sloot daarmee ook de
     enige publiceerbare vervolgweg uit — zie `--vervolg` in de kop. Wat de
     release veilig maakt, is niet de AFWEZIGHEID van ouders maar dat GEEN
     ENKELE voorouder een boom draagt die deze poort zou afkeuren.

     HOE DAT HIER WORDT GEMETEN: per voorouder dezelfde §45-vraag die controle
     1 aan de tip stelt. `classificeer()` wordt op elk pad in die boom gelegd;
     één pad op NEE of zonder regel maakt de voorouder onveilig. Dat is
     dezelfde noemer als controle 1, en met opzet: deze controle bewaakt de
     KETEN en niet de tabel. De onafhankelijke tweede weg over dezelfde keten —
     op WAARDE in plaats van op pad — staat in `scripts/release/herkeuring.mjs`.

     EEN KETENGRENS MET EEN REDEN. Boven een paar honderd commits zou deze
     controle per draai honderden `ls-tree`-aanroepen doen, en een poort die
     niemand draait is geen poort. Boven de grens is de uitslag daarom NIET
     GEMETEN (`goed: false` met de reden erbij) en nooit stil GOED. */
  const KETENGRENS = 200;
  const keten = git(['rev-list', commit]).uit.split('\n').filter(Boolean);
  const ketenVoorouders = keten.slice(1);
  const onveilig = [];
  let ketenGemeten = true;
  if (ketenVoorouders.length > KETENGRENS) {
    ketenGemeten = false;
  } else {
    for (const v of ketenVoorouders) {
      const paden = git(['ls-tree', '-r', '--name-only', v]).uit.split('\n').filter(Boolean);
      const fout = paden.filter((p) => {
        const r = classificeer(p);
        return !r || r.geschikt === GESCHIKT.NEE;
      });
      if (fout.length) {
        onveilig.push(`${v.slice(0, 12)} — ${fout.length} pad(en) die §45 afkeurt, o.a. ${fout.slice(0, 3).join(', ')}`);
      }
    }
  }
  controles.push({
    sleutel: 'keten-schoon',
    naam: 'elke commit in de keten draagt een boom die §45 toelaat — bij nul ouders geldt dat triviaal',
    goed: ketenGemeten && onveilig.length === 0,
    meting: ketenGemeten
      ? `${ketenVoorouders.length} voorouder(s), ${onveilig.length} met een boom die §45 afkeurt`
      : `NIET GEMETEN — ${ketenVoorouders.length} voorouders is meer dan de ketengrens van ${KETENGRENS}`,
    details: onveilig,
  });

  /* 6 · GEEN MACHINEPAD IN DE TEKSTBESTANDEN VAN DE NIEUWE BOOM. Dit is
     V12's tweede helft: het absolute `/Users/…`-pad. Gemeten op de INHOUD
     zoals zij in de nieuwe boom staat, en niet op de werkboom. */
  /* ÉÉN `git grep` OVER DE COMMIT EN DAARNA PAS PER BESTAND. Mijn eerste
     versie deed een `git cat-file` per bestand: 2.212 processen, en de
     bijbehorende toets liep 109 seconden. Een poort die zo traag is dat
     niemand hem draait, is geen poort. `git grep` leest de boom in één proces
     en levert KANDIDATEN; de lookbehind-vorm van het patroon — die een ERE
     niet kan uitdrukken — wordt daarna alleen op die kandidaten gelegd. */
  const treffers = [];
  const kandidaten = git([
    'grep', '-I', '-l', '-E', MACHINEPAD_ERE, commit, '--',
    ':(exclude)*/test/*', ':(exclude)*/tests/*', ':(exclude)*.test.mjs',
    ':(exclude)*.test.js', ':(exclude)*.test.ts',
    ':(exclude)docs/strategisch-dossier/*', ':(exclude)scripts/release/*',
  ]);
  /* `git grep` geeft exitcode 1 bij NUL treffers. Dat is geen fout, en het
     onderscheid telt: een echte fout (exitcode 2, of een boodschap op stderr)
     is NIET GEMETEN en geen "geen bevindingen". */
  if (!kandidaten.ok && kandidaten.fout) {
    controles.push({
      sleutel: 'geen-machinepad',
      naam: 'geen lokaal machinepad in de tekstbestanden van de nieuwe boom',
      goed: false,
      meting: `NIET GEMETEN — git grep faalde: ${kandidaten.fout.split('\n')[0]}`,
      details: [],
    });
    return { controles, voorouders, inBoom: boomSet.size };
  }
  for (const regel of kandidaten.uit.split('\n').filter(Boolean)) {
    const pad = regel.startsWith(`${commit}:`) ? regel.slice(commit.length + 1) : regel;
    const blob = git(['cat-file', 'blob', `${commit}:${pad}`]);
    if (!blob.ok) continue;
    const raak = MACHINEPADEN.find((p) => p.test(blob.uit));
    if (raak) treffers.push({ pad, patroon: raak.source });
  }
  controles.push({
    sleutel: 'geen-machinepad',
    naam: 'geen lokaal machinepad in de tekstbestanden van de nieuwe boom',
    goed: treffers.length === 0,
    meting: `${treffers.length} treffer(s) over ${boomSet.size} bestanden`,
    details: treffers.slice(0, 10),
  });

  /* 7 · GEEN BRONGEGEVEN DAT ZICHZELF ALS NIET-OPENBAAR MERKT.
     ----------------------------------------------------------------------
     Deze controle meet de GEBOUWDE BOOM en niet de selectie die hem maakte,
     en dat is het hele punt: `verdeel()` weigert zulke bestanden nu wel, maar
     een poort die alleen de eigen selectie nameet, keurt zijn eigen uitkomst
     goed. De vraag wordt daarom opnieuw gesteld aan `git ls-tree` van de
     commit die werkelijk gepusht zou worden.

     WAAROM OP HET RECHT EN NIET OP EEN PATROON. Een patroon op een veldnaam
     (`MIDDENSPANNING_RNB`) vindt de Capaciteitskaart en niet de Locatieserver,
     en loopt achter op elke bron die erbij komt. Het `mag`-object dat elk
     brongegeven in deze repository draagt, kent zijn eigen recht; `publiek:
     false` is dat recht, uitgesproken door de data zelf.

     NAGEMETEN BIJ HET ZETTEN: origin/main draagt er NUL van 798
     tekstbestanden; de boom van 7 december 2026 droeg er DRIE van 1.607, alle
     drie momentopnamen met een congestiestand of een Locatieserver-gegeven. */
  const nietOpenbaarInBoom = [];
  const teLezen = [...boomSet].filter((p) => INHOUD_TE_LEZEN.test(p) && !isToetsbestand(p));
  for (const pad of teLezen) {
    const blob = git(['cat-file', 'blob', `${commit}:${pad}`]);
    if (!blob.ok) continue;
    if (draagtNietOpenbaarRecht(blob.uit)) nietOpenbaarInBoom.push(pad);
  }
  controles.push({
    sleutel: 'geen-nietopenbaar-brongegeven',
    naam: 'geen brongegeven dat zichzelf als niet-openbaar merkt (mag.publiek = false)',
    goed: nietOpenbaarInBoom.length === 0,
    meting: `${nietOpenbaarInBoom.length} treffer(s) over ${teLezen.length} leesbare bestanden`,
    details: nietOpenbaarInBoom.slice(0, 10),
  });

  return { controles, voorouders, inBoom: boomSet.size };
}

/* ----------------------------------------------------------------------------
   DE UITVOERING
-------------------------------------------------------------------------- */
/**
 * Elk gevolgd bestand met zijn §45-uitslag.
 *
 * `classificeer()` KOMT UIT `classificatie.mjs` EN DE TABEL WORDT HIER NIET
 * NAGEMAAKT. `meet()` van die module geeft tellingen en bevindingen terug maar
 * geen regel per bestand; die lus staat daarom hier, met dezelfde ene
 * toewijzingstabel eronder.
 */
export function perBestand({ wortel = WORTEL } = {}) {
  const gevolgd = spawnSync('git', ['ls-files'], {
    cwd: wortel, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024,
  }).stdout.trim().split('\n').filter(Boolean);
  return gevolgd.map((pad) => {
    const r = classificeer(pad);
    return { pad, categorie: r ? r.categorie : null, geschikt: r ? r.geschikt : null };
  });
}

export function voorbereiden({ basis = 'HEAD', datum = new Date(), vervolgOp = null } = {}) {
  /* DE LEZER LEEST UIT DE COMMIT EN NIET VAN SCHIJF. De boom wordt uit `basis`
     gebouwd, dus is de inhoud van die commit de inhoud die gepubliceerd wordt;
     de werkboom kan afwijken en heeft hier geen gezag. Dat is dezelfde regel
     die eerder in deze ronde is geleerd toen een meting uit de werkboom een
     andere uitkomst gaf dan dezelfde meting uit de commit. */
  const uitCommit = (pad) => {
    const r = git(['show', `${basis}:${pad}`]);
    return r.ok ? r.uit : null;
  };
  const {
    mee, geweigerd, onbeoordeeld, nietOpenbaar,
  } = verdeel(perBestand({ wortel: WORTEL }), { lees: uitCommit });
  const basisSha = git(['rev-parse', basis]).uit;
  const dag = datum.toISOString().slice(0, 10);

  const vorm = vervolgOp
    ? [
      `VERVOLGCOMMIT OP ${String(vervolgOp).slice(0, 12)}, en dat is de bedoeling. Deze boom`,
      'draagt uitsluitend de bestanden die de §45-classificatie geschikt acht',
      'voor een publieke repository. De ouder is zelf een releasecommit, dus',
      'staat er nog steeds geen ONTWIKKELcommit in deze historie — en de',
      'releasetak kan vooruitspoelen in plaats van geforceerd te worden.',
    ]
    : [
      'WORTELCOMMIT ZONDER OUDER, en dat is de bedoeling. Deze boom draagt',
      'uitsluitend de bestanden die de §45-classificatie geschikt acht voor een',
      'publieke repository. De ontwikkelhistorie is NIET herschreven en niet',
      'verwijderd; zij staat volledig op de ontwikkelbranch.',
    ];

  const boodschap = [
    `release: schone boom van ${basisSha.slice(0, 12)}, ${mee.length} bestanden`,
    '',
    ...vorm,
    '',
    `basis            ${basisSha}`,
    `toegelaten       ${mee.length}`,
    `niet meegegaan   ${geweigerd.length} (§45: niet geschikt of onbeoordeeld)`,
    ...(vervolgOp ? [`ouder            ${vervolgOp}`] : []),
    '',
    'Commit 23def60 (V7, een beheersleutel) en commit 1a48485 (V12, pandadressen',
    'plus een machinepad) staan niet in de historie van deze boom. Dat is',
    'gemeten en niet aangenomen — zie scripts/release/schonebranch.mjs,',
    'controle 4 en 5, en de onafhankelijke tweede weg in',
    'scripts/release/herkeuring.mjs.',
    '',
    `Gebouwd met: node scripts/release/schonebranch.mjs${vervolgOp ? ` --vervolg=${String(vervolgOp).slice(0, 12)}` : ''}`,
    `Datum: ${dag}`,
    '',
  ].join('\n');

  const gebouwd = bouw({
    paden: mee, basis: basisSha, boodschap, ouder: vervolgOp,
  });
  if (!gebouwd.ok) return { ok: false, waarom: gebouwd.waarom };

  const gekeurd = keur({ commit: gebouwd.commit, geweigerd, onbeoordeeld, mee });
  const alles = gekeurd.controles.every((k) => k.goed);

  return {
    ok: true,
    basis: basisSha,
    boom: gebouwd.boom,
    commit: gebouwd.commit,
    ouder: gebouwd.ouder,
    takvoorstel: `release/schoon-${dag.replace(/-/g, '')}-voorstel`,
    aantallen: {
      gevolgd: mee.length + geweigerd.length,
      toegelaten: mee.length,
      geweigerd: geweigerd.length,
      onbeoordeeld: onbeoordeeld.length,
    },
    per_categorie_geweigerd: Object.entries(
      geweigerd.reduce((acc, g) => {
        acc[g.categorie] = (acc[g.categorie] || 0) + 1;
        return acc;
      }, {}),
    ).sort((a, b) => b[1] - a[1]),
    controles: gekeurd.controles,
    voorouders: gekeurd.voorouders,
    eindoordeel: alles ? 'SCHONE BOOM GEBOUWD EN GEKEURD' : 'DE GEBOUWDE BOOM IS NIET SCHOON',
  };
}

/** Zet een LOKALE tak op de gebouwde commit. Nooit een push, nooit een merge. */
export function maakTak(naam, commit) {
  if (git(['rev-parse', '--verify', '--quiet', `refs/heads/${naam}`]).ok) {
    return { ok: false, waarom: `de tak ${naam} bestaat al; hij wordt met opzet niet overschreven` };
  }
  const r = git(['branch', naam, commit]);
  return r.ok ? { ok: true, naam } : { ok: false, waarom: r.fout };
}

/* ----------------------------------------------------------------------------
   CLI
-------------------------------------------------------------------------- */
const DIRECT = process.argv[1] && resolve(process.argv[1]) === resolve(DIT);
if (DIRECT) {
  const argv = process.argv.slice(2);
  const vervolgVlag = argv.find((a) => a === '--vervolg' || a.startsWith('--vervolg='));
  /* `--vervolg` ZONDER WAARDE IS EEN FOUT EN GEEN WORTELCOMMIT. Wie om een
     vervolg vraagt en geen ouder noemt, bedoelt iets anders dan hij heeft
     getypt; stil een wortelcommit bouwen zou dat verbergen. */
  if (vervolgVlag && !vervolgVlag.includes('=')) {
    console.log('SCHONEBRANCH = NIET GEDRAAID — --vervolg vraagt een commit: --vervolg=<sha>');
    process.exitCode = 1;
  }
  const vervolgOp = vervolgVlag && vervolgVlag.includes('=')
    ? vervolgVlag.slice(vervolgVlag.indexOf('=') + 1)
    : null;
  const uit = (vervolgVlag && !vervolgOp) ? { ok: false, waarom: '--vervolg zonder commit' } : voorbereiden({ vervolgOp });
  if (argv.includes('--json')) {
    console.log(JSON.stringify(uit, null, 2));
  } else if (!uit.ok) {
    console.log(`SCHONEBRANCH = MISLUKT — ${uit.waarom}`);
  } else {
    const streep = '='.repeat(92);
    console.log(`\n${streep}`);
    console.log('SCHONE RELEASEBRANCH — gebouwd uit de §45-classificatie, als WORTELCOMMIT');
    console.log(streep);
    console.log('');
    console.log(`  basis            ${uit.basis}`);
    console.log(`  boom             ${uit.boom}`);
    console.log(`  commit           ${uit.commit}`);
    console.log(`  ouder            ${uit.ouder || 'GEEN — dit is een wortelcommit'}`);
    console.log(`  gevolgd          ${uit.aantallen.gevolgd}`);
    console.log(`  toegelaten       ${uit.aantallen.toegelaten}`);
    console.log(`  niet meegegaan   ${uit.aantallen.geweigerd}`);
    console.log(`  onbeoordeeld     ${uit.aantallen.onbeoordeeld}`);
    console.log('');
    console.log('  NIET MEEGEGAAN, per §45-categorie:');
    for (const [cat, n] of uit.per_categorie_geweigerd) {
      console.log(`    ${String(n).padStart(5)}  ${cat}`);
    }
    console.log('');
    for (const k of uit.controles) {
      console.log(`  ${k.goed ? 'GOED' : 'FOUT'}  ${k.naam}`);
      console.log(`        ${k.meting}`);
      for (const d of k.details || []) console.log(`        · ${typeof d === 'string' ? d : JSON.stringify(d)}`);
    }
    console.log('');
    if (argv.includes('--maak-tak')) {
      const t = maakTak(uit.takvoorstel, uit.commit);
      console.log(t.ok
        ? `  LOKALE TAK GEMAAKT  ${t.naam} -> ${uit.commit.slice(0, 12)}  (NIET gepusht)`
        : `  GEEN TAK GEMAAKT    ${t.waarom}`);
    } else {
      console.log('  ER IS GEEN TAK GEMAAKT. De objecten bestaan; er wijst alleen geen ref naar.');
      console.log(`  De directie maakt hem met:   git branch ${uit.takvoorstel} ${uit.commit.slice(0, 12)}`);
      console.log('  of dit script met:           node scripts/release/schonebranch.mjs --maak-tak');
    }
    console.log('');
    console.log('  WAT DIT SCRIPT NIET HEEFT GEDAAN, met opzet:');
    console.log('    · geen historie herschreven en geen bestaande ref verplaatst;');
    console.log('    · niets gepusht, niets gemerged, niets gedeployed;');
    console.log('    · de werkboom en de index van deze werkboom niet aangeraakt.');
    console.log('');
    console.log(`EINDOORDEEL SCHONEBRANCH = ${uit.eindoordeel}`);
    console.log(`${streep}\n`);
  }
  if (!uit.ok || uit.eindoordeel !== 'SCHONE BOOM GEBOUWD EN GEKEURD') process.exitCode = 1;
}

export default voorbereiden;
