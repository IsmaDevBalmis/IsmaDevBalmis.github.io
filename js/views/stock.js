'use strict';
(() => {
  const { esc, money, num, options } = UI;
  let tab = 'producto';

  function productForm(p = {}) {
    const isNew = !p.id;
    const type = p.type || tab;
    return `
      <input type="hidden" name="id" value="${esc(p.id || '')}">
      <div class="form-grid">
        <label class="span-2">Nombre<input name="name" required value="${esc(p.name || '')}" placeholder="Ej. Taza personalizada"></label>
        <label>Tipo<select name="type">${options({ producto: 'Producto (se vende)', material: 'Material (vinilo, soportes…)' }, type)}</select></label>
        <label>Categoría<input name="category" value="${esc(p.category || '')}" list="cats" placeholder="Ej. Textil"></label>
        <label>Referencia / SKU<input name="sku" value="${esc(p.sku || '')}"></label>
        <label>Unidad<select name="unit">${options(Store.UNITS, p.unit || 'ud')}</select></label>
        <label>${isNew ? 'Stock inicial' : 'Stock actual'}<input name="stock" type="number" step="any" inputmode="decimal" value="${esc(p.stock ?? 0)}"></label>
        <label>Stock mínimo (aviso)<input name="minStock" type="number" step="any" min="0" inputmode="decimal" value="${esc(p.minStock ?? Store.state.settings.lowStockDefault)}"></label>
        <label>Coste unidad (€)<input name="cost" type="number" step="0.01" min="0" inputmode="decimal" value="${esc(p.cost ?? '')}"></label>
        <label>Precio venta (€, IVA incl.)<input name="price" type="number" step="0.01" min="0" inputmode="decimal" value="${esc(p.price ?? '')}"></label>
        <label class="span-2">Notas<textarea name="notes" rows="2" placeholder="Colores, medidas, proveedor…">${esc(p.notes || '')}</textarea></label>
      </div>
      <datalist id="cats">${[...new Set(Store.state.products.map((x) => x.category).filter(Boolean))].map((c) => `<option value="${esc(c)}">`).join('')}</datalist>`;
  }

  function openProduct(p) {
    UI.modal({
      title: p ? 'Editar artículo' : 'Nuevo artículo',
      body: productForm(p),
      onSubmit(data) {
        Store.upsertProduct(data);
        UI.toast(p ? 'Artículo actualizado' : 'Artículo creado');
        tab = data.type;
        App.refresh();
      },
    });
  }

  function openAdjust(p) {
    UI.modal({
      title: `Mover stock · ${p.name}`,
      body: `
        <p class="muted">Stock actual: <strong>${num(p.stock)} ${esc(p.unit)}</strong></p>
        <div class="form-grid">
          <label>Movimiento<select name="kind">
            <option value="in">Entrada (compra / producción)</option>
            <option value="out">Salida (merma, regalo, uso)</option>
            <option value="set">Recuento: fijar cantidad exacta</option>
          </select></label>
          <label>Cantidad (${esc(p.unit)})<input name="qty" type="number" step="any" min="0" inputmode="decimal" required autofocus></label>
          <label class="span-2">Motivo<input name="reason" placeholder="Ej. Pedido proveedor, pieza estropeada…"></label>
        </div>`,
      submitText: 'Aplicar',
      onSubmit({ kind, qty, reason }) {
        const q = +qty;
        const delta = kind === 'in' ? q : kind === 'out' ? -q : q - p.stock;
        const label = { in: 'Entrada', out: 'Salida', set: 'Recuento' }[kind];
        Store.adjustStock(p.id, delta, reason ? `${label}: ${reason}` : label);
        UI.toast('Stock actualizado');
        App.refresh();
      },
    });
  }

  function openHistory(p) {
    const moves = Store.state.movements.filter((m) => m.productId === p.id).slice(-30).reverse();
    UI.modal({
      title: `Historial · ${p.name}`,
      cancelText: 'Cerrar',
      body: moves.length
        ? `<ul class="list">${moves
            .map(
              (m) => `<li><div><strong>${esc(m.reason)}</strong><small>${esc(UI.date(m.at))} · ${esc(UI.time(m.at))}</small></div>
              <span class="badge ${m.delta < 0 ? 'red' : 'green'}">${m.delta > 0 ? '+' : ''}${num(m.delta)}</span></li>`
            )
            .join('')}</ul>`
        : '<p class="muted">Sin movimientos.</p>',
    });
  }

  App.view('stock', (el) => {
    const all = Store.state.products;
    const list = all.filter((p) => p.type === tab).sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
    const value = list.reduce((a, p) => a + Math.max(0, p.stock) * p.cost, 0);
    const lowCount = list.filter((p) => p.stock <= p.minStock).length;
    const count = (t) => all.filter((p) => p.type === t).length;

    el.innerHTML = `
      <div class="page-head"><h1>Stock</h1><button class="btn primary" data-act="new">+ Nuevo artículo</button></div>
      <div class="toolbar">
        <div class="seg" role="tablist">
          <button class="${tab === 'producto' ? 'on' : ''}" data-act="tab" data-id="producto">Productos (${count('producto')})</button>
          <button class="${tab === 'material' ? 'on' : ''}" data-act="tab" data-id="material">Materiales (${count('material')})</button>
        </div>
        <input type="search" id="stock-q" placeholder="Buscar por nombre, categoría o ref…" aria-label="Buscar">
      </div>
      <p class="muted small">${list.length} artículos · valor a coste ${money(value)}${lowCount ? ` · <span class="text-amber">${lowCount} con stock bajo</span>` : ''}</p>
      ${
        list.length
          ? `<div class="table-wrap"><table class="table">
          <thead><tr><th>Artículo</th><th class="num">Stock</th><th class="num">Coste</th>${tab === 'producto' ? '<th class="num">Precio</th><th class="num">Margen</th>' : ''}<th></th></tr></thead>
          <tbody>${list
            .map((p) => {
              const margin = p.price ? Math.round(((p.price - p.cost) / p.price) * 100) : null;
              const cls = p.stock <= 0 ? 'red' : p.stock <= p.minStock ? 'amber' : 'green';
              return `<tr data-search="${esc((p.name + ' ' + p.category + ' ' + p.sku).toLowerCase())}">
                <td><strong>${esc(p.name)}</strong><small class="block muted">${esc([p.category, p.sku].filter(Boolean).join(' · '))}</small></td>
                <td class="num nowrap">
                  <button class="icon-btn sm" data-act="dec" data-id="${p.id}" aria-label="Restar uno">−</button>
                  <span class="badge ${cls}">${num(p.stock)} ${esc(p.unit)}</span>
                  <button class="icon-btn sm" data-act="inc" data-id="${p.id}" aria-label="Sumar uno">+</button>
                </td>
                <td class="num">${money(p.cost)}</td>
                ${tab === 'producto' ? `<td class="num">${money(p.price)}</td><td class="num">${margin == null ? '—' : margin + '%'}</td>` : ''}
                <td class="actions nowrap">
                  <button class="btn ghost sm" data-act="adjust" data-id="${p.id}">Mover</button>
                  <button class="icon-btn" data-act="history" data-id="${p.id}" title="Historial" aria-label="Historial">🕑</button>
                  <button class="icon-btn" data-act="edit" data-id="${p.id}" title="Editar" aria-label="Editar">✎</button>
                  <button class="icon-btn" data-act="del" data-id="${p.id}" title="Eliminar" aria-label="Eliminar">🗑</button>
                </td></tr>`;
            })
            .join('')}</tbody></table></div>`
          : UI.empty(
              tab === 'producto' ? '🎁' : '🧻',
              tab === 'producto' ? 'No tienes productos todavía.' : 'Añade aquí tus rollos de vinilo, papel transportador, soportes…',
              '<button class="btn primary sm" data-act="new">+ Añadir</button>'
            )
      }`;

    const search = el.querySelector('#stock-q');
    search.oninput = () => {
      const q = search.value.trim().toLowerCase();
      el.querySelectorAll('tbody tr').forEach((tr) => (tr.hidden = q && !tr.dataset.search.includes(q)));
    };

    UI.bind(el, {
      tab(id) {
        tab = id;
        App.refresh();
      },
      new: () => openProduct(null),
      edit: (id) => openProduct(Store.product(id)),
      adjust: (id) => openAdjust(Store.product(id)),
      history: (id) => openHistory(Store.product(id)),
      inc(id) {
        Store.adjustStock(id, 1, 'Ajuste rápido');
        App.refresh();
      },
      dec(id) {
        Store.adjustStock(id, -1, 'Ajuste rápido');
        App.refresh();
      },
      del(id) {
        const p = Store.product(id);
        if (confirm(`¿Eliminar "${p.name}"? Las ventas ya registradas se mantienen.`)) {
          Store.deleteProduct(id);
          UI.toast('Artículo eliminado');
          App.refresh();
        }
      },
    });
  });
})();
