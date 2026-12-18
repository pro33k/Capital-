/**
 * Sinovest - user application script (v28)
 *
 * Sections
 *   1. Configuration and catalog
 *   2. State and utilities
 *   3. Styles and motion
 *   4. UI primitives (toasts, modal, records screen)
 *   5. Data layer (Supabase sync, polling, rewards)
 *   6. Features (deposit [manual], withdraw [manual], purchase, store, team, account)
 *   7. Bootstrap
 */
import { supabase } from './supabase-config.js?v=2';

/* Load Tailwind if the current page doesn't already include it (modals/records use its classes) */
if (!window.tailwind && !document.querySelector('script[src*="tailwindcss"]')) {
  const tw = document.createElement('script');
  tw.src = 'https://cdn.tailwindcss.com';
  document.head.appendChild(tw);
}

/* ==========================================================================
   1. CONFIGURATION AND CATALOG
   ========================================================================== */

const DEFAULT_SETTINGS = {
  welcomeBonus: 3000,
  referralBonus: 500,
  dailyReturnRate: 0.20,
  level1Commission: 0.15,
  minDeposit: 15000,
  maxDeposit: 5000000,
  depositEnabled: true,
  depositPresets: [15000, 20000, 50000, 100000],
  minWithdrawal: 7000,
  maxWithdrawal: 10000000,
  withdrawalFeeRate: 0.10,
  withdrawalEnabled: true,
  withdrawalPresets: [7000, 15000, 50000, 100000],
  supportWhatsApp: '256765050916',
  announcement: '',
  maintenanceMode: false,
  /* Coming Soon controls — written by Admin.html, read here */
  comingSoonAll: false,
  comingSoon: [],
  /* Payment numbers — edited by Admin → Settings → Payment numbers.
     Empty defaults mean the deposit modal will warn "No payment numbers" until admin fills them. */
  providers: [
    { number: '', name: '', network: '' },
    { number: '', name: '', network: 'Airtel' }
  ]
};

const MOTION = {
  modalMs: 340,
  toastMs: 6000,
  staggerMs: 60,
  countUpMs: 800
};

const POLL_INTERVAL_MS = 15000;
const DEPOSIT_POLL_MS = 3000;
const DEPOSIT_TIMEOUT_MS = 30 * 60 * 1000;  // 30 minutes — admin can confirm at any time
const REWARD_LOOKBACK_MS = 48 * 3600 * 1000;
const NON_INCOME_TYPES = ['Deposit', 'Withdrawal', 'Purchase'];

const SERIES_DAYS = { Classic: 60, Power: 90, Smart: 120, Elite: 180 };
const SERIES_NAMES = Object.keys(SERIES_DAYS);

/* 7 products shown together under the "All" tab, numbered 1 → 7 in this order.
   IDs MUST match PRODUCTS in Admin.html so Coming Soon switches line up.
   Image mapping: image1.jpg → classic-1, image2.jpg → classic-2,
   image3.jpg → power-1, image4.jpg → power-2, image5.jpg → smart-1,
   image6.jpg → smart-2, image7.jpg → elite-1 */
const CATALOG = [
  { id: 'classic-1', series: 'Classic', price: 15000 },
  { id: 'classic-2', series: 'Classic', price: 20000 },
  { id: 'power-1',   series: 'Power',   price: 35000 },
  { id: 'power-2',   series: 'Power',   price: 50000 },
  { id: 'smart-1',   series: 'Smart',   price: 130000 },
  { id: 'smart-2',   series: 'Smart',   price: 200000 },
  { id: 'elite-1',   series: 'Elite',   price: 500000 }
].map((item, i) => ({
  ...item,
  durationDays: SERIES_DAYS[item.series],
  image: `img/image${i + 1}.jpg`
}));

const CARD_BADGES = [
  { label: 'HOT', gradient: 'from-[#073b27] to-[#0b7a4b]' },
  { label: 'POPULAR', gradient: 'from-emerald-600 to-emerald-500' },
  { label: 'BEST', gradient: 'from-[#0b7a4b] to-[#3aa76d]' }
];

window.LAPTOP_FALLBACK = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 260'>" +
  "<rect width='400' height='260' fill='#e2f4e9'/>" +
  "<rect x='95' y='50' width='210' height='128' rx='10' fill='#073b27'/>" +
  "<rect x='105' y='60' width='190' height='108' rx='4' fill='#0b7a4b'/>" +
  "<path d='M70 186h260l-18 22H88z' fill='#5d7268'/></svg>"
);

/* ==========================================================================
   2. STATE AND UTILITIES
   ========================================================================== */

const emptyUser = () => ({
  uid: null, username: null, email: null, phone: null,
  balance: 0, referralBalance: 0, totalDeposited: 0,
  activeLaptops: [], transactions: [], teamMembers: [],
  createdAt: null, lastEarningPaid: null
});

const state = {
  user: emptyUser(),
  settings: { ...DEFAULT_SETTINGS },
  session: null,
  ready: false,
  notifications: [],
  pollTimer: null,
  depositWatch: null,
  records: null,
  currentSeries: 'All',
  lastComingSoonKey: null,
  modal: { key: null, onClose: null, timer: null }
};

const cfg = {
  get dailyRate()      { return state.settings.dailyReturnRate ?? DEFAULT_SETTINGS.dailyReturnRate; },
  get withdrawalFee()  { return state.settings.withdrawalFeeRate ?? DEFAULT_SETTINGS.withdrawalFeeRate; },
  get level1()         { return state.settings.level1Commission ?? DEFAULT_SETTINGS.level1Commission; },
  get minWithdrawal()  { return state.settings.minWithdrawal ?? DEFAULT_SETTINGS.minWithdrawal; },
  get maxWithdrawal()  { return state.settings.maxWithdrawal ?? DEFAULT_SETTINGS.maxWithdrawal; },
  get minDeposit()     { return state.settings.minDeposit ?? DEFAULT_SETTINGS.minDeposit; },
  get maxDeposit()     { return state.settings.maxDeposit ?? DEFAULT_SETTINGS.maxDeposit; },
  get whatsapp()       { return state.settings.supportWhatsApp || DEFAULT_SETTINGS.supportWhatsApp; },
  get providers()      { return state.settings.providers || DEFAULT_SETTINGS.providers; },
  get depositsOn()     { return state.settings.depositEnabled !== false && !state.settings.maintenanceMode; },
  get withdrawalsOn()  { return state.settings.withdrawalEnabled !== false && !state.settings.maintenanceMode; }
};

function productComingSoon(laptop) {
  const s = state.settings || {};
  if (s.comingSoonAll) return true;
  const cs = s.comingSoon;
  if (Array.isArray(cs)) return cs.includes(laptop.id);
  if (cs && typeof cs === 'object') return !!cs[laptop.id];
  return !!laptop.comingSoon;
}

const $ = (id) => document.getElementById(id);
const prefersReducedMotion = () =>
  window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const ESCAPE_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ESCAPE_MAP[c]);
}

function formatCurrency(amount) {
  return parseFloat(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  });
}

function shortAmount(value) {
  const v = parseFloat(value) || 0;
  if (v >= 1e6) { const m = v / 1e6; return (m % 1 === 0 ? m : m.toFixed(1)) + 'M'; }
  if (v >= 1e3) { const k = v / 1e3; return (k % 1 === 0 ? k : k.toFixed(1)) + 'K'; }
  return String(v);
}

function formatPercent(rate) {
  return String(Math.round(rate * 10000) / 100);
}

function toDate(value) {
  if (!value) return null;
  if (typeof value === 'string') return new Date(value);
  if (typeof value.toDate === 'function') return value.toDate();
  return new Date(value);
}

function formatDate(value) {
  const d = toDate(value);
  if (!d || isNaN(d.getTime())) return '\u2014';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatDateTime(value) {
  const d = toDate(value);
  if (!d || isNaN(d.getTime())) return '\u2014';
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

const STATUS_LABEL = { success: 'Success', pending: 'Pending', failed: 'Failed' };
function normStatus(status) {
  const s = String(status || '').toLowerCase();
  if (['completed', 'success', 'successful', 'approved', 'paid', 'active', 'credited'].includes(s)) return 'success';
  if (['failed', 'rejected', 'cancelled', 'canceled', 'declined', 'expired'].includes(s)) return 'failed';
  return 'pending';
}

async function fnError(error) {
  try {
    const body = await error.context.json();
    return body.message || body.error || error.message;
  } catch {
    return error.message;
  }
}

function hashText(text) {
  let h = 0;
  for (let i = 0; i < text.length; i++) { h = ((h << 5) - h) + text.charCodeAt(i); h |= 0; }
  return Math.abs(h).toString(36);
}

const storage = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* storage unavailable */ } }
};

function hasPurchased() {
  const u = state.user;
  return u.activeLaptops.length > 0 || u.transactions.some((t) => t.type === 'Purchase');
}
const canWithdraw = () => state.user.totalDeposited > 0 || hasPurchased();
const availableForWithdrawal = () =>
  canWithdraw() ? Math.max(0, state.user.balance + state.user.referralBalance) : 0;

function welcomeBonusHeld() {
  return state.user.transactions
    .filter((t) => String(t.type || '').toLowerCase().includes('welcome') && t.amount > 0)
    .reduce((sum, t) => sum + t.amount, 0);
}
const purchasableBalance = () => Math.max(0, state.user.balance - welcomeBonusHeld());

function dailyIncome() {
  return state.user.activeLaptops.reduce((sum, l) => sum + (parseFloat(l.price) || 0) * cfg.dailyRate, 0);
}
const incomeTransactions = () =>
  state.user.transactions.filter((t) => !NON_INCOME_TYPES.includes(t.type));

function networkBadge(network) {
  const base = 'text-[10px] font-extrabold px-2 py-0.5 rounded shadow-sm tracking-wide';
  if (network === 'MTN') return `<span class="bg-yellow-400 text-yellow-900 ${base}">MTN</span>`;
  if (network === 'Airtel') return `<span class="bg-red-500 text-white ${base}">Airtel</span>`;
  return `<span class="bg-gray-200 text-gray-700 ${base}">${esc(network || 'Unknown')}</span>`;
}

const SPINNER_SVG = '<svg class="animate-spin h-4 w-4 inline text-white mr-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>';

function animateNumber(el, target, { prefix = '', duration = MOTION.countUpMs } = {}) {
  const to = Number(target) || 0;
  const hasPrev = el.dataset.value !== undefined;
  const from = hasPrev ? Number(el.dataset.value) : 0;
  if (hasPrev && from === to) return;

  el.dataset.value = String(to);
  cancelAnimationFrame(el._raf);

  if (prefersReducedMotion() || from === to) {
    el.textContent = prefix + formatCurrency(to);
    return;
  }

  const start = performance.now();
  const tick = (now) => {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    const value = t === 1 ? to : Math.round(from + (to - from) * eased);
    el.textContent = prefix + formatCurrency(value);
    if (t < 1) el._raf = requestAnimationFrame(tick);
  };
  el._raf = requestAnimationFrame(tick);
}

/* ==========================================================================
   3. STYLES AND MOTION
   ========================================================================== */

