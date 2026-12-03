'use strict';
/* Caja rápida para el mercadillo: pensada para el móvil, con botones grandes. */
(() => {
  const { esc, money, num, time } = UI;
  const carts = {}; // carrito en memoria por mercadillo

  App.view('tpv', (el, [id]) => {
    const ev = Store.event(id);
    if (!ev) {
      el.innerHTML = UI.empty('🤔', 'No se encuentra este mercadillo.', '<a class="btn primary sm" href="#/mercadillo">Volver</a>');
      return;
    }
    if (ev.status === 'preparacion' && ev.date <= Store.today()) Store.updateEvent(ev.id, { status: 'abierto' });

    const cart = (carts[ev.id] ||= { lines: [], discount: 0 });
    const st = Store.eventStats(ev);
    const alloc = ev.allocations || {};
    const hasAlloc = Object.values(alloc).some((n) => +n > 0);
    const products = Store.state.products
      .filter((p) => p.type === 'producto' && (hasAlloc ? +alloc[p.id] > 0 : p.stock > 0))
      .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
    const inCart = (pid) => cart.lines.filter((l) => l.productId === pid).reduce((a, l) => a + l.qty, 0);
    const left = (p) => (hasAlloc ? (+alloc[p.id] || 0) - (st.perProduct[p.id]?.sold || 0) : p.stock) - inCart(p.id);
    const total = Store.r2(cart.lines.reduce((a, l) => a + l.qty * l.price, 0) - cart.discount);
    const recent = [...st.sales].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5);

    el.innerHTML = `
      <div class="pos">
        <header class="pos-head">
          <a href="#/mercadillo/${ev.id}" class="icon-btn" aria-label="Volver">←</a>
          <div class="pos-title"><strong>${esc(ev.name)}</strong><small>${st.count} ventas · ${money(st.revenue)}</small></div>
          <div class="pos-donate"><small>A donar</small><strong>${money(st.toDonate)}</strong></div>
        </header>
        ${ev.status === 'cerrado' ? '<div class="notice">Este mercadillo está cerrado. Las ventas nuevas se seguirán sumando a él.</div>' : ''}
        ${!hasAlloc ? `<div class="notice small">Mostrando todo tu stock. <a href="#/mercadillo/${ev.id}">Prepara qué te llevas</a> para ver lo que queda en el puesto.</div>` : ''}

        <div class="pos-body">
          <div class="pos-grid">
            ${products
              .map((p) => {
                const l = left(p);
                return `<button class="pos-item ${l <= 0 ? 'out' : ''}" data-act="add" data-id="${p.id}">
                  <span class="pos-name">${esc(p.name)}</span>
                  <span class="pos-price">${money(p.price)}</span>
                  <span class="pos-left">${l <= 0 ? 'Agotado' : `Quedan ${num(l)}`}</span>
                  ${inCart(p.id) ? `<span class="pos-count">${num(inCart(p.id))}</span>` : ''}
                </button>`;
              })
              .join('')}
            <button class="pos-item special" data-act="custom"><span class="pos-name">Importe libre</span><span class="pos-left">Encargo, pieza suelta…</span></button>
            <button class="pos-item special donate" data-act="donation"><span class="pos-name">❤ Donativo</span><span class="pos-left">100% para la causa</span></button>
          </div>

          <aside class="pos-cart">
            ${
              cart.lines.length
                ? `<ul class="cart-lines">${cart.lines
                    .map(
                      (l, i) => `<li>
                      <span class="cl-name">${esc(l.name)}<small>${money(l.price)}</small></span>
                      <span class="cl-qty"><button class="icon-btn sm" data-act="minus" data-id="${i}" aria-label="Quitar uno">−</button>${num(l.qty)}<button class="icon-btn sm" data-act="plus" data-id="${i}" aria-label="Añadir uno">+</button></span>
                      <span class="cl-total">${money(l.qty * l.price)}</span>
                    </li>`
                    )
                    .join('')}
                    ${cart.discount ? `<li class="muted"><span class="cl-name">Descuento</span><span></span><span class="cl-total">−${money(cart.discount)}</span></li>` : ''}
                  </ul>
                  <div class="row between cart-tools"><button class="btn ghost sm" data-act="discount">Descuento</button><button class="btn ghost sm" data-act="clear">Vaciar</button></div>`
                : '<p class="muted cart-empty">Toca un producto para añadirlo</p>'
            }
            <div class="cart-total"><span>Total</span><strong>${money(total)}</strong></div>
            <div class="pay-buttons">
              <button class="btn pay cash" data-act="pay" data-id="efectivo" ${cart.lines.length ? '' : 'disabled'}>💶 Efectivo</button>
              <button class="btn pay bizum" data-act="pay" data-id="bizum" ${cart.lines.length ? '' : 'disabled'}>📱 Bizum</button>
              <button class="btn pay card" data-act="pay" data-id="tarjeta" ${cart.lines.length ? '' : 'disabled'}>💳 Tarjeta</button>
            </div>
            ${
              recent.length
                ? `<details class="recent"><summary>Últimas ventas</summary><ul class="list">${recent
                    .map(
                      (s) => `<li><div><strong>${esc(s.items.map((i) => (i.qty > 1 ? `${num(i.qty)}× ` : '') + i.name).join(', '))}</strong>
                      <small>${esc(time(s.createdAt))} · ${esc(Store.PAYMENTS[s.payment])}</small></div>
                      <span class="row gap"><span class="amount">${money(s.total)}</span><button class="icon-btn sm" data-act="undo" data-id="${s.id}" aria-label="Anular">✕</button></span></li>`
                    )
                    .join('')}</ul></details>`
                : ''
            }
          </aside>
        </div>
      </div>`;

    function addLine(line) {
      const same = cart.lines.find((l) => l.productId && l.productId === line.productId);
      if (same) same.qty++;
      else cart.lines.push({ qty: 1, ...line });
      App.refresh();
    }

    function checkout(payment) {
      const sale = Store.addSale({ channel: 'mercadillo', eventId: ev.id, payment, items: cart.lines, discount: cart.discount });
      carts[ev.id] = { lines: [], discount: 0 };
      if (navigator.vibrate) navigator.vibrate(40);
      UI.toast(`✔ ${money(sale.total)} · ${Store.PAYMENTS[payment]}`, {
        label: 'Deshacer',
        run() {
          Store.deleteSale(sale.id);
          UI.toast('Venta anulada');
          App.refresh();
        },
      });
      App.refresh();
    }

    function amountModal(title, { concept = true, quick = [], donation = false }) {
      UI.modal({
        title,
        submitText: 'Añadir',
        body: `<div class="form-grid">
          ${concept ? '<label class="span-2">Concepto<input name="name" placeholder="Ej. Vinilo personalizado"></label>' : ''}
          <label class="span-2">Importe (€)<input type="number" name="amount" min="0.01" step="0.01" inputmode="decimal" required autofocus></label>
        </div>
        ${quick.length ? `<div class="quick">${quick.map((q) => `<button type="button" class="btn ghost" data-q="${q}">${money(q)}</button>`).join('')}</div>` : ''}`,
        onMount(form) {
          form.querySelectorAll('[data-q]').forEach((b) => (b.onclick = () => (form.amount.value = b.dataset.q) && form.requestSubmit()));
        },
        onSubmit(d) {
          addLine({ productId: null, name: donation ? 'Donativo' : d.name || 'Venta libre', price: Store.r2(d.amount), donation });
        },
      });
    }

    UI.bind(el, {
      add(pid) {
        const p = Store.product(pid);
        if (left(p) <= 0 && !confirm(`Según tus cuentas no quedan "${p.name}". ¿Añadir igualmente?`)) return;
        addLine({ productId: p.id, name: p.name, price: p.price });
      },
      custom: () => amountModal('Importe libre', { quick: [3, 5, 10, 15] }),
      donation: () => amountModal('Donativo', { concept: false, quick: [1, 2, 5, 10, 20], donation: true }),
      plus(i) {
        cart.lines[+i].qty++;
        App.refresh();
      },
      minus(i) {
        const l = cart.lines[+i];
        if (--l.qty <= 0) cart.lines.splice(+i, 1);
        App.refresh();
      },
      clear() {
        carts[ev.id] = { lines: [], discount: 0 };
        App.refresh();
      },
      discount() {
        UI.modal({
          title: 'Descuento',
          submitText: 'Aplicar',
          body: `<label>Importe a descontar (€)<input type="number" name="d" min="0" step="0.01" inputmode="decimal" value="${cart.discount || ''}" autofocus></label>`,
          onSubmit({ d }) {
            cart.discount = Math.min(Store.r2(d), cart.lines.reduce((a, l) => a + l.qty * l.price, 0));
            App.refresh();
          },
        });
      },
      pay(method) {
        if (method !== 'efectivo') return checkout(method);
        const bills = [5, 10, 20, 50].filter((b) => b > total);
        UI.modal({
          title: `Cobrar ${money(total)} en efectivo`,
          submitText: 'Cobrado',
          body: `<label>Me entrega (€)<input type="number" name="given" step="0.01" min="0" inputmode="decimal" placeholder="${total.toFixed(2)}" autofocus></label>
            <div class="quick"><button type="button" class="btn ghost" data-g="${total}">Justo</button>${bills.map((b) => `<button type="button" class="btn ghost" data-g="${b}">${money(b)}</button>`).join('')}</div>
            <div class="change">Cambio: <strong id="change">—</strong></div>`,
          onMount(form) {
            const out = form.querySelector('#change');
            const upd = () => {
              const g = +form.given.value;
              out.textContent = !form.given.value ? '—' : g < total ? `Faltan ${money(total - g)}` : money(g - total);
              out.className = g && g < total ? 'text-red' : '';
            };
            form.given.oninput = upd;
            form.querySelectorAll('[data-g]').forEach(
              (b) =>
                (b.onclick = () => {
                  form.given.value = b.dataset.g;
                  upd();
                })
            );
          },
          onSubmit({ given }) {
            if (given && +given < total) {
              UI.toast('El importe entregado no llega al total');
              return false;
            }
            checkout('efectivo');
          },
        });
      },
      undo(sid) {
        if (confirm('¿Anular esta venta?')) {
          Store.deleteSale(sid);
          App.refresh();
        }
      },
    });
  });
})();
