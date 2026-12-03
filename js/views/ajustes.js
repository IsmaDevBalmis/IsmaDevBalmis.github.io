'use strict';
App.view('ajustes', (el) => {
  const { esc } = UI;
  const st = Store.state.settings;
  const s = Store.state;
  const last = s.updatedAt ? `${UI.date(s.updatedAt)} ${UI.time(s.updatedAt)}` : '—';

  el.innerHTML = `
    <div class="page-head"><h1>Ajustes</h1></div>
    <form class="card" id="settings-form">
      <h2>Datos del negocio</h2>
      <p class="muted small">Aparecen en los presupuestos impresos.</p>
      <div class="form-grid">
        <label>Nombre comercial<input name="businessName" value="${esc(st.businessName)}" required></label>
        <label>NIF<input name="taxId" value="${esc(st.taxId)}"></label>
        <label class="span-2">Dirección<input name="address" value="${esc(st.address)}"></label>
        <label>Teléfono<input name="phone" value="${esc(st.phone)}"></label>
        <label>Email<input name="email" type="email" value="${esc(st.email)}"></label>
        <label class="span-2">IBAN (para pagos por transferencia)<input name="iban" value="${esc(st.iban)}"></label>
      </div>
      <h2>Presupuestos y stock</h2>
      <div class="form-grid">
        <label>IVA aplicado (%)<input name="vat" type="number" min="0" step="0.1" value="${esc(st.vat)}"></label>
        <label>Validez por defecto (días)<input name="quoteValidityDays" type="number" min="1" value="${esc(st.quoteValidityDays)}"></label>
        <label>Prefijo de numeración<input name="quotePrefix" value="${esc(st.quotePrefix)}"></label>
        <label>Siguiente número<input name="nextQuoteNumber" type="number" min="1" value="${esc(st.nextQuoteNumber)}"></label>
        <label>Stock mínimo por defecto<input name="lowStockDefault" type="number" min="0" value="${esc(st.lowStockDefault)}"></label>
        <label class="span-2">Pie de presupuesto<textarea name="quoteFooter" rows="2">${esc(st.quoteFooter)}</textarea></label>
      </div>
      <div class="row end"><button class="btn primary">Guardar ajustes</button></div>
    </form>

    <section class="card">
      <h2>Copia de seguridad</h2>
      <p class="muted small">Los datos se guardan solo en este dispositivo y navegador (última modificación: ${esc(last)}).
      Descarga una copia con frecuencia, sobre todo antes y después del mercadillo, y restáurala si cambias de móvil u ordenador.</p>
      <div class="row gap wrap">
        <button class="btn primary" data-act="export">Descargar copia (.json)</button>
        <label class="btn ghost file-btn">Restaurar copia…<input type="file" accept="application/json,.json" id="import-file" hidden></label>
      </div>
      <p class="small muted">${s.products.length} artículos · ${s.sales.length} ventas · ${s.quotes.length} presupuestos · ${s.events.length} mercadillos</p>
    </section>

    <section class="card danger-zone">
      <h2>Zona peligrosa</h2>
      <div class="row gap wrap">
        <button class="btn ghost" data-act="sample">Añadir productos de ejemplo</button>
        <button class="btn danger" data-act="reset">Borrar todos los datos</button>
      </div>
    </section>`;

  el.querySelector('#settings-form').onsubmit = (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    ['vat', 'quoteValidityDays', 'nextQuoteNumber', 'lowStockDefault'].forEach((k) => (d[k] = +d[k] || 0));
    Object.assign(st, d);
    Store.save();
    UI.toast('Ajustes guardados');
  };

  el.querySelector('#import-file').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (!confirm('Restaurar la copia sustituirá TODOS los datos actuales de este dispositivo. ¿Continuar?')) return;
    try {
      Store.importJSON(await file.text());
      UI.toast('Copia restaurada');
      App.refresh();
    } catch (err) {
      alert('No se pudo restaurar: ' + err.message);
    }
  };

  UI.bind(el, {
    export() {
      UI.download(`vinkla-copia-${Store.today()}.json`, Store.exportJSON(), 'application/json');
    },
    sample() {
      Store.loadSample();
      UI.toast('Productos de ejemplo añadidos');
      App.refresh();
    },
    reset() {
      if (confirm('¿Seguro? Se borrarán productos, ventas, presupuestos y mercadillos de este dispositivo.') && prompt('Escribe BORRAR para confirmar') === 'BORRAR') {
        Store.reset();
        UI.toast('Datos borrados');
        App.go('#/');
      }
    },
  });
});