(function injectStyles() {
  if ($('mc-shared-styles')) return;
  const style = document.createElement('style');
  style.id = 'mc-shared-styles';
  style.textContent = `
    :root {
      --mc-ease-out: cubic-bezier(.22, 1, .36, 1);
      --mc-ease-spring: cubic-bezier(.34, 1.56, .64, 1);
      --mc-sheet-ease: cubic-bezier(.32, .72, 0, 1);
      --mc-modal-ms: ${MOTION.modalMs}ms;
    }

    .text-tomato { color: #0b7a4b; }
    .bg-tomato { background-color: #0b7a4b; }
    .border-tomato { border-color: #0b7a4b; }
    .bg-tomato-light { background-color: #e2f4e9; }

    .no-scrollbar::-webkit-scrollbar { display: none; }
    .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }

    input[type=number]::-webkit-inner-spin-button,
    input[type=number]::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
    .amount-input { font-size: 2.5rem; letter-spacing: -1px; }
    .amount-input::placeholder { color: #D1D5DB; font-weight: 500; }

    /* Entrances */
    @keyframes mcFadeIn { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } }
    .mc-fade { animation: mcFadeIn .45s var(--mc-ease-out) both; }

    @keyframes mcSlideDown { from { opacity: 0; transform: translateY(-100%); } to { opacity: 1; transform: translateY(0); } }
    .mc-slide-down { animation: mcSlideDown .4s var(--mc-ease-out) both; }

    @keyframes mcToastIn { from { opacity: 0; transform: translateY(-14px) scale(.96); } to { opacity: 1; transform: translateY(0) scale(1); } }
    .reward-toast { animation: mcToastIn .45s var(--mc-ease-spring) both; }

    @keyframes mcPop { 0% { transform: scale(.6); opacity: 0; } 70% { transform: scale(1.08); opacity: 1; } 100% { transform: scale(1); } }
    .mc-pop { animation: mcPop .5s var(--mc-ease-spring) both; }

    @keyframes mcBounce { 0%, 100% { transform: translateY(0); } 40% { transform: translateY(-4px); } }
    .animate-bounce-short { animation: mcBounce .4s var(--mc-ease-out); }

    @keyframes mcPulse { 0%, 100% { box-shadow: 0 0 0 0 rgba(11,122,75,.45); } 50% { box-shadow: 0 0 0 10px rgba(11,122,75,0); } }
    .mc-pulse { animation: mcPulse 1.6s ease-in-out infinite; }

    @keyframes mcShimmer { from { background-position: 200% 0; } to { background-position: -200% 0; } }
    .mc-shimmer {
      background: linear-gradient(110deg, #e2f4e9 30%, #f3f8f5 50%, #e2f4e9 70%);
      background-size: 200% 100%;
      animation: mcShimmer 1.6s linear infinite;
    }
    .mc-img { opacity: 0; transform: scale(1.04); transition: opacity .6s var(--mc-ease-out), transform .9s var(--mc-ease-out); }
    .mc-img.is-loaded { opacity: 1; transform: scale(1); }

    .mc-card { transition: transform .35s var(--mc-ease-out), box-shadow .35s var(--mc-ease-out); will-change: transform; }
    @media (hover: hover) {
      .mc-card:hover { transform: translateY(-4px); box-shadow: 0 18px 40px rgba(0,0,0,.10); }
      .mc-card:hover .mc-img.is-loaded { transform: scale(1.05); }
    }

    .mc-backdrop { transition: opacity var(--mc-modal-ms) ease; }
    .mc-sheet { transition: transform var(--mc-modal-ms) var(--mc-sheet-ease); will-change: transform; }
    .mc-panel { transition: transform var(--mc-modal-ms) var(--mc-sheet-ease); will-change: transform; }

    .mc-press { transition: transform .15s var(--mc-ease-out); }
    .mc-press:active { transform: scale(.96); }

    /* ---- Manual deposit provider rows ---- */
    @keyframes mcRowIn {
      from { opacity: 0; transform: translateX(-10px); }
      to   { opacity: 1; transform: translateX(0); }
    }
    .mc-stagger > * {
      opacity: 0;
      animation: mcRowIn .5s var(--mc-ease-out) both;
      animation-delay: calc(var(--i, 0) * 70ms + 100ms);
    }

    .mc-provider {
      transition: border-color .25s ease, background .25s ease, transform .25s var(--mc-ease-spring);
      position: relative;
    }
    .mc-provider:active { transform: scale(.98); }
    .mc-provider.is-selected {
      border-color: #0b7a4b !important;
      background: #f3f8f5 !important;
      animation: mcSelPop .4s var(--mc-ease-spring);
    }
    @keyframes mcSelPop {
      0%   { transform: scale(1); }
      40%  { transform: scale(1.02); }
      100% { transform: scale(1); }
    }
    .mc-provider.is-selected::after {
      content: "";
      position: absolute;
      top: 6px; right: 6px;
      width: 18px; height: 18px;
      border-radius: 50%;
      background: #0b7a4b url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='3.5' stroke-linecap='round' stroke-linejoin='round'><path d='M5 13l4 4L19 7'/></svg>") center/11px no-repeat;
      animation: mcCheckPop .35s var(--mc-ease-spring) both;
    }

    @keyframes mcCheckPop {
      0%   { transform: scale(.2); opacity: 0; }
      60%  { transform: scale(1.18); opacity: 1; }
      100% { transform: scale(1); }
    }
    .mc-check-pop { animation: mcCheckPop .4s var(--mc-ease-spring) both; }

    /* Copy flash */
    @keyframes mcCopyFlash {
      0%   { background: #b7f34d; color: #073b27; }
      100% { background: #e2f4e9; color: #0b7a4b; }
    }
    .mc-copy-flash { animation: mcCopyFlash .8s ease-out; }

    /* Animated ring around the active step spinner */
    .mc-ring-wrap { position: relative; }
    .mc-ring-wrap::before {
      content: "";
      position: absolute;
      inset: -4px;
      border-radius: 999px;
      border: 2px solid rgba(11,122,75,.4);
      animation: mcRing 1.6s ease-out infinite;
    }
    @keyframes mcRing {
      0%   { transform: scale(.85); opacity: .9; }
      100% { transform: scale(1.5); opacity: 0; }
    }

    /* Step strip for the "waiting for admin" progress */
    .mc-step-strip {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 14px;
      background: #f3f8f5;
      border: 1px solid #e3ede7;
      border-radius: 16px;
    }
    .mc-step-dot {
      width: 28px; height: 28px;
      border-radius: 999px;
      display: grid; place-items: center;
      flex-shrink: 0;
      transition: background .3s ease;
    }
    .mc-step-dot.is-done   { background: #10b981; }
    .mc-step-dot.is-active { background: #0b7a4b; }
    .mc-step-dot.is-idle   { background: #e5e7eb; }

    /* Amount input focus glimmer */
    @keyframes mcAmountGlow {
      0%, 100% { box-shadow: 0 0 0 0 rgba(11,122,75,0); }
      50%      { box-shadow: 0 0 0 6px rgba(11,122,75,.08); }
    }
    .mc-amount-wrap { animation: mcAmountGlow 2.6s ease-in-out infinite; border-radius: 24px; }

    /* Success celebration pop */
    @keyframes mcCelebrate {
      0%   { transform: scale(.4) rotate(-8deg); opacity: 0; }
      55%  { transform: scale(1.14) rotate(3deg); opacity: 1; }
      75%  { transform: scale(.96) rotate(0); opacity: 1; }
      100% { transform: scale(1) rotate(0); opacity: 1; }
    }
    .mc-celebrate { animation: mcCelebrate .65s var(--mc-ease-spring) both; }

    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation-duration: .01ms !important;
        animation-iteration-count: 1 !important;
        transition-duration: .01ms !important;
      }
      .mc-stagger > * { opacity: 1; }
    }
  `;
  document.head.appendChild(style);
})();

/* ==========================================================================
   4. UI PRIMITIVES
   ========================================================================== */

/* ---- Toasts ---- */

function toastLayer(id) {
  let layer = $(id);
  if (!layer) {
    layer = document.createElement('div');
    layer.id = id;
    layer.className = 'fixed top-4 inset-x-0 z-[1100] flex flex-col items-center gap-2 pointer-events-none px-4';
    document.body.appendChild(layer);
  }
  return layer;
}

function dismissToast(el) {
  if (!el || !el.parentElement) return;
  el.style.transition = 'opacity .3s ease, transform .3s var(--mc-ease-out)';
  el.style.opacity = '0';
  el.style.transform = 'translateY(-10px) scale(.97)';
  setTimeout(() => el.remove(), 300);
}

window.showToast = function (message, type = 'info') {
  const colors = { success: 'bg-emerald-500', error: 'bg-rose-500', warning: 'bg-amber-500', info: 'bg-sky-500' };
  const el = document.createElement('div');
  el.className = 'reward-toast pointer-events-auto max-w-sm w-full bg-[#073b27] text-white text-xs font-semibold rounded-2xl shadow-2xl px-4 py-3 flex items-center gap-3 border border-white/10';
  el.innerHTML = `<span class="w-2.5 h-2.5 rounded-full ${colors[type] || colors.info} flex-shrink-0"></span><span class="flex-1">${esc(message)}</span>`;
  toastLayer('toastBox').appendChild(el);
  setTimeout(() => dismissToast(el), 3200);
};

window.showRewardToast = function (title, amount, message) {
  const el = document.createElement('div');
  el.className = 'reward-toast pointer-events-auto max-w-sm w-full bg-[#073b27] border border-white/10 text-white rounded-2xl shadow-2xl p-4 flex items-center gap-4';
  el.innerHTML = `
    <div class="w-12 h-12 rounded-2xl bg-[#b7f34d]/15 flex items-center justify-center flex-shrink-0">
      <svg class="w-6 h-6 text-[#b7f34d]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
    </div>
    <div class="flex-1 min-w-0">
      <p class="text-sm font-bold text-white">${esc(title)}</p>
      <p class="text-[11px] text-white/60 leading-tight mt-0.5">${esc(message)}</p>
      <p class="text-sm font-extrabold text-[#b7f34d] mt-1">+ UGX ${formatCurrency(amount)}</p>
    </div>
    <button class="text-white/50 hover:text-white transition-colors" aria-label="Dismiss">&times;</button>`;
  el.querySelector('button').addEventListener('click', () => dismissToast(el));
  toastLayer('rewardToastBox').appendChild(el);
  setTimeout(() => dismissToast(el), MOTION.toastMs);
};

/* ---- Announcement banner ---- */

function renderAnnouncementBanner() {
  const text = (state.settings.announcement || '').trim();
  const existing = $('mcAnnouncementBanner');
  if (existing) existing.remove();
  if (!text) return;

  const dismissKey = 'mcAnnDismissed_' + hashText(text);
  if (storage.get(dismissKey) === '1') return;

  const banner = document.createElement('div');
  banner.id = 'mcAnnouncementBanner';
  banner.className = 'sticky top-0 z-[899] bg-gradient-to-r from-[#073b27] to-[#0b7a4b] text-white px-4 py-2.5 flex items-center gap-2 shadow-md mc-slide-down';
  banner.innerHTML = `
    <svg class="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z"></path></svg>
    <p class="flex-1 text-xs font-semibold leading-snug">${esc(text)}</p>
    <button aria-label="Dismiss" class="w-6 h-6 flex items-center justify-center rounded-full bg-white/20 hover:bg-white/30 transition-colors flex-shrink-0 text-sm leading-none">&times;</button>`;
  banner.querySelector('button').addEventListener('click', () => window.dismissAnnouncement(dismissKey));
  document.body.insertBefore(banner, document.body.firstChild);
}

window.dismissAnnouncement = function (key) {
  storage.set(key, '1');
  const banner = $('mcAnnouncementBanner');
  if (!banner) return;
  banner.style.transition = 'opacity .3s ease, transform .3s var(--mc-ease-out)';
  banner.style.opacity = '0';
  banner.style.transform = 'translateY(-100%)';
  setTimeout(() => banner.remove(), 300);
};

/* ---- Bottom-sheet modal ---- */

