DROP POLICY IF EXISTS "signed-in users read securities" ON public.securities;
CREATE POLICY "signed-in users read securities" ON public.securities
  FOR SELECT TO authenticated
  USING ((select auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS "signed-in users read security prices" ON public.security_prices;
CREATE POLICY "signed-in users read security prices" ON public.security_prices
  FOR SELECT TO authenticated
  USING ((select auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS "Signed-in users read commodity prices" ON public.commodity_prices;
CREATE POLICY "Signed-in users read commodity prices" ON public.commodity_prices
  FOR SELECT TO authenticated
  USING ((select auth.uid()) IS NOT NULL);