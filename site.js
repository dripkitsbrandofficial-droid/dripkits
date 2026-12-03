(function () {
  /* ===================== SETTINGS ===================== */
  const WHATSAPP_NUMBER = '8801XXXXXXXXX';   // (not used for orders any more)
  const CART_KEY = 'dripKitsCart';

  /* ---- 1) Telegram notification (instant message on your phone) ----
     Paste your Bot Token (from @BotFather) between the quotes on the first line.
     The Chat ID is already filled in. */
  const TELEGRAM_BOT_TOKEN = '9177973128:AAEBrYcffpuijpt8DdtKeGmC8-wNX79pBII';
  const TELEGRAM_CHAT_ID = '9095592741';

  /* ---- 2) Email through Web3Forms (optional, leave empty if not used) ---- */
  const ORDER_ACCESS_KEY = '';
  const OWNER_EMAIL = 'dripkitsbrandofficial@gmail.com';   // used only if neither Telegram nor an Access Key is set

  /* ===== Prices per piece, by Type (change prices here, they change everywhere) ===== */
  const PRICES = { 'Embroidered': 300, 'Silicon': 450 };

  /* ===== Delivery charge, added once per order ===== */
  const DELIVERY = { 'Inside Chattogram': 60, 'Outside Chattogram': 130 };
  /* ===================================================== */

  /* ===== Cart helpers (shared by every page) ===== */
  let memoryCart = [];
  function load() {
    let cart;
    try {
      const v = JSON.parse(localStorage.getItem(CART_KEY));
      cart = Array.isArray(v) ? v : [];
    } catch (e) { cart = memoryCart; }
    cart.forEach(function (it) { if (PRICES[it.type]) it.price = PRICES[it.type]; });
    return cart;
  }
  function save(cart) {
    memoryCart = cart;
    try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (e) {}
    badge();
  }
  function count() {
    return load().reduce(function (s, i) { return s + i.qty; }, 0);
  }
  function badge() {
    const c = count();
    document.querySelectorAll('.cart-count').forEach(function (el) { el.textContent = c > 0 ? c : ''; });
  }
  function add(item) {
    const cart = load();
    const id = item.key + '|' + item.type + '|' + (item.sleeves || '') + '|' + item.size;
    const found = cart.find(function (x) { return x.id === id; });
    if (found) {
      found.qty = Math.min(10, found.qty + item.qty);
    } else {
      cart.push({ id: id, key: item.key, name: item.name, type: item.type, sleeves: item.sleeves || '', size: item.size, qty: item.qty, price: PRICES[item.type] });
    }
    save(cart);
  }

  /* ===== Order helpers (used by cart.html) ===== */
  function makeOrderId() {
    const d = new Date();
    const p = function (n) { return String(n).padStart(2, '0'); };
    return 'DK-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + Math.floor(1000 + Math.random() * 9000);
  }
  function nowText() {
    try { return new Date().toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' }); }
    catch (e) { return new Date().toString(); }
  }
  function validPhone(s) {
    return /^(?:\+?88)?01[3-9]\d{8}$/.test(String(s).replace(/[\s-]/g, ''));
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ----- channel 1: Telegram ----- */
  function viaTelegram(token, chatId, subject, fields) {
    const lines = ['🛒 ' + subject, ''];
    Object.keys(fields).forEach(function (k) { lines.push(k + ': ' + fields[k]); });
    return fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: lines.join('\n') })
    }).then(function (r) { return r.json(); }).then(function (d) {
      if (!d.ok) throw new Error(d.description || 'Telegram failed');
      return d;
    });
  }

  /* ----- channel 2: email through Web3Forms ----- */
  function viaWeb3Forms(key, subject, fields) {
    const payload = Object.assign({ access_key: key, subject: subject, from_name: 'Drip Kits Website' }, fields);
    return fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (r) { return r.json(); }).then(function (d) {
      if (!d.success) throw new Error(d.message || 'Web3Forms failed');
      return d;
    });
  }

  /* ----- channel 3 (only if nothing else is set): email through FormSubmit ----- */
  function viaFormSubmit(subject, fields) {
    const payload = Object.assign({ _subject: subject, _template: 'table', _captcha: 'false' }, fields);
    return fetch('https://formsubmit.co/ajax/' + OWNER_EMAIL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (r) { return r.json(); }).then(function (d) {
      const ok = (d.success === true || d.success === 'true');
      if (!ok) throw new Error(d.message || 'FormSubmit failed');
      if (/activat/i.test(String(d.message || ''))) throw new Error('NEEDS_ACTIVATION');
      return d;
    });
  }

  /* Sends the order to every channel that is set up. It counts as sent if at least one channel worked. */
  function sendOrder(fields, subject) {
    let tgToken = String(TELEGRAM_BOT_TOKEN || '').trim();
    const tgChat = String(TELEGRAM_CHAT_ID || '').trim();
    const w3Key = String(ORDER_ACCESS_KEY || '').trim();

    if (tgToken.indexOf('এখানে') === 0) tgToken = '';       // the Token has not been pasted yet
    const useTG = !!(tgToken && tgChat);
    const useW3 = !!w3Key;

    const jobs = [];
    if (useTG) jobs.push(['Telegram', viaTelegram(tgToken, tgChat, subject, fields)]);
    if (useW3) jobs.push(['Email', viaWeb3Forms(w3Key, subject, fields)]);
    if (!useTG && !useW3) jobs.push(['Email', viaFormSubmit(subject, fields)]);

    return Promise.allSettled(jobs.map(function (j) { return j[1]; })).then(function (results) {
      const worked = results.some(function (r) { return r.status === 'fulfilled'; });
      results.forEach(function (r, i) {
        if (r.status === 'rejected') console.warn(jobs[i][0] + ' failed:', r.reason);
      });
      if (worked) return true;
      const first = results[0].reason;
      if (first && first.message === 'NEEDS_ACTIVATION') throw first;
      throw new Error(results.map(function (r, i) {
        return jobs[i][0] + ': ' + ((r.reason && r.reason.message) || r.reason);
      }).join(' | '));
    });
  }

  window.DRIP = {
    WHATSAPP: WHATSAPP_NUMBER, PRICES: PRICES, DELIVERY: DELIVERY,
    cart: { load: load, save: save, add: add, count: count, badge: badge },
    makeOrderId: makeOrderId, nowText: nowText, validPhone: validPhone, escapeHtml: escapeHtml, sendOrder: sendOrder
  };

  /* Pages without data-page (index.html) only need the cart helpers */
  const page = document.body.dataset.page || '';
  if (!page) { badge(); return; }

  /* ===== Site design (built in, so a separate site.css file is not needed) ===== */
  const css = `
:root { --navy: #0F1C40; --white: #FFFEFE; }
* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body { font-family: Arial, Helvetica, sans-serif; margin: 0; background: var(--navy); color: var(--white); overflow-x: hidden;
  animation: pageFade 1s ease; }
@keyframes pageFade { from { opacity: 0; } to { opacity: 1; } }

/* Navigation bar */
header { position: sticky; top: 0; z-index: 50; background: rgba(15,28,64,.82);
  backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
  padding: 10px 28px; display: flex; justify-content: space-between; align-items: center; gap: 16px;
  border-bottom: 1px solid rgba(255,254,254,.15); }
.logo { display: flex; align-items: center; gap: 12px; text-decoration: none; color: var(--white); }
.logo img { height: 70px; width: auto; }
.logo h1 { margin: 0; font-size: 24px; letter-spacing: 4px; }
.nav { display: flex; align-items: center; gap: 12px; }
.nav-btn { display: inline-block; text-decoration: none; color: var(--white); background: transparent;
  border: 1.5px solid var(--white); border-radius: 30px; padding: 9px 20px;
  font-size: 13px; font-weight: bold; letter-spacing: 1.5px; text-transform: uppercase; cursor: pointer;
  transition: background .35s, color .35s, transform .3s; }
.nav-btn:hover, .nav-btn.active { background: var(--white); color: var(--navy); }
.nav-btn:hover { transform: translateY(-2px); }
.nav-btn:active { transform: scale(.96); }

/* Cart badge */
.cart-count { display: inline-block; min-width: 20px; height: 20px; padding: 0 5px; margin-left: 8px; line-height: 20px;
  border-radius: 20px; background: var(--white); color: var(--navy); font-size: 11px; text-align: center;
  letter-spacing: 0; vertical-align: middle; }
.cart-count:empty { display: none; }
.nav-btn:hover .cart-count, .nav-btn.active .cart-count { background: var(--navy); color: var(--white); }

@media (min-width: 821px) and (max-width: 1180px) {
  .nav { gap: 8px; }
  .nav-btn { padding: 8px 13px; font-size: 12px; letter-spacing: 1px; }
}
@media (max-width: 820px) {
  header { flex-direction: column; padding: 8px 12px 10px; gap: 8px; }
  .logo img { height: 48px; }
  .logo h1 { font-size: 20px; letter-spacing: 3px; }
  .nav { gap: 8px; flex-wrap: wrap; justify-content: center; }
  .nav-btn { padding: 7px 13px; font-size: 11px; letter-spacing: 1px; }
}

/* Page title area */
main { min-height: 70vh; }
.page-hero { text-align: center; padding: 80px 20px 30px;
  background: radial-gradient(circle at 50% 0%, #1b2d63 0%, #0F1C40 70%); }
.page-hero h2 { font-size: clamp(36px, 7vw, 72px); margin: 0 0 12px; letter-spacing: -1px; animation: slideUp 1.2s ease both; }
.page-hero p { font-size: clamp(16px, 2.2vw, 22px); margin: 0; opacity: .8; animation: slideUp 1.2s .3s ease both; }
@keyframes slideUp { from { opacity: 0; transform: translateY(40px); } to { opacity: 1; transform: translateY(0); } }

/* Placeholder box */
.placeholder { max-width: 700px; margin: 50px auto 90px; padding: 50px 24px; text-align: center;
  border: 2px dashed rgba(255,254,254,.35); border-radius: 18px; opacity: .85; }
.placeholder h3 { margin: 0 0 10px; font-size: 26px; }
.placeholder p { margin: 0; opacity: .8; }

/* Scroll reveal */
.reveal { opacity: 0; transform: translateY(70px);
  transition: opacity 1.2s ease, transform 1.2s ease, background .5s, border-color .5s; }
.reveal.show { opacity: 1; transform: translateY(0); }

/* Footer */
footer { text-align: center; padding: 34px 20px; background: #0a1330; }
footer img { height: 65px; width: auto; display: block; margin: 0 auto 10px; }
footer p { margin: 0; opacity: .85; }
`;
  const styleEl = document.createElement('style');
  styleEl.id = 'drip-site-css';
  styleEl.textContent = css;
  document.head.insertBefore(styleEl, document.head.firstChild);

  /* ===== Navigation links (change here once, it changes on every page) ===== */
  const links = [
    ['home',       'Home',       'index.html'],
    ['jerseys',    'Jerseys',    'jerseys.html'],
    ['clothes',    'Clothes',    'clothes.html'],
    ['pants',      'Pants',      'pants.html'],
    ['caps',       'Caps',       'caps.html'],
    ['cart',       'Cart',       'cart.html'],
    ['learn-more', 'Learn More', 'learn-more.html']
  ];
  const navHTML = links.map(function (l) {
    return '<a class="nav-btn' + (l[0] === page ? ' active' : '') + '" href="' + l[2] + '">' + l[1] +
      (l[0] === 'cart' ? '<span class="cart-count"></span>' : '') + '</a>';
  }).join('');

  /* ===== Header and footer ===== */
  document.body.insertAdjacentHTML('afterbegin',
    '<header>' +
      '<a class="logo" href="index.html"><img class="site-logo" alt="Drip Kits logo"><h1>DRIP KITS</h1></a>' +
      '<nav class="nav">' + navHTML + '</nav>' +
    '</header>');

  document.body.insertAdjacentHTML('beforeend',
    '<footer><img class="site-logo" alt="Drip Kits"><p>© 2026 Drip Kits. All rights reserved.</p></footer>');

  badge();

  /* ===== Smart logo loader ===== */
  const logoPaths = ['logo.png', 'images/logo.png', 'Logo.png', 'images/Logo.png', 'logo.PNG', 'images/logo.PNG', 'logo.jpg', 'images/logo.jpg', 'logo.jpeg', 'images/logo.jpeg', 'logo.webp', 'images/logo.webp'];
  let i = 0;
  const probe = new Image();
  probe.onload = function () {
    document.querySelectorAll('.site-logo').forEach(function (img) { img.src = probe.src; });
    const fav = document.getElementById('favicon');
    if (fav) fav.href = probe.src;
  };
  probe.onerror = function () {
    i++;
    if (i < logoPaths.length) { probe.src = logoPaths[i]; }
    else { document.querySelectorAll('.site-logo').forEach(function (img) { img.style.display = 'none'; }); }
  };
  probe.src = logoPaths[0];

  /* ===== Scroll reveal ===== */
  const items = document.querySelectorAll('.reveal');
  const observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry, idx) {
      if (entry.isIntersecting) {
        setTimeout(function () { entry.target.classList.add('show'); }, idx * 250);
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.15 });
  items.forEach(function (el) { observer.observe(el); });
})();
  items.forEach(function (el) { observer.observe(el); });
})();
