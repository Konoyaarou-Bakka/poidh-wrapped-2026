# poidh Wrapped 2026 (Bounty #1592)

Free, public, read-only **2026 poidh year-in-review** web app built for [poidh Bounty #1592](https://poidh.xyz/base/bounty/1592).

## Highlights
- **Read-only & Permissionless:** Zero sign-up, zero wallet connection, zero message signing, and zero backend server required.
- **Full 2026 Coverage Across Chains & Contract Eras:** Aggregates **Ethereum Mainnet (`1`)**, **Arbitrum (`42161`)**, and **Base (`8453`)** across **both `v2` and `v3`** contracts for calendar year **2026 UTC** (`2026-01-01T00:00:00Z` – `2026-12-31T23:59:59Z`).
- **ENS & Handle Resolution:** Enter any `0x...` address, `.eth` ENS name (resolved directly via Ethereum Mainnet ENS Registry + PublicResolver `eth_call` using pure-JS Keccak-256), or poidh username.
- **Story Mode + Receipt Explorer + Wallet Comparison:** 7-slide interactive Wrapped story with optional Web Audio chimes, full clickable links to every 2026 bounty and claim on `poidh.xyz`, side-by-side wallet comparison, and graceful empty-wallet handling.
- **Shareable PNG Cards:** Generates crisp **`1200×675` (X)** and **`1200×900` (Farcaster)** PNG cards on HTML5 Canvas plus a static **`1200×630` PNG OG image** (`og-image.png`) explicitly referencing Bounty #1592.

## How Data Is Counted
1. Fetches live indexed data from `https://poidh.xyz/account/<address>/data`.
2. Filters `bounties`, `claims`, `nfts`, and `comments` strictly to `createdAt` inside UTC 2026 (`1767225600..1798761599`) on active ETH chains (`mainnet`, `arbitrum`, `base`), while excluding retired Degen records from 2026 ETH totals.
3. Preserves **both `v2` and `v3`** 2026 records (e.g., claims created/won in early 2026 on late-2025 `v2` bounties) and computes all ETH totals in `BigInt` wei before formatting.
4. Shows **ETH Contributed** (`relationship.contributionAmount`), **ETH Earned (Gross)** (winning bounty pot), and the post-2.5% v3 fee net estimate transparently.

## Run Locally & Test
```bash
node --test test/wrapped.test.mjs
python3 -m http.server 4173
# Open http://localhost:4173
```

## Deploy
Zero build step required — deploy this directory directly to Vercel (`npx vercel --prod`), GitHub Pages, Cloudflare Pages, or Netlify. For social card crawlers on X/Farcaster, replace `./og-image.png` in `index.html` with your absolute `https://<your-domain>/og-image.png` URL after deploying.
