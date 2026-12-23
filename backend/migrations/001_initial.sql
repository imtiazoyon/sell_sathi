BEGIN;
CREATE SCHEMA salessathi;
SET LOCAL search_path = salessathi, pg_catalog;

CREATE TABLE shops (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 160)
);
CREATE TABLE products (
  shop_id bigint NOT NULL REFERENCES shops(id),
  id bigint GENERATED ALWAYS AS IDENTITY,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 160),
  price_paisa integer NOT NULL CHECK (price_paisa >= 0),
  stock integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
  active boolean NOT NULL DEFAULT true,
  PRIMARY KEY(shop_id,id)
);
CREATE TABLE orders (
  shop_id bigint NOT NULL REFERENCES shops(id),
  id bigint GENERATED ALWAYS AS IDENTITY,
  customer_name text NOT NULL CHECK (length(btrim(customer_name)) BETWEEN 1 AND 160),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','cancelled')),
  paid_at timestamptz CHECK (paid_at IS NULL OR status <> 'pending'),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(shop_id,id)
);
CREATE TABLE order_items (
  shop_id bigint NOT NULL,
  order_id bigint NOT NULL,
  product_id bigint NOT NULL,
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 1000000),
  unit_price_paisa integer NOT NULL CHECK (unit_price_paisa >= 0),
  PRIMARY KEY(shop_id,order_id,product_id),
  FOREIGN KEY(shop_id,order_id) REFERENCES orders(shop_id,id),
  FOREIGN KEY(shop_id,product_id) REFERENCES products(shop_id,id)
);

CREATE FUNCTION create_order(p_shop bigint, p_customer text, p_items jsonb)
RETURNS bigint LANGUAGE plpgsql SET search_path = pg_catalog, salessathi AS $$
DECLARE
  new_order bigint;
  inserted integer;
BEGIN
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'Items must be an array' USING ERRCODE='22023';
  END IF;
  IF jsonb_array_length(p_items) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'An order needs 1 to 100 items' USING ERRCODE='22023';
  END IF;
  INSERT INTO orders(shop_id,customer_name) VALUES(p_shop,p_customer) RETURNING id INTO new_order;
  INSERT INTO order_items(shop_id,order_id,product_id,quantity,unit_price_paisa)
  SELECT p_shop,new_order,p.id,i.quantity,p.price_paisa
  FROM jsonb_to_recordset(p_items) i(product_id bigint, quantity int)
  JOIN products p ON p.shop_id=p_shop AND p.id=i.product_id AND p.active;
  GET DIAGNOSTICS inserted = ROW_COUNT;
  IF inserted <> jsonb_array_length(p_items) THEN
    RAISE EXCEPTION 'Product missing or inactive' USING ERRCODE='22023';
  END IF;
  RETURN new_order;
END $$;

CREATE FUNCTION change_order(p_shop bigint, p_order bigint, p_action text)
RETURNS text LANGUAGE plpgsql SET search_path = pg_catalog, salessathi AS $$
DECLARE
  s text;
  item record;
BEGIN
  SELECT status INTO s FROM orders WHERE shop_id=p_shop AND id=p_order FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found' USING ERRCODE='P0002'; END IF;
  IF p_action = 'confirm' THEN
    IF s='confirmed' THEN RETURN s; END IF;
    IF s<>'pending' THEN RAISE EXCEPTION 'Only pending orders can be confirmed' USING ERRCODE='23514'; END IF;
    IF NOT EXISTS (SELECT 1 FROM order_items WHERE shop_id=p_shop AND order_id=p_order) THEN
      RAISE EXCEPTION 'Order has no items' USING ERRCODE='23514';
    END IF;
    FOR item IN SELECT product_id,quantity FROM order_items WHERE shop_id=p_shop AND order_id=p_order ORDER BY product_id LOOP
      UPDATE products SET stock=stock-item.quantity
        WHERE shop_id=p_shop AND id=item.product_id AND active AND stock>=item.quantity;
      IF NOT FOUND THEN RAISE EXCEPTION 'Insufficient stock or inactive product' USING ERRCODE='23514'; END IF;
    END LOOP;
    UPDATE orders SET status='confirmed' WHERE shop_id=p_shop AND id=p_order;
    RETURN 'confirmed';
  ELSIF p_action = 'cancel' THEN
    IF s='cancelled' THEN RETURN s; END IF;
    IF s='confirmed' THEN
      FOR item IN SELECT product_id,quantity FROM order_items WHERE shop_id=p_shop AND order_id=p_order ORDER BY product_id LOOP
        UPDATE products SET stock=stock+item.quantity WHERE shop_id=p_shop AND id=item.product_id;
      END LOOP;
    END IF;
    UPDATE orders SET status='cancelled' WHERE shop_id=p_shop AND id=p_order;
    RETURN 'cancelled';
  ELSIF p_action = 'record_payment' THEN
    IF s<>'confirmed' THEN RAISE EXCEPTION 'Only confirmed orders can be marked paid' USING ERRCODE='23514'; END IF;
    UPDATE orders SET paid_at=COALESCE(paid_at,now()) WHERE shop_id=p_shop AND id=p_order;
    RETURN s;
  END IF;
  RAISE EXCEPTION 'Unknown order action' USING ERRCODE='22023';
END $$;

CREATE VIEW shop_sales AS
SELECT s.id AS shop_id,
       COALESCE(SUM(i.quantity::bigint * i.unit_price_paisa),0)::numeric AS sales_paisa
FROM shops s
LEFT JOIN orders o ON o.shop_id=s.id AND o.status='confirmed' AND o.paid_at IS NOT NULL
LEFT JOIN order_items i ON i.shop_id=o.shop_id AND i.order_id=o.id
GROUP BY s.id;
COMMIT;
