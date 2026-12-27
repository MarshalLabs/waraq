// Pictures of the running shops for the main page. Needs the sample shops on port 4000.
import { chromium } from "playwright"; import sharp from "sharp";
const out=new URL("../public/demo/shots/",import.meta.url).pathname,b=await chromium.launch({executablePath:process.env.CHROME||undefined,args:["--no-sandbox","--hide-scrollbars"]});
const go=async(p,u)=>{await p.goto("http://localhost:4000"+u,{waitUntil:"networkidle"});await p.addStyleTag({content:"html{scrollbar-gutter:auto!important}.rail{height:100%!important}"});await p.evaluate(async()=>{for(let y=0;y<document.body.scrollHeight&&y<6000;y+=500){scrollTo(0,y);await new Promise(r=>setTimeout(r,50));}scrollTo(0,0);await new Promise(r=>setTimeout(r,250));});};
const d=await b.newPage({viewport:{width:1280,height:800},reducedMotion:"reduce",bypassCSP:true});
for(const [n,s] of Object.entries({oud:"layl",rukn:"rukn",waraq:"maktabti",bunn:"bunn",dahab:"dahab",khudra:"khudra",jumla:"jumla",haraka:"haraka",zayy:"zayy",hala:"hala",subh:"subh",jihaz:"jihaz"})){await go(d,"/s/"+s);const h=Math.min(3000,await d.evaluate(()=>document.body.scrollHeight));const f=await d.screenshot({fullPage:true,clip:{x:0,y:0,width:1280,height:h}});await sharp(f).resize(960).webp({quality:72}).toFile(out+n+".webp");}
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,reducedMotion:"reduce",bypassCSP:true}),m=await c.newPage();
for(const [n,u] of Object.entries({direct:"/s/haraka/f/layl",story:"/s/layl/f/anbar",bundle:"/s/maktabti/f/akl",compare:"/s/rukn/f/madar",box:"/s/subh/f/zaytoun",column:"/s/hala/f/azoumeh"})){await go(m,u);await sharp(await m.screenshot()).resize(500).webp({quality:76}).toFile(out+n+".webp");}
await m.goto("http://localhost:4000/login");await m.fill("[name=email]","demo@maktabti.example");await m.fill("[name=password]",process.env.DEMO_PASSWORD);await m.click("button.big");await m.waitForURL("**/app");await m.waitForTimeout(600);await sharp(await m.screenshot()).resize(560).webp({quality:82}).toFile(out+"panel.webp");
// The studio and the orders board, on a desktop screen.
const k=await b.newContext({viewport:{width:1280,height:800},deviceScaleFactor:1.5,storageState:await c.storageState(),reducedMotion:"reduce",bypassCSP:true}),w=await k.newPage();
for(const [n,u] of Object.entries({board:"/app/orders/board",studio:"/app/store/edit"})){await w.goto("http://localhost:4000"+u,{waitUntil:"networkidle"});await w.waitForTimeout(1500);await sharp(await w.screenshot()).resize(1280).webp({quality:80}).toFile(out+n+".webp");}
await b.close();
