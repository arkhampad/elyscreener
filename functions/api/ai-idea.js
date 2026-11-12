// POST /api/ai-idea { address?, avoid?, chain? } -> { name, ticker, description, picture }
// Elysium (or no chain): the existing Elysium idea maker. Any other chain: a coin idea themed on THAT chain
// (name, ticker, description and the logo direction all point at the chain the visitor is launching on).
const UP = "https://arkhampad.com/api";
const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const rnd = (a) => a[Math.floor(Math.random() * a.length)];

const THEMES = {
  robinhood: {
    label: "Robinhood Chain", tags: ["HOOD", "RH"],
    prefix: ["Hood", "Robin", "Archer", "Sherwood", "Feather", "Hoodie"],
    pat: ["Hood {a}", "{a} Hood", "Robin {a}", "Sherwood {a}", "{a} of Sherwood", "Hood {n}", "Robin {n}", "Feather {a}"],
    look: "a Robinhood-style hooded archer in forest green with a feather cap, stock-chart arrows and green candlesticks glowing behind",
    lines: ["Robs the bears, feeds the bulls. Early on Robinhood Chain.", "Steals gains from the market and gives them to holders on Robinhood Chain.", "Aims straight at the green candle. Born on Robinhood Chain.", "Sherwood's newest hero, now trading on Robinhood Chain."],
  },
  solana: {
    label: "Solana", tags: ["SOL", "SO"],
    prefix: ["Sol", "Solana", "Soly", "Sola"],
    pat: ["Sol {a}", "Solana {a}", "{a} Sol", "Sol {n}", "Solana {n}", "Super Sol {a}"],
    look: "glowing purple-to-green gradient sunrise accents like the Solana colors, fast lightning streaks",
    lines: ["Fast, cheap and unstoppable, just like Solana.", "Sprints at Solana speed. Get in early.", "Lives on Solana, never sleeps, always pumping."],
  },
  arc: {
    label: "Arc", tags: ["ARC"],
    prefix: ["Arc", "Arcy", "Arcane"],
    pat: ["Arc {a}", "{a} Arc", "Arc {n}", "Arcane {a}", "Baby Arc {a}", "Arc {a} {n}"],
    look: "a glowing electric arc of blue light curving behind it, clean futuristic blue and white accents",
    lines: ["Curves straight to the top on Arc.", "Built on Arc, powered by pure stable energy.", "The sparkiest coin on Arc. Be early."],
  },
  base: {
    label: "Base", tags: ["BASE", "B"],
    prefix: ["Base", "Based", "Onchain"],
    pat: ["Based {a}", "Base {a}", "{a} Base", "Onchain {a}", "Base {n}", "Based {n}"],
    look: "bright Base-blue accents, a friendly blue circle motif behind it, clean and bold",
    lines: ["So based it lives on Base.", "Everyone's onchain, this one is based. Early on Base.", "The bluest, friendliest coin on Base."],
  },
  bnb: {
    label: "BNB Chain", tags: ["BNB"],
    prefix: ["BNB", "Binance", "Gold"],
    pat: ["BNB {a}", "{a} BNB", "Gold {a}", "BNB {n}", "Yellow {a}"],
    look: "shiny BNB-yellow and gold accents on a dark background, golden diamond shapes glowing behind",
    lines: ["Golden gains on BNB Chain.", "Yellow, shiny and pumping on BNB Chain.", "The goldest meme on BNB Chain. Get in early."],
  },
};
const ANIMALS = ["Cat", "Dog", "Frog", "Bear", "Bull", "Wolf", "Fox", "Owl", "Duck", "Panda", "Shark", "Whale", "Monkey", "Lion", "Turtle", "Bunny", "Eagle", "Dragon"];
const NOUNS = ["Power", "Bot", "King", "Gold", "Rocket", "Wizard", "Legend", "Hero", "Chad", "Agent", "Blitz", "Crown", "Titan", "Spirit"];

