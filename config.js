// ElyScreener — edit here, nothing else needs touching.
window.ES = {
  // read-only data (public key, read-only policies)
  supabaseUrl: "https://yvdudswzmdziwnfurwir.supabase.co",
  supabaseKey: "sb_publishable_S49UWqqXDzSaRbjBsAfYaA_kjfxyRPB",
  // Elysium mainnet
  chainId: 99901,
  rpcs: ["https://rpc-live.elysp.com", "https://rpc-live.boxa.club"],
  explorer: "", // fill in when Kinetiq publishes the mainnet explorer (links appear automatically)
  // swap contract (one router, every pool)
  router: "0xB1EEcB952D4853EAFCD219c0060218EAc6F2150a",
  // launchpads: colour + website. Any pad not listed still shows, with a generated colour.
  pads: {
    Ascend:    { color: "#C6F01C", site: "" },
    Boxa:      { color: "#7CC4FF", site: "" },
    ElysPump:  { color: "#FF8AD8", site: "" },
    Kleos:     { color: "#F6A04D", site: "" },
    ArkhamPad: { color: "#36E3D3", site: "https://arkhampad.com" },
    sasa:      { color: "#9B8CFF", site: "https://sasapad.fun" },
    Other:     { color: "#8A97A8", site: "" },
  },
  x: "https://x.com/elyscreener",
  slippageBps: 200, // 2%
  quickBuy: "0.5",  // HYPE
  whaleUsd: 500,    // "whale buys" = single buys above this, in USD
};
