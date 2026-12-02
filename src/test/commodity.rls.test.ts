// @vitest-environment node
/** Database checks for metal prices, purity and the manual rate RPC. Skipped without the admin key. */
import { readFileSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/integrations/supabase/types";

function envFile(key: string) {
  try {
    const line = readFileSync(".env", "utf8").split("\n").find((l) => l.startsWith(`${key}=`));
    return line?.slice(key.length + 1).replace(/^"|"$/g, "").trim();
  } catch {
    return undefined;
  }
}
const url = process.env["SUPABASE_URL"] ?? envFile("SUPABASE_URL") ?? envFile("VITE_SUPABASE_URL");
const anonKey = process.env["SUPABASE_PUBLISHABLE_KEY"] ?? envFile("SUPABASE_PUBLISHABLE_KEY") ?? envFile("VITE_SUPABASE_PUBLISHABLE_KEY");
const adminKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
const enabled = !!(url && anonKey && adminKey);
type Db = SupabaseClient<Database>;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const stamp = `${Date.now()}${Math.floor(Math.random() * 1e4)}`;
const SYM = "GOLD_INR_G";

describe.skipIf(!enabled)("metal prices and purity (database)", () => {
  let admin: Db, user: Db, anon: Db;
  let userId = "", profileId = "";
  let prior: Database["public"]["Tables"]["commodity_prices"]["Row"] | null = null;
  let today = "";

  beforeAll(async () => {
    admin = createClient<Database>(url!, adminKey!, opts);
    anon = createClient<Database>(url!, anonKey!, opts);
    const email = `cm-${stamp}@example.test`, password = `Cm-${stamp}-pw!`;
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error || !data.user) throw error ?? new Error("no user");
    userId = data.user.id;
    user = createClient<Database>(url!, anonKey!, opts);
    await user.auth.signInWithPassword({ email, password });
    const { data: pid, error: e } = await user.rpc("complete_onboarding", { _full_name: "CM T", _country: "India", _base_currency: "INR" });
    if (e) throw e;
    profileId = pid as string;
    today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
    const { data: p } = await admin.from("commodity_prices").select("*").eq("symbol", SYM).eq("price_date", today).maybeSingle();
    prior = p;
  });

  afterAll(async () => {
    if (!admin) return;
    if (prior) await admin.from("commodity_prices").upsert(prior);
    else await admin.from("commodity_prices").delete().eq("symbol", SYM).eq("price_date", today);
    await admin.from("holdings").delete().eq("user_id", userId);
    await admin.from("profiles").delete().eq("owner_user_id", userId);
    await admin.auth.admin.deleteUser(userId);
  });

  it("signed-in user reads prices but cannot insert or update", async () => {
    const { error } = await user.from("commodity_prices").select("*").limit(1);
    expect(error).toBeNull();
    const ins = await user.from("commodity_prices").insert({ symbol: "SILVER_INR_G", price_date: "2000-01-01", price: 1, currency: "INR", source: "x" });
    expect(ins.error).not.toBeNull();
    const upd = await user.from("commodity_prices").update({ price: 2 }).eq("symbol", SYM).select();
    expect(upd.error !== null || (upd.data ?? []).length === 0).toBe(true);
  });

  const base = () => ({ owner_profile_id: profileId, name: `Metal ${stamp}`, amount: 0, as_of: today });
  it("purity_fineness rejects 0 and 1001", async () => {
    for (const v of [0, 1001]) {
      const { error } = await user.from("holdings").insert({ ...base(), category: "gold", purity_fineness: v });
      expect(error?.code).toBe("23514");
    }
  });
  it("silver holding can be inserted", async () => {
    const { error } = await user.from("holdings").insert({ ...base(), category: "silver", quantity: 100, purity_fineness: 999 });
    expect(error).toBeNull();
  });

  it("set_metal_rate works and validates", async () => {
    const { data, error } = await user.rpc("set_metal_rate", { _symbol: SYM, _price: 7123.5 });
    expect(error).toBeNull();
    expect(data).toMatchObject({ symbol: SYM, price: 7123.5, source: "manual", currency: "INR", price_date: today });
    expect((await user.rpc("set_metal_rate", { _symbol: "PLATINUM_INR_G", _price: 10 })).error).not.toBeNull();
    expect((await user.rpc("set_metal_rate", { _symbol: SYM, _price: 0 })).error).not.toBeNull();
    expect((await anon.rpc("set_metal_rate", { _symbol: SYM, _price: 10 })).error).not.toBeNull();
  });
});
