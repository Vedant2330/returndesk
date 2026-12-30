CREATE TABLE requests (
  id integer GENERATED ALWAYS AS IDENTITY (START WITH 100001) PRIMARY KEY,
  reference text GENERATED ALWAYS AS ('RD-' || id::text) STORED UNIQUE,
  customer_name text NOT NULL CHECK (char_length(btrim(customer_name)) BETWEEN 1 AND 100),
  customer_email text NOT NULL CHECK (char_length(btrim(customer_email)) BETWEEN 3 AND 254),
  order_number text COLLATE "C" NOT NULL CHECK (order_number ~ '^[A-Z0-9][A-Z0-9_-]{0,39}$'),
  sku text COLLATE "C" NOT NULL CHECK (sku ~ '^[A-Z0-9][A-Z0-9_-]{0,47}$'),
  item_name text NOT NULL CHECK (char_length(btrim(item_name)) BETWEEN 1 AND 140),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 9999),
  reason text NOT NULL CHECK (reason IN
    ('damaged','wrong_item','size_issue','not_as_described','changed_mind')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN
    ('open','in_review','approved','rejected','completed')),
  resolution text CHECK (resolution IN ('refund','replacement','store_credit')),
  refund_paise bigint,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  removed_at timestamptz,
  CONSTRAINT decision_shape CHECK (
    CASE WHEN status IN ('approved','completed') THEN
      resolution IS NOT NULL AND
      CASE WHEN resolution = 'refund' THEN
        refund_paise IS NOT NULL AND refund_paise BETWEEN 1 AND 9999999999
      ELSE refund_paise IS NULL END
    ELSE resolution IS NULL AND refund_paise IS NULL END
  ),
  CONSTRAINT valid_removal CHECK (removed_at IS NULL OR status IN ('open','rejected'))
);

CREATE UNIQUE INDEX requests_one_live_item
  ON requests (order_number, sku)
  WHERE status IN ('open','in_review','approved');

CREATE INDEX requests_queue ON requests (created_at DESC, id DESC)
  WHERE removed_at IS NULL;

CREATE TABLE notes (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id integer NOT NULL REFERENCES requests(id) ON DELETE RESTRICT,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX notes_chronology ON notes (request_id, created_at, id);
