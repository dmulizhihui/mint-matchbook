# Mint Matchbook evidence

The catalogue pairs each CoinGecko coin ID with its Solana platform address. It compares that address, character for character, with an independent issuer document or the Wormhole bridge registry. It then looks up the same address on Solana mainnet at finalized commitment. A visitor can reproduce the snapshot with public HTTP endpoints and Python's standard library.

## Reproduce the snapshot

From the project directory, use Python 3.10+ and Node.js 18+.

```sh
python collect.py --output catalogue.json
node --test catalog.test.mjs
```

Use `py -3 collect.py` on Windows if Python is installed under the launcher. A successful refresh updates the observation times and slots. If an upstream service fails, a named Solana source row changes or two addresses disagree, the collector exits before replacing the previous snapshot. Offline tests check the published fixture. A live refresh is required to check the upstream sources again.

## What the fields establish

| Fields in catalogue.json | How they were observed |
| --- | --- |
| `coinId`, `symbol`, `name`, `mint`, `coingeckoCheckedAt` | One call to the CoinGecko active coins list with `include_platform=true`. The collector reads `platforms.solana` for the five selected IDs, preserves address case and uppercases the symbol for display. [CoinGecko API documentation](https://docs.coingecko.com/reference/coins-list) |
| `issuerMint`, `sourceRole`, `issuerEvidenceUrl`, `issuerCheckedAt` | The collector requires the full mint within the designated Solana row or protocol description. The portal-wrapped entry uses independently published bridge provenance. Its pinned registry is historical. The links below identify the exact sources. |
| `rpc.type`, `rpc.programId`, `rpc.decimals`, `rpc.initialized`, `rpc.executable`, `rpc.slot`, `rpc.checkedAt` | The read-only Solana RPC returns the owner, the account type and precision, and the slot of the response. Each queried account has its own finalized slot. The collector checks the mainnet genesis hash before querying. [Solana RPC documentation](https://solana.com/docs/rpc/http/getaccountinfo) |
| `aliases`, `description`, `representation` | Short editorial labels summarize the linked evidence and support discovery. The interface compares full addresses. |

Observation times are UTC, recorded when the client received a response. The source documents can predate those observations. No price, liquidity, redemption, exchange-deposit support or transfer outcome was measured.

## Independent address sources

| CoinGecko ID | Address authority |
| --- | --- |
| `usd-coin` | Circle's Solana entry for USDC. [Circle](https://developers.circle.com/stablecoins/usdc-contract-addresses) |
| `usd-coin-wormhole-from-ethereum` | The historical Wormhole registry maps Ethereum USDC to the Solana mint for USDCet. The registry is pinned to commit `87e36b9`. [Wormhole destination registry](https://github.com/wormhole-foundation/wormhole-token-list/blob/87e36b91bf757d05bfc6e85847c7863c10e2372a/content/dest_solana.md) |
| `paypal-usd` | Paxos's PYUSD mainnet table includes the Solana Mainnet Beta mint. [Paxos](https://docs.paxos.com/guides/stablecoin/pyusd/mainnet) |
| `tether` | The Solana section of Tether's supported-protocols page links to the USDt mint. [Tether](https://tether.to/en/supported-protocols/) |
| `euro-coin` | Circle's Solana entry for EURC. [Circle](https://developers.circle.com/stablecoins/eurc-contract-addresses) |

The control case uses the Solana System Program, `11111111111111111111111111111111`. Its executable flag and native-loader owner demonstrate how a syntactically valid public key can identify a program. An address outside these six examples requires separate evidence. [Solana core programs](https://solana.com/docs/core/programs/builtin-programs)