const MODAL_TEMPLATE = `
  <div id="actionModal" class="fixed inset-0 z-[999] hidden">
    <div id="modalBackdrop" class="mc-backdrop absolute inset-0 bg-black/70 backdrop-blur-sm opacity-0"></div>
    <div class="absolute inset-x-0 bottom-0 flex justify-center pointer-events-none">
      <div id="modalContainer" class="mc-sheet pointer-events-auto w-full max-w-md bg-white rounded-t-[2rem] shadow-2xl translate-y-full max-h-[92vh] flex flex-col">
        <div id="modalDrag" class="flex-shrink-0 touch-none">
          <div class="pt-3 pb-1 flex justify-center"><div class="w-11 h-1.5 rounded-full bg-gray-200"></div></div>
          <div id="modalHeaderRow" class="flex justify-between items-center px-6 pt-2 pb-3">
            <h3 id="modalTitle" class="text-xl font-bold text-gray-800 tracking-tight"></h3>
            <button id="closeModal" class="w-8 h-8 flex items-center justify-center rounded-full bg-gray-100 text-gray-500 hover:text-gray-800 hover:bg-gray-200 transition-colors text-lg leading-none" aria-label="Close">&times;</button>
          </div>
        </div>
        <div id="modalBody" class="px-6 pb-8 pt-1 overflow-y-auto no-scrollbar text-sm text-gray-600"></div>
      </div>
    </div>
  </div>`;

function initModalSystem() {
  if ($('actionModal')) return;
  document.body.insertAdjacentHTML('beforeend', MODAL_TEMPLATE);

  const modal = $('actionModal');
  const backdrop = $('modalBackdrop');
  const container = $('modalContainer');
  const drag = $('modalDrag');

  window.openModal = function (title, content, opts = {}) {
    if (state.modal.timer) { clearTimeout(state.modal.timer); state.modal.timer = null; }

    $('modalTitle').textContent = title || '';
    $('modalHeaderRow').classList.toggle('hidden', !!opts.hideHeader);

    const body = $('modalBody');
    body.innerHTML = content;
    body.scrollTop = 0;

    state.modal.key = opts.key || null;
    state.modal.onClose = opts.onClose || null;

    modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    container.style.transform = '';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      backdrop.classList.remove('opacity-0');
      container.classList.remove('translate-y-full');
    }));
  };

  window.closeModal = function () {
    if (modal.classList.contains('hidden')) return;
    const onClose = state.modal.onClose;

    backdrop.classList.add('opacity-0');
    container.style.transform = '';
    container.classList.add('translate-y-full');
    state.modal.key = null;
    state.modal.onClose = null;

    state.modal.timer = setTimeout(() => {
      modal.classList.add('hidden');
      document.body.style.overflow = '';
      state.modal.timer = null;
    }, MOTION.modalMs);

    if (typeof onClose === 'function') onClose();
  };

  $('closeModal').addEventListener('click', window.closeModal);
  backdrop.addEventListener('click', window.closeModal);

  let startY = null;
  let delta = 0;
  drag.addEventListener('touchstart', (e) => {
    startY = e.touches[0].clientY;
    container.style.transition = 'none';
  }, { passive: true });
  drag.addEventListener('touchmove', (e) => {
    if (startY === null) return;
    delta = Math.max(0, e.touches[0].clientY - startY);
    container.style.transform = `translateY(${delta}px)`;
  }, { passive: true });
  drag.addEventListener('touchend', () => {
    container.style.transition = '';
    if (delta > 110) window.closeModal();
    else container.style.transform = '';
    startY = null;
    delta = 0;
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!modal.classList.contains('hidden')) window.closeModal();
    else if (state.records) window.closeRecords();
  });
}

const RESULT_STYLES = {
  success: { bg: 'bg-emerald-100', fg: 'text-emerald-500', path: 'M5 13l4 4L19 7', w: 3 },
  error:   { bg: 'bg-rose-100',    fg: 'text-rose-500',    path: 'M6 18L18 6M6 6l12 12', w: 3 },
  warning: { bg: 'bg-amber-100',   fg: 'text-amber-500',   path: 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z', w: 2 },
  info:    { bg: 'bg-sky-100',     fg: 'text-sky-500',     path: 'M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z', w: 2 }
};

window.showResultModal = function ({ kind = 'info', title = '', message = '', rows = [], buttonText = 'Done', onDone = null, key = null }) {
  const style = RESULT_STYLES[kind] || RESULT_STYLES.info;
  const rowsHTML = rows.length ? `
    <div class="bg-[#f3f8f5] rounded-2xl p-4 w-full space-y-3 border border-[#e3ede7] mt-2 text-left">
      ${rows.map(([label, value]) => `
        <div class="flex justify-between items-center gap-3">
          <span class="text-xs text-[#5d7268] font-medium">${esc(label)}</span>
          <span class="font-bold text-[#10231b] text-xs text-right break-all">${esc(value)}</span>
        </div>`).join('')}
    </div>` : '';

  window.openModal('', `
    <div class="flex flex-col items-center text-center space-y-3 pt-2">
      <div class="w-20 h-20 ${style.bg} rounded-3xl flex items-center justify-center shadow-inner mc-celebrate">
        <svg class="w-10 h-10 ${style.fg}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="${style.w}" d="${style.path}"></path></svg>
      </div>
      <h3 class="text-xl font-extrabold text-[#10231b]">${esc(title)}</h3>
      <p class="text-sm text-[#5d7268] leading-relaxed px-2">${esc(message)}</p>
      ${rowsHTML}
      <button id="resultDoneBtn" class="mc-press w-full bg-[#b7f34d] text-[#073b27] font-extrabold py-4 rounded-2xl text-sm mt-3 shadow-[0_4px_0_#7fb52a]">${esc(buttonText)}</button>
    </div>`, { hideHeader: true, key });

  $('resultDoneBtn').addEventListener('click', () => {
    window.closeModal();
    if (typeof onDone === 'function') onDone();
  });
};

window.showAlertModal = (title, message) =>
  window.showResultModal({ kind: 'error', title: title || 'Alert', message: message || '', buttonText: 'OK' });

window.showLoadingModal = function (title = 'Please Wait', message = 'Loading your account...') {
  window.openModal('', `
    <div class="flex flex-col items-center justify-center py-8 space-y-5">
      <div class="relative flex items-center justify-center">
        <div class="w-16 h-16 border-4 border-[#e3ede7] rounded-full"></div>
        <div class="absolute w-16 h-16 border-4 border-[#0b7a4b] border-t-transparent rounded-full animate-spin"></div>
      </div>
      <div class="text-center space-y-1">
        <h3 class="text-lg font-bold text-[#10231b]">${esc(title)}</h3>
        <p class="text-xs text-[#5d7268]">${esc(message)}</p>
      </div>
    </div>`, { hideHeader: true });
};

/* ---- Notifications ---- */

const seenNotificationIds = () => {
  try { return JSON.parse(storage.get('seenNotifs') || '[]'); } catch { return []; }
};

function updateNotificationBadge() {
  const badge = $('notifBadge');
  if (!badge) return;
  const seen = seenNotificationIds();
  const unread = state.notifications.filter((n) => !seen.includes(n.id)).length;
  badge.classList.toggle('hidden', unread === 0);
  badge.classList.toggle('flex', unread > 0);
  if (unread > 0) badge.textContent = unread > 9 ? '9+' : unread;
}

window.openNotifications = function () {
  const seen = seenNotificationIds();
  const tone = {
    info:    { box: 'border-sky-200 bg-sky-50',         dot: 'bg-sky-500' },
    success: { box: 'border-emerald-200 bg-emerald-50', dot: 'bg-emerald-500' },
    warning: { box: 'border-rose-200 bg-rose-50',       dot: 'bg-rose-500' }
  };

  const html = state.notifications.length === 0
    ? emptyState('No notifications yet', 'Updates from Sinovest will appear here.')
    : state.notifications.map((n, i) => {
        const isNew = !seen.includes(n.id);
        const t = tone[n.type] || { box: 'border-gray-200 bg-gray-50', dot: 'bg-gray-400' };
        return `
          <div class="mc-fade rounded-2xl border ${t.box} p-3 mb-2 ${isNew ? 'ring-2 ring-[#b7f34d]' : ''}" style="animation-delay:${Math.min(i, 8) * 40}ms">
            <div class="flex items-start gap-2">
              <div class="w-2 h-2 rounded-full ${t.dot} mt-1.5 flex-shrink-0"></div>
              <div class="flex-1 min-w-0">
                <div class="flex justify-between items-start gap-2">
                  <p class="text-xs font-bold text-[#10231b]">${esc(n.title || 'Notification')}</p>
                  ${isNew ? '<span class="text-[8px] font-bold text-[#073b27] bg-[#b7f34d] px-1.5 py-0.5 rounded-full flex-shrink-0">NEW</span>' : ''}
                </div>
                <p class="text-[11px] text-[#5d7268] mt-1 leading-relaxed">${esc(n.message || '')}</p>
                <p class="text-[9px] text-[#9db0a6] mt-1.5">${formatDate(n.sentAt)}</p>
              </div>
            </div>
          </div>`;
      }).join('');

  window.openModal('Notifications', `<div class="max-h-[60vh] overflow-y-auto no-scrollbar">${html}</div>`);
  storage.set('seenNotifs', JSON.stringify(state.notifications.map((n) => n.id)));
  updateNotificationBadge();
};

/* ---- Records screens (history and earnings) ---- */

const ICON_PATHS = {
  deposit:  'M12 4v12m0 0l-4-4m4 4l4-4M5 20h14',
  withdraw: 'M12 16V4m0 0l-4 4m4-4l4 4M5 20h14',
  purchase: 'M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z',
  income:   'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  team:     'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z'
};
const ICON_COLORS = {
  deposit:  'text-emerald-500 bg-emerald-50',
  withdraw: 'text-rose-500 bg-rose-50',
  purchase: 'text-sky-500 bg-sky-50',
  income:   'text-amber-500 bg-amber-50',
  team:     'text-purple-500 bg-purple-50'
};

function iconBox(kind) {
  return `
    <div class="w-[68px] flex-shrink-0 rounded-xl bg-white flex items-center justify-center">
      <div class="w-11 h-11 rounded-2xl ${ICON_COLORS[kind] || ICON_COLORS.income} flex items-center justify-center">
        <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="${ICON_PATHS[kind] || ICON_PATHS.income}"></path></svg>
      </div>
    </div>`;
}

function recordCard({ kind, title, amountText, amountClass = 'text-[#10231b]', date, status = 'success', statusText, extra = '', index = 0 }) {
  const statusColor = { success: 'text-emerald-600', pending: 'text-amber-500', failed: 'text-rose-500' }[status] || 'text-gray-500';
  const delay = Math.min(index, 10) * 35;
  return `
    <div class="mc-fade rounded-2xl p-1.5 bg-gradient-to-br from-[#0b7a4b] to-[#3aa76d] shadow-md" style="animation-delay:${delay}ms">
      <div class="flex gap-1.5">
        ${iconBox(kind)}
        <div class="flex-1 min-w-0 rounded-xl bg-white p-3">
          <div class="flex justify-between items-start gap-2">
            <span class="font-bold text-sm text-[#0b7a4b] truncate">${title}</span>
            <span class="font-extrabold text-sm ${amountClass} whitespace-nowrap">${amountText}</span>
          </div>
          ${extra}
          <div class="flex justify-between items-end mt-4 gap-2">
            <span class="text-[11px] text-[#9db0a6]">${date}</span>
            <span class="font-bold text-xs ${statusColor}">${statusText}</span>
          </div>
        </div>
      </div>
    </div>`;
}

function emptyState(title, text, buttonHTML = '') {
  return `
    <div class="mc-fade bg-white rounded-3xl p-8 text-center border border-[#e3ede7] shadow-sm">
      <div class="w-16 h-16 mx-auto rounded-2xl bg-[#eef5f1] flex items-center justify-center mb-3">
        <svg class="w-8 h-8 text-[#9db0a6]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
      </div>
      <h4 class="font-bold text-[#10231b] text-sm">${esc(title)}</h4>
      <p class="text-xs text-[#5d7268] mt-1 leading-relaxed">${esc(text)}</p>
      ${buttonHTML}
    </div>`;
}

function ensureRecordsScreen() {
  if ($('recordsScreen')) return;
  document.body.insertAdjacentHTML('beforeend', `
    <div id="recordsScreen" class="fixed inset-0 z-[998] hidden justify-center bg-black/60">
      <div id="recordsPanel" class="mc-panel w-full max-w-md h-full flex flex-col bg-[#f3f8f5] translate-x-full">
        <div class="flex-shrink-0 bg-gradient-to-r from-[#073b27] to-[#0b7a4b] text-white px-4 py-4 flex items-center shadow-md">
          <button id="recordsBack" class="mc-press w-9 h-9 rounded-2xl bg-white/15 flex items-center justify-center" aria-label="Back">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M15 19l-7-7 7-7"></path></svg>
          </button>
          <h2 id="recordsTitle" class="flex-1 text-center font-extrabold text-lg pr-9"></h2>
        </div>
        <div id="recordsBody" class="flex-1 overflow-y-auto no-scrollbar">
          <div id="recordsSummary"></div>
          <div id="recordsTabs" class="px-4 pt-4 pb-2"></div>
          <div id="recordsList" class="px-4 pb-10 pt-2 space-y-3"></div>
        </div>
      </div>
    </div>`);

  $('recordsBack').addEventListener('click', () => window.closeRecords());
  $('recordsScreen').addEventListener('click', (e) => { if (e.target.id === 'recordsScreen') window.closeRecords(); });
  $('recordsTabs').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-rtab]');
    if (!btn || !state.records) return;
    state.records.tab = btn.getAttribute('data-rtab');
    renderRecords();
  });
}

