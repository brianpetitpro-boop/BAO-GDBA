/*
 * SCHEMA SUPABASE — Pinceau Finder
 * --------------------------------
 * Script de référence pour une nouvelle base.
 * Pour une base déjà utilisée, appliquer plutôt migration_v2.sql afin de
 * conserver toutes les fiches existantes.
 */
create extension if not exists pgcrypto;

create table if not exists public.pinceaux (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  colonne text not null,
  ligne text not null,
  taille text not null default '',
  marque text not null default '',
  famille text not null default '',
  typologie text not null default 'Huile / Acrylique',
  forme_pointe text not null default '',
  fibres_naturelles boolean not null default false,
  fibres_synthetiques boolean not null default false,
  code_barres text not null default '',
  reference_magasin text not null default '',
  commentaire text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pinceaux_fibres_exclusives check (not (fibres_naturelles and fibres_synthetiques))
);

create index if not exists pinceaux_user_id_idx on public.pinceaux(user_id);
create index if not exists pinceaux_barcode_idx on public.pinceaux(user_id,code_barres);
create index if not exists pinceaux_reference_idx on public.pinceaux(user_id,reference_magasin);

alter table public.pinceaux enable row level security;

drop policy if exists "Chaque utilisateur lit ses pinceaux" on public.pinceaux;
create policy "Chaque utilisateur lit ses pinceaux" on public.pinceaux
for select to authenticated using (auth.uid() = user_id);

drop policy if exists "Chaque utilisateur ajoute ses pinceaux" on public.pinceaux;
create policy "Chaque utilisateur ajoute ses pinceaux" on public.pinceaux
for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "Chaque utilisateur modifie ses pinceaux" on public.pinceaux;
create policy "Chaque utilisateur modifie ses pinceaux" on public.pinceaux
for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Chaque utilisateur supprime ses pinceaux" on public.pinceaux;
create policy "Chaque utilisateur supprime ses pinceaux" on public.pinceaux
for delete to authenticated using (auth.uid() = user_id);

-- Pour un usage privé, désactiver les inscriptions publiques dans Supabase Auth.
