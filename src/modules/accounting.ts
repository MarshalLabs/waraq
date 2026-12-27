import type { Db } from "../db.ts";
import { UserError } from "../core/util.ts";

export const CHART: [string, string, string, string][] = [
  ["1000", "الصندوق", "Cash", "asset"], ["1010", "البنك وكليك", "Bank and CliQ", "asset"],
  ["1100", "ذمم الزبائن", "Owed by customers", "asset"], ["1110", "عند شركات التوصيل", "Held by couriers", "asset"], ["1120", "سلف الموظفين", "Staff advances", "asset"],
  ["1200", "المخزون", "Stock", "asset"], ["1210", "بضاعة في الطريق", "Goods on the way", "asset"],
  ["1300", "ضريبة مدفوعة", "Tax paid on purchases", "asset"],
  ["2000", "ذمم الموردين", "Owed to suppliers", "liability"], ["2100", "ضريبة مستحقة", "Tax collected", "liability"],
  ["3000", "رأس المال", "Owner's capital", "equity"],
  ["4000", "المبيعات", "Sales", "income"], ["4010", "دخل التوصيل", "Delivery income", "income"], ["4900", "مرتجعات المبيعات", "Sales returns", "income"],
  ["5000", "تكلفة البضاعة", "Cost of goods", "expense"], ["5100", "أجور التوصيل", "Courier fees", "expense"], ["5200", "فروقات المخزون", "Stock differences", "expense"],
  ["6000", "إيجار", "Rent", "expense"], ["6010", "رواتب", "Salaries", "expense"], ["6020", "إعلانات", "Advertising", "expense"],
  ["6030", "تغليف", "Packaging", "expense"], ["6090", "مصاريف أخرى", "Other expenses", "expense"],
];
export type Line = [account: string, debit: number, credit: number];

/** Writes one balanced entry. PostgreSQL checks the balance again when the transaction commits. */
export async function post(db: Db, memo: string, source: string, ref: string, lines: Line[], day?: string | null) {
  const clean = lines.filter(([, d, c]) => d || c).map(([a, d, c]) => (d < 0 ? [a, c, -d] : c < 0 ? [a, -c, d] : [a, d, c]) as Line);
  if (!clean.length) return;
  const diff = clean.reduce((s, [, d, c]) => s + d - c, 0);
  if (diff !== 0) throw new Error(`unbalanced entry (${diff}) for ${source} ${ref}`);
  const e = (await db.one("insert into journal(day, memo, source, ref) values (coalesce($1::date, current_date), $2, $3, $4) returning id", [day ?? null, memo, source, ref]))!;
  await db.run(
    "insert into journal_lines(entry_id, account, debit, credit) select $1, * from unnest($2::text[], $3::bigint[], $4::bigint[])",
    [e.id, clean.map((l) => l[0]), clean.map((l) => l[1]), clean.map((l) => l[2])]);
}

export async function recordExpense(db: Db, e: { account: string; from: string; amount: number; memo: string; day: string | null }) {
  if (e.amount <= 0) throw new UserError("اكتب مبلغًا أكبر من صفر.", "Enter an amount above zero.");
  if (!/^6\d{3}$|^5100$/.test(e.account) || !["1000", "1010"].includes(e.from)) throw new UserError("اختر الحساب.", "Choose the account.");
  await post(db, e.memo, "expense", "", [[e.account, e.amount, 0], [e.from, 0, e.amount]], e.day);
}
export async function moveMoney(db: Db, kind: "capital" | "drawing" | "deposit" | "withdraw", amount: number, memo: string) {
  if (amount <= 0) throw new UserError("اكتب مبلغًا أكبر من صفر.", "Enter an amount above zero.");
  const L: Record<string, Line[]> = {
    capital: [["1000", amount, 0], ["3000", 0, amount]], drawing: [["3000", amount, 0], ["1000", 0, amount]],
    deposit: [["1010", amount, 0], ["1000", 0, amount]], withdraw: [["1000", amount, 0], ["1010", 0, amount]],
  };
  await post(db, memo, kind, "", L[kind]);
}

/** Balance of every account. Assets and expenses count debit as plus, the others count credit as plus. */
export async function balances(db: Db, from: string | null, to: string | null) {
  return db.all<{ code: string; name_ar: string; name_en: string; type: string; debit: number; credit: number; balance: number }>(
    `select a.code, a.name_ar, a.name_en, a.type,
            coalesce(sum(l.debit),0)::bigint debit, coalesce(sum(l.credit),0)::bigint credit,
            (case when a.type in ('asset','expense') then 1 else -1 end * coalesce(sum(l.debit - l.credit),0))::bigint balance
       from accounts a
       left join (journal_lines l join journal j on j.tenant_id = l.tenant_id and j.id = l.entry_id
                  and ($1::date is null or j.day >= $1) and ($2::date is null or j.day <= $2))
         on l.tenant_id = a.tenant_id and l.account = a.code
      group by a.code, a.name_ar, a.name_en, a.type order by a.code`, [from, to]);
}
export async function profitAndLoss(db: Db, from: string | null, to: string | null) {
  const b = await balances(db, from, to), get = (c: string) => b.find((x) => x.code === c)?.balance ?? 0;
  const net = get("4000") + get("4900"), income = net + get("4010"), gross = income - get("5000");
  const costs = b.filter((x) => x.type === "expense" && x.code !== "5000" && x.balance !== 0);
  return { sales: get("4000"), returns: get("4900"), delivery: get("4010"), income, cogs: get("5000"), gross, costs, profit: gross - costs.reduce((s, x) => s + x.balance, 0) };
}
