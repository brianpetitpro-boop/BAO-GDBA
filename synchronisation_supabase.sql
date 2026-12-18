/*
 * SYNCHRONISATION EXCEL — fonction appelée par inventory-tools.js
 * La fonction ne peut agir que sur les lignes de l'utilisateur connecté.
 * Toute l'opération se déroule dans une transaction PostgreSQL.
 */
create or replace function public.synchroniser_inventaire_excel(p_pinceaux jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_ajoutes integer := 0;
  v_mis_a_jour integer := 0;
  v_supprimes integer := 0;
  v_doublon text;
begin
  if v_user_id is null then raise exception 'Connexion requise.'; end if;
  if jsonb_typeof(p_pinceaux) <> 'array' or jsonb_array_length(p_pinceaux) = 0 then
    raise exception 'Le fichier est vide ou invalide : aucune suppression effectuée.';
  end if;

  if exists (
    select 1 from jsonb_to_recordset(p_pinceaux) as x(reference_magasin text)
    where nullif(btrim(x.reference_magasin),'') is null
  ) then raise exception 'Chaque fiche doit posséder une référence magasin.'; end if;

  select lower(btrim(x.reference_magasin)) into v_doublon
  from jsonb_to_recordset(p_pinceaux) as x(reference_magasin text)
  group by lower(btrim(x.reference_magasin)) having count(*) > 1 limit 1;
  if v_doublon is not null then raise exception 'Référence en double : %',v_doublon; end if;

  create temporary table import_pinceaux_excel (
    reference_magasin text not null, ref_key text not null unique,
    colonne text, ligne text, taille text, marque text, famille text,
    typologie text, forme_pointe text, fibres_naturelles boolean,
    fibres_synthetiques boolean, code_barres text, commentaire text
  ) on commit drop;

  insert into pg_temp.import_pinceaux_excel
  select btrim(x.reference_magasin),lower(btrim(x.reference_magasin)),
    x.colonne,x.ligne,x.taille,x.marque,x.famille,x.typologie,x.forme_pointe,
    coalesce(x.fibres_naturelles,false),coalesce(x.fibres_synthetiques,false),
    x.code_barres,x.commentaire
  from jsonb_to_recordset(p_pinceaux) as x(
    reference_magasin text,colonne text,ligne text,taille text,marque text,
    famille text,typologie text,forme_pointe text,fibres_naturelles boolean,
    fibres_synthetiques boolean,code_barres text,commentaire text
  );

  if exists (select 1 from pg_temp.import_pinceaux_excel
             where fibres_naturelles and fibres_synthetiques) then
    raise exception 'Une fiche ne peut pas avoir les deux types de fibres.';
  end if;

  select count(*) into v_mis_a_jour
  from public.pinceaux p join pg_temp.import_pinceaux_excel i
    on lower(btrim(p.reference_magasin)) = i.ref_key
  where p.user_id = v_user_id and (
    p.colonne is distinct from i.colonne or p.ligne is distinct from i.ligne or
    p.taille is distinct from i.taille or p.marque is distinct from i.marque or
    p.famille is distinct from i.famille or p.typologie is distinct from i.typologie or
    p.forme_pointe is distinct from i.forme_pointe or
    p.fibres_naturelles is distinct from i.fibres_naturelles or
    p.fibres_synthetiques is distinct from i.fibres_synthetiques or
    p.code_barres is distinct from i.code_barres or p.commentaire is distinct from i.commentaire
  );

  update public.pinceaux p set
    colonne=i.colonne,ligne=i.ligne,taille=i.taille,marque=i.marque,
    famille=i.famille,typologie=i.typologie,forme_pointe=i.forme_pointe,
    fibres_naturelles=i.fibres_naturelles,fibres_synthetiques=i.fibres_synthetiques,
    code_barres=i.code_barres,commentaire=i.commentaire,updated_at=now()
  from pg_temp.import_pinceaux_excel i
  where p.user_id=v_user_id and lower(btrim(p.reference_magasin))=i.ref_key;

  insert into public.pinceaux(
    user_id,reference_magasin,colonne,ligne,taille,marque,famille,typologie,
    forme_pointe,fibres_naturelles,fibres_synthetiques,code_barres,commentaire
  )
  select v_user_id,i.reference_magasin,i.colonne,i.ligne,i.taille,i.marque,i.famille,
    i.typologie,i.forme_pointe,i.fibres_naturelles,i.fibres_synthetiques,i.code_barres,i.commentaire
  from pg_temp.import_pinceaux_excel i
  where not exists(select 1 from public.pinceaux p
    where p.user_id=v_user_id and lower(btrim(p.reference_magasin))=i.ref_key);
  get diagnostics v_ajoutes = row_count;

  delete from public.pinceaux p
  where p.user_id=v_user_id and not exists(
    select 1 from pg_temp.import_pinceaux_excel i
    where i.ref_key=lower(btrim(p.reference_magasin))
  );
  get diagnostics v_supprimes = row_count;

  return jsonb_build_object('ajoutes',v_ajoutes,'mis_a_jour',v_mis_a_jour,'supprimes',v_supprimes);
end;
$$;

revoke all on function public.synchroniser_inventaire_excel(jsonb) from public;
grant execute on function public.synchroniser_inventaire_excel(jsonb) to authenticated;
