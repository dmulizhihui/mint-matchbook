const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

export function isPublicKey(text) {
  if (typeof text !== 'string' || text.length < 32 || text.length > 44) return false;
  let decoded = 0n;
  for (const char of text) {
    const digit = alphabet.indexOf(char);
    if (digit < 0) return false;
    decoded = decoded * 58n + BigInt(digit);
  }
  let size = 0;
  while (decoded > 0n) { decoded >>= 8n; size++; }
  const leadingZeroes = text.match(/^1*/)[0].length;
  return size + leadingZeroes === 32;
}

export function compare(catalogue, expectedId, input) {
  const mint = input.trim();
  const expected = catalogue.tokens.find(token => token.coinId === expectedId);
  if (!expected) throw Error('The selected reference is unavailable.');
  const found = catalogue.tokens.find(token => token.mint === mint);
  const nonMint = catalogue.nonMintExample?.address === mint ? catalogue.nonMintExample : null;
  if (!isPublicKey(mint)) return {status:'invalid', mint, expected};
  if (nonMint) return {status:'program', mint, expected, nonMint};
  if (!found) return {status:'unlisted', mint, expected};
  return {status:found.mint === expected.mint ? 'match' : 'different', mint, expected, found};
}

export function classifyAccount(account) {
  if (!account) return 'No account at the finalized block';
  const programs = ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'];
  if (account.executable) return 'Executable program';
  if (programs.includes(account.owner) && account.data?.parsed?.type === 'mint') return 'SPL token mint';
  return 'Other on-chain account';
}

export function shareURL(location, record) {
  const url = new URL(location);
  url.search = ''; url.hash = '';
  url.searchParams.set('expect', record.expected.coinId);
  url.searchParams.set('mint', record.mint);
  return url.toString();
}

export function safeSource(value) {
  try { const url = new URL(value); return url.protocol === 'https:' ? url.href : null; }
  catch { return null; }
}