function pickTheme(chain) {
  const c = String(chain || "").toLowerCase();
  if (c.includes("robin") || c.includes("hood")) return THEMES.robinhood;
  if (c.includes("sol")) return THEMES.solana;
  if (c.includes("arc")) return THEMES.arc;
  if (c.includes("base")) return THEMES.base;
  if (c.includes("bnb") || c.includes("bsc") || c.includes("binance")) return THEMES.bnb;
  return null;
}
function ticker(w, t) {
  const word = String(w || "COIN").replace(/[^A-Za-z]/g, "").toUpperCase();
  const s = (rnd(t.tags) + word).slice(0, 6);
  return s.length >= 3 ? s : (s + "COIN").slice(0, 6);
}
function make(t, avoid) {
  for (let i = 0; i < 40; i++) {
    const a = rnd(ANIMALS), n = rnd(NOUNS);
    const name = rnd(t.pat).replace("{a}", a).replace("{n}", n);
    const key = name.toLowerCase().replace(/[^a-z0-9 ]/g, "");
    if (avoid.includes(key)) continue;
    const animal = ANIMALS.find((x) => name.includes(x));
    const noun = NOUNS.find((x) => name.includes(x));
    const subject = animal ? `a cute ${animal.toLowerCase()} mascot` : `a heroic character symbolizing "${noun || name}"`;
    return {
      name: name.slice(0, 24), ticker: ticker(animal || noun || name, t),
      description: `${name}. ${rnd(t.lines)}`.slice(0, 140),
      picture: `${subject} named ${name}, wearing a small ${t.label} themed accessory, ${t.look}, confident expression, heroic pose`,
    };
  }
  return null;
}

export async function onRequestPost({ request, env }) {
  let b = {}; try { b = await request.json(); } catch {}
  const address = String(b.address || "").toLowerCase().slice(0, 42);
  const avoid = Array.isArray(b.avoid) ? b.avoid.map((x) => String(x).toLowerCase().replace(/[^a-z0-9 ]/g, "").slice(0, 24)).filter(Boolean).slice(0, 30) : [];
  const theme = pickTheme(b.chain);
  if (!theme) { // Elysium: the existing idea maker
    try {
      const r = await fetch(`${UP}/ely-idea`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address, avoid }), signal: AbortSignal.timeout(20000) });
      return new Response(r.body, { status: r.status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
    } catch { return json({ error: "AI is busy. Try again in a few seconds." }, 503); }
  }
  // other chains: ask the AI when this site has one, otherwise build the idea from the chain's own theme
  if (env && env.AI) {
    try {
      const out = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
        messages: [
          { role: "system", content: `You invent meme coins for ${theme.label}. The coin NAME must clearly evoke ${theme.label} (for example ${theme.prefix.join(", ")}). Reply with JSON only: {"name":"2-24 chars","ticker":"3-6 capital letters","description":"max 140 chars, mention ${theme.label} or being early on it","picture":"20-40 word logo art direction showing exactly the character in the name, with ${theme.look}"}. No real people, no brands, no promises of profit, nothing hateful or sexual. English only.` },
          { role: "user", content: `One new coin for ${theme.label}. Do not use: ${avoid.join(", ") || "none"}. Random seed ${Math.floor(Math.random() * 1e9)}.` },
        ], max_tokens: 300, temperature: 1.1,
      });
      const txt = String(out?.response ?? out); const m = txt.match(/\{[\s\S]*\}/);
      const j = m ? JSON.parse(m[0]) : null;
      const nm = String(j?.name || "").trim().slice(0, 24);
      if (nm && !avoid.includes(nm.toLowerCase().replace(/[^a-z0-9 ]/g, "")) && /^[A-Za-z]{3,6}$/.test(String(j.ticker || "").toUpperCase()))
        return json({ name: nm, ticker: String(j.ticker).toUpperCase(), description: String(j.description || "").slice(0, 140), picture: String(j.picture || "").slice(0, 240) });
    } catch { /* fall back below */ }
  }
  const idea = make(theme, avoid);
  return idea ? json(idea) : json({ error: "AI is busy. Try again in a few seconds." }, 503);
}
