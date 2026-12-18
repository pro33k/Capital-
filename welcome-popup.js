/**
 * Sinovest - opening support pop-up
 *
 * Shows WhatsApp, Telegram and customer service links when the page opens,
 * then lets the visitor continue to the app. Shown once per browser session.
 *
 * Usage: add <script src="welcome-popup.js"></script> just before </body>.
 */
(function () {
  'use strict';

  var SEEN_KEY = 'mcWelcomePopupSeen';
  var CLOSE_MS = 300;
  var HERO_IMAGE = 'img/image1.jpg'; // product photo at the top of the card

  var CONTACTS = {
    whatsapp: 'https://chat.whatsapp.com/CIZxCpM0G000wMPUU4RnMt?s=cl&p=a&mlu=4&ilr=4&iam=2',
    telegram: 'https://t.me/melicaita256',   // TODO: update to your Sinovest handle when ready
    phoneDisplay: '0749327434',
    phoneLink: 'tel:+256749327434'
  };

  try {
    if (sessionStorage.getItem(SEEN_KEY) === '1') return;
  } catch (e) { /* storage unavailable: show the pop-up */ }

  var CSS = '' +
    '.mcw-root{position:fixed;inset:0;z-index:2000;display:flex;align-items:center;justify-content:center;padding:20px;}' +
    '.mcw-backdrop{position:absolute;inset:0;background:rgba(17,24,39,.72);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);animation:mcwFade .35s ease both;}' +
    '.mcw-card{position:relative;width:100%;max-width:380px;max-height:calc(100vh - 40px);overflow:hidden auto;background:#fff;border-radius:28px;padding:0;box-shadow:0 30px 70px rgba(7,59,39,.35);text-align:center;animation:mcwCardIn .5s cubic-bezier(.34,1.56,.64,1) both;scrollbar-width:none;}' +
    '.mcw-card::-webkit-scrollbar{display:none;}' +
    '.mcw-hero{position:relative;width:100%;height:170px;overflow:hidden;background:linear-gradient(135deg,#073b27,#0b7a4b);}' +
    '.mcw-hero img{width:100%;height:100%;object-fit:cover;display:block;opacity:0;transform:scale(1.12);transition:opacity .6s ease;}' +
    '.mcw-hero img.is-loaded{opacity:1;animation:mcwZoom 6s cubic-bezier(.22,1,.36,1) both;}' +
    '.mcw-hero::after{content:"";position:absolute;inset:0;background:linear-gradient(to bottom,rgba(0,0,0,.05) 35%,rgba(255,255,255,.0) 60%,#fff 100%);pointer-events:none;}' +
    '.mcw-body{padding:0 22px 22px;}' +
    '.mcw-badge{position:relative;z-index:2;width:60px;height:60px;margin:-34px auto 12px;border-radius:50%;background:linear-gradient(135deg,#073b27,#0b7a4b);display:flex;align-items:center;justify-content:center;border:4px solid #fff;box-shadow:0 10px 24px rgba(11,122,75,.45);}' +
    '.mcw-badge svg{width:30px;height:30px;}' +
    '.mcw-title{margin:0;font-size:20px;font-weight:800;color:#10231b;letter-spacing:-.2px;}' +
    '.mcw-sub{margin:6px 0 18px;font-size:12px;line-height:1.5;color:#5d7268;}' +
    '.mcw-list{display:flex;flex-direction:column;gap:10px;}' +
    '.mcw-btn{display:flex;align-items:center;gap:12px;width:100%;padding:12px 14px;border-radius:16px;border:1px solid #e3ede7;background:#f7faf8;color:#10231b;text-decoration:none;text-align:left;cursor:pointer;font:inherit;animation:mcwItemIn .45s cubic-bezier(.22,1,.36,1) both;transition:transform .2s cubic-bezier(.22,1,.36,1),box-shadow .2s ease,background .2s ease;}' +
    '.mcw-btn:hover{background:#fff;box-shadow:0 8px 20px rgba(7,59,39,.08);transform:translateY(-2px);}' +
    '.mcw-btn:active{transform:scale(.97);}' +
    '.mcw-ico{width:40px;height:40px;border-radius:12px;display:flex;align-items:center;justify-content:center;flex-shrink:0;color:#fff;}' +
    '.mcw-name{display:block;font-size:13px;font-weight:700;color:#10231b;}' +
    '.mcw-hint{display:block;font-size:11px;color:#5d7268;margin-top:1px;}' +
    '.mcw-go{margin-top:16px;width:100%;padding:15px;border:0;border-radius:16px;font:inherit;font-size:14px;font-weight:800;color:#073b27;cursor:pointer;background:#b7f34d;box-shadow:0 4px 0 #7fb52a;animation:mcwItemIn .45s cubic-bezier(.22,1,.36,1) .3s both;transition:transform .15s ease,box-shadow .15s ease;}' +
    '.mcw-go:active{transform:translateY(4px);box-shadow:0 0 0 #7fb52a;}' +
    '.mcw-root.mcw-out .mcw-backdrop{animation:mcwFadeOut ' + CLOSE_MS + 'ms ease both;}' +
    '.mcw-root.mcw-out .mcw-card{animation:mcwCardOut ' + CLOSE_MS + 'ms cubic-bezier(.4,0,1,1) both;}' +
    '@keyframes mcwZoom{from{transform:scale(1.12)}to{transform:scale(1)}}' +
    '@keyframes mcwFade{from{opacity:0}to{opacity:1}}' +
    '@keyframes mcwFadeOut{from{opacity:1}to{opacity:0}}' +
    '@keyframes mcwCardIn{from{opacity:0;transform:translateY(28px) scale(.92)}to{opacity:1;transform:none}}' +
    '@keyframes mcwCardOut{from{opacity:1;transform:none}to{opacity:0;transform:translateY(20px) scale(.95)}}' +
    '@keyframes mcwItemIn{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}' +
    '@media (prefers-reduced-motion:reduce){.mcw-root *{animation-duration:.01ms!important;transition-duration:.01ms!important;}}';

  var ICONS = {
    /* Sinovest S mark for the badge (replaces the old headset emblem) */
    logo: '<svg viewBox="0 0 48 48" fill="none" aria-hidden="true"><path d="M11 33c8 4 17 1 14-5s-11-5-9-11 11-7 18-3" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/><circle cx="36" cy="32" r="4" fill="#b7f34d"/></svg>',
    /* kept for reference if you'd rather use a support headset */
    support: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18v-6a9 9 0 0118 0v6"/><path d="M21 19a2 2 0 01-2 2h-1a2 2 0 01-2-2v-3a2 2 0 012-2h3zM3 19a2 2 0 002 2h1a2 2 0 002-2v-3a2 2 0 00-2-2H3z"/></svg>',
    whatsapp: '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>',
    telegram: '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.88.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z"/></svg>',
    phone: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 01-2.18 2 19.8 19.8 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.8 19.8 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72c.13.96.36 1.9.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0122 16.92z"/></svg>'
  };

  function link(index, href, color, icon, name, hint, external) {
    var target = external ? ' target="_blank" rel="noopener noreferrer"' : '';
    return '<a class="mcw-btn" style="animation-delay:' + (0.12 + index * 0.08) + 's" href="' + href + '"' + target + '>' +
      '<span class="mcw-ico" style="background:' + color + '">' + icon + '</span>' +
      '<span><span class="mcw-name">' + name + '</span><span class="mcw-hint">' + hint + '</span></span>' +
      '</a>';
  }

  function build() {
    var style = document.createElement('style');
    style.id = 'mcw-styles';
    style.textContent = CSS;
    document.head.appendChild(style);

    var root = document.createElement('div');
    root.className = 'mcw-root';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', 'mcwTitle');
    root.innerHTML =
      '<div class="mcw-backdrop"></div>' +
      '<div class="mcw-card">' +
        '<div class="mcw-hero">' +
          '<img src="' + HERO_IMAGE + '" alt="" decoding="async" onload="this.classList.add(\'is-loaded\')" onerror="this.style.display=\'none\'">' +
        '</div>' +
        '<div class="mcw-body">' +
        '<div class="mcw-badge">' + ICONS.logo + '</div>' +
        '<h2 class="mcw-title" id="mcwTitle">Support &amp; Community</h2>' +
        '<p class="mcw-sub">Get help, news and updates from the Sinovest team.</p>' +
        '<div class="mcw-list">' +
          link(0, CONTACTS.whatsapp, '#25D366', ICONS.whatsapp, 'WhatsApp Group', 'Join our community', true) +
          link(1, CONTACTS.telegram, '#229ED9', ICONS.telegram, 'Telegram', 'Chat with us on Telegram', true) +
          link(2, CONTACTS.phoneLink, '#0b7a4b', ICONS.phone, 'Customer Service', CONTACTS.phoneDisplay, false) +
        '</div>' +
        '<button type="button" class="mcw-go" id="mcwContinue">Continue to App</button>' +
        '</div>' +
      '</div>';

    document.body.appendChild(root);
    document.body.style.overflow = 'hidden';

    var button = document.getElementById('mcwContinue');
    button.addEventListener('click', function () { close(root); });
    button.focus({ preventScroll: true });
  }

  function close(root) {
    try { sessionStorage.setItem(SEEN_KEY, '1'); } catch (e) { /* ignore */ }
    root.classList.add('mcw-out');
    setTimeout(function () {
      root.remove();
      document.body.style.overflow = '';
    }, CLOSE_MS);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
