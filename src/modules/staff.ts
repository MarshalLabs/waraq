/** People who work here: salaries, what they took in advance, and one slip for each month. Everything lands in the books. */
import { UserError } from "../core/util.ts";
import type { Db, Row } from "../db.ts";
import { post } from "./accounting.ts";

export const people = (db: Db) => db.all("select s.*, coalesce((select sum(amount) from advances a where a.staff_id = s.id), 0)::bigint owes from staff s order by active desc, name") as Promise<Row[]>;
const box = (from: string) => { if (!["1000", "1010"].includes(from)) throw new UserError("اختر من وين بتدفع.", "Choose where the money comes from."); return from; };

export async function giveAdvance(db: Db, id: string, amount: number, from: string) {
  const s = await db.one("select name from staff where id = $1 and active for update", [id]); if (!s) throw new UserError("الموظف غير موجود.", "This person does not exist.", 404);
  if (amount <= 0) throw new UserError("اكتب مبلغًا أكبر من صفر.", "Enter an amount above zero.");
  await db.run("insert into advances(staff_id, amount) values ($1,$2)", [id, amount]);
  await post(db, `سلفة ${s.name}`, "advance", id, [["1120", amount, 0], [box(from), 0, amount]]);
}
export interface Pay { staff: string; extra: number; cut: number; advance: number }
/** Pays a month for the chosen people in one step. A person is paid once for each month, whatever is pressed twice. */
export async function paySalaries(db: Db, month: string, from: string, list: Pay[], note = ""): Promise<{ n: number; total: number }> {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new UserError("اختر الشهر.", "Choose the month."); box(from);
  if (!list.length) throw new UserError("اختر موظف واحد على الأقل.", "Choose at least one person.");
  let total = 0;
  for (const p of list) {
    const s = await db.one("select s.*, coalesce((select sum(amount) from advances a where a.staff_id = s.id), 0)::bigint owes from staff s where id = $1 and active for update", [p.staff]); if (!s) throw new UserError("الموظف غير موجود.", "This person does not exist.", 404);
    if (await db.one("select 1 from payslips where staff_id = $1 and month = $2", [p.staff, month])) throw new UserError(`${s.name} أخذ راتب هالشهر من قبل.`, `${s.name} was already paid for this month.`, 409);
    if (p.advance > s.owes) throw new UserError(`سلفة ${s.name} أقل من المبلغ اللي كتبته.`, `${s.name} owes less than the amount you entered.`);
    const cost = s.salary + p.extra - p.cut, net = cost - p.advance; if (net < 0 || cost < 0) throw new UserError(`الخصومات أكثر من راتب ${s.name}.`, `The deductions are more than ${s.name}'s salary.`);
    const slip = (await db.one("insert into payslips(staff_id, month, base, extra, cut, advance, net, paid_from, note) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id", [p.staff, month, s.salary, p.extra, p.cut, p.advance, net, from, note]))!.id;
    if (p.advance) await db.run("insert into advances(staff_id, amount) values ($1,$2)", [p.staff, -p.advance]);
    await post(db, `راتب ${s.name}، ${month}`, "salary", slip, [["6010", cost, 0], ["1120", 0, p.advance], [from, 0, net]]);
    total += net;
  }
  return { n: list.length, total };
}