function renderRecords() {
  if (!state.records) return;
  const { config, tab } = state.records;

  $('recordsTitle').textContent = config.title;
  $('recordsSummary').innerHTML = config.summary ? config.summary() : '';
  $('recordsTabs').innerHTML = `
    <div class="grid gap-2" style="grid-template-columns: repeat(${config.tabs.length}, minmax(0, 1fr));">
      ${config.tabs.map((t) => `
        <button data-rtab="${t.key}" class="mc-press py-3 rounded-2xl text-[12px] font-bold transition-colors duration-300 ${t.key === tab ? 'bg-[#0b7a4b] text-white shadow-md' : 'bg-white text-[#0b7a4b] border border-[#e3ede7]'}">${t.label}</button>`).join('')}
    </div>`;
  $('recordsList').innerHTML = config.render(tab);
}

window.openRecords = function (config) {
  ensureRecordsScreen();
  state.records = { config, tab: config.tabs[0].key };
  renderRecords();

  const screen = $('recordsScreen');
  const panel = $('recordsPanel');
  $('recordsBody').scrollTop = 0;
  screen.classList.remove('hidden');
  screen.classList.add('flex');
  requestAnimationFrame(() => requestAnimationFrame(() => panel.classList.remove('translate-x-full')));
};

window.closeRecords = function () {
  const screen = $('recordsScreen');
  if (!screen) return;
  $('recordsPanel').classList.add('translate-x-full');
  state.records = null;
  setTimeout(() => { screen.classList.add('hidden'); screen.classList.remove('flex'); }, MOTION.modalMs);
};

function transactionCards(list) {
  if (!list.length) return emptyState('No records yet', 'Your transactions will show up here as soon as you make one.');

  return list.map((tx, index) => {
    const isDeposit = tx.type === 'Deposit';
    const isWithdraw = tx.type === 'Withdrawal';
    const isPurchase = tx.type === 'Purchase';
    const isDebit = isWithdraw || isPurchase;
    const kind = isDeposit ? 'deposit' : isWithdraw ? 'withdraw' : isPurchase ? 'purchase' : 'income';
    const title = isWithdraw ? 'Withdraw'
      : (isPurchase && tx.product) ? `Purchase &bull; ${esc(tx.product)}`
      : esc(tx.type || 'Income');
    const status = normStatus(tx.status);

    return recordCard({
      kind, title, index,
      amountText: `${isDebit ? '-' : '+'}UGX ${formatCurrency(tx.amount)}`,
      amountClass: isDebit ? 'text-[#10231b]' : 'text-emerald-600',
      date: formatDateTime(tx.date),
      status,
      statusText: STATUS_LABEL[status]
    });
  }).join('');
}

window.handleHistory = function () {
  window.openRecords({
    title: 'Transaction Records',
    tabs: [
      { key: 'all', label: 'All' },
      { key: 'deposit', label: 'Deposit' },
      { key: 'withdraw', label: 'Withdraw' },
      { key: 'purchase', label: 'Purchase' }
    ],
    render: (tab) => {
      const filters = { deposit: 'Deposit', withdraw: 'Withdrawal', purchase: 'Purchase' };
      const list = state.user.transactions.filter((t) => !filters[tab] || t.type === filters[tab]);
      return transactionCards(list);
    }
  });
};

function laptopProgressCards(list) {
  return list.map((laptop, index) => {
    const total = parseInt(laptop.duration, 10) || 60;
    const start = toDate(laptop.purchasedAt);
    const validStart = start && !isNaN(start.getTime());
    const elapsed = validStart
      ? Math.max(0, Math.min(total, Math.floor((Date.now() - start.getTime()) / 86400000)))
      : 0;
    const pct = Math.round((elapsed / total) * 100);
    const daily = (parseFloat(laptop.price) || 0) * cfg.dailyRate;
    const status = normStatus(laptop.status || 'active');

    const extra = `
      <div class="mt-3">
        <div class="flex justify-between text-[10px] text-[#9db0a6] font-semibold mb-1"><span>Day ${elapsed} of ${total}</span><span>${pct}%</span></div>
        <div class="w-full h-1.5 bg-[#eef5f1] rounded-full overflow-hidden">
          <div class="h-full bg-gradient-to-r from-[#0b7a4b] to-[#b7f34d] rounded-full" style="width:0;transition:width 1s var(--mc-ease-out) ${index * 80}ms" data-progress="${pct}"></div>
        </div>
      </div>`;

    return recordCard({
      kind: 'purchase', index, extra,
      title: esc(laptop.name || 'Speaker'),
      amountText: `+UGX ${formatCurrency(daily)}/day`,
      amountClass: 'text-emerald-600',
      date: `Bought ${formatDateTime(laptop.purchasedAt)}`,
      status: status === 'pending' ? 'success' : status,
      statusText: status === 'failed' ? 'Stopped' : 'Active'
    });
  }).join('');
}

function playProgressBars(root) {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    root.querySelectorAll('[data-progress]').forEach((bar) => { bar.style.width = bar.dataset.progress + '%'; });
  }));
}

window.handleEarnings = function () {
  window.openRecords({
    title: 'Earnings',
    summary: () => {
      const totalIncome = incomeTransactions().reduce((sum, t) => sum + (t.amount || 0), 0);
      const stat = (label, value) => `
        <div class="bg-white/10 rounded-2xl p-3 text-center">
          <p class="text-[9px] text-white/60 font-bold uppercase">${label}</p>
          <p class="text-sm font-extrabold text-white mt-1">${value}</p>
        </div>`;
      return `
        <div class="px-4 pt-4 mc-fade">
          <div class="bg-gradient-to-br from-[#073b27] to-[#0b7a4b] rounded-3xl p-5 shadow-xl relative overflow-hidden">
            <div class="absolute -top-10 -right-10 w-32 h-32 bg-[#b7f34d]/20 rounded-full"></div>
            <p class="text-[10px] font-bold text-white/60 uppercase tracking-wider">Daily Return</p>
            <p class="text-3xl font-extrabold text-white mt-1">UGX ${formatCurrency(dailyIncome())}</p>
            <p class="text-[10px] text-white/50 mt-1">${formatPercent(cfg.dailyRate)}% of your active speakers every day</p>
            <div class="grid grid-cols-3 gap-2 mt-4">
              ${stat('Speakers', state.user.activeLaptops.length)}
              ${stat('Referral', formatCurrency(state.user.referralBalance))}
              ${stat('Total Income', formatCurrency(totalIncome))}
            </div>
          </div>
        </div>`;
    },
    tabs: [
      { key: 'income', label: 'Income' },
      { key: 'laptops', label: 'Speakers' },
      { key: 'team', label: 'Team' }
    ],
    render: (tab) => {
      if (tab === 'laptops') {
        const list = state.user.activeLaptops;
        if (!list.length) {
          return emptyState('No active speakers', 'Buy a speaker to start earning every day.',
            '<a href="laptops.html" class="mc-press inline-block mt-4 bg-[#b7f34d] text-[#073b27] text-xs font-bold px-6 py-2.5 rounded-xl shadow-[0_3px_0_#7fb52a]">Browse Speakers</a>');
        }
        setTimeout(() => { const l = $('recordsList'); if (l) playProgressBars(l); }, 0);
        return laptopProgressCards(list);
      }

      if (tab === 'team') {
        const members = state.user.teamMembers;
        if (!members.length) {
          return emptyState('No team income yet', 'Invite friends and earn commission when they invest.',
            '<button onclick="closeRecords(); handleInvite()" class="mc-press mt-4 bg-[#b7f34d] text-[#073b27] text-xs font-bold px-6 py-2.5 rounded-xl shadow-[0_3px_0_#7fb52a]">Invite Now</button>');
        }
        return members.map((m, index) => recordCard({
          kind: 'team', index,
          title: esc(m.name || 'Member'),
          amountText: `+UGX ${formatCurrency((parseFloat(m.earned) || 0) * (m.level === 1 ? cfg.level1 : 0))}`,
          amountClass: 'text-emerald-600',
          date: `Joined ${formatDateTime(m.joined)}`,
          status: 'success',
          statusText: `Level ${m.level || 1}`
        })).join('');
      }

      const list = incomeTransactions();
      if (!list.length) {
        return emptyState('No income yet', 'Your daily returns and bonuses will be listed here.',
          '<a href="laptops.html" class="mc-press inline-block mt-4 bg-[#b7f34d] text-[#073b27] text-xs font-bold px-6 py-2.5 rounded-xl shadow-[0_3px_0_#7fb52a]">Start Earning</a>');
      }
      return transactionCards(list);
    }
  });
};

/* ==========================================================================
   5. DATA LAYER
   ========================================================================== */

function revealUI() {
  document.querySelectorAll('.skeleton-loader, .skeleton, [data-skeleton]').forEach((el) => el.classList.add('hidden'));
  document.querySelectorAll('.dashboard-content, .content-loaded, [data-content]').forEach((el) => el.classList.remove('hidden'));
  if (typeof window.revealDashboard === 'function') window.revealDashboard();
}

function refreshVisibleBalance() {
  document.querySelectorAll('#walletBalance, .dynamic-balance').forEach((el) => {
    animateNumber(el, state.user.balance, { prefix: 'UGX ' });
  });
  const referralEl = $('referralBalance');
  if (referralEl) animateNumber(referralEl, state.user.referralBalance, { prefix: 'UGX ' });
}

const mapTransaction = (t) => ({
  id: t.id,
  type: t.type,
  amount: parseFloat(t.amount),
  status: t.status,
  date: t.created_at,
  phone: t.phone,
  network: t.network,
  product: t.product,
  note: t.note,
  fee: t.fee ? parseFloat(t.fee) : null,
  netAmount: t.net_amount ? parseFloat(t.net_amount) : null,
  failReason: t.fail_reason
});

