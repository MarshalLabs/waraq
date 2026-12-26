/** For a person who forgot their password, if email is not connected or does not reach them. Run on the server, after checking who they are:
 *  npm run reset-password -- their@email.com  → prints a new password once and logs all their devices out. */
import { closeDb, iam } from "./db.ts";
import { hashPassword, token } from "./core/crypto.ts";

const email = process.argv[2] ?? "", pw = token(12);
const r = await iam.one("update iam.users set password_hash = $2, failed_logins = 0, locked_until = null where email = $1 returning id", [email, await hashPassword(pw)]);
if (!r) console.log("No account has this email.");
else {
  await iam.run("delete from iam.sessions where user_id = $1", [r.id]);
  await iam.run("insert into iam.security_events(kind, user_id, detail) values ('password_changed', $1, 'reset on the server')", [r.id]);
  console.log(`New password: ${pw}\nThey should change it from the account page. Two-step login stays on if it was on.`);
}
await closeDb();
