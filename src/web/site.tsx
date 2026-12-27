/** The public site around the first page: templates, what it does, prices and picture credits. One menu everywhere. */
import { Logo } from "./logo.tsx";
import type { Child } from "hono/jsx";
import { Html, type C } from "./http.tsx";
import { asset, fontHref } from "./assets.ts";
import { THEMES } from "../themes/index.ts";
import { SHOPS } from "../themes/samples.ts";
import { PLANS, TRIAL_DAYS } from "../modules/plans.ts";
import { money } from "../core/util.ts";
import CREDITS from "./credits.json" with { type: "json" };

export type Two = [string, string];
const MENU: [string, Two][] = [["/templates", ["القوالب", "Templates"]], ["/features", ["شو فيه", "Features"]], ["/pricing", ["الأسعار", "Pricing"]]];

export function Shell({ c, title, desc, on, fonts = [], js, children }: { c: C; title: string; desc: string; on: string; fonts?: string[]; js?: string; children?: Child }) {
  const { t, lang } = c.var, other = lang === "ar" ? "en" : "ar";
  const links = MENU.map(([h, n]) => <a href={h} aria-current={h === on ? "page" : undefined}>{t(...n)}</a>);
  return <Html lang={lang} title={`${title} | ${t("ورق", "Waraq")}`} bar="#ffffff" css={[...new Set(["IBM Plex Sans Arabic", "Alexandria", ...fonts])].map(fontHref).concat(asset("site.css"))} js={js ? [asset(js)] : []} head={<meta name="description" content={desc} />}>
    <a class="skip" href="#main">{t("انتقل للمحتوى", "Skip to content")}</a>
    <header class="head"><a class="logo" href="/" aria-label={t("ورق", "Waraq")}><Logo lang={lang} size={34} /></a>
      <nav aria-label={t("القائمة", "Menu")}>{links}</nav>
      <div><a class="in" href="/login">{t("دخول", "Log in")}</a><a class="go" href="/signup">{t("افتح متجرك", "Open your shop")}</a></div></header>
    <main id="main">{children}</main>
    <footer class="foot"><p><b><Logo lang={lang} size={34} /></b>{t("متجر وحسابات وزبائن، لأصحاب المحلات.", "Shop, books and buyers, for shop owners.")}</p><nav aria-label={t("روابط", "Links")}>{links}<a href="/credits">{t("أصحاب الصور", "Photo credits")}</a></nav><nav aria-label={t("حسابك", "Account")}><a href="/signup">{t("افتح متجرك", "Open your shop")}</a><a href="/login">{t("دخول", "Log in")}</a><a href={`?lang=${other}`} lang={other}>{other === "en" ? "English" : "عربي"}</a></nav></footer>
  </Html>;
}
/** The one thing every page leads to: type the shop's name and start. */
export const Ask = ({ c, theme = "oud" }: { c: C; theme?: string }) => { const { t } = c.var; return <form class="ask" action="/signup"><input name="shop" required maxlength={40} placeholder={t("اسم محلك", "Your shop's name")} aria-label={t("اسم محلك", "Your shop's name")} autocomplete="off" data-name /><input type="hidden" name="theme" value={theme} /><button>{t("افتحه", "Open it")}</button></form>; };
export const Free = ({ c }: { c: C }) => <small class="free">{c.var.t(`${TRIAL_DAYS} يوم ببلاش. بدون بطاقة، وما بيتجدّد لحاله.`, `${TRIAL_DAYS} days free. No card, and nothing renews by itself.`)}</small>;
/** A real photograph with its photographer underneath. */
export function Photo({ c, name, alt, cls, now, note }: { c: C; name: string; alt: string; cls?: string; now?: boolean; note?: string }) {
  const by = CREDITS.find((x) => x.file === `photos/${name}`);
  return <figure class={cls}><img src={`/assets/photos/${name}.webp`} srcset={`/assets/photos/${name}-s.webp 480w, /assets/photos/${name}-m.webp 960w, /assets/photos/${name}.webp 1800w`} sizes="(max-width:860px) 100vw, 55vw" alt={alt} width="1800" height="1200" loading={now ? "eager" : "lazy"} decoding="async" {...(now ? { fetchpriority: "high" } : {})} />{by && <figcaption>{note && <span>{note}</span>}<a href="/credits">{c.var.t("تصوير", "Photo:")} <bdi>{by.author}</bdi></a></figcaption>}</figure>;
}
export const Last = ({ c, title }: { c: C; title?: string }) => <section class="last"><div><h2>{title ?? c.var.t("شو بدّك تسمّيه؟", "What will you call it?")}</h2><Ask c={c} /><Free c={c} /></div><Photo c={c} name="souk" alt={c.var.t("بائع بيسلّم زبون غرضه بالسوق", "A seller handing goods to a buyer in the market")} /></section>;

