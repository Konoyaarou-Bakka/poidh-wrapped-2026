/**
 * Main UI controller for poidh Wrapped 2026 (Bounty #1592).
 * 100% read-only: zero sign-up, zero wallet connection, zero signing.
 */

import { isValidAddress, resolveEnsAddress, resolveEnsName } from './keccak.js';
import { renderShareCard } from './card.js';
import {
  ACTIVE_CHAINS,
  CHAIN_META,
  buildWrapped2026,
  collectMissingClaimBountyRefs,
  formatWeiToEth,
  shortenAddress,
} from './wrapped.js';

const POIDH_ACCOUNT_DATA = (addr) => `https://poidh.xyz/account/${addr.toLowerCase()}/data`;

const HANDLE_DIRECTORY = new Map([
  ['kenny', '0x10fc964ef70c8467cd8c53e9ed9347422adf96a8'],
  ['kennyistyping', '0x10fc964ef70c8467cd8c53e9ed9347422adf96a8'],
  ['geesmike', '0x4123282cf01ff00d31ce2834863dd266a2fe6806'],
  ['zaal', '0x7234c36a71ec237c2ae7698e8916e0735001e9af'],
  ['poidhbot', '0x4200ac338555e25b20c8fe82ac02a5c8d4e5a5b4'],
  ['nftcutie', '0x41f2600443691cba7775f0488d87ada2f279a64d'],
  ['naaate', '0x5be8bdc96c423f265fc589ff8611e4c72ee94dca'],
  ['epicdylan', '0x18a85ad341b2d6a2bd67fbb104b4827b922a2a3c'],
  ['justalexty', '0xf391eee70a073e9ed53ebd3b9836644fdfe1b7c6'],
  ['kenny.wei', '0x07bd76c8f0a6d3c5b54780f30ebd5a612527b278'],
]);

const bountyDetailsCache = new Map();

function indexUserProfiles(accountData) {
  const candidates = [accountData?.profile, ...(accountData?.relatedUsers || [])].filter(Boolean);
  for (const u of candidates) {
    if (!isValidAddress(u.address)) continue;
    const addr = u.address.toLowerCase();
    for (const alias of [u.name, u.farcasterHandle, u.twitterHandle]) {
      if (alias && typeof alias === 'string') {
        HANDLE_DIRECTORY.set(alias.replace(/^@/, '').trim().toLowerCase(), addr);
      }
    }
  }
}

const state = {
  wrapped: null,
  compareWrapped: null,
  slideIndex: 0,
  activeTab: 'bounties',
  cardFormat: 'x',
  muted: true,
};

const $ = (id) => document.getElementById(id);

