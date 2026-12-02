DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
    EXECUTE format('REVOKE TRUNCATE, TRIGGER, REFERENCES, MAINTAIN ON public.%I FROM authenticated', t);
    IF t <> 'user_settings' THEN
      EXECUTE format('REVOKE ALL ON public.%I FROM authenticated', t);
    END IF;
  END LOOP;
END $$;

REVOKE ALL ON FUNCTION public.normalize_company_name(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.check_repayment_parent() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.normalize_company_name(text) TO authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.equity_holdings, public.holdings, public.loans, public.loan_events, public.policies,
  public.rsu_grants, public.rsu_vests, public.receivable_repayments, public.sip_installments
TO authenticated;

GRANT SELECT, DELETE ON public.notifications TO authenticated;
GRANT UPDATE (read_at) ON public.notifications TO authenticated;

GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (hide_everything, display_name, country, base_currency) ON public.profiles TO authenticated;

GRANT SELECT ON public.households TO authenticated;
GRANT UPDATE (name, display_currency) ON public.households TO authenticated;

GRANT SELECT ON public.securities, public.security_prices, public.commodity_prices, public.cas_imports,
  public.cas_ai_calls, public.household_members, public.join_requests, public.mf_transactions, public.members
TO authenticated;