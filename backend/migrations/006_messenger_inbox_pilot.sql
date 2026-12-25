-- Owned-page receive-only pilot. No mappings are activated by this migration.
BEGIN;
CREATE TABLE salessathi.messenger_connections (
  page_id text PRIMARY KEY CHECK (page_id ~ '^[0-9]{1,32}$'),
  shop_id bigint NOT NULL REFERENCES salessathi.shops(id),
  enabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(page_id,shop_id)
);
CREATE INDEX messenger_connections_shop_idx ON salessathi.messenger_connections(shop_id);
CREATE TABLE salessathi.messenger_messages (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  page_id text NOT NULL,
  shop_id bigint NOT NULL,
  message_id text NOT NULL CHECK (length(message_id) BETWEEN 1 AND 512),
  sender_id text NOT NULL CHECK (sender_id ~ '^[0-9]{1,32}$'),
  message_text text NOT NULL CHECK (length(message_text) BETWEEN 1 AND 20000),
  sent_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(page_id,message_id),
  FOREIGN KEY(page_id,shop_id) REFERENCES salessathi.messenger_connections(page_id,shop_id)
);
CREATE INDEX messenger_messages_thread_idx ON salessathi.messenger_messages(page_id,sender_id,sent_at DESC,id DESC);
ALTER TABLE salessathi.messenger_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE salessathi.messenger_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON salessathi.messenger_connections,salessathi.messenger_messages FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.ss_messenger_ingest(p_events jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE inserted integer;
BEGIN
  IF p_events IS NULL OR pg_catalog.jsonb_typeof(p_events) <> 'array' THEN
    RAISE EXCEPTION 'Invalid events' USING ERRCODE='22023';
  END IF;
  IF pg_catalog.jsonb_array_length(p_events) > 250 THEN
    RAISE EXCEPTION 'Too many events' USING ERRCODE='22023';
  END IF;
  INSERT INTO salessathi.messenger_messages(page_id,shop_id,message_id,sender_id,message_text,sent_at)
  SELECT e.page_id,c.shop_id,e.message_id,e.sender_id,e.message_text,pg_catalog.to_timestamp(e.sent_ms::double precision/1000)
  FROM pg_catalog.jsonb_to_recordset(p_events) AS e(page_id text,message_id text,sender_id text,message_text text,sent_ms bigint)
  JOIN salessathi.messenger_connections c ON c.page_id=e.page_id AND c.enabled
  WHERE e.sender_id<>e.page_id
    AND e.sent_ms BETWEEN 0 AND 4102444800000
  ON CONFLICT (page_id,message_id) DO NOTHING;
  GET DIAGNOSTICS inserted = ROW_COUNT;
  RETURN inserted;
END $$;
REVOKE ALL ON FUNCTION public.ss_messenger_ingest(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ss_messenger_ingest(jsonb) TO service_role;
-- Read only. Never include credentials or data from another shop. Return bounded history.
CREATE FUNCTION public.ss_messenger_status(p_shop bigint)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
  PERFORM salessathi.require_member(p_shop);
  RETURN COALESCE((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('page_id',page_id,'enabled',enabled) ORDER BY page_id)
    FROM salessathi.messenger_connections WHERE shop_id=p_shop),'[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.ss_messenger_status(bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ss_messenger_status(bigint) TO authenticated;

CREATE FUNCTION public.ss_messenger_threads(p_shop bigint)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
  PERFORM salessathi.require_member(p_shop);
  RETURN COALESCE((SELECT pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) ORDER BY t.sent_at DESC,t.id DESC)
    FROM (
      SELECT * FROM (
        SELECT DISTINCT ON (m.page_id,m.sender_id) m.id,m.page_id,m.sender_id,m.message_text,m.sent_at
        FROM salessathi.messenger_messages m
        JOIN salessathi.messenger_connections c ON c.page_id=m.page_id
        WHERE c.shop_id=p_shop AND m.shop_id=p_shop AND c.enabled
        ORDER BY m.page_id,m.sender_id,m.sent_at DESC,m.id DESC
      ) last_messages ORDER BY sent_at DESC,id DESC LIMIT 100
    ) t),'[]'::jsonb);
END $$;
CREATE FUNCTION public.ss_messenger_history(p_shop bigint,p_page text,p_sender text,p_before_id bigint DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
  PERFORM salessathi.require_member(p_shop);
  IF NOT EXISTS(SELECT 1 FROM salessathi.messenger_connections c WHERE c.shop_id=p_shop AND c.page_id=p_page AND c.enabled) THEN
    RAISE EXCEPTION 'Page access denied' USING ERRCODE='42501';
  END IF;
  RETURN COALESCE((SELECT pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t) ORDER BY t.id DESC) FROM (
    SELECT id,message_text,sent_at FROM salessathi.messenger_messages
    WHERE shop_id=p_shop AND page_id=p_page AND sender_id=p_sender AND (p_before_id IS NULL OR id<p_before_id)
    ORDER BY id DESC LIMIT 100
  ) t),'[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.ss_messenger_threads(bigint),public.ss_messenger_history(bigint,text,text,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ss_messenger_threads(bigint),public.ss_messenger_history(bigint,text,text,bigint) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
