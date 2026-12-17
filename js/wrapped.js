/**
 * Deterministic 2026 poidh Wrapped analytics engine.
 * Covers Ethereum Mainnet (1), Arbitrum (42161), and Base (8453)
 * across BOTH v2 and v3 contracts for activity inside UTC 2026.
 * Uses BigInt wei arithmetic throughout so no floating-point precision is lost.
 */

export const YEAR_2026_START = 1767225600; // 2026-01-01T00:00:00Z
export const YEAR_2026_END = 1798761599; // 2026-12-31T23:59:59Z
export const ACTIVE_CHAINS = ['base', 'arbitrum', 'mainnet'];

export const CHAIN_META = {
  base: { label: 'Base', chainId: 8453, color: '#3b82f6' },
  arbitrum: { label: 'Arbitrum', chainId: 42161, color: '#22d3ee' },
  mainnet: { label: 'Ethereum', chainId: 1, color: '#2de0a5' },
};

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function parseTimestampSec(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value > 1e12 ? Math.floor(value / 1000) : Math.floor(value);
  }
  const str = String(value).trim();
  if (/^\d+$/.test(str)) {
    const n = Number(str);
    return n > 1e12 ? Math.floor(n / 1000) : n;
  }
  const ms = Date.parse(str);
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
}

export function isIn2026(value) {
  const ts = parseTimestampSec(value);
  return ts !== null && ts >= YEAR_2026_START && ts <= YEAR_2026_END;
}

export function toBigIntWei(value) {
  if (value === null || value === undefined || value === '') return 0n;
  const s = String(value).trim();
  if (/^\d+$/.test(s)) return BigInt(s);
  return 0n;
}

export function formatWeiToEth(wei, maxDecimals = 5) {
  const w = typeof wei === 'bigint' ? wei : toBigIntWei(wei);
  if (w === 0n) return '0';
  const neg = w < 0n;
  const abs = neg ? -w : w;
  const base = 10n ** 18n;
  const whole = abs / base;
  const frac = abs % base;
  if (frac === 0n) return `${neg ? '-' : ''}${whole.toString()}`;
  const padded = frac.toString().padStart(18, '0').slice(0, maxDecimals).replace(/0+$/, '');
  return padded ? `${neg ? '-' : ''}${whole.toString()}.${padded}` : `${neg ? '-' : ''}${whole.toString()}`;
}

export function formatEthNumber(wei) {
  return Number(formatWeiToEth(wei, 8));
}

export function shortenAddress(addr) {
  const s = String(addr || '');
  if (!s.startsWith('0x') || s.length < 10) return s;
  return `${s.slice(0, 6)}…${s.slice(-4)}`;
}

export function sanitizePoidhUrl(url, fallbackChain, fallbackId) {
  if (typeof url === 'string' && url.startsWith('https://poidh.xyz/')) return url;
  if (fallbackChain && fallbackId !== undefined && fallbackId !== null) {
    return `https://poidh.xyz/${fallbackChain}/bounty/${fallbackId}`;
  }
  return 'https://poidh.xyz/';
}

function emptyChainBucket() {
  return {
    bountiesCreated: 0,
    bountiesFunded: 0,
    claimsSubmitted: 0,
    claimsWon: 0,
    commentsAuthored: 0,
    ethContributedWei: 0n,
    ethEarnedWei: 0n,
  };
}

