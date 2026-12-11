/* NovaBalance shared cart + Stripe Checkout.
 *
 * One copy for every page. Previously each page carried its own inline cart and
 * they had already drifted apart, which is how one page ended up able to add a
 * different product than the one being viewed.
 *
 * Money rule: the browser never decides what anything costs. The cart sends
 * product ids and quantities to /.netlify/functions/create_checkout_session and
 * that function prices the order from its own catalog. The prices below exist
 * only to render the cart; changing them in devtools changes nothing that is
 * charged.
 */
(function () {
  'use strict';

  // Display-only catalog. Ids must match the server catalog and products.json.
  var PRODUCTS = {
    vagibalance: { name: 'VagiBalance™ Gel (3ml)', price: 29.99 },
    prostabalance: { name: 'ProstaBalance™ (60 Tablets)', price: 99.99 },
  };

  var FREE_SHIPPING_THRESHOLD = 50.0;
  var FLAT_SHIPPING = 5.99;

  // cart holds { id, qty } only.
  var cart = [];

  // Keep display prices honest if products.json is updated without a code change.
  try {
    fetch('/products.json')
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (!data || !Array.isArray(data.products)) return;
        data.products.forEach(function (p) {
          if (PRODUCTS[p.id] && typeof p.price === 'number') PRODUCTS[p.id].price = p.price;
        });
        updateCartUI();
      })
      .catch(function () {});
  } catch (e) {}

  function byId(id) { return document.getElementById(id); }
  function money(n) { return '$' + Number(n).toFixed(2); }

  function findLine(id) {
    for (var i = 0; i < cart.length; i++) if (cart[i].id === id) return cart[i];
    return null;
  }

  function itemCount() {
    return cart.reduce(function (s, l) { return s + l.qty; }, 0);
  }

  function subtotal() {
    return cart.reduce(function (s, l) {
      var p = PRODUCTS[l.id];
      return s + (p ? p.price * l.qty : 0);
    }, 0);
  }

  function addToCart(id) {
    if (!PRODUCTS[id]) {
      console.error('addToCart: unknown product id', id);
      return;
    }
    var line = findLine(id);
    if (line) line.qty = Math.min(line.qty + 1, 10);
    else cart.push({ id: id, qty: 1 });
    updateCartUI();
    toggleCart(true);
  }

  function setQty(id, qty) {
    var line = findLine(id);
    if (!line) return;
    line.qty = qty;
    if (line.qty < 1) cart = cart.filter(function (l) { return l.id !== id; });
    if (line.qty > 10) line.qty = 10;
    updateCartUI();
  }

  function removeFromCart(id) {
    cart = cart.filter(function (l) { return l.id !== id; });
    updateCartUI();
  }

  function updateCartUI() {
    var countEl = byId('cart-count');
    var itemsEl = byId('cart-items');
    var totalEl = byId('cart-total');
    var checkoutBtn = byId('checkout-btn');

    if (countEl) countEl.innerText = itemCount();

    if (!cart.length) {
      if (checkoutBtn) checkoutBtn.disabled = true;
      if (itemsEl) itemsEl.innerHTML = '<p class="text-slate-500 text-center mt-10">Your cart is empty.</p>';
      if (totalEl) totalEl.innerText = money(0);
      return;
    }

    if (checkoutBtn) checkoutBtn.disabled = false;

    if (itemsEl) {
      var html = '';
      cart.forEach(function (line) {
        var p = PRODUCTS[line.id];
        if (!p) return;
        html +=
          '<div class="bg-white p-3 rounded border border-slate-100 shadow-sm mb-2">' +
          '<div class="flex justify-between items-start gap-2">' +
          '<span class="font-medium text-[#0A2540] text-sm leading-tight">' + p.name + '</span>' +
          '<button onclick="removeFromCart(\'' + line.id + '\')" aria-label="Remove" ' +
          'class="text-red-400 hover:text-red-600 text-xl font-bold leading-none px-1">&times;</button>' +
          '</div>' +
          '<div class="flex justify-between items-center mt-2">' +
          '<div class="flex items-center gap-2">' +
          '<button onclick="setQty(\'' + line.id + '\',' + (line.qty - 1) + ')" ' +
          'class="w-7 h-7 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 font-bold">-</button>' +
          '<span class="w-6 text-center text-sm font-semibold">' + line.qty + '</span>' +
          '<button onclick="setQty(\'' + line.id + '\',' + (line.qty + 1) + ')" ' +
          'class="w-7 h-7 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 font-bold">+</button>' +
          '</div>' +
          '<span class="text-[#00B4D8] font-bold">' + money(p.price * line.qty) + '</span>' +
          '</div></div>';
      });

      var sub = subtotal();
      var ship = sub >= FREE_SHIPPING_THRESHOLD ? 0 : FLAT_SHIPPING;
      html +=
        '<div class="mt-3 pt-3 border-t border-slate-200 text-sm space-y-1">' +
        '<div class="flex justify-between text-slate-500"><span>Subtotal</span><span>' + money(sub) + '</span></div>' +
        '<div class="flex justify-between text-slate-500"><span>Shipping</span><span>' +
        (ship === 0 ? 'Free' : money(ship)) + '</span></div>' +
        (ship > 0
          ? '<p class="text-xs text-[#00B4D8] pt-1">Add ' + money(FREE_SHIPPING_THRESHOLD - sub) +
            ' more for free shipping.</p>'
          : '') +
        '<p class="text-xs text-slate-400 pt-1">Discount codes are applied at checkout.</p>' +
        '</div>';

      itemsEl.innerHTML = html;
    }

    if (totalEl) {
      var s = subtotal();
      totalEl.innerText = money(s + (s >= FREE_SHIPPING_THRESHOLD ? 0 : FLAT_SHIPPING));
    }
  }

  function toggleCart(forceOpen) {
    var modal = byId('cart-modal');
    if (!modal) return;
    if (forceOpen) modal.classList.remove('hidden');
    else modal.classList.toggle('hidden');
  }

  function showCheckoutError(message) {
    var itemsEl = byId('cart-items');
    if (!itemsEl) { alert(message); return; }
    var box = byId('checkout-error');
    if (!box) {
      box = document.createElement('div');
      box.id = 'checkout-error';
      box.className = 'mt-3 bg-red-50 text-red-700 border border-red-200 rounded-lg p-3 text-sm';
      itemsEl.parentNode.insertBefore(box, itemsEl.nextSibling);
    }
    box.innerText = message;
  }

  function processCheckout() {
    var btn = byId('checkout-btn');
    var original = btn ? btn.innerHTML : '';
    var errBox = byId('checkout-error');
    if (errBox) errBox.remove();

    if (!cart.length) return;

    if (btn) {
      btn.disabled = true;
      btn.innerHTML = 'Redirecting to secure checkout… <span class="animate-spin inline-block ml-2">↻</span>';
    }

    fetch('/.netlify/functions/create_checkout_session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: cart.map(function (l) { return { id: l.id, qty: l.qty }; }) }),
    })
      .then(function (res) {
        return res.json().then(function (data) { return { ok: res.ok, data: data }; });
      })
      .then(function (r) {
        if (!r.ok || !r.data || !r.data.url) {
          throw new Error((r.data && r.data.error) || 'Checkout is unavailable right now.');
        }
        window.location.href = r.data.url; // hand off to Stripe
      })
      .catch(function (err) {
        console.error('checkout failed:', err);
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = original || 'Secure Checkout 🔒';
        }
        showCheckoutError(err.message || 'Checkout is unavailable right now. Please try again.');
      });
  }

  function closeSuccess() {
    var el = byId('payment-success');
    if (el) el.classList.add('hidden');
  }

  // Exposed for the inline onclick handlers in the markup.
  window.addToCart = addToCart;
  window.setQty = setQty;
  window.removeFromCart = removeFromCart;
  window.updateCartUI = updateCartUI;
  window.toggleCart = toggleCart;
  window.processCheckout = processCheckout;
  window.closeSuccess = closeSuccess;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', updateCartUI);
  } else {
    updateCartUI();
  }
})();