/* ---- templates ---- */
const KIND: [string, Two, string[]][] = [["wear", ["لبس وإكسسوار", "Clothes and accessories"], ["haraka", "zayy", "dahab"]], ["food", ["أكل وقهوة", "Food and coffee"], ["bunn", "hala", "khudra"]], ["care", ["عطور وعناية", "Perfume and care"], ["oud", "subh"]], ["home", ["بيت وأجهزة", "Home and devices"], ["rukn", "jihaz"]], ["more", ["كتب وجملة", "Books and wholesale"], ["waraq", "jumla"]]];
const PAGES: [string, Two, Two][] = [["box", ["علبة شراء", "Buy box"], ["منتج معروف، والزبون جاهز", "A known product and a ready buyer"]], ["column", ["عمود واحد", "One column"], ["منتج بسيط من إعلان", "A simple product from an ad"]], ["direct", ["مباشرة", "Direct"], ["عرض سريع بسعر واضح", "A quick offer at a clear price"]], ["story", ["قصة", "Story"], ["منتج بدّه إقناع", "A product that needs convincing"]], ["bundle", ["حزمة", "Bundle"], ["كتاب أو مجموعة", "A book or a set"]], ["compare", ["مقارنة", "Comparison"], ["في منافس معروف", "There is a known rival"]]];
export function Looks({ c, demo }: { c: C; demo: (id: string) => string }) {
  const { t, lang } = c.var, jod = (v: number) => money(v, "JOD", lang);
  return <Shell c={c} on="/templates" title={t("القوالب", "Templates")} desc={t("12 قالب لمتجرك، كل واحد مبني على طريقة شراء بضاعته.", "12 shop templates, each built around how its goods are bought.")} fonts={["El Messiri", "Kufam", "Aref Ruqaa", "Marhey"]}>
    <header class="top"><h1>{t("اختار حسب شو بتبيع", "Choose by what you sell")}</h1><p>{t("كل قالب محل كامل فيك تدخله وتطلب منه. وبتغيّره وقت ما بدّك، وبضاعتك بتضل مكانها.", "Each template is a working shop you can walk into and order from. Change it any time; your goods stay in place.")}</p></header>
    <section class="looks"><fieldset class="sift"><legend class="skip2">{t("نوع البضاعة", "Kind of goods")}</legend>{([["all", ["الكل", "All"], []], ...KIND] as typeof KIND).map(([k, n], i) => <label><input type="radio" name="kind" value={k} checked={i === 0} /><span>{t(...n)}</span></label>)}</fieldset>
      <ul>{KIND.flatMap(([k, , ids]) => ids.map((id) => { const th = THEMES.find((x) => x.id === id)!; return <li class={`is-${k}`}><a class="peek" href={demo(id) || `/signup?theme=${id}`} tabindex={-1} aria-hidden="true"><img src={`/assets/demo/shots/${id}.webp`} alt="" loading="lazy" decoding="async" width="960" height="2200" /></a><div><h2>{t(...th.name)}</h2><b>{t(...th.fits)}</b><p>{t(...th.idea)}</p><p class="do">{demo(id) && <a href={demo(id)} target="_blank" rel="noopener">{t("ادخل المحل", "Walk in")}</a>}<a href={`/signup?theme=${id}`}>{t("ابدأ فيه", "Start with it")}</a></p></div></li>; }))}</ul></section>
    <section class="six"><header><h2>{t("وصفحات للإعلانات", "And pages for your ads")}</h2><p>{t("اللي بيجي من إعلان جاي على شي واحد. ابعته على صفحة بتبيعه بس، والطلب بنفس الصفحة.", "Someone who comes from an ad came for one thing. Send them to a page that sells only that, with the order form on it.")}</p></header>
      <ul>{PAGES.map(([k, n, w]) => <li><img src={`/assets/demo/shots/${k}.webp`} alt="" loading="lazy" width="500" height="1082" /><b>{t(...n)}</b><span>{t(...w)}</span></li>)}</ul></section>
    <section class="tune" aria-labelledby="th"><div class="knobs"><h2 id="th">{t("غيّر أي شي. ما بيخرب.", "Change anything. It won't break.")}</h2><p>{t("جرّب هون: لون، خط، وشكل. وبالاستوديو بتسحب الأقسام وين ما بدك، من 29 عنصر جاهز.", "Try it here: colour, letters and shape. In the studio you drag parts wherever you want them, from 29 ready ones.")}</p>
        {([["hue", t("اللون", "Colour"), [["a", t("كحلي", "Navy")], ["b", t("عنّابي", "Burgundy")], ["c", t("أخضر", "Green")], ["d", t("مشمشي", "Apricot")], ["e", t("ليلي", "Night")]]], ["face", t("الخط", "Letters"), [["a", t("ناعم", "Soft")], ["b", t("عريض", "Heavy")], ["c", t("خطّاط", "Penned")], ["d", t("مرح", "Playful")]]], ["form", t("الشكل", "Shape"), [["a", t("حادّ", "Sharp")], ["b", t("مدوّر", "Round")], ["c", t("صورة كاملة", "Full picture")]]]] as [string, string, [string, string][]][]).map(([k, l, o]) => <fieldset class={`k-${k}`}><legend>{l}</legend>{o.map(([v, n], i) => <label><input type="radio" name={k} value={v} checked={i === 0} /><span>{n}</span></label>)}</fieldset>)}
        <a class="go" href="/signup">{t("افتح الاستوديو على محلك", "Open the studio on your own shop")}</a></div>
        <div class="mini"><header><b data-sign data-empty={t("صُبح", "Subh")}>{t("صُبح", "Subh")}</b><i></i></header><div class="pic"><img src="/assets/demo/subh/honey.webp" alt={t("قالب صابون عسل", "A bar of honey soap")} loading="lazy" width="800" height="800" /></div><div class="txt"><h3>{t("صابونة وحدة، بتكفّي شهر", "One bar lasts a month")}</h3><p>{t("صابون عسل، مقطّع باليد.", "Honey soap, cut by hand.")}</p><strong><bdi>{jod(4500)}</bdi></strong><span class="cta">{t("أضف للسلة", "Add to basket")}</span></div></div></section>
    <Last c={c} />
  </Shell>;
}

