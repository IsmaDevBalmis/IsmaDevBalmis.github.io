'use strict';
(() => {
  const { esc, money, num, date, options } = UI;
  let filterStatus = '';

  function openQuote(q) {
    const st = Store.state.settings;
    const d = q ? q.date : Store.today();
    let editor;
    const { form } = UI.modal({
      title: q ? `Presupuesto ${q.number}` : 'Nuevo presupuesto',
      wide: true,
      body: `
        <input type="hidden" name="id" value="${esc(q ? q.id : '')}">
        <div class="form-grid cols-4">
          <label class="span-2">Cliente<input name="customer" required value="${esc(q ? q.customer : '')}" placeholder="Nombre o empresa"></label>
          <label class="span-2">Contacto<input name="contact" value="${esc(q ? q.contact : '')}" placeholder="Teléfono o email"></label>
          <label>Fecha<input type="date" name="date" value="${esc(d)}" required></label>
          <label>Válido hasta<input type="date" name="validUntil" value="${esc(q ? q.validUntil : Store.addDays(d, +st.quoteValidityDays || 15))}"></label>
          <label>Estado<select name="status">${options(Store.QUOTE_STATUS, q ? q.status : 'borrador')}</select></label>
        </div>
        <div id="quote-items"></div>
        <div class="form-grid cols-4 totals-row">
          <label>Descuento (€)<input type="number" name="discount" step="0.01" min="0" inputmode="decimal" value="${esc(q ? q.discount : 0)}"></label>
          <label class="span-2">Notas para el cliente<textarea name="notes" rows="2" placeholder="Medidas, colores, plazo de entrega…">${esc(q ? q.notes : '')}</textarea></label>
          <div class="total-box"><span>Total (IVA incl.)</span><strong id="quote-total">0 €</strong></div>
        </div>`,
      onSubmit(data) {
        const items = editor.getItems();
        if (!items.length) {
          UI.toast('Añade al menos una línea');
          return false;
        }
        const saved = Store.upsertQuote({ ...data, items });
        UI.toast(`Presupuesto ${saved.number} guardado`);
        App.refresh();
      },
    });
    const totalEl = form.querySelector('#quote-total');
    const update = () => (totalEl.textContent = money(editor.total() - (+form.discount.value || 0)));
    editor = UI.itemsEditor(form.querySelector('#quote-items'), q ? q.items : [], { onChange: update });
    form.discount.oninput = update;
  }

  function printQuote(q) {
    const st = Store.state.settings;
    const vat = +st.vat || 0;
    const base = q.total / (1 + vat / 100);
    UI.print(`
      <div class="doc">
        <div class="doc-head">
          <div>
            <div class="doc-brand">${esc(st.businessName)}</div>
            <div>${esc(st.address)}</div>
            <div>${esc([st.phone, st.email].filter(Boolean).join(' · '))}</div>
            ${st.taxId ? `<div>NIF: ${esc(st.taxId)}</div>` : ''}
          </div>
          <div class="doc-meta">
            <h1>PRESUPUESTO</h1>
            <div>Nº <strong>${esc(q.number)}</strong></div>
            <div>Fecha: ${esc(date(q.date))}</div>
            <div>Válido hasta: ${esc(date(q.validUntil))}</div>
          </div>
        </div>
        <div class="doc-client"><span>Cliente</span><strong>${esc(q.customer)}</strong>${q.contact ? `<div>${esc(q.contact)}</div>` : ''}</div>
        <table class="doc-table">
          <thead><tr><th>Concepto</th><th class="num">Cant.</th><th class="num">Precio</th><th class="num">Importe</th></tr></thead>
          <tbody>${q.items.map((i) => `<tr><td>${esc(i.name)}</td><td class="num">${num(i.qty)}</td><td class="num">${money(i.price)}</td><td class="num">${money(i.qty * i.price)}</td></tr>`).join('')}</tbody>
        </table>
        <table class="doc-totals">
          <tr><td>Subtotal</td><td>${money(Store.subtotal(q.items))}</td></tr>
          ${q.discount ? `<tr><td>Descuento</td><td>−${money(q.discount)}</td></tr>` : ''}
          ${vat ? `<tr class="muted"><td>Base imponible</td><td>${money(base)}</td></tr><tr class="muted"><td>IVA ${num(vat)}%</td><td>${money(q.total - base)}</td></tr>` : ''}
          <tr class="grand"><td>TOTAL</td><td>${money(q.total)}</td></tr>
        </table>
        ${q.notes ? `<div class="doc-notes">${esc(q.notes).replace(/\n/g, '<br>')}</div>` : ''}
        <div class="doc-foot">${esc(st.quoteFooter)}${st.iban ? `<br>Pago por transferencia: ${esc(st.iban)}` : ''}</div>
      </div>`);
  }

  function whatsapp(q) {
    const st = Store.state.settings;
    const lines = [
      `*Presupuesto ${q.number}* · ${st.businessName}`,
      `Para: ${q.customer}`,
      '',
      ...q.items.map((i) => `• ${num(i.qty)} × ${i.name} — ${money(i.qty * i.price)}`),
      q.discount ? `Descuento: −${money(q.discount)}` : '',
      `*Total: ${money(q.total)}* (IVA incl.)`,
      `Válido hasta el ${date(q.validUntil)}`,
      q.notes ? `\n${q.notes}` : '',
    ].filter((l) => l !== '');
    const phone = (q.contact || '').replace(/[^\d+]/g, '');
    const target = phone.length >= 9 ? (phone.startsWith('+') ? phone.slice(1) : phone.length === 9 ? '34' + phone : phone) : '';
    window.open(`https://wa.me/${target}?text=${encodeURIComponent(lines.join('\n'))}`, '_blank', 'noopener');
  }

  function convert(q) {
    UI.modal({
      title: `Convertir ${q.number} en venta`,
      submitText: 'Registrar venta',
      body: `<p>Se registrará una venta de <strong>${money(q.total)}</strong> a ${esc(q.customer)} y se descontará el stock de los productos incluidos.</p>
        <label>Forma de cobro<select name="payment">${options(Store.PAYMENTS, 'bizum')}</select></label>`,
      onSubmit({ payment }) {
        Store.quoteToSale(q.id, payment);
        UI.toast('Presupuesto aceptado y venta registrada');
        App.refresh();
      },
    });
  }

  App.view('presupuestos', (el) => {
    const all = Store.state.quotes;
    const t = Store.today();
    const list = all.filter((q) => !filterStatus || q.status === filterStatus).sort((a, b) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number));
    const sumBy = (s) => all.filter((q) => q.status === s).reduce((a, q) => a + q.total, 0);
    const decided = all.filter((q) => q.status === 'aceptado' || q.status === 'rechazado');
    const rate = decided.length ? Math.round((all.filter((q) => q.status === 'aceptado').length / decided.length) * 100) : null;

    el.innerHTML = `
      <div class="page-head"><h1>Presupuestos</h1><button class="btn primary" data-act="new">+ Nuevo presupuesto</button></div>
      <div class="kpis">
        <div class="kpi"><span>Pendientes de respuesta</span><strong>${money(sumBy('enviado'))}</strong></div>
        <div class="kpi"><span>En borrador</span><strong>${money(sumBy('borrador'))}</strong></div>
        <div class="kpi"><span>Aceptados</span><strong>${money(sumBy('aceptado'))}</strong></div>
        <div class="kpi"><span>Tasa de aceptación</span><strong>${rate == null ? '—' : rate + '%'}</strong></div>
      </div>
      <div class="toolbar">
        <div class="seg">
          <button class="${!filterStatus ? 'on' : ''}" data-act="filter" data-id="">Todos</button>
          ${Object.entries(Store.QUOTE_STATUS).map(([k, v]) => `<button class="${filterStatus === k ? 'on' : ''}" data-act="filter" data-id="${k}">${v}</button>`).join('')}
        </div>
      </div>
      ${
        list.length
          ? `<div class="table-wrap"><table class="table">
          <thead><tr><th>Nº</th><th>Cliente</th><th>Fecha</th><th>Estado</th><th class="num">Total</th><th></th></tr></thead>
          <tbody>${list
            .map((q) => {
              const expired = (q.status === 'enviado' || q.status === 'borrador') && q.validUntil < t;
              return `<tr>
                <td class="nowrap"><a href="#" data-act="edit" data-id="${q.id}"><strong>${esc(q.number)}</strong></a></td>
                <td>${esc(q.customer)}<small class="block muted">${esc(q.items.map((i) => i.name).join(', '))}</small></td>
                <td class="nowrap">${esc(date(q.date))}${expired ? '<small class="block text-red">Caducado</small>' : ''}</td>
                <td><span class="badge st-${q.status}">${esc(Store.QUOTE_STATUS[q.status])}</span></td>
                <td class="num strong">${money(q.total)}</td>
                <td class="actions nowrap">
                  <button class="icon-btn" data-act="print" data-id="${q.id}" title="Imprimir / PDF" aria-label="Imprimir o guardar PDF">🖨</button>
                  <button class="icon-btn" data-act="wa" data-id="${q.id}" title="Enviar por WhatsApp" aria-label="Enviar por WhatsApp">💬</button>
                  ${q.status !== 'aceptado' ? `<button class="btn ghost sm" data-act="convert" data-id="${q.id}">→ Venta</button>` : '<span class="small muted">Vendido</span>'}
                  <button class="icon-btn" data-act="dup" data-id="${q.id}" title="Duplicar" aria-label="Duplicar">⧉</button>
                  <button class="icon-btn" data-act="del" data-id="${q.id}" title="Eliminar" aria-label="Eliminar">🗑</button>
                </td></tr>`;
            })
            .join('')}</tbody></table></div>`
          : UI.empty('📝', 'No hay presupuestos.', '<button class="btn primary sm" data-act="new">+ Crear presupuesto</button>')
      }`;

    const find = (id) => all.find((q) => q.id === id);
    UI.bind(el, {
      new: () => openQuote(null),
      edit: (id) => openQuote(find(id)),
      print: (id) => printQuote(find(id)),
      wa: (id) => whatsapp(find(id)),
      convert: (id) => convert(find(id)),
      filter(id) {
        filterStatus = id;
        App.refresh();
      },
      dup(id) {
        const q = Store.duplicateQuote(id);
        UI.toast(`Duplicado como ${q.number}`);
        App.refresh();
      },
      del(id) {
        if (confirm('¿Eliminar este presupuesto?')) {
          Store.deleteQuote(id);
          App.refresh();
        }
      },
    });
  });
})();
