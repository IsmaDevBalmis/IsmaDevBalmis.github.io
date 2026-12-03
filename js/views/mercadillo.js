'use strict';
(() => {
  const { esc, money, num, date, longDate, time, options } = UI;
  const STATUS = { preparacion: 'En preparación', abierto: 'En curso', cerrado: 'Cerrado' };

  function eventForm(ev = {}) {
    return `
      <input type="hidden" name="id" value="${esc(ev.id || '')}">
      <div class="form-grid">
        <label class="span-2">Nombre<input name="name" required value="${esc(ev.name || 'Mercadillo benéfico')}"></label>
        <label>Fecha<input type="date" name="date" required value="${esc(ev.date || Store.today())}"></label>
        <label>Horario<input name="time" value="${esc(ev.time || '')}" placeholder="10:00 – 14:00"></label>
        <label class="span-2">Lugar<input name="location" value="${esc(ev.location || '')}"></label>
        <label>Cambio inicial en caja (€)<input type="number" name="cashFloat" min="0" step="0.01" inputmode="decimal" value="${esc(ev.cashFloat ?? 50)}"></label>
        <label>Causa / entidad beneficiaria<input name="cause" value="${esc(ev.cause || '')}" placeholder="Ej. Asociación…"></label>
        <label>% que se dona<input type="number" name="donationPct" min="0" max="100" step="1" value="${esc(ev.donationPct ?? 100)}"></label>
        <label>Calculado sobre<select name="donationBase">${options(
          { ventas: 'Lo vendido (ingresos)', beneficio: 'El beneficio (ventas − coste − gastos)' },
          ev.donationBase || 'ventas'
        )}</select></label>
        <label class="span-2">Notas<textarea name="notes" rows="2" placeholder="Mesa, carpa, qué llevar…">${esc(ev.notes || '')}</textarea></label>
      </div>
      <p class="muted small">Los donativos sueltos (sin producto) se suman siempre al 100% a la donación.</p>`;
  }

  function openEvent(ev) {
    UI.modal({
      title: ev ? 'Editar mercadillo' : 'Nuevo mercadillo',
      body: eventForm(ev),
      onSubmit(data) {
        const saved = Store.upsertEvent(data);
        UI.toast('Mercadillo guardado');
        if (!ev) App.go(`#/mercadillo/${saved.id}`);
        else App.refresh();
      },
    });
  }

  /* ---------- Listado ---------- */
  function listView(el) {
    const t = Store.today();
    const events = [...Store.state.events].sort((a, b) => b.date.localeCompare(a.date));
    el.innerHTML = `
      <div class="page-head"><h1>Mercadillos</h1><button class="btn primary" data-act="new">+ Nuevo mercadillo</button></div>
      ${
        events.length
          ? `<div class="cards">${events
              .map((ev) => {
                const st = Store.eventStats(ev);
                const days = Store.daysBetween(t, ev.date);
                const when = ev.status === 'cerrado' ? '' : days === 0 ? '¡Hoy!' : days > 0 ? `en ${days} días` : 'pasado';
                return `<a class="card event-card" href="#/mercadillo/${ev.id}">
                  <div class="row between"><span class="badge ev-${ev.status}">${esc(STATUS[ev.status])}</span><small class="muted">${esc(when)}</small></div>
                  <h2>${esc(ev.name)}</h2>
                  <p class="muted">${esc(longDate(ev.date))}${ev.location ? ' · ' + esc(ev.location) : ''}</p>
                  <div class="row between"><span>${st.count} ventas · ${money(st.revenue)}</span><span class="text-accent">A donar ${money(st.toDonate)}</span></div>
                </a>`;
              })
              .join('')}</div>`
          : UI.empty('🎪', 'No tienes mercadillos creados.')
      }`;
    UI.bind(el, { new: () => openEvent(null) });
  }

  /* ---------- Detalle ---------- */
  function detailView(el, ev) {
    const st = Store.eventStats(ev);
    const products = Store.state.products.filter((p) => p.type === 'producto').sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
    const alloc = ev.allocations || {};
    const counted = ev.counted || {};
    const takenUnits = Object.values(alloc).reduce((a, n) => a + (+n || 0), 0);
    const takenValue = products.reduce((a, p) => a + (+alloc[p.id] || 0) * p.price, 0);
    const stallRows = Store.state.products.filter((p) => +alloc[p.id] > 0 || st.perProduct[p.id]);
    const closed = ev.status === 'cerrado';
    const days = Store.daysBetween(Store.today(), ev.date);
    const sales = [...st.sales].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const top = Object.entries(st.perProduct)
      .map(([id, v]) => ({ p: Store.product(id), ...v }))
      .filter((x) => x.p)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    el.innerHTML = `
      <a class="back" href="#/mercadillo">← Mercadillos</a>
      <div class="page-head">
        <div>
          <h1>${esc(ev.name)} <span class="badge ev-${ev.status}">${esc(STATUS[ev.status])}</span></h1>
          <p class="muted">${esc(longDate(ev.date))}${ev.time ? ' · ' + esc(ev.time) : ''}${ev.location ? ' · ' + esc(ev.location) : ''}${ev.cause ? ' · A beneficio de ' + esc(ev.cause) : ''}</p>
        </div>
        <div class="row gap wrap">
          <button class="btn ghost" data-act="edit">Editar</button>
          <button class="btn ghost" data-act="print">Imprimir resumen</button>
          ${closed ? '' : `<a class="btn primary big" href="#/tpv/${ev.id}">Abrir caja (TPV)</a>`}
        </div>
      </div>

      ${closed ? '<div class="notice">Este mercadillo está cerrado. Puedes reabrirlo al final de la página si necesitas corregir algo.</div>' : ''}
      ${!closed && days > 0 && !takenUnits ? `<div class="notice">Faltan ${days} días. Empieza por el paso 1: marca qué productos y cuántas unidades te llevas.</div>` : ''}

      <div class="kpis">
        <div class="kpi"><span>Vendido</span><strong>${money(st.revenue)}</strong><small>${st.count} ventas · ${num(st.units)} uds</small></div>
        <div class="kpi"><span>Beneficio estimado</span><strong>${money(st.profit)}</strong><small>coste ${money(st.cogs)} · gastos ${money(st.expenses)}</small></div>
        <div class="kpi"><span>Efectivo esperado en caja</span><strong>${money(st.expectedCash)}</strong><small>incluye ${money(ev.cashFloat)} de cambio</small></div>
        <div class="kpi accent"><span>A donar</span><strong>${money(st.toDonate)}</strong><small>${num(ev.donationPct)}% de ${ev.donationBase === 'beneficio' ? 'beneficio' : 'ventas'}${st.donations ? ` + ${money(st.donations)} donativos` : ''}</small></div>
      </div>

      <section class="card">
        <div class="card-head"><h2>1 · Qué me llevo</h2><span class="muted small">${num(takenUnits)} uds · ${money(takenValue)} a PVP</span></div>
        ${
          products.length
            ? `<div class="row gap wrap mb">
                <button class="btn ghost sm" data-act="allocAll" ${closed ? 'disabled' : ''}>Llevar todo el stock</button>
                <button class="btn ghost sm" data-act="allocClear" ${closed ? 'disabled' : ''}>Vaciar</button>
              </div>
              <div class="table-wrap"><table class="table">
                <thead><tr><th>Producto</th><th class="num">En stock</th><th class="num">PVP</th><th class="num">Me llevo</th></tr></thead>
                <tbody>${products
                  .map(
                    (p) => `<tr class="${+alloc[p.id] > 0 ? 'selected' : ''}">
                    <td>${esc(p.name)}<small class="block muted">${esc(p.category)}</small></td>
                    <td class="num">${num(p.stock)}</td>
                    <td class="num">${money(p.price)}</td>
                    <td class="num"><input class="qty-input" type="number" min="0" step="1" inputmode="numeric" id="alloc-${p.id}" data-alloc="${p.id}" value="${esc(alloc[p.id] || '')}" placeholder="0" ${closed ? 'disabled' : ''} aria-label="Unidades que llevo de ${esc(p.name)}"></td>
                  </tr>`
                  )
                  .join('')}</tbody></table></div>`
            : UI.empty('🎁', 'Primero da de alta tus productos en Stock.', '<a class="btn primary sm" href="#/stock">Ir a Stock</a>')
        }
      </section>

      <div class="grid-2">
        <section class="card">
          <h2>2 · Caja</h2>
          <table class="table compact"><tbody>
            <tr><td>Cambio inicial</td><td class="num">${money(ev.cashFloat)}</td></tr>
            <tr><td>Ventas en efectivo</td><td class="num">${money(st.byPayment.efectivo)}</td></tr>
            <tr><td>Gastos pagados de la caja</td><td class="num">−${money(st.expensesCash)}</td></tr>
            <tr class="strong"><td>Efectivo que debería haber</td><td class="num">${money(st.expectedCash)}</td></tr>
            <tr><td>Bizum</td><td class="num">${money(st.byPayment.bizum)}</td></tr>
            <tr><td>Tarjeta</td><td class="num">${money(st.byPayment.tarjeta)}</td></tr>
          </tbody></table>
          <label class="mt">Efectivo contado al cerrar (€)
            <input type="number" step="0.01" min="0" inputmode="decimal" id="counted-cash" value="${esc(ev.countedCash ?? '')}" placeholder="Cuenta la caja y escribe el total">
          </label>
          ${
            st.cashDiff == null
              ? ''
              : `<p class="cash-diff ${Math.abs(st.cashDiff) < 0.01 ? 'ok' : st.cashDiff > 0 ? 'over' : 'under'}">${
                  Math.abs(st.cashDiff) < 0.01 ? '✔ La caja cuadra' : st.cashDiff > 0 ? `Sobran ${money(st.cashDiff)}` : `Faltan ${money(-st.cashDiff)}`
                }</p>`
          }
        </section>

        <section class="card">
          <div class="card-head"><h2>3 · Gastos</h2><button class="btn ghost sm" data-act="addExpense">+ Gasto</button></div>
          ${
            (ev.expenses || []).length
              ? `<ul class="list">${ev.expenses
                  .map(
                    (x) => `<li><div><strong>${esc(x.concept)}</strong><small>${x.fromCash ? 'Pagado con la caja' : 'Pagado aparte'}</small></div>
                    <span class="row gap"><span class="amount">${money(x.amount)}</span><button class="icon-btn" data-act="delExpense" data-id="${x.id}" aria-label="Eliminar gasto">✕</button></span></li>`
                  )
                  .join('')}</ul>`
              : '<p class="muted small">Puesto, material de embalaje, comida… Si no hay gastos, déjalo vacío.</p>'
          }
          ${top.length ? `<h3 class="mt">Lo más vendido</h3><ul class="list">${top.map((x) => `<li><span>${esc(x.p.name)}</span><span class="muted">${num(x.sold)} uds · ${money(x.revenue)}</span></li>`).join('')}</ul>` : ''}
        </section>
      </div>

      <section class="card">
        <div class="card-head"><h2>4 · Recuento del puesto</h2><span class="muted small">Al recoger, cuenta lo que vuelve a casa</span></div>
        ${
          stallRows.length
            ? `<div class="table-wrap"><table class="table">
              <thead><tr><th>Producto</th><th class="num">Llevé</th><th class="num">Vendido</th><th class="num">Deberían quedar</th><th class="num">Contado</th><th class="num">Diferencia</th></tr></thead>
              <tbody>${stallRows
                .map((p) => {
                  const taken = +alloc[p.id] || 0;
                  const sold = st.perProduct[p.id] ? st.perProduct[p.id].sold : 0;
                  const expected = taken - sold;
                  const c = counted[p.id];
                  const has = c !== undefined && c !== '';
                  const diff = has ? +c - expected : null;
                  return `<tr>
                    <td>${esc(p.name)}</td><td class="num">${num(taken)}</td><td class="num">${num(sold)}</td>
                    <td class="num">${num(expected)}</td>
                    <td class="num"><input class="qty-input" type="number" min="0" step="1" inputmode="numeric" id="count-${p.id}" data-count="${p.id}" value="${esc(has ? c : '')}" aria-label="Contado de ${esc(p.name)}"></td>
                    <td class="num">${diff == null ? '—' : diff === 0 ? '<span class="text-green">✔</span>' : `<span class="text-red">${diff > 0 ? '+' : ''}${num(diff)}</span>`}</td>
                  </tr>`;
                })
                .join('')}</tbody></table></div>
              <p class="muted small">Una diferencia negativa suele ser una venta sin apuntar o un regalo. Puedes corregir el stock desde la sección Stock.</p>`
            : '<p class="muted small">Aparecerá cuando marques qué te llevas o registres ventas.</p>'
        }
      </section>

      <section class="card">
        <div class="card-head"><h2>Ventas del mercadillo</h2><span class="muted small">${st.count} ventas</span></div>
        ${
          sales.length
            ? `<ul class="list">${sales
                .map(
                  (s) => `<li><div><strong>${esc(s.items.map((i) => (i.qty > 1 ? `${num(i.qty)}× ` : '') + i.name).join(', '))}</strong>
                  <small>${esc(time(s.createdAt))} · ${esc(Store.PAYMENTS[s.payment])}</small></div>
                  <span class="row gap"><span class="amount">${money(s.total)}</span><button class="icon-btn" data-act="delSale" data-id="${s.id}" aria-label="Anular venta">✕</button></span></li>`
                )
                .join('')}</ul>`
            : '<p class="muted small">Las ventas que hagas desde la caja (TPV) aparecerán aquí.</p>'
        }
      </section>

      <section class="card">
        <h2>5 · Cierre</h2>
        ${
          closed
            ? `<p>Mercadillo cerrado. Recaudación: <strong>${money(st.revenue)}</strong> · A donar: <strong>${money(st.toDonate)}</strong>.</p>
               <button class="btn ghost" data-act="reopen">Reabrir</button>`
            : `<p class="muted">Cuando termines, cuenta la caja (paso 2) y lo que vuelve (paso 4) y cierra el mercadillo.</p>
               <div class="row gap wrap"><button class="btn primary" data-act="close">Cerrar mercadillo</button>
               <button class="btn danger ghost" data-act="delete">Eliminar mercadillo</button></div>`
        }
      </section>`;

    el.onchange = (e) => {
      const t = e.target;
      if (t.dataset.alloc) {
        Store.updateEvent(ev.id, { allocations: { ...alloc, [t.dataset.alloc]: Math.max(0, +t.value || 0) } });
      } else if (t.dataset.count) {
        Store.updateEvent(ev.id, { counted: { ...counted, [t.dataset.count]: t.value === '' ? '' : +t.value } });
      } else if (t.id === 'counted-cash') {
        Store.updateEvent(ev.id, { countedCash: t.value === '' ? null : +t.value });
      } else return;
      App.refresh();
    };

    UI.bind(el, {
      edit: () => openEvent(ev),
      print: () => printSummary(ev),
      allocAll() {
        const a = {};
        products.forEach((p) => p.stock > 0 && (a[p.id] = p.stock));
        Store.updateEvent(ev.id, { allocations: a });
        App.refresh();
      },
      allocClear() {
        if (confirm('¿Vaciar la lista de lo que te llevas?')) {
          Store.updateEvent(ev.id, { allocations: {} });
          App.refresh();
        }
      },
      addExpense() {
        UI.modal({
          title: 'Añadir gasto',
          body: `<div class="form-grid">
            <label class="span-2">Concepto<input name="concept" required placeholder="Ej. Cuota del puesto"></label>
            <label>Importe (€)<input type="number" name="amount" min="0" step="0.01" inputmode="decimal" required></label>
            <label class="check"><input type="checkbox" name="fromCash" checked> Pagado con el dinero de la caja</label>
          </div>`,
          onSubmit(d) {
            Store.updateEvent(ev.id, { expenses: [...(ev.expenses || []), { id: Store.uid(), concept: d.concept, amount: Store.r2(d.amount), fromCash: 'fromCash' in d }] });
            App.refresh();
          },
        });
      },
      delExpense(id) {
        Store.updateEvent(ev.id, { expenses: ev.expenses.filter((x) => x.id !== id) });
        App.refresh();
      },
      delSale(id) {
        if (confirm('¿Anular esta venta? El stock se devolverá.')) {
          Store.deleteSale(id);
          App.refresh();
        }
      },
      close() {
        if (ev.countedCash == null && !confirm('Aún no has anotado el efectivo contado. ¿Cerrar igualmente?')) return;
        Store.updateEvent(ev.id, { status: 'cerrado' });
        UI.toast('Mercadillo cerrado. ¡Buen trabajo!');
        App.refresh();
      },
      reopen() {
        Store.updateEvent(ev.id, { status: 'abierto' });
        App.refresh();
      },
      delete() {
        if (confirm('¿Eliminar el mercadillo? Las ventas se conservan pero dejarán de estar asociadas a él.')) {
          Store.deleteEvent(ev.id);
          App.go('#/mercadillo');
        }
      },
    });
  }

  function printSummary(ev) {
    const st = Store.eventStats(ev);
    const rows = Object.entries(st.perProduct)
      .map(([id, v]) => ({ p: Store.product(id), ...v }))
      .filter((x) => x.p)
      .sort((a, b) => b.revenue - a.revenue);
    UI.print(`<div class="doc">
      <div class="doc-head"><div><div class="doc-brand">${esc(Store.state.settings.businessName)}</div><div>${esc(ev.name)}</div>
        <div>${esc(longDate(ev.date))}${ev.location ? ' · ' + esc(ev.location) : ''}</div></div>
        <div class="doc-meta"><h1>RESUMEN</h1>${ev.cause ? `<div>A beneficio de: ${esc(ev.cause)}</div>` : ''}</div></div>
      <table class="doc-totals wide">
        <tr><td>Número de ventas</td><td>${st.count}</td></tr>
        <tr><td>Unidades vendidas</td><td>${num(st.units)}</td></tr>
        <tr><td>Efectivo</td><td>${money(st.byPayment.efectivo)}</td></tr>
        <tr><td>Bizum</td><td>${money(st.byPayment.bizum)}</td></tr>
        <tr><td>Tarjeta</td><td>${money(st.byPayment.tarjeta)}</td></tr>
        <tr class="grand"><td>Total recaudado</td><td>${money(st.revenue)}</td></tr>
        <tr><td>Donativos sueltos</td><td>${money(st.donations)}</td></tr>
        <tr><td>Coste de material</td><td>${money(st.cogs)}</td></tr>
        <tr><td>Gastos</td><td>${money(st.expenses)}</td></tr>
        <tr><td>Beneficio</td><td>${money(st.profit)}</td></tr>
        <tr class="grand"><td>A donar (${num(ev.donationPct)}% de ${ev.donationBase === 'beneficio' ? 'beneficio' : 'ventas'} + donativos)</td><td>${money(st.toDonate)}</td></tr>
        <tr><td>Efectivo esperado / contado</td><td>${money(st.expectedCash)} / ${ev.countedCash == null ? '—' : money(ev.countedCash)}</td></tr>
      </table>
      ${rows.length ? `<table class="doc-table"><thead><tr><th>Producto</th><th class="num">Uds</th><th class="num">Importe</th></tr></thead>
        <tbody>${rows.map((x) => `<tr><td>${esc(x.p.name)}</td><td class="num">${num(x.sold)}</td><td class="num">${money(x.revenue)}</td></tr>`).join('')}</tbody></table>` : ''}
    </div>`);
  }

  App.view('mercadillo', (el, [id]) => {
    if (!id) return listView(el);
    const ev = Store.event(id);
    if (!ev) {
      el.innerHTML = UI.empty('🤔', 'No se encuentra este mercadillo.', '<a class="btn primary sm" href="#/mercadillo">Volver</a>');
      return;
    }
    detailView(el, ev);
  });
})();
