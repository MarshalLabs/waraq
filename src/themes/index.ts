export type Section =
  | { type: "hero"; title_ar: string; title_en: string; text_ar: string; text_en: string; button_ar: string; button_en: string; image?: string }
  | { type: "products"; title_ar: string; title_en: string; source: "featured" | "new" | "all"; count: number }
  | { type: "categories"; title_ar: string; title_en: string }
  | { type: "story"; title_ar: string; title_en: string; text_ar: string; text_en: string; image?: string }
  | { type: "promises"; items_ar: string; items_en: string }
  | { type: "banner"; title_ar: string; title_en: string; button_ar: string; button_en: string }
  | { type: "faq"; title_ar: string; title_en: string; items_ar: string; items_en: string }
  | { type: "contact"; title_ar: string; title_en: string };
export const SECTION_NAMES: Record<Section["type"], [string, string]> = {
  hero: ["واجهة كبيرة", "Main banner"], products: ["منتجات", "Products"], categories: ["الأقسام", "Categories"], story: ["قصتك مع صورة", "Story with a picture"],
  promises: ["ليش تشتري منا", "Why buy from us"], banner: ["شريط ملوّن", "Color strip"], faq: ["أسئلة شائعة", "Questions and answers"], contact: ["تواصل معنا", "Contact"],
};
export interface Theme {
  id: string; name: [string, string]; fits: [string, string]; art: string; seed: number;
  head: "plain" | "center" | "bar"; hero: "split" | "full" | "stack" | "frame" | "tilt" | "list"; card: "clean" | "boxed" | "overlay" | "round" | "row";
  display: string; body: string; weight: number; radius: number;
  bg: string; ink: string; soft: string; accent: string; on: string; heroBg: string; heroInk: string;
  hero_ar: [string, string]; hero_en: [string, string];
}
export const THEMES: Theme[] = [
  { id: "khayt", name: ["خيط", "Khayt"], fits: ["ملابس وأزياء", "Clothing"], art: "dress", seed: 2, head: "center", hero: "split", card: "clean", display: "Tajawal", body: "Tajawal", weight: 800, radius: 0,
    bg: "#ffffff", ink: "#161616", soft: "#f4f2f0", accent: "#161616", on: "#ffffff", heroBg: "#ecc0c6", heroInk: "#3c0f1b", hero_ar: ["قطع بتلبسها كل يوم", "تشكيلة الموسم وصلت، بمقاسات كاملة."], hero_en: ["Pieces you wear every day", "The new season is here, in every size."] },
  { id: "waraq", name: ["ورق", "Waraq"], fits: ["كتب وقرطاسية", "Books and stationery"], art: "book", seed: 0, head: "plain", hero: "frame", card: "boxed", display: "Baloo Bhaijaan 2", body: "Almarai", weight: 800, radius: 14,
    bg: "#fffdf8", ink: "#2b2140", soft: "#fdeecb", accent: "#c8421f", on: "#ffffff", heroBg: "#ffd166", heroInk: "#2b2140", hero_ar: ["كتاب اليوم، حكاية العمر", "كتب عربية للأطفال، مختارة حسب العمر."], hero_en: ["Tonight's book, a lifelong story", "Arabic children's books, chosen by age."] },
  { id: "oud", name: ["عود", "Oud"], fits: ["عطور وبخور", "Perfume"], art: "bottle", seed: 7, head: "center", hero: "full", card: "overlay", display: "El Messiri", body: "Tajawal", weight: 600, radius: 2,
    bg: "#17110d", ink: "#f5ebdc", soft: "#261c15", accent: "#d8a657", on: "#17110d", heroBg: "#17110d", heroInk: "#f5ebdc", hero_ar: ["رائحة بتسبقك", "عطور مركّزة، نرشّحها حسب ذوقك."], hero_en: ["A scent that arrives first", "Concentrated perfumes, matched to your taste."] },
  { id: "rukn", name: ["ركن", "Rukn"], fits: ["أثاث وديكور", "Furniture and home"], art: "chair", seed: 4, head: "plain", hero: "stack", card: "clean", display: "Readex Pro", body: "Readex Pro", weight: 500, radius: 6,
    bg: "#f5f3ec", ink: "#26291f", soft: "#e6e2d3", accent: "#56652f", on: "#ffffff", heroBg: "#c9cba8", heroInk: "#26291f", hero_ar: ["ركن واحد بغيّر البيت", "قطع خشب وقماش، بتعيش سنين."], hero_en: ["One corner changes the home", "Wood and fabric pieces made to last."] },
  { id: "nabd", name: ["نبض", "Nabd"], fits: ["إلكترونيات", "Electronics"], art: "headphones", seed: 3, head: "bar", hero: "tilt", card: "boxed", display: "Alexandria", body: "IBM Plex Sans Arabic", weight: 700, radius: 10,
    bg: "#ffffff", ink: "#10162f", soft: "#eef0fa", accent: "#3446d8", on: "#ffffff", heroBg: "#3446d8", heroInk: "#ffffff", hero_ar: ["صوت نقي، بدون أسلاك", "أجهزة أصلية وكفالة مكتوبة."], hero_en: ["Clear sound, no wires", "Original devices with a written warranty."] },
  { id: "zahr", name: ["زهر", "Zahr"], fits: ["تجميل وعناية", "Beauty and care"], art: "jar", seed: 2, head: "center", hero: "split", card: "round", display: "Markazi Text", body: "Almarai", weight: 600, radius: 26,
    bg: "#fff8f6", ink: "#47202c", soft: "#fbe3e1", accent: "#b03257", on: "#ffffff", heroBg: "#f7c6c9", heroInk: "#47202c", hero_ar: ["عناية بسيطة، كل يوم", "مكونات واضحة على كل علبة."], hero_en: ["Simple care, every day", "Clear ingredients on every jar."] },
  { id: "bunn", name: ["بُنّ", "Bunn"], fits: ["قهوة ومحامص", "Coffee and roasters"], art: "cup", seed: 6, head: "bar", hero: "full", card: "boxed", display: "Changa", body: "Cairo", weight: 700, radius: 4,
    bg: "#fbe9d0", ink: "#331a0b", soft: "#f3d3a6", accent: "#a8420c", on: "#ffffff", heroBg: "#a8420c", heroInk: "#fff3df", hero_ar: ["محمّصة هالأسبوع", "قهوة طازة، نطحنها يوم الطلب."], hero_en: ["Roasted this week", "Fresh coffee, ground on the day you order."] },
  { id: "khudra", name: ["خضرة", "Khudra"], fits: ["منتجات طبيعية وغذائية", "Natural food"], art: "bag", seed: 4, head: "plain", hero: "frame", card: "round", display: "Reem Kufi", body: "Cairo", weight: 600, radius: 18,
    bg: "#f7faef", ink: "#1c3418", soft: "#e0edcb", accent: "#33691e", on: "#ffffff", heroBg: "#a9cf7a", heroInk: "#17300f", hero_ar: ["من الأرض لبيتك", "زيت وزعتر وعسل من المزرعة."], hero_en: ["From the land to your home", "Oil, thyme and honey from the farm."] },
  { id: "laab", name: ["لعب", "Laab"], fits: ["ألعاب وأطفال", "Toys and kids"], art: "toy", seed: 5, head: "bar", hero: "tilt", card: "round", display: "Baloo Bhaijaan 2", body: "Baloo Bhaijaan 2", weight: 800, radius: 24,
    bg: "#ffffff", ink: "#2c1a4d", soft: "#fff0c2", accent: "#d92b5a", on: "#ffffff", heroBg: "#22b8c9", heroInk: "#0f2436", hero_ar: ["يلا نلعب!", "ألعاب آمنة، مرتبة حسب العمر."], hero_en: ["Let's play!", "Safe toys, sorted by age."] },
  { id: "haraka", name: ["حركة", "Haraka"], fits: ["رياضة وأحذية", "Sports and shoes"], art: "shoe", seed: 6, head: "plain", hero: "full", card: "overlay", display: "Alexandria", body: "Cairo", weight: 800, radius: 0,
    bg: "#0f1113", ink: "#f4f5f2", soft: "#1d2124", accent: "#ff6a1a", on: "#0f1113", heroBg: "#ff6a1a", heroInk: "#0f1113", hero_ar: ["خطوة أسرع", "أحذية ولباس للتمرين والركض."], hero_en: ["One step faster", "Shoes and clothes for training and running."] },
  { id: "dahab", name: ["دهب", "Dahab"], fits: ["مجوهرات وساعات", "Jewellery and watches"], art: "ring", seed: 1, head: "center", hero: "stack", card: "clean", display: "Amiri", body: "Tajawal", weight: 700, radius: 0,
    bg: "#fbfaf6", ink: "#0f2f2c", soft: "#e8ece6", accent: "#0f4f49", on: "#ffffff", heroBg: "#0f3f3b", heroInk: "#f6e9c6", hero_ar: ["هدية بتضل", "ذهب وفضة بوزن وعيار مكتوبين."], hero_en: ["A gift that stays", "Gold and silver with written weight and purity."] },
  { id: "jumla", name: ["جملة", "Jumla"], fits: ["جملة وعدد صناعية", "Wholesale and tools"], art: "drill", seed: 7, head: "bar", hero: "list", card: "row", display: "Cairo", body: "Cairo", weight: 800, radius: 3,
    bg: "#ffffff", ink: "#1a1a1a", soft: "#f1f1ee", accent: "#1a1a1a", on: "#ffd400", heroBg: "#ffd400", heroInk: "#1a1a1a", hero_ar: ["عدّتك جاهزة اليوم", "أسعار واضحة وكميات متوفرة في المخزن."], hero_en: ["Your tools, ready today", "Clear prices and stock ready in the warehouse."] },
];
export const theme = (id: string): Theme => THEMES.find((t) => t.id === id) ?? THEMES[0];

