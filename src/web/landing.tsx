/** The first page. One job: a shop owner understands what this is in one look, and types the shop's name. */
import type { C } from "./http.tsx";
import { THEMES } from "../themes/index.ts";
import { PLANS } from "../modules/plans.ts";
import { money } from "../core/util.ts";
import { Ask, Doubts, Free, Last, Photo, Shell, type Two } from "./site.tsx";

/** One order, written three times by itself. */
type Row = [label: [string, string], value: [string, string] | number, big?: boolean];
const COPIES: { name: [string, string]; rows: Row[] }[] = [
  { name: ["نسخة الزبون", "Buyer's copy"], rows: [[["الزبون", "Buyer"], ["سارة، عمّان", "Sara, Amman"]], [["الصنف", "Item"], ["جزدان جلد × 1", "Leather wallet × 1"]], [["السعر", "Price"], 25000], [["التوصيل", "Delivery"], 2000], [["عند الاستلام", "On delivery"], 27000, true]] },
  { name: ["نسخة حساباتك", "Your books' copy"], rows: [[["كلفتها عليك", "It cost you"], 11000], [["أجرة المندوب", "Courier's fee"], 2000], [["عند المندوب إلك", "Courier owes you"], 27000], [["باقي بالمخزون", "Left in stock"], ["18 حبّة", "18 pieces"]], [["ربحك", "Your profit"], 14000, true]] },
  { name: ["نسخة ملف الزبون", "The buyer's file"], rows: [[["طلباتها قبل", "Orders before"], ["3، استلمتهم كلهم", "3, all accepted"]], [["إجت من", "Came from"], ["إعلان إنستغرام", "An Instagram ad"]], [["بتحب", "Likes"], ["الجلد الطبيعي", "Natural leather"]], [["ذكّرها", "Remind her"], ["بعد 30 يوم", "In 30 days"]], [["رح تستلم؟", "Will she accept?"], ["غالبًا نعم", "Most likely"], true]] },
];


const DAY: { when: Two; name: Two; text: Two; photo: string; alt: Two; shot: string; to: string }[] = [
  { when: ["الصبح", "Morning"], name: ["شوف شو انطلب بالليل", "See what was ordered overnight"], text: ["كل طلب بطاقة. اسحبها لما تجهّزها، والمخزون والفاتورة بيمشوا معها.", "Each order is a card. Drag it when it is packed, and stock and invoice move with it."], photo: "parcels", alt: ["طرد مسكّر وعليه ملصق الشحن", "A closed parcel with its shipping label"], shot: "board", to: "deliver" },
  { when: ["الظهر", "Midday"], name: ["سلّم المندوب، واعرف شو عليه", "Hand over to the courier, and know what they owe"], text: ["كل طلب طلع مكتوب على المندوب بمبلغه. لما يحاسبك، بتعلّم عليه.", "Every order that leaves is written against the courier with its amount. Tick it when they pay."], photo: "van", alt: ["مندوب بيرتّب الكراتين بسيارة التوصيل", "A courier arranging boxes in the van"], shot: "settle", to: "deliver" },
  { when: ["آخر اليوم", "Closing time"], name: ["اعرف كم ربحت، مش كم بعت", "Know what you earned, not what you sold"], text: ["الربح بعد البضاعة والتوصيل والإعلانات. بدون ما تفتح إكسل.", "Profit after goods, delivery and ads, without opening a spreadsheet."], photo: "sums", alt: ["فواتير وآلة حاسبة على المكتب", "Receipts and a calculator on a desk"], shot: "reports", to: "count" },
];
const SHOWN = ["rukn", "bunn", "oud", "hala"];

