// @vitest-environment node
/** Table-access checks: signed-out visitors read nothing, signed-in users can't write shared reference data. */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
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
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const stamp = `${Date.now()}${Math.floor(Math.random() * 1e4)}`;

describe.skipIf(!enabled)("table grants (database)", () => {
  const admin = enabled ? createClient<Database>(url!, adminKey!, opts) : null!;
  const user = enabled ? createClient<Database>(url!, anonKey!, opts) : null!;
  let userId = "";
  beforeAll(async () => {
    const email = `gr-${stamp}@example.test`, password = `Gr-${stamp}-pw!`;
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error || !data.user) throw error ?? new Error("no user");
    userId = data.user.id;
    await user.auth.signInWithPassword({ email, password });
  });
  afterAll(async () => {
    if (userId) await admin.auth.admin.deleteUser(userId);
  });

  it("a signed-out visitor cannot select from holdings", async () => {
    const anon = createClient<Database>(url!, anonKey!, opts);
    const { error } = await anon.from("holdings").select("id").limit(1);
    expect(error?.code).toBe("42501");
  });

  it("shared market reference lists require sign-in and remain readable after sign-in", async () => {
    const anon = createClient<Database>(url ?? "", anonKey ?? "", opts);
    expect((await anon.from("securities").select("id").limit(1)).error?.code).toBe("42501");
    expect((await anon.from("security_prices").select("security_id").limit(1)).error?.code).toBe("42501");
    expect((await anon.from("commodity_prices").select("symbol").limit(1)).error?.code).toBe("42501");

    expect((await user.from("securities").select("id").limit(1)).error).toBeNull();
    expect((await user.from("security_prices").select("security_id").limit(1)).error).toBeNull();
    expect((await user.from("commodity_prices").select("symbol").limit(1)).error).toBeNull();
  });

  it("a signed-in user can read but not write or truncate securities", async () => {
    expect((await user.from("securities").select("id").limit(1)).error).toBeNull();
    const ins = await user.from("securities").insert({ symbol: `GR${stamp}`, name: "x", exchange: `GR${stamp}`, country: "IN", currency: "INR" });
    expect(ins.error?.code).toBe("42501");
    const upd = await user.from("securities").update({ name: "y" }).eq("exchange", "NSE");
    expect(upd.error?.code).toBe("42501");
    const del = await user.from("securities").delete().eq("exchange", `GR${stamp}`);
    expect(del.error?.code).toBe("42501");
  });
});
