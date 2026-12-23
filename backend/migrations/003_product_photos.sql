-- One private JPEG per product, scoped to the product's shop.
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES('salessathi-product-photos','salessathi-product-photos',false,1048576,ARRAY['image/jpeg']);
CREATE FUNCTION salessathi.can_access_product_photo(p_path text,p_owner_only boolean)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT EXISTS (
    SELECT 1 FROM salessathi.shop_members m
    JOIN salessathi.products p ON p.shop_id=m.shop_id
    WHERE m.user_id=auth.uid() AND (NOT p_owner_only OR m.role='owner')
      AND p_path=p.shop_id::text||'/'||p.id::text||'.jpg'
  )
$$;
REVOKE ALL ON FUNCTION salessathi.can_access_product_photo(text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION salessathi.can_access_product_photo(text,boolean) TO authenticated;
CREATE POLICY ss_photo_read ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id='salessathi-product-photos' AND salessathi.can_access_product_photo(name,false));
CREATE POLICY ss_photo_create ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id='salessathi-product-photos' AND salessathi.can_access_product_photo(name,true));
CREATE POLICY ss_photo_replace ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id='salessathi-product-photos' AND salessathi.can_access_product_photo(name,true))
  WITH CHECK (bucket_id='salessathi-product-photos' AND salessathi.can_access_product_photo(name,true));
CREATE POLICY ss_photo_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id='salessathi-product-photos' AND salessathi.can_access_product_photo(name,true));

CREATE OR REPLACE FUNCTION public.ss_dashboard(p_shop bigint)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE r text;
BEGIN
  r := salessathi.require_member(p_shop);
  RETURN pg_catalog.jsonb_build_object(
    'shop_id',p_shop,'role',r,
    'sales_paisa',(SELECT sales_paisa FROM salessathi.shop_sales WHERE shop_id=p_shop),
    'products',COALESCE((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',p.id,'name',p.name,'price_paisa',p.price_paisa,'stock',p.stock,'active',p.active,'photo_path',(SELECT so.name FROM storage.objects so WHERE so.bucket_id='salessathi-product-photos' AND so.name=p.shop_id::text||'/'||p.id::text||'.jpg' LIMIT 1)) ORDER BY p.id) FROM salessathi.products p WHERE p.shop_id=p_shop),'[]'::jsonb),
    'orders',COALESCE((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',o.id,'customer_name',o.customer_name,'status',o.status,'paid',o.paid_at IS NOT NULL,'created_at',o.created_at,'items',COALESCE((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('product_id',i.product_id,'product_name',p.name,'qty',i.quantity,'unit_price_paisa',i.unit_price_paisa) ORDER BY i.product_id) FROM salessathi.order_items i JOIN salessathi.products p ON p.shop_id=i.shop_id AND p.id=i.product_id WHERE i.shop_id=o.shop_id AND i.order_id=o.id),'[]'::jsonb)) ORDER BY o.id DESC) FROM (SELECT * FROM salessathi.orders WHERE shop_id=p_shop ORDER BY id DESC LIMIT 500) o),'[]'::jsonb)
  );
END $$;


NOTIFY pgrst, 'reload schema';
