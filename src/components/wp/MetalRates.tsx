import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { loadMetalRates, useInvalidatePortfolio, type MetalRates as Rates } from "@/lib/data";
import { fmtDayMonYear, todayISO } from "@/lib/dates";
import type { Metal } from "@/lib/metals";
import { Badge, Btn, TextInput } from "./ui";

export const metalRatesQuery = { queryKey: ["metal-rates"], queryFn: loadMetalRates, staleTime: 60_000 } as const;
export const useMetalRates = () => useQuery(metalRatesQuery);

const SYMBOL: Record<Metal, string> = { gold: "GOLD_INR_G", silver: "SILVER_INR_G" };
const LABEL: Record<Metal, string> = { gold: "Gold 24K", silver: "Silver 999" };

/** Saves today's rate per gram (pure metal, rupees) typed in by the person. */
export function useSetMetalRate() {
  const qc = useQueryClient();
  const invalidate = useInvalidatePortfolio();
  return async (metal: Metal, price: number) => {
    const { error } = await supabase.rpc("set_metal_rate", { _symbol: SYMBOL[metal], _price: price });
    if (error) throw new Error(error.message);
    await qc.invalidateQueries({ queryKey: ["metal-rates"] });
    await invalidate();
  };
}

/** Where the India per-gram rate comes from, in plain words. */
export function rateNote(r: Rates[Metal]): string {
  if (!r) return "No rate yet";
  return `${r.source === "manual" ? "Entered by you" : r.source} · ${fmtDayMonYear(r.date)}`;
}

export function MetalRatesPanel() {
  const { data } = useMetalRates();
  const setRate = useSetMetalRate();
  const [vals, setVals] = useState<Record<Metal, string>>({ gold: "", silver: "" });
  const [busy, setBusy] = useState<Metal | null>(null);
  const today = todayISO();
  async function save(m: Metal) {
    const p = Number(vals[m].replace(/,/g, ""));
    if (!(p > 0)) return void toast.error("Enter the rate per gram in rupees");
    setBusy(m);
    try {
      await setRate(m, p);
      setVals({ ...vals, [m]: "" });
      toast.success(`${LABEL[m]} rate saved`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the rate");
    } finally {
      setBusy(null);
    }
  }
  return (
    <div className="rounded-[5px] border border-line p-3 mb-3 grid sm:grid-cols-2 gap-3">
      {(["gold", "silver"] as const).map((m) => {
        const r = data?.[m] ?? null;
        const old = r ? r.date < today : true;
        return (
          <div key={m} className="space-y-1.5">
            <div className="flex items-center gap-2 text-[12px]">
              <span className="text-hi">{LABEL[m]} per gram</span>
              {r ? <span className="n text-hi">₹{r.price.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</span> : null}
              {old ? <Badge tone="amber">{r ? "update today's rate" : "no rate yet"}</Badge> : null}
            </div>
            <div className="text-[11px] text-mut">{rateNote(r)}</div>
            <div className="flex gap-2">
              <TextInput inputMode="decimal" placeholder="Today's ₹ per gram" value={vals[m]} onChange={(e) => setVals({ ...vals, [m]: e.target.value })} />
              <Btn size="sm" onClick={() => void save(m)} disabled={busy === m}>
                Save
              </Btn>
            </div>
          </div>
        );
      })}
      <p className="sm:col-span-2 text-[11px] text-mut">Use the India rate for 24K gold and 999 silver (for example IBJA or your jeweller). 22K, 18K and 925 values are worked out from it by purity.</p>
    </div>
  );
}
