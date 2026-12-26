export const ROLES = ["owner", "admin", "sales", "stock", "accountant"] as const;
export type Role = (typeof ROLES)[number];
export type Permission =
  | "home" | "orders" | "pos" | "refund" | "products" | "stock" | "purchases" | "customers" | "store" | "funnels"
  | "finance" | "settings" | "team" | "audit";

const ALL: Permission[] = ["home", "orders", "pos", "refund", "products", "stock", "purchases", "customers", "store", "funnels", "finance", "settings", "team", "audit"];
const MAP: Record<Role, Permission[]> = {
  owner: ALL,
  admin: ALL.filter((p) => p !== "team"),
  sales: ["home", "orders", "pos", "customers"],
  stock: ["home", "products", "stock", "purchases"],
  accountant: ["home", "finance", "purchases", "refund", "orders"],
};
export const can = (role: Role, p: Permission) => MAP[role]?.includes(p) ?? false;
export const roleName: Record<Role, [string, string]> = {
  owner: ["المالك", "Owner"], admin: ["مدير", "Manager"], sales: ["مبيعات وكاشير", "Sales and cashier"],
  stock: ["مخزن", "Storekeeper"], accountant: ["محاسب", "Accountant"],
};
