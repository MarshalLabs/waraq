import { config } from "../config.ts";
/** A shop's address on this system. Shops have their own host in production. */
export const storeUrl = (slug: string, path = "/") => (config.storeDomain ? `${config.prod ? "https" : "http"}://${slug}.${config.storeDomain}${config.prod ? "" : ":" + config.port}` : `/s/${slug}`) + path;
/** Full address, for messages, payment pages and copying. */
export const fullStoreUrl = (slug: string, path: string) => (config.storeDomain ? "" : config.origin) + storeUrl(slug, path);
