/* ============================================================================
   GEBIEDSPROFIELEN · DE OPSLAG
   ----------------------------------------------------------------------------
   AREA-22. Een profiel is alleen iets waard wanneer het blijft liggen: dat is
   het hele verschil tussen "vooraf berekend" en "opnieuw ophalen". Deze laag
   doet daar vier dingen voor en niets meer.

     1. EEN STABIEL PAD. `gebiedsprofielen/<soort>/<identificatie>.json`, met de
        identificatie uit de gebiedenlaag en niet met een naam. Een naam
        verandert ('Bergen (NH.)'), botst en is niet over jaargangen heen te
        vergelijken; een identificatie wel.
     2. EEN DATAVERSIE. `inhoudshash()` uit `actualisatie.mjs` staat al in het
        profiel. Bij het wegschrijven wordt hij hier opnieuw bepaald en
        vergeleken: is hij gelijk, dan wordt het bestand NIET aangeraakt. Dat is
        geen micro-optimalisatie maar de voorwaarde waaronder de
        invalidatielaag kan zien dat er niets is veranderd.
     3. EEN WEIGERING BIJ EEN LEEG PROFIEL. Een profiel zonder pandtelling
        heeft geen noemer en dus geen enkel bruikbaar getal. Dat wordt niet
        opgeslagen: een bestand op schijf leest als een meting, ook als er
        alleen redenen in staan.
     4. EEN INDEX. Eén bestand met per profiel de sleutel, de dataversie, de
        peildatum en de dekking, zodat een rapportage niet 342 bestanden hoeft
        te openen om te weten of er iets voor haar ligt.

   ───────────────────────────── DE NAAD NAAR SYNC ───────────────────────────
   `scripts/sync/codelezer.mjs` leidt de datasets AF UIT DE CODE: het zoekt de
   padliteralen die een script leest en schrijft. Daardoor hoeft deze map geen
   registratie in een lijst — maar het betekent ook dat `WORTEL` hieronder een
   LITERAAL moet blijven en niet uit een variabele mag worden samengesteld,
   anders ziet die lezer het pad niet. Die afhankelijkheid staat hier zodat
   niemand hem per ongeluk wegrefactort.
   ========================================================================== */
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inhoudshash } from '../actualisatie.mjs';
import { SOORTEN } from '../gebieden/stelsels.mjs';

/** Het standaardpad. Een literaal, zie de naad hierboven. */
export const WORTEL = 'data/gebiedsprofielen';

/* ============================================================================
   HET RELATIEVE PAD WORDT TEGEN DE REPOWORTEL OPGELOST
   ----------------------------------------------------------------------------
   GEMETEN VAL, en zij was stil. `WORTEL` is een relatieve literaal, en dat
   MOET hij blijven: `scripts/sync/codelezer.mjs` leidt de datasets af uit
   padliteralen in de code, en een samengesteld pad verdwijnt uit de
   afhankelijkheidsgraaf. Zie de naad in de kop van dit bestand.

   Maar een relatief pad wordt opgelost tegen de WERKDIRECTORY van het proces,
   en de rapportageketen draait niet altijd vanuit de repowortel. Gemeten op
   1 december 2026:

     cwd = repowortel   lees({soort:'gemeente', identificatie:'GM0014'})  GEVONDEN
     cwd = /tmp         dezelfde aanroep                                  NIET gevonden

   En de melding die daarbij hoort is "er ligt geen vooraf berekend profiel
   voor gemeente GM0014" — een correcte zin over een verkeerde map. De engine
   zou dan stil de duurdere weg nemen (voor Arnhem 8 verzoeken en 89 s) zonder
   dat er iets rood wordt, want géén profiel is een geldige uitkomst.

   `STANDAARDMAP` lost de literaal daarom op tegen de repowortel, afgeleid uit
   de plek van DIT bestand, en is de standaardwaarde van elke functie hier. Een
   pad dat de aanroeper zelf meegeeft blijft ongemoeid — de toetsen en het
   meetharnas geven hun eigen map mee, en relatief is daar relatief aan hun
   eigen werkdirectory.
   ========================================================================== */
