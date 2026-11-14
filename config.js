// ElyScreener — edit here, nothing else needs touching.
window.ES = {
  // WalletConnect (Reown) project id: lets phones connect any wallet app without leaving this page
  wcProjectId: "945f767378b8d7d10716f51cb1509207",
  // best-price trades on chains without our own router: this wallet (the ElyScreener wallet) receives the fee below, in the chain coin
  feeTo: "0x3523F40DB9428E593E10D002d4935e33F3C4E0Ab", feeBps: 50,
  // data comes through our own /api (see functions/api), never straight from the store
  api: "/api",
  // Elysium mainnet
  // chains the picker offers (the first is the default). Elysium's own settings are the ones below; any other chain overrides them.
  chains: {
    elysium: { name: "Elysium", short: "Elysium", color: "#FF4FA3", symbol: "HYPE" },
    robinhood: {
      name: "Robinhood Chain", short: "Robinhood", color: "#C6F01C", symbol: "ETH", prefix: "rh_",
      chainId: 4663, rpcs: ["https://rpc.mainnet.chain.robinhood.com"], walletRpc: "https://rpc.mainnet.chain.robinhood.com",
      explorer: "https://robinhoodchain.blockscout.com", router: "0xd211F61274284DC3Af39C428bd4bDf59c27836AE", autoVault: "", autoBlock: 0, official: {}, tokenQuotes: [],
      // sasa's contracts on this chain: every sasa coin has the hook below; trades and launches are paid in USDG (Global Dollar)
      dollar: { token: "0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168", decimals: 6, symbol: "USDG" },
      sasa: [{ hook: "0x0F841cd5F908B7B259812A959440b999145BE080", router: "0xd211F61274284DC3Af39C428bd4bDf59c27836AE", factory: "0x1Fe532901FE7c66251E55606021b4F2A7e12ABaa" }, { hook: "0x3B0A89f5d19189077a24320a3939bf3308bAE080", router: "0xc8c1C173a1d3057619fCf45941c41f02B9E7E5dD" }],
      quickBuy: "10", slippageBps: 300, launchOpen: true,
      // every coin that is not sasa's is traded with native ETH through our own router (0.5% to the ElyScreener treasury)
      stockRef: "0x322F0929c4625eD5bAd873c95208D54E1c003b2d", arkRouter: "0xf567815133c4b478c5c3b1ef04eac6114656f822", curveRouter: "0x43c9234bb8be8e4f5aa03d14ee3d12213ef92562", curveFeeBps: 50, quickEth: ["0.001", "0.005", "0.01", "0.05"], quickBuyEth: "0.005", gasReserve: 0.0005,
      pads: { Stocks: { color: "#5B9DFF", site: "" }, sasa: { color: "#FF6A3D", site: "https://sasapad.fun" }, Pons: { color: "#C6F01C", site: "" }, Other: { color: "#8A97A8", site: "" } },
    },
    bnb: {
      name: "BNB Chain", short: "BNB", color: "#F0B90B", symbol: "BNB", prefix: "bnb_", agg: "bsc",
      chainId: 56, fourMeme: { manager: "0x5c952063c7fc8610FFDB798152D69F0B9550762b", helper: "0xF251F83e40a78868FcfA3FA4599Dad6494E46034" }, rpcs: ["https://bsc-dataseed.bnbchain.org", "https://bsc-dataseed1.defibit.io", "https://bsc-rpc.publicnode.com"], walletRpc: "https://bsc-dataseed.bnbchain.org",
      explorer: "https://bscscan.com", router: "0x962856ee534d217529E70478651751d2CC02EcbB", autoVault: "", autoBlock: 0, official: {}, tokenQuotes: [],
      // ElyScreener's own BNB launcher (coins made on elyscreener.com, paid in BNB). Coins launched elsewhere on BNB Chain are not listed here yet.
      launch: { launcher: "0x179Cd8A5FA18A75499e5e8a327f0c7E61DF55e25", wrapped: "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c", chips: [0.005, 0.01, 0.02, 0.05] },
      launchOpen: true, quickBuy: "0.01", slippageBps: 300, quickEth: ["0.005", "0.01", "0.02", "0.05"], quickBuyEth: "0.01", gasReserve: 0.002,
      pads: { ElyScreener: { color: "#F0B90B", site: "https://elyscreener.com" }, "Four.Meme": { color: "#00D18F", site: "https://four.meme" }, Other: { color: "#8A97A8", site: "" } },
    },
    base: {
      name: "Base", short: "Base", color: "#0052FF", symbol: "ETH", prefix: "base_", agg: "base",
      chainId: 8453, rpcs: ["https://mainnet.base.org", "https://base-rpc.publicnode.com", "https://base.llamarpc.com"], walletRpc: "https://mainnet.base.org",
      explorer: "https://basescan.org", router: "0xbfdf97855cae452339811a74789bd167238c7a4a", autoVault: "", autoBlock: 0, official: {}, tokenQuotes: [],
      // ElyScreener's own Base launcher (coins made on elyscreener.com, paid in ETH). Coins launched elsewhere on Base are not listed here yet.
      launch: { launcher: "0xd96dbd1e583b0972b6e13f1a8654823088468753", wrapped: "0x4200000000000000000000000000000000000006", chips: [0.002, 0.005, 0.01, 0.02] },
      launchOpen: true, quickBuy: "0.005", slippageBps: 300, quickEth: ["0.001", "0.005", "0.01", "0.05"], quickBuyEth: "0.005", gasReserve: 0.0003,
      extPads: ["Uniswap v3", "Aerodrome", "Uniswap v4", "Clanker"], pads: { ElyScreener: { color: "#0052FF", site: "https://elyscreener.com" }, "Uniswap v3": { color: "#FF007A", site: "https://app.uniswap.org" }, Aerodrome: { color: "#3B6BFF", site: "https://aerodrome.finance" }, "Uniswap v4": { color: "#FF5CA8", site: "https://app.uniswap.org" }, Clanker: { color: "#8B5CF6", site: "https://clanker.world" }, Other: { color: "#8A97A8", site: "" } },
    },
    arbitrum: {
      name: "Arbitrum", short: "Arbitrum", color: "#28A0F0", symbol: "ETH", prefix: "arb_",
      chainId: 42161, rpcs: ["https://arb1.arbitrum.io/rpc", "https://arbitrum-one-rpc.publicnode.com"], walletRpc: "https://arb1.arbitrum.io/rpc",
      explorer: "https://arbiscan.io", router: "", autoVault: "", autoBlock: 0, official: {}, tokenQuotes: [],
      // listing only for now: coins, charts and trades come from the market data; trading opens the coin's pool page
      agg: "arbitrum", launchOpen: false,
      quickBuy: "0.005", quickEth: ["0.001", "0.005", "0.01", "0.05"], quickBuyEth: "0.005", gasReserve: 0.0003,
      pads: { "Uniswap v3": { color: "#FF007A", site: "https://app.uniswap.org" }, "Uniswap v4": { color: "#FF5CA8", site: "https://app.uniswap.org" }, Camelot: { color: "#F5A524", site: "https://camelot.exchange" }, Other: { color: "#8A97A8", site: "" } },
    },
    monad: {
      name: "Monad", short: "Monad", color: "#836EF9", symbol: "MON", prefix: "mon_",
      chainId: 143, rpcs: ["https://rpc.monad.xyz", "https://rpc2.monad.xyz"], walletRpc: "https://rpc.monad.xyz",
      explorer: "https://monadscan.com", router: "", autoVault: "", autoBlock: 0, official: {}, tokenQuotes: [],
      agg: "monad", launchOpen: false, quickBuy: "10", quickEth: ["1", "5", "10", "50"], quickBuyEth: "10", gasReserve: 1,
      pads: { Other: { color: "#8A97A8", site: "" } },
    },
    arc: {
      name: "Arc", short: "Arc", color: "#2775CA", symbol: "USDC", prefix: "arc_",
      chainId: 5042, rpcs: ["https://rpc.mainnet.arc.io", "https://rpc.drpc.mainnet.arc.io"], walletRpc: "https://rpc.mainnet.arc.io",
      explorer: "https://explorer.arc.io", router: "", autoVault: "", autoBlock: 0, official: {}, tokenQuotes: [],
      agg: "arc", launchOpen: false, quickBuy: "10", quickEth: ["5", "10", "50", "100"], quickBuyEth: "10", gasReserve: 1,
      pads: { Other: { color: "#8A97A8", site: "" } },
    },
    hyperevm: {
      name: "HyperEVM", short: "HyperEVM", color: "#2DD4BF", symbol: "HYPE", prefix: "hyp_",
      chainId: 999, rpcs: ["https://rpc.hyperliquid.xyz/evm"], walletRpc: "https://rpc.hyperliquid.xyz/evm",
      explorer: "https://hyperevmscan.io", router: "", autoVault: "", autoBlock: 0, official: {}, tokenQuotes: [],
      agg: "hyperevm", launchOpen: false, quickBuy: "0.2", quickEth: ["0.1", "0.5", "1", "5"], quickBuyEth: "0.2", gasReserve: 0.02,
      pads: { Other: { color: "#8A97A8", site: "" } },
    },
    ethereum: {
      name: "Ethereum", short: "Ethereum", color: "#627EEA", symbol: "ETH", prefix: "eth_",
      chainId: 1, rpcs: ["https://ethereum-rpc.publicnode.com", "https://eth.llamarpc.com", "https://cloudflare-eth.com"], walletRpc: "https://ethereum-rpc.publicnode.com",
      explorer: "https://etherscan.io", router: "", autoVault: "", autoBlock: 0, official: {}, tokenQuotes: [],
      agg: "ethereum", launchOpen: false,
      quickBuy: "0.01", quickEth: ["0.005", "0.01", "0.05", "0.1"], quickBuyEth: "0.01", gasReserve: 0.002,
      pads: { Other: { color: "#8A97A8", site: "" } },
    },
    polygon: {
      name: "Polygon", short: "Polygon", color: "#8247E5", symbol: "POL", prefix: "pol_",
      chainId: 137, rpcs: ["https://polygon-bor-rpc.publicnode.com", "https://polygon-rpc.com"], walletRpc: "https://polygon-bor-rpc.publicnode.com",
      explorer: "https://polygonscan.com", router: "", autoVault: "", autoBlock: 0, official: {}, tokenQuotes: [],
      agg: "polygon", launchOpen: false,
      quickBuy: "10", quickEth: ["5", "10", "50", "100"], quickBuyEth: "10", gasReserve: 0.2,
      pads: { Other: { color: "#8A97A8", site: "" } },
    },
    optimism: {
      name: "Optimism", short: "Optimism", color: "#FF0420", symbol: "ETH", prefix: "op_",
      chainId: 10, rpcs: ["https://mainnet.optimism.io", "https://optimism-rpc.publicnode.com"], walletRpc: "https://mainnet.optimism.io",
      explorer: "https://optimistic.etherscan.io", router: "", autoVault: "", autoBlock: 0, official: {}, tokenQuotes: [],
      agg: "optimism", launchOpen: false,
      quickBuy: "0.005", quickEth: ["0.001", "0.005", "0.01", "0.05"], quickBuyEth: "0.005", gasReserve: 0.0003,
      pads: { Other: { color: "#8A97A8", site: "" } },
    },
    avalanche: {
      name: "Avalanche", short: "Avalanche", color: "#E84142", symbol: "AVAX", prefix: "avax_",
      chainId: 43114, rpcs: ["https://api.avax.network/ext/bc/C/rpc", "https://avalanche-c-chain-rpc.publicnode.com"], walletRpc: "https://api.avax.network/ext/bc/C/rpc",
      explorer: "https://snowtrace.io", router: "", autoVault: "", autoBlock: 0, official: {}, tokenQuotes: [],
      agg: "avalanche", launchOpen: false,
      quickBuy: "1", quickEth: ["0.2", "1", "5", "10"], quickBuyEth: "1", gasReserve: 0.02,
      pads: { Other: { color: "#8A97A8", site: "" } },
    },
    linea: {
      name: "Linea", short: "Linea", color: "#61DFFF", symbol: "ETH", prefix: "linea_",
      chainId: 59144, rpcs: ["https://rpc.linea.build", "https://linea-rpc.publicnode.com"], walletRpc: "https://rpc.linea.build",
      explorer: "https://lineascan.build", router: "", autoVault: "", autoBlock: 0, official: {}, tokenQuotes: [],
      agg: "linea", launchOpen: false,
      quickBuy: "0.005", quickEth: ["0.001", "0.005", "0.01", "0.05"], quickBuyEth: "0.005", gasReserve: 0.0003,
      pads: { Other: { color: "#8A97A8", site: "" } },
    },
    sonic: {
      name: "Sonic", short: "Sonic", color: "#F5A524", symbol: "S", prefix: "sonic_",
      chainId: 146, rpcs: ["https://rpc.soniclabs.com", "https://sonic-rpc.publicnode.com"], walletRpc: "https://rpc.soniclabs.com",
      explorer: "https://sonicscan.org", router: "", autoVault: "", autoBlock: 0, official: {}, tokenQuotes: [],
      agg: "sonic", launchOpen: false,
      quickBuy: "10", quickEth: ["5", "10", "50", "100"], quickBuyEth: "10", gasReserve: 0.5,
      pads: { Other: { color: "#8A97A8", site: "" } },
    },
    berachain: {
      name: "Berachain", short: "Berachain", color: "#B8742F", symbol: "BERA", prefix: "bera_",
      chainId: 80094, rpcs: ["https://rpc.berachain.com", "https://berachain-rpc.publicnode.com"], walletRpc: "https://rpc.berachain.com",
      explorer: "https://berascan.com", router: "", autoVault: "", autoBlock: 0, official: {}, tokenQuotes: [],
      agg: "berachain", launchOpen: false,
      quickBuy: "1", quickEth: ["0.5", "1", "5", "10"], quickBuyEth: "1", gasReserve: 0.05,
      pads: { Other: { color: "#8A97A8", site: "" } },
    },
    unichain: {
      name: "Unichain", short: "Unichain", color: "#FF007A", symbol: "ETH", prefix: "uni_",
      chainId: 130, rpcs: ["https://mainnet.unichain.org", "https://unichain-rpc.publicnode.com"], walletRpc: "https://mainnet.unichain.org",
      explorer: "https://uniscan.xyz", router: "", autoVault: "", autoBlock: 0, official: {}, tokenQuotes: [],
      agg: "unichain", launchOpen: false,
      quickBuy: "0.005", quickEth: ["0.001", "0.005", "0.01", "0.05"], quickBuyEth: "0.005", gasReserve: 0.0003,
      pads: { Other: { color: "#8A97A8", site: "" } },
    },
    solana: {
      name: "Solana", short: "Solana", color: "#9945FF", symbol: "SOL", prefix: "sol_", solana: true,
      chainId: 101, rpcs: ["https://api.mainnet-beta.solana.com"], walletRpc: "https://api.mainnet-beta.solana.com",
      explorer: "https://solscan.io", router: "", autoVault: "", autoBlock: 0, official: {}, tokenQuotes: [],
      launchOpen: false, quickBuy: "0.1", quickEth: ["0.1", "0.5", "1", "5"], quickBuyEth: "0.1", gasReserve: 0.01,
      pads: { Other: { color: "#8A97A8", site: "" } },
    },
  },
  chainId: 99901,
  rpcs: ["https://rpc-live.elysp.com", "https://rpc-elysium-mainnet.t.conduit.xyz", "https://rpc.ronspad.fun", "https://rpc-live.boxa.club", "https://elyscreener.com/api/ely-rpc"],
  walletRpc: "https://rpc-live.elysp.com", // the address wallets get for the Elysium network: a direct node, so each visitor is counted by their own address (our shared doorway gets throttled by the nodes)
  explorer: "", // fill in when Kinetiq publishes the mainnet explorer (links appear automatically)
  // swap contract (one router, every pool)
  router: "0xB1EEcB952D4853EAFCD219c0060218EAc6F2150a",
  // coins paired with these tokens (not HYPE) cannot be bought with HYPE in one step
  // real coins whose names get copied: any other coin with the same symbol is hidden from the lists
  official: { KNTQ: "0xe45a355d9e9cAd2aD85F2d03E3eE3102A036acF0", VOLTA: "0x0f79931689af199e7cf868ed1107bba2c83c68f7" },
  autoVault: "0x52EbdD403e77E19041705c4EF943467855134EE7", autoBlock: 4170931, tokenQuotes: ["0xe45a355d9e9cAd2aD85F2d03E3eE3102A036acF0"],
  // launchpads: colour + website. Any pad not listed still shows, with a generated colour.
  pads: {
    Ascend:    { color: "#C6F01C", site: "" },
    Boxa:      { color: "#7CC4FF", site: "" },
    ElysPump:  { color: "#FF8AD8", site: "" },
    Kleos:     { color: "#F6A04D", site: "" },
    Ronspad:   { color: "#5B7CFF", site: "" },
    Montra:    { color: "#D9B95A", site: "https://montramarkets.xyz" },
    Mesa:      { color: "#7FE7C4", site: "" },
    Volta:     { color: "#3FD39A", site: "https://volta.family" },
    PerpMe:    { color: "#7CFC3A", site: "https://perpme.fun/elysium" },
    ArkhamPad: { color: "#36E3D3", site: "https://arkhampad.com" },
    sasa:      { color: "#9B8CFF", site: "https://sasapad.fun" },
    ElyScreener: { color: "#FF4FA3", site: "https://elyscreener.com" },
    Other:     { color: "#8A97A8", site: "" },
  },
  x: "https://x.com/elyscreener",
  // coin launcher: its address is read from contracts/deployments/99901.json after the deploy; paste it here to be sure
  launcher: "0x11969d62B732d7d2082Cb439Eb2723E8E68e40Fe",
  launchOpen: true, // true shows the Launch button in the menu and the bottom bar
  // paid promotions (profile / boost / banner): the wallet that receives USDC or HYPE. Empty = "payments open soon".
  payTo: "0x3523F40DB9428E593E10D002d4935e33F3C4E0Ab",
  slippageBps: 200, // 2%
  quickBuy: "0.5",  // HYPE
  whaleUsd: 500,
  // Ascend buys back coins launched on it with its protocol fees. Put its buyback wallet(s) here (from Nov 9):
  // the Buybacks tab, the 🔁 badges and the totals switch on by themselves. Empty = "starts Nov 9".
  buyback: { name: "Ascend", wallets: [] },    // "whale buys" = single buys above this, in USD
};
