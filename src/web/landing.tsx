/** The main page. It lets a shop owner try the thing itself: name your shop, and see it as eight different shops. */
import { Html, type C } from "./http.tsx";
import { asset, fontHref } from "./assets.ts";
import { THEMES } from "../themes/index.ts";
import { PLANS, TRIAL_DAYS } from "../modules/plans.ts";
import { money } from "../core/util.ts";

const TRADE: Record<string, [string, string]> = { oud: ["عطور", "perfume"], haraka: ["أحذية", "shoes"], rukn: ["أثاث", "furniture"], bunn: ["قهوة", "coffee"], dahab: ["دهب", "jewellery"], waraq: ["كتب", "books"], khudra: ["خضار", "groceries"], jumla: ["جملة", "wholesale"] };
/** Pictures that make each scene, back to front. */
const SCENE: Record<string, string[]> = { oud: ["oud/ward"], haraka: ["haraka/green"], rukn: ["rukn/room"], bunn: ["bunn/hero"], dahab: ["dahab/emerald", "dahab/garnet", "dahab/amber"], waraq: ["waraq/hero"], khudra: ["khudra/mango", "khudra/watermelon", "khudra/strawberry"], jumla: ["jumla/tape", "jumla/gloves", "jumla/totes", "jumla/mallet"] };