const PROMISE_AR = "الدفع عند الاستلام | ادفع لما توصلك البضاعة\nتوصيل لكل المناطق | بتعرف السعر قبل ما تطلب\nتواصل سهل | رقمنا موجود في كل صفحة";
const PROMISE_EN = "Pay on delivery | Pay when your order arrives\nDelivery everywhere | You see the price before you order\nEasy to reach | Our number is on every page";
/** A complete home page for the chosen template. The shop can change every word. */
export function starterHome(t: Theme): Section[] {
  const hero: Section = { type: "hero", title_ar: t.hero_ar[0], title_en: t.hero_en[0], text_ar: t.hero_ar[1], text_en: t.hero_en[1], button_ar: "تسوّق الآن", button_en: "Shop now", image: `art:${t.art}:${t.seed}` };
  const feat: Section = { type: "products", title_ar: "الأكثر طلبًا", title_en: "Favourites", source: "featured", count: 8 };
  const fresh: Section = { type: "products", title_ar: "وصل جديد", title_en: "Just in", source: "new", count: 4 };
  const cats: Section = { type: "categories", title_ar: "تسوّق حسب القسم", title_en: "Shop by category" };
  const why: Section = { type: "promises", items_ar: PROMISE_AR, items_en: PROMISE_EN };
  const story: Section = { type: "story", title_ar: "من نحن", title_en: "About us", text_ar: "", text_en: "", image: `art:${t.art}:${t.seed + 3}` };
  const faq: Section = { type: "faq", title_ar: "أسئلة شائعة", title_en: "Common questions", items_ar: "كيف أدفع؟ | نقدًا عند الاستلام، أو بتحويل بنكي أو كليك.\nكم مدة التوصيل؟ | بتظهر المدة لكل منطقة وقت الطلب.\nكيف أتابع طلبي؟ | من الرابط اللي بيظهرلك بعد الطلب.", items_en: "How do I pay? | Cash on delivery, or a bank or CliQ transfer.\nHow long is delivery? | You see the time for each area when you order.\nHow do I follow my order? | From the link you get after ordering." };
  const banner: Section = { type: "banner", title_ar: "عندك سؤال قبل ما تطلب؟", title_en: "A question before you order?", button_ar: "احكي معنا", button_en: "Talk to us" };
  const orders: Record<Theme["hero"], Section[]> = {
    split: [hero, feat, story, cats, why, faq], full: [hero, why, feat, story, fresh, faq], stack: [hero, cats, feat, story, why, banner],
    frame: [hero, why, cats, feat, story, faq], tilt: [hero, cats, feat, banner, fresh, why], list: [hero, cats, feat, why, faq, banner],
  };
  return orders[t.hero];
}
export const FUNNEL_LAYOUTS: Record<string, { name: [string, string]; fits: [string, string] }> = {
  direct: { name: ["مباشر", "Direct"], fits: ["منتج معروف، الزبون جاهز يطلب", "A known product, the buyer is ready"] },
  story: { name: ["قصة", "Story"], fits: ["منتج بيحتاج شرح: مشكلة ثم حل", "A product that needs explaining"] },
  bundle: { name: ["حزم", "Bundles"], fits: ["بيع قطعتين وثلاث بسعر أوفر", "Sell two or three at a better price"] },
  compare: { name: ["مقارنة", "Comparison"], fits: ["منتجك أحسن من البديل", "Your product beats the alternative"] },
};
/** Black or white text, whichever is easier to read on a color the shop picked. */
export function readable(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#000000" : "#ffffff";
}
export function themeCss(t: Theme, accent: string | null): string {
  const a = accent ?? t.accent, on = accent ? readable(accent) : t.on;
  return `:root{--bg:${t.bg};--ink:${t.ink};--soft:${t.soft};--accent:${a};--on:${on};--hero:${t.heroBg};--hero-ink:${t.heroInk};--r:${t.radius}px;--display:"${t.display}";--body:"${t.body}";--w:${t.weight}}`;
}
