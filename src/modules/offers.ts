/** Offers that apply by themselves, and the choice between them and a code. The browser never works any of this out. */
import type { Db, Row } from "../db.ts";
import { UserError } from "../core/util.ts";

export interface Offer { id: string; name_ar: string; name_en: string; kind: "bxgy" | "spend" | "sale"; category_id: string | null; buy: number; give: number; min_spend: number; reward: "percent" | "amount" | "ship"; value: number }
/** One line of a basket: what a piece costs here, how many, and which category it belongs to. */
export interface Piece { unit: number; qty: number; total: number; category_id: string | null }

const DAY = "(now() at time zone 'Asia/Amman')::date";
export const running = (db: Db) => db.all(`select * from offers where active and (starts_on is null or starts_on <= ${DAY}) and (ends_on is null or ends_on >= ${DAY}) order by created_at, id`) as Promise<any> as Promise<Offer[]>;
const fits = (o: Offer, category: string | null) => !o.category_id || o.category_id === category;
export const offersFor = (l: Offer[], category: string | null) => l.filter((o) => fits(o, category));

/** What one offer takes off this basket. */
export function worth(o: Offer, basket: Piece[]): { off: number; ship: boolean } {
  const l = basket.filter((p) => fits(o, p.category_id)), sum = l.reduce((s, p) => s + p.total, 0); if (!l.length) return { off: 0, ship: false };
  if (o.kind === "sale") return { off: Math.round((sum * o.value) / 100), ship: false };
  if (o.kind === "spend") return sum < o.min_spend ? { off: 0, ship: false } : o.reward === "ship" ? { off: 0, ship: true } : { off: o.reward === "percent" ? Math.round((sum * o.value) / 100) : Math.min(o.value, sum), ship: false };
  // Pieces in order of price, dearest first. In each full group the cheapest ones are the gift.
  const group = o.buy + o.give, full = Math.floor(l.reduce((n, p) => n + p.qty, 0) / group) * group; let at = 0, gift = 0;
  for (const p of [...l].sort((a, b) => b.unit - a.unit)) for (const end = at + p.qty; at < end && at < full; at++) if (at % group >= o.buy) gift += p.unit;
  return { off: Math.round((gift * o.value) / 100), ship: false };
}
export interface Deal { off: number; ship: boolean; offer: Offer | null; code: Row | null; shipping: number; /** The code is good, but the offer saves more, so the code stays unused. */ kept: boolean }
/** The one saving that leaves the buyer paying least. Offers and codes never add up. */
export function bestDeal(basket: Piece[], offers: Offer[], code: Row | null, zone: Row | null, agreed?: number): Deal {
  const sum = basket.reduce((s, p) => s + p.total, 0);
  const ship = (off: number, free: boolean) => agreed ?? (!zone || free || (zone.free_over !== null && sum - off >= zone.free_over) ? 0 : zone.fee);
  const all: Deal[] = [{ off: 0, ship: false, offer: null, code: null, shipping: ship(0, false), kept: false }];
  for (const o of offers) { const w = worth(o, basket); if (w.off > 0 || w.ship) all.push({ ...w, offer: o, code: null, shipping: ship(w.off, w.ship), kept: !!code }); }
  if (code) { const off = Math.min(code.kind === "percent" ? Math.round((sum * code.value) / 100) : code.value, sum); all.push({ off, ship: false, offer: null, code, shipping: ship(off, false), kept: false }); }
  const cost = (d: Deal) => d.shipping - d.off;
  // On a tie the offer wins, so the buyer keeps the code for another day.
  return all.reduce((a, b) => (cost(b) < cost(a) || (cost(b) === cost(a) && !a.offer && !a.code) ? b : a));
}
/** What is missing until an offer applies: pieces, or money. Null when nothing is close. */
export function nearly(basket: Piece[], offers: Offer[]): { offer: Offer; pieces: number; money: number } | null {
  for (const o of offers) {
    const l = basket.filter((p) => fits(o, p.category_id)), n = l.reduce((s, p) => s + p.qty, 0), sum = l.reduce((s, p) => s + p.total, 0); if (!n) continue;
    if (o.kind === "bxgy") { const over = n % (o.buy + o.give); if (over > 0) return { offer: o, pieces: o.buy + o.give - over, money: 0 }; }
    if (o.kind === "spend" && sum < o.min_spend && sum * 2 >= o.min_spend) return { offer: o, pieces: 0, money: o.min_spend - sum };
  }
  return null;
}
/** The offer in plain words, used as its name when the owner writes none. */
export function say(o: Pick<Offer, "kind" | "buy" | "give" | "min_spend" | "reward" | "value">, cash: (v: number) => string, en = false): string {
  if (o.kind === "sale") return en ? `${o.value}% off` : `خصم ${o.value}%`;
  if (o.kind === "bxgy") {
    const n = (k: number) => (k === 1 ? "قطعة" : k === 2 ? "قطعتين" : `${k} قطع`);
    return en ? `Buy ${o.buy}, get ${o.give} ${o.value === 100 ? "free" : `at ${o.value}% off`}` : `اشترِ ${n(o.buy)} وخذ ${n(o.give)} ${o.value === 100 ? "ببلاش" : `بخصم ${o.value}%`}`;
  }
  const over = cash(o.min_spend), get = o.reward === "ship" ? (en ? "free delivery" : "توصيل مجاني") : o.reward === "percent" ? (en ? `${o.value}% off` : `خصم ${o.value}%`) : (en ? `${cash(o.value)} off` : `خصم ${cash(o.value)}`);
  return en ? `${get} above ${over}` : `${get} للطلبات فوق ${over}`;
}
export function checkOffer(o: { kind: string; reward: string; value: number; buy: number; give: number; min_spend: number }) {
  if (o.kind === "bxgy" && (o.buy < 1 || o.give < 1 || o.value < 1)) throw new UserError("اكتب كم قطعة بيشتري وكم قطعة بياخد.", "Enter how many they buy and how many they get.");
  if (o.kind === "sale" && (o.value < 1 || o.value > 90)) throw new UserError("الخصم بين 1 و90 بالمية.", "The discount is between 1 and 90 percent.");
  if (o.kind === "spend" && (o.min_spend <= 0 || (o.reward !== "ship" && o.value < 1) || (o.reward === "percent" && o.value > 90))) throw new UserError("اكتب قيمة الطلب والهدية.", "Enter the order amount and the reward.");
  if (o.kind === "spend" && o.reward === "amount" && o.value >= o.min_spend) throw new UserError("الخصم لازم يكون أقل من قيمة الطلب.", "The discount must be less than the order amount.");
}