export function Landing({ c, demo }: { c: C; demo: (id: string) => string }) {
  const { t, lang } = c.var, order = Object.keys(TRADE), other = lang === "ar" ? "en" : "ar";
  const ask = (id: string) => <form class="ask" action="/signup"><input name="shop" required maxlength={40} placeholder={t("اسم محلك", "Your shop's name")} aria-label={t("اسم محلك", "Your shop's name")} autocomplete="off" data-name /><input type="hidden" name="theme" value={id} data-theme /><button>{t("افتحه", "Open it")}</button></form>;
  return <Html lang={lang} title={t("كلشي | محلك على الإنترنت، وحساباته وزبائنه معه", "Kolshi | Your shop online, with its books and buyers")} bar="#17204a" css={[...new Set(["IBM Plex Sans Arabic", "Aref Ruqaa", ...THEMES.map((x) => x.fonts[0])])].map(fontHref).concat(asset("landing.css"))} js={[asset("landing.js")]}>
    <a class="skip" href="#main">{t("انتقل للمحتوى", "Skip to content")}</a>
    <header class="head"><a class="logo" href="/"><img src="/assets/icon.svg" alt="" width="34" height="34" />{t("كلشي", "Kolshi")}</a><nav><a href={`?lang=${other}`} lang={other}>{other === "en" ? "English" : "عربي"}</a><a href="/login">{t("دخول", "Log in")}</a></nav></header>
    <main id="main">
      <section class="stage" data-stage aria-label={t("شوف محلك بثمانية أشكال", "See your shop in eight looks")}>
        {order.map((id, i) => <input type="radio" name="trade" id={`t-${id}`} value={id} checked={i === 0} aria-label={t(...TRADE[id])} />)}
        <div class="scenes" aria-hidden="true">{order.map((id) => <div class={`scene c-${id} f-${id}`}>{SCENE[id].map((src, k) => <img src={`/assets/demo/${src}.webp`} alt="" class={`p${k}`} fetchpriority={id === "oud" ? "high" : "low"} decoding="async" />)}<b class="sign" data-sign data-empty={t(THEMES.find((x) => x.id === id)!.name[0], THEMES.find((x) => x.id === id)!.name[1])}>{t(THEMES.find((x) => x.id === id)!.name[0], THEMES.find((x) => x.id === id)!.name[1])}</b></div>)}</div>
        <div class="front"><h1><span>{t("بدّي محل", "I want a shop for")}</span> <span class="words">{order.map((id) => <em class={`w-${id} f-${id}`}>{t(...TRADE[id])}</em>)}</span></h1>{ask("oud")}<p>{t(`${TRIAL_DAYS} يوم ببلاش، بدون بطاقة. بتبيع اليوم، والزبون بيدفع عند الاستلام.`, `${TRIAL_DAYS} days free, no card. Start selling today, and buyers pay on delivery.`)}</p></div>
        <div class="trades">{order.map((id) => <label for={`t-${id}`} class={`l-${id}`}>{t(...TRADE[id])}</label>)}{order.map((id) => demo(id) && <a class={`live v-${id}`} href={demo(id)} target="_blank" rel="noopener">{t("ادخل المحل وجرّبه", "Walk into this shop")}</a>)}</div>
      </section>

      <section class="one"><div><h2>{t("طلب واحد. ولا رقم بتكتبه بإيدك.", "One order. Not one number typed by hand.")}</h2><p>{t("الزبون كبس «أكّد الطلب». هاد كل اللي صار بعدها، لحاله:", "A buyer pressed “Place order”. This is what happened next, by itself:")}</p></div>
        <article class="slip"><header><b>1046</b><time>{t("اليوم، 4:12", "Today, 4:12")}</time></header><strong>{t("سارة، عمّان", "Sara, Amman")}</strong><p>{t("أكل بيتنا × 1", "The cookbook × 1")}</p><p class="sum"><span>{t("المطلوب", "To collect")}</span><b>{money(16000, "JOD", lang)}</b></p></article>
        <ol>{[[t("المخزون", "Stock"), t("19 صارت 18", "19 became 18")], [t("الفاتورة", "Invoice"), t("انعملت، برقم متسلسل", "Made, with its own number")], [t("عند المندوب", "With the courier"), money(16000, "JOD", lang)], [t("ربحك من الطلب", "Your profit on it"), money(4200, "JOD", lang)], [t("دفتر الزبائن", "Your buyer list"), t("سارة، ثالث طلب", "Sara, third order")]].map(([a, b]) => <li><span>{a}</span><b>{b}</b></li>)}</ol></section>

      <section class="instead"><h2>{t("اليوم إنت بتشغّل محلك بـ", "Today you run your shop with")}</h2><ul>{[t("متجر بالإنجليزي", "a store in another language"), t("برنامج محاسبة", "an accounting program"), t("إكسل للمخزون", "a stock spreadsheet"), t("دفتر للمندوب", "a notebook for the courier"), t("واتساب للزبائن", "chats for your buyers"), t("وحسبة آخر الشهر", "and a long night of sums at month end")].map((x) => <li><s>{x}</s></li>)}</ul><p>{t("كلشي بيعملهم كلهم. ومن موبايلك.", "Kolshi does all of it. From your phone.")}</p></section>

      <section class="price" id="price"><h2>{t("كم بيكلّف؟", "What does it cost?")}</h2><p>{t("أول طلبين أو ثلاثة بالشهر بيغطّوه. وما بناخد نسبة من مبيعاتك.", "Two or three orders a month cover it. And we take no share of your sales.")}</p>
        <div>{PLANS.map((p) => <article><h3>{t(...p.name)}</h3><b class="big">{money(p.price, "JOD", lang)}<small>{t(" بالشهر", " a month")}</small></b><p>{t(...p.fits)}</p><ul>{p.gets.map((g) => <li>{t(...g)}</li>)}</ul></article>)}</div>
        <p class="vow"><strong>{t("إذا ما بعت ولا طلب بأول شهر مدفوع، منرجعلك حقه.", "If you make no sale in your first paid month, we return its price.")}</strong> {t("بتطلبها من لوحة التحكم، بدون أسئلة.", "Ask for it from your panel. No questions.")}</p></section>

      <section class="doubts"><h2>{t("اللي ببالك هلأ", "What you are thinking now")}</h2><div>{[
        [t("أنا مش شاطر بالكمبيوتر.", "I am not good with computers."), t("إذا بتعرف تبعت صورة عالواتساب، بتعرف تضيف منتج: صورة، اسم، سعر. والباقي بنسألك عنه بالعربي، سؤال سؤال.", "If you can send a photo in a chat, you can add a product: photo, name, price. We ask for the rest in plain words, one question at a time.")],
        [t("عندي متجر على شوبيفاي أو ووكومرس.", "I already have a Shopify or WooCommerce store."), t("نزّل ملف المنتجات من هناك وارفعه هون. بتنتقل الأسماء والأسعار والكميات بخطوة وحدة.", "Download your products file there and upload it here. Names, prices and quantities move in one step.")],
        [t("زبايني ما بيدفعوا بالبطاقة.", "My buyers do not pay by card."), t("الدفع عند الاستلام هو الأساس عنا، مش خيار مخفي. وبنعلّملك على اللي رفض يستلم قبل، قبل ما تشحنله.", "Cash on delivery comes first here. And we mark buyers who refused a delivery before, so you know before you ship.")],
        [t("شو بيصير ببياناتي إذا بطّلت؟", "What happens to my data if I leave?"), t("بتنزّل كل شي بملفات بتفتح بإكسل: المنتجات والطلبات والزبائن والحسابات. وبتمسح حسابك بإيدك.", "You download everything as files that open in Excel: products, orders, buyers and accounts. And you delete the account yourself.")],
      ].map(([a, b]) => <details><summary>{a}</summary><p>{b}</p></details>)}</div></section>

      <section class="last"><h2>{t("شو بدّك تسمّيه؟", "What will you call it?")}</h2>{ask("haraka")}<p>{t(`${TRIAL_DAYS} يوم ببلاش. ما بنطلب بطاقة، وما بيتجدّد لحاله.`, `${TRIAL_DAYS} days free. We ask for no card, and nothing renews by itself.`)}</p></section>
    </main></Html>;
}
