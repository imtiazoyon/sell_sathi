-- Owner-only, read-only bridge from the existing Controller shop to its reviewed
-- hosted template stores. No legacy schema grants or existing rows are changed.
begin;
set local lock_timeout='3s';
create function public.ss_controller_template_connections_v1(p_shop text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid(); sid uuid; shop bigint;
begin
 if p_shop is null or p_shop !~ '^[1-9][0-9]{0,17}$' then raise exception 'Invalid shop' using errcode='22023'; end if;
 shop:=p_shop::bigint;
 begin sid:=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id')::uuid; exception when invalid_text_representation then raise exception 'Verified session required' using errcode='42501';end;
 if u is null or sid is null or not exists(select 1 from auth.sessions s join auth.users a on a.id=s.user_id where s.id=sid and s.user_id=u and (s.not_after is null or s.not_after>now()) and a.email_confirmed_at is not null and a.is_anonymous is not true and (a.banned_until is null or a.banned_until<=now())) or not exists(select 1 from salessathi.shop_members m where m.shop_id=shop and m.user_id=u and m.role='owner') then raise exception 'Verified Controller owner required' using errcode='42501';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('storeId',d.id,'businessId',d.business_id,'linkId',l.id,'workspaceId',l.market_workspace,'slug',d.domain_label,'templateId',d.template_id,'label',c.name) order by d.domain_label)
 from ss_platform_controller.legacy_shop_links old
 join ss_platform_controller.memberships m on m.business_id=old.business_id and m.user_id=u and m.role='owner'
 join ss_platform_controller.market_links l on l.business_id=old.business_id and l.linked_by=u
 join ss_platform_controller.website_drafts d on d.business_id=old.business_id
 join ss_platform_controller.website_connections c on c.id=d.id and c.business_id=d.business_id
 where old.legacy_shop_id=shop and old.linked_by=u and c.mode='hosted' and c.state in ('draft','ready')
 and (d.domain_label,d.template_id) in (('ss-demo-boutique','boutique-edit'),('ss-demo-editorial','editorial-fashion'),('ss-demo-seasonal','seasonal-grocery'),('ss-demo-recipe','recipe-hub'),('ss-demo-dining','premium-dining'),('ss-demo-daily','daily-grocery'),('ss-demo-stylist','personal-stylist'),('ss-demo-artisan','artisan-collection'))
 ),'[]'::jsonb);
end $$;
revoke all on function public.ss_controller_template_connections_v1(text) from public,anon,authenticated,service_role;
grant execute on function public.ss_controller_template_connections_v1(text) to authenticated;
commit;