export function Landing({ c, demo }: { c: C; demo: (id: string) => string }) {
  const { t, lang } = c.var, jod = (v: number) => money(v, "JOD", lang), look = (id: string) => THEMES.find((x) => x.id === id)!;
  return <Shell c={c} on="/" title={t("متجرك وحساباته وزبائنه بمكان واحد", "Your shop, its books and its buyers in one place")} desc={t("افتح متجر إلكتروني معه المحاسبة والمخزون وملفات الزبائن. 14 يوم ببلاش.", "Open an online shop with accounting, stock and buyers' files. 14 days free.")} fonts={["Aref Ruqaa"]} js="site.js">
    <section class="hero"><div class="pitch"><h1>{t("متجرك، وحساباته، وزبائنه. بمكان واحد.", "Your shop, its books and its buyers. In one place.")}</h1><p>{t("افتح متجر حلو بدقائق. وكل طلب بيكتب فاتورته، وبينقص المخزون، وبيحسب ربحك لحاله.", "Open a good-looking shop in minutes. Every order then writes its invoice, takes from stock, and works out your profit by itself.")}</p><Ask c={c} /><Free c={c} /></div>
      <Photo c={c} now name="leather" alt={t("حرفي بيفرد رول جلد طبيعي على الطاولة", "A craftsman rolling out natural leather on a table")} /></section>

    <section class="once" aria-labelledby="oh"><header><h2 id="oh">{t("طلب واحد، بينكتب ثلاث مرات", "One order, written three times")}</h2><p>{t("مثل دفتر الفواتير اللي بتعرفه. بس ولا نسخة بتكتبها بإيدك.", "Like the invoice book you know, except you write none of the copies.")}</p></header>
      <ol>{COPIES.map((k, i) => <li class={`copy k${i}`}><h3>{t(...k.name)}<i>1046</i></h3><dl>{k.rows.map(([l, v, big]) => <div class={big ? "big" : undefined}><dt>{t(...l)}</dt><dd>{typeof v === "number" ? <bdi>{jod(v)}</bdi> : t(...v)}</dd></div>)}</dl></li>)}</ol></section>

    <section class="some" aria-labelledby="sh"><header><h2 id="sh">{t("محلك إله شكله", "Your shop, with its own face")}</h2><p>{t("الأثاث بيتقاس، والقهوة بتنشمّ، والحلو بينختار حبة حبة. فكل قالب بيبيع بطريقته.", "Furniture is measured, coffee is chosen by taste, sweets are picked one by one. So each template sells its own way.")}</p><a class="more" href="/templates">{t("شوف القوالب الاثنعش", "See all twelve templates")}</a></header>
      <ul>{SHOWN.map((id) => <li><a href={demo(id) || "/templates"} target={demo(id) ? "_blank" : undefined} rel="noopener"><img src={`/assets/demo/shots/${id}.webp`} alt="" loading="lazy" decoding="async" width="960" height="2200" /><b>{t(...look(id).name)}</b><span>{t(...look(id).fits)}</span></a></li>)}</ul></section>

    <section class="day" aria-labelledby="dh"><h2 id="dh">{t("يوم بالمحل", "A day in the shop")}</h2>
      {DAY.map((d) => <article><Photo c={c} name={d.photo} alt={t(...d.alt)} /><div class="say"><small>{t(...d.when)}</small><h3>{t(...d.name)}</h3><p>{t(...d.text)}</p><a class="more" href={`/features#${d.to}`}>{t("كيف بيشتغل", "How it works")}</a></div><img class="real" src={`/assets/demo/shots/j-${d.shot}.webp`} alt={t("الشاشة الحقيقية من لوحة التحكم", "The real screen in the panel")} loading="lazy" decoding="async" width="1920" height="1200" /></article>)}</section>

    <section class="cost" aria-labelledby="ch"><header><h2 id="ch">{t("كم بيكلّف؟", "What does it cost?")}</h2><p>{t("سعر ثابت بالشهر. ما بناخد نسبة من مبيعاتك.", "A fixed monthly price. We take no share of your sales.")}</p><a class="more" href="/pricing">{t("قارن الخطط", "Compare plans")}</a></header>
      <ul>{PLANS.map((p) => <li><b>{t(...p.name)}</b><span>{t(...p.fits)}</span><strong><bdi>{jod(p.price)}</bdi></strong></li>)}</ul></section>
    <Doubts c={c} />
    <Last c={c} />
  </Shell>;
}
