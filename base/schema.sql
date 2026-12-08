-- Planning des équipes — schéma de la base (Postgres, hébergé chez Neon).
-- Toutes les données sont fictives. Les règles métier ne vivent PAS ici :
-- elles sont dans src/domaine/regles.ts. Cette base stocke et numérote les écritures.
--
-- Ce fichier peut être rejoué sans risque : `npm run base:schema`.
-- Seul le serveur se connecte à la base ; le navigateur passe par l'API.

do $$ begin create type creneau as enum ('matin', 'apres_midi', 'nuit'); exception when duplicate_object then null; end $$;
do $$ begin create type fonction as enum ('IDE', 'AS', 'ASH'); exception when duplicate_object then null; end $$;
do $$ begin create type origine as enum ('interface', 'generateur', 'mcp'); exception when duplicate_object then null; end $$;

create table if not exists services (
  id text primary key,
  nom text not null,
  ordre integer not null,
  -- 1 = lundi … 7 = dimanche
  jours_ouverts integer[] not null
);

-- Pas de ligne = créneau fermé ou fonction non requise.
create table if not exists effectifs_minimum (
  service_id text not null references services (id) on delete cascade,
  creneau creneau not null,
  fonction fonction not null,
  minimum integer not null check (minimum >= 1),
  primary key (service_id, creneau, fonction)
);

create table if not exists agents (
  id text primary key,
  prenom text not null,
  nom text not null,
  fonction fonction not null,
  service_id text not null references services (id) on delete cascade
);

create table if not exists affectations (
  id uuid primary key default gen_random_uuid(),
  agent_id text not null references agents (id) on delete cascade,
  service_id text not null references services (id) on delete cascade,
  jour date not null,
  creneau creneau not null,
  origine origine not null default 'interface',
  explication text,
  cree_le timestamptz not null default clock_timestamp(),
  -- Filet contre deux écritures simultanées, pas une seconde implémentation de la règle
  -- « un poste par jour » : le refus motivé vient toujours du module de règles.
  constraint affectations_un_poste_par_jour unique (agent_id, jour)
);
create index if not exists affectations_service_jour on affectations (service_id, jour);
create index if not exists affectations_jour on affectations (jour);

create table if not exists absences (
  id uuid primary key default gen_random_uuid(),
  agent_id text not null references agents (id) on delete cascade,
  du date not null,
  au date not null,
  motif text,
  cree_le timestamptz not null default clock_timestamp(),
  constraint absences_periode check (du <= au)
);
create index if not exists absences_agent on absences (agent_id);

create table if not exists rapports_generation (
  id uuid primary key default gen_random_uuid(),
  service_id text not null references services (id) on delete cascade,
  semaine date not null,
  affectations_creees integer not null,
  non_couverts jsonb not null default '[]'::jsonb,
  cree_le timestamptz not null default clock_timestamp()
);
create index if not exists rapports_generation_service_semaine on rapports_generation (service_id, semaine, cree_le desc);

-- Journal d'activité affiché à l'écran.
create table if not exists evenements (
  id uuid primary key default gen_random_uuid(),
  cree_le timestamptz not null default clock_timestamp(),
  origine origine not null,
  type text not null,
  message text not null,
  service_id text references services (id) on delete cascade,
  jour date,
  creneau creneau
);
create index if not exists evenements_cree_le on evenements (cree_le desc);

-- Le numéro de la dernière écriture. Un écran ouvert le surveille : tant qu'il ne bouge pas,
-- il n'a rien à relire. Mis à jour dans la même transaction que l'écriture : il n'est donc
-- visible qu'une fois les données validées.
create table if not exists version_planning (
  unique_ligne boolean primary key default true check (unique_ligne),
  numero bigint not null default 0
);
insert into version_planning default values on conflict do nothing;

create or replace function noter_une_ecriture() returns trigger language plpgsql as $$
begin
  update version_planning set numero = numero + 1;
  return null;
end $$;

create or replace trigger affectations_version after insert or update or delete on affectations
  for each statement execute function noter_une_ecriture();
create or replace trigger absences_version after insert or update or delete on absences
  for each statement execute function noter_une_ecriture();
create or replace trigger rapports_generation_version after insert or update or delete on rapports_generation
  for each statement execute function noter_une_ecriture();
create or replace trigger evenements_version after insert or update or delete on evenements
  for each statement execute function noter_une_ecriture();
