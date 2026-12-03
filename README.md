# VinklaWeb

App de gestión para un taller de vinilos con Cricut: stock, ventas, presupuestos y mercadillos.

## Qué incluye

- **Inicio**: ventas del día y del mes, presupuestos abiertos, avisos de stock bajo y cuenta atrás para el próximo mercadillo.
- **Stock**: productos (lo que vendes) y materiales (vinilo, transportador, soportes…), con coste, precio, margen, stock mínimo, entradas/salidas/recuentos e historial de movimientos.
- **Ventas**: alta con varias líneas, canal (tienda, online, encargo, mercadillo) y forma de cobro. Descuenta el stock automáticamente; si anulas una venta, el stock vuelve. Filtro por mes y exportación a CSV (Excel).
- **Presupuestos**: numeración automática (P2026-001…), estados, impresión o PDF con los datos del negocio y desglose de IVA, envío por WhatsApp, duplicar y convertir en venta.
- **Mercadillo**:
  1. *Qué me llevo*: unidades de cada producto que vas a llevar.
  2. *Caja (TPV)*: pantalla para el móvil con botones grandes, importe libre, donativos, descuentos, cobro en efectivo con cálculo del cambio, Bizum o tarjeta, y opción de deshacer.
  3. *Caja y gastos*: cambio inicial, efectivo que debería haber y diferencia con lo contado.
  4. *Recuento del puesto*: lo que debería volver frente a lo contado.
  5. *Donación*: % sobre ventas o sobre beneficio, más los donativos sueltos (siempre al 100%). Resumen imprimible.

## Uso

No hace falta instalar ni compilar nada: es HTML + CSS + JavaScript.

- **En local**: abre `index.html` en el navegador, o sirve la carpeta con `npx serve .` o `python3 -m http.server`.
- **En el móvil** (recomendado para el mercadillo): publícala con GitHub Pages (Settings → Pages → rama `main`), ábrela en el móvil y elige "Añadir a pantalla de inicio". Después funciona sin conexión.

## Datos

Todo se guarda en el navegador del dispositivo (`localStorage`). No hay servidor, así que los datos **no se sincronizan** entre el móvil y el ordenador. Para pasarlos de uno a otro, usa **Ajustes → Descargar copia** y **Restaurar copia**. Haz una copia antes y después del mercadillo.
