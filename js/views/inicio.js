'use strict';
App.view('inicio', (el) => {
  const { esc, money, num, date, longDate, time } = UI;
  const s = Store.state;
  const t = Store.today();
  const month = t.slice(0, 7);
  const sum = (arr) => arr.reduce((a, x) => a + x.total, 0);
  const salesToday = s.sales.filter((x) => x.date === t);
  const salesMonth = s.sales.filter((x) => x.date.startsWith(month));
  const low = s.products.filter((p) => p.stock <= p.minStock).sort((a, b) => a.stock - b.stock);
  const openQuotes = s.quotes.filter((q) => q.status === 'enviado' || q.status === 'borrador');
  const nextEvent = s.events.filter((e) => e.status !== 'cerrado' && e.date >= t).sort((a, b) => a.date.localeCompare(b.date))[0];
  const recent = [...s.sales].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6);

  let eventCard = '';
  if (nextEvent) {
    const days = Store.daysBetween(t, nextEvent.date);
    const allocated = Object.values(nextEvent.allocations || {}).reduce((a, n) => a + (+n || 0), 0);
    const when = days === 0 ? '¡Es hoy!' : days === 1 ? 'Mañana' : `Faltan ${days} días`;
    eventCard = `
      <section class="event-banner ${days === 0 ? 'today' : ''}">
        <div>
          <div class="eyebrow">Próximo mercadillo · ${esc(when)}</div>
          <h2>${esc(nextEvent.name)}</h2>
          <p>${esc(longDate(nextEvent.date))}${nextEvent.location ? ' · ' + esc(nextEvent.location) : ''}</p>
          <p class="small">${allocated ? `Llevas preparadas ${num(allocated)} unidades` : 'Aún no has preparado qué productos llevas'}</p>
        </div>
        <div class="banner-actions">
          <a class="btn ${days === 0 ? 'ghost-light' : 'light'}" href="#/mercadillo/${nextEvent.id}">Preparar</a>
          <a class="btn ${days === 0 ? 'light' : 'ghost-light'}" href="#/tpv/${nextEvent.id}">Abrir caja</a>
        </div>
      </section>`;
  }

  const onboarding = !s.products.length
    ? `<section class="card onboarding">
        <h2>Bienvenida a tu panel</h2>
        <p>Empieza dando de alta tus productos (tazas, camisetas, vinilos…) y los materiales que usas con la Cricut.</p>
        <div class="row gap">
          <a class="btn primary" href="#/stock">Añadir productos</a>
          <button class="btn ghost" data-act="sample">Cargar datos de ejemplo</button>
        </div>
      </section>`
    : '';

  el.innerHTML = `
    <div class="page-head"><h1>Inicio</h1><span class="muted">${esc(longDate(t))}</span></div>
    ${eventCard}
    ${onboarding}
    <div class="kpis">
      <div class="kpi"><span>Ventas de hoy</span><strong>${money(sum(salesToday))}</strong><small>${salesToday.length} ventas</small></div>
      <div class="kpi"><span>Ventas del mes</span><strong>${money(sum(salesMonth))}</strong><small>${salesMonth.length} ventas</small></div>
      <div class="kpi"><span>Presupuestos abiertos</span><strong>${money(sum(openQuotes))}</strong><small>${openQuotes.length} pendientes</small></div>
      <div class="kpi ${low.length ? 'warn' : ''}"><span>Stock bajo</span><strong>${low.length}</strong><small>artículos</small></div>
    </div>
    <div class="grid-2">
      <section class="card">
        <div class="card-head"><h2>Últimas ventas</h2><a href="#/ventas" class="link">Ver todas</a></div>
        ${
          recent.length
            ? `<ul class="list">${recent
                .map(
                  (x) => `<li><div><strong>${esc(x.items.map((i) => i.name).join(', ') || 'Venta')}</strong>
                  <small>${esc(date(x.date))} · ${esc(time(x.createdAt))} · ${esc(Store.CHANNELS[x.channel] || x.channel)}</small></div>
                  <span class="amount">${money(x.total)}</span></li>`
                )
                .join('')}</ul>`
            : UI.empty('🧾', 'Todavía no hay ventas.', '<a class="btn primary sm" href="#/ventas">Registrar venta</a>')
        }
      </section>
      <section class="card">
        <div class="card-head"><h2>Reponer</h2><a href="#/stock" class="link">Ir a stock</a></div>
        ${
          low.length
            ? `<ul class="list">${low
                .slice(0, 8)
                .map(
                  (p) => `<li><div><strong>${esc(p.name)}</strong><small>${p.type === 'material' ? 'Material' : 'Producto'} · mínimo ${num(p.minStock)} ${esc(p.unit)}</small></div>
                  <span class="badge ${p.stock <= 0 ? 'red' : 'amber'}">${num(p.stock)} ${esc(p.unit)}</span></li>`
                )
                .join('')}</ul>`
            : UI.empty('✅', 'Todo el stock está por encima del mínimo.')
        }
      </section>
    </div>`;

  UI.bind(el, {
    sample() {
      Store.loadSample();
      UI.toast('Datos de ejemplo cargados');
      App.refresh();
    },
  });
});
