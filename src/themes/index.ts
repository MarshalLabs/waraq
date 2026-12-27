import { HOMES } from "./samples.ts";
import type { SectionLook } from "./look.ts";

export type Section = { look?: SectionLook } & (
  | { type: "hero"; title_ar: string; title_en: string; text_ar: string; text_en: string; button_ar: string; button_en: string; image?: string; spots?: { slug: string; x: number; y: number }[] }
  | { type: "products"; title_ar: string; title_en: string; source: "featured" | "new" | "all"; count: number; cat?: string }
  | { type: "categories"; title_ar: string; title_en: string }
  | { type: "story"; title_ar: string; title_en: string; text_ar: string; text_en: string; image?: string }
  | { type: "promises"; items_ar: string; items_en: string }
  | { type: "banner"; title_ar: string; title_en: string; button_ar: string; button_en: string }
  | { type: "faq"; title_ar: string; title_en: string; items_ar: string; items_en: string }
  | { type: "contact"; title_ar: string; title_en: string }
  | Part);
/** A part that every template draws the same way, from its own letters, colours and corners. Which fields it uses is in elements.ts. */
export interface Part { type: "picture" | "gallery" | "quotes" | "ticker" | "words" | "checks" | "steps" | "badges" | "numbers" | "compare" | "promise" | "ba" | "video" | "until" | "button" | "gap" | "line" | "offer" | "order" | "bundle" | "bar"; [field: string]: any }
/** The facts a template can show about a product. The product form asks for them; a missing one simply does not appear. */
export type SpecField = { key: string; ar: string; en: string; hint?: [string, string]; kind?: "number" | "long" };
export interface Theme {
  id: string; name: [string, string]; fits: [string, string]; idea: [string, string];
  /** [display, body] font families, the browser colour, and the button colour a shop can replace. */
  /** The page and letter colours, which must match the template's style file. */
  bg: string; ink: string;
  fonts: [string, string]; bar: string; accent: string; on: string; js?: boolean; specs: SpecField[];
  /** What the pictures should be: a product with no background, or a photo that fills its space. */
  photo: "cut" | "full";
}
const n = (key: string, ar: string, en: string, hint?: [string, string]): SpecField => ({ key, ar, en, hint, kind: "number" }), s = (key: string, ar: string, en: string, hint?: [string, string]): SpecField => ({ key, ar, en, hint });
export const THEMES: Theme[] = [
  { id: "oud", name: ["عود", "Oud"], fits: ["عطور وبخور وعناية", "Perfume, incense and care"], idea: ["كل عطر مشهد كامل على الشاشة، والزبون بيختار حسب مزاجه.", "Each scent fills the whole screen, and buyers choose by mood."], bg: "#f7efe4", ink: "#24120a", fonts: ["Aref Ruqaa", "Markazi Text"], bar: "#1a0f0a", accent: "#f0dcc0", on: "#1a0f0a", js: true, photo: "cut",
    specs: [s("mood", "المزاج", "Mood", ["كلمة وحدة: دافئ، منعش", "One word: warm, fresh"]), s("top", "أول ما ترشّه", "First impression"), s("heart", "بعد ساعة", "After an hour"), s("base", "آخر النهار", "At the end of the day"), s("lasts", "كم بيدوم", "How long it lasts")] },
  { id: "rukn", name: ["ركن", "Rukn"], fits: ["أثاث وديكور", "Furniture and home"], idea: ["القطع مصفوفة بأحجامها الحقيقية جنب بعض، والزبون بيقيس إذا بتوسع عنده.", "Pieces stand side by side at their real size, and buyers check if one fits."], bg: "#efece6", ink: "#1d1d1b", fonts: ["Readex Pro", "Readex Pro"], bar: "#efece6", accent: "#1d1d1b", on: "#ffffff", js: true, photo: "cut",
    specs: [n("w", "العرض (سم)", "Width (cm)"), n("h", "الارتفاع (سم)", "Height (cm)"), n("d", "العمق (سم)", "Depth (cm)"), s("material", "المادة", "Material")] },
  { id: "waraq", name: ["ورق", "Waraq"], fits: ["كتب وقرطاسية", "Books and stationery"], idea: ["رف كتب حقيقي: الزبون بيسحب الكتاب وبيقرأ أول صفحة.", "A real shelf: buyers pull a book out and read its first page."], bg: "#f4efe4", ink: "#2a1a10", fonts: ["Mirza", "Mirza"], bar: "#f4efe4", accent: "#b3261e", on: "#ffffff", photo: "full",
    specs: [s("author", "الكاتب", "Author"), n("pages", "عدد الصفحات", "Pages"), s("age", "لمين", "For whom"), s("mood", "متى بينقرأ", "When to read it", ["مثل: قبل النوم", "Such as: before bed"]), { key: "first", ar: "أول صفحة", en: "First page", kind: "long" }] },
  { id: "bunn", name: ["بُنّ", "Bunn"], fits: ["قهوة وشاي وشوكولاتة", "Coffee, tea and chocolate"], idea: ["ملصقات بألوان الأكياس، وخريطة طعم بتدلّ الزبون على قهوته.", "Posters in the colour of each bag, and a taste map that leads buyers to theirs."], bg: "#f6ddb4", ink: "#1f120b", fonts: ["Rakkas", "Changa"], bar: "#e4570f", accent: "#1f120b", on: "#fff6e6", js: true, photo: "cut",
    specs: [s("origin", "المصدر", "Origin"), s("notes", "الطعم", "Tastes like"), n("fruit", "حموضة وفواكه (0 إلى 100)", "Fruity (0 to 100)"), n("bold", "قوة (0 إلى 100)", "Bold (0 to 100)"), n("roast", "درجة التحميص (1 إلى 5)", "Roast (1 to 5)")] },
  { id: "dahab", name: ["دهب", "Dahab"], fits: ["مجوهرات وساعات", "Jewellery and watches"], idea: ["القطع معلّقة من أعلى الشاشة، والسعر مفصّل: وزن وعيار ومصنعية.", "Pieces hang from the top of the screen, and the price is explained: weight, purity and workmanship."], bg: "#fbf8f1", ink: "#23392f", fonts: ["Gulzar", "Markazi Text"], bar: "#fbf8f1", accent: "#23392f", on: "#fbf8f1", js: true, photo: "cut",
    specs: [s("weight", "الوزن (غرام)", "Weight (grams)"), n("karat", "العيار", "Karat"), n("making", "المصنعية (بالدينار)", "Workmanship"), s("stone", "الحجر", "Stone")] },
  { id: "khudra", name: ["خضرة", "Khudra"], fits: ["بقالة وخضار وأكل", "Groceries and food"], idea: ["الزبون بيعبّي سلته كاملة من صفحة وحدة، بدون ما يفتح أي منتج.", "Buyers fill a whole basket from one page, without opening a product."], bg: "#ffffff", ink: "#1b1b16", fonts: ["Lalezar", "Vazirmatn"], bar: "#ffd21f", accent: "#d62a1e", on: "#ffffff", js: true, photo: "cut",
    specs: [s("unit", "الوحدة", "Unit", ["مثل: كيلو، 500 غ، حبة", "Such as: kg, 500 g, each"])] },
  { id: "jumla", name: ["جملة", "Jumla"], fits: ["جملة ومستلزمات وعدد", "Wholesale, supplies and tools"], idea: ["ورقة طلبية: كود وكمية وسعر بينزل لحاله كل ما زادت الكمية.", "An order sheet: code, quantity, and a price that drops as the quantity grows."], bg: "#ffffff", ink: "#111111", fonts: ["IBM Plex Sans Arabic", "IBM Plex Sans Arabic"], bar: "#ffd400", accent: "#111111", on: "#ffd400", js: true, photo: "cut",
    specs: [s("pack", "التعبئة", "Pack", ["مثل: علبة 100", "Such as: box of 100"]), s("material", "المواصفات", "Details")] },
  { id: "haraka", name: ["حركة", "Haraka"], fits: ["أحذية ورياضة وإلكترونيات", "Shoes, sports and electronics"], idea: ["كل قطعة بلونها على شاشة كاملة، والمقاس بينختار من أول صفحة.", "Each piece gets a full screen in its own colour, and the size is picked on the first page."], bg: "#ffffff", ink: "#111111", fonts: ["Kufam", "Kufam"], bar: "#111111", accent: "#111111", on: "#ffffff", photo: "cut",
    specs: [s("use", "لشو", "Made for"), s("weight", "الوزن", "Weight")] },
  { id: "zayy", name: ["زيّ", "Zayy"], fits: ["شنط وأحذية وملابس", "Bags, shoes and clothes"], idea: ["ثلاث صفوف بتتحرك لحالها، والزبونة بتركّب طلّتها وبتاخدها كاملة بكبسة.", "Three rows that slide on their own. Buyers build a look and take all of it with one tap."], bg: "#ffffff", ink: "#1c1016", fonts: ["Reem Kufi", "Almarai"], bar: "#ffffff", accent: "#1c1016", on: "#ffffff", js: true, photo: "cut",
    specs: [s("fabric", "الخامة", "Material"), s("fit", "القياس", "Fit", ["مثل: على القياس، واسع شوي", "Such as: true to size"]), s("care", "العناية", "Care")] },
  { id: "hala", name: ["حلا", "Hala"], fits: ["حلويات وشوكولاتة وهدايا", "Sweets, chocolate and gifts"], idea: ["الزبون بيعبّي علبته حبة حبة، وبيشوفها مليانة قبل ما يطلب.", "Buyers fill their own box piece by piece, and see it full before they order."], bg: "#3a0f23", ink: "#ffe9dc", fonts: ["Marhey", "Tajawal"], bar: "#3a0f23", accent: "#ffb08a", on: "#3a0f23", js: true, photo: "cut",
    specs: [s("inside", "شو جوّاتها", "What is inside"), s("has", "مواد بتسبّب حساسية", "Allergens", ["مثل: حليب، فستق", "Such as: milk, pistachio"]), n("count", "كم حبة (للعلب الجاهزة بس)", "Pieces (ready boxes only)")] },
  { id: "subh", name: ["صُبح", "Subh"], fits: ["عناية بالبشرة ومكياج", "Skin care and make-up"], idea: ["الصفحة يوم كامل من الصبح لليل، والمنتجات واقفة بترتيب استعمالها.", "The page is one day from morning to night, with products standing in the order they are used."], bg: "#fff4e2", ink: "#2a2140", fonts: ["El Messiri", "Almarai"], bar: "#fff4e2", accent: "#2a2140", on: "#fff4e2", js: true, photo: "cut",
    specs: [s("when", "متى", "When", ["الصبح، الليل، أو الصبح والليل", "morning, night or both"]), n("step", "رقم الخطوة", "Step number"), n("wait", "كم دقيقة بدها", "Minutes it takes"), s("amount", "قدّيش بتحط", "How much"), s("does", "شو بتعمل", "What it does"), s("skin", "لأي بشرة", "Skin types", ["كل، عادية، دهنية، جافة، حساسة", "all, normal, oily, dry, sensitive"]), s("star", "المادة الفعّالة", "Active ingredient")] },
  { id: "jihaz", name: ["جهاز", "Jihaz"], fits: ["إلكترونيات وأجهزة", "Electronics and devices"], idea: ["جهازين وجهًا لوجه، وكل رقم بيقول مين الأحسن.", "Two devices face to face, and every number says which is better."], bg: "#ffffff", ink: "#0e1014", fonts: ["Cairo", "Cairo"], bar: "#ffffff", accent: "#0e1014", on: "#ffffff", js: true, photo: "cut",
    specs: [s("best", "لشو أحسن إشي", "Best for"), n("battery", "البطارية (ساعة)", "Battery (hours)"), n("charge", "وقت الشحن (دقيقة)", "Charging (minutes)"), n("weight", "الوزن (غرام)", "Weight (grams)"), n("warranty", "الكفالة (شهر)", "Warranty (months)")] },
];
export const theme = (id: string): Theme => THEMES.find((t) => t.id === id) ?? THEMES.at(-1)!;

