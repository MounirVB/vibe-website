/* ============================================================================
   POORT — DE STANDAARDOPSLAG VAN RAPPORTAGES KAN NIET IN GIT BELANDEN
   ----------------------------------------------------------------------------
   `api/rapport/opslag.js` droeg boven zijn `WORTEL` een regel die beweerde dat
   de opslag buiten de repository lag en daarom niet in git kon komen, met
   daaronder `join(HIER, '..', '..', '.rapporten')`.

   De toelichting en de code spraken elkaar tegen. `join(HIER, '..', '..')` is
   vanuit `api/rapport/` de REPOWORTEL, dus de standaard lag ín de repository,
   en `git check-ignore .rapporten` antwoordde met exitcode 1: niet genegeerd.
   Gevonden door een onafhankelijke privacyreview op 3 december 2026.

   WAAROM DIT ERGER IS DAN HET LIJKT. Een rapportage bevat het adres van een
   pand; bij een woonadres is dat een persoonsgegeven. Eén `git add -A` op een
   machine waar de server zonder `RAPPORT_OPSLAG` heeft gedraaid, zet dat in de
   geschiedenis — en in git geldt geen bewaartermijn. Een verwijderde map is
   daar nog steeds te lezen. Dat is in commit 23def60 al één keer gebeurd, via
   een ander pad: 243 bestanden, 48 reisrapporten en een beheersleutel.

   DEZE TOETS MEET HET VANGNET, en niet de belofte. Een `.gitignore`-regel die
   niemand naleest, is hoe de onware toelichting twee opleverrondes heeft
   overleefd. `git check-ignore` is de enige instantie die hier iets te zeggen
   heeft, dus die wordt aangeroepen.

   WAAROM DEZE TOETS IN scripts/test/ STAAT EN NIET BIJ api/test/: hij heeft
   `git` nodig. Het mutatieharnas draait de suite in een wegwerpkopie ZONDER
   `.git`, en drie git-afhankelijke toetsen van `secretaudit` hebben die
   basislijn eerder rood gemaakt. Zulke toetsen staan daarom apart en slaan
   zichzelf over als er geen git is — met een luide melding, zodat
   "overgeslagen" niet als "geslaagd" leest.
   ========================================================================== */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const WORTEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const HEEFT_GIT = existsSync(join(WORTEL, '.git'))
  && spawnSync('git', ['rev-parse', '--is-inside-work-tree'], { cwd: WORTEL, encoding: 'utf8' }).status === 0;

/** @returns {boolean} of git dit pad negeert */
function genegeerd(pad) {
  return spawnSync('git', ['check-ignore', '-q', pad], { cwd: WORTEL }).status === 0;
}

describe('de standaardopslag is voor git onzichtbaar', { skip: HEEFT_GIT ? false : 'geen git-werkboom — NIET GEMETEN' }, () => {
  test('het pad dat opslag.js als standaard kiest, wordt door git genegeerd', async () => {
    const { WORTEL: OPSLAGWORTEL } = await import('../../api/rapport/opslag.js');
    /* Het pad relatief aan de repowortel, want `git check-ignore` wil een pad
       binnen de boom. Ligt de standaard BUITEN de repo — wat op zich de nettere
       oplossing is — dan is er niets te negeren en is de toets voldaan. */
    const rel = relative(WORTEL, OPSLAGWORTEL);
    if (rel.startsWith('..')) return;  // buiten de repo: niets te negeren

    assert.ok(
      genegeerd(join(rel, 'proef', 'rapport.pdf')),
      `de standaardopslag '${rel}' ligt IN de repository en wordt door git NIET genegeerd.\n`
      + 'Een server die zonder RAPPORT_OPSLAG draait, schrijft daar rapportages met een pandadres\n'
      + 'in; bij een woonadres is dat een persoonsgegeven, en een `git add -A` zet het in de\n'
      + 'geschiedenis waar geen bewaartermijn geldt. Zet een regel in .gitignore, of verplaats de\n'
      + 'standaard naar buiten de repowortel.',
    );
  });

  test('de map zelf is ook genegeerd, niet alleen een bestand erin', () => {
    assert.ok(genegeerd('.rapporten/'),
      '.rapporten/ staat niet in .gitignore; een `git add .rapporten` zou dan slagen');
  });

  test('het harnaspad uit commit 23def60 blijft genegeerd', () => {
    /* Dat pad is de WERKELIJKE plek waar het één keer is misgegaan. De regel
       ervoor staat er sindsdien, en deze toets zorgt dat hij blijft staan. */
    assert.ok(genegeerd('uitvoer/browserreizen/opslag/'),
      'de rapportopslag van het browserharnas is niet meer genegeerd; daar is in commit 23def60\n'
      + 'een beheersleutel plus 48 reisrapporten de geschiedenis in gegaan');
  });
});

describe('de toelichting in opslag.js belooft niets wat zij niet waarmaakt', () => {
  /* Deze toets heeft GEEN git nodig: hij leest de bron. Hij staat er omdat de
     oude toelichting ("Buiten de repository") twee rondes heeft overleefd
     zonder dat iets haar tegen de code legde. */
  const bron = readFileSync(join(WORTEL, 'api', 'rapport', 'opslag.js'), 'utf8');

  test('de bron beweert niet dat de standaard buiten de repository ligt', () => {
    const kop = bron.slice(0, bron.indexOf('export const WORTEL'));
    /* GEEN LETTERLIJK CITAAT VAN DE OUDE BEWERING IN DEZE REGEL, en niet in
       opslag.js. De eerste versie van deze toets viel om op de toelichting die
       de bevinding UITLEGDE: die citeerde de onware belofte, en de scan las
       het citaat als de bewering. Dat is in deze repo de achtste keer dat een
       poort zijn eigen uitleg meet. Het patroon staat daarom uit losse delen
       opgebouwd, en opslag.js draagt de oude tekst niet meer letterlijk. */
    const belooftBuiten = new RegExp(['Buiten de', 'repository, zodat ze niet in git komen'].join(' ')).test(kop);
    const ligtBinnen = /join\(HIER, '\.\.', '\.\.', '\.rapporten'\)/.test(bron);
    assert.ok(
      !(belooftBuiten && ligtBinnen),
      'opslag.js belooft weer "Buiten de repository" terwijl de standaard `<repo>/.rapporten` is.\n'
      + 'Die twee kunnen niet beide waar zijn. Maak de belofte waar, of schrijf op wat er werkelijk\n'
      + 'gebeurt — een onware toelichting is hier erger dan geen, want zij stopt het nadenken.',
    );
  });

  test('de bron noemt het vangnet dat de belofte waarmaakt', () => {
    assert.match(bron, /\.gitignore/,
      'de toelichting noemt niet meer waaróm de rapportages niet in git komen. Wie dat niet weet,\n'
      + 'verplaatst de standaard of de .gitignore-regel zonder de ander mee te nemen.');
  });
});
