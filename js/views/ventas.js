'use strict';
(() => {
  const { esc, money, date, time, options } = UI;
  let filterMonth = Store.today().slice(0, 7);
  let filterChannel = '';

  function openSale() {
    const events = Store.state.events.filter((e) => e.status !== 'cerrado');
    let editor;
    const { form } = UI.modal({
      title: 'Nueva venta',
      wide: true,
      submitText: 'Registrar venta',
      body: `
        <div class="form-grid cols-4">
          <label>Fecha<input type="date" name="date" value="${Store.today()}" required></label>
          <label>Canal<select name="channel">${options(Store.CHANNELS, 'tienda')}</select></label>
          <label class="event-field" hidden>Mercadillo<select name="eventId">${events.map((e) => `<option value="${e.id}">${esc(e.name)} · ${esc(date(e.date))}</option>`).join('')}</select></label>
          <label>Cobro<select name="payment">${options(Store.PAYMENTS, 'efectivo')}</select></label>
          <label>Cliente<input name="customer" placeholder="Opcional"></label>
        </div>
        <div id="sale-items"></div>
        <div class="form-grid cols-4 totals-row">
          <label>Descuento (€)<input type="number" name="discount" step="0.01" min="0" value="0" inputmode="decimal"></label>
          <label class="span-2">Notas<input name="notes" placeholder="Opcional"></label>
          <div class="total-box"><span>Total</span><strong id="sale-total">0 €</strong></div>
        </div>
        <p class="muted small">El stock de los productos seleccionados se descuenta automáticamente.</p>`,
      onSubmit(data) {
        const items = editor.getItems();
        if (!items.length) {
          UI.toast('Añade al menos una línea');
          return false;
        }
        if (data.channel !== 'mercadillo') data.eventId = null;
        const sale = Store.addSale({ ...data, items });
        UI.toast(`Venta registrada · ${money(sale.total)}`);
        App.refresh();
      },
    });
    const totalEl = form.querySelector('#sale-total');
    const update = () => (totalEl.textContent = money(editor.total() - (+form.discount.value || 0)));
    editor = UI.itemsEditor(form.querySelector('#sale-items'), [], { onChange: update });
    form.discount.oninput = update;
    form.channel.onchange = () => (form.querySelector('.event-field').hidden = form.channel.value !== 'mercadillo' || !events.length);
  }

  function showSale(s) {
    const ev = s.eventId && Store.event(s.eventId);
    UI.modal({
      title: `Venta · ${date(s.date)}`,
      cancelText: 'Cerrar',
      body: `
        <p class="muted">${esc(time(s.createdAt))} · ${esc(Store.CHANNELS[s.channel] || s.channel)}${ev ? ' · ' + esc(ev.name) : ''} · ${esc(Store.PAYMENTS[s.payment] || s.payment)}${s.customer ? ' · ' + esc(s.customer) : ''}</p>
        <table class="table compact"><tbody>
          ${s.items.map((i) => `<tr><td>${esc(i.name)}</td><td class="num">${UI.num(i.qty)} × ${money(i.price)}</td><td class="num">${money(i.qty * i.price)}</td></tr>`).join('')}
          ${s.discount ? `<tr><td colspan="2">Descuento</td><td class="num">−${money(s.discount)}</td></tr>` : ''}
          <tr class="strong"><td colspan="2">Total</td><td class="num">${money(s.total)}</td></tr>
        </tbody></table>
        ${s.notes ? `<p class="small">${esc(s.notes)}</p>` : ''}`,
    });
  }

  App.view('ventas', (el) => {
    const all = Store.state.sales;
    const list = all
      .filter((s) => (!filterMonth || s.date.startsWith(filterMonth)) && (!filterChannel || s.channel === filterChannel))
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
    const total = list.reduce((a, s) => a + s.total, 0);
    const cost = list.reduce((a, s) => a + s.items.reduce((b, i) => b + (i.donation ? 0 : i.qty * (i.cost || 0)), 0), 0);
    const byPay = {};
    list.forEach((s) => (byPay[s.payment] = (byPay[s.payment] || 0) + s.total));

    el.innerHTML = `
      <div class="page-head"><h1>Ventas</h1><button class="btn primary" data-act="new">+ Nueva venta</button></div>
      <div class="toolbar">
        <label class="inline">Mes <input type="month" id="f-month" value="${esc(filterMonth)}"></label>
        <label class="inline">Canal <select id="f-channel"><option value="">Todos</option>${options(Store.CHANNELS, filterChannel)}</select></label>
        <button class="btn ghost sm" data-act="all">Ver todo</button>
        <button class="btn ghost sm" data-act="csv" ${list.length ? '' : 'disabled'}>Exportar CSV</button>
      </div>
      <div class="kpis">
        <div class="kpi"><span>Facturado</span><strong>${money(total)}</strong><small>${list.length} ventas</small></div>
        <div class="kpi"><span>Margen bruto estimado</span><strong>${money(total - cost)}</strong><small>coste material ${money(cost)}</small></div>
        ${Object.entries(byPay)
          .map(([k, v]) => `<div class="kpi"><span>${esc(Store.PAYMENTS[k] || k)}</span><strong>${money(v)}</strong></div>`)
          .join('')}
      </div>
      ${
        list.length
          ? `<div class="table-wrap"><table class="table">
          <thead><tr><th>Fecha</th><th>Concepto</th><th>Canal</th><th>Cobro</th><th class="num">Total</th><th></th></tr></thead>
          <tbody>${list
            .map(
              (s) => `<tr>
              <td class="nowrap">${esc(date(s.date))}<small class="block muted">${esc(time(s.createdAt))}</small></td>
              <td><a href="#" data-act="show" data-id="${s.id}">${esc(s.items.map((i) => (i.qty > 1 ? `${UI.num(i.qty)}× ` : '') + i.name).join(', '))}</a>${s.customer ? `<small class="block muted">${esc(s.customer)}</small>` : ''}</td>
              <td><span class="badge ch-${esc(s.channel)}">${esc(Store.CHANNELS[s.channel] || s.channel)}</span></td>
              <td>${esc(Store.PAYMENTS[s.payment] || s.payment)}</td>
              <td class="num strong">${money(s.total)}</td>
              <td class="actions"><button class="icon-btn" data-act="del" data-id="${s.id}" title="Anular venta" aria-label="Anular venta">🗑</button></td>
            </tr>`
            )
            .join('')}</tbody></table></div>`
          : UI.empty('🧾', 'No hay ventas con estos filtros.')
      }`;

    el.querySelector('#f-month').onchange = (e) => {
      filterMonth = e.target.value;
      App.refresh();
    };
    el.querySelector('#f-channel').onchange = (e) => {
      filterChannel = e.target.value;
      App.refresh();
    };

    UI.bind(el, {
      new: openSale,
      show: (id) => showSale(all.find((s) => s.id === id)),
      all() {
        filterMonth = '';
        filterChannel = '';
        App.refresh();
      },
      del(id) {
        if (confirm('¿Anular esta venta? El stock de los productos se devolverá.')) {
          Store.deleteSale(id);
          UI.toast('Venta anulada');
          App.refresh();
        }
      },
      csv() {
        const rows = [['Fecha', 'Hora', 'Canal', 'Cliente', 'Cobro', 'Producto', 'Cantidad', 'Precio', 'Importe línea', 'Descuento venta', 'Total venta']];
        list.forEach((s) =>
          s.items.forEach((i, idx) =>
            rows.push([
              s.date,
              time(s.createdAt),
              Store.CHANNELS[s.channel] || s.channel,
              s.customer,
              Store.PAYMENTS[s.payment] || s.payment,
              i.name,
              String(i.qty).replace('.', ','),
              i.price.toFixed(2).replace('.', ','),
              (i.qty * i.price).toFixed(2).replace('.', ','),
              idx === 0 ? s.discount.toFixed(2).replace('.', ',') : '',
              idx === 0 ? s.total.toFixed(2).replace('.', ',') : '',
            ])
          )
        );
        UI.download(`ventas-${filterMonth || 'todas'}.csv`, UI.csv(rows), 'text/csv;charset=utf-8');
      },
    });
  });
})();
