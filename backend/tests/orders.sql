BEGIN;
SET LOCAL search_path = salessathi, pg_catalog;
DO $$
DECLARE shop bigint; other bigint; p bigint; q bigint; ord bigint; bad bigint;
BEGIN
INSERT INTO shops(name) VALUES ('Stock test') RETURNING id INTO shop;
INSERT INTO shops(name) VALUES ('Other shop') RETURNING id INTO other;
INSERT INTO products(shop_id,name,price_paisa,stock) VALUES(shop,'Sample',50000,3) RETURNING id INTO p;
INSERT INTO products(shop_id,name,price_paisa,stock) VALUES(shop,'Sold out',100,0) RETURNING id INTO q;
ord := create_order(shop,'Test customer',jsonb_build_array(jsonb_build_object('product_id',p,'quantity',2)));
bad := create_order(shop,'Test customer',jsonb_build_array(jsonb_build_object('product_id',p,'quantity',1),jsonb_build_object('product_id',q,'quantity',1)));
BEGIN
  PERFORM change_order(other,ord,'confirm');
  RAISE EXCEPTION 'Cross-shop access';
EXCEPTION WHEN no_data_found THEN NULL;
END;
BEGIN
  PERFORM change_order(shop,bad,'confirm');
  RAISE EXCEPTION 'Insufficient stock accepted';
EXCEPTION WHEN check_violation THEN NULL;
END;
IF (SELECT stock FROM products WHERE shop_id=shop AND id=p) <> 3 THEN RAISE EXCEPTION 'Partial change not rolled back'; END IF;
UPDATE products SET price_paisa=90000 WHERE shop_id=shop AND id=p;
PERFORM change_order(shop,ord,'confirm');
PERFORM change_order(shop,ord,'confirm');
IF (SELECT stock FROM products WHERE shop_id=shop AND id=p) <> 1 THEN RAISE EXCEPTION 'Stock mismatch'; END IF;
IF (SELECT sales_paisa FROM shop_sales WHERE shop_id=shop) <> 0 THEN RAISE EXCEPTION 'Unpaid order counted'; END IF;
PERFORM change_order(shop,ord,'record_payment');
PERFORM change_order(shop,ord,'record_payment');
IF (SELECT sales_paisa FROM shop_sales WHERE shop_id=shop) <> 100000 THEN RAISE EXCEPTION 'Expected BDT 1000'; END IF;
PERFORM change_order(shop,ord,'cancel');
PERFORM change_order(shop,ord,'cancel');
IF (SELECT stock FROM products WHERE shop_id=shop AND id=p) <> 3 THEN RAISE EXCEPTION 'Stock not restored'; END IF;
IF (SELECT sales_paisa FROM shop_sales WHERE shop_id=shop) <> 0 THEN RAISE EXCEPTION 'Cancelled order counted'; END IF;
END $$;
ROLLBACK;
