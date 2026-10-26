// =================================================================
// MILEcapita USER SCRIPT - v19 (Pure Supabase)
// - Bottom-sheet pop-ups, toasts, live deposit tracking
// - Full-screen History and Earnings records
// =================================================================
import { supabase } from './supabase-config.js?v=2';

// =================================================================
// DEFAULT SETTINGS
// =================================================================
const DEFAULT_SETTINGS = {
    welcomeBonus: 3000,
    referralBonus: 500,
    dailyReturnRate: 0.20,
    withdrawalFeeRate: 0.10,
    level1Commission: 0.15,
    minWithdrawal: 7000,
    providers: [
        { number: "0765050916", name: "Kakandefrank", network: "MTN" },
        { number: "0747473704", name: "Mesigwa Amos", network: "Airtel" }
    ]
};

const laptops = [
    { series: 'Classic', price: 15000,  duration: '60 Days',  image: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=600&q=80' },
    { series: 'Classic', price: 20000,  duration: '60 Days',  image: 'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=600&q=80' },
    { series: 'Classic', price: 25000,  duration: '60 Days',  image: 'https://images.unsplash.com/photo-1531297484001-80022131f5a1?auto=format&fit=crop&w=600&q=80' },
    { series: 'Classic', price: 30000,  duration: '60 Days',  image: 'https://images.unsplash.com/photo-1588872657578-7efd1f1555ed?auto=format&fit=crop&w=600&q=80' },
    { series: 'Power',   price: 35000,  duration: '90 Days',  image: 'https://images.unsplash.com/photo-1593642702821-c8da6771f33a?auto=format&fit=crop&w=600&q=80' },
    { series: 'Power',   price: 40000,  duration: '90 Days',  image: 'https://images.unsplash.com/photo-1603302576837-37561b2e2302?auto=format&fit=crop&w=600&q=80' },
    { series: 'Power',   price: 50000,  duration: '90 Days',  image: 'https://images.unsplash.com/photo-1611078489935-0cb964de46d6?auto=format&fit=crop&w=600&q=80' },
    { series: 'Power',   price: 80000,  duration: '90 Days',  image: 'https://images.unsplash.com/photo-1542393545-10f5cde2c810?auto=format&fit=crop&w=600&q=80' },
    { series: 'Smart',   price: 130000, duration: '120 Days', image: 'https://images.unsplash.com/photo-1611186871348-b1ce696e52c9?auto=format&fit=crop&w=600&q=80' },
    { series: 'Smart',   price: 150000, duration: '120 Days', image: 'https://images.unsplash.com/photo-1525547719571-a2d4ac8945e2?auto=format&fit=crop&w=600&q=80' },
    { series: 'Smart',   price: 200000, duration: '120 Days', image: 'https://images.unsplash.com/photo-1541807084-5c52b6b3adef?auto=format&fit=crop&w=600&q=80' },
    { series: 'Smart',   price: 250000, duration: '120 Days', image: 'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=600&q=80' },
    { series: 'Elite',   price: 300000, duration: '180 Days', image: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=600&q=80' },
    { series: 'Elite',   price: 500000, duration: '180 Days', image: 'https://images.unsplash.com/photo-1531297484001-80022131f5a1?auto=format&fit=crop&w=600&q=80' },
    { series: 'Elite',   price: 1000000,duration: '180 Days', image: 'https://images.unsplash.com/photo-1611186871348-b1ce696e52c9?auto=format&fit=crop&w=600&q=80' }
];

// =================================================================
// STATE
// =================================================================
let CURRENT_USER = {
    uid: null, username: null, email: null, phone: null,
    balance: 0, referralBalance: 0, totalDeposited: 0,
    activeLaptops: [], transactions: [], teamMembers: [],
    createdAt: null, lastEarningPaid: null
};
let SETTINGS = DEFAULT_SETTINGS;
let USER_READY = false;
let CURRENT_NOTIFICATIONS = [];
let POLL_INTERVAL = null;
let currentSession = null;
let MODAL_STATE = { key: null, onClose: null };
let MODAL_TIMER = null;
let RECORDS = null;
let DEPOSIT_WATCH = null;

// =================================================================
// SHARED STYLES (so every page looks the same)
// =================================================================
(function injectStyles() {
    if (document.getElementById("mc-shared-styles")) return;
    const s = document.createElement("style");
    s.id = "mc-shared-styles";
    s.textContent = `
        .text-tomato { color: #FF6347; }
        .bg-tomato { background-color: #FF6347; }
        .border-tomato { border-color: #FF6347; }
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
        @keyframes mcFadeIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
        .mc-fade { animation: mcFadeIn .3s ease-out both; }
        @keyframes mcPulse { 0%,100% { box-shadow: 0 0 0 0 rgba(255,99,71,.45); } 50% { box-shadow: 0 0 0 10px rgba(255,99,71,0); } }
        .mc-pulse { animation: mcPulse 1.6s ease-in-out infinite; }
    `;
    document.head.appendChild(s);
})();

// =================================================================
// HELPERS
// =================================================================
function formatCurrency(amount) {
    return parseFloat(amount || 0).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function toDate(val) {
    if (!val) return null;
    if (typeof val === 'string') return new Date(val);
    if (typeof val.toDate === 'function') return val.toDate();
    return new Date(val);
}

function formatTxDate(dateVal) {
    const d = toDate(dateVal);
    if (!d || isNaN(d.getTime())) return "\u2014";
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatDateTime(val) {
    const d = toDate(val);
    if (!d || isNaN(d.getTime())) return "\u2014";
    const p = (n) => String(n).padStart(2, "0");
    return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function normStatus(s) {
    const x = String(s || "").toLowerCase();
    if (["completed", "success", "successful", "approved", "paid", "active", "credited"].includes(x)) return "success";
    if (["failed", "rejected", "cancelled", "canceled", "declined", "expired"].includes(x)) return "failed";
    return "pending";
}
const STATUS_LABEL = { success: "Success", pending: "Pending", failed: "Failed" };

function getProviders() { return SETTINGS.providers || DEFAULT_SETTINGS.providers; }
function DAILY_RETURN_RATE()   { return SETTINGS.dailyReturnRate; }
function WITHDRAWAL_FEE_RATE() { return SETTINGS.withdrawalFeeRate; }
function LEVEL_1_COMMISSION()  { return SETTINGS.level1Commission; }
function MIN_WITHDRAWAL()      { return SETTINGS.minWithdrawal; }

function getAvailableForWithdrawal() {
    if ((CURRENT_USER.totalDeposited || 0) <= 0) return 0;
    return Math.max(0, (CURRENT_USER.balance || 0) + (CURRENT_USER.referralBalance || 0));
}

function getNetworkBadge(network) {
    if (network === "MTN")    return `<span class="bg-yellow-400 text-yellow-900 text-[10px] font-extrabold px-2 py-0.5 rounded shadow-sm tracking-wide">MTN</span>`;
    if (network === "Airtel") return `<span class="bg-red-500 text-white text-[10px] font-extrabold px-2 py-0.5 rounded shadow-sm tracking-wide">Airtel</span>`;
    return `<span class="bg-gray-200 text-gray-700 text-[10px] font-extrabold px-2 py-0.5 rounded shadow-sm tracking-wide">${network || "Unknown"}</span>`;
}

const SPINNER_SVG = `<svg class="animate-spin h-4 w-4 inline text-white mr-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>`;

// =================================================================
// SUPABASE SYNC
// =================================================================
function hideSkeletonsAndRevealUI() {
    document.querySelectorAll(".skeleton-loader, .skeleton, [data-skeleton]").forEach(el => {
        el.classList.add("hidden");
    });
    document.querySelectorAll(".dashboard-content, .content-loaded, [data-content]").forEach(el => {
        el.classList.remove("hidden");
    });
    if (typeof window.revealDashboard === 'function') {
        window.revealDashboard();
    }
}

async function loadAllData() {
    if (!currentSession) return false;
    try {
        const uid = currentSession.user.id;

        const { data: u, error: userErr } = await supabase.from('users').select('*').eq('id', uid).maybeSingle();
        if (userErr) throw userErr;
        if (!u) return false;

        const [
            { data: txs },
            { data: laptopsData },
            { data: team },
            { data: notifs },
            { data: settingsData }
        ] = await Promise.all([
            supabase.from('transactions').select('*').eq('user_id', uid).order('created_at', { ascending: false }).limit(100),
            supabase.from('active_laptops').select('*').eq('user_id', uid),
            supabase.from('team_members').select('*').eq('referrer_id', uid),
            supabase.from('notifications').select('*').or(`target.eq.${u.username},target.eq.all`).order('sent_at', { ascending: false }).limit(50),
            supabase.from('settings').select('value').eq('key', 'global').maybeSingle()
        ]);

        CURRENT_USER = {
            uid: u.id,
            username: u.username || "User",
            email: u.email || "",
            phone: u.phone || "",
            balance: parseFloat(u.balance) || 0,
            referralBalance: parseFloat(u.referral_balance) || 0,
            totalDeposited: parseFloat(u.total_deposited) || 0,
            activeLaptops: (laptopsData || []).map(l => ({
                name: l.name, price: parseFloat(l.price),
                duration: `${l.duration_days} Days`, purchasedAt: l.purchased_at, status: l.status
            })),
            transactions: (txs || []).map(t => ({
                id: t.id, type: t.type, amount: parseFloat(t.amount), status: t.status,
                date: t.created_at, phone: t.phone, network: t.network, product: t.product,
                note: t.note, fee: t.fee ? parseFloat(t.fee) : null,
                netAmount: t.net_amount ? parseFloat(t.net_amount) : null,
                failReason: t.fail_reason
            })),
            teamMembers: (team || []).map(m => ({
                name: m.name, level: m.level, earned: parseFloat(m.earned), joined: m.joined
            })),
            createdAt: u.created_at,
            lastEarningPaid: u.last_earning_paid
        };

        if (settingsData?.value) {
            SETTINGS = { ...DEFAULT_SETTINGS, ...settingsData.value };
        }

        CURRENT_NOTIFICATIONS = (notifs || []).map(n => ({
            id: n.id, title: n.title, message: n.message, type: n.type, sentAt: n.sent_at
        }));

        USER_READY = true;
        refreshVisibleBalance();
        updateNotificationBadge();

        if (document.getElementById("userFullName")) renderAccountPage();
        if (document.getElementById("teamListContainer") && typeof window.renderTeam === 'function') {
            window.renderTeam();
        }
        if (RECORDS) renderRecords();
        hideSkeletonsAndRevealUI();
        return true;
    } catch (error) {
        console.error("Load data error:", error);
        return false;
    }
}

async function claimEarnings() {
    if (!currentSession) return;
    try {
        const { data, error } = await supabase.functions.invoke('api/earnings', { body: {} });
        if (error) throw error;
        if (data?.credited > 0) {
            await loadAllData();
        }
    } catch (e) { console.warn('Claim earnings:', e.message); }
}

function startPolling() {
    if (POLL_INTERVAL) clearInterval(POLL_INTERVAL);
    POLL_INTERVAL = setInterval(() => {
        if (currentSession) loadAllData();
    }, 15000);
}

function stopPolling() {
    if (POLL_INTERVAL) { clearInterval(POLL_INTERVAL); POLL_INTERVAL = null; }
}

function refreshVisibleBalance() {
    const main = CURRENT_USER.balance || 0;
    document.querySelectorAll("#walletBalance, .dynamic-balance").forEach(el => {
        el.innerText = `UGX ${formatCurrency(main)}`;
    });
    const refEl = document.getElementById("referralBalance");
    if (refEl) refEl.innerText = `UGX ${formatCurrency(CURRENT_USER.referralBalance || 0)}`;
}

// =================================================================
// TOASTS
// =================================================================
window.showToast = function(message, type = "info") {
    let box = document.getElementById("toastBox");
    if (!box) {
        box = document.createElement("div");
        box.id = "toastBox";
        box.className = "fixed top-4 inset-x-0 z-[1100] flex flex-col items-center gap-2 pointer-events-none px-4";
        document.body.appendChild(box);
    }
    const colors = { success: "bg-emerald-500", error: "bg-rose-500", warning: "bg-amber-500", info: "bg-sky-500" };
    const el = document.createElement("div");
    el.className = "mc-fade pointer-events-auto max-w-sm w-full bg-gray-900 text-white text-xs font-semibold rounded-2xl shadow-2xl px-4 py-3 flex items-center gap-3 transition-all duration-300";
    el.innerHTML = `<span class="w-2.5 h-2.5 rounded-full ${colors[type] || colors.info} flex-shrink-0"></span><span class="flex-1">${message}</span>`;
    box.appendChild(el);
    setTimeout(() => {
        el.style.opacity = "0";
        el.style.transform = "translateY(-8px)";
        setTimeout(() => el.remove(), 300);
    }, 3200);
};

// =================================================================
// NOTIFICATIONS SYSTEM
// =================================================================
function getSeenNotifIds() {
    try { return JSON.parse(localStorage.getItem("seenNotifs") || "[]"); }
    catch { return []; }
}

function updateNotificationBadge() {
    const seen = getSeenNotifIds();
    const unread = CURRENT_NOTIFICATIONS.filter(n => !seen.includes(n.id)).length;
    const badge = document.getElementById("notifBadge");
    if (!badge) return;
    if (unread > 0) {
        badge.classList.remove("hidden");
        badge.classList.add("flex");
        badge.innerText = unread > 9 ? "9+" : unread;
    } else {
        badge.classList.add("hidden");
        badge.classList.remove("flex");
    }
}

window.openNotifications = function() {
    const seen = getSeenNotifIds();
    let html = "";

    if (CURRENT_NOTIFICATIONS.length === 0) {
        html = emptyState("No notifications yet", "Updates from Milecapita will appear here.");
    } else {
        CURRENT_NOTIFICATIONS.forEach(n => {
            const isNew = !seen.includes(n.id);
            const typeColors = { info: "border-sky-200 bg-sky-50", success: "border-emerald-200 bg-emerald-50", warning: "border-rose-200 bg-rose-50" };
            const typeDots = { info: "bg-sky-500", success: "bg-emerald-500", warning: "bg-rose-500" };
            const colorClass = typeColors[n.type] || "border-gray-200 bg-gray-50";
            const dotClass = typeDots[n.type] || "bg-gray-400";
            html += `
                <div class="rounded-2xl border ${colorClass} p-3 mb-2 ${isNew ? 'ring-2 ring-tomato/30' : ''}">
                    <div class="flex items-start gap-2">
                        <div class="w-2 h-2 rounded-full ${dotClass} mt-1.5 flex-shrink-0"></div>
                        <div class="flex-1 min-w-0">
                            <div class="flex justify-between items-start gap-2">
                                <p class="text-xs font-bold text-gray-800">${n.title || "Notification"}</p>
                                ${isNew ? `<span class="text-[8px] font-bold text-white bg-tomato px-1.5 py-0.5 rounded-full flex-shrink-0">NEW</span>` : ''}
                            </div>
                            <p class="text-[11px] text-gray-600 mt-1 leading-relaxed">${n.message || ""}</p>
                            <p class="text-[9px] text-gray-400 mt-1.5">${formatTxDate(n.sentAt)}</p>
                        </div>
                    </div>
                </div>
            `;
        });
    }

    window.openModal("Notifications", `<div class="max-h-[60vh] overflow-y-auto no-scrollbar">${html}</div>`);
    localStorage.setItem("seenNotifs", JSON.stringify(CURRENT_NOTIFICATIONS.map(n => n.id)));
    updateNotificationBadge();
};

// =================================================================
// MODAL SYSTEM (bottom sheet, swipe down to close)
// =================================================================
const modalHTML = `
    <div id="actionModal" class="fixed inset-0 z-[999] hidden">
        <div id="modalBackdrop" class="absolute inset-0 bg-black/70 backdrop-blur-sm opacity-0 transition-opacity duration-300"></div>
        <div class="absolute inset-x-0 bottom-0 flex justify-center pointer-events-none">
            <div id="modalContainer" class="pointer-events-auto w-full max-w-md bg-white rounded-t-[2rem] shadow-2xl translate-y-full transition-transform duration-300 ease-out max-h-[92vh] flex flex-col">
                <div id="modalDrag" class="flex-shrink-0 touch-none">
                    <div class="pt-3 pb-1 flex justify-center"><div class="w-11 h-1.5 rounded-full bg-gray-200"></div></div>
                    <div id="modalHeaderRow" class="flex justify-between items-center px-6 pt-2 pb-3">
                        <h3 id="modalTitle" class="text-xl font-bold text-gray-800 tracking-tight"></h3>
                        <button id="closeModal" class="w-8 h-8 flex items-center justify-center rounded-full bg-gray-100 text-gray-500 hover:text-gray-800 hover:bg-gray-200 transition-colors text-lg leading-none">&times;</button>
                    </div>
                </div>
                <div id="modalBody" class="px-6 pb-8 pt-1 overflow-y-auto no-scrollbar text-sm text-gray-600"></div>
            </div>
        </div>
    </div>
`;

function initModalSystem() {
    if (document.getElementById("actionModal")) return;
    document.body.insertAdjacentHTML("beforeend", modalHTML);

    const modal = document.getElementById("actionModal");
    const backdrop = document.getElementById("modalBackdrop");
    const container = document.getElementById("modalContainer");
    const closeBtn = document.getElementById("closeModal");
    const drag = document.getElementById("modalDrag");

    window.openModal = function(title, content, opts = {}) {
        if (MODAL_TIMER) { clearTimeout(MODAL_TIMER); MODAL_TIMER = null; }
        document.getElementById("modalTitle").innerText = title || "";
        document.getElementById("modalHeaderRow").classList.toggle("hidden", !!opts.hideHeader);
        const body = document.getElementById("modalBody");
        body.innerHTML = content;
        body.scrollTop = 0;
        MODAL_STATE = { key: opts.key || null, onClose: opts.onClose || null };
        modal.classList.remove("hidden");
        document.body.style.overflow = "hidden";
        container.style.transform = "";
        requestAnimationFrame(() => requestAnimationFrame(() => {
            backdrop.classList.remove("opacity-0");
            container.classList.remove("translate-y-full");
        }));
    };

    window.closeModal = function() {
        if (modal.classList.contains("hidden")) return;
        backdrop.classList.add("opacity-0");
        container.style.transform = "";
        container.classList.add("translate-y-full");
        const cb = MODAL_STATE.onClose;
        MODAL_STATE = { key: null, onClose: null };
        MODAL_TIMER = setTimeout(() => {
            modal.classList.add("hidden");
            document.body.style.overflow = "";
            MODAL_TIMER = null;
        }, 300);
        if (typeof cb === "function") cb();
    };

    closeBtn.addEventListener("click", window.closeModal);
    backdrop.addEventListener("click", window.closeModal);

    let startY = null, dy = 0;
    drag.addEventListener("touchstart", (e) => {
        startY = e.touches[0].clientY;
        container.style.transition = "none";
    }, { passive: true });
    drag.addEventListener("touchmove", (e) => {
        if (startY === null) return;
        dy = Math.max(0, e.touches[0].clientY - startY);
        container.style.transform = `translateY(${dy}px)`;
    }, { passive: true });
    drag.addEventListener("touchend", () => {
        container.style.transition = "";
        if (dy > 110) window.closeModal();
        else container.style.transform = "";
        startY = null; dy = 0;
    });

    document.addEventListener("keydown", (e) => {
        if (e.key !== "Escape") return;
        if (!modal.classList.contains("hidden")) window.closeModal();
        else if (RECORDS) window.closeRecords();
    });
}

// Result pop-up used for success / error / warning / info
window.showResultModal = function({ kind = "info", title = "", message = "", rows = [], buttonText = "Done", onDone = null, key = null }) {
    const styles = {
        success: { bg: "bg-emerald-100", fg: "text-emerald-500", path: "M5 13l4 4L19 7", w: 3 },
        error:   { bg: "bg-rose-100",    fg: "text-rose-500",    path: "M6 18L18 6M6 6l12 12", w: 3 },
        warning: { bg: "bg-amber-100",   fg: "text-amber-500",   path: "M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z", w: 2 },
        info:    { bg: "bg-sky-100",     fg: "text-sky-500",     path: "M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z", w: 2 }
    };
    const st = styles[kind] || styles.info;
    const rowsHTML = rows.length ? `
        <div class="bg-gray-50 rounded-2xl p-4 w-full space-y-3 border border-gray-100 mt-2 text-left">
            ${rows.map(([k, v]) => `
                <div class="flex justify-between items-center gap-3">
                    <span class="text-xs text-gray-400 font-medium">${k}</span>
                    <span class="font-bold text-gray-800 text-xs text-right break-all">${v}</span>
                </div>`).join("")}
        </div>` : "";

    window.openModal("", `
        <div class="flex flex-col items-center text-center space-y-3 pt-2">
            <div class="w-20 h-20 ${st.bg} rounded-full flex items-center justify-center shadow-inner mc-fade">
                <svg class="w-10 h-10 ${st.fg}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="${st.w}" d="${st.path}"></path></svg>
            </div>
            <h3 class="text-xl font-extrabold text-gray-800">${title}</h3>
            <p class="text-sm text-gray-500 leading-relaxed px-2">${message}</p>
            ${rowsHTML}
            <button id="resultDoneBtn" class="w-full bg-gradient-to-r from-[#FF6347] to-[#FF8C6B] text-white font-bold py-4 rounded-2xl text-sm mt-3 shadow-lg shadow-tomato/30 active:scale-95 transition-transform">${buttonText}</button>
        </div>
    `, { hideHeader: true, key });

    document.getElementById("resultDoneBtn").addEventListener("click", () => {
        window.closeModal();
        if (typeof onDone === "function") onDone();
    });
};

window.showAlertModal = function(title, message) {
    window.showResultModal({ kind: "error", title: title || "Alert", message: message || "", buttonText: "OK" });
};

window.showLoadingModal = function(title = "Please Wait", message = "Loading your account...") {
    window.openModal("", `
        <div class="flex flex-col items-center justify-center py-8 space-y-5">
            <div class="relative flex items-center justify-center">
                <div class="w-16 h-16 border-4 border-gray-100 rounded-full"></div>
                <div class="absolute w-16 h-16 border-4 border-tomato border-t-transparent rounded-full animate-spin"></div>
            </div>
            <div class="text-center space-y-1">
                <h3 class="text-lg font-bold text-gray-800">${title}</h3>
                <p class="text-xs text-gray-500">${message}</p>
            </div>
        </div>
    `, { hideHeader: true });
};

function showSuccessModal(title, message, amount, txId) {
    window.showResultModal({
        kind: "success",
        title: title || "Success",
        message: message || "",
        rows: [["Amount", `UGX ${formatCurrency(amount)}`], ["Transaction ID", txId || "\u2014"]],
        onDone: () => loadAllData()
    });
}

// =================================================================
// RECORDS SCREENS (History and Earnings)
// =================================================================
const ICON_PATHS = {
    deposit:  "M12 4v12m0 0l-4-4m4 4l4-4M5 20h14",
    withdraw: "M12 16V4m0 0l-4 4m4-4l4 4M5 20h14",
    purchase: "M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z",
    income:   "M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
    team:     "M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"
};
const ICON_COLORS = {
    deposit:  "text-emerald-500 bg-emerald-50",
    withdraw: "text-rose-500 bg-rose-50",
    purchase: "text-sky-500 bg-sky-50",
    income:   "text-amber-500 bg-amber-50",
    team:     "text-purple-500 bg-purple-50"
};

function iconBox(kind) {
    return `
        <div class="w-[68px] flex-shrink-0 rounded-xl bg-white flex items-center justify-center">
            <div class="w-11 h-11 rounded-2xl ${ICON_COLORS[kind] || ICON_COLORS.income} flex items-center justify-center">
                <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="${ICON_PATHS[kind] || ICON_PATHS.income}"></path></svg>
            </div>
        </div>`;
}

function recordCard({ kind, title, amountText, amountClass = "text-gray-900", date, status = "success", statusText, extra = "" }) {
    const sc = { success: "text-emerald-600", pending: "text-amber-500", failed: "text-rose-500" }[status] || "text-gray-500";
    return `
        <div class="mc-fade rounded-2xl p-1.5 bg-gradient-to-br from-[#FF6347] to-[#FF8C6B] shadow-md">
            <div class="flex gap-1.5">
                ${iconBox(kind)}
                <div class="flex-1 min-w-0 rounded-xl bg-white p-3">
                    <div class="flex justify-between items-start gap-2">
                        <span class="font-bold text-sm text-tomato truncate">${title}</span>
                        <span class="font-extrabold text-sm ${amountClass} whitespace-nowrap">${amountText}</span>
                    </div>
                    ${extra}
                    <div class="flex justify-between items-end mt-4 gap-2">
                        <span class="text-[11px] text-gray-400">${date}</span>
                        <span class="font-bold text-xs ${sc}">${statusText}</span>
                    </div>
                </div>
            </div>
        </div>`;
}

function emptyState(title, text, buttonHTML = "") {
    return `
        <div class="bg-white rounded-3xl p-8 text-center border border-gray-100 shadow-sm">
            <div class="w-16 h-16 mx-auto rounded-full bg-gray-100 flex items-center justify-center mb-3">
                <svg class="w-8 h-8 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
            </div>
            <h4 class="font-bold text-gray-800 text-sm">${title}</h4>
            <p class="text-xs text-gray-400 mt-1 leading-relaxed">${text}</p>
            ${buttonHTML}
        </div>`;
}

function ensureRecordsScreen() {
    if (document.getElementById("recordsScreen")) return;
    document.body.insertAdjacentHTML("beforeend", `
        <div id="recordsScreen" class="fixed inset-0 z-[998] hidden justify-center bg-black/60">
            <div id="recordsPanel" class="w-full max-w-md h-full flex flex-col bg-[#F4F5FA] translate-x-full transition-transform duration-300 ease-out">
                <div class="flex-shrink-0 bg-gradient-to-r from-[#FF6347] to-[#FF8C6B] text-white px-4 py-4 flex items-center shadow-md">
                    <button id="recordsBack" class="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center active:scale-90 transition-transform">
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
        </div>
    `);
    document.getElementById("recordsBack").addEventListener("click", () => window.closeRecords());
    document.getElementById("recordsScreen").addEventListener("click", (e) => {
        if (e.target.id === "recordsScreen") window.closeRecords();
    });
    document.getElementById("recordsTabs").addEventListener("click", (e) => {
        const btn = e.target.closest("[data-rtab]");
        if (!btn || !RECORDS) return;
        RECORDS.tab = btn.getAttribute("data-rtab");
        renderRecords();
    });
}

function renderRecords() {
    if (!RECORDS) return;
    const { cfg, tab } = RECORDS;
    document.getElementById("recordsTitle").innerText = cfg.title;
    document.getElementById("recordsSummary").innerHTML = cfg.summary ? cfg.summary() : "";
    document.getElementById("recordsTabs").innerHTML = `
        <div class="grid gap-2" style="grid-template-columns: repeat(${cfg.tabs.length}, minmax(0, 1fr));">
            ${cfg.tabs.map(t => `
                <button data-rtab="${t.key}" class="py-3 rounded-xl text-[12px] font-bold transition-all active:scale-95 ${t.key === tab ? 'bg-tomato text-white shadow-md' : 'bg-white text-tomato border border-gray-100'}">${t.label}</button>
            `).join("")}
        </div>`;
    document.getElementById("recordsList").innerHTML = cfg.render(tab);
}

window.openRecords = function(cfg) {
    ensureRecordsScreen();
    RECORDS = { cfg, tab: cfg.tabs[0].key };
    renderRecords();
    const screen = document.getElementById("recordsScreen");
    const panel = document.getElementById("recordsPanel");
    document.getElementById("recordsBody").scrollTop = 0;
    screen.classList.remove("hidden");
    screen.classList.add("flex");
    requestAnimationFrame(() => requestAnimationFrame(() => panel.classList.remove("translate-x-full")));
};

window.closeRecords = function() {
    const screen = document.getElementById("recordsScreen");
    if (!screen) return;
    const panel = document.getElementById("recordsPanel");
    panel.classList.add("translate-x-full");
    RECORDS = null;
    setTimeout(() => {
        screen.classList.add("hidden");
        screen.classList.remove("flex");
    }, 300);
};

// ---------- HISTORY ----------
function transactionCards(list) {
    if (!list.length) {
        return emptyState("No records yet", "Your transactions will show up here as soon as you make one.");
    }
    return list.map(tx => {
        const isDeposit = tx.type === "Deposit";
        const isWithdraw = tx.type === "Withdrawal";
        const isPurchase = tx.type === "Purchase";
        const debit = isWithdraw || isPurchase;
        const kind = isDeposit ? "deposit" : isWithdraw ? "withdraw" : isPurchase ? "purchase" : "income";
        const title = isWithdraw ? "Withdraw" : (isPurchase && tx.product) ? `Purchase &bull; ${tx.product}` : (tx.type || "Income");
        const st = normStatus(tx.status);
        return recordCard({
            kind,
            title,
            amountText: `${debit ? "-" : "+"}UGX ${formatCurrency(tx.amount)}`,
            amountClass: debit ? "text-gray-900" : "text-emerald-600",
            date: formatDateTime(tx.date),
            status: st,
            statusText: STATUS_LABEL[st]
        });
    }).join("");
}

window.handleHistory = function() {
    window.openRecords({
        title: "Transaction Records",
        tabs: [
            { key: "all", label: "All" },
            { key: "deposit", label: "Deposit" },
            { key: "withdraw", label: "Withdraw" },
            { key: "purchase", label: "Purchase" }
        ],
        render: (tab) => {
            const all = CURRENT_USER.transactions || [];
            const list = all.filter(t => {
                if (tab === "deposit") return t.type === "Deposit";
                if (tab === "withdraw") return t.type === "Withdrawal";
                if (tab === "purchase") return t.type === "Purchase";
                return true;
            });
            return transactionCards(list);
        }
    });
};

// ---------- EARNINGS ----------
function dailyIncome() {
    let daily = 0;
    (CURRENT_USER.activeLaptops || []).forEach(l => { daily += (parseFloat(l.price) || 0) * DAILY_RETURN_RATE(); });
    return daily;
}

function incomeTransactions() {
    return (CURRENT_USER.transactions || []).filter(t => !["Deposit", "Withdrawal", "Purchase"].includes(t.type));
}

window.handleEarnings = function() {
    window.openRecords({
        title: "Earnings",
        summary: () => {
            const totalIncome = incomeTransactions().reduce((s, t) => s + (t.amount || 0), 0);
            return `
            <div class="px-4 pt-4">
                <div class="bg-gray-900 rounded-3xl p-5 shadow-xl relative overflow-hidden">
                    <div class="absolute -top-10 -right-10 w-32 h-32 bg-[#FF6347]/25 rounded-full"></div>
                    <p class="text-[10px] font-bold text-white/60 uppercase tracking-wider">Daily Return</p>
                    <p class="text-3xl font-extrabold text-white mt-1">UGX ${formatCurrency(dailyIncome())}</p>
                    <p class="text-[10px] text-white/50 mt-1">${(DAILY_RETURN_RATE() * 100)}% of your active laptops every day</p>
                    <div class="grid grid-cols-3 gap-2 mt-4">
                        <div class="bg-white/10 rounded-2xl p-3 text-center">
                            <p class="text-[9px] text-white/60 font-bold uppercase">Laptops</p>
                            <p class="text-sm font-extrabold text-white mt-1">${(CURRENT_USER.activeLaptops || []).length}</p>
                        </div>
                        <div class="bg-white/10 rounded-2xl p-3 text-center">
                            <p class="text-[9px] text-white/60 font-bold uppercase">Referral</p>
                            <p class="text-sm font-extrabold text-white mt-1">${formatCurrency(CURRENT_USER.referralBalance || 0)}</p>
                        </div>
                        <div class="bg-white/10 rounded-2xl p-3 text-center">
                            <p class="text-[9px] text-white/60 font-bold uppercase">Total Income</p>
                            <p class="text-sm font-extrabold text-white mt-1">${formatCurrency(totalIncome)}</p>
                        </div>
                    </div>
                </div>
            </div>`;
        },
        tabs: [
            { key: "income", label: "Income details" },
            { key: "laptops", label: "My laptops" },
            { key: "team", label: "Team income" }
        ],
        render: (tab) => {
            if (tab === "laptops") {
                const list = CURRENT_USER.activeLaptops || [];
                if (!list.length) {
                    return emptyState("No active laptops", "Buy a laptop to start earning every day.",
                        `<a href="laptops.html" class="inline-block mt-4 bg-tomato text-white text-xs font-bold px-6 py-2.5 rounded-xl">Browse Laptops</a>`);
                }
                return list.map(l => {
                    const total = parseInt(l.duration) || 60;
                    const start = toDate(l.purchasedAt);
                    const elapsed = start && !isNaN(start.getTime()) ? Math.max(0, Math.min(total, Math.floor((Date.now() - start.getTime()) / 86400000))) : 0;
                    const pct = Math.round((elapsed / total) * 100);
                    const daily = (parseFloat(l.price) || 0) * DAILY_RETURN_RATE();
                    const st = normStatus(l.status || "active");
                    const extra = `
                        <div class="mt-3">
                            <div class="flex justify-between text-[10px] text-gray-400 font-semibold mb-1"><span>Day ${elapsed} of ${total}</span><span>${pct}%</span></div>
                            <div class="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden"><div class="h-full bg-gradient-to-r from-[#FF6347] to-[#FF8C6B] rounded-full" style="width:${pct}%"></div></div>
                        </div>`;
                    return recordCard({
                        kind: "purchase",
                        title: l.name || "Laptop",
                        amountText: `+UGX ${formatCurrency(daily)}/day`,
                        amountClass: "text-emerald-600",
                        date: `Bought ${formatDateTime(l.purchasedAt)}`,
                        status: st === "pending" ? "success" : st,
                        statusText: st === "failed" ? "Stopped" : "Active",
                        extra
                    });
                }).join("");
            }

            if (tab === "team") {
                const members = CURRENT_USER.teamMembers || [];
                if (!members.length) {
                    return emptyState("No team income yet", "Invite friends and earn commission when they invest.",
                        `<button onclick="closeRecords(); handleInvite()" class="mt-4 bg-tomato text-white text-xs font-bold px-6 py-2.5 rounded-xl">Invite Now</button>`);
                }
                return members.map(m => recordCard({
                    kind: "team",
                    title: m.name || "Member",
                    amountText: `+UGX ${formatCurrency((parseFloat(m.earned) || 0) * (m.level === 1 ? LEVEL_1_COMMISSION() : 0))}`,
                    amountClass: "text-emerald-600",
                    date: `Joined ${formatDateTime(m.joined)}`,
                    status: "success",
                    statusText: `Level ${m.level || 1}`
                })).join("");
            }

            const list = incomeTransactions();
            if (!list.length) {
                return emptyState("No income yet", "Your daily returns and bonuses will be listed here.",
                    `<a href="laptops.html" class="inline-block mt-4 bg-tomato text-white text-xs font-bold px-6 py-2.5 rounded-xl">Start Earning</a>`);
            }
            return transactionCards(list);
        }
    });
};

// =================================================================
// DEPOSIT TRACKING (checks every 3 seconds)
// =================================================================
function stopDepositWatch() {
    if (DEPOSIT_WATCH) { clearInterval(DEPOSIT_WATCH); DEPOSIT_WATCH = null; }
}

function depositWaitHTML(amount, ref, timedOut) {
    const step = (state, label) => {
        const dot = state === "done"
            ? `<div class="w-7 h-7 rounded-full bg-emerald-500 flex items-center justify-center flex-shrink-0"><svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path></svg></div>`
            : state === "active"
            ? `<div class="w-7 h-7 rounded-full bg-tomato flex items-center justify-center flex-shrink-0 mc-pulse"><div class="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></div></div>`
            : `<div class="w-7 h-7 rounded-full bg-gray-200 flex-shrink-0"></div>`;
        const text = state === "idle" ? "text-gray-400" : "text-gray-800";
        return `<div class="flex items-center gap-3">${dot}<span class="text-xs font-bold ${text}">${label}</span></div>`;
    };
    return `
        <div class="space-y-4 pt-1">
            <div class="text-center">
                <p class="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Deposit</p>
                <p class="text-3xl font-extrabold text-gray-800 mt-1">UGX ${formatCurrency(amount)}</p>
            </div>
            <div class="bg-gray-50 rounded-2xl p-4 border border-gray-100 space-y-3">
                ${step("done", "PIN prompt sent to your phone")}
                ${step(timedOut ? "idle" : "active", "Approve the payment with your PIN")}
                ${step("idle", "Balance credited automatically")}
            </div>
            <p class="text-[11px] text-gray-400 text-center leading-relaxed px-2">
                ${timedOut
                    ? "Still waiting for confirmation. If you already approved, your balance will update as soon as the payment is confirmed."
                    : "Keep this open, it updates on its own. You can also close it, we will notify you when the money arrives."}
            </p>
            <div class="flex items-center justify-between bg-gray-50 rounded-xl px-4 py-3 border border-gray-100">
                <span class="text-[11px] text-gray-400 font-medium">Reference</span>
                <span class="text-[11px] font-mono font-bold text-gray-700">${ref}</span>
            </div>
            <div class="flex gap-3">
                ${timedOut ? `<button id="depositRetryBtn" class="flex-1 bg-gray-900 text-white font-bold py-3.5 rounded-2xl text-sm">Check again</button>` : ""}
                <button onclick="closeModal()" class="flex-1 bg-gray-100 text-gray-700 font-bold py-3.5 rounded-2xl text-sm">${timedOut ? "Close" : "Hide"}</button>
            </div>
        </div>`;
}

function watchDeposit(reference, amount) {
    stopDepositWatch();
    const started = Date.now();
    window.openModal("Waiting for payment", depositWaitHTML(amount, reference, false), { key: "deposit-wait" });

    DEPOSIT_WATCH = setInterval(async () => {
        try {
            const { data } = await supabase.from("transactions").select("status, fail_reason").eq("id", reference).maybeSingle();
            const st = String(data?.status || "").toLowerCase();

            if (st === "completed") {
                stopDepositWatch();
                await loadAllData();
                const inModal = MODAL_STATE.key === "deposit-wait";
                if (inModal) {
                    window.showResultModal({
                        kind: "success",
                        title: "Deposit Confirmed",
                        message: "Your money has been added to your balance.",
                        rows: [
                            ["Amount", `UGX ${formatCurrency(amount)}`],
                            ["New balance", `UGX ${formatCurrency(CURRENT_USER.balance)}`],
                            ["Reference", reference]
                        ]
                    });
                } else {
                    window.showToast(`Deposit of UGX ${formatCurrency(amount)} confirmed`, "success");
                }
            } else if (st === "failed") {
                stopDepositWatch();
                const reason = data?.fail_reason ? ` (${data.fail_reason})` : "";
                if (MODAL_STATE.key === "deposit-wait") {
                    window.showResultModal({
                        kind: "error",
                        title: "Deposit Not Completed",
                        message: `The payment was cancelled or declined${reason}. No money was taken.`,
                        buttonText: "Try again",
                        onDone: () => setTimeout(() => window.handleDeposit(), 350)
                    });
                } else {
                    window.showToast("Deposit was not completed", "error");
                }
            } else if (Date.now() - started > 180000) {
                stopDepositWatch();
                if (MODAL_STATE.key === "deposit-wait") {
                    document.getElementById("modalBody").innerHTML = depositWaitHTML(amount, reference, true);
                    const retry = document.getElementById("depositRetryBtn");
                    if (retry) retry.addEventListener("click", () => watchDeposit(reference, amount));
                }
            }
        } catch (e) { /* ignore and try again */ }
    }, 3000);
}

// =================================================================
// MAIN INIT
// =================================================================
document.addEventListener("DOMContentLoaded", () => {
    initModalSystem();

    const currentPath = window.location.pathname.split("/").pop() || "dashboard.html";
    document.querySelectorAll("nav a").forEach(item => {
        const href = item.getAttribute("href");
        if (href === currentPath) {
            item.classList.remove("text-gray-400");
            item.classList.add("text-tomato", "font-bold");
        } else {
            item.classList.remove("text-tomato");
            item.classList.add("text-gray-400");
        }
        item.addEventListener("click", () => {
            const icon = item.querySelector("svg");
            if (icon) {
                icon.classList.add("animate-bounce-short");
                setTimeout(() => icon.classList.remove("animate-bounce-short"), 400);
            }
        });
    });

    const isAuthPage = () => !!(document.getElementById("loginBtn") || document.getElementById("signupBtn") || document.getElementById("loginForm"));

    supabase.auth.getSession().then(({ data: { session } }) => {
        currentSession = session;
        if (session) {
            loadAllData().then(loaded => {
                startPolling();
                if (loaded) claimEarnings();
                if (isAuthPage()) window.location.replace("dashboard.html");
            });
        } else {
            if (!isAuthPage()) window.location.replace("index.html");
        }
    });

    supabase.auth.onAuthStateChange(async (event, session) => {
        currentSession = session;
        if (session && !USER_READY) {
            const loaded = await loadAllData();
            startPolling();
            if (loaded) claimEarnings();
            if (isAuthPage()) window.location.replace("dashboard.html");
        } else if (!session) {
            USER_READY = false;
            stopPolling();
            stopDepositWatch();
            if (!isAuthPage()) window.location.replace("index.html");
        }
    });

    // =================================================================
    // DEPOSIT
    // =================================================================
    window.handleDeposit = function() {
        if (!USER_READY || !CURRENT_USER.uid) return showLoadingModal();

        window.openModal("Deposit Funds", `
            <div class="space-y-4">
                <div>
                    <label class="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Amount (Min 15,000 UGX)</label>
                    <div class="relative">
                        <div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                            <span class="text-gray-400 font-bold text-sm">UGX</span>
                        </div>
                        <input type="number" inputmode="numeric" id="depositAmount" placeholder="0" min="15000" class="w-full bg-gray-50 text-gray-800 text-lg font-bold rounded-2xl pl-14 pr-4 py-4 border border-gray-200 focus:outline-none focus:border-tomato">
                    </div>
                    <p id="depositError" class="text-red-500 text-[10px] mt-2 hidden font-medium">Minimum deposit is UGX 15,000.</p>
                </div>
                <div class="grid grid-cols-4 gap-2">
                    <button onclick="document.getElementById('depositAmount').value=15000" class="bg-gray-50 text-gray-600 text-[11px] font-bold py-3 rounded-xl border border-gray-200 active:scale-95">15K</button>
                    <button onclick="document.getElementById('depositAmount').value=20000" class="bg-gray-50 text-gray-600 text-[11px] font-bold py-3 rounded-xl border border-gray-200 active:scale-95">20K</button>
                    <button onclick="document.getElementById('depositAmount').value=50000" class="bg-gray-50 text-gray-600 text-[11px] font-bold py-3 rounded-xl border border-gray-200 active:scale-95">50K</button>
                    <button onclick="document.getElementById('depositAmount').value=100000" class="bg-gray-50 text-gray-600 text-[11px] font-bold py-3 rounded-xl border border-gray-200 active:scale-95">100K</button>
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Mobile Money Number</label>
                    <input type="tel" id="depositPhone" placeholder="07XXXXXXXX" value="${CURRENT_USER.phone || ''}" class="w-full bg-gray-50 rounded-2xl p-4 border border-gray-200 text-sm font-mono focus:outline-none focus:border-tomato">
                    <p class="text-[10px] text-gray-400 mt-1.5">A PIN prompt will be sent to this number. Network charges may apply.</p>
                </div>
                <button id="proceedDepositBtn" class="w-full bg-gradient-to-r from-[#FF6347] to-[#FF8C6B] text-white font-bold py-4 rounded-2xl shadow-lg shadow-tomato/30 text-sm active:scale-95 transition-transform">Send PIN Prompt</button>
            </div>
        `);

        document.getElementById("proceedDepositBtn").addEventListener("click", async function() {
            const amount = parseFloat(document.getElementById("depositAmount").value);
            const phone = document.getElementById("depositPhone").value.trim();
            const errorEl = document.getElementById("depositError");

            if (!amount || amount < 15000) { errorEl.classList.remove("hidden"); return; }
            if (!/^0\d{9}$/.test(phone.replace(/\s/g, ''))) {
                return showAlertModal("Invalid Phone", "Enter mobile money number as 07XXXXXXXX.");
            }
            errorEl.classList.add("hidden");

            const btn = this;
            btn.disabled = true;
            btn.classList.add("opacity-80");
            btn.innerHTML = `${SPINNER_SVG}Sending PIN...`;

            try {
                const { data, error } = await supabase.functions.invoke('api/deposit', {
                    body: { amount, phone }
                });
                if (error) throw error;
                if (!data.success) throw new Error(data.message || 'Deposit failed');

                watchDeposit(data.reference, amount);
            } catch (err) {
                btn.disabled = false;
                btn.classList.remove("opacity-80");
                btn.innerText = "Send PIN Prompt";
                showAlertModal("Deposit Failed", err.message);
            }
        });
    };

    // =================================================================
    // WITHDRAW
    // =================================================================
    window.handleWithdraw = function() {
        if (!USER_READY || !CURRENT_USER.uid) return showLoadingModal();
        const minW = MIN_WITHDRAWAL();

        if ((CURRENT_USER.totalDeposited || 0) <= 0) {
            return window.showResultModal({
                kind: "warning",
                title: "Deposit Required",
                message: "You must make at least one deposit before you can withdraw.",
                buttonText: "Deposit Now",
                onDone: () => setTimeout(() => window.handleDeposit(), 350)
            });
        }

        const availableForWithdrawal = getAvailableForWithdrawal();

        window.openModal("Withdraw Earnings", `
            <div class="space-y-5">
                <div>
                    <label class="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Enter Amount (Min ${formatCurrency(minW)} UGX)</label>
                    <div class="relative">
                        <div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                            <span class="text-gray-400 font-bold text-sm">UGX</span>
                        </div>
                        <input type="number" inputmode="numeric" id="withdrawAmount" placeholder="0" class="w-full bg-gray-50 text-gray-800 text-lg font-bold rounded-2xl pl-14 pr-4 py-4 border border-gray-200 focus:outline-none focus:border-tomato">
                    </div>
                    <p class="text-[10px] text-gray-400 mt-2 font-medium">A standard ${(WITHDRAWAL_FEE_RATE()*100)}% fee applies.</p>
                    <div class="bg-blue-50 border border-blue-100 rounded-2xl p-3 mt-3 space-y-1">
                        <div class="flex justify-between items-center">
                            <span class="text-[10px] text-blue-700 font-bold">Main Balance</span>
                            <span class="text-xs font-bold text-blue-900">UGX ${formatCurrency(CURRENT_USER.balance || 0)}</span>
                        </div>
                        <div class="flex justify-between items-center">
                            <span class="text-[10px] text-blue-700 font-bold">Referral Bonus</span>
                            <span class="text-xs font-bold text-blue-900">UGX ${formatCurrency(CURRENT_USER.referralBalance || 0)}</span>
                        </div>
                        <div class="border-t border-blue-200 pt-1 flex justify-between items-center">
                            <span class="text-[10px] text-blue-700 font-extrabold uppercase">Total Withdrawable</span>
                            <span class="text-sm font-extrabold text-blue-900">UGX ${formatCurrency(availableForWithdrawal)}</span>
                        </div>
                    </div>
                    <div class="grid grid-cols-2 gap-2 mt-3">
                        <button onclick="setWithdrawAmount(${minW})" class="bg-gray-50 text-gray-600 text-[11px] font-bold py-3 rounded-xl border border-gray-200 active:scale-95">UGX ${formatCurrency(minW)}</button>
                        <button onclick="setWithdrawAmount(15000)" class="bg-gray-50 text-gray-600 text-[11px] font-bold py-3 rounded-xl border border-gray-200 active:scale-95">UGX 15,000</button>
                        <button onclick="setWithdrawAmount(50000)" class="bg-gray-50 text-gray-600 text-[11px] font-bold py-3 rounded-xl border border-gray-200 active:scale-95">UGX 50,000</button>
                        <button onclick="setWithdrawAmount(100000)" class="bg-gray-50 text-gray-600 text-[11px] font-bold py-3 rounded-xl border border-gray-200 active:scale-95">UGX 100,000</button>
                    </div>
                </div>
                <button id="proceedWithdrawBtn" class="w-full bg-gradient-to-r from-[#FF6347] to-[#FF8C6B] text-white font-bold py-4 rounded-2xl shadow-lg shadow-tomato/30 text-sm active:scale-95 transition-transform">Proceed to Withdraw</button>
            </div>
        `);

        document.getElementById("proceedWithdrawBtn").addEventListener("click", () => {
            const amount = parseFloat(document.getElementById("withdrawAmount").value);
            if (!amount || amount < minW) return showAlertModal("Minimum Withdrawal", `Minimum is UGX ${formatCurrency(minW)}.`);
            const available = getAvailableForWithdrawal();
            if (amount > available) return showAlertModal("Insufficient Balance", `You have UGX ${formatCurrency(available)} available to withdraw.`);
            showWithdrawDetails(amount);
        });
    };

    window.setWithdrawAmount = function(amount) {
        document.getElementById("withdrawAmount").value = amount;
    };

    function showWithdrawDetails(amount) {
        const fee = amount * WITHDRAWAL_FEE_RATE();
        const receive = amount - fee;
        let selectedNetwork = null;

        window.openModal("Withdrawal Details", `
            <div class="space-y-5">
                <div class="bg-gray-50 rounded-2xl p-5 border border-gray-200">
                    <div class="flex justify-between mb-2"><span class="text-xs text-gray-500">Amount</span><span class="font-bold">UGX ${formatCurrency(amount)}</span></div>
                    <div class="flex justify-between mb-2"><span class="text-xs text-gray-500">Fee (${(WITHDRAWAL_FEE_RATE()*100)}%)</span><span class="font-bold text-red-500">- UGX ${formatCurrency(fee)}</span></div>
                    <div class="border-t pt-2 flex justify-between"><span class="text-xs font-bold uppercase">You Receive</span><span class="font-extrabold text-emerald-600 text-lg">UGX ${formatCurrency(receive)}</span></div>
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-500 uppercase mb-3">Select Network</label>
                    <div class="grid grid-cols-2 gap-3">
                        <button onclick="selectNet('MTN')" id="net-MTN" class="net-btn bg-gray-50 border-2 border-gray-200 rounded-2xl p-4 flex flex-col items-center gap-2 active:scale-95 transition-transform">
                            <span class="bg-yellow-400 text-yellow-900 text-[12px] font-extrabold px-3 py-1 rounded">MTN</span>
                            <span class="text-[10px] text-gray-500">Mobile Money</span>
                        </button>
                        <button onclick="selectNet('Airtel')" id="net-Airtel" class="net-btn bg-gray-50 border-2 border-gray-200 rounded-2xl p-4 flex flex-col items-center gap-2 active:scale-95 transition-transform">
                            <span class="bg-red-500 text-white text-[12px] font-extrabold px-3 py-1 rounded">Airtel</span>
                            <span class="text-[10px] text-gray-500">Mobile Money</span>
                        </button>
                    </div>
                </div>
                <div>
                    <label class="block text-xs font-bold text-gray-500 uppercase mb-2">Receiving Number</label>
                    <input type="tel" id="wPhone" placeholder="e.g. 0765 050 916" value="${CURRENT_USER.phone || ''}" class="w-full bg-gray-50 rounded-2xl p-4 border border-gray-200 text-sm font-mono focus:outline-none focus:border-tomato" />
                </div>
                <button id="confirmWBtn" class="w-full bg-gradient-to-r from-[#FF6347] to-[#FF8C6B] text-white font-bold py-4 rounded-2xl shadow-lg text-sm opacity-50 cursor-not-allowed" disabled>Confirm Withdrawal</button>
            </div>
        `);

        window.selectNet = function(n) {
            selectedNetwork = n;
            document.querySelectorAll('.net-btn').forEach(b => {
                b.classList.remove('border-yellow-400', 'border-red-500', 'bg-yellow-50', 'bg-red-50');
                b.classList.add('border-gray-200', 'bg-gray-50');
            });
            const btn = document.getElementById(`net-${n}`);
            btn.classList.remove('border-gray-200', 'bg-gray-50');
            btn.classList.add(n === 'MTN' ? 'border-yellow-400' : 'border-red-500');
            btn.classList.add(n === 'MTN' ? 'bg-yellow-50' : 'bg-red-50');
            checkForm();
        };

        function checkForm() {
            const p = document.getElementById('wPhone').value.trim();
            const btn = document.getElementById('confirmWBtn');
            if (selectedNetwork && p.length > 9) {
                btn.disabled = false;
                btn.classList.remove('opacity-50', 'cursor-not-allowed');
            } else {
                btn.disabled = true;
                btn.classList.add('opacity-50', 'cursor-not-allowed');
            }
        }
        document.getElementById('wPhone').addEventListener('input', checkForm);
        checkForm();

        document.getElementById('confirmWBtn').addEventListener('click', async function() {
            const phone = document.getElementById('wPhone').value.trim();
            if (!selectedNetwork || phone.length < 10) return;

            this.disabled = true;
            this.innerHTML = `${SPINNER_SVG}Submitting...`;

            try {
                const { data, error } = await supabase.functions.invoke('api/withdraw', {
                    body: { amount, phone, network: selectedNetwork }
                });
                if (error) throw error;
                if (!data.success) throw new Error(data.message || 'Withdrawal failed');

                window.showResultModal({
                    kind: "success",
                    title: "Withdrawal Submitted",
                    message: `You'll receive UGX ${formatCurrency(receive)} on ${selectedNetwork}.`,
                    rows: [
                        ["Amount", `UGX ${formatCurrency(amount)}`],
                        ["Fee", `UGX ${formatCurrency(fee)}`],
                        ["You receive", `UGX ${formatCurrency(receive)}`],
                        ["Reference", data.reference || "\u2014"]
                    ],
                    onDone: () => loadAllData()
                });
                loadAllData();
            } catch (err) {
                this.disabled = false;
                this.innerText = "Confirm Withdrawal";
                showAlertModal("Withdrawal Failed", err.message);
            }
        });
    }

    // =================================================================
    // SUPPORT / INVITE / VIP
    // =================================================================
    window.handleSupport = function() {
        window.openModal("Customer Support", `
            <div class="space-y-4 text-center">
                <p class="text-xs text-gray-500">Need help? Connect with our team.</p>
                <button onclick="window.open('https://wa.me/256765050916', '_blank')" class="w-full bg-emerald-600 text-white font-bold py-4 rounded-2xl text-sm active:scale-95 transition-transform">Message Frank pro on WhatsApp</button>
            </div>
        `);
    };

    window.handleInvite = function() {
        const base = new URL("index.html", window.location.href).href;
        const refLink = base + "?ref=" + encodeURIComponent(CURRENT_USER.username || "user");
        let copied = false;
        try { navigator.clipboard.writeText(refLink); copied = true; } catch (e) { copied = false; }
        window.openModal("Invite Friends", `
            <div class="space-y-4 text-center">
                <p class="text-xs text-gray-500">Earn ${(LEVEL_1_COMMISSION()*100)}% Level 1 commission!</p>
                <div class="bg-gray-50 p-4 rounded-2xl text-sm text-tomato font-mono break-all border border-gray-200">${refLink}</div>
                <p class="text-[10px] text-emerald-600 font-bold">${copied ? "Link copied!" : "Tap and hold the link to copy"}</p>
                <button onclick="window.open('https://wa.me/?text=' + encodeURIComponent('Join me on Milecapita: ${refLink}'), '_blank')" class="w-full bg-emerald-600 text-white font-bold py-3.5 rounded-2xl text-sm active:scale-95 transition-transform">Share on WhatsApp</button>
            </div>
        `);
    };

    window.handleVIP = function() {
        window.openModal("VIP Status", `
            <div class="space-y-4 text-center py-4">
                <h3 class="text-xl font-bold text-gray-800">VIP Program</h3>
                <p class="text-sm font-bold text-tomato bg-orange-50 inline-block px-4 py-1.5 rounded-full">Coming Soon</p>
            </div>
        `);
    };

    // =================================================================
    // LAPTOP STORE
    // =================================================================
    const gridContainer = document.getElementById("laptopGrid");
    if (gridContainer) {
        window.renderLaptops = function(seriesFilter) {
            gridContainer.innerHTML = "";
            laptops.filter(l => l.series === seriesFilter).forEach((laptop, index) => {
                const formattedPrice = formatCurrency(laptop.price);
                const dailyReturn = laptop.price * DAILY_RETURN_RATE();
                const formattedDaily = formatCurrency(dailyReturn);
                const durationDays = parseInt(laptop.duration.split(' ')[0]);
                const totalReturn = dailyReturn * durationDays;
                const netProfit = totalReturn - laptop.price;
                const roiPercent = Math.round((netProfit / laptop.price) * 100);

                let badgeHTML = '', badgeStyle = '';
                if (index === 0) { badgeStyle = 'from-[#FF6347] to-[#FF8C6B]'; badgeHTML = `HOT`; }
                else if (index === 1) { badgeStyle = 'from-purple-500 to-purple-400'; badgeHTML = `POPULAR`; }
                else if (index === 2) { badgeStyle = 'from-emerald-500 to-emerald-400'; badgeHTML = `BEST`; }

                gridContainer.insertAdjacentHTML("beforeend", `
                    <div class="bg-white rounded-[2rem] shadow-[0_8px_30px_rgb(0,0,0,0.06)] border border-gray-100 overflow-hidden relative flex flex-col mb-4 transform transition-transform hover:scale-[1.01]">
                        <div class="w-full h-52 bg-slate-50 relative overflow-hidden">
                            <img src="${laptop.image}" class="w-full h-full object-cover">
                            <div class="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent"></div>
                            <div class="absolute top-4 right-4 bg-white/95 backdrop-blur-sm border border-emerald-100 text-emerald-600 text-[10px] font-extrabold px-3 py-1.5 rounded-full shadow-sm z-20">
                                +${roiPercent}% ROI
                            </div>
                            <div class="absolute bottom-4 left-4 flex items-center gap-2 z-20">
                                <span class="bg-white/90 backdrop-blur-sm text-gray-800 text-[10px] font-extrabold px-3 py-1 rounded-full shadow-sm">
                                    ${laptop.series} Series
                                </span>
                                ${badgeHTML ? `<span class="bg-gradient-to-r ${badgeStyle} text-white text-[9px] font-extrabold px-2.5 py-1 rounded-full shadow-sm">${badgeHTML}</span>` : ''}
                            </div>
                        </div>
                        <div class="p-5">
                            <div class="grid grid-cols-2 gap-3 mb-5">
                                <div class="bg-[#e6f4ea] rounded-2xl p-3 text-center border border-emerald-100/50">
                                    <p class="text-[9px] text-emerald-700 font-extrabold uppercase tracking-wider mb-1">Price</p>
                                    <p class="text-[13px] font-extrabold text-gray-800">UGX ${formattedPrice}</p>
                                </div>
                                <div class="bg-[#e6f4ea] rounded-2xl p-3 text-center border border-emerald-100/50">
                                    <p class="text-[9px] text-emerald-700 font-extrabold uppercase tracking-wider mb-1">Days</p>
                                    <p class="text-[13px] font-extrabold text-gray-800">${durationDays}</p>
                                </div>
                                <div class="bg-[#e6f4ea] rounded-2xl p-3 text-center border border-emerald-100/50">
                                    <p class="text-[9px] text-emerald-700 font-extrabold uppercase tracking-wider mb-1">Daily</p>
                                    <p class="text-[13px] font-extrabold text-gray-800">UGX ${formattedDaily}</p>
                                </div>
                                <div class="bg-[#fce8e6] rounded-2xl p-3 text-center border border-orange-100/50">
                                    <p class="text-[9px] text-orange-600 font-extrabold uppercase tracking-wider mb-1">Total</p>
                                    <p class="text-[13px] font-extrabold text-gray-800">UGX ${formatCurrency(totalReturn)}</p>
                                </div>
                            </div>
                            <button onclick="handlePurchase('${laptop.series} Series', ${laptop.price}, ${durationDays})" class="w-full bg-gradient-to-r from-[#FF416C] to-[#FF4B2B] text-white text-sm font-extrabold py-4 rounded-2xl shadow-lg shadow-red-500/20 transform active:scale-95 transition-transform">
                                Buy Now
                            </button>
                        </div>
                    </div>
                `);
            });
        };
        window.switchTab = function(series) {
            ['Classic', 'Power', 'Smart', 'Elite'].forEach(s => {
                const tab = document.getElementById(`tab-${s}`);
                if (!tab) return;
                if (s === series) { tab.classList.add("bg-tomato", "text-white"); tab.classList.remove("text-gray-700"); }
                else { tab.classList.remove("bg-tomato", "text-white"); tab.classList.add("text-gray-700"); }
            });
            renderLaptops(series);
        };
        renderLaptops('Classic');
        hideSkeletonsAndRevealUI();
    }

    // =================================================================
    // INSTANT PURCHASE
    // =================================================================
    window.handlePurchase = async function(productName, price, durationDays = 60) {
        if (!USER_READY || !CURRENT_USER.uid) {
            return showLoadingModal();
        }
        if (!productName || !price || isNaN(price)) {
            return showAlertModal("Error", "Invalid product. Please try again.");
        }

        await loadAllData();
        const userBalance = parseFloat(CURRENT_USER.balance) || 0;

        if (userBalance < price) {
            const shortfall = price - userBalance;
            const referralHint = (CURRENT_USER.referralBalance || 0) > 0
                ? `<p class="text-[10px] text-amber-600 font-bold mt-2 text-center">Note: Your referral bonus (UGX ${formatCurrency(CURRENT_USER.referralBalance)}) cannot be used for purchases.</p>`
                : '';
            return window.openModal("", `
                <div class="flex flex-col items-center text-center space-y-4 pt-2">
                    <div class="w-20 h-20 bg-yellow-100 rounded-full flex items-center justify-center mb-2 shadow-inner">
                        <svg class="w-10 h-10 text-yellow-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path>
                        </svg>
                    </div>
                    <h3 class="text-lg font-bold text-gray-800">Insufficient Balance</h3>
                    <p class="text-sm text-gray-500 leading-relaxed px-2">
                        You need <b class="text-tomato">UGX ${formatCurrency(price)}</b> to purchase this laptop,
                        but your main balance is only
                        <b class="text-gray-800">UGX ${formatCurrency(userBalance)}</b>.
                    </p>
                    <div class="bg-yellow-50 border border-yellow-100 rounded-2xl p-3 w-full mt-2">
                        <p class="text-[10px] text-yellow-700 font-bold uppercase tracking-wider mb-1">Shortfall</p>
                        <p class="text-base font-extrabold text-yellow-800">UGX ${formatCurrency(shortfall)}</p>
                    </div>
                    ${referralHint}
                    <div class="flex space-x-3 w-full mt-4">
                        <button onclick="closeModal()" class="flex-1 bg-gray-100 text-gray-700 font-bold py-3.5 rounded-2xl text-sm hover:bg-gray-200 transition-colors">
                            Later
                        </button>
                        <button onclick="closeModal(); setTimeout(handleDeposit, 350);" class="flex-1 bg-gradient-to-r from-[#FF6347] to-[#FF8C6B] text-white font-bold py-3.5 rounded-2xl text-sm shadow-lg shadow-tomato/30">
                            Deposit Now
                        </button>
                    </div>
                </div>
            `, { hideHeader: true });
        }

        window.openModal("", `
            <div class="flex flex-col items-center text-center space-y-4 pt-2">
                <div class="w-20 h-20 bg-orange-50 rounded-full flex items-center justify-center mb-2">
                    <svg class="w-10 h-10 text-tomato" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"></path>
                    </svg>
                </div>
                <h3 class="text-lg font-bold text-gray-800">Confirm Purchase</h3>
                <p class="text-sm text-gray-500 leading-relaxed px-3">
                    You are about to purchase the
                    <b class="text-gray-800">${productName}</b> for
                    <b class="text-tomato">UGX ${formatCurrency(price)}</b>.
                </p>
                <div class="bg-gray-50 rounded-2xl p-4 w-full border border-gray-200 mt-3 space-y-2.5 text-left">
                    <div class="flex justify-between items-center">
                        <span class="text-[11px] text-gray-400 font-medium">Current Balance</span>
                        <span class="font-bold text-gray-800 text-xs">UGX ${formatCurrency(userBalance)}</span>
                    </div>
                    <div class="flex justify-between items-center">
                        <span class="text-[11px] text-gray-400 font-medium">Purchase Price</span>
                        <span class="font-bold text-tomato text-xs">- UGX ${formatCurrency(price)}</span>
                    </div>
                    <div class="border-t border-dashed border-gray-200"></div>
                    <div class="flex justify-between items-center">
                        <span class="text-[11px] text-gray-400 font-bold uppercase">New Balance</span>
                        <span class="font-extrabold text-emerald-600 text-sm">UGX ${formatCurrency(userBalance - price)}</span>
                    </div>
                </div>
                <p class="text-[10px] text-gray-400 mt-1 leading-relaxed">
                    Payment will be deducted instantly from your main balance.
                </p>
                <div class="flex space-x-3 w-full mt-4">
                    <button onclick="closeModal()" class="flex-1 bg-gray-100 text-gray-700 font-bold py-3.5 rounded-2xl text-sm hover:bg-gray-200 transition-colors">
                        Cancel
                    </button>
                    <button id="confirmPurchaseBtn" class="flex-1 bg-gradient-to-r from-[#FF6347] to-[#FF8C6B] text-white font-bold py-3.5 rounded-2xl text-sm shadow-lg shadow-tomato/30 flex justify-center items-center gap-2 active:scale-95 transition-transform">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"></path></svg>
                        Buy Now
                    </button>
                </div>
            </div>
        `, { hideHeader: true });

        document.getElementById('confirmPurchaseBtn').addEventListener('click', async function() {
            this.disabled = true;
            this.classList.add("opacity-80", "cursor-not-allowed");
            this.innerHTML = `
                <svg class="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                Processing...
            `;

            try {
                const txId = "BUY-" + Math.random().toString(36).substring(2, 8).toUpperCase();
                const { data: rpcData, error: rpcErr } = await supabase.rpc('purchase_laptop', {
                    p_uid: currentSession.user.id,
                    p_tx_id: txId,
                    p_product: productName,
                    p_price: price,
                    p_duration_days: durationDays
                });

                if (rpcErr) throw rpcErr;
                if (!rpcData.success) throw new Error(rpcData.error || 'Purchase failed');

                await loadAllData();
                refreshVisibleBalance();
                window.showResultModal({
                    kind: "success",
                    title: "Thank You!",
                    message: `You've successfully purchased the ${productName}. It is now active and earning daily returns.`,
                    rows: [
                        ["Product", productName],
                        ["Amount paid", `UGX ${formatCurrency(price)}`],
                        ["Transaction ID", txId],
                        ["Status", "Activated"]
                    ],
                    buttonText: "Continue",
                    onDone: () => loadAllData()
                });
            } catch (err) {
                this.disabled = false;
                this.classList.remove("opacity-80", "cursor-not-allowed");
                this.innerText = "Buy Now";
                showAlertModal("Purchase Failed", err.message);
            }
        });
    };

    // =================================================================
    // TEAM PAGE
    // =================================================================
    const teamListContainer = document.getElementById("teamListContainer");
    if (teamListContainer) {
        window.renderTeam = function() {
            const members = CURRENT_USER.teamMembers || [];
            let totalIncome = 0, totalCommission = 0;
            members.forEach(m => {
                totalIncome += (parseFloat(m.earned) || 0);
                if (m.level === 1) totalCommission += (parseFloat(m.earned) || 0) * LEVEL_1_COMMISSION();
            });
            document.getElementById("totalTeamSize").innerText = `${members.length} Members`;
            document.getElementById("teamIncome").innerText = `UGX ${formatCurrency(totalIncome)}`;
            document.getElementById("totalCommission").innerText = `UGX ${formatCurrency(totalCommission)}`;
            teamListContainer.innerHTML = "";
            if (members.length === 0) {
                teamListContainer.innerHTML = `
                    <div class="bg-white rounded-2xl p-8 shadow-sm border border-gray-100 text-center">
                        <h4 class="font-bold text-gray-800 mb-1">No Team Members Yet</h4>
                        <p class="text-xs text-gray-500 mb-4">Invite friends to start earning!</p>
                        <button onclick="handleInvite()" class="bg-tomato text-white text-xs font-bold px-6 py-2.5 rounded-xl">Invite Now</button>
                    </div>`;
            } else {
                members.forEach(m => {
                    const name = m.name || "Unknown";
                    const initials = name.split(" ").map(n => n[0]).join("").toUpperCase();
                    teamListContainer.insertAdjacentHTML("beforeend", `
                        <div class="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 flex items-center justify-between">
                            <div class="flex items-center space-x-3">
                                <div class="w-10 h-10 bg-orange-50 rounded-full flex items-center justify-center">
                                    <span class="text-tomato font-bold text-sm">${initials}</span>
                                </div>
                                <div>
                                    <h4 class="font-bold text-sm text-gray-800">${name}</h4>
                                    <p class="text-[10px] text-gray-500">Level ${m.level || 1} &bull; Joined ${formatTxDate(m.joined)}</p>
                                </div>
                            </div>
                            <div class="text-right">
                                <p class="text-[10px] text-gray-400">Earned</p>
                                <p class="text-xs font-bold text-emerald-600">+UGX ${formatCurrency(m.earned || 0)}</p>
                            </div>
                        </div>
                    `);
                });
            }
        };
        renderTeam();
        hideSkeletonsAndRevealUI();
    }
});

// =================================================================
// ACCOUNT PAGE RENDER
// =================================================================
function renderAccountPage() {
    const accountPageName = document.getElementById("userFullName");
    if (!accountPageName) return;

    accountPageName.innerText = CURRENT_USER.username || "User";
    const emailEl = document.getElementById("userEmail");
    if (emailEl) emailEl.innerText = CURRENT_USER.email || "\u2014";
    refreshVisibleBalance();

    const earningsEl = document.getElementById("totalEarnings");
    if (earningsEl) {
        earningsEl.innerText = `UGX ${formatCurrency(dailyIncome())}`;
    }

    window.showPersonalInfo = function() {
        window.openModal("Personal Information", `
            <div class="space-y-3">
                <div class="bg-gray-50 rounded-2xl p-4 border border-gray-200">
                    <p class="text-[10px] text-gray-400 font-bold uppercase mb-1">Username</p>
                    <p class="text-sm font-bold text-gray-800">${CURRENT_USER.username || "\u2014"}</p>
                </div>
                <div class="bg-gray-50 rounded-2xl p-4 border border-gray-200">
                    <p class="text-[10px] text-gray-400 font-bold uppercase mb-1">Email</p>
                    <p class="text-sm font-bold text-gray-800 break-all">${CURRENT_USER.email || "\u2014"}</p>
                </div>
                <div class="bg-gray-50 rounded-2xl p-4 border border-gray-200">
                    <p class="text-[10px] text-gray-400 font-bold uppercase mb-1">Phone</p>
                    <p class="text-sm font-bold text-gray-800">${CURRENT_USER.phone || "\u2014"}</p>
                </div>
            </div>
        `);
    };
    window.showSecurity = function() {
        window.openModal("Security", `<div class="text-center"><button onclick="handleSupport()" class="w-full bg-emerald-600 text-white font-bold py-3.5 rounded-2xl text-sm">Contact Support</button></div>`);
    };
    window.showPaymentMethods = function() {
        const providers = getProviders();
        window.openModal("Payment Methods", `
            <div class="space-y-3">
                ${providers.map(p => `
                    <div class="flex items-center justify-between bg-gray-50 p-4 rounded-2xl border border-gray-200">
                        <div>
                            <div class="flex items-center gap-2">${getNetworkBadge(p.network)}<p class="text-gray-800 font-mono font-bold text-lg">${p.number}</p></div>
                            <p class="text-[11px] text-gray-500 mt-0.5">${p.name}</p>
                        </div>
                        <button class="copy-btn bg-tomato text-white text-xs font-bold px-4 py-2.5 rounded-xl" data-copy="${p.number}">Copy</button>
                    </div>
                `).join('')}
            </div>
        `);
        document.querySelectorAll('.copy-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                try { navigator.clipboard.writeText(e.target.getAttribute('data-copy')); } catch (err) { /* ignore */ }
                e.target.innerText = "Copied!";
                setTimeout(() => e.target.innerText = "Copy", 1500);
            });
        });
    };
    window.showNotifications = function() { window.openNotifications(); };
    window.showTerms = function() { window.openModal("Terms", "<p class='text-xs text-gray-500'>Standard terms apply.</p>"); };
    window.showPrivacy = function() { window.openModal("Privacy", "<p class='text-xs text-gray-500'>Your data is secure.</p>"); };
    window.handleLogout = function() {
        window.openModal("", `
            <div class="flex flex-col items-center text-center space-y-4 pt-2">
                <div class="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mb-2 shadow-inner">
                    <svg class="w-10 h-10 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"></path></svg>
                </div>
                <h3 class="text-xl font-bold text-gray-800">Log Out?</h3>
                <p class="text-sm text-gray-500 leading-relaxed">Are you sure you want to log out of your Milecapita account?</p>
                <div class="flex space-x-3 w-full mt-4">
                    <button onclick="closeModal()" class="flex-1 bg-gray-100 text-gray-700 font-bold py-3.5 rounded-2xl text-sm">Cancel</button>
                    <button onclick="confirmLogout()" class="flex-1 bg-gradient-to-r from-red-500 to-red-600 text-white font-bold py-3.5 rounded-2xl text-sm shadow-lg">Log Out</button>
                </div>
            </div>
        `, { hideHeader: true });
    };
    window.confirmLogout = async function() {
        try { await supabase.auth.signOut(); } catch(e) { console.error(e); }
        window.location.replace("index.html");
    };
}

// Expose loadAllData globally for modals and external calls
window.loadAllData = loadAllData;
