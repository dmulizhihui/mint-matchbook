# Mint Matchbook

Two assets can both be called USDC and have different Solana mint addresses. Mint Matchbook lets a person check the full address against the asset they meant before using it elsewhere. Five reference assets have independent source records. The public Solana System Program supplies a sixth, deliberately different example.

[Open the app](https://mint-matchbook.ardent-auk-4840.chatgpt.site) · [Watch the 73-second walkthrough](media/mint-matchbook-demo.mp4) · [English captions](media/mint-matchbook-demo.vtt)

## Try it

1. Choose USDC as the expected asset. Paste the address from a token listing or use **Native USDC**. Read the CoinGecko record, Circle source and finalized block slot.
2. Choose **Bridged USDC** while still expecting USDC. The report identifies the distinct Wormhole asset, shows both full addresses and links the bridge registry.
3. Choose **System program** to see what a valid address looks like when it identifies a program. A valid address absent from the catalogue returns a separate result.
4. Save a check locally or copy a link containing the expected CoinGecko ID and public mint. **Refresh chain record** requests a fresh public RPC lookup. If the public service is unavailable, the app labels the dated evidence explicitly.

## Run locally

Use Node.js 18+ and Python 3.10+. There are no npm dependencies. The app works with the checked-in evidence snapshot. The configuration reference is [.env.example](.env.example).

```sh
node --test
node build.mjs
python -m http.server 8437 --bind 127.0.0.1 --directory dist
```

Open http://127.0.0.1:8437 in a browser. To refresh the public dataset, run `python collect.py --output catalogue.json`, rerun the tests, and rebuild. [Source definitions and reproduction instructions](SOURCES.md)

## How CoinGecko API is used

The collector reads `GET /api/v3/coins/list?include_platform=true`. A CoinGecko ID and its case-sensitive `platforms.solana` address define each expected asset. The interface compares that address with what the visitor pasted. The catalogue includes CoinGecko IDs for native USDC, USDC from Ethereum via Wormhole, EURC, USDt and PYUSD. The reference date is visible on every report. [CoinGecko API](https://docs.coingecko.com/reference/coins-list)

## How Solana is used

The collector verifies the mainnet genesis hash and reads each account with `getAccountInfo` using finalized commitment and parsed account data. The report records the slot, program and account type. PYUSD uses Token-2022. A token-only account type cannot identify an issuer independently, so each listed asset links an issuer or bridge record. Wormhole’s pinned registry is historical. Network support at any individual exchange, bridge solvency, reserves and price require separate evidence. [Solana RPC](https://solana.com/docs/rpc/http/getaccountinfo)

## Screenshots

![Desktop report matching Circle USDC](shots/desktop-native.png)

![Two addresses compared for native and bridged USDC](shots/desktop-comparison.png)

![Mobile comparison with the independent bridge record](shots/mobile-comparison.png)

## Scope and build

Built December 11, 2026 for the CoinGecko × Superteam Long Tail Consumer Apps track. Its comparison flow, evidence collector, tests, UI and walkthrough were developed for this entry with AI coding assistance. The demo uses synthesized English narration. The app contains no wallet connection, token transfers, exchange account data or tracking. Saved checks use this browser’s local storage. Shared links contain the public address and expected asset ID.