async function loadAllData() {
  if (!state.session) return false;

  try {
    const uid = state.session.user.id;
    const { data: u, error: userError } = await supabase.from('users').select('*').eq('id', uid).maybeSingle();
    if (userError) throw userError;
    if (!u) return false;

    const [
      { data: txs },
      { data: laptopRows },
      { data: team },
      { data: notifs },
      { data: settingsRow }
    ] = await Promise.all([
      supabase.from('transactions').select('*').eq('user_id', uid).order('created_at', { ascending: false }).limit(100),
      supabase.from('active_laptops').select('*').eq('user_id', uid),
      supabase.from('team_members').select('*').eq('referrer_id', uid),
      supabase.from('notifications').select('*').or(`target.eq.${u.username},target.eq.all`).order('sent_at', { ascending: false }).limit(50),
      supabase.from('settings').select('value').eq('key', 'global').maybeSingle()
    ]);

    const transactions = (txs || []).map(mapTransaction);

    state.user = {
      uid: u.id,
      username: u.username || 'User',
      email: u.email || '',
      phone: u.phone || '',
      balance: parseFloat(u.balance) || 0,
      referralBalance: parseFloat(u.referral_balance) || 0,
      totalDeposited: parseFloat(u.total_deposited) || 0,
      activeLaptops: (laptopRows || []).map((l) => ({
        name: l.name,
        price: parseFloat(l.price),
        duration: `${l.duration_days} Days`,
        purchasedAt: l.purchased_at,
        status: l.status
      })),
      transactions,
      teamMembers: (team || []).map((m) => ({
        name: m.name, level: m.level, earned: parseFloat(m.earned), joined: m.joined
      })),
      createdAt: u.created_at,
      lastEarningPaid: u.last_earning_paid
    };

    /* ---- settings + re-render when Coming Soon config changes ---- */
    if (settingsRow?.value) {
      state.settings = { ...DEFAULT_SETTINGS, ...settingsRow.value };

      const csKey = JSON.stringify([state.settings.comingSoonAll, state.settings.comingSoon]);
      if (csKey !== state.lastComingSoonKey) {
        state.lastComingSoonKey = csKey;
        if ($('laptopGrid') && typeof window.renderLaptops === 'function') {
          window.renderLaptops(state.currentSeries || 'All');
        }
      }
    }
    renderAnnouncementBanner();

    state.notifications = (notifs || []).map((n) => ({
      id: n.id, title: n.title, message: n.message, type: n.type, sentAt: n.sent_at
    }));

    state.ready = true;
    refreshVisibleBalance();
    updateNotificationBadge();
    detectNewRewards(transactions);

    if ($('userFullName')) renderAccountPage();
    if ($('teamListContainer') && typeof window.renderTeam === 'function') window.renderTeam();
    if (state.records) renderRecords();
    revealUI();
    return true;
  } catch (error) {
    console.error('Load data error:', error);
    return false;
  }
}

async function claimEarnings() {
  if (!state.session) return;
  try {
    const { data, error } = await supabase.functions.invoke('api/earnings', { body: {} });
    if (error) throw error;
    if (data?.credited > 0) await loadAllData();
  } catch (e) {
    console.warn('Claim earnings:', e.message);
  }
}

function startPolling() {
  stopPolling();
  state.pollTimer = setInterval(() => { if (state.session) loadAllData(); }, POLL_INTERVAL_MS);
}
function stopPolling() {
  if (state.pollTimer) { clearInterval(state.pollTimer); state.pollTimer = null; }
}

/* ---- Reward pop-ups ---- */

function isReward(tx) {
  if (NON_INCOME_TYPES.includes(tx.type) || !(tx.amount > 0)) return false;
  const status = String(tx.status || '').toLowerCase();
  return !status || normStatus(status) === 'success';
}

function rewardTitle(type) {
  const x = String(type || '').toLowerCase();
  if (x.includes('welcome')) return 'Welcome Bonus';
  if (x.includes('referral') || x.includes('commission')) return 'Referral Bonus';
  if (/daily|earning|return|income/.test(x)) return 'Daily Earnings';
  return type || 'Reward';
}

function detectNewRewards(txs) {
  if (!state.user.uid) return;

  const key = 'mcSeenTx_' + state.user.uid;
  let stored = null;
  try { stored = JSON.parse(storage.get(key)); } catch { stored = null; }

  const firstVisit = !Array.isArray(stored);
  const seen = new Set(firstVisit ? [] : stored);
  const cutoff = Date.now() - REWARD_LOOKBACK_MS;

  const fresh = txs.filter((t) =>
    isReward(t) && !seen.has(t.id) && (!firstVisit || new Date(t.date).getTime() > cutoff));

  txs.forEach((t) => seen.add(t.id));
  storage.set(key, JSON.stringify([...seen].slice(-300)));
  if (!fresh.length) return;

  const total = fresh.reduce((sum, t) => sum + t.amount, 0);
  const titles = [...new Set(fresh.map((t) => rewardTitle(t.type)))];
  const title = titles.length === 1 ? titles[0] : 'Rewards Credited';

  let message;
  if (title === 'Welcome Bonus') message = 'Welcome to Sinovest! Your bonus has been added to your balance.';
  else if (fresh.length === 1) message = `You just received UGX ${formatCurrency(total)}.`;
  else message = `You received ${fresh.length} new rewards totalling UGX ${formatCurrency(total)}.`;

  window.showSmartReward(title, total, message);
}

window.showSmartReward = function (title, amount, message) {
  const modal = $('actionModal');
  const modalOpen = modal && !modal.classList.contains('hidden');

  if (modalOpen || typeof window.showResultModal !== 'function') {
    window.showRewardToast(title, amount, message);
    return;
  }

  window.showResultModal({
    kind: 'success',
    title,
    message,
    rows: [
      ['Amount Earned', `+ UGX ${formatCurrency(amount)}`],
      ['Balance', `UGX ${formatCurrency(state.user.balance + state.user.referralBalance)}`]
    ],
    buttonText: 'Awesome!'
  });
};

/* ==========================================================================
   6. FEATURES
   ========================================================================== */

/* ---- Deposit (MANUAL — member sends money, pastes transaction ID, admin confirms) ---- */

function stopDepositWatch() {
  if (state.depositWatch) { clearInterval(state.depositWatch); state.depositWatch = null; }
}

function depositWaitHTML(amount, reference) {
  return `
    <div class="space-y-4 pt-1">
      <div class="text-center">
        <p class="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Deposit submitted</p>
        <p class="text-3xl font-extrabold text-[#10231b] mt-1">UGX ${formatCurrency(amount)}</p>
      </div>

      <div class="mc-step-strip space-y-3" style="display:block">
        <div class="flex items-center gap-3">
          <span class="mc-step-dot is-done mc-check-pop">
            <svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path></svg>
          </span>
          <span class="text-xs font-bold text-gray-800">Deposit submitted</span>
        </div>

        <div class="flex items-center gap-3 mt-3">
          <span class="mc-step-dot is-active mc-ring-wrap">
            <span class="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
          </span>
          <span class="text-xs font-bold text-gray-800">Admin is verifying your payment…</span>
        </div>

        <div class="flex items-center gap-3 mt-3">
          <span class="mc-step-dot is-idle"></span>
          <span class="text-xs font-bold text-gray-400">Balance credited automatically</span>
        </div>
      </div>

      <p class="text-[11px] text-[#5d7268] text-center leading-relaxed px-2">
        You can close this. Your balance updates as soon as the admin confirms your payment.
      </p>

      <div class="flex items-center justify-between bg-[#f3f8f5] rounded-xl px-4 py-3 border border-[#e3ede7]">
        <span class="text-[11px] text-[#5d7268] font-medium">Reference</span>
        <span class="text-[11px] font-mono font-bold text-[#10231b]">${esc(reference)}</span>
      </div>

      <button onclick="closeModal()" class="mc-press w-full bg-[#eef5f1] text-[#073b27] font-bold py-3.5 rounded-2xl text-sm">Hide</button>
    </div>`;
}

function watchDeposit(reference, amount) {
  stopDepositWatch();
  const startedAt = Date.now();
  window.openModal('Waiting for confirmation', depositWaitHTML(amount, reference), { key: 'deposit-wait' });

  state.depositWatch = setInterval(async () => {
    try {
      const { data } = await supabase.from('transactions').select('status, fail_reason').eq('id', reference).maybeSingle();
      const st = normStatus(data?.status);
      const waitingInModal = () => state.modal.key === 'deposit-wait';

      if (st === 'success') {
        stopDepositWatch();
        await loadAllData();
        if (waitingInModal()) {
          window.showResultModal({
            kind: 'success',
            title: 'Deposit Confirmed',
            message: 'Your payment has been verified and added to your balance.',
            rows: [
              ['Amount', `UGX ${formatCurrency(amount)}`],
              ['New balance', `UGX ${formatCurrency(state.user.balance)}`],
              ['Reference', reference]
            ]
          });
        } else {
          window.showToast(`Deposit of UGX ${formatCurrency(amount)} confirmed`, 'success');
        }
      } else if (st === 'failed') {
        stopDepositWatch();
        const reason = data?.fail_reason ? ` (${data.fail_reason})` : '';
        if (waitingInModal()) {
          window.showResultModal({
            kind: 'error',
            title: 'Deposit Not Confirmed',
            message: `Admin could not verify this payment${reason}. Check the transaction ID you submitted and try again.`,
            buttonText: 'Try Again',
            onDone: () => setTimeout(() => window.handleDeposit(), 350)
          });
        } else {
          window.showToast('Deposit was not confirmed', 'error');
        }
      } else if (Date.now() - startedAt > DEPOSIT_TIMEOUT_MS) {
        stopDepositWatch();
        // manual flow — leave modal open, user can check later from History
      }
    } catch { /* retry next tick */ }
  }, DEPOSIT_POLL_MS);
}

