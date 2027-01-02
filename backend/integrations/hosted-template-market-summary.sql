-- Narrow Market-side read. A Controller binding is not itself authorization.
-- Reverify the active grant, the actual signed-in Market owner, the exact store,
-- its template and separate business, independently of any client UI.
begin;
set local lock_timeout='3s';
create function public.ss_controller_template_summary_v1(p_store uuid,p_business uuid,p_link uuid,p_workspace uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=ss_platform_market.inbox_verified_user(); r record;
begin
 select s.id,s.slug,s.name,t.template_id into r from ss_platform_market.stores s
 join ss_platform_market.template_provisions t on t.store_id=s.id
 join ss_market_link.grants g on g.id=t.link_id and g.controller_business=s.controller_business_id
 join ss_platform_market.store_memberships m on m.store_id=s.id and m.user_id=u and m.role='owner'
 join commerce_lab.account_admins a on a.user_id=u
 where s.id=p_store and s.controller_business_id=p_business and s.state='published'
 and t.link_id=p_link and t.customer_enabled and g.workspace=p_workspace and g.owner_id=u and g.revoked_at is null and g.expires_at>now()
 and (s.slug,t.template_id) in (('ss-demo-boutique','boutique-edit'),('ss-demo-editorial','editorial-fashion'),('ss-demo-seasonal','seasonal-grocery'),('ss-demo-recipe','recipe-hub'),('ss-demo-dining','premium-dining'),('ss-demo-daily','daily-grocery'),('ss-demo-stylist','personal-stylist'),('ss-demo-artisan','artisan-collection'));
 if not found then raise exception 'Hosted storefront unavailable' using errcode='42501';end if;
 return jsonb_build_object('storeId',r.id,'businessId',p_business,'linkId',p_link,'workspaceId',p_workspace,'slug',r.slug,'templateId',r.template_id,'label',r.name,
 'productCount',(select count(*) from ss_platform_market.products p where p.store_id=r.id and p.status='published'),
 'stockCount',(select coalesce(sum(v.stock::bigint),0) from ss_platform_market.catalog_variants v join ss_platform_market.products p on p.store_id=v.store_id and p.id=v.product_id where v.store_id=r.id and p.status='published'),
 'orderCount',(select count(*) from ss_platform_market.sample_orders o where o.store_id=r.id),
 'pendingCount',(select count(*) from ss_platform_market.sample_orders o where o.store_id=r.id and o.status='pending'));
end $$;
revoke all on function public.ss_controller_template_summary_v1(uuid,uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.ss_controller_template_summary_v1(uuid,uuid,uuid,uuid) to authenticated;
commit;
