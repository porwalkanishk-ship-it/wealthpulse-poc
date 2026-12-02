import { describe, expect, it } from "vitest";
import { inrPerGramPure, metalValue, pureGrams } from "@/lib/metals";

describe("metals", () => {
  it("converts USD per ounce to INR per gram", () => {
    expect(inrPerGramPure(2000, 83)).toBeCloseTo((2000 / 31.1034768) * 83, 6);
    expect(inrPerGramPure(0, 83)).toBe(0);
    expect(inrPerGramPure(30, 0)).toBe(0);
  });
  it("adds an optional premium for Indian duty and tax", () => {
    expect(inrPerGramPure(2000, 83, 6)).toBeCloseTo(inrPerGramPure(2000, 83) * 1.06, 6);
  });
  it("purity scales against 999 fine", () => {
    expect(pureGrams(10, 999)).toBeCloseTo(10, 9);
    expect(pureGrams(999, 916)).toBeCloseTo(916, 9);
    expect(pureGrams(10, null)).toBe(10);
  });
  it("values gold and silver grams", () => {
    expect(metalValue(10, 999, 7000)).toBe(70000);
    expect(metalValue(10, 916, 7000)).toBe(Math.round((10 * 916 / 999) * 7000));
    expect(metalValue(100, 925, 90)).toBe(Math.round((100 * 925 / 999) * 90));
  });
});

import { valueHolding, type Holding } from "@/lib/portfolio";

describe("gold and silver holdings", () => {
  const row = (over: Partial<Holding>) => ({ id: "x", category: "gold", name: "Ring", amount: 12345, as_of: "2026-12-01", quantity: 10, ...over }) as unknown as Holding;
  it("values grams at the latest rate and purity", () => {
    const h = row({ metal: { grams: 10, fineness: 916, pricePerGram: 12000, priceDate: "2026-12-02", source: "manual", stale: false } });
    expect(valueHolding(h, [], "2026-12-02", 1).value).toBe(Math.round((10 * 916 / 999) * 12000));
  });
  it("falls back to the typed value when no rate exists", () => {
    const h = row({ metal: { grams: 10, fineness: 916, pricePerGram: null, priceDate: null, source: null, stale: true } });
    expect(valueHolding(h, [], "2026-12-02", 1).value).toBe(12345);
  });
  it("keeps old value-only rows (Sovereign Gold Bonds) unchanged", () => {
    expect(valueHolding(row({ quantity: null }), [], "2026-12-02", 1).value).toBe(12345);
  });
  it("silver works the same way", () => {
    const h = row({ category: "silver", metal: { grams: 500, fineness: 925, pricePerGram: 95, priceDate: "2026-12-02", source: "manual", stale: false } });
    expect(valueHolding(h, [], "2026-12-02", 1).value).toBe(Math.round((500 * 925 / 999) * 95));
  });
});
