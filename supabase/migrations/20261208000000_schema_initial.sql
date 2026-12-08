-- Planning des équipes — schéma initial.
-- Toutes les données sont fictives. Les règles métier ne vivent PAS ici :
-- elles sont dans src/domaine/regles.ts. Cette base stocke, protège et diffuse.

create type public.creneau as enum ('matin', 'apres_midi', 'nuit');
create type public.fonction as enum ('IDE', 'AS', 'ASH');
create type public.origine as enum ('interface', 'generateur', 'mcp');

create table public.services (
  id text primary key,
  nom text not null,
  ordre integer not null,
  -- 1 = lundi … 7 = dimanche
  jours_ouverts integer[] not null
);

-- Pas de ligne = créneau fermé ou fonction non requise.
create table public.effectifs_minimum (
  service_id text not null references public.services (id) on delete cascade,
  creneau public.creneau not null,
  fonction public.fonction not null,
  minimum integer not null check (minimum >= 1),
  primary key (service_id, creneau, fonction)
);

create table public.agents (
  id text primary key,
  prenom text not null,
  nom text not null,
  fonction public.fonction not null,
  service_id text not null references public.services (id) on delete cascade
);

create table public.affectations (
  id uuid primary key default gen_random_uuid(),
  agent_id text not null references public.agents (id) on delete cascade,
  service_id text not null references public.services (id) on delete cascade,
  jour date not null,
  creneau public.creneau not null,
  origine public.origine not null default 'interface',
  explication text,
  cree_le timestamptz not null default now(),
  -- Filet contre deux écritures simultanées, pas une seconde implémentation de la règle
  -- « un poste par jour » : le refus motivé vient toujours du module de règles.
  constraint affectations_un_poste_par_jour unique (agent_id, jour)
);
create index affectations_service_jour on public.affectations (service_id, jour);

create table public.absences (
  id uuid primary key default gen_random_uuid(),
  agent_id text not null references public.agents (id) on delete cascade,
  du date not null,
  au date not null,
  motif text,
  cree_le timestamptz not null default now(),
  constraint absences_periode check (du <= au)
);
create index absences_agent on public.absences (agent_id);

create table public.rapports_generation (
  id uuid primary key default gen_random_uuid(),
  service_id text not null references public.services (id) on delete cascade,
  semaine date not null,
  affectations_creees integer not null,
  non_couverts jsonb not null default '[]'::jsonb,
  cree_le timestamptz not null default now()
);
create index rapports_generation_service_semaine on public.rapports_generation (service_id, semaine, cree_le desc);

-- Journal d'activité affiché à l'écran.
create table public.evenements (
  id uuid primary key default gen_random_uuid(),
  cree_le timestamptz not null default now(),
  origine public.origine not null,
  type text not null,
  message text not null,
  service_id text references public.services (id) on delete cascade,
  jour date,
  creneau public.creneau
);
create index evenements_cree_le on public.evenements (cree_le desc);

-- Sécurité des lignes : lecture publique, aucune écriture hors du serveur.
alter table public.services enable row level security;
alter table public.effectifs_minimum enable row level security;
alter table public.agents enable row level security;
alter table public.affectations enable row level security;
alter table public.absences enable row level security;
alter table public.rapports_generation enable row level security;
alter table public.evenements enable row level security;

create policy "lecture publique" on public.services for select to anon, authenticated using (true);
create policy "lecture publique" on public.effectifs_minimum for select to anon, authenticated using (true);
create policy "lecture publique" on public.agents for select to anon, authenticated using (true);
create policy "lecture publique" on public.affectations for select to anon, authenticated using (true);
create policy "lecture publique" on public.absences for select to anon, authenticated using (true);
create policy "lecture publique" on public.rapports_generation for select to anon, authenticated using (true);
create policy "lecture publique" on public.evenements for select to anon, authenticated using (true);

-- Ceinture et bretelles : même sans RLS, les rôles publics n'auraient que la lecture.
revoke all on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to anon, authenticated;
grant all on all tables in schema public to service_role;

-- Temps réel : l'écran ouvert reçoit chaque changement.
alter publication supabase_realtime add table public.affectations;
alter publication supabase_realtime add table public.absences;
alter publication supabase_realtime add table public.rapports_generation;
alter publication supabase_realtime add table public.evenements;