function determineArchetype(stats) {
  const totalActions =
    stats.bountiesCreated +
    stats.bountiesFundedButNotCreated +
    stats.claimsSubmitted +
    stats.commentsAuthored;

  if (totalActions === 0) {
    return {
      title: 'Fresh Canvas Explorer',
      badge: '2026 Day Zero',
      tagline: 'Zero 2026 onchain entries yet — every open bounty on poidh is still up for grabs.',
    };
  }
  if (stats.claimsWon >= 3 && stats.claimsWon * 2 >= stats.bountiesCreated) {
    return {
      title: 'Proof Sniper',
      badge: `${stats.winRatePct}% Win Rate`,
      tagline: 'Showed the receipts when it counted and stacked verified onchain wins.',
    };
  }
  if (stats.activeChainsUsed >= 3) {
    return {
      title: 'Omnichain Coordinator',
      badge: '3/3 Active Chains',
      tagline: 'Moved fluidly across Base, Arbitrum, and Ethereum Mainnet throughout 2026.',
    };
  }
  if (stats.bountiesCreated >= 5 && stats.multiplayerFundedCount >= stats.soloFundedCount) {
    return {
      title: 'Multiplayer Architect',
      badge: `${stats.bountiesCreated} Bounties Launched`,
      tagline: 'Turned ideas into shared pots and rallied contributors to fund real proof.',
    };
  }
  if (stats.ethContributedWei > stats.ethEarnedWei && stats.bountiesFunded >= 2) {
    return {
      title: 'Bounty Patron',
      badge: `${formatWeiToEth(stats.ethContributedWei, 4)} ETH Funded`,
      tagline: 'Put real ETH in escrow to make internet and real-world proofs happen.',
    };
  }
  if (stats.claimsSubmitted >= 5) {
    return {
      title: 'Relentless Builder',
      badge: `${stats.claimsSubmitted} Proofs Shipped`,
      tagline: 'Kept shipping claims, experimenting in the arena, and stacking onchain reps.',
    };
  }
  return {
    title: 'Proof Pioneer',
    badge: '2026 Participant',
    tagline: 'Left an authentic onchain footprint across the poidh bounty graph in 2026.',
  };
}

export function collectMissingClaimBountyRefs(accountData) {
  const known = new Set();
  for (const b of accountData?.bounties || []) {
    if (b?.chain && b?.bountyId !== undefined && b?.amount) {
      known.add(`${b.chain}:${b.bountyId}`);
    }
  }
  const refs = new Map();
  for (const c of accountData?.claims || []) {
    const chain = c?.chain || c?.bounty?.chain;
    if (!ACTIVE_CHAINS.includes(chain) || !isIn2026(c?.createdAt)) continue;
    const b = c.bounty || {};
    if (b.amount || b.bountyId === undefined) continue;
    const key = `${chain}:${b.bountyId}`;
    if (known.has(key)) continue;
    const won = Boolean(c.isAccepted) || c.claimStatus === 'won';
    const prev = refs.get(key);
    if (!prev || (won && !prev.won)) {
      refs.set(key, {
        key,
        chain,
        bountyId: b.bountyId,
        dataUrl: b.dataUrl || `https://poidh.xyz/${chain}/bounty/${b.bountyId}/data`,
        won,
      });
    }
  }
  // Prioritize won claims first so earnings are always exact
  return Array.from(refs.values()).sort((a, b) => Number(b.won) - Number(a.won));
}