/* ---- what it does, in the order of a shop's day ---- */
interface Part { id: string; name: Two; lead: Two; photo: string; alt: Two; shot: string; things: [Two, Two][] }
const PARTS: Part[] = [
  { id: "sell", name: ["بيع", "Sell"], lead: ["متجر بتبنيه بالسحب، وصفحات للإعلانات، وكاشير للمحل.", "A shop you build by dragging, pages for ads, and a counter for your store."], photo: "shoe", alt: ["صاحبة متجر بتصوّر حذاء بالموبايل", "A shop owner taking a photo of shoes with a phone"], shot: "studio", things: [
    [["عدّل متجرك", "Edit your shop"], ["29 عنصر جاهز. اسحب، واكبس على أي كلمة لتغيّرها. كل خطوة بترجع.", "29 ready parts. Drag them, and press any word to change it. Every step can be undone."]],
    [["العروض", "Offers"], ["اشترِ 2 وخذ الثالثة، أو توصيل مجاني فوق مبلغ. السلة بتحسبها.", "Buy 2 get 1, or free delivery above a sum. The cart works it out."]],
    [["الأسعار كلها بصفحة", "All prices on one page"], ["نزّلها 10% بكبسة، شوفها، وبعدين احفظ.", "Take 10% off with one press, look, then save."]],
    [["آراء الزبائن", "Reviews"], ["بس اللي استلم طلبه بيقدر يكتب.", "Only people who received an order can write."]],
    [["الكاشير", "Counter"], ["بيبيع من نفس المخزون، وبيشتغل بدون إنترنت.", "Sells from the same stock, and works offline."]]] },
  { id: "deliver", name: ["وصّل", "Deliver"], lead: ["من أول ما يوصلك الطلب، لحد ما يرجعلك حقه من المندوب.", "From the moment an order arrives until the courier hands you its money."], photo: "van", alt: ["مندوب بيرتّب الكراتين بسيارة التوصيل", "A courier arranging boxes in the van"], shot: "board", things: [
    [["لوح الطلبات", "Orders board"], ["اسحب الطلب للعمود اللي بعده. المخزون والفاتورة بيتعدّلوا معه.", "Drag an order to the next column. Stock and invoice follow."]],
    [["رح يستلم؟", "Will they accept?"], ["بنعلّملك على اللي رفض قبل، قبل ما تشحنله.", "We mark buyers who refused before, so you know before you ship."]],
    [["الدفع عند الاستلام", "Cash on delivery"], ["بكل الخطط، وهو أول خيار مش خيار مخفي.", "On every plan, and the first choice, not a hidden one."]],
    [["حساب المندوب", "Courier's account"], ["كل شركة، شو معها من مصاريك، طلب طلب.", "What each courier holds of your money, order by order."]],
    [["بوالص الشحن", "Shipping slips"], ["اختار الطلبات واطبعها كلها مرة وحدة.", "Pick the orders and print them all at once."]]] },
  { id: "count", name: ["احسب", "Count"], lead: ["الدفاتر بتنكتب من الطلبات نفسها. إنت بس بتقرا الرقم.", "The books are written from the orders themselves. You only read the number."], photo: "sums", alt: ["فواتير وآلة حاسبة على المكتب", "Receipts and a calculator on a desk"], shot: "reports", things: [
    [["الربح الحقيقي", "Real profit"], ["بعد البضاعة والتوصيل والرواتب والإعلانات.", "After goods, delivery, salaries and ads."]],
    [["المخزون", "Stock"], ["بيحكيلك شو قرب يخلص، وكم تطلب.", "Tells you what is running out, and how much to buy."]],
    [["الفواتير", "Invoices"], ["مع ملف جوفوترة جاهز للأردن.", "With the JoFotara file ready for Jordan."]],
    [["الرواتب", "Salaries"], ["الراتب والإضافي والسلفة، وبتنزل بالمصاريف لحالها.", "Salary, extra and advances, straight into your costs."]],
    [["التقارير", "Reports"], ["أي منتج بيربح، وأي منطقة بترفض.", "Which product earns, and which area refuses."]]] },
  { id: "return", name: ["رجّع زبونك", "Bring buyers back"], lead: ["ملف لكل زبون: شو اشترى، من وين إجا، ومتى تذكّره.", "A file for every buyer: what they bought, where they came from, and when to remind them."], photo: "cup", alt: ["بائع بيناول زبون كاسة قهوة", "A seller handing a buyer a cup of coffee"], shot: "left", things: [
    [["ما كمّل طلبه", "Stopped halfway"], ["رسالته جاهزة، وسلته محفوظة برابط.", "The message is ready, and the basket waits behind a link."]],
    [["أي إعلان رابح", "Which ad pays"], ["مش مين طلب. مين استلم ودفع.", "Not who ordered. Who accepted and paid."]],
    [["رسائل واتساب", "WhatsApp messages"], ["تأكيد، شحن، وتذكير، من خطة المحل.", "Confirmation, shipping and reminders, from the Shop plan."]],
    [["ملف الزبون", "Buyer's file"], ["كل طلباته وملاحظاتك عنه بمكان واحد.", "All their orders and your notes in one place."]]] },
];
export function Features({ c }: { c: C }) {
  const { t, lang } = c.var, jod = (v: number) => money(v, "JOD", lang);
  return <Shell c={c} on="/features" title={t("شو فيه", "Features")} desc={t("المتجر والتوصيل والحسابات والزبائن، مرتّبة مثل يوم المحل.", "Shop, delivery, books and buyers, in the order of a shop's day.")} fonts={["Rakkas"]} js="site.js">
    <header class="top"><h1>{t("مرتّب مثل يومك بالمحل", "Laid out like your day in the shop")}</h1><p>{t("بتبيع، بتوصّل، بتحسب، وبترجّع زبونك. كلهم على نفس البيانات، فما بتكتب شي مرتين.", "You sell, deliver, count, and bring buyers back. All on the same records, so you never write anything twice.")}</p>
      <nav aria-label={t("أقسام الصفحة", "On this page")}>{PARTS.map((p) => <a href={`#${p.id}`}>{t(...p.name)}</a>)}<a href="#safe">{t("الأمان", "Safety")}</a></nav></header>
    {PARTS.map((p) => <section class="part" id={p.id} aria-labelledby={`h-${p.id}`}><div class="say"><h2 id={`h-${p.id}`}>{t(...p.name)}</h2><p>{t(...p.lead)}</p></div><Photo c={c} name={p.photo} alt={t(...p.alt)} /><dl>{p.things.map(([a, b]) => <div><dt>{t(...a)}</dt><dd>{t(...b)}</dd></div>)}</dl><img class="real" src={`/assets/demo/shots/j-${p.shot}.webp`} alt={t(`شاشة «${p.name[0]}» من لوحة التحكم`, `The "${p.name[1]}" screen in the panel`)} loading="lazy" decoding="async" width="1920" height="1200" /></section>)}
    <section class="live" data-live data-step="0" aria-labelledby="lh"><header><h2 id="lh">{t("محلك بيبيع. وإنت بتعرف وين كل دينار.", "Your shop sells. You know where every dinar is.")}</h2><p>{t("جرّبها بإيدك: اطلب من الموبايل، وتابع المصاري لحد ما توصلك.", "Try it yourself: order on the phone, then follow the money until it reaches you.")}</p></header>
        <div class="phone buyer"><div class="glass"><p class="shopname f-bunn">{t("بُنّ", "Bunn")}</p><img src="/assets/demo/bunn/c1.webp" alt={t("حبوب قهوة يرغا", "Yirga coffee beans")} loading="lazy" width="600" height="600" /><div class="buy"><b class="f-bunn">{t("يرغا", "Yirga")}</b><span>{t("ياسمين، خوخ، ليمون", "Jasmine, peach, lemon")}</span><strong><bdi>{jod(8500)}</bdi></strong><button type="button" data-go="1"><span>{t("اطلب، والدفع عند الاستلام", "Order, pay on delivery")}</span></button><p class="thanks">{t("وصلنا طلبك. بنتصل فيك.", "We got your order. We will call you.")}</p></div></div></div>
        <div class="desk"><div class="deskin">
          <div class="ord"><h3>{t("الطلبات", "Orders")}</h3><ul><li class="fresh"><img src="/assets/demo/bunn/c1-s.webp" alt="" loading="lazy" width="54" height="54" /><div><strong>{t("طلب 1046، إنت", "Order 1046, you")}</strong><small>{t("يرغا × 1، عمّان", "Yirga × 1, Amman")}</small></div><span class="tag">{[t("جديد", "New"), t("استلمه الزبون", "Delivered"), t("مدفوع", "Paid")].map((x, i) => <i class={`g${i + 1}`}>{x}</i>)}</span><b><bdi>{jod(10500)}</bdi></b></li>
            {([["waraq/b2-s", t("سارة، عمّان", "Sara, Amman"), 14000], ["bunn/c4-s", t("خالد، إربد", "Khaled, Irbid"), 19000]] as [string, string, number][]).map(([im, n, v]) => <li><img src={`/assets/demo/${im}.webp`} alt="" loading="lazy" width="54" height="54" /><div><strong>{n}</strong><small>{t("مبارح", "Yesterday")}</small></div><span class="tag"><i class="g0">{t("مدفوع", "Paid")}</i></span><b><bdi>{jod(v)}</bdi></b></li>)}</ul></div>
          <dl class="nums">{([["stock", t("باقي من يرغا", "Yirga left"), ["19", "18", "18", "18"]], ["sales", t("مبيعات اليوم", "Sales today"), [jod(41000), jod(51500), jod(51500), jod(51500)]], ["gain", t("ربحك من هالطلب", "Your profit on this order"), ["…", "…", jod(4400), jod(4400)]]] as [string, string, string[]][]).map(([k, l, v]) => <div class={`n-${k}`}><dt>{l}</dt><dd>{v.map((x, i) => <bdi data-at={i}>{x}</bdi>)}</dd></div>)}</dl>
          <div class="cash"><h3>{t("وين مصاريك", "Where your money is")}</h3><div class="line"><i class="m1"></i><i class="m2"></i><i class="m3"></i></div><ul>{([["m1", t("معك", "With you"), [120000, 120000, 120000, 128500]], ["m2", t("مع المندوب", "With the courier"), [31500, 31500, 42000, 31500]], ["m3", t("بضاعة على الرف", "Goods on your shelves"), [86100, 86100, 82000, 82000]]] as [string, string, number[]][]).map(([k, l, v]) => <li><i class={k}></i><span>{l}</span><b>{v.map((x, i) => <bdi data-at={i}>{jod(x)}</bdi>)}</b></li>)}</ul></div>
          <p class="told" aria-live="polite">{[t("بيستنى أول كبسة منك.", "Waiting for your first press."), t("وصلك الطلب، وانحجزت الحبّة من المخزون لحالها.", "The order arrived, and one bag was set aside by itself."), t("انعملت الفاتورة، وانكتب المبلغ على المندوب.", "The invoice was made, and the money is written on the courier."), t("المبلغ صار معك، بعد أجرة المندوب. ولا رقم كتبته بإيدك.", "The money is with you, after the courier's fee. You typed no number.")].map((x, i) => <span data-at={i}>{x}</span>)}</p>
          <div class="acts"><button type="button" data-go="2" class="b1">{t("وصّله المندوب", "The courier delivered it")}</button><button type="button" data-go="3" class="b2">{t("استلمت المصاري من المندوب", "The courier paid me")}</button><button type="button" data-go="0" class="b3">{t("من أول", "Start again")}</button><a href="/pricing" class="b3">{t("كم بيكلّف؟", "What does it cost?")}</a></div>
        </div></div></section>
    <section class="safe" id="safe" aria-labelledby="h-safe"><h2 id="h-safe">{t("الأمان", "Safety")}</h2><dl>{([[["كل محل لحاله", "Every shop apart"], ["بيانات كل متجر مفصولة بقاعدة البيانات نفسها، مش بس بالشاشة.", "Each shop's records are separated inside the database itself, not only on screen."]], [["دخول بخطوتين", "Two-step log in"], ["رمز من هاتفك فوق كلمة المرور.", "A code from your phone on top of the password."]], [["كل موظف وصلاحيته", "Each helper's limits"], ["اللي عالكاشير ما بيشوف أرباحك.", "The person at the counter does not see your profit."]], [["بياناتك إلك", "Your data is yours"], ["بتنزّلها كلها بملفات بتفتح بإكسل، وبتمسح حسابك بإيدك.", "Download all of it as files that open in Excel, and delete the account yourself."]]] as [Two, Two][]).map(([a, b]) => <div><dt>{t(...a)}</dt><dd>{t(...b)}</dd></div>)}</dl></section>
    <Last c={c} />
  </Shell>;
}