window.handleDeposit = function () {
  if (!state.ready || !state.user.uid) return window.showLoadingModal();

  if (!cfg.depositsOn) {
    const maintenance = state.settings.maintenanceMode;
    return window.showResultModal({
      kind: 'warning',
      title: maintenance ? 'System Maintenance' : 'Deposits Paused',
      message: maintenance
        ? 'We are performing maintenance. Deposits will be back shortly.'
        : 'Deposits are temporarily unavailable. Please try again later.'
    });
  }

  const minDeposit = cfg.minDeposit;
  const maxDeposit = cfg.maxDeposit;
  const presets = (state.settings.depositPresets || DEFAULT_SETTINGS.depositPresets)
    .filter((v) => v >= minDeposit && v <= maxDeposit);
  if (!presets.length) presets.push(minDeposit);

  /* Payment numbers come from Admin → Settings → Payment numbers */
  const providers = (cfg.providers || []).filter((p) => p && String(p.number || '').trim());
  if (!providers.length) {
    return window.showResultModal({
      kind: 'warning',
      title: 'No payment numbers',
      message: 'Payment numbers are not set up right now. Please contact support.'
    });
  }

  const provCards = providers.map((p, i) => {
    const net = String(p.network || '').toUpperCase();
    const badgeClass = net === 'MTN' ? 'bg-yellow-400 text-yellow-900'
                      : net === 'AIRTEL' ? 'bg-red-500 text-white'
                      : 'bg-gray-200 text-gray-700';
    return `
      <div class="mc-provider" data-prov="${i}" style="--i:${i};display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:16px;border:2px solid #e3ede7;background:#fff;cursor:pointer;text-align:left">
        <span class="${badgeClass} text-[10px] font-extrabold px-2 py-1 rounded flex-shrink-0">${esc(net || 'PAY')}</span>
        <div style="flex:1;min-width:0">
          <p style="margin:0;font-size:11px;color:#5d7268">${esc(p.name || '')}</p>
          <p style="margin:2px 0 0;font-size:15px;font-weight:800;color:#10231b;font-family:ui-monospace,SFMono-Regular,monospace">${esc(p.number)}</p>
        </div>
        <button type="button" data-copy="${esc(p.number)}"
                style="background:#e2f4e9;color:#0b7a4b;font-size:11px;font-weight:800;padding:8px 12px;border-radius:12px;border:0;cursor:pointer;white-space:nowrap;transition:background .25s,color .25s">
          Copy
        </button>
      </div>`;
  }).join('');

  window.openModal('Add Money', `
    <div class="space-y-4">
      <div class="mc-amount-wrap bg-[#f3f8f5] rounded-3xl p-5 text-center border border-[#e3ede7] shadow-inner">
        <p class="text-[10px] font-bold text-[#5d7268] uppercase tracking-widest mb-2">Amount to Deposit</p>
        <div class="flex items-center justify-center gap-2">
          <span class="text-xl font-bold text-[#5d7268] mt-1">UGX</span>
          <input type="number" inputmode="numeric" id="depositAmount" placeholder="0" min="${minDeposit}" max="${maxDeposit}" class="amount-input bg-transparent text-[#10231b] font-extrabold w-48 text-center focus:outline-none">
        </div>
        <p id="depositError" class="text-red-500 text-[10px] mt-2 hidden font-medium"></p>
      </div>

      <div class="flex flex-wrap gap-2 justify-center">
        ${presets.map((v) => `<button data-preset="${v}" class="mc-press flex-1 min-w-[70px] bg-white text-[#073b27] text-[12px] font-bold py-3.5 rounded-xl border border-[#e3ede7] shadow-sm">${shortAmount(v)}</button>`).join('')}
      </div>

      <div>
        <label class="block text-[11px] font-bold text-[#5d7268] uppercase tracking-wider mb-2">1. Send money to one of these numbers</label>
        <div id="provList" class="mc-stagger space-y-2">${provCards}</div>
        <p class="text-[10px] text-[#5d7268] mt-2">Tap the number you sent to. Then copy the SMS or transaction ID you received.</p>
      </div>

      <div>
        <label class="block text-[11px] font-bold text-[#5d7268] uppercase tracking-wider mb-2">2. Transaction ID or SMS message</label>
        <input type="text" id="depositTxId" autocomplete="off" placeholder="e.g. 12345678 or paste the SMS"
               class="w-full bg-white rounded-xl px-4 py-3 border border-[#e3ede7] text-sm focus:outline-none focus:border-[#0b7a4b] focus:ring-1 focus:ring-[#0b7a4b]">
        <p class="text-[10px] text-[#5d7268] mt-1.5">Paste the message from MTN or Airtel Money, or the transaction ID.</p>
      </div>

      <button id="proceedDepositBtn" class="mc-press w-full bg-[#b7f34d] text-[#073b27] font-extrabold py-4 rounded-2xl shadow-[0_4px_0_#7fb52a] text-sm">Submit Deposit</button>
    </div>`);

  let selectedProv = -1;
  const rows = document.querySelectorAll('#provList .mc-provider');

  function selectProv(idx) {
    selectedProv = idx;
    rows.forEach((r, i) => {
      if (i === idx) r.classList.add('is-selected');
      else r.classList.remove('is-selected');
    });
  }

  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => { $('depositAmount').value = btn.dataset.preset; });
  });

  rows.forEach((row) => {
    row.addEventListener('click', (e) => {
      if (e.target.closest('[data-copy]')) return;
      selectProv(Number(row.dataset.prov));
    });
  });

  document.querySelectorAll('#provList [data-copy]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      try { await navigator.clipboard.writeText(btn.dataset.copy); } catch {}
      const row = btn.closest('.mc-provider');
      if (row) selectProv(Number(row.dataset.prov));
      btn.classList.add('mc-copy-flash');
      const old = btn.textContent;
      btn.textContent = 'Copied';
      setTimeout(() => {
        btn.textContent = old;
        btn.classList.remove('mc-copy-flash');
      }, 1400);
    });
  });

  $('proceedDepositBtn').addEventListener('click', async function () {
    const amount = parseFloat($('depositAmount').value);
    const txid = $('depositTxId').value.trim();
    const errorEl = $('depositError');
    const fail = (msg) => { errorEl.textContent = msg; errorEl.classList.remove('hidden'); };
    errorEl.classList.add('hidden');

    if (!amount || amount < minDeposit) return fail(`Minimum deposit is UGX ${formatCurrency(minDeposit)}.`);
    if (amount > maxDeposit) return fail(`Maximum deposit is UGX ${formatCurrency(maxDeposit)}.`);
    if (selectedProv < 0) return fail('Tap the number you sent the money to.');
    if (!txid) return fail('Enter the transaction ID or SMS message you received.');

    const prov = providers[selectedProv];
    const button = this;
    button.disabled = true;
    button.classList.add('opacity-80');
    button.innerHTML = `${SPINNER_SVG}Submitting…`;

    try {
      const { data, error } = await supabase
        .from('transactions')
        .insert({
          user_id: state.session.user.id,
          type: 'Deposit',
          amount,
          status: 'pending',
          phone: state.user.phone || '',
          network: prov.network || '',
          note: `${txid} | sent to ${prov.number}`,
          product: null
        })
        .select('id')
        .single();
      if (error) throw error;

      watchDeposit(data.id, amount);
    } catch (err) {
      button.disabled = false;
      button.classList.remove('opacity-80');
      button.textContent = 'Submit Deposit';
      window.showAlertModal('Deposit Failed', err.message);
    }
  });
};

/* ---- Withdrawal (MANUAL — member submits request, admin sends + approves) ---- */

window.handleWithdraw = function () {
  if (!state.ready || !state.user.uid) return window.showLoadingModal();

  const minW = cfg.minWithdrawal;
  const maxW = cfg.maxWithdrawal;

  if (!cfg.withdrawalsOn) {
    const maintenance = state.settings.maintenanceMode;
    return window.showResultModal({
      kind: 'warning',
      title: maintenance ? 'System Maintenance' : 'Withdrawals Paused',
      message: maintenance
        ? 'We are performing maintenance. Withdrawals will be back shortly.'
        : 'Withdrawals are temporarily unavailable. Please try again later.'
    });
  }

  if (!canWithdraw()) {
    return window.showResultModal({
      kind: 'warning',
      title: 'Deposit Required',
      message: 'Make a deposit or buy a speaker before you can withdraw.',
      buttonText: 'Deposit Now',
      onDone: () => setTimeout(() => window.handleDeposit(), 350)
    });
  }

  const available = availableForWithdrawal();
  const presets = [...new Set([minW, ...(state.settings.withdrawalPresets || DEFAULT_SETTINGS.withdrawalPresets)])]
    .filter((v) => v >= minW && v <= maxW)
    .sort((a, b) => a - b);
  if (!presets.length) presets.push(minW);

  window.openModal('Withdraw Funds', `
    <div class="space-y-5">
      <div class="bg-gradient-to-br from-[#073b27] to-[#0b7a4b] rounded-3xl p-5 text-white shadow-xl relative overflow-hidden">
        <div class="absolute -top-10 -right-10 w-32 h-32 bg-[#b7f34d]/20 rounded-full blur-2xl"></div>
        <p class="text-[10px] font-bold text-white/60 uppercase tracking-widest mb-1">Available to Withdraw</p>
        <p class="text-3xl font-extrabold tracking-tight">UGX ${formatCurrency(available)}</p>
        <div class="flex gap-4 mt-3 pt-3 border-t border-white/10">
          <div><p class="text-[9px] text-white/60">Main</p><p class="text-xs font-bold text-[#b7f34d]">${formatCurrency(state.user.balance)}</p></div>
          <div><p class="text-[9px] text-white/60">Referral</p><p class="text-xs font-bold text-purple-300">${formatCurrency(state.user.referralBalance)}</p></div>
        </div>
      </div>

      <div>
        <label class="block text-[11px] font-bold text-[#5d7268] uppercase tracking-wider mb-2">Enter Amount</label>
        <div class="relative">
          <div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none"><span class="text-[#9db0a6] font-bold text-sm">UGX</span></div>
          <input type="number" inputmode="numeric" id="withdrawAmount" placeholder="0"
                 class="w-full bg-[#f3f8f5] text-[#10231b] text-lg font-extrabold rounded-2xl pl-14 pr-20 py-4 border border-[#e3ede7] focus:outline-none focus:border-[#0b7a4b] focus:ring-1 focus:ring-[#0b7a4b] transition-all">
          <button id="withdrawMaxBtn" class="mc-press absolute inset-y-2 right-2 px-3 bg-white border border-[#e3ede7] rounded-xl text-xs font-bold text-[#0b7a4b] shadow-sm">MAX</button>
        </div>
        <p class="text-[10px] text-[#5d7268] mt-2 font-medium">Fee: ${formatPercent(cfg.withdrawalFee)}% &bull; Min: ${formatCurrency(minW)}</p>
      </div>

      <div class="flex flex-wrap gap-2">
        ${presets.map((v) => `<button data-preset="${v}" class="mc-press flex-1 min-w-[70px] bg-white text-[#073b27] text-[11px] font-bold py-3 rounded-xl border border-[#e3ede7] shadow-sm">${shortAmount(v)}</button>`).join('')}
      </div>

      <button id="proceedWithdrawBtn" class="mc-press w-full bg-[#b7f34d] text-[#073b27] font-extrabold py-4 rounded-2xl shadow-[0_4px_0_#7fb52a] text-sm">Proceed to Withdraw</button>
    </div>`);

  const amountInput = $('withdrawAmount');
  $('withdrawMaxBtn').addEventListener('click', () => { amountInput.value = Math.min(available, maxW); });
  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => { amountInput.value = btn.dataset.preset; });
  });

  $('proceedWithdrawBtn').addEventListener('click', () => {
    const amount = parseFloat(amountInput.value);
    if (!amount || amount < minW) return window.showAlertModal('Minimum Withdrawal', `Minimum is UGX ${formatCurrency(minW)}.`);
    if (amount > maxW) return window.showAlertModal('Maximum Exceeded', `Maximum withdrawal is UGX ${formatCurrency(maxW)}.`);
    if (amount > available) return window.showAlertModal('Insufficient Balance', `You only have UGX ${formatCurrency(available)} available.`);
    showWithdrawDetails(amount);
  });
};

