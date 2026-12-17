/**
 * Pure-JavaScript Keccak-256 (Ethereum / FIPS-202 pre-standard 0x01 padding)
 * and trustless Ethereum Mainnet ENS forward resolution via JSON-RPC eth_call.
 * Zero external dependencies; works identically in browsers and Node.js.
 */

const KECCAK_ROUNDS = 24;
const RC = [
  0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an, 0x8000000080008000n,
  0x000000000000808bn, 0x0000000080000001n, 0x8000000080008081n, 0x8000000000008009n,
  0x000000000000008an, 0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
  0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n,
  0x8000000000008002n, 0x8000000000000080n, 0x000000000000800an, 0x800000008000000an,
  0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n,
];
const ROTC = [
  1, 3, 6, 10, 15, 21, 28, 36, 45, 55, 2, 14,
  27, 41, 56, 8, 25, 43, 62, 18, 39, 61, 20, 44,
];
const PILN = [
  10, 7, 11, 17, 18, 3, 5, 16, 8, 21, 24, 4,
  15, 23, 19, 13, 12, 2, 20, 14, 22, 9, 6, 1,
];
const MASK64 = 0xffffffffffffffffn;

function rotl64(x, n) {
  if (n === 0) return x;
  return ((x << BigInt(n)) | (x >> BigInt(64 - n))) & MASK64;
}

function keccakF1600(st) {
  const bc = new Array(5);
  for (let r = 0; r < KECCAK_ROUNDS; r++) {
    for (let i = 0; i < 5; i++) {
      bc[i] = st[i] ^ st[i + 5] ^ st[i + 10] ^ st[i + 15] ^ st[i + 20];
    }
    for (let i = 0; i < 5; i++) {
      const t = bc[(i + 4) % 5] ^ rotl64(bc[(i + 1) % 5], 1);
      for (let j = 0; j < 25; j += 5) {
        st[j + i] ^= t;
      }
    }
    let t = st[1];
    for (let i = 0; i < 24; i++) {
      const j = PILN[i];
      const tmp = st[j];
      st[j] = rotl64(t, ROTC[i]);
      t = tmp;
    }
    for (let j = 0; j < 25; j += 5) {
      for (let i = 0; i < 5; i++) bc[i] = st[j + i];
      for (let i = 0; i < 5; i++) {
        st[j + i] ^= (~bc[(i + 1) % 5] & MASK64) & bc[(i + 2) % 5];
      }
    }
    st[0] ^= RC[r];
  }
}

export function keccak256Bytes(input) {
  const bytes = typeof input === 'string'
    ? new TextEncoder().encode(input)
    : Uint8Array.from(input);
  const rate = 136; // 1088 bits
  const blocks = Math.ceil((bytes.length + 1) / rate) || 1;
  const padded = new Uint8Array(blocks * rate);
  padded.set(bytes);
  padded[bytes.length] ^= 0x01;
  padded[padded.length - 1] ^= 0x80;

  const st = new Array(25).fill(0n);
  for (let off = 0; off < padded.length; off += rate) {
    for (let w = 0; w < 17; w++) {
      const i = off + w * 8;
      let lane = 0n;
      for (let b = 0; b < 8; b++) {
        lane |= BigInt(padded[i + b]) << BigInt(8 * b);
      }
      st[w] ^= lane;
    }
    keccakF1600(st);
  }

  const out = new Uint8Array(32);
  for (let w = 0; w < 4; w++) {
    let lane = st[w];
    for (let b = 0; b < 8; b++) {
      out[w * 8 + b] = Number((lane >> BigInt(8 * b)) & 0xffn);
    }
  }
  return out;
}

export function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function keccak256Hex(input) {
  return '0x' + bytesToHex(keccak256Bytes(input));
}

