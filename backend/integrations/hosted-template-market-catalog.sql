-- Only the linked Market owner may read or edit an exact hosted template.
-- Existing atomic catalog engine supplies row revision and expected-stock checks.
begin;
set local lock_timeout='3s';
create function public.ss_controller_template_catalog_v1(p_store uuid,p_business uuid,p_link uuid,p_workspace uuid,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare scope jsonb; result jsonb; u uuid;
begin
 if p_action not in ('catalog','variant_edit') or p_action is null or jsonb_typeof(p_data) is distinct from 'object' or length(p_data::text)>2000 then raise exception 'Invalid catalog action' using errcode='22023';end if;
 -- Same exact, current scope used by the already deployed summary RPC.
 scope:=public.ss_controller_template_summary_v1(p_store,p_business,p_link,p_workspace);
 if p_action='catalog' then
  if p_data<>'{}'::jsonb then raise exception 'Invalid catalog request' using errcode='22023';end if;
  result:=ss_platform_market.template_account_v2(scope->>'slug',scope->>'templateId','seller_catalog','{}'::jsonb);
  return jsonb_build_object('scope',scope,'products',coalesce((select jsonb_agg(jsonb_build_object('id',p->'id','name',p->'name','category',p->'category','status',p->'status','variants',p->'variants') order by p->>'name',p->>'id') from jsonb_array_elements(result->'products') p),'[]'::jsonb));
 end if;
 if p_data->'confirmed' is distinct from 'true'::jsonb or not(p_data ?& array['confirmed','productId','variantId','revision','expectedStock','priceMinor','stock'])
 or exists(select 1 from jsonb_object_keys(p_data) k where k not in ('confirmed','productId','variantId','revision','expectedStock','priceMinor','stock'))
 or exists(select 1 from jsonb_each(p_data) e(k,v) where k in ('revision','expectedStock','priceMinor','stock') and jsonb_typeof(v)<>'number') then raise exception 'Explicit variant confirmation required' using errcode='22023';end if;
 u:=ss_platform_market.inbox_verified_user();
 -- Hold the exact authorization rows until the atomic canonical change commits.
 perform 1 from ss_market_link.grants g where g.id=p_link and g.owner_id=u and g.controller_business=p_business and g.workspace=p_workspace and g.revoked_at is null and g.expires_at>now() for share;
 if not found then raise exception 'Link revoked' using errcode='42501';end if;
 perform 1 from ss_platform_market.store_memberships m where m.store_id=p_store and m.user_id=u and m.role='owner' for share;
 if not found then raise exception 'Store owner required' using errcode='42501';end if;
 scope:=public.ss_controller_template_summary_v1(p_store,p_business,p_link,p_workspace);
 result:=ss_platform_market.template_account_v2(scope->>'slug',scope->>'templateId','variant_edit',p_data-'confirmed');
 -- Failure here rolls back the same transaction; never report a guessed update.
 scope:=public.ss_controller_template_summary_v1(p_store,p_business,p_link,p_workspace);
 return jsonb_build_object('scope',scope,'revision',result->'revision');
end $$;
revoke all on function public.ss_controller_template_catalog_v1(uuid,uuid,uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.ss_controller_template_catalog_v1(uuid,uuid,uuid,uuid,text,jsonb) to authenticated;
commit;
