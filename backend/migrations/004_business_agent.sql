-- Business agent: deterministic shop-scoped analytics and opt-in automation.
CREATE TABLE salessathi.agent_rules (
  shop_id bigint PRIMARY KEY REFERENCES salessathi.shops(id),
  enabled boolean NOT NULL DEFAULT false,
  low_stock_threshold integer NOT NULL DEFAULT 5 CHECK(low_stock_threshold BETWEEN 0 AND 1000000)
);
CREATE TABLE salessathi.agent_state (
  shop_id bigint PRIMARY KEY REFERENCES salessathi.shops(id),
  checked_at timestamptz NOT NULL,
  alerts jsonb NOT NULL
);
ALTER TABLE salessathi.agent_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE salessathi.agent_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON salessathi.agent_rules,salessathi.agent_state FROM PUBLIC,anon,authenticated;

CREATE FUNCTION salessathi.agent_metrics(p_shop bigint,p_threshold integer)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
  SELECT pg_catalog.jsonb_build_object(
    'monthly_paid_paisa',COALESCE((SELECT sum(i.quantity::bigint*i.unit_price_paisa)
      FROM salessathi.orders o JOIN salessathi.order_items i ON i.shop_id=o.shop_id AND i.order_id=o.id
      WHERE o.shop_id=p_shop AND o.status='confirmed' AND o.paid_at IS NOT NULL
      AND (o.paid_at AT TIME ZONE 'Asia/Dhaka')>=date_trunc('month',now() AT TIME ZONE 'Asia/Dhaka')),0),
    'monthly_paid_orders',(SELECT count(*) FROM salessathi.orders o WHERE o.shop_id=p_shop AND o.status='confirmed' AND o.paid_at IS NOT NULL AND (o.paid_at AT TIME ZONE 'Asia/Dhaka')>=date_trunc('month',now() AT TIME ZONE 'Asia/Dhaka')),
    'pending_orders',(SELECT count(*) FROM salessathi.orders o WHERE o.shop_id=p_shop AND o.status='pending'),
    'old_pending',(SELECT count(*) FROM salessathi.orders o WHERE o.shop_id=p_shop AND o.status='pending' AND o.created_at<=now()-interval '24 hours'),
    'product_count',(SELECT count(*) FROM salessathi.products p WHERE p.shop_id=p_shop AND p.active),
    'stock_units',COALESCE((SELECT sum(p.stock::bigint) FROM salessathi.products p WHERE p.shop_id=p_shop AND p.active),0),
    'low_stock',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'stock',p.stock) ORDER BY p.stock,p.id)
      FROM salessathi.products p WHERE p.shop_id=p_shop AND p.active AND p.stock<=p_threshold),'[]'::jsonb),
    'demand',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'stock',p.stock,'units_30d',COALESCE(d.recent,0),'history_sufficient',COALESCE(d.first_order<=now()-interval '30 days',false),'suggested_restock',CASE WHEN d.first_order<=now()-interval '30 days' THEN greatest(0,ceil(COALESCE(d.recent,0)*7.0/30)::bigint + 2 - p.stock) ELSE NULL END) ORDER BY p.id)
      FROM salessathi.products p LEFT JOIN LATERAL (SELECT min(o.created_at) AS first_order,sum(i.quantity) FILTER(WHERE o.created_at>=now()-interval '30 days') AS recent
        FROM salessathi.order_items i JOIN salessathi.orders o ON o.shop_id=i.shop_id AND o.id=i.order_id
        WHERE i.shop_id=p.shop_id AND i.product_id=p.id AND o.status='confirmed') d ON true
      WHERE p.shop_id=p_shop AND p.active),'[]'::jsonb)
  )
$$;

CREATE FUNCTION salessathi.agent_run_shop(p_shop bigint,p_threshold integer)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE m jsonb;
BEGIN
  m:=salessathi.agent_metrics(p_shop,p_threshold);
  INSERT INTO salessathi.agent_state(shop_id,checked_at,alerts)
  VALUES(p_shop,now(),jsonb_build_object('low_stock',m->'low_stock','old_pending',m->'old_pending','demand',m->'demand'))
  ON CONFLICT(shop_id) DO UPDATE SET checked_at=excluded.checked_at,alerts=excluded.alerts;
END $$;

CREATE FUNCTION salessathi.agent_run_enabled()
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE r record;
BEGIN
  FOR r IN SELECT shop_id,low_stock_threshold FROM salessathi.agent_rules WHERE enabled LOOP
    PERFORM salessathi.agent_run_shop(r.shop_id,r.low_stock_threshold);
  END LOOP;
END $$;

CREATE FUNCTION public.ss_agent_snapshot(p_shop bigint)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE role_name text; e boolean; t integer; saved jsonb;
BEGIN
  role_name:=salessathi.require_member(p_shop);
  SELECT enabled,low_stock_threshold INTO e,t FROM salessathi.agent_rules WHERE shop_id=p_shop;
  SELECT jsonb_build_object('checked_at',checked_at,'alerts',alerts) INTO saved FROM salessathi.agent_state WHERE shop_id=p_shop;
  RETURN jsonb_build_object('role',role_name,'enabled',COALESCE(e,false),'threshold',COALESCE(t,5),
    'metrics',salessathi.agent_metrics(p_shop,COALESCE(t,5)),'last_run',saved);
END $$;

CREATE FUNCTION public.ss_agent_set_rules(p_shop bigint,p_enabled boolean,p_threshold integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF salessathi.require_member(p_shop)<>'owner' THEN RAISE EXCEPTION 'Owner access required' USING ERRCODE='42501'; END IF;
  IF p_enabled IS NULL OR p_threshold IS NULL OR p_threshold NOT BETWEEN 0 AND 1000000 THEN RAISE EXCEPTION 'Invalid rule' USING ERRCODE='22023'; END IF;
  INSERT INTO salessathi.agent_rules(shop_id,enabled,low_stock_threshold) VALUES(p_shop,p_enabled,p_threshold)
  ON CONFLICT(shop_id) DO UPDATE SET enabled=excluded.enabled,low_stock_threshold=excluded.low_stock_threshold;
  IF p_enabled THEN PERFORM salessathi.agent_run_shop(p_shop,p_threshold); END IF;
  RETURN public.ss_agent_snapshot(p_shop);
END $$;

CREATE FUNCTION public.ss_agent_run(p_shop bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t integer;
BEGIN
  IF salessathi.require_member(p_shop)<>'owner' THEN RAISE EXCEPTION 'Owner access required' USING ERRCODE='42501'; END IF;
  SELECT low_stock_threshold INTO t FROM salessathi.agent_rules WHERE shop_id=p_shop;
  PERFORM salessathi.agent_run_shop(p_shop,COALESCE(t,5));
  RETURN public.ss_agent_snapshot(p_shop);
END $$;
REVOKE ALL ON FUNCTION salessathi.agent_metrics(bigint,integer),salessathi.agent_run_shop(bigint,integer),salessathi.agent_run_enabled() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.ss_agent_snapshot(bigint),public.ss_agent_set_rules(bigint,boolean,integer),public.ss_agent_run(bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ss_agent_snapshot(bigint),public.ss_agent_set_rules(bigint,boolean,integer),public.ss_agent_run(bigint) TO authenticated;
NOTIFY pgrst, 'reload schema';
