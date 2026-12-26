// Many visitors at once. Usage: node tests/load.mjs http://localhost:4000/s/maktabti 100 10
const [, , base, n = 100, sec = 10] = process.argv, end = Date.now() + sec * 1000, t = [], codes = {};
const paths = ["", "", "/shop", "/shop?sort=low", "/f/huroof", "/cart", "/theme.css"];
await Promise.all(Array.from({ length: +n }, async (_, i) => { for (let k = i; Date.now() < end; k++) { const a = performance.now(), r = await fetch(base + paths[k % paths.length]).catch(() => null); if (r) await r.arrayBuffer(); t.push(performance.now() - a); codes[r?.status ?? "lost"] = (codes[r?.status ?? "lost"] ?? 0) + 1; } }));
t.sort((a, b) => a - b); console.log({ visitors: +n, pages: t.length, perSecond: Math.round(t.length / sec), half: Math.round(t[t.length >> 1]) + " ms", slowest5percent: Math.round(t[Math.floor(t.length * 0.95)]) + " ms", codes });
