"""Rebuild Mint Matchbook's public, read-only Solana identity snapshot (Python 3.10+)."""

import argparse
import concurrent.futures
import datetime as dt
import html
import json
import os
from pathlib import Path
import re
import tempfile
import time
import urllib.error
import urllib.request


ROOT = Path(__file__).resolve().parent
CG = "https://api.coingecko.com/api/v3/coins/list?include_platform=true"
RPC = "https://api.mainnet-beta.solana.com"
SYSTEM = "11111111111111111111111111111111"
NATIVE_LOADER = "NativeLoader1111111111111111111111111111111"
MAINNET_GENESIS = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d"
TOKEN_PROGRAMS = {
    "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA": "SPL Token",
    "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb": "SPL Token-2022",
}
BRIDGE_COMMIT = "87e36b91bf757d05bfc6e85847c7863c10e2372a"
BRIDGE_FILE = f"wormhole-foundation/wormhole-token-list/{BRIDGE_COMMIT}/content/dest_solana.md"

# Each rule identifies the named mainnet entry, not just an occurrence of any base58 key.
SPECS = [
    dict(coinId="usd-coin", mint="EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
         issuerName="Circle", issuerUrl="https://developers.circle.com/stablecoins/usdc-contract-addresses",
         article="https://developers.circle.com/stablecoins/usdc-contract-addresses.md", preceding=r"\| Solana \| \[`$",
         aliases=["USDC", "USD Coin", "native USDC"], representation="native", sourceRole="issuer",
         description="Circle lists this mint as USDC on Solana. Compare its full address with the separate Wormhole representation."),
    dict(coinId="usd-coin-wormhole-from-ethereum", mint="A9mUU4qviSctJVPJdBJWkb28deg915LYJKrzQ19ji3FM",
         issuerName="Wormhole (bridge registry)",
         issuerUrl=f"https://github.com/wormhole-foundation/wormhole-token-list/blob/{BRIDGE_COMMIT}/content/dest_solana.md",
         article=f"https://raw.githubusercontent.com/{BRIDGE_FILE}", preceding=r"USDCet.*Portal from Ethereum.*\| \[$",
         aliases=["USDC", "USDCet", "Portal USDC", "bridged USDC"], representation="bridged", sourceRole="bridge-registry",
         description="The archived Wormhole registry maps Ethereum USDC to this separate Solana mint. The bridge registry documents its origin."),
    dict(coinId="paypal-usd", mint="2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo",
         issuerName="Paxos", issuerUrl="https://docs.paxos.com/guides/stablecoin/pyusd/mainnet",
         preceding=r"Solana Mainnet Beta $", aliases=["PYUSD", "PayPal USD"], representation="native",
         sourceRole="issuer", description="Paxos lists the Solana mainnet mint for PayPal USD. Its on-chain program is SPL Token-2022."),
    dict(coinId="tether", mint="Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
         issuerName="Tether", issuerUrl="https://tether.to/en/supported-protocols/",
         preceding=r"Solana Blockchain use the USD.*contract address: https://explorer\.solana\.com/address/$",
         aliases=["USDT", "USDt", "Tether"], representation="native", sourceRole="issuer",
         description="Tether's supported protocols table identifies this as its Solana USDt mint."),
    dict(coinId="euro-coin", mint="HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr",
         issuerName="Circle", issuerUrl="https://developers.circle.com/stablecoins/eurc-contract-addresses",
         article="https://developers.circle.com/stablecoins/eurc-contract-addresses.md", preceding=r"\| Solana \| \[`$",
         aliases=["EURC", "Euro Coin"], representation="native", sourceRole="issuer",
         description="Circle lists this separate Solana mint for its euro-denominated EURC."),
]


def now():
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def fetch(url, data=None):
    headers = {"User-Agent": "MintMatchbook/1.0 public research"}
    if data is not None:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers)
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=25) as response:
                payload = response.read(12_000_001)
            if len(payload) > 12_000_000:
                raise ValueError("Response larger than expected; inspect the source.")
            return payload, now()
        except urllib.error.HTTPError as exc:
            if exc.code not in (429, 500, 502, 503, 504) or attempt == 2:
                raise
            header = exc.headers.get("Retry-After", "")
            delay = int(header) if header.isdigit() else (2 ** (attempt + 1))
            if delay > 30:
                raise RuntimeError("Public service requested a longer cooling-off period; retry later.") from exc
            time.sleep(delay)