/* ---- prices ---- */
/** Facts from the companies' own pages, read on the date under the table. Rows where we are behind stay in. */
const VERSUS: { q: [string, string]; us: [string, string]; win?: boolean; them: [string, string][] }[] = [
  { q: ["صفحة بتبيع شي واحد", "A page that sells one thing"], us: ["جاهزة، 6 أشكال", "Built in, 6 shapes"], win: true, them: [["بتطبيق أو بتعديل القالب", "With an app or theme edits"], ["بباقة 299 ر.س", "On the 299 SAR plan"], ["جاهزة", "Built in"]] },
  { q: ["محاسبة كاملة", "Full accounting"], us: ["جاهزة", "Built in"], win: true, them: [["ببرنامج ثاني مربوط", "Another program, connected"], ["بتطبيق، من باقة 299 ر.س", "An app, from the 299 SAR plan"], ["مش مذكورة", "Not mentioned"]] },
  { q: ["الدفع عند الاستلام", "Cash on delivery"], us: ["بكل الباقات", "On every plan"], win: true, them: [["موجود", "Available"], ["من باقة 99 ر.س", "From the 99 SAR plan"], ["موجود، برسوم حسب الباقة", "Available, with a fee by plan"]] },
  { q: ["نسبة من مبيعاتك", "A share of your sales"], us: ["ولا قرش", "None"], win: true, them: [["رسوم إذا ما استعملت دفعهم", "A fee if you do not use their payments"], ["ولا قرش", "None"], ["0.5% إلى 1.5%", "0.5% to 1.5%"]] },
  { q: ["أرخص باقة", "Cheapest plan"], us: ["9 د.أ بالشهر", "9 JOD a month"], them: [["حسب بلدك", "Depends on your country"], ["ببلاش، بمزايا أقل", "Free, with fewer tools"], ["9.99 دولار بالشهر", "$9.99 a month"]] },
  { q: ["تطبيقات من شركات ثانية", "Apps from other companies"], us: ["لسا ما في", "Not yet"], them: [["آلاف", "Thousands"], ["موجودة", "Available"], ["موجودة", "Available"]] },
];
const EACH: [Two, (string | Two | boolean)[]][] = [
  [["عدد المنتجات", "Products"], PLANS.map((p) => p.products.toLocaleString("en"))], [["عدد الأشخاص", "People"], PLANS.map((p) => String(p.team))],
  [["القوالب الاثنعش وصفحات البيع", "All twelve templates and sales pages"], [true, true, true]], [["الدفع عند الاستلام", "Cash on delivery"], [true, true, true]], [["المخزون والربح والفواتير", "Stock, profit and invoices"], [true, true, true]], [["ملفات الزبائن والعروض والآراء", "Buyers' files, offers and reviews"], [true, true, true]],
  [["كاشير بدون إنترنت", "Counter that works offline"], [false, true, true]], [["دومينك الخاص", "Your own domain"], [false, true, true]], [["واتساب تلقائي", "Automatic WhatsApp"], [false, true, true]], [["مخازن وفروع", "Stores and branches"], [false, false, true]], [["عروض أسعار للجملة", "Wholesale quotes"], [false, false, true]],
];
export function Pricing({ c }: { c: C }) {
  const { t, lang } = c.var, jod = (v: number) => money(v, "JOD", lang), tick = (v: string | Two | boolean) => v === true ? <><span aria-hidden="true">✓</span><span class="skip2">{t("موجود", "Included")}</span></> : v === false ? <><span aria-hidden="true" class="no">–</span><span class="skip2">{t("مش موجود", "Not included")}</span></> : typeof v === "string" ? <bdi>{v}</bdi> : t(...v);
  return <Shell c={c} on="/pricing" title={t("الأسعار", "Pricing")} desc={t("3 خطط، من 9 دنانير بالشهر. بدون نسبة من مبيعاتك.", "3 plans from 9 JOD a month. No share of your sales.")}>
    <header class="top"><h1>{t("سعر ثابت، ومبيعاتك إلك", "A fixed price. Your sales stay yours")}</h1><p>{t(`جرّب كل شي ${TRIAL_DAYS} يوم ببلاش، وبعدها اختار. وإذا دفعت سنة، بتدفع حق 10 شهور.`, `Try everything free for ${TRIAL_DAYS} days, then choose. Pay for a year and you pay for 10 months.`)}</p></header>
    <section class="plans"><table><caption class="skip2">{t("مقارنة الخطط", "Plans compared")}</caption><thead><tr><td></td>{PLANS.map((p) => <th scope="col"><b>{t(...p.name)}</b><span>{t(...p.fits)}</span><strong><bdi>{jod(p.price)}</bdi><small>{t("بالشهر", "a month")}</small></strong></th>)}</tr></thead><tbody>{EACH.map(([n, v]) => <tr><th scope="row">{t(...n)}</th>{v.map((x) => <td>{tick(x)}</td>)}</tr>)}</tbody></table>
      <p class="vow"><b>{t("إذا ما بعت ولا طلب بأول شهر مدفوع، منرجعلك حقه.", "If you make no sale in your first paid month, we return its price.")}</b> {t("بتطلبها من لوحة التحكم.", "Ask for it from your panel.")}</p><p><a class="go" href="/signup">{t("ابدأ ببلاش", "Start free")}</a></p></section>
    <section class="versus" aria-labelledby="vh"><h2 id="vh">{t("وعند غيرنا؟", "And elsewhere?")}</h2><p>{t("كلهم شركات قوية، وفي أشياء سبقونا فيها.", "They are strong companies, and ahead of us in places.")}</p>
        <div class="tablebox" tabindex={0} role="region" aria-labelledby="vh"><table><thead><tr><td></td><th scope="col">{t("ورق", "Waraq")}</th><th scope="col">Shopify</th><th scope="col">{t("سلة", "Salla")}</th><th scope="col">Lightfunnels</th></tr></thead><tbody>{VERSUS.map((v) => <tr><th scope="row">{t(...v.q)}</th><td class={v.win ? "us win" : "us"}>{t(...v.us)}</td>{v.them.map((x) => <td>{t(...x)}</td>)}</tr>)}</tbody></table></div>
        <p class="src">{t("من صفحاتهم الرسمية يوم 27 كانون الأول 2026، وممكن تتغيّر:", "From their own pages on 27 December 2026. They may change:")} {([[t("Shopify، المحاسبة", "Shopify, accounting"), "https://www.shopify.com/blog/small-business-accounting-tools"], [t("Shopify، الأسعار", "Shopify, prices"), "https://www.shopify.com/pricing"], [t("سلة", "Salla"), "https://salla.com/plans"], ["Lightfunnels", "https://www.lightfunnels.com/pricing"], [t("سلة، الملخّص اليومي", "Salla, daily summary"), "https://help.salla.sa/"], [t("دفترة", "Daftra"), "https://www.daftra.com/en/features/all_features"]] as const).map(([n, h]) => <a href={h} target="_blank" rel="noopener nofollow">{n}</a>)}</p></section>
    <Doubts c={c} />
    <Last c={c} />
  </Shell>;
}
export const Doubts = ({ c }: { c: C }) => { const { t } = c.var; return <section class="doubts"><h2>{t("اللي ببالك هلأ", "What you are thinking now")}</h2><div>{[
        [t("أنا مش شاطر بالكمبيوتر.", "I am not good with computers."), t("إذا بتعرف تبعت صورة عالواتساب، بتعرف تضيف منتج: صورة، اسم، سعر. والباقي بنسألك عنه بالعربي، سؤال سؤال.", "If you can send a photo in a chat, you can add a product: photo, name, price. We ask for the rest in plain words, one question at a time.")],
        [t("عندي متجر على شوبيفاي أو ووكومرس.", "I already have a Shopify or WooCommerce store."), t("نزّل ملف المنتجات من هناك وارفعه هون. بتنتقل الأسماء والأسعار والكميات بخطوة وحدة.", "Download your products file there and upload it here. Names, prices and quantities move in one step.")],
        [t("زبايني ما بيدفعوا بالبطاقة.", "My buyers do not pay by card."), t("الدفع عند الاستلام هو الأساس عنا، مش خيار مخفي. وبنعلّملك على اللي رفض يستلم قبل، قبل ما تشحنله.", "Cash on delivery comes first here. And we mark buyers who refused a delivery before, so you know before you ship.")],
        [t("شو بيصير ببياناتي إذا بطّلت؟", "What happens to my data if I leave?"), t("بتنزّل كل شي بملفات بتفتح بإكسل: المنتجات والطلبات والزبائن والحسابات. وبتمسح حسابك بإيدك.", "You download everything as files that open in Excel: products, orders, buyers and accounts. And you delete the account yourself.")],
      ].map(([a, b]) => <details><summary>{a}</summary><p>{b}</p></details>)}</div></section> };

