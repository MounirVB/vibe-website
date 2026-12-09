-- ============================================================
-- 0061 — gecontroleerde autonome uitgifte: beleid v2
-- ------------------------------------------------------------
-- WAAROM DEZE MIGRATIE BESTAAT.
--
-- De directie heeft op 9 december 2026 expliciet toestemming gegeven om
-- het propose-only-beleid om te zetten naar gecontroleerde autonome
-- publicatie, en heeft daarbij één voorwaarde hard gesteld: "Alle
-- bestaande kwaliteitscriteria, bronrechten, beveiligingscontroles en
-- productiepoorten blijven verplicht."
--
-- Die voorwaarde bepaalt de VORM van deze migratie. Er gaat geen enkele
-- drempel omlaag. Wat er verandert, zijn uitsluitend de twee
-- schakelaars en de lijst met toegestane soorten — want zonder die
-- lijst is een schakelaar zinloos (zie hieronder).
--
-- ------------------------------------------------------------
-- WAT ER NIET VERANDERT, EN DAT IS HET MEESTE
--
--   auto_max_risico           blijft 'laag'   (NIET 'midden', NIET 'hoog')
--   auto_min_bronnen          blijft 2
--   auto_min_bewijskwaliteit  blijft 4
--   linkedin_machtiging       blijft false
--   nieuwsbrief_machtiging    blijft false
--
-- De externe kanalen blijven dicht omdat de opdracht over PUBLICATIE op
-- vibeenergy.nl gaat en niet over distributie naar derden. Een
-- machtiging die niemand heeft gevraagd, geef je niet mee.
--
-- Hoog risico blijft op vier niveaus dicht: de CHECK uit 0004
-- (publicatiebeleid_hoog_risico_nooit_automatisch), de blokkade
-- hoog_risico_vereist_mens op de versie zelf, voorwaarde 2 in
-- inhoud/autopublicatie.ts, en het feit dat auto_max_risico hier op
-- 'laag' blijft staan.
--
-- ------------------------------------------------------------
-- WAAROM auto_toegestane_soorten ERBIJ MOET, EN WAAROM MAAR ÉÉN SOORT
--
-- autopublicatie.ts zegt het zelf: "Lijst met toegestane soorten leeg:
-- weigeren (en dat is de STANDAARDtoestand)". Een lege lijst is geen
-- jokerteken. Beide schakelaars aanzetten zonder de lijst te vullen
-- levert dus een keten op die er operationeel UITZIET en structureel
-- niets doet — precies het soort schijnwerking dat deze migratie moet
-- voorkomen.
--
-- Van de vier geldige soorten (0004: nieuw_artikel, pagina_update,
-- regio_patch, kennis_update) komt hier alleen nieuw_artikel in de
-- lijst, en dat is dezelfde afweging die 0058 maakte toen het de ene
-- schakelaar in twee knipte:
--
--   nieuw_artikel  voegt een NIEUWE url onder /nieuws/ toe. Terugnemen
--                  betekent een pagina intrekken die niemand nog had.
--   pagina_update  herschrijft een BESTAANDE, live pagina — waaronder
--                  commercieel geladen /kennis/-pagina's. Tussen de
--                  publicatie en de terugdraai staat de oude tekst niet
--                  meer op de site. Dat is een ander gewicht en dus een
--                  eigen besluit, niet een bijwerking van dit besluit.
--
-- regio_patch en kennis_update blijven er om dezelfde reden uit: zij
-- raken bestaande pagina's. Wie die soorten erbij wil, zet een volgende
-- beleidsversie neer met de reden erbij.
--
-- ------------------------------------------------------------
-- WAT DEZE MIGRATIE VANDAAG OPLEVERT: GEMETEN, EN HET IS NUL
--
-- Gemeten op 9 december 2026 in productie staan er acht rijen in
-- intel.inhoud_versies, alle acht op status 'ter_review', en GEEN ENKELE
-- daarvan is kandidaat voor de automatische ronde. De ronde selecteert
-- op `poorten_geslaagd and cardinality(blokkades) = 0`, en:
--
--   3 van 8  risicoklasse 'hoog'  -> blokkade hoog_risico_vereist_mens
--   5 van 8  blokkade kernclaim_heeft_bewijs: "geen enkele uitspraak is
--            als kernclaim gebonden; dan is er niets te onderbouwen"
--            (alle vijf op /kennis/transportvermogen-versus-aansluitwaarde)
--   8 van 8  poorten_geslaagd = false
--
-- Deze migratie publiceert dus niets en kan vandaag niets publiceren.
-- Zij verandert de REDEN van de weigering, niet de uitkomst: waar de
-- keten nu stopt op 'beleid_uit' voordat er één artikel is bekeken,
-- stopt zij daarna per artikel op de inhoudelijke grond die er
-- werkelijk is. Een nieuwskanaal dat stilstaat moet zichtbaar
-- stilstaan, en vanaf hier staat in het taaklog WAAROM.
--
-- Dat is het hele punt. De schakelaar aanzetten is niet hetzelfde als
-- de kwaliteitseis verlagen, en de acht rijen in de wachtrij bewijzen
-- dat het onderscheid echt is.
--
-- ------------------------------------------------------------
-- WAAROM EEN NIEUWE RIJ EN GEEN UPDATE
--
-- publicatiebeleid draagt `versie`, `actief` en `vastgesteld_op`, en
-- autopublicatie.ts leest `where actief order by vastgesteld_op desc
-- limit 1`. Het beleid is dus met opzet versioneerd: een besluit hoort
-- naast zijn voorganger te staan, niet eroverheen. v1-propose-only
-- blijft bewaard en gaat op actief = false, zodat later na te lezen is
-- wat er gold en wanneer het is veranderd.
--
-- vastgesteld_door blijft null, net als bij v1. De tabel verwijst naar
-- intel.gebruikers en de directie heeft daar geen rij; een verzonnen
-- gebruiker-id zou het besluit aan de verkeerde naam hangen. De
-- herkomst staat hier, in de migratie die het besluit uitvoert.
-- ============================================================