def json_rpc(method, params):
    req = json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params}).encode()
    payload, checked = fetch(RPC, req)
    response = json.loads(payload)
    if response.get("id") != 1 or "result" not in response or "error" in response:
        raise ValueError(f"Public RPC returned no result for {method}: {response.get('error')}")
    return response["result"], checked


def independent_evidence(spec):
    url = spec.get("article", spec["issuerUrl"])
    payload, checked = fetch(url)
    text = " ".join(html.unescape(re.sub(r"<[^>]+>", " ", payload.decode())).split())
    for occurrence in re.finditer(re.escape(spec["mint"]), text):
        prefix = text[max(0, occurrence.start() - 240):occurrence.start()]
        if re.search(spec["preceding"], prefix):
            return {"issuerMint": spec["mint"], "issuerCheckedAt": checked, "issuerEvidenceUrl": url}
    raise ValueError(f"{spec['coinId']}: couldn't match the named Solana mainnet row at {url}")


def account_evidence(address):
    result, checked = json_rpc("getAccountInfo", [address, {"encoding": "jsonParsed", "commitment": "finalized"}])
    value, slot = result["value"], result["context"]["slot"]
    if not isinstance(value, dict) or type(slot) is not int or slot <= 0:
        raise ValueError(f"No accounted mainnet result for {address}")
    owner = value["owner"]
    common = {"programId": owner, "slot": slot, "checkedAt": checked, "commitment": "finalized",
              "executable": value["executable"]}
    if address == SYSTEM:
        if value["executable"] is not True or owner != NATIVE_LOADER:
            raise ValueError("System Program did not match the expected executable account.")
        return {**common, "type": "program", "programName": "Native Loader"}
    data = value["data"]
    if owner not in TOKEN_PROGRAMS or value["executable"] is not False or not isinstance(data, dict):
        raise ValueError(f"{address} is not a parsed token-program account")
    parsed = data["parsed"]
    if parsed["type"] != "mint" or parsed["info"]["isInitialized"] is not True:
        raise ValueError(f"{address} is not an initialized SPL mint")
    decimals = parsed["info"]["decimals"]
    if type(decimals) is not int or not 0 <= decimals <= 255:
        raise ValueError(f"Invalid mint decimals for {address}")
    return {**common, "type": "mint", "programName": TOKEN_PROGRAMS[owner], "decimals": decimals,
            "initialized": True}


def collect():
    genesis, _ = json_rpc("getGenesisHash", [])
    if genesis != MAINNET_GENESIS:
        raise ValueError("The RPC did not return the Solana mainnet-beta genesis hash")
    raw, cg_checked = fetch(CG)
    target_ids = {s["coinId"] for s in SPECS}
    by_id = {row["id"]: row for row in json.loads(raw) if row["id"] in target_ids}
    if set(by_id) != target_ids:
        raise ValueError("CoinGecko catalogue no longer contains every expected market ID")
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as executor:
        independent = list(executor.map(independent_evidence, SPECS))
    tokens = []
    for spec, evidence in zip(SPECS, independent):
        row = by_id[spec["coinId"]]
        if row.get("platforms", {}).get("solana") != spec["mint"]:
            raise ValueError(f"{row['id']}: CoinGecko Solana mint and source anchor disagree")
        public = {k: v for k, v in spec.items() if k not in {"preceding", "article"}}
        tokens.append({**public, "symbol": row["symbol"].upper(), "name": row["name"],
                       "coingeckoUrl": f"https://www.coingecko.com/en/coins/{row['id']}",
                       "coingeckoCheckedAt": cg_checked, **evidence, "rpc": account_evidence(spec["mint"])})
        time.sleep(0.3)
    other = {"address": SYSTEM, "name": "Solana System Program",
             "sourceUrl": "https://solana.com/docs/core/programs/builtin-programs",
             "rpc": account_evidence(SYSTEM)}
    return {"schemaVersion": 1, "network": "solana-mainnet-beta", "asOf": now(),
            "coingeckoEndpoint": CG, "rpcEndpoint": RPC, "genesisHash": genesis,
            "tokens": tokens, "nonMintExample": other}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT / "catalogue.json")
    args = parser.parse_args()
    snapshot = collect()
    temp = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", newline="\n", dir=args.output.parent,
                                         prefix=".mint-matchbook-", delete=False) as stream:
            temp = Path(stream.name)
            json.dump(snapshot, stream, indent=2, ensure_ascii=False)
            stream.write("\n")
        os.replace(temp, args.output)
    finally:
        if temp is not None:
            temp.unlink(missing_ok=True)
    print(f"{len(snapshot['tokens'])} mints and one executable program checked at {snapshot['asOf']}.")


if __name__ == "__main__":
    main()
