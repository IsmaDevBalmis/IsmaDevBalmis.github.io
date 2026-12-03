'use strict';
/* Capa de datos: todo se guarda en localStorage del navegador. */
const Store = (() => {
  const KEY = 'vinkla.data.v1';

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const r2 = (n) => Math.round((+n || 0) * 100) / 100;
  const isoDate = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const today = () => isoDate(new Date());
  const addDays = (iso, n) => {
    const d = new Date(iso + 'T12:00:00');
    d.setDate(d.getDate() + n);
    return isoDate(d);
  };
  const daysBetween = (a, b) =>
    Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000);

  const CHANNELS = { tienda: 'Tienda / directo', online: 'Online / RRSS', encargo: 'Encargo', mercadillo: 'Mercadillo' };
  const PAYMENTS = { efectivo: 'Efectivo', bizum: 'Bizum', tarjeta: 'Tarjeta', transferencia: 'Transferencia' };
  const QUOTE_STATUS = { borrador: 'Borrador', enviado: 'Enviado', aceptado: 'Aceptado', rechazado: 'Rechazado' };
  const UNITS = { ud: 'ud', m: 'm', hoja: 'hoja', rollo: 'rollo', pack: 'pack' };

  function blankEvent(over = {}) {
    return {
      id: uid(),
      name: 'Mercadillo',
      date: today(),
      time: '',
      location: '',
      cause: '',
      cashFloat: 50,
      donationPct: 100,
      donationBase: 'ventas',
      expenses: [],
      allocations: {},
      counted: {},
      countedCash: null,
      status: 'preparacion',
      notes: '',
      ...over,
    };
  }

  function blank() {
    return {
      version: 1,
      settings: {
        businessName: 'Vinkla',
        taxId: '',
        address: '',
        phone: '',
        email: '',
        iban: '',
        vat: 21,
        quoteValidityDays: 15,
        quotePrefix: 'P',
        nextQuoteNumber: 1,
        lowStockDefault: 3,
        quoteFooter: 'Precios con IVA incluido. Diseños personalizados: se enviará prueba antes de producir.',
      },
      products: [],
      sales: [],
      quotes: [],
      movements: [],
      events: [blankEvent({ name: 'Mercadillo benéfico', date: '2026-12-18' })],
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const d = JSON.parse(raw);
        const b = blank();
        return { ...b, ...d, settings: { ...b.settings, ...(d.settings || {}) } };
      }
    } catch (e) {
      console.error('Error leyendo datos', e);
    }
    return blank();
  }

  let state = load();

  function save() {
    state.updatedAt = new Date().toISOString();
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      alert('No se han podido guardar los datos: ' + e.message);
    }
  }

  /* ---------- Totales ---------- */
  const subtotal = (items) => r2(items.reduce((a, i) => a + (+i.qty || 0) * (+i.price || 0), 0));
  const totalOf = (doc) => r2(subtotal(doc.items) - (+doc.discount || 0));
  const cleanItems = (items) =>
    items
      .filter((i) => (i.name || i.productId) && +i.qty > 0)
      .map((i) => {
        const p = i.productId ? product(i.productId) : null;
        return {
          productId: p ? p.id : null,
          name: (i.name || (p && p.name) || 'Concepto').trim(),
          qty: +i.qty,
          price: r2(i.price),
          cost: p ? p.cost : r2(i.cost),
          donation: !!i.donation,
        };
      });

  /* ---------- Productos y stock ---------- */
  const product = (id) => state.products.find((p) => p.id === id);

  function moveStock(p, delta, reason, ref = null) {
    if (!p || !delta) return;
    p.stock = r2(p.stock + delta);
    state.movements.push({ id: uid(), at: new Date().toISOString(), productId: p.id, delta: r2(delta), reason, ref });
  }

  function upsertProduct(data) {
    const clean = {
      name: (data.name || '').trim(),
      type: data.type === 'material' ? 'material' : 'producto',
      category: (data.category || '').trim(),
      sku: (data.sku || '').trim(),
      unit: data.unit || 'ud',
      cost: r2(data.cost),
      price: r2(data.price),
      minStock: +data.minStock || 0,
      notes: data.notes || '',
    };
    let p = data.id ? product(data.id) : null;
    if (p) {
      Object.assign(p, clean);
      const target = r2(data.stock);
      if (target !== p.stock) moveStock(p, target - p.stock, 'Corrección manual');
    } else {
      p = { id: uid(), createdAt: new Date().toISOString(), stock: 0, ...clean };
      state.products.push(p);
      moveStock(p, r2(data.stock), 'Stock inicial');
    }
    save();
    return p;
  }

  function adjustStock(id, delta, reason) {
    moveStock(product(id), r2(delta), reason);
    save();
  }

  function deleteProduct(id) {
    state.products = state.products.filter((p) => p.id !== id);
    save();
  }

  /* ---------- Ventas ---------- */
  function addSale(data) {
    const sale = {
      id: uid(),
      createdAt: new Date().toISOString(),
      date: data.date || today(),
      channel: data.channel || 'tienda',
      eventId: data.eventId || null,
      customer: (data.customer || '').trim(),
      payment: data.payment || 'efectivo',
      discount: r2(data.discount),
      notes: data.notes || '',
      quoteId: data.quoteId || null,
      items: cleanItems(data.items),
    };
    sale.total = totalOf(sale);
    sale.items.forEach((i) => i.productId && moveStock(product(i.productId), -i.qty, 'Venta', sale.id));
    state.sales.push(sale);
    save();
    return sale;
  }

  function deleteSale(id) {
    const s = state.sales.find((x) => x.id === id);
    if (!s) return;
    s.items.forEach((i) => i.productId && moveStock(product(i.productId), i.qty, 'Venta anulada', s.id));
    state.sales = state.sales.filter((x) => x.id !== id);
    state.quotes.forEach((q) => {
      if (q.saleId === id) {
        q.saleId = null;
        q.status = 'enviado';
      }
    });
    save();
  }

  /* ---------- Presupuestos ---------- */
  function upsertQuote(data) {
    let q = data.id ? state.quotes.find((x) => x.id === data.id) : null;
    const date = data.date || today();
    if (!q) {
      const st = state.settings;
      q = {
        id: uid(),
        createdAt: new Date().toISOString(),
        number: `${st.quotePrefix}${date.slice(0, 4)}-${String(st.nextQuoteNumber).padStart(3, '0')}`,
        saleId: null,
      };
      st.nextQuoteNumber++;
      state.quotes.push(q);
    }
    Object.assign(q, {
      date,
      validUntil: data.validUntil || addDays(date, +state.settings.quoteValidityDays || 15),
      customer: (data.customer || '').trim(),
      contact: (data.contact || '').trim(),
      status: data.status || 'borrador',
      discount: r2(data.discount),
      notes: data.notes || '',
      items: cleanItems(data.items),
    });
    q.total = totalOf(q);
    save();
    return q;
  }

  function duplicateQuote(id) {
    const q = state.quotes.find((x) => x.id === id);
    if (!q) return null;
    return upsertQuote({ ...q, id: null, date: today(), validUntil: null, status: 'borrador' });
  }

  function deleteQuote(id) {
    state.quotes = state.quotes.filter((q) => q.id !== id);
    save();
  }

  function quoteToSale(id, payment) {
    const q = state.quotes.find((x) => x.id === id);
    if (!q) return null;
    const sale = addSale({
      channel: 'encargo',
      customer: q.customer,
      payment,
      discount: q.discount,
      items: q.items,
      notes: `Presupuesto ${q.number}`,
      quoteId: q.id,
    });
    q.status = 'aceptado';
    q.saleId = sale.id;
    save();
    return sale;
  }

  /* ---------- Mercadillos / eventos ---------- */
  const event = (id) => state.events.find((e) => e.id === id);

  function upsertEvent(data) {
    let ev = data.id ? event(data.id) : null;
    if (!ev) {
      ev = blankEvent();
      state.events.push(ev);
    }
    Object.assign(ev, {
      name: (data.name || 'Mercadillo').trim(),
      date: data.date || today(),
      time: data.time || '',
      location: (data.location || '').trim(),
      cause: (data.cause || '').trim(),
      cashFloat: r2(data.cashFloat),
      donationPct: Math.min(100, Math.max(0, +data.donationPct || 0)),
      donationBase: data.donationBase === 'beneficio' ? 'beneficio' : 'ventas',
      notes: data.notes || '',
    });
    save();
    return ev;
  }

  function updateEvent(id, patch) {
    const ev = event(id);
    if (!ev) return;
    Object.assign(ev, patch);
    save();
  }

  function deleteEvent(id) {
    state.events = state.events.filter((e) => e.id !== id);
    state.sales.forEach((s) => {
      if (s.eventId === id) s.eventId = null;
    });
    save();
  }

  function eventStats(ev) {
    const sales = state.sales.filter((s) => s.eventId === ev.id);
    const st = {
      sales,
      count: sales.length,
      revenue: 0,
      byPayment: { efectivo: 0, bizum: 0, tarjeta: 0, transferencia: 0 },
      donations: 0,
      productRevenue: 0,
      cogs: 0,
      units: 0,
      perProduct: {},
    };
    sales.forEach((s) => {
      st.revenue += s.total;
      st.byPayment[s.payment] = (st.byPayment[s.payment] || 0) + s.total;
      let prod = 0;
      s.items.forEach((i) => {
        const lt = i.qty * i.price;
        if (i.donation) {
          st.donations += lt;
          return;
        }
        prod += lt;
        st.cogs += i.qty * (i.cost || 0);
        st.units += i.qty;
        if (i.productId) {
          const pp = (st.perProduct[i.productId] ||= { sold: 0, revenue: 0 });
          pp.sold += i.qty;
          pp.revenue += lt;
        }
      });
      st.productRevenue += prod - (s.discount || 0);
    });
    st.expenses = (ev.expenses || []).reduce((a, x) => a + (+x.amount || 0), 0);
    st.expensesCash = (ev.expenses || []).filter((x) => x.fromCash).reduce((a, x) => a + (+x.amount || 0), 0);
    st.profit = st.productRevenue - st.cogs - st.expenses;
    st.donationBaseAmount = ev.donationBase === 'beneficio' ? Math.max(0, st.profit) : st.productRevenue;
    st.toDonate = st.donations + (st.donationBaseAmount * (+ev.donationPct || 0)) / 100;
    st.expectedCash = (+ev.cashFloat || 0) + st.byPayment.efectivo - st.expensesCash;
    st.cashDiff = ev.countedCash == null || ev.countedCash === '' ? null : +ev.countedCash - st.expectedCash;
    for (const k of ['revenue', 'donations', 'productRevenue', 'cogs', 'expenses', 'expensesCash', 'profit', 'donationBaseAmount', 'toDonate', 'expectedCash'])
      st[k] = r2(st[k]);
    if (st.cashDiff != null) st.cashDiff = r2(st.cashDiff);
    return st;
  }

  /* ---------- Copias de seguridad ---------- */
  const exportJSON = () => JSON.stringify(state, null, 2);

  function importJSON(text) {
    const d = JSON.parse(text);
    if (!d || !Array.isArray(d.products) || !Array.isArray(d.sales)) throw new Error('El archivo no parece una copia de Vinkla');
    localStorage.setItem(KEY, JSON.stringify(d));
    state = load();
  }

  function reset() {
    state = blank();
    save();
  }

  function loadSample() {
    const sample = [
      ['Vinilo decorativo pared "Home"', 'producto', 'Decoración', 'ud', 4.2, 18, 8, 3],
      ['Taza personalizada con nombre', 'producto', 'Tazas', 'ud', 3.1, 12, 15, 5],
      ['Camiseta vinilo textil adulto', 'producto', 'Textil', 'ud', 5.5, 16, 10, 4],
      ['Bolsa tote personalizada', 'producto', 'Textil', 'ud', 2.8, 10, 12, 4],
      ['Pack 10 pegatinas', 'producto', 'Pegatinas', 'pack', 0.9, 4, 30, 10],
      ['Llavero acrílico con vinilo', 'producto', 'Accesorios', 'ud', 0.8, 5, 25, 8],
      ['Vinilo permanente negro 30 cm', 'material', 'Vinilo adhesivo', 'm', 1.1, 0, 12, 3],
      ['Vinilo permanente blanco 30 cm', 'material', 'Vinilo adhesivo', 'm', 1.1, 0, 9, 3],
      ['Vinilo textil (HTV) negro', 'material', 'Vinilo textil', 'm', 3.4, 0, 4, 2],
      ['Papel transportador', 'material', 'Consumibles', 'm', 0.6, 0, 15, 5],
      ['Tazas blancas sublimables', 'material', 'Soportes', 'ud', 1.9, 0, 20, 6],
    ];
    sample.forEach(([name, type, category, unit, cost, price, stock, minStock]) =>
      upsertProduct({ name, type, category, unit, cost, price, stock, minStock })
    );
  }

  return {
    get state() {
      return state;
    },
    CHANNELS,
    PAYMENTS,
    QUOTE_STATUS,
    UNITS,
    uid,
    r2,
    today,
    addDays,
    daysBetween,
    subtotal,
    totalOf,
    save,
    product,
    upsertProduct,
    adjustStock,
    deleteProduct,
    addSale,
    deleteSale,
    upsertQuote,
    duplicateQuote,
    deleteQuote,
    quoteToSale,
    event,
    upsertEvent,
    updateEvent,
    deleteEvent,
    eventStats,
    exportJSON,
    importJSON,
    reset,
    loadSample,
  };
})();
