/*
 * MIGRATION V2 — à exécuter une seule fois sur le projet Supabase existant.
 * Elle ajoute les colonnes utilisées par la nouvelle version sans supprimer
 * ni réinitialiser les données présentes.
 */
alter table public.pinceaux
  add column if not exists taille text not null default '',
  add column if not exists forme_pointe text not null default '',
  add column if not exists fibres_naturelles boolean not null default false,
  add column if not exists fibres_synthetiques boolean not null default false,
  add column if not exists commentaire text not null default '',
  add column if not exists updated_at timestamptz not null default now();

alter table public.pinceaux
  drop constraint if exists pinceaux_fibres_exclusives;

alter table public.pinceaux
  add constraint pinceaux_fibres_exclusives
  check (not (fibres_naturelles and fibres_synthetiques));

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

-- La fonction SQL d'import est définie dans synchronisation_supabase.sql.
