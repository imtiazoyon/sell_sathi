BEGIN;
INSERT INTO auth.users(id,aud,role) VALUES('6bc4ccfe-1c7d-4b30-8e8e-bc1cfaa83401','authenticated','authenticated'),('6bc4ccfe-1c7d-4b30-8e8e-bc1cfaa83402','authenticated','authenticated');
SET LOCAL ROLE authenticated;
DO $$
DECLARE s bigint;p bigint;o bigint;repeat_o bigint;d jsonb; k uuid := '7c3615b9-b806-4daf-a579-680aea3dfa40';
BEGIN
 PERFORM set_config('request.jwt.claim.sub','6bc4ccfe-1c7d-4b30-8e8e-bc1cfaa83401',true);
 s:=public.ss_create_shop('Synthetic test shop');
 IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(public.ss_shops()) AS x WHERE (x->>'id')::bigint=s) THEN RAISE EXCEPTION 'Owner shop missing'; END IF;
 p:=public.ss_save_product(s,'Test product',50000,3,NULL);
 o:=public.ss_create_order(s,'Sample buyer',jsonb_build_array(jsonb_build_object('product_id',p,'quantity',2)),k);
 repeat_o:=public.ss_create_order(s,'Sample buyer',jsonb_build_array(jsonb_build_object('product_id',p,'quantity',2)),k);
 IF o<>repeat_o THEN RAISE EXCEPTION 'Duplicate order created'; END IF;
 PERFORM public.ss_change_order(s,o,'confirm'); PERFORM public.ss_change_order(s,o,'confirm');
 PERFORM public.ss_change_order(s,o,'record_payment');
 d:=public.ss_dashboard(s);
 IF (d->>'sales_paisa')::numeric<>100000 OR (d->'products'->0->>'stock')::int<>1 THEN RAISE EXCEPTION 'Stock or sales incorrect'; END IF;
 PERFORM set_config('request.jwt.claim.sub','6bc4ccfe-1c7d-4b30-8e8e-bc1cfaa83402',true);
 IF public.ss_shops()<>'[]'::jsonb THEN RAISE EXCEPTION 'Other user can see shop'; END IF;
 BEGIN
  PERFORM public.ss_dashboard(s);
  RAISE EXCEPTION 'Cross-shop access granted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.ss_change_order(s,o,'cancel');
  RAISE EXCEPTION 'Cross-shop mutation granted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub','6bc4ccfe-1c7d-4b30-8e8e-bc1cfaa83401',true);
 PERFORM public.ss_change_order(s,o,'cancel');
 d:=public.ss_dashboard(s);
 IF (d->>'sales_paisa')::numeric<>0 OR (d->'products'->0->>'stock')::int<>3 THEN RAISE EXCEPTION 'Cancellation incorrect'; END IF;
END $$;
RESET ROLE;
ROLLBACK;
SELECT 'authenticated owner and tenant isolation tests passed' AS result;