const REPOWORTEL = resolve(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..'));

/**
 * De STANDAARDmap, absoluut.
 *
 * ALLEEN DE STANDAARD WORDT OPGELOST, en dat is een correctie op een eerste
 * versie die ELKE relatieve wortel tegen de repowortel oploste. Daarmee werd
 * ook een expliciete keuze van de aanroeper overruled: `padVan(x, { wortel:
 * 'x' })` gaf `<repowortel>/x` in plaats van `x`. Een aanroeper die zelf een
 * pad meegeeft — de toetsen, het meetharnas — bedoelt dat pad, en relatief is
 * dan relatief aan zijn eigen werkdirectory.
 *
 * `WORTEL` blijft de relatieve literaal, want scripts/sync/codelezer.mjs leidt
 * de datasets uit padliteralen af; `datamappen()` vindt hem daar.
 */
export const STANDAARDMAP = join(REPOWORTEL, WORTEL);

/** De naam van het indexbestand binnen de wortel. */
export const INDEXBESTAND = 'index.json';

function schoon(tekst) {
  /* Een identificatie uit de gebiedenlaag is GM0202, WK020216, BU02021682,
     PV25 of een IBIS-RIN. Alles daarbuiten wordt geweigerd in plaats van
     opgeschoond: een pad samenstellen uit onvertrouwde tekst is precies hoe
     een bestand buiten de wortel belandt. */
  return /^[A-Za-z0-9_-]{1,32}$/.test(String(tekst || ''));
}

/** Het pad van één profiel, of de reden dat er geen pad is. */
export function padVan(gebied, { wortel = STANDAARDMAP } = {}) {
  const map = wortel;
  if (!gebied?.soort || !SOORTEN[gebied.soort]) {
    return { ok: false, waarom: `'${gebied?.soort}' is geen bekende gebiedssoort` };
  }
  if (!schoon(gebied.identificatie)) {
    return {
      ok: false,
      waarom:
        `'${gebied?.identificatie}' is geen bruikbare identificatie voor een bestandsnaam; ` +
        'verwacht letters, cijfers, streepje of onderstreep',
    };
  }
  const jaar = gebied.jaargang ? `@${Number(gebied.jaargang)}` : '';
  return { ok: true, pad: join(map, gebied.soort, `${gebied.identificatie}${jaar}.json`) };
}

/**
 * Schrijft een profiel weg. Geeft terug WAT er is gebeurd en niet alleen of
 * het is gelukt — `ongewijzigd` is een uitkomst waar de invalidatielaag op
 * rekent.
 */
export function bewaar(profiel, { wortel = STANDAARDMAP, nu = null } = {}) {
  if (!profiel?.gebied) return { ok: false, waarom: 'dit is geen profiel' };
  /* GEEN LEEG PROFIEL OP SCHIJF. De grens is NIET "geen pandtelling": een
     bedrijventerrein heeft geen pandtelling en wél oppervlakte in hectares met
     de terreinen als noemer, en dat is een bruikbaar profiel. De grens is dat
     er minstens één veld GEVULD is — een bestand met alleen redenen erin leest
     als een meting, en dat is het niet. */
  if (!(profiel.dekking?.velden_gevuld > 0)) {
    return {
      ok: false,
      waarom:
        'dit profiel draagt geen enkel gevuld veld; er staan alleen redenen in. Een bestand op ' +
        'schijf leest als een meting, dus dit wordt niet bewaard.' +
        (profiel.dekking?.zonder_noemer
          ? ' De oorzaak is dat er geen pandtelling is: zonder die noemer heeft geen enkel ' +
            'pandgetal een dekking.'
          : ''),
    };
  }
  const p = padVan(profiel.gebied, { wortel });
  if (!p.ok) return p;

  const hash = inhoudshash({ gebied: profiel.gebied, velden: profiel.velden, zon: profiel.zon?.sporten });
  if (existsSync(p.pad)) {
    try {
      const oud = JSON.parse(readFileSync(p.pad, 'utf8'));
      /* DE DATAVERSIE GAAT OVER DE GEGEVENS, DE PROFIELVERSIE OVER DE VORM, en
         beide moeten kloppen voordat een bestand mag blijven liggen.
                                                                     ·
         GEMETEN WAAROM DIT NODIG IS. De creditregel is aan het profiel
         toegevoegd. De inhoudshash gaat alleen over gebied, velden en
         zonsporten — met reden, want een nieuwe creditregel is geen nieuwe
         meting — en dus meldde `bewaar()` voor alle 181 bestaande profielen
         "ongewijzigd" en bleven zij zonder credit op schijf staan. Een laag die
         van vorm verandert en de oude vorm laat liggen, levert twee soorten
         bestanden op en de lezer weet niet welke hij heeft. */
      if (oud?.dataversie === hash && oud?.profielversie === profiel.profielversie) {
        return { ok: true, pad: p.pad, ongewijzigd: true, dataversie: hash };
      }
      if (oud?.dataversie === hash) {
        return schrijf(p.pad, profiel, hash, nu, {
          herschreven_om_vorm: `profielversie ${oud?.profielversie ?? 'onbekend'} → ${profiel.profielversie}`,
        });
      }
    } catch {
      /* Een onleesbaar bestand wordt overschreven, maar dat wordt gemeld —
         stil overschrijven verbergt een halve schrijfactie van eerder. */
      return schrijf(p.pad, profiel, hash, nu, { was_onleesbaar: true });
    }
  }
  return schrijf(p.pad, profiel, hash, nu, {});
}

/* ATOMAIR SCHRIJVEN: eerst ernaast, dan erover heen renamen.
   ----------------------------------------------------------------------------
   GEMETEN WAAROM. `writeFileSync` is niet atomair. Terwijl de blokbouw liep,
   las de poort `test/opslag-publiek.test.mjs` het bestand van Boxtel en zag
   `profielversie: 1` zonder `credits`; een tweede meting even later gaf
   `profielversie: 2` met beide creditregels. Eén bestand, twee lezingen, twee
   antwoorden.

   DAT IS GEEN TOETSPROBLEEM. De scheduler schrijft deze map terwijl de engine
   hem leest: een rapportage kan dus een half profiel binnenkrijgen, en in het
   slechtste geval parseert dat nog net en levert het een gebiedsblad met
   verkeerde getallen. `rename` binnen dezelfde map is op POSIX atomair, dus een
   lezer ziet óf het oude bestand óf het nieuwe en nooit een mengsel.

   HET TIJDELIJKE BESTAND STAAT IN DEZELFDE MAP, met opzet: over een
   bestandssysteemgrens is `rename` geen rename maar een kopie, en dan is de
   garantie weg. De naam draagt het procesnummer, zodat twee processen elkaars
   halffabricaat niet overschrijven. */
export function schrijfAtomair(pad, tekst) {
  mkdirSync(dirname(pad), { recursive: true });
  const tijdelijk = `${pad}.${process.pid}.tmp`;
  try {
    writeFileSync(tijdelijk, tekst, 'utf8');
    renameSync(tijdelijk, pad);
  } catch (e) {
    /* Een mislukte rename laat het halffabricaat liggen; dat is een bestand
       dat op een profiel lijkt en er geen is. Opruimen, en de fout doorgeven. */
    try { rmSync(tijdelijk, { force: true }); } catch { /* al weg */ }
    throw e;
  }
}

function schrijf(pad, profiel, hash, nu, extra) {
  const uit = { ...profiel, dataversie: hash, bewaard: nu || new Date().toISOString() };
  schrijfAtomair(pad, `${JSON.stringify(uit, null, 1)}\n`);
  return { ok: true, pad, ongewijzigd: false, dataversie: hash, ...extra };
}

/** Leest een profiel, of zegt waarom er geen is. */
export function lees(gebied, { wortel = STANDAARDMAP } = {}) {
  const p = padVan(gebied, { wortel });
  if (!p.ok) return p;
  if (!existsSync(p.pad)) {
    return {
      ok: false,
      pad: p.pad,
      ontbreekt: true,
      waarom:
        `er ligt geen vooraf berekend profiel voor ${gebied.soort} ${gebied.identificatie}. Dat is ` +
        'geen leeg gebied: het is een profiel dat nog niet is gebouwd.',
    };
  }
  try {
    return { ok: true, pad: p.pad, profiel: JSON.parse(readFileSync(p.pad, 'utf8')) };
  } catch (e) {
    return { ok: false, pad: p.pad, waarom: `het profielbestand is niet te lezen: ${e.message}` };
  }
}

/** Bouwt de index uit wat er werkelijk op schijf ligt. */
export function bouwIndex({ wortel = STANDAARDMAP } = {}) {
  const rijen = [];
  const fouten = [];
  if (!existsSync(wortel)) {
    return { ok: false, waarom: `de profielwortel '${wortel}' bestaat niet`, rijen, fouten };
  }
  for (const soort of readdirSync(wortel, { withFileTypes: true })) {
    if (!soort.isDirectory()) continue;
    for (const best of readdirSync(join(wortel, soort.name))) {
      if (!best.endsWith('.json')) continue;
      const pad = join(wortel, soort.name, best);
      try {
        const p = JSON.parse(readFileSync(pad, 'utf8'));
        rijen.push({
          sleutel: p.gebied?.sleutel || null,
          soort: p.gebied?.soort || soort.name,
          identificatie: p.gebied?.identificatie || null,
          naam: p.gebied?.naam || null,
          jaargang: p.gebied?.jaargang ?? null,
          peildatum: p.peildatum || null,
          dataversie: p.dataversie || null,
          velden_gevuld: p.dekking?.velden_gevuld ?? null,
          velden_vervallen: p.dekking?.velden_vervallen ?? null,
          noemer_panden: p.dekking?.noemer_panden ?? null,
          /* HET PAD IS RELATIEF AAN DE PROFIELWORTEL, en dat is geen
             schoonheidskeuze.
                                                                     ·
             GEMETEN: hier stond het volledige pad, en daarmee stond in het
             GETRACKTE `data/gebiedsprofielen/index.json` 180 keer
             `/Users/<naam>/projects/<werkboom>/…`. Twee gevolgen.
             Eén: een andere checkout leest een pad dat daar niet bestaat,
             terwijl het bestand ernaast ligt — de index is dan onbruikbaar op
             elke machine behalve die ene.
             Twee: de mappenstructuur en de gebruikersnaam van de bouwmachine
             reizen mee in de repository, en dus ook in het opleverpakket.
                                                                     ·
             WAT HET NIET IS. Openbaar op internet staat het niet: gemeten in
             `railpack.json` staan `data` en `data/**` in de excludelijst, en
             de poort `scripts/publiek-artefact.mjs` rekent `data/` tot de
             interne set. Die grens wordt daar bewaakt en niet hier. */
          pad: join(soort.name, best),
        });
      } catch (e) {
        fouten.push({ pad: join(soort.name, best), waarom: e.message });
      }
    }
  }
  rijen.sort((a, b) => String(a.sleutel).localeCompare(String(b.sleutel)));
  return { ok: true, aantal: rijen.length, rijen, fouten };
}

/** Schrijft de index weg. Geen index zonder profielen. */
export function bewaarIndex({ wortel = STANDAARDMAP } = {}) {
  const index = bouwIndex({ wortel });
  if (!index.ok) return index;
  if (!index.aantal) {
    return { ok: false, waarom: 'er liggen geen profielen; een lege index zou suggereren dat er niets te vinden is' };
  }
  const pad = join(wortel, INDEXBESTAND);
  schrijfAtomair(pad, `${JSON.stringify({
    _toelichting:
      'Index van de vooraf berekende gebiedsprofielen. Gegenereerd door ' +
      'scripts/rapport/gebiedsprofielen/opslag.mjs — niet met de hand bijwerken.',
    opgebouwd: new Date().toISOString(),
    aantal: index.aantal,
    profielen: index.rijen,
    onleesbaar: index.fouten,
  }, null, 1)}\n`);
  return { ok: true, pad, aantal: index.aantal, fouten: index.fouten };
}