-- ------------------------------------------------------------
-- EERST: WAAROM DIT ÉÉN BLOK IS, EN WAAROM HET KAN OVERSLAAN
-- ------------------------------------------------------------
-- GEMETEN: test/harnas.ts bouwt een verse database en draait daarop
-- ALLEEN `migreer` — het roept zaai() niet aan. Elke test die beleid
-- nodig heeft, zet zijn eigen rij neer. Op zo'n verse database staan er
-- op dit punt dus NUL beleidsrijen, en bestaat intel.organisaties id 1
-- nog niet.
--
-- Een migratie die daar hard op faalt, breekt niet productie maar
-- iedere testdatabase — en een migratie die daar blindelings INSERT,
-- botst op de foreign key naar organisaties. Daarom slaat dit blok
-- zichzelf over wanneer er geen v1-propose-only te vinden is. Dat is
-- geen versoepeling: er is dan domweg geen productiebeleid om te
-- converteren, en de tests houden de fail-closed STANDAARD die zij
-- horen te toetsen.
--
-- Fail-closed blijft gelden voor het geval dat er WEL beleid staat maar
-- in een andere stand dan gemeten: dan is er buiten deze weg om aan het
-- beleid gesleuteld en moet een mens kijken.
--
-- Alles staat in één do-blok zodat het overslaan ook de INSERT en de
-- narekening overslaat. migraties.ts wikkelt elke migratie in één
-- transactie (regel 173-181), dus een exception hieronder laat niets
-- halfs achter.
do $$
declare
  bestaat  boolean;
  n        integer;
  v        text;
  r        record;
