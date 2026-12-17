import test from 'node:test';
import assert from 'node:assert/strict';

import {
  keccak256Hex,
  namehash,
  isValidAddress,
  resolveEnsAddress,
  resolveEnsName,
} from '../js/keccak.js';
import {
  buildWrapped2026,
  collectMissingClaimBountyRefs,
  formatWeiToEth,
  isIn2026,
  parseTimestampSec,
} from '../js/wrapped.js';

test('keccak256Hex matches canonical Ethereum vectors and selectors', () => {
  assert.equal(
    keccak256Hex(''),
    '0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470',
  );
  assert.equal(keccak256Hex('chat(bytes)').slice(0, 10), '0x5277e753');
  assert.equal(keccak256Hex('replay(bytes,bytes32)').slice(0, 10), '0xdc39e370');
  assert.equal(keccak256Hex('addr(bytes32)').slice(0, 10), '0x3b3b57de');
  assert.equal(keccak256Hex('resolver(bytes32)').slice(0, 10), '0x0178b8bf');
});

test('namehash matches EIP-137 vitalik.eth vector', () => {
  assert.equal(
    namehash(''),
    '0x0000000000000000000000000000000000000000000000000000000000000000',
  );
  assert.equal(
    namehash('eth'),
    '0x93cdeb708b7545dc668eb9280176169d1c33cfd8ed6f04690a0bcc88a93fc4ae',
  );
  assert.equal(
    namehash('vitalik.eth'),
    '0xee6c4522aab0003e8d14cd40a6af439055fd2577951148c14b6cea9a53475835',
  );
});

test('resolveEnsAddress queries registry and resolver via mock RPC', async () => {
  const calls = [];
  const mockFetch = async (_url, opts) => {
    const body = JSON.parse(opts.body);
    const { to, data } = body.params[0];
    calls.push({ to, data });
    if (to === '0x00000000000C2E074eC69A0dFb2997BA6C7d2e1e') {
      return {
        ok: true,
        async json() {
          return { result: '0x000000000000000000000000231b0ee14048e9dccd1d247744d114a4eb5e8e63' };
        },
      };
    }
    return {
      ok: true,
      async json() {
        return { result: '0x000000000000000000000000d8da6bf26964af9d7eed9e03e53415d37aa96045' };
      },
    };
  };

  const addr = await resolveEnsAddress('vitalik.eth', mockFetch);
  assert.equal(addr, '0xd8da6bf26964af9d7eed9e03e53415d37aa96045');
  assert.equal(calls.length, 2);
  assert.equal(isValidAddress(addr), true);
});

test('2026 timestamp filters handle both Unix strings and ISO-8601 strings', () => {
  assert.equal(isIn2026('1767225599'), false); // 2025-12-31T23:59:59Z
  assert.equal(isIn2026('1767225600'), true); // 2026-01-01T00:00:00Z
  assert.equal(isIn2026('1797100873'), true); // 2026-12-12
  assert.equal(isIn2026('2026-12-14T08:40:27.076Z'), true);
  assert.equal(isIn2026('2025-12-31T23:59:59.000Z'), false);
  assert.equal(parseTimestampSec(null), null);
});

test('buildWrapped2026 includes 2026 v2+v3 activity across active chains and excludes 2025/degen', () => {
  const sample = {
    address: '0x10fc964ef70c8467cd8c53e9ed9347422adf96a8',
    profile: { name: 'kenny' },
    bounties: [
      {
        bountyId: 982,
        onChainId: 982,
        chain: 'base',
        currency: 'eth',
        protocolVersion: 'v2',
        status: 'canceled',
        statusLabel: 'canceled',
        title: 'Old 2025 v2 bounty',
        url: 'https://poidh.xyz/base/bounty/982',
        amount: '3000000000000000',
        amountFormatted: '0.003',
        createdAt: '1765215815', // 2025-12-08
        isMultiplayer: true,
        relationship: {
          contributionAmount: '1250000000000000',
          contributionAmountFormatted: '0.00125',
          createdByProfile: false,
          fundedByProfile: true,
        },
      },
      {
        bountyId: 1602,
        onChainId: 616,
        chain: 'base',
        currency: 'eth',
        protocolVersion: 'v3',
        status: 'in_progress',
        statusLabel: 'open',
        title: '2026 Base Bounty',
        url: 'https://poidh.xyz/base/bounty/1602',
        amount: '5000000000000000',
        amountFormatted: '0.005',
        createdAt: '1797361204', // 2026-12-15
        isMultiplayer: true,
        relationship: {
          contributionAmount: '5000000000000000',
          contributionAmountFormatted: '0.005',
          createdByProfile: true,
          fundedByProfile: true,
        },
      },
      {
        bountyId: 50,
        onChainId: 50,
        chain: 'degen',
        currency: 'degen',
        protocolVersion: 'v2',
        status: 'completed',
        title: 'Retired Degen',
        amount: '1000000000000000000',
        createdAt: '1770000000',
        relationship: { contributionAmount: '1000000000000000000', createdByProfile: true, fundedByProfile: true },
      },
    ],
    claims: [
      {
        claimId: 4801,
        chain: 'base',
        createdAt: '1764262893', // 2025
        isAccepted: true,
        claimStatus: 'won',
        bounty: { bountyId: 909, chain: 'base', currency: 'eth', protocolVersion: 'v2', amount: '10000000000000000' },
      },
      {
        claimId: 5001,
        chain: 'arbitrum',
        createdAt: '1768000000', // 2026 v2 win!
        isAccepted: true,
        claimStatus: 'won',
        title: 'Early Jan 2026 v2 Win',
        bounty: {
          bountyId: 175,
          chain: 'arbitrum',
          currency: 'eth',
          protocolVersion: 'v2',
          title: 'Late 2025 Arbitrum v2 Bounty',
          amount: '2000000000000000',
          amountFormatted: '0.002',
        },
      },
      {
        claimId: 430,
        chain: 'mainnet',
        createdAt: '1797205007', // 2026 v3 win!
        isAccepted: true,
        claimStatus: 'won',
        title: 'Mainnet v3 Win',
        bounty: {
          bountyId: 54,
          chain: 'mainnet',
          currency: 'eth',
          protocolVersion: 'v3',
          title: 'Mainnet Bounty #54',
          amount: '10000000000000000',
          amountFormatted: '0.01',
        },
      },
    ],
    comments: [
      { commentId: 1, body: '2026 note', createdAt: '2026-12-14T08:40:27.076Z', bounty: { bountyId: 1602, chain: 'base', title: '2026 Base Bounty' } },
      { commentId: 2, body: '2025 note', createdAt: '2025-12-14T08:40:27.076Z', bounty: { bountyId: 982, chain: 'base', title: 'Old' } },
    ],
    nfts: [],
    relatedUsers: [],
  };

  const w = buildWrapped2026(sample);
  assert.equal(w.stats.bountiesCreated, 1);
  assert.equal(w.stats.bountiesFunded, 1);
  assert.equal(w.stats.ethContributedFormatted, '0.005');
  assert.equal(w.stats.claimsSubmitted, 2);
  assert.equal(w.stats.claimsWon, 2);
  assert.equal(w.stats.winRatePct, 100);
  assert.equal(w.stats.ethEarnedFormatted, '0.012');
  assert.equal(w.stats.hasV2ActivityIn2026, true);
  assert.equal(w.versionBreakdown.v2.wins, 1);
  assert.equal(w.versionBreakdown.v3.wins, 1);
  assert.equal(w.stats.commentsAuthored, 1);
  assert.equal(w.stats.activeChainsUsed, 3);
  assert.equal(w.stats.isEmpty2026, false);
});