function showWithdrawDetails(amount) {
  const fee = amount * cfg.withdrawalFee;
  const receive = amount - fee;
  let network = null;

  const networkButton = (name, badgeClass, delayIdx) => `
    <button data-net="${name}" class="net-btn mc-press bg-white border-2 border-[#e3ede7] rounded-2xl p-4 flex flex-col items-center gap-1 transition-colors duration-200 mc-provider" style="--i:${delayIdx}">
      <span class="${badgeClass} text-[11px] font-extrabold px-3 py-1 rounded w-full text-center">${name}</span>
      <span class="text-[10px] text-[#5d7268] mt-1">Mobile Money</span>
    </button>`;

  window.openModal('Confirm Withdrawal', `
    <div class="space-y-5">
      <div class="text-center">
        <p class="text-[10px] text-[#5d7268] font-bold uppercase tracking-wider">You will receive</p>
        <p class="text-3xl font-extrabold text-emerald-500 mt-1">UGX ${formatCurrency(receive)}</p>
        <p class="text-[10px] text-[#9db0a6] mt-1">(Amount UGX ${formatCurrency(amount)} - Fee UGX ${formatCurrency(fee)})</p>
      </div>

      <div>
        <label class="block text-[11px] font-bold text-[#5d7268] uppercase tracking-wider mb-2">Select Network</label>
        <div class="grid grid-cols-2 gap-3 mc-stagger">
          ${networkButton('MTN', 'bg-yellow-400 text-yellow-900', 0)}
          ${networkButton('Airtel', 'bg-red-500 text-white', 1)}
        </div>
      </div>

      <div>
        <label class="block text-[11px] font-bold text-[#5d7268] uppercase tracking-wider mb-2">Receiving Number</label>
        <input type="tel" id="wPhone" placeholder="e.g. 07**********" value="${esc(state.user.phone)}"
               class="w-full bg-[#f3f8f5] rounded-xl p-4 border border-[#e3ede7] text-sm font-mono focus:outline-none focus:border-[#0b7a4b] focus:ring-1 focus:ring-[#0b7a4b] transition-all">
      </div>

      <button id="confirmWBtn" class="w-full bg-gray-200 text-gray-400 font-bold py-4 rounded-2xl text-sm opacity-50 cursor-not-allowed transition-all duration-300" disabled>Confirm Withdrawal</button>
    </div>`);

  const confirmBtn = $('confirmWBtn');
  const phoneInput = $('wPhone');
  const ON = ['bg-[#b7f34d]', 'text-[#073b27]', 'shadow-[0_4px_0_#7fb52a]', 'mc-press'];
  const OFF = ['bg-gray-200', 'text-gray-400', 'opacity-50', 'cursor-not-allowed'];

  function syncConfirmButton() {
    const ready = network && phoneInput.value.trim().length > 9;
    confirmBtn.disabled = !ready;
    confirmBtn.classList.remove(...(ready ? OFF : ON));
    confirmBtn.classList.add(...(ready ? ON : OFF));
  }

  document.querySelectorAll('.net-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      network = btn.dataset.net;
      document.querySelectorAll('.net-btn').forEach((b) => b.classList.remove('is-selected'));
      btn.classList.add('is-selected');
      syncConfirmButton();
    });
  });
  phoneInput.addEventListener('input', syncConfirmButton);
  syncConfirmButton();

  confirmBtn.addEventListener('click', async function () {
    const phone = phoneInput.value.trim();
    if (!network || phone.length < 10) return;

    this.disabled = true;
    this.innerHTML = `${SPINNER_SVG}Submitting…`;

    try {
      /* manual flow — insert pending withdrawal; admin pays & approves on the Admin side */
      const { data, error } = await supabase
        .from('transactions')
        .insert({
          user_id: state.session.user.id,
          type: 'Withdrawal',
          amount,
          fee,
          net_amount: receive,
          status: 'pending',
          phone,
          network,
          product: null
        })
        .select('id')
        .single();
      if (error) throw error;

      window.showResultModal({
        kind: 'success',
        title: 'Withdrawal Submitted',
        message: `Your request has been received. Admin will send UGX ${formatCurrency(receive)} to ${phone} on ${network} shortly.`,
        rows: [
          ['Amount', `UGX ${formatCurrency(amount)}`],
          ['Fee', `UGX ${formatCurrency(fee)}`],
          ['You receive', `UGX ${formatCurrency(receive)}`],
          ['Reference', data.id]
        ],
        onDone: () => loadAllData()
      });
      loadAllData();
    } catch (err) {
      this.disabled = false;
      this.textContent = 'Confirm Withdrawal';
      window.showAlertModal('Withdrawal Failed', err.message);
    }
  });
}

/* ---- Purchase ----------------------------------------------------------- */

const WARNING_ICON = '<svg class="w-10 h-10 text-yellow-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg>';
const LAPTOP_ICON = '<svg class="w-10 h-10 text-[#0b7a4b]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"></path></svg>';

function showInsufficientBalance(price, balance) {
  const referral = state.user.referralBalance;
  const welcome = Math.min(welcomeBonusHeld(), state.user.balance);
  const bonusTotal = referral + welcome;
  const referralHint = bonusTotal > 0
    ? `<p class="text-[10px] text-amber-600 font-bold mt-2 text-center">Note: Bonuses (UGX ${formatCurrency(bonusTotal)}) cannot be used for purchases. Only deposited money can buy a speaker.</p>`
    : '';

  window.openModal('', `
    <div class="flex flex-col items-center text-center space-y-4 pt-2">
      <div class="w-20 h-20 bg-yellow-100 rounded-3xl flex items-center justify-center mb-2 shadow-inner mc-celebrate">${WARNING_ICON}</div>
      <h3 class="text-lg font-bold text-[#10231b]">Insufficient Balance</h3>
      <p class="text-sm text-[#5d7268] leading-relaxed px-2">You need <b class="text-[#0b7a4b]">UGX ${formatCurrency(price)}</b> to purchase this speaker, but your available deposit balance is only <b class="text-[#10231b]">UGX ${formatCurrency(balance)}</b>.</p>
      <div class="bg-yellow-50 border border-yellow-100 rounded-2xl p-3 w-full mt-2">
        <p class="text-[10px] text-yellow-700 font-bold uppercase tracking-wider mb-1">Shortfall</p>
        <p class="text-base font-extrabold text-yellow-800">UGX ${formatCurrency(price - balance)}</p>
      </div>
      ${referralHint}
      <div class="flex space-x-3 w-full mt-4">
        <button onclick="closeModal()" class="mc-press flex-1 bg-[#eef5f1] text-[#073b27] font-bold py-3.5 rounded-2xl text-sm">Later</button>
        <button onclick="closeModal(); setTimeout(handleDeposit, 350);" class="mc-press flex-1 bg-[#b7f34d] text-[#073b27] font-extrabold py-3.5 rounded-2xl text-sm shadow-[0_4px_0_#7fb52a]">Deposit Now</button>
      </div>
    </div>`, { hideHeader: true });
}

window.handlePurchase = async function (productName, price, durationDays = 60) {
  if (!state.ready || !state.user.uid) return window.showLoadingModal();
  if (!productName || !price || isNaN(price)) return window.showAlertModal('Error', 'Invalid product. Please try again.');

  const match = CATALOG.find((c) => `${c.series} Series` === productName && c.price === price);
  if (match && productComingSoon(match)) {
    return window.showResultModal({
      kind: 'info',
      title: 'Coming Soon',
      message: 'This speaker is not available for purchase yet. Please check back later.'
    });
  }

  await loadAllData();
  const balance = purchasableBalance();
  if (balance < price) return showInsufficientBalance(price, balance);

  window.openModal('', `
    <div class="flex flex-col items-center text-center space-y-4 pt-2">
      <div class="w-20 h-20 bg-[#e2f4e9] rounded-3xl flex items-center justify-center mb-2 mc-celebrate">${LAPTOP_ICON}</div>
      <h3 class="text-lg font-bold text-[#10231b]">Confirm Purchase</h3>
      <p class="text-sm text-[#5d7268] leading-relaxed px-3">You are about to purchase the <b class="text-[#10231b]">${esc(productName)}</b> for <b class="text-[#0b7a4b]">UGX ${formatCurrency(price)}</b>.</p>
      <div class="bg-[#f3f8f5] rounded-2xl p-4 w-full border border-[#e3ede7] mt-3 space-y-2.5 text-left">
        <div class="flex justify-between items-center"><span class="text-[11px] text-[#5d7268] font-medium">Available to Buy</span><span class="font-bold text-[#10231b] text-xs">UGX ${formatCurrency(balance)}</span></div>
        <div class="flex justify-between items-center"><span class="text-[11px] text-[#5d7268] font-medium">Purchase Price</span><span class="font-bold text-[#0b7a4b] text-xs">- UGX ${formatCurrency(price)}</span></div>
        <div class="border-t border-dashed border-[#cfe1d7]"></div>
        <div class="flex justify-between items-center"><span class="text-[11px] text-[#5d7268] font-bold uppercase">New Balance</span><span class="font-extrabold text-emerald-600 text-sm">UGX ${formatCurrency(balance - price)}</span></div>
      </div>
      <div class="flex space-x-3 w-full mt-4">
        <button onclick="closeModal()" class="mc-press flex-1 bg-[#eef5f1] text-[#073b27] font-bold py-3.5 rounded-2xl text-sm">Cancel</button>
        <button id="confirmPurchaseBtn" class="mc-press flex-1 bg-[#b7f34d] text-[#073b27] font-extrabold py-3.5 rounded-2xl text-sm shadow-[0_4px_0_#7fb52a] flex justify-center items-center gap-2"><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"></path></svg>Buy Now</button>
      </div>
    </div>`, { hideHeader: true });

  $('confirmPurchaseBtn').addEventListener('click', async function () {
    this.disabled = true;
    this.classList.add('opacity-80', 'cursor-not-allowed');
    this.innerHTML = `${SPINNER_SVG}Processing…`;

    try {
      const txId = 'BUY-' + Math.random().toString(36).substring(2, 8).toUpperCase();
      const { data, error } = await supabase.rpc('purchase_laptop', {
        p_uid: state.session.user.id,
        p_tx_id: txId,
        p_product: productName,
        p_price: price,
        p_duration_days: durationDays
      });
      if (error) throw error;
      if (!data.success) throw new Error(data.error || 'Purchase failed');

      await loadAllData();
      window.showResultModal({
        kind: 'success',
        title: 'Thank You!',
        message: `You've successfully purchased the ${productName}. It is now active and earning daily returns. You can withdraw any time.`,
        rows: [
          ['Product', productName],
          ['Amount paid', `UGX ${formatCurrency(price)}`],
          ['Transaction ID', txId],
          ['Status', 'Activated']
        ],
        buttonText: 'Continue',
        onDone: () => loadAllData()
      });
    } catch (err) {
      this.disabled = false;
      this.classList.remove('opacity-80', 'cursor-not-allowed');
      this.textContent = 'Buy Now';
      window.showAlertModal('Purchase Failed', err.message);
    }
  });
};

/* ---- Speaker store (single "All" list, numbered 1 → 7 sequentially) ---- */

function laptopCardHTML(laptop) {
  const daily = laptop.price * cfg.dailyRate;
  const totalReturn = daily * laptop.durationDays;
  const index = CATALOG.indexOf(laptop);
  const globalNum = index + 1;

  const title = `${laptop.series} VIP-${globalNum}`;
  const badge = `0/${globalNum}`;
  const delay = index * MOTION.staggerMs;
  const comingSoon = productComingSoon(laptop);

  const action = comingSoon
    ? `<button class="p-btn is-disabled" disabled aria-disabled="true">Coming Soon</button>`
    : `<button class="p-btn" data-buy="${index}" aria-label="Buy ${esc(title)}">BUY</button>`;

  return `
    <article class="p-card mc-fade" style="animation-delay:${delay}ms">
      <div class="p-media">
        <span class="p-badge">${badge}</span>
        <img src="${laptop.image}" loading="lazy" decoding="async" alt="${esc(laptop.series)} Series speaker"
             onerror="this.onerror=null;this.src=window.LAPTOP_FALLBACK">
      </div>
      <div class="p-info">
        <h3 class="p-title">${esc(title)}</h3>
        <div class="p-stats">
          <div class="p-stat"><span>Price</span><b>UGX ${formatCurrency(laptop.price)}</b></div>
          <div class="p-stat"><span>Daily</span><b>UGX ${formatCurrency(daily)}</b></div>
          <div class="p-stat"><span>Days</span><b>${laptop.durationDays}</b></div>
          <div class="p-stat"><span>Total</span><b>UGX ${formatCurrency(totalReturn)}</b></div>
        </div>
        ${action}
      </div>
    </article>`;
}