const FAQ_AR = "كيف أدفع؟ | نقدًا لما توصلك، أو تحويل.\nكم مدة التوصيل؟ | بتظهر لكل منطقة قبل ما تأكد الطلب.\nكيف أتابع طلبي؟ | من الرابط اللي بيظهرلك بعد الطلب.";
const FAQ_EN = "How do I pay? | In cash when it arrives, or by transfer.\nHow long is delivery? | You see it for your area before you confirm.\nHow do I follow my order? | From the link you get after ordering.";
/** The first page of a new shop: the template's own order of parts, with nothing in it that may be untrue for this owner. */
export function starterHome(t: Theme): Section[] {
  return structuredClone(HOMES[t.id]).map((x): Section => {
    if (x.type === "hero") { const { spots: _, ...rest } = x; return rest; }
    if (x.type === "story") return { ...x, title_ar: "مين إحنا", title_en: "Who we are", text_ar: "", text_en: "" };
    if (x.type === "promises") return { ...x, items_ar: "بتدفع لما توصلك | افحصها أول\nالسعر النهائي قبل التأكيد | مع التوصيل\nرقمنا بكل صفحة | ومنردّ بنفس اليوم", items_en: "Pay when it arrives | Check it first\nThe final price before you confirm | Delivery included\nOur number on every page | We answer the same day" };
    if (x.type === "faq") return { ...x, title_ar: "قبل ما تطلب", title_en: "Before you order", items_ar: FAQ_AR, items_en: FAQ_EN };
    return x;
  });
}
export const FUNNEL_LAYOUTS: Record<string, { name: [string, string]; fits: [string, string] }> = {
  direct: { name: ["مباشر", "Direct"], fits: ["منتج معروف، الزبون جاهز يطلب", "A known product, the buyer is ready"] },
  story: { name: ["قصة", "Story"], fits: ["منتج بيحتاج شرح: مشكلة ثم حل", "A product that needs explaining"] },
  bundle: { name: ["حزم", "Bundles"], fits: ["بيع قطعتين وثلاث بسعر أوفر", "Sell two or three at a better price"] },
  box: { name: ["صندوق الطلب", "Order box"], fits: ["النموذج جنب الصورة من أول لحظة، ومعه قبل وبعد وخطوات", "The form sits beside the picture from the first second"] },
  column: { name: ["عمود واحد", "One column"], fits: ["بكج أو مجموعة، والزبون جاي من الموبايل", "A set of things, for buyers on phones"] },
  compare: { name: ["مقارنة", "Comparison"], fits: ["منتجك أحسن من البديل", "Your product beats the alternative"] },
};
/** Black or white text, whichever is easier to read on a colour. */
export function readable(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b; return light > 0.21 ? "#111111" : light > 0.179 ? "#000000" : "#ffffff"; // always at least 4.5 to 1
}
