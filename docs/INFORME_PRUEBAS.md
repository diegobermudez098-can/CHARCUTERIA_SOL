# Informe de pruebas

Última revisión local el 6 de diciembre de 2026.

## Resultados verificados

| Prueba | Resultado |
| --- | --- |
| `npm test` | 26 pruebas aprobadas, incluidas cantidades por peso, pagos, CSV, persistencia y reintento de cobros. |
| `npm run build` | Compilación de TypeScript y Vite aprobada. |
| Caja en Chrome a 320, 390 y 1440 px | Búsqueda, selección, cantidades y total aptos para cada ancho. En celular se verificó que el carrito se conserve al cambiar de vista. Se usaron datos de prueba. |
| Caja sin internet en Chrome y PostgreSQL local | Se guardó un pedido de 500 g, se cerró y reabrió la app y se recuperó el cobro. Tras simular la pérdida de la respuesta del servidor y reintentar, quedó una venta por COP 12.000, se descontaron 500 g y se registró un ingreso de caja por el mismo importe. |
| Migraciones `0001`–`0006` y `supabase/tests/escenarios.sql` | Aprobadas en PostgreSQL local con un esquema de prueba para Supabase Auth. |

## Verificación antes de publicar

1. Ejecuta `npm ci`, `npm test` y `npm run build`.
2. En una vista previa conectada a un entorno de prueba, inicia sesión en el celular y agrega un producto por peso. Alterna entre **Productos** y **Venta** y comprueba que se mantengan la cantidad y el total.
3. Abre un turno de prueba, carga el catálogo y desconecta internet. Guarda un pedido, vuelve a abrir la app y registra un cobro en efectivo. Reconecta y comprueba que quede una sola venta en el historial, un solo descuento de inventario y un solo ingreso en caja.
4. En un proyecto Supabase de prueba con las migraciones aplicadas y sin caja abierta, ejecuta `supabase/tests/escenarios.sql`. Debe mostrar `TODAS LAS VERIFICACIONES PASARON` y terminar con `ROLLBACK`.