function initLaptopStore() {
  const grid = $('laptopGrid');
  if (!grid) return;

  window.renderLaptops = function (series) {
    state.currentSeries = series || 'All';

    const list = (!series || series === 'All')
      ? CATALOG
      : CATALOG.filter((l) => l.series === series);

    grid.innerHTML = list.map((laptop) => laptopCardHTML(laptop)).join('');
  };

  window.switchTab = function (series) {
    series = series || 'All';
    state.currentSeries = series;

    const allTab = $('tab-All');
    if (allTab) {
      allTab.classList.add('bg-tomato', 'text-white');
      allTab.classList.remove('text-gray-700');
    }

    SERIES_NAMES.forEach((name) => {
      const tab = $(`tab-${name}`);
      if (!tab) return;
      tab.classList.remove('bg-tomato', 'text-white');
      tab.classList.add('text-gray-700');
    });

    window.renderLaptops(series);
  };

  grid.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-buy]');
    if (!btn) return;
    const laptop = CATALOG[Number(btn.dataset.buy)];
    if (laptop && !productComingSoon(laptop)) {
      window.handlePurchase(`${laptop.series} Series`, laptop.price, laptop.durationDays);
    }
  });

  window.renderLaptops('All');
  revealUI();
}

/* ---- Team page ---- */

function initTeamPage() {
  const container = $('teamListContainer');
  if (!container) return;

  window.renderTeam = function () {
    const members = state.user.teamMembers;
    let totalIncome = 0;
    let totalCommission = 0;
    members.forEach((m) => {
      const earned = parseFloat(m.earned) || 0;
      totalIncome += earned;
      if (m.level === 1) totalCommission += earned * cfg.level1;
    });

    const sizeEl = $('totalTeamSize');
    if (sizeEl) sizeEl.textContent = `${members.length} Members`;
    const incomeEl = $('teamIncome');
    if (incomeEl) animateNumber(incomeEl, totalIncome, { prefix: 'UGX ' });
    const commissionEl = $('totalCommission');
    if (commissionEl) animateNumber(commissionEl, totalCommission, { prefix: 'UGX ' });

    if (!members.length) {
      container.innerHTML = `
        <div class="mc-fade bg-white rounded-2xl p-8 shadow-sm border border-[#e3ede7] text-center">
          <h4 class="font-bold text-[#10231b] mb-1">No Team Members Yet</h4>
          <p class="text-xs text-[#5d7268] mb-4">Invite friends to start earning!</p>
          <button onclick="handleInvite()" class="mc-press bg-[#b7f34d] text-[#073b27] text-xs font-extrabold px-6 py-2.5 rounded-xl shadow-[0_3px_0_#7fb52a]">Invite Now</button>
        </div>`;
      return;
    }

    container.innerHTML = members.map((m, index) => {
      const name = m.name || 'Unknown';
      const initials = name.split(' ').filter(Boolean).map((part) => part[0]).join('').toUpperCase();
      return `
        <div class="mc-fade bg-white rounded-2xl p-4 shadow-sm border border-[#e3ede7] flex items-center justify-between" style="animation-delay:${Math.min(index, 10) * 40}ms">
          <div class="flex items-center space-x-3">
            <div class="w-10 h-10 bg-[#e2f4e9] rounded-2xl flex items-center justify-center"><span class="text-[#0b7a4b] font-extrabold text-sm">${esc(initials)}</span></div>
            <div><h4 class="font-bold text-sm text-[#10231b]">${esc(name)}</h4><p class="text-[10px] text-[#5d7268]">Level ${m.level || 1} &bull; Joined ${formatDate(m.joined)}</p></div>
          </div>
          <div class="text-right"><p class="text-[10px] text-[#9db0a6]">Earned</p><p class="text-xs font-bold text-emerald-600">+UGX ${formatCurrency(m.earned || 0)}</p></div>
        </div>`;
    }).join('');
  };

  window.renderTeam();
  revealUI();
}

/* ---- Support, invite, VIP ---- */

const WHATSAPP_ICON = '<svg class="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>';

window.handleSupport = function () {
  window.openModal('Customer Support', `
    <div class="space-y-4 text-center">
      <p class="text-xs text-[#5d7268]">Need help? Connect with our team on WhatsApp.</p>
      <button id="supportBtn" class="mc-press w-full bg-emerald-600 text-white font-bold py-4 rounded-2xl text-sm flex items-center justify-center gap-2">${WHATSAPP_ICON} Message Support</button>
    </div>`);
  $('supportBtn').addEventListener('click', () => window.open(`https://wa.me/${cfg.whatsapp}`, '_blank', 'noopener'));
};

window.handleInvite = function () {
  const link = `${window.location.origin}/?ref=${encodeURIComponent(state.user.username || 'user')}`;

  let copied = false;
  try { navigator.clipboard.writeText(link); copied = true; } catch { copied = false; }

  window.openModal('Invite Friends', `
    <div class="space-y-4 text-center">
      <p class="text-xs text-[#5d7268]">Earn ${formatPercent(cfg.level1)}% Level 1 commission!</p>
      <div class="bg-[#f3f8f5] p-4 rounded-2xl text-sm text-[#0b7a4b] font-mono break-all border border-[#e3ede7]">${esc(link)}</div>
      <p class="text-[10px] text-emerald-600 font-bold">${copied ? 'Link copied!' : 'Tap and hold the link to copy'}</p>
      <button id="shareBtn" class="mc-press w-full bg-emerald-600 text-white font-bold py-3.5 rounded-2xl text-sm">Share on WhatsApp</button>
    </div>`);
  $('shareBtn').addEventListener('click', () => {
    window.open(`https://wa.me/?text=${encodeURIComponent('Join me on Sinovest: ' + link)}`, '_blank', 'noopener');
  });
};

window.handleVIP = function () {
  window.openModal('VIP Status', `
    <div class="space-y-4 text-center py-4">
      <h3 class="text-xl font-bold text-[#10231b]">VIP Program</h3>
      <p class="text-sm font-bold text-[#0b7a4b] bg-[#e2f4e9] inline-block px-4 py-1.5 rounded-full">Coming Soon</p>
    </div>`);
};

/* ---- Account page ---- */

const infoRow = (label, value, extra = '') => `
  <div class="bg-[#f3f8f5] rounded-2xl p-4 border border-[#e3ede7]">
    <p class="text-[10px] text-[#5d7268] font-bold uppercase mb-1">${label}</p>
    <p class="text-sm font-bold text-[#10231b] ${extra}">${esc(value || '\u2014')}</p>
  </div>`;

window.showPersonalInfo = function () {
  const u = state.user;
  window.openModal('Personal Information', `
    <div class="space-y-3">
      ${infoRow('Username', u.username)}
      ${infoRow('Email', u.email, 'break-all')}
      ${infoRow('Phone', u.phone)}
    </div>`);
};

window.showSecurity = function () {
  window.openModal('Security', '<div class="text-center"><button onclick="handleSupport()" class="mc-press w-full bg-emerald-600 text-white font-bold py-3.5 rounded-2xl text-sm">Contact Support</button></div>');
};

window.showPaymentMethods = function () {
  window.openModal('Payment Methods', `
    <div class="space-y-3">
      ${cfg.providers.map((p) => `
        <div class="flex items-center justify-between bg-[#f3f8f5] p-4 rounded-2xl border border-[#e3ede7]">
          <div>
            <div class="flex items-center gap-2">${networkBadge(p.network)}<p class="text-[#10231b] font-mono font-bold text-lg">${esc(p.number)}</p></div>
            <p class="text-[11px] text-[#5d7268] mt-0.5">${esc(p.name)}</p>
          </div>
          <button class="copy-btn mc-press bg-[#0b7a4b] text-white text-xs font-bold px-4 py-2.5 rounded-xl" data-copy="${esc(p.number)}">Copy</button>
        </div>`).join('')}
    </div>`);

  document.querySelectorAll('.copy-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      try { navigator.clipboard.writeText(btn.dataset.copy); } catch { /* clipboard unavailable */ }
      btn.textContent = 'Copied!';
      setTimeout(() => { btn.textContent = 'Copy'; }, 1500);
    });
  });
};

window.showNotifications = () => window.openNotifications();
window.showTerms = () => window.openModal('Terms', "<p class='text-xs text-[#5d7268]'>Standard terms apply.</p>");
window.showPrivacy = () => window.openModal('Privacy', "<p class='text-xs text-[#5d7268]'>Your data is secure.</p>");

window.handleLogout = function () {
  window.openModal('', `
    <div class="flex flex-col items-center text-center space-y-4 pt-2">
      <div class="w-20 h-20 bg-red-100 rounded-3xl flex items-center justify-center mb-2 shadow-inner mc-pop">
        <svg class="w-10 h-10 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"></path></svg>
      </div>
      <h3 class="text-xl font-bold text-[#10231b]">Log Out?</h3>
      <p class="text-sm text-[#5d7268] leading-relaxed">Are you sure you want to log out of your Sinovest account?</p>
      <div class="flex space-x-3 w-full mt-4">
        <button onclick="closeModal()" class="mc-press flex-1 bg-[#eef5f1] text-[#073b27] font-bold py-3.5 rounded-2xl text-sm">Cancel</button>
        <button onclick="confirmLogout()" class="mc-press flex-1 bg-gradient-to-r from-red-500 to-red-600 text-white font-bold py-3.5 rounded-2xl text-sm shadow-lg">Log Out</button>
      </div>
    </div>`, { hideHeader: true });
};

window.confirmLogout = async function () {
  try { await supabase.auth.signOut(); } catch (e) { console.error(e); }
  window.location.replace('index.html');
};

function renderAccountPage() {
  const nameEl = $('userFullName');
  if (!nameEl) return;

  nameEl.textContent = state.user.username || 'User';
  const emailEl = $('userEmail');
  if (emailEl) emailEl.textContent = state.user.email || '\u2014';

  refreshVisibleBalance();
  const earningsEl = $('totalEarnings');
  if (earningsEl) animateNumber(earningsEl, dailyIncome(), { prefix: 'UGX ' });
}

/* ==========================================================================
   7. BOOTSTRAP
   ========================================================================== */

function highlightNavigation() {
  const clean = (p) => String(p || '').replace(/\.html$/, '').replace(/^\.?\//, '');
  const currentPath = clean(window.location.pathname.split('/').pop()) || 'dashboard';
  document.querySelectorAll('nav a').forEach((link) => {
    const active = clean(link.getAttribute('href')) === currentPath;
    link.classList.toggle('active', active);
    link.classList.toggle('text-tomato', active);
    link.classList.toggle('font-bold', active);
    link.classList.toggle('text-gray-400', !active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');

    link.addEventListener('click', () => {
      const icon = link.querySelector('svg');
      if (!icon) return;
      icon.classList.add('animate-bounce-short');
      setTimeout(() => icon.classList.remove('animate-bounce-short'), 400);
    });
  });
}

function initAuth() {
  const isAuthPage = () => !!($('loginBtn') || $('signupBtn') || $('loginForm'));

  const onSignedIn = async () => {
    const loaded = await loadAllData();
    startPolling();
    if (loaded) claimEarnings();
    if (isAuthPage()) window.location.replace('dashboard.html');
  };

  supabase.auth.getSession().then(({ data: { session } }) => {
    state.session = session;
    if (session) onSignedIn();
    else if (!isAuthPage()) window.location.replace('index.html');
  });

  supabase.auth.onAuthStateChange(async (_event, session) => {
    state.session = session;
    if (session && !state.ready) {
      await onSignedIn();
    } else if (!session) {
      state.ready = false;
      stopPolling();
      stopDepositWatch();
      if (!isAuthPage()) window.location.replace('index.html');
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initModalSystem();
  highlightNavigation();
  initAuth();
  initLaptopStore();
  initTeamPage();
});

window.loadAllData = loadAllData;