function escapeHtml(s) {
  return String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function playChime(index = 0) {
  if (state.muted) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = playChime.ctx || (playChime.ctx = new AudioCtx());
    const notes = [261.63, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
    const freq = notes[index % notes.length];
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.04, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
  } catch {
    // Audio optional
  }
}

async function resolveInputToAddress(rawInput) {
  const query = String(rawInput || '').trim();
  if (!query) throw new Error('Enter an Ethereum address (0x...) or ENS name (e.g. degencummunist.eth).');

  if (isValidAddress(query)) {
    return { address: query.toLowerCase(), resolvedLabel: null };
  }

  const normalized = query.replace(/^@/, '').toLowerCase();
  if (HANDLE_DIRECTORY.has(normalized)) {
    return { address: HANDLE_DIRECTORY.get(normalized), resolvedLabel: query };
  }

  // Try Ethereum Mainnet ENS resolution (exact domain or <handle>.eth)
  const ensCandidate = normalized.includes('.') ? normalized : `${normalized}.eth`;
  try {
    const resolved = await resolveEnsAddress(ensCandidate);
    if (resolved && isValidAddress(resolved)) {
      HANDLE_DIRECTORY.set(normalized, resolved);
      return { address: resolved, resolvedLabel: ensCandidate };
    }
  } catch {
    // Continue to helpful error
  }

  throw new Error(`Could not resolve "${query}" to an Ethereum address. Try a full 0x address or .eth ENS name.`);
}

async function hydrateClaimBounties(accountData) {
  const missing = collectMissingClaimBountyRefs(accountData).filter((r) => !bountyDetailsCache.has(r.key));
  const targets = missing.slice(0, 60);
  const batchSize = 8;
  for (let i = 0; i < targets.length; i += batchSize) {
    const chunk = targets.slice(i, i + batchSize);
    await Promise.all(
      chunk.map(async (ref) => {
        try {
          const r = await fetch(ref.dataUrl);
          if (r.ok) {
            const detail = await r.json();
            bountyDetailsCache.set(ref.key, detail);
          }
        } catch {
          // Best-effort bounty pot enrichment
        }
      }),
    );
  }
}

async function fetchAccountPayload(address, resolvedLabel = null) {
  const res = await fetch(POIDH_ACCOUNT_DATA(address));
  if (res.status === 404) {
    return {
      address: address.toLowerCase(),
      profile: { address: address.toLowerCase(), name: resolvedLabel || null },
      bounties: [],
      claims: [],
      nfts: [],
      comments: [],
      relatedUsers: [],
    };
  }
  if (!res.ok) {
    throw new Error(`poidh data returned HTTP ${res.status}`);
  }
  const data = await res.json();
  if (resolvedLabel && !data?.profile?.name) {
    data.profile = Object.assign({}, data.profile, { name: resolvedLabel });
  }
  indexUserProfiles(data);

  await Promise.all([
    hydrateClaimBounties(data),
    (async () => {
      if (!data?.profile?.name && !data?.profile?.farcasterHandle && !data?.profile?.twitterHandle) {
        try {
          const ensName = await resolveEnsName(address);
          if (ensName) {
            data.profile = Object.assign({}, data.profile, { name: ensName });
          }
        } catch {
          // Optional reverse ENS enrichment
        }
      }
    })(),
  ]);
  return data;
}

function buildSlides(w) {
  const s = w.stats;
  if (s.isEmpty2026) {
    return [
      {
        eyebrow: 'CHAPTER 01 · IDENTITY',
        title: '2026: A Blank Canvas on poidh',
        subtitle: `${w.displayName} · ${w.address}`,
        hero: '0',
        heroLabel: '2026 Onchain Records',
        body: `This wallet has zero recorded bounties, claims, or comments on poidh across Base, Arbitrum, and Ethereum Mainnet in UTC 2026 so far.`,
        chips: [w.archetype.title, '2026 Day Zero', 'Base · Arbitrum · Mainnet', 'v2 & v3 Checked'],
        extraHtml: `
          <div class="empty-cta-box">
            <p>Want to leave your first mark in 2026? Browse live open bounties and submit your first proof on poidh.</p>
            <div class="cta-row">
              <a class="btn-secondary" href="https://poidh.xyz/?tab=open&sort=value" target="_blank" rel="noopener">Explore Open Bounties ↗</a>
              <a class="btn-secondary" href="https://poidh.xyz/base/bounty/1592" target="_blank" rel="noopener">Bounty #1592 ↗</a>
            </div>
          </div>
        `,
      },
      {
        eyebrow: 'CHAPTER 02 · YOUR SHARE CARD',
        title: 'Still Worth Sharing',
        subtitle: 'Every poidh journey starts at block zero.',
        hero: 'READY',
        heroLabel: 'Shareable PNG Export Below',
        body: 'Download your Day-Zero Wrapped card for X or Farcaster, or inspect another address using the quick demo wallets above.',
        chips: ['1200×675 X PNG', '1200×900 Farcaster PNG'],
        extraHtml: `<p class="muted-note">Scroll down to export your share card or compare against any active builder.</p>`,
      },
    ];
  }

  const topChainKey = ACTIVE_CHAINS.reduce((best, ch) => {
    const cur = w.chains[ch];
    const bestObj = w.chains[best];
    const scoreCur = cur.bountiesFunded + cur.claimsSubmitted + cur.commentsAuthored;
    const scoreBest = bestObj.bountiesFunded + bestObj.claimsSubmitted + bestObj.commentsAuthored;
    return scoreCur > scoreBest ? ch : best;
  }, 'base');

  const maxMonth = Math.max(1, ...w.monthly.map((m) => m.total));
  const barsHtml = w.monthly
    .map(
      (m) => `
      <div class="month-col" title="${m.label}: ${m.total} events (${m.bounties} bounties, ${m.claims} claims, ${m.comments} comments)">
        <div class="month-val">${m.total || ''}</div>
        <div class="month-bar-wrap">
          <div class="month-bar" style="height:${Math.max(4, Math.round((m.total / maxMonth) * 100))}%"></div>
        </div>
        <div class="month-lbl">${m.label}</div>
      </div>
    `,
    )
    .join('');

  const chainCardsHtml = ACTIVE_CHAINS.map((ch) => {
    const k = w.chains[ch];
    const meta = CHAIN_META[ch];
    return `
      <div class="mini-chain-card">
        <div class="mini-chain-head"><span class="dot" style="background:${meta.color}"></span>${meta.label}</div>
        <div class="mini-chain-grid">
          <div><strong>${k.bountiesCreated}</strong><span>Created</span></div>
          <div><strong>${k.bountiesFunded}</strong><span>Funded</span></div>
          <div><strong>${k.claimsWon}/${k.claimsSubmitted}</strong><span>Won/Claims</span></div>
          <div><strong>${formatWeiToEth(k.ethEarnedWei, 4)}Ξ</strong><span>Earned</span></div>
        </div>
      </div>
    `;
  }).join('');

  const collabHtml = w.highlights.topCollaborators.length
    ? `<div class="collab-list">${w.highlights.topCollaborators
        .map(
          (u) => `
        <button class="collab-pill" data-inspect-address="${escapeHtml(u.address)}" type="button">
          ${escapeHtml(u.name || u.farcasterHandle || u.twitterHandle || shortenAddress(u.address))}
          <span class="collab-sub">${escapeHtml((u.relationships || []).slice(0, 1).join('') || 'poidh graph')}</span>
        </button>
      `,
        )
        .join('')}</div>`
    : `<p class="muted-note">No co-funders or counterparties recorded in 2026 yet.</p>`;

  const biggestWinHtml = w.highlights.biggestWin
    ? `<div class="highlight-banner">
         <span>Top 2026 Win:</span>
         <a href="${escapeHtml(w.highlights.biggestWin.bountyUrl)}" target="_blank" rel="noopener">
           ${escapeHtml(w.highlights.biggestWin.bountyTitle)} (${escapeHtml(w.highlights.biggestWin.potFormatted)} ETH on ${escapeHtml(w.highlights.biggestWin.chainLabel)}) ↗
         </a>
       </div>`
    : '';

  const biggestFundedHtml = w.highlights.biggestFunded
    ? `<div class="highlight-banner">
         <span>Largest 2026 Contribution:</span>
         <a href="${escapeHtml(w.highlights.biggestFunded.url)}" target="_blank" rel="noopener">
           ${escapeHtml(w.highlights.biggestFunded.title)} (${escapeHtml(w.highlights.biggestFunded.contributionFormatted)} ETH on ${escapeHtml(w.highlights.biggestFunded.chainLabel)}) ↗
         </a>
       </div>`
    : '';

  return [
    {
      eyebrow: 'CHAPTER 01 · YOUR 2026 IDENTITY',
      title: w.displayName,
      subtitle: w.address,
      hero: w.archetype.title,
      heroLabel: w.archetype.badge,
      body: w.archetype.tagline,
      chips: [
        `${s.activeChainsUsed}/3 Active Chains`,
        `${s.activeDays2026} Active Days`,
        s.hasV2ActivityIn2026 ? 'Includes v2 + v3 Activity' : 'poidh v3',
      ],
      extraHtml: '',
    },
    {
      eyebrow: 'CHAPTER 02 · MONTHLY PULSE',
      title: s.busiestMonth ? `Peak Season: ${s.busiestMonth.label} 2026` : '2026 Cadence',
      subtitle: `${s.bountiesFunded + s.claimsSubmitted + s.commentsAuthored} total actions across UTC 2026`,
      hero: `${s.busiestMonth ? s.busiestMonth.total : 0}`,
      heroLabel: s.busiestMonth ? `Events in ${s.busiestMonth.label}` : 'Events',
      body: 'Every bounty created or funded, claim submitted, and comment authored across Ethereum, Arbitrum, and Base.',
      chips: [`${s.commentsAuthored} Comments`, `${s.nftsMintedOrWon2026} Claim NFTs`],
      extraHtml: `<div class="month-chart">${barsHtml}</div>`,
    },
    {
      eyebrow: 'CHAPTER 03 · BOUNTY PATRONAGE',
      title: 'Putting ETH in Escrow',
      subtitle: `${s.bountiesCreated} created · ${s.bountiesFunded} funded (${s.bountiesFundedButNotCreated} co-funded)`,
      hero: `${s.ethContributedFormatted} Ξ`,
      heroLabel: 'Total ETH Contributed in 2026',
      body: `Active & completed escrow: ${s.ethContributedActiveCompletedFormatted} ETH · Canceled/refunded: ${s.ethContributedCanceledFormatted} ETH. Split: ${s.multiplayerFundedCount} multiplayer, ${s.soloFundedCount} solo.`,
      chips: [`${s.bountiesCreated} Created`, `${s.bountiesFunded} Funded`],
      extraHtml: biggestFundedHtml,
    },
    {
      eyebrow: 'CHAPTER 04 · PROOF & VICTORIES',
      title: 'Shipping Receipts',
      subtitle: `${s.claimsSubmitted} claims submitted · ${s.claimsWon} accepted wins`,
      hero: `${s.ethEarnedFormatted} Ξ`,
      heroLabel: `Gross Bounty ETH Earned (~${s.ethEarnedNetFormatted} ETH net post-2.5% fee)`,
      body:
        w.versionBreakdown.v2.wins > 0
          ? `Includes ${w.versionBreakdown.v2.wins} winning claim(s) in 2026 on older v2 contracts plus ${w.versionBreakdown.v3.wins} on v3.`
          : `Win conversion rate: ${s.winRatePct}% across all 2026 claims submitted.`,
      chips: [`${s.claimsWon} Wins`, `${s.winRatePct}% Win Rate`],
      extraHtml: biggestWinHtml,
    },
    {
      eyebrow: 'CHAPTER 05 · CHAIN & PROTOCOL FOOTPRINT',
      title: `Home Turf: ${CHAIN_META[topChainKey].label}`,
      subtitle: `v3 records: ${w.versionBreakdown.v3.bounties} bounties, ${w.versionBreakdown.v3.claims} claims · v2 in 2026: ${w.versionBreakdown.v2.claims} claims`,
      hero: `${s.activeChainsUsed} / 3`,
      heroLabel: 'Active Ethereum Chains Touched',
      body: 'Broken down across Base, Arbitrum, and Ethereum Mainnet (Degen retired chain excluded from 2026 ETH totals).',
      chips: ['Base 8453', 'Arbitrum 42161', 'Ethereum 1'],
      extraHtml: `<div class="mini-chain-row">${chainCardsHtml}</div>`,
    },
    {
      eyebrow: 'CHAPTER 06 · COORDINATION GRAPH',
      title: 'Who You Built With',
      subtitle: 'Click any collaborator below to open their 2026 Wrapped',
      hero: `${w.highlights.topCollaborators.length}`,
      heroLabel: 'Top Connected Accounts Shown',
      body: 'Co-funders, bounty creators, and winners connected to your 2026 poidh graph.',
      chips: ['Open Graph', '1-Click Inspect'],
      extraHtml: collabHtml,
    },
    {
      eyebrow: 'CHAPTER 07 · EXPORT & SHARE',
      title: 'Your 2026 Card Is Ready',
      subtitle: 'PNG cards formatted natively for X (16:9) & Farcaster (4:3)',
      hero: `${w.archetype.badge}`,
      heroLabel: `${w.displayName} · 2026`,
      body: 'Use the Share Studio right below to download your PNG or post straight to X or Farcaster, then audit every receipt.',
      chips: ['PNG Export', 'Receipts Linked'],
      extraHtml: `<div class="cta-row"><a class="btn-secondary" href="#share-studio">Jump to Share Card ↓</a><a class="btn-secondary" href="#receipts-section">Browse All Receipts ↓</a></div>`,
    },
  ];
}

function renderStory() {
  const w = state.wrapped;
  if (!w) return;
  const slides = buildSlides(w);
  state.slideIndex = Math.max(0, Math.min(state.slideIndex, slides.length - 1));
  const slide = slides[state.slideIndex];

  $('story-progress').innerHTML = slides
    .map(
      (_, i) =>
        `<button class="progress-seg ${i === state.slideIndex ? 'active' : i < state.slideIndex ? 'done' : ''}" data-slide="${i}" aria-label="Slide ${i + 1}" type="button"></button>`,
    )
    .join('');

  $('story-stage').innerHTML = `
    <div class="slide-eyebrow">${escapeHtml(slide.eyebrow)}</div>
    <h2 class="slide-title">${escapeHtml(slide.title)}</h2>
    <div class="slide-subtitle">${escapeHtml(slide.subtitle)}</div>
    <div class="slide-hero">${escapeHtml(slide.hero)}</div>
    <div class="slide-hero-label">${escapeHtml(slide.heroLabel)}</div>
    <p class="slide-body">${escapeHtml(slide.body)}</p>
    <div class="chip-row">${slide.chips.map((c) => `<span class="chip">${escapeHtml(c)}</span>`).join('')}</div>
    ${slide.extraHtml}
  `;

  $('slide-counter').textContent = `${state.slideIndex + 1} / ${slides.length}`;
  $('prev-slide').disabled = state.slideIndex === 0;
  $('next-slide').disabled = state.slideIndex === slides.length - 1;
}

function renderReceipts() {
  const w = state.wrapped;
  if (!w) return;
  const container = $('receipts-content');
  const tab = state.activeTab;

  if (tab === 'bounties') {
    const merged = new Map();
    for (const b of w.records.bountiesCreated) merged.set(`${b.chain}:${b.bountyId}`, b);
    for (const b of w.records.bountiesFunded) merged.set(`${b.chain}:${b.bountyId}`, b);
    const items = Array.from(merged.values()).sort((a, b) => b.createdAt - a.createdAt);
    if (!items.length) {
      container.innerHTML = `<div class="empty-table">No 2026 bounties created or funded on Base, Arbitrum, or Mainnet.</div>`;
      return;
    }
    container.innerHTML = `
      <div class="receipt-list">
        ${items
          .map(
            (b) => `
          <a class="receipt-row" href="${escapeHtml(b.url)}" target="_blank" rel="noopener">
            <div class="receipt-main">
              <div class="receipt-title">${escapeHtml(b.title)}</div>
              <div class="receipt-meta">
                <span class="tag tag-${escapeHtml(b.chain)}">${escapeHtml(b.chainLabel)}</span>
                <span class="tag">${escapeHtml(b.protocolVersion)}</span>
                <span class="tag">${b.createdByProfile ? 'Created' : 'Co-funded'}</span>
                <span class="tag">${escapeHtml(b.statusLabel)}</span>
                <span>${escapeHtml(b.createdIso.slice(0, 10))}</span>
              </div>
            </div>
            <div class="receipt-amt">
              <strong>${escapeHtml(b.contributionFormatted)} ETH</strong>
              <span>Pot: ${escapeHtml(b.amountFormatted)} ETH ↗</span>
            </div>
          </a>
        `,
          )
          .join('')}
      </div>
    `;
  } else if (tab === 'claims') {
    const items = w.records.claimsSubmitted;
    if (!items.length) {
      container.innerHTML = `<div class="empty-table">No 2026 claims submitted on Base, Arbitrum, or Mainnet.</div>`;
      return;
    }
    container.innerHTML = `
      <div class="receipt-list">
        ${items
          .map(
            (c) => `
          <a class="receipt-row ${c.isAccepted ? 'won-row' : ''}" href="${escapeHtml(c.bountyUrl)}" target="_blank" rel="noopener">
            <div class="receipt-main">
              <div class="receipt-title">${escapeHtml(c.title)} <span class="muted">on ${escapeHtml(c.bountyTitle)}</span></div>
              <div class="receipt-meta">
                <span class="tag tag-${escapeHtml(c.chain)}">${escapeHtml(c.chainLabel)}</span>
                <span class="tag">${escapeHtml(c.protocolVersion)}</span>
                <span class="tag ${c.isAccepted ? 'tag-win' : ''}">${c.isAccepted ? 'WON' : escapeHtml(c.claimStatus)}</span>
                <span>${escapeHtml(c.createdIso.slice(0, 10))}</span>
              </div>
            </div>
            <div class="receipt-amt">
              <strong>${escapeHtml(c.potFormatted)} ETH</strong>
              <span>Bounty #${escapeHtml(c.bountyId)} ↗</span>
            </div>
          </a>
        `,
          )
          .join('')}
      </div>
    `;
  } else if (tab === 'comments') {
    const items = w.records.comments;
    if (!items.length) {
      container.innerHTML = `<div class="empty-table">No public comments authored in 2026.</div>`;
      return;
    }
    container.innerHTML = `
      <div class="receipt-list">
        ${items
          .map(
            (cm) => `
          <a class="receipt-row" href="${escapeHtml(cm.bountyUrl)}" target="_blank" rel="noopener">
            <div class="receipt-main">
              <div class="receipt-title">${escapeHtml(cm.body.slice(0, 180))}${cm.body.length > 180 ? '…' : ''}</div>
              <div class="receipt-meta">
                <span class="tag tag-${escapeHtml(cm.chain)}">${escapeHtml(cm.chain)}</span>
                <span>On: ${escapeHtml(cm.bountyTitle)}</span>
                <span>${escapeHtml(cm.createdIso.slice(0, 10))}</span>
              </div>
            </div>
            <div class="receipt-amt"><span>Open ↗</span></div>
          </a>
        `,
          )
          .join('')}
      </div>
    `;
  } else if (tab === 'compare') {
    renderComparePanel(container);
  }
}

function renderComparePanel(container) {
  const a = state.wrapped;
  const b = state.compareWrapped;
  const rows = b
    ? [
        ['Bounties Created', a.stats.bountiesCreated, b.stats.bountiesCreated],
        ['Bounties Funded', a.stats.bountiesFunded, b.stats.bountiesFunded],
        ['ETH Contributed', `${a.stats.ethContributedFormatted} Ξ`, `${b.stats.ethContributedFormatted} Ξ`],
        ['Claims Submitted', a.stats.claimsSubmitted, b.stats.claimsSubmitted],
        ['Claims Won', `${a.stats.claimsWon} (${a.stats.winRatePct}%)`, `${b.stats.claimsWon} (${b.stats.winRatePct}%)`],
        ['ETH Earned (Gross)', `${a.stats.ethEarnedFormatted} Ξ`, `${b.stats.ethEarnedFormatted} Ξ`],
        ['Active Chains', `${a.stats.activeChainsUsed}/3`, `${b.stats.activeChainsUsed}/3`],
      ]
    : [];

  container.innerHTML = `
    <div class="compare-box">
      <form id="compare-form" class="compare-form">
        <input id="compare-input" type="text" placeholder="Compare with 0x... address or ENS (e.g. geesmike)" value="${b ? escapeHtml(b.address) : ''}" />
        <button class="btn-primary" type="submit">Compare 2026</button>
      </form>
      <div id="compare-error" class="error-inline"></div>
      ${
        b
          ? `<div class="compare-table">
              <div class="cmp-head"><div>Metric</div><div>${escapeHtml(a.displayName)}</div><div>${escapeHtml(b.displayName)}</div></div>
              ${rows
                .map(
                  ([label, v1, v2]) =>
                    `<div class="cmp-row"><div>${escapeHtml(label)}</div><strong>${escapeHtml(v1)}</strong><strong>${escapeHtml(v2)}</strong></div>`,
                )
                .join('')}
            </div>`
          : `<p class="muted-note">Compare any two wallets side-by-side across all 2026 Base, Arbitrum, and Mainnet activity.</p>`
      }
    </div>
  `;

  const form = $('compare-form');
  if (form) {
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const val = $('compare-input').value;
      const errEl = $('compare-error');
      errEl.textContent = '';
      try {
        const { address, resolvedLabel } = await resolveInputToAddress(val);
        const payload = await fetchAccountPayload(address, resolvedLabel);
        state.compareWrapped = buildWrapped2026(payload, { bountyDetailsMap: bountyDetailsCache });
        renderReceipts();
      } catch (err) {
        errEl.textContent = err.message;
      }
    });
  }
}

