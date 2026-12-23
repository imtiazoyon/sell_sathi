CREATE TABLE salessathi.shop_members (
  shop_id bigint NOT NULL REFERENCES salessathi.shops(id),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner','staff')),
  PRIMARY KEY(shop_id,user_id)
);
CREATE INDEX shop_members_user_idx ON salessathi.shop_members(user_id,shop_id);
ALTER TABLE salessathi.shop_members ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON salessathi.shop_members FROM PUBLIC, anon, authenticated;
ALTER TABLE salessathi.orders ADD COLUMN request_key uuid;
ALTER TABLE salessathi.orders ADD CONSTRAINT orders_request_unique UNIQUE(shop_id,request_key);

CREATE FUNCTION salessathi.require_member(p_shop bigint)
RETURNS text LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE r text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501'; END IF;
  SELECT role INTO r FROM salessathi.shop_members WHERE shop_id=p_shop AND user_id=auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'Shop access denied' USING ERRCODE='42501'; END IF;
  RETURN r;
END $$;
REVOKE ALL ON FUNCTION salessathi.require_member(bigint) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.ss_shops()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501'; END IF;
  RETURN COALESCE((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',s.id,'name',s.name,'role',m.role) ORDER BY s.id)
    FROM salessathi.shop_members m JOIN salessathi.shops s ON s.id=m.shop_id WHERE m.user_id=auth.uid()),'[]'::jsonb);
END $$;

CREATE FUNCTION public.ss_create_shop(p_name text)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE new_id bigint; u uuid := auth.uid();
BEGIN
  IF u IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501'; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(u::text,0));
  IF EXISTS(SELECT 1 FROM salessathi.shop_members WHERE user_id=u AND role='owner') THEN RAISE EXCEPTION 'One owned shop per account in this pilot' USING ERRCODE='23514'; END IF;
  INSERT INTO salessathi.shops(name) VALUES(pg_catalog.btrim(p_name)) RETURNING id INTO new_id;
  INSERT INTO salessathi.shop_members(shop_id,user_id,role) VALUES(new_id,u,'owner');
  RETURN new_id;
END $$;

CREATE FUNCTION public.ss_dashboard(p_shop bigint)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE r text;
BEGIN
  r := salessathi.require_member(p_shop);
  RETURN pg_catalog.jsonb_build_object(
    'shop_id',p_shop,'role',r,
    'sales_paisa',(SELECT sales_paisa FROM salessathi.shop_sales WHERE shop_id=p_shop),
    'products',COALESCE((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',p.id,'name',p.name,'price_paisa',p.price_paisa,'stock',p.stock,'active',p.active) ORDER BY p.id) FROM salessathi.products p WHERE p.shop_id=p_shop),'[]'::jsonb),
    'orders',COALESCE((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',o.id,'customer_name',o.customer_name,'status',o.status,'paid',o.paid_at IS NOT NULL,'created_at',o.created_at,'items',COALESCE((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('product_id',i.product_id,'product_name',p.name,'qty',i.quantity,'unit_price_paisa',i.unit_price_paisa) ORDER BY i.product_id) FROM salessathi.order_items i JOIN salessathi.products p ON p.shop_id=i.shop_id AND p.id=i.product_id WHERE i.shop_id=o.shop_id AND i.order_id=o.id),'[]'::jsonb)) ORDER BY o.id DESC) FROM (SELECT * FROM salessathi.orders WHERE shop_id=p_shop ORDER BY id DESC LIMIT 500) o),'[]'::jsonb)
  );
END $$;

CREATE FUNCTION public.ss_save_product(p_shop bigint,p_name text,p_price_paisa integer,p_stock integer,p_product bigint DEFAULT NULL)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result bigint;
BEGIN
  IF salessathi.require_member(p_shop)<>'owner' THEN RAISE EXCEPTION 'Owner access required' USING ERRCODE='42501'; END IF;
  IF p_price_paisa IS NULL OR p_stock IS NULL OR p_price_paisa NOT BETWEEN 0 AND 100000000 OR p_stock NOT BETWEEN 0 AND 1000000 THEN RAISE EXCEPTION 'Invalid price or stock' USING ERRCODE='22023'; END IF;
  IF p_product IS NULL THEN
    INSERT INTO salessathi.products(shop_id,name,price_paisa,stock) VALUES(p_shop,pg_catalog.btrim(p_name),p_price_paisa,p_stock) RETURNING id INTO result;
  ELSE
    UPDATE salessathi.products SET name=pg_catalog.btrim(p_name),price_paisa=p_price_paisa,stock=p_stock WHERE shop_id=p_shop AND id=p_product RETURNING id INTO result;
    IF NOT FOUND THEN RAISE EXCEPTION 'Product not found' USING ERRCODE='P0002'; END IF;
  END IF;
  RETURN result;
END $$;

CREATE FUNCTION public.ss_create_order(p_shop bigint,p_customer text,p_items jsonb,p_request_key uuid)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result bigint;
BEGIN
  PERFORM salessathi.require_member(p_shop);
  IF p_request_key IS NULL THEN RAISE EXCEPTION 'Request key required' USING ERRCODE='22023'; END IF;
  PERFORM 1 FROM salessathi.shops WHERE id=p_shop FOR UPDATE;
  SELECT id INTO result FROM salessathi.orders WHERE shop_id=p_shop AND request_key=p_request_key;
  IF FOUND THEN RETURN result; END IF;
  result := salessathi.create_order(p_shop,pg_catalog.btrim(p_customer),p_items);
  UPDATE salessathi.orders SET request_key=p_request_key WHERE shop_id=p_shop AND id=result;
  RETURN result;
END $$;

CREATE FUNCTION public.ss_change_order(p_shop bigint,p_order bigint,p_action text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  PERFORM salessathi.require_member(p_shop);
  RETURN salessathi.change_order(p_shop,p_order,p_action);
END $$;

REVOKE ALL ON FUNCTION public.ss_shops() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.ss_create_shop(text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.ss_dashboard(bigint) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.ss_save_product(bigint,text,integer,integer,bigint) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.ss_create_order(bigint,text,jsonb,uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.ss_change_order(bigint,bigint,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ss_shops(),public.ss_create_shop(text),public.ss_dashboard(bigint),public.ss_save_product(bigint,text,integer,integer,bigint),public.ss_create_order(bigint,text,jsonb,uuid),public.ss_change_order(bigint,bigint,text) TO authenticated;
NOTIFY pgrst, 'reload schema';
