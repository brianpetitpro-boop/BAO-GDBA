/*
 * BAO GDBA — tables partagées pour Informations et Réunions
 * À exécuter dans Supabase > SQL Editor du projet déjà utilisé par BAO.
 * Les tables pinceaux ne sont ni modifiées ni remplacées.
 */
create extension if not exists pgcrypto;

create table if not exists public.informations (
  id uuid primary key default gen_random_uuid(),
  titre text not null,
  contenu text not null,
  categorie text not null default 'Général',
  priorite text not null default 'normal'
    check (priorite in ('normal','important','urgent')),
  date_debut date,
  date_fin date,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint informations_dates_valides check (date_debut is null or date_fin is null or date_fin >= date_debut)
);

create index if not exists informations_dates_idx
  on public.informations(date_debut, date_fin);

create table if not exists public.reunions (
  id uuid primary key default gen_random_uuid(),
  titre text not null,
  date_reunion date not null,
  heure time,
  ordre_du_jour text not null default '',
  compte_rendu text not null default '',
  actions text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists reunions_date_idx
  on public.reunions(date_reunion desc);

alter table public.informations enable row level security;
alter table public.reunions enable row level security;

-- Tous les utilisateurs authentifiés de BAO voient et gèrent les contenus partagés.
drop policy if exists "BAO utilisateurs lisent les informations" on public.informations;
create policy "BAO utilisateurs lisent les informations" on public.informations
for select to authenticated using (true);
drop policy if exists "BAO utilisateurs ajoutent les informations" on public.informations;
create policy "BAO utilisateurs ajoutent les informations" on public.informations
for insert to authenticated with check (auth.uid() = created_by);
drop policy if exists "BAO utilisateurs modifient les informations" on public.informations;
create policy "BAO utilisateurs modifient les informations" on public.informations
for update to authenticated using (true) with check (true);
drop policy if exists "BAO utilisateurs suppriment les informations" on public.informations;
create policy "BAO utilisateurs suppriment les informations" on public.informations
for delete to authenticated using (true);

drop policy if exists "BAO utilisateurs lisent les reunions" on public.reunions;
create policy "BAO utilisateurs lisent les reunions" on public.reunions
for select to authenticated using (true);
drop policy if exists "BAO utilisateurs ajoutent les reunions" on public.reunions;
create policy "BAO utilisateurs ajoutent les reunions" on public.reunions
for insert to authenticated with check (auth.uid() = created_by);
drop policy if exists "BAO utilisateurs modifient les reunions" on public.reunions;
create policy "BAO utilisateurs modifient les reunions" on public.reunions
for update to authenticated using (true) with check (true);
drop policy if exists "BAO utilisateurs suppriment les reunions" on public.reunions;
create policy "BAO utilisateurs suppriment les reunions" on public.reunions
for delete to authenticated using (true);

grant select, insert, update, delete on public.informations to authenticated;
grant select, insert, update, delete on public.reunions to authenticated;
