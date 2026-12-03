'use strict';
/* Utilidades de interfaz: formato, modales, avisos, editor de líneas. */
const UI = (() => {
  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fmtMoney = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
  const fmtNum = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });
  const money = (n) => fmtMoney.format(+n || 0);
  const num = (n) => fmtNum.format(+n || 0);
  const date = (iso, opts = { day: 'numeric', month: 'short', year: 'numeric' }) =>
    iso ? new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString('es-ES', opts) : '';
  const longDate = (iso) => date(iso, { weekday: 'long', day: 'numeric', month: 'long' });
  const time = (iso) => new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  const options = (map, selected) =>
    Object.entries(map)
      .map(([v, l]) => `<option value="${esc(v)}" ${v === selected ? 'selected' : ''}>${esc(l)}</option>`)
      .join('');

  /* Delegación de clics: elementos con data-act="nombre" data-id="..." */
  function bind(el, handlers) {
    el.onclick = (e) => {
      const t = e.target.closest('[data-act]');
      if (t && el.contains(t) && handlers[t.dataset.act]) {
        e.preventDefault();
        handlers[t.dataset.act](t.dataset.id, t, e);
      }
    };
  }

  let toastTimer;
  function toast(msg, action) {
    const t = document.getElementById('toast');
    t.innerHTML = `<span>${esc(msg)}</span>` + (action ? `<button type="button">${esc(action.label)}</button>` : '');
    if (action)
      t.querySelector('button').onclick = () => {
        t.classList.remove('show');
        action.run();
      };
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), action ? 7000 : 2500);
  }

  function modal({ title, body, submitText = 'Guardar', onSubmit, onMount, wide = false, danger = false, cancelText = 'Cancelar' }) {
    const dlg = document.createElement('dialog');
    dlg.className = 'modal' + (wide ? ' wide' : '');
    dlg.innerHTML = `<form>
      <header><h2>${esc(title)}</h2><button type="button" class="icon-btn" data-close aria-label="Cerrar">✕</button></header>
      <div class="modal-body">${body}</div>
      <footer>
        <button type="button" class="btn ghost" data-close>${esc(cancelText)}</button>
        ${onSubmit ? `<button class="btn ${danger ? 'danger' : 'primary'}" type="submit">${esc(submitText)}</button>` : ''}
      </footer></form>`;
    document.body.appendChild(dlg);
    const form = dlg.querySelector('form');
    const close = () => {
      dlg.close();
      dlg.remove();
    };
    dlg.addEventListener('cancel', (e) => {
      e.preventDefault();
      close();
    });
    dlg.querySelectorAll('[data-close]').forEach((b) => (b.onclick = close));
    form.onsubmit = (e) => {
      e.preventDefault();
      if (!onSubmit) return close();
      const data = Object.fromEntries(new FormData(form));
      if (onSubmit(data, form) !== false) close();
    };
    dlg.showModal();
    if (onMount) onMount(form, close);
    return { dlg, form, close };
  }

  /* Editor de líneas para ventas y presupuestos */
  function itemsEditor(root, initial, { onChange } = {}) {
    const products = Store.state.products;
    let rows = initial && initial.length ? initial.map((i) => ({ ...i })) : [{ productId: '', name: '', qty: 1, price: 0 }];
    const productOptions = (sel) =>
      `<option value="">✎ Concepto libre</option>` +
      [
        ['producto', 'Productos'],
        ['material', 'Materiales'],
      ]
        .map(([t, label]) => {
          const ps = products.filter((p) => p.type === t).sort((a, b) => a.name.localeCompare(b.name));
          return ps.length
            ? `<optgroup label="${label}">${ps
                .map((p) => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${esc(p.name)} · stock ${num(p.stock)}</option>`)
                .join('')}</optgroup>`
            : '';
        })
        .join('');

    const total = () => rows.reduce((a, r) => a + (+r.qty || 0) * (+r.price || 0), 0);

    function render() {
      root.innerHTML = `
        <div class="items">
          <div class="item-row head"><span>Producto</span><span>Descripción</span><span>Cant.</span><span>Precio</span><span>Importe</span><span></span></div>
          ${rows
            .map(
              (r, i) => `<div class="item-row" data-i="${i}">
              <select data-f="productId" aria-label="Producto">${productOptions(r.productId)}</select>
              <input data-f="name" placeholder="Descripción" value="${esc(r.name)}" aria-label="Descripción">
              <input data-f="qty" type="number" step="any" min="0" inputmode="decimal" value="${esc(r.qty)}" aria-label="Cantidad">
              <input data-f="price" type="number" step="0.01" min="0" inputmode="decimal" value="${esc(r.price)}" aria-label="Precio unidad">
              <span class="line-total">${money(r.qty * r.price)}</span>
              <button type="button" class="icon-btn" data-del aria-label="Quitar línea">✕</button>
            </div>`
            )
            .join('')}
        </div>
        <button type="button" class="btn ghost sm" data-add>+ Añadir línea</button>`;
      onChange && onChange(total());
    }

    root.addEventListener('input', (e) => {
      const row = e.target.closest('.item-row');
      const f = e.target.dataset.f;
      if (!row || !f || f === 'productId') return;
      const r = rows[+row.dataset.i];
      r[f] = f === 'name' ? e.target.value : e.target.value === '' ? '' : +e.target.value;
      row.querySelector('.line-total').textContent = money((+r.qty || 0) * (+r.price || 0));
      onChange && onChange(total());
    });
    root.addEventListener('change', (e) => {
      if (e.target.dataset.f !== 'productId') return;
      const r = rows[+e.target.closest('.item-row').dataset.i];
      const p = Store.product(e.target.value);
      r.productId = p ? p.id : '';
      if (p) {
        r.name = p.name;
        r.price = p.price;
      }
      render();
    });
    root.addEventListener('click', (e) => {
      if (e.target.closest('[data-add]')) {
        rows.push({ productId: '', name: '', qty: 1, price: 0 });
        render();
        root.querySelector('.item-row:last-child select').focus();
      } else if (e.target.closest('[data-del]')) {
        rows.splice(+e.target.closest('.item-row').dataset.i, 1);
        if (!rows.length) rows.push({ productId: '', name: '', qty: 1, price: 0 });
        render();
      }
    });
    render();
    return {
      getItems: () => rows.filter((r) => (r.name || '').trim() && +r.qty > 0),
      total,
    };
  }

  function download(filename, content, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type }));
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function csv(rows) {
    return '﻿' + rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
  }

  function print(html) {
    const area = document.getElementById('print-area');
    area.innerHTML = html;
    document.body.classList.add('printing');
    const done = () => {
      document.body.classList.remove('printing');
      area.innerHTML = '';
      window.removeEventListener('afterprint', done);
    };
    window.addEventListener('afterprint', done);
    window.print();
  }

  const empty = (icon, text, extra = '') => `<div class="empty"><div class="empty-icon">${icon}</div><p>${text}</p>${extra}</div>`;

  return { esc, money, num, date, longDate, time, options, bind, toast, modal, itemsEditor, download, csv, print, empty };
})();