test('buildWrapped2026 handles zero-activity wallets gracefully', () => {
  const w = buildWrapped2026({
    address: '0x0000000000000000000000000000000000000001',
    bounties: [],
    claims: [],
    comments: [],
    nfts: [],
    relatedUsers: [],
  });
  assert.equal(w.stats.isEmpty2026, true);
  assert.equal(w.archetype.title, 'Fresh Canvas Explorer');
  assert.equal(formatWeiToEth(0n), '0');
});

test('collectMissingClaimBountyRefs and bountyDetailsMap hydrate claim pots without amount', () => {
  const payload = {
    address: '0x10fc964ef70c8467cd8c53e9ed9347422adf96a8',
    bounties: [],
    claims: [
      {
        claimId: 430,
        chain: 'mainnet',
        createdAt: '1797205007',
        isAccepted: true,
        claimStatus: 'won',
        title: 'claiming Christmas cheer',
        bounty: {
          bountyId: 54,
          chain: 'mainnet',
          currency: 'eth',
          protocolVersion: 'v3',
          title: 'funding christmas cheer',
          dataUrl: 'https://poidh.xyz/mainnet/bounty/54/data',
        },
      },
      {
        claimId: 5317,
        chain: 'base',
        createdAt: '1768930507',
        isAccepted: false,
        claimStatus: 'not_selected',
        title: 'other claim',
        bounty: {
          bountyId: 986,
          chain: 'base',
          currency: 'eth',
          protocolVersion: 'v2',
          dataUrl: 'https://poidh.xyz/base/bounty/986/data',
        },
      },
    ],
    comments: [],
    nfts: [],
    relatedUsers: [],
  };

  const refs = collectMissingClaimBountyRefs(payload);
  assert.equal(refs.length, 2);
  assert.equal(refs[0].won, true);
  assert.equal(refs[0].key, 'mainnet:54');

  const detailsMap = new Map([
    ['mainnet:54', { amount: '12340000000000000' }],
    ['base:986', { amount: '5000000000000000' }],
  ]);
  const w = buildWrapped2026(payload, { bountyDetailsMap: detailsMap });
  assert.equal(w.stats.ethEarnedFormatted, '0.01234');
  assert.equal(w.records.claimsWon[0].potFormatted, '0.01234');
});

test('resolveEnsName decodes reverse ENS name string via mock RPC', async () => {
  const strHex = Buffer.from('vitalik.eth', 'utf8').toString('hex').padEnd(64, '0');
  const encodedName =
    '0x' +
    '0000000000000000000000000000000000000000000000000000000000000020' +
    '000000000000000000000000000000000000000000000000000000000000000b' +
    strHex;

  const mockFetch = async (_url, opts) => {
    const { to } = JSON.parse(opts.body).params[0];
    if (to === '0x00000000000C2E074eC69A0dFb2997BA6C7d2e1e') {
      return { ok: true, async json() { return { result: '0x000000000000000000000000a2c122be93b0074270ebee7f6b7292c7deb45047' }; } };
    }
    return { ok: true, async json() { return { result: encodedName }; } };
  };

  const name = await resolveEnsName('0xd8da6bf26964af9d7eed9e03e53415d37aa96045', mockFetch);
  assert.equal(name, 'vitalik.eth');
});
