ALTER TABLE public.holdings ADD COLUMN purity_fineness numeric NULL
  CHECK (purity_fineness IS NULL OR (purity_fineness > 0 AND purity_fineness <= 1000));
ALTER TABLE public.holdings DROP CONSTRAINT holdings_category_check;
ALTER TABLE public.holdings ADD CONSTRAINT holdings_category_check CHECK (category = ANY (ARRAY['mutual_fund','equity','rsu','epfo','ppf','nps','fd','life_policy','real_estate','gold','silver','cash','vehicle','private_equity','receivable']::text[]));

CREATE TABLE public.commodity_prices (
  symbol text NOT NULL,
  price_date date NOT NULL,
  price numeric NOT NULL CHECK (price > 0),
  currency text NOT NULL,
  source text NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (symbol, price_date)
);
REVOKE ALL ON public.commodity_prices FROM anon, authenticated;
GRANT SELECT ON public.commodity_prices TO authenticated;
GRANT ALL ON public.commodity_prices TO service_role;
ALTER TABLE public.commodity_prices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users read commodity prices" ON public.commodity_prices FOR SELECT TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.set_metal_rate(_symbol text, _price numeric)
RETURNS public.commodity_prices LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.commodity_prices;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not signed in' USING ERRCODE = '42501'; END IF;
  IF _symbol IS NULL OR _symbol NOT IN ('GOLD_INR_G','SILVER_INR_G') THEN RAISE EXCEPTION 'unsupported symbol'; END IF;
  IF _price IS NULL OR _price <= 0 THEN RAISE EXCEPTION 'price must be greater than 0'; END IF;
  INSERT INTO public.commodity_prices(symbol, price_date, price, currency, source, fetched_at)
  VALUES (_symbol, (now() AT TIME ZONE 'Asia/Kolkata')::date, _price, 'INR', 'manual', now())
  ON CONFLICT (symbol, price_date) DO UPDATE SET price = EXCLUDED.price, currency = 'INR', source = 'manual', fetched_at = now()
  RETURNING * INTO r;
  RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.set_metal_rate(text, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_metal_rate(text, numeric) TO authenticated, service_role;