/* ---- who took the pictures ---- */
export function Credits({ c }: { c: C }) {
  const { t } = c.var, group = (own: boolean) => CREDITS.filter((x) => (x.src === "pexels") === own);
  return <Shell c={c} on="/credits" title={t("أصحاب الصور", "Photo credits")} desc={t("صور حقيقية بعدسة مصوّرين.", "The photographers whose pictures are on this site.")}>
    <header class="top"><h1>{t("أصحاب الصور", "Photo credits")}</h1><p>{t("هاي صور حقيقية سمحوا أصحابها باستعمالها. قصّيناها وصغّرناها، وشلنا خلفية بعضها.", "These are real photographs whose authors allow reuse. We cropped and resized them, and removed some backgrounds.")}</p></header>
    <section class="names"><ul>{group(true).map((x) => <li><img src={`/assets/${x.file}-s.webp`} alt="" width="96" height="72" loading="lazy" /><span><b><bdi>{x.author}</bdi></b><a href={x.url} target="_blank" rel="noopener nofollow"><bdi>{x.title}</bdi></a></span></li>)}</ul>
      <p>{t("كلها من Pexels، حسب", "All from Pexels, under")} <a href="https://www.pexels.com/license/" target="_blank" rel="noopener">{t("رخصتها", "its licence")}</a>. {t(`وصور ${group(false).length} قطعة أثاث وجهاز، وبضاعة باقي المحلات، من`, `Pictures of ${group(false).length} pieces of furniture and devices, and the goods in the other shops, come from`)} <a href="https://amazon-berkeley-objects.s3.amazonaws.com/index.html" target="_blank" rel="noopener">Amazon Berkeley Objects</a> {t("برخصة", "under")} <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. {t("أغلفة الكتب من تصميمنا.", "The book covers are our own.")}</p></section>
  </Shell>;
}
