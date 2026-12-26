/** Plans and the trial. Limits are checked on the server when something is added; nothing that exists is ever taken away. */
import type { Db } from "../db.ts";
import { UserError } from "../core/util.ts";

export const TRIAL_DAYS = 14;
/** After the last paid day the shop keeps selling for this long, so a late transfer never closes a shop overnight. */
export const GRACE_DAYS = 7;
export interface Plan { id: "start" | "grow" | "pro"; name: [string, string]; fits: [string, string]; price: number; products: number; team: number; gets: [string, string][] }
export const PLANS: Plan[] = [
  { id: "start", name: ["البداية", "Start"], fits: ["بتبيع من بيتك أو من انستغرام", "You sell from home or Instagram"], price: 9000, products: 100, team: 1, gets: [["100 منتج", "100 products"], ["كل القوالب الثمانية", "All eight templates"], ["صفحات بيع بلا حدود", "Unlimited sales pages"], ["المخزون والفواتير والربح", "Stock, invoices and profit"]] },
  { id: "grow", name: ["المحل", "Shop"], fits: ["عندك محل أو موظف بيساعدك", "You have a store or a helper"], price: 19000, products: 1000, team: 4, gets: [["1,000 منتج و4 أشخاص", "1,000 products and 4 people"], ["كاشير بيشتغل بدون إنترنت", "A counter that works offline"], ["دومينك الخاص", "Your own domain"], ["رسائل واتساب تلقائية", "Automatic WhatsApp messages"]] },
  { id: "pro", name: ["الشركة", "Company"], fits: ["جملة، فروع، أو فريق كبير", "Wholesale, branches or a big team"], price: 39000, products: 20000, team: 25, gets: [["20,000 منتج و25 شخص", "20,000 products and 25 people"], ["مخازن وفروع", "Stores and branches"], ["عروض أسعار وأسعار جملة", "Quotes and wholesale prices"], ["فواتير جوفوترة", "JoFotara invoices"]] },
];
export const plan = (id: string) => PLANS.find((p) => p.id === id) ?? PLANS[0];

export interface Standing { plan: Plan; state: "trial" | "paid" | "grace" | "ended"; until: Date; days: number }
/** The plan is kept with the login data, where the code that serves shops cannot write. */
export function standing(b: { plan: string; paidUntil: Date | null; trialUntil: Date }, now = Date.now()): Standing {
  const paid = !!b.paidUntil, until = new Date(b.paidUntil ?? b.trialUntil), left = until.getTime() - now, days = Math.max(0, Math.ceil(left / 864e5));
  // The trial opens everything, so the owner tries the real product.
  return { plan: paid ? plan(b.plan) : PLANS[2], state: left > 0 ? (paid ? "paid" : "trial") : left > -GRACE_DAYS * 864e5 ? "grace" : "ended", until, days };
}
const ended = () => new UserError("انتهى اشتراكك. جدّده من صفحة الاشتراك عشان تضيف.", "Your plan has ended. Renew it on the plan page to add more.", 402);
/** Called before adding products or people. What already exists always stays. */
export async function roomForProducts(db: Db, s: Standing, adding = 1) {
  if (s.state === "ended") throw ended();
  const n = (await db.one("select count(*)::int n from products where status <> 'archived'"))!.n;
  if (n + adding > s.plan.products) throw new UserError(`خطة «${s.plan.name[0]}» لحد ${s.plan.products} منتج. كبّر خطتك من صفحة الاشتراك.`, `The ${s.plan.name[1]} plan holds ${s.plan.products} products. Move up on the plan page.`, 402);
}
export function roomForTeam(s: Standing, have: number) {
  if (s.state === "ended") throw ended();
  if (have >= s.plan.team) throw new UserError(`خطة «${s.plan.name[0]}» لـ ${s.plan.team === 1 ? "شخص واحد" : s.plan.team + " أشخاص"}. كبّر خطتك من صفحة الاشتراك.`, `The ${s.plan.name[1]} plan is for ${s.plan.team} ${s.plan.team === 1 ? "person" : "people"}. Move up on the plan page.`, 402);
}