function updateShareStudio() {
  const w = state.wrapped;
  if (!w) return;
  const canvas = $('share-canvas');
  renderShareCard(canvas, w, state.cardFormat);

  const s = w.stats;
  const text = s.isEmpty2026
    ? `Checked my 2026 @poidhxyz Wrapped — Day Zero on Base, Arbitrum & Ethereum! Ready to claim my first bounty on poidh.xyz (via Bounty #1592)`
    : `My 2026 @poidhxyz Wrapped: ${w.archetype.title} — ${s.bountiesFunded} bounties funded (${s.ethContributedFormatted} ETH), ${s.claimsWon}/${s.claimsSubmitted} claims won (${s.ethEarnedFormatted} ETH) across ${s.activeChainsUsed} chains! Built for poidh.xyz/base/bounty/1592`;

  const shareUrl = `${window.location.origin}${window.location.pathname}?address=${w.address}`;
  $('share-x-btn').href = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(shareUrl)}`;
  $('share-fc-btn').href = `https://warpcast.com/~/compose?text=${encodeURIComponent(`${text}\n\n${shareUrl}`)}`;
}

async function loadWallet(rawInput, syncUrl = true) {
  const errBox = $('lookup-error');
  const loader = $('lookup-status');
  errBox.textContent = '';
  loader.textContent = 'Resolving wallet & loading 2026 poidh records across Mainnet, Arbitrum, Base…';

  try {
    const { address, resolvedLabel } = await resolveInputToAddress(rawInput);
    const payload = await fetchAccountPayload(address, resolvedLabel);
    state.wrapped = buildWrapped2026(payload, { bountyDetailsMap: bountyDetailsCache });
    state.slideIndex = 0;

    if (syncUrl && window.history?.replaceState) {
      const next = new URL(window.location.href);
      next.searchParams.set('address', address);
      window.history.replaceState(null, '', next.toString());
    }

    $('results-shell').classList.remove('hidden');
    renderStory();
    updateShareStudio();
    renderReceipts();
    loader.textContent = `Loaded ${state.wrapped.displayName} (${shortenAddress(address)}) · 2026 UTC`;
    playChime(0);
  } catch (err) {
    loader.textContent = '';
    errBox.textContent = err.message || 'Failed to load wallet data.';
  }
}