export function namehashBytes(name) {
  let node = new Uint8Array(32);
  const clean = String(name || '').trim().toLowerCase();
  if (!clean) return node;
  const labels = clean.split('.').filter(Boolean);
  for (let i = labels.length - 1; i >= 0; i--) {
    const labelHash = keccak256Bytes(labels[i]);
    const combined = new Uint8Array(64);
    combined.set(node, 0);
    combined.set(labelHash, 32);
    node = keccak256Bytes(combined);
  }
  return node;
}

export function namehash(name) {
  return '0x' + bytesToHex(namehashBytes(name));
}

const ETH_RPCS = [
  'https://ethereum-rpc.publicnode.com',
  'https://eth.drpc.org',
  'https://rpc.mevblocker.io',
];
const ENS_REGISTRY = '0x00000000000C2E074eC69A0dFb2997BA6C7d2e1e';
const SEL_RESOLVER = '0x0178b8bf'; // resolver(bytes32)
const SEL_ADDR = '0x3b3b57de'; // addr(bytes32)
const SEL_NAME = '0x691f3431'; // name(bytes32)
const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

export async function ethRpcCall(to, data, rpcs = ETH_RPCS, fetchImpl = globalThis.fetch) {
  let lastErr = null;
  for (const rpc of rpcs) {
    try {
      const res = await fetchImpl(rpc, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'eth_call',
          params: [{ to, data }, 'latest'],
        }),
      });
      if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
      const json = await res.json();
      if (json.error) throw new Error(json.error.message || 'RPC error');
      if (typeof json.result === 'string' && json.result.startsWith('0x')) {
        return json.result;
      }
      throw new Error('Invalid eth_call result');
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('All Ethereum RPC endpoints failed');
}

function extractWordAddress(hexWord) {
  if (!hexWord || !hexWord.startsWith('0x') || hexWord.length < 66) return ZERO_ADDRESS;
  return ('0x' + hexWord.slice(-40)).toLowerCase();
}

function decodeAbiString(hexResult) {
  if (!hexResult || !hexResult.startsWith('0x') || hexResult.length < 130) return null;
  const off = Number(BigInt('0x' + hexResult.slice(2, 66)));
  const start = 2 + off * 2;
  if (hexResult.length < start + 64) return null;
  const len = Number(BigInt('0x' + hexResult.slice(start, start + 64)));
  if (!len) return null;
  const body = hexResult.slice(start + 64, start + 64 + len * 2);
  const bytes = Uint8Array.from((body.match(/../g) || []).map((x) => parseInt(x, 16)));
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes) || null;
}

export async function resolveEnsAddress(name, fetchImpl = globalThis.fetch) {
  const nodeHex = namehash(name).slice(2);
  const resolverWord = await ethRpcCall(ENS_REGISTRY, SEL_RESOLVER + nodeHex, ETH_RPCS, fetchImpl);
  const resolver = extractWordAddress(resolverWord);
  if (resolver === ZERO_ADDRESS) return null;
  const addrWord = await ethRpcCall(resolver, SEL_ADDR + nodeHex, ETH_RPCS, fetchImpl);
  const addr = extractWordAddress(addrWord);
  return addr === ZERO_ADDRESS ? null : addr;
}

export async function resolveEnsName(address, fetchImpl = globalThis.fetch) {
  if (!isValidAddress(address)) return null;
  const reverseDomain = `${address.toLowerCase().replace(/^0x/, '')}.addr.reverse`;
  const nodeHex = namehash(reverseDomain).slice(2);
  const resolverWord = await ethRpcCall(ENS_REGISTRY, SEL_RESOLVER + nodeHex, ETH_RPCS, fetchImpl);
  const resolver = extractWordAddress(resolverWord);
  if (resolver === ZERO_ADDRESS) return null;
  const nameHex = await ethRpcCall(resolver, SEL_NAME + nodeHex, ETH_RPCS, fetchImpl);
  return decodeAbiString(nameHex);
}

export function isValidAddress(value) {
  return /^0x[a-fA-F0-9]{40}$/.test(String(value || '').trim());
}