export function buildWrapped2026(accountData, options = {}) {
  const nowSec = options.nowSec ?? YEAR_2026_END;
  const address = String(accountData?.address || '').toLowerCase();
  const profile = accountData?.profile || {};
  const rawBounties = Array.isArray(accountData?.bounties) ? accountData.bounties : [];
  const rawClaims = Array.isArray(accountData?.claims) ? accountData.claims : [];
  const rawComments = Array.isArray(accountData?.comments) ? accountData.comments : [];
  const rawNfts = Array.isArray(accountData?.nfts) ? accountData.nfts : [];
  const relatedUsers = Array.isArray(accountData?.relatedUsers) ? accountData.relatedUsers : [];
  const bountyDetailsMap = options.bountyDetailsMap instanceof Map ? options.bountyDetailsMap : new Map();

  for (const b of rawBounties) {
    if (b?.chain && b?.bountyId !== undefined && b?.amount && !bountyDetailsMap.has(`${b.chain}:${b.bountyId}`)) {
      bountyDetailsMap.set(`${b.chain}:${b.bountyId}`, b);
    }
  }

  const chains = {
    base: emptyChainBucket(),
    arbitrum: emptyChainBucket(),
    mainnet: emptyChainBucket(),
  };

  const monthly = MONTH_NAMES.map((label, index) => ({
    monthIndex: index,
    label,
    bounties: 0,
    claims: 0,
    comments: 0,
    total: 0,
  }));

  const versionBreakdown = {
    v3: { bounties: 0, claims: 0, wins: 0 },
    v2: { bounties: 0, claims: 0, wins: 0 },
    other: { bounties: 0, claims: 0, wins: 0 },
  };

  const bountiesCreatedList = [];
  const bountiesFundedList = [];
  const claimsSubmittedList = [];
  const claimsWonList = [];
  const commentsList = [];
  const activeDates = new Set();

  let ethContributedWei = 0n;
  let ethContributedActiveCompletedWei = 0n;
  let ethContributedCanceledWei = 0n;
  let ethEarnedGrossWei = 0n;
  let ethEarnedNetEstimateWei = 0n;
  let multiplayerFundedCount = 0;
  let soloFundedCount = 0;
  let biggestFunded = null;
  let biggestWin = null;
  let oldest2026Ts = null;
  let latest2026Ts = null;

  const trackDate = (ts) => {
    if (ts === null) return;
    if (oldest2026Ts === null || ts < oldest2026Ts) oldest2026Ts = ts;
    if (latest2026Ts === null || ts > latest2026Ts) latest2026Ts = ts;
    const d = new Date(ts * 1000);
    activeDates.add(d.toISOString().slice(0, 10));
    return d.getUTCMonth();
  };

  for (const b of rawBounties) {
    if (!ACTIVE_CHAINS.includes(b?.chain)) continue;
    if (!isIn2026(b?.createdAt)) continue;
    const ts = parseTimestampSec(b.createdAt);
    const month = trackDate(ts);
    const ver = b.protocolVersion === 'v3' ? 'v3' : b.protocolVersion === 'v2' ? 'v2' : 'other';
    versionBreakdown[ver].bounties += 1;

    const rel = b.relationship || {};
    const createdByMe = Boolean(rel.createdByProfile) || String(b.creator?.address || '').toLowerCase() === address;
    const contribWei = toBigIntWei(rel.contributionAmount);
    const fundedByMe = Boolean(rel.fundedByProfile) || contribWei > 0n;
    const isEth = (b.currency || 'eth').toLowerCase() === 'eth';
    const url = sanitizePoidhUrl(b.url, b.chain, b.bountyId);

    const record = {
      bountyId: b.bountyId,
      onChainId: b.onChainId,
      chain: b.chain,
      chainLabel: CHAIN_META[b.chain].label,
      protocolVersion: b.protocolVersion || 'v3',
      title: b.title || `Bounty #${b.bountyId}`,
      status: b.status || 'in_progress',
      statusLabel: b.statusLabel || b.status || 'open',
      url,
      createdAt: ts,
      createdIso: new Date(ts * 1000).toISOString(),
      amountFormatted: b.amountFormatted || formatWeiToEth(b.amount),
      contributionWei: contribWei,
      contributionFormatted: rel.contributionAmountFormatted || formatWeiToEth(contribWei),
      createdByProfile: createdByMe,
      fundedByProfile: fundedByMe,
      isMultiplayer: Boolean(b.isMultiplayer),
      priceUsd: Number(b.priceUsd || 0),
    };

    if (createdByMe) {
      bountiesCreatedList.push(record);
      chains[b.chain].bountiesCreated += 1;
    }
    if (fundedByMe) {
      bountiesFundedList.push(record);
      chains[b.chain].bountiesFunded += 1;
      if (record.isMultiplayer) multiplayerFundedCount += 1;
      else soloFundedCount += 1;
      if (isEth) {
        ethContributedWei += contribWei;
        chains[b.chain].ethContributedWei += contribWei;
        if (record.status === 'canceled') ethContributedCanceledWei += contribWei;
        else ethContributedActiveCompletedWei += contribWei;
        if (!biggestFunded || contribWei > biggestFunded.contributionWei) {
          biggestFunded = record;
        }
      }
    }
    if (month !== undefined) {
      monthly[month].bounties += 1;
      monthly[month].total += 1;
    }
  }

  for (const c of rawClaims) {
    const chain = c?.chain || c?.bounty?.chain;
    if (!ACTIVE_CHAINS.includes(chain)) continue;
    if (!isIn2026(c?.createdAt)) continue;
    const ts = parseTimestampSec(c.createdAt);
    const month = trackDate(ts);
    const verRaw = c?.bounty?.protocolVersion || c?.protocolVersion || 'v3';
    const ver = verRaw === 'v3' ? 'v3' : verRaw === 'v2' ? 'v2' : 'other';
    versionBreakdown[ver].claims += 1;

    const b = c.bounty || {};
    const detail = bountyDetailsMap.get(`${chain}:${b.bountyId}`);
    const won = Boolean(c.isAccepted) || c.claimStatus === 'won';
    const rawAmount = b.amount ?? detail?.amount;
    const potWei = toBigIntWei(rawAmount);
    const isEth = (b.currency || detail?.currency || 'eth').toLowerCase() === 'eth';
    const url = sanitizePoidhUrl(b.url, chain, b.bountyId);

    const record = {
      claimId: c.claimId,
      onChainId: c.onChainId,
      chain,
      chainLabel: CHAIN_META[chain].label,
      protocolVersion: verRaw,
      title: c.title || `Claim #${c.claimId}`,
      description: c.description || '',
      proofUri: c.proofUri || '',
      claimStatus: c.claimStatus || (won ? 'won' : 'pending'),
      isAccepted: won,
      createdAt: ts,
      createdIso: new Date(ts * 1000).toISOString(),
      bountyId: b.bountyId,
      bountyTitle: b.title || detail?.title || `Bounty #${b.bountyId ?? '?'}`,
      bountyUrl: url,
      bountyCreatedAt: parseTimestampSec(b.createdAt ?? detail?.createdAt),
      potWei,
      potFormatted: b.amountFormatted || detail?.amountFormatted || formatWeiToEth(potWei),
      priceUsd: Number(b.priceUsd || detail?.priceUsd || 0),
    };

    claimsSubmittedList.push(record);
    chains[chain].claimsSubmitted += 1;
    if (month !== undefined) {
      monthly[month].claims += 1;
      monthly[month].total += 1;
    }

    if (won) {
      claimsWonList.push(record);
      chains[chain].claimsWon += 1;
      versionBreakdown[ver].wins += 1;
      if (isEth) {
        ethEarnedGrossWei += potWei;
        // poidh v3 applies a 2.5% protocol fee on payout (975 / 1000)
        const netWei = ver === 'v3' ? (potWei * 975n) / 1000n : potWei;
        ethEarnedNetEstimateWei += netWei;
        chains[chain].ethEarnedWei += potWei;
        if (!biggestWin || potWei > biggestWin.potWei) {
          biggestWin = record;
        }
      }
    }
  }

  for (const cm of rawComments) {
    const chain = cm?.bounty?.chain;
    if (chain && !ACTIVE_CHAINS.includes(chain)) continue;
    if (!isIn2026(cm?.createdAt)) continue;
    const ts = parseTimestampSec(cm.createdAt);
    const month = trackDate(ts);
    const b = cm.bounty || {};
    commentsList.push({
      commentId: cm.commentId,
      body: cm.body || '',
      createdAt: ts,
      createdIso: new Date(ts * 1000).toISOString(),
      bountyTitle: b.title || `Bounty #${b.bountyId ?? '?'}`,
      bountyUrl: sanitizePoidhUrl(b.url, b.chain, b.bountyId),
      chain: b.chain || 'base',
    });
    if (chain && chains[chain]) chains[chain].commentsAuthored += 1;
    if (month !== undefined) {
      monthly[month].comments += 1;
      monthly[month].total += 1;
    }
  }

  const nfts2026Count = rawNfts.filter((n) => {
    const ch = n?.chain || n?.bounty?.chain;
    return (!ch || ACTIVE_CHAINS.includes(ch)) && isIn2026(n?.createdAt);
  }).length;

  bountiesCreatedList.sort((a, b) => b.createdAt - a.createdAt);
  bountiesFundedList.sort((a, b) => b.createdAt - a.createdAt);
  claimsSubmittedList.sort((a, b) => b.createdAt - a.createdAt);
  claimsWonList.sort((a, b) => b.createdAt - a.createdAt);
  commentsList.sort((a, b) => b.createdAt - a.createdAt);

  const activeChainsUsed = ACTIVE_CHAINS.filter((c) => {
    const k = chains[c];
    return k.bountiesCreated + k.bountiesFunded + k.claimsSubmitted + k.commentsAuthored > 0;
  }).length;

  const busiestMonth = monthly.reduce(
    (best, m) => (m.total > best.total ? m : best),
    monthly[0],
  );

  const bountiesFundedButNotCreated = bountiesFundedList.filter((b) => !b.createdByProfile).length;
  const claimsSubmitted = claimsSubmittedList.length;
  const claimsWon = claimsWonList.length;
  const winRatePct = claimsSubmitted > 0 ? Math.round((claimsWon / claimsSubmitted) * 100) : 0;

  const stats = {
    bountiesCreated: bountiesCreatedList.length,
    bountiesFunded: bountiesFundedList.length,
    bountiesFundedButNotCreated,
    claimsSubmitted,
    claimsWon,
    winRatePct,
    commentsAuthored: commentsList.length,
    nftsMintedOrWon2026: nfts2026Count,
    ethContributedWei,
    ethContributedFormatted: formatWeiToEth(ethContributedWei),
    ethContributedActiveCompletedFormatted: formatWeiToEth(ethContributedActiveCompletedWei),
    ethContributedCanceledFormatted: formatWeiToEth(ethContributedCanceledWei),
    ethEarnedGrossWei,
    ethEarnedFormatted: formatWeiToEth(ethEarnedGrossWei),
    ethEarnedNetEstimateWei,
    ethEarnedNetFormatted: formatWeiToEth(ethEarnedNetEstimateWei),
    multiplayerFundedCount,
    soloFundedCount,
    activeChainsUsed,
    activeDays2026: activeDates.size,
    busiestMonth: busiestMonth.total > 0 ? busiestMonth : null,
    oldest2026Ts,
    latest2026Ts,
    hasV2ActivityIn2026: versionBreakdown.v2.bounties + versionBreakdown.v2.claims > 0,
    isEmpty2026:
      bountiesCreatedList.length === 0 &&
      bountiesFundedList.length === 0 &&
      claimsSubmitted === 0 &&
      commentsList.length === 0,
  };

  const archetype = determineArchetype(stats);
  const displayName =
    profile.name ||
    profile.farcasterHandle ||
    profile.twitterHandle ||
    shortenAddress(address);

  return {
    address,
    displayName,
    profile,
    stats,
    archetype,
    chains,
    monthly,
    versionBreakdown,
    highlights: {
      biggestFunded,
      biggestWin,
      topCollaborators: relatedUsers.slice(0, 6),
    },
    records: {
      bountiesCreated: bountiesCreatedList,
      bountiesFunded: bountiesFundedList,
      claimsSubmitted: claimsSubmittedList,
      claimsWon: claimsWonList,
      comments: commentsList,
    },
    generatedAtSec: nowSec,
  };
}