begin
  select exists (
    select 1 from intel.publicatiebeleid
     where versie = 'v1-propose-only' and organisatie_id = 1
  ) into bestaat;

  if not bestaat then
    raise notice
      '0061 slaat over: geen v1-propose-only voor organisatie 1. Dit is een database zonder gezaaid productiebeleid (zie test/harnas.ts); er is niets te converteren.';
    return;
  end if;

  -- 1. De stand moet zijn wat er is gemeten.
  select count(*) into n from intel.publicatiebeleid where actief;
  if n <> 1 then
    raise exception
      '0061 verwacht precies 1 actieve beleidsrij, gemeten: %. Niet automatisch verder.', n;
  end if;

  select versie into v from intel.publicatiebeleid where actief;
  if v <> 'v1-propose-only' then
    raise exception
      '0061 verwacht dat het actieve beleid v1-propose-only is, gemeten: %. Niet automatisch verder.', v;
  end if;

  -- 2. v1 gaat uit, maar blijft staan.
  --    NIET verwijderen: zaai() doet `on conflict (organisatie_id,
  --    versie) do nothing`, dus zolang deze rij BESTAAT kan een latere
  --    zaai hem niet opnieuw actief inserten. Weggooien zou die deur
  --    juist openzetten.
  update intel.publicatiebeleid
     set actief = false
   where versie = 'v1-propose-only'
     and organisatie_id = 1;

  -- 3. v2 komt erbij.
  insert into intel.publicatiebeleid (
    organisatie_id,
    versie,
    auto_publiceren_aan,
    auto_uitgifte_aan,
    auto_max_risico,
    auto_toegestane_soorten,
    auto_min_bronnen,
    auto_min_bewijskwaliteit,
    linkedin_machtiging,
    nieuwsbrief_machtiging,
    actief
  ) values (
    1,
    'v2-gecontroleerde-autonome-uitgifte',
    true,
    true,
    'laag',
    '{nieuw_artikel}',
    2,
    4,
    false,
    false,
    true
  )
  on conflict (organisatie_id, versie) do nothing;

  -- 4. Narekenen in dezelfde transactie.
  select * into r from intel.publicatiebeleid
   where actief and organisatie_id = 1
   order by vastgesteld_op desc
   limit 1;

  if r.versie <> 'v2-gecontroleerde-autonome-uitgifte' then
    raise exception '0061 heeft v2 niet actief gekregen; actief is nu %', r.versie;
  end if;
  if not r.auto_publiceren_aan or not r.auto_uitgifte_aan then
    raise exception '0061 heeft de schakelaars niet aan gekregen';
  end if;
  if r.auto_max_risico <> 'laag' then
    raise exception '0061 heeft het risicoplafond veranderd naar %, en dat mag niet', r.auto_max_risico;
  end if;
  if r.auto_min_bronnen <> 2 or r.auto_min_bewijskwaliteit <> 4 then
    raise exception '0061 heeft een drempel verlaagd: bronnen=%, bewijskwaliteit=%',
      r.auto_min_bronnen, r.auto_min_bewijskwaliteit;
  end if;
  if cardinality(r.auto_toegestane_soorten) <> 1
     or not ('nieuw_artikel' = any(r.auto_toegestane_soorten)) then
    raise exception '0061 verwacht precies {nieuw_artikel}, gemeten: %', r.auto_toegestane_soorten;
  end if;
  if (select count(*) from intel.publicatiebeleid where actief) <> 1 then
    raise exception '0061 laat meer dan één actieve beleidsrij achter';
  end if;
end $$;

-- De tabelbeschrijving stond sinds 0004 op "Productie start in
-- propose-only". Dat is vanaf nu onwaar voor productie, en een comment
-- die liegt is erger dan geen comment. Deze regel staat buiten het blok
-- omdat hij op elke database waar is, ook op een verse.
comment on table intel.publicatiebeleid is
  'Productie stond tot 0061 in propose-only. Sinds beleid v2 mag het platform zelf een laagrisico nieuw_artikel goedkeuren en uitgeven; hoog risico blijft op vier niveaus dicht en de drempels (2 bronnen, bewijskwaliteit 4) zijn onveranderd. Een verse database krijgt nog steeds de fail-closed standaard: 0061 slaat over als er geen gezaaid beleid is.';