function initEvents() {
  $('lookup-form').addEventListener('submit', (e) => {
    e.preventDefault();
    loadWallet($('wallet-input').value);
  });

  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const addr = btn.getAttribute('data-preset');
      $('wallet-input').value = addr;
      loadWallet(addr);
    });
  });

  $('prev-slide').addEventListener('click', () => {
    if (state.slideIndex > 0) {
      state.slideIndex -= 1;
      renderStory();
      playChime(state.slideIndex);
    }
  });

  $('next-slide').addEventListener('click', () => {
    const max = buildSlides(state.wrapped).length - 1;
    if (state.slideIndex < max) {
      state.slideIndex += 1;
      renderStory();
      playChime(state.slideIndex);
    }
  });

  $('story-progress').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-slide]');
    if (!btn) return;
    state.slideIndex = Number(btn.getAttribute('data-slide'));
    renderStory();
    playChime(state.slideIndex);
  });

  $('story-stage').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-inspect-address]');
    if (!btn) return;
    const addr = btn.getAttribute('data-inspect-address');
    $('wallet-input').value = addr;
    loadWallet(addr);
  });

  document.addEventListener('keydown', (e) => {
    if (!state.wrapped || ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
    if (e.key === 'ArrowRight') $('next-slide').click();
    if (e.key === 'ArrowLeft') $('prev-slide').click();
  });

  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-tab]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.activeTab = btn.getAttribute('data-tab');
      renderReceipts();
    });
  });

  document.querySelectorAll('[data-format]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-format]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.cardFormat = btn.getAttribute('data-format');
      updateShareStudio();
    });
  });

  $('download-card').addEventListener('click', () => {
    if (!state.wrapped) return;
    const canvas = $('share-canvas');
    const a = document.createElement('a');
    a.download = `poidh-wrapped-2026-${shortenAddress(state.wrapped.address)}-${state.cardFormat}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
  });

  $('copy-card').addEventListener('click', async () => {
    const status = $('share-copy-status');
    try {
      const canvas = $('share-canvas');
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      status.textContent = 'PNG copied to clipboard!';
    } catch {
      status.textContent = 'Use Download PNG to attach the image directly.';
    }
  });

  $('sound-toggle').addEventListener('click', () => {
    state.muted = !state.muted;
    $('sound-toggle').textContent = state.muted ? 'Sound: Off' : 'Sound: On';
    if (!state.muted) playChime(2);
  });

  $('open-methodology').addEventListener('click', () => $('methodology-modal').showModal());
  $('close-methodology').addEventListener('click', () => $('methodology-modal').close());

  // Auto-load ?address= query param if present, otherwise stay crisp & ready
  const params = new URLSearchParams(window.location.search);
  const initialAddr = params.get('address');
  if (initialAddr) {
    $('wallet-input').value = initialAddr;
    loadWallet(initialAddr, false);
  }
}

initEvents();
