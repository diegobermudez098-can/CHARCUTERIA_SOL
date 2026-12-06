# Charcutería Doña Sol

Aplicación web para administrar el negocio (productos, inventario, ventas, caja, gastos, fiados y abonos, reportes)
y una **tienda pública** donde los clientes consultan el catálogo y envían pedidos.

[Abrir Charcutería Doña Sol](https://charcuteriasol.netlify.app)

Tecnologías usadas. React, TypeScript, Vite, Tailwind CSS, React Router, Supabase (PostgreSQL, Auth y RLS) y Vitest.

## Funcionalidades implementadas
- **Acceso.** Inicio y cierre de sesión con Supabase Auth. Las cuentas internas tienen los mismos permisos y cada operación guarda quién la hizo. El administrador crea o invita a los usuarios desde Supabase.
- **Productos e inventario:** por peso (gramos) o unidad, categorías, activar/desactivar (sin borrado físico), stock mínimo, entradas, ajustes con motivo, historial de movimientos.
- **Venta rápida:** varios productos, descuento validado (no supera el subtotal), efectivo / transferencia / fiado / combinado, comprobante, protección contra doble envío, anulación con motivo que revierte stock y pagos.
- **Clientes:** historial de compras, deudas, abonos (nunca superiores al saldo), reversión trazable de abonos.
- **Caja:** apertura con fondo, retiros e ingresos manuales, cierre con efectivo esperado vs. contado. Separa lo vendido, lo recibido y lo pendiente.
- **Gastos:** por categoría y medio de pago, descuentan de caja.
- **Pedidos:** la tienda pública (`/tienda`) guarda pedidos; el personal los gestiona en **Pedidos** y los convierte en venta solo al cobrarlos. Consulta de estado por enlace secreto (`/pedido/<token>`). Enlace a WhatsApp (solo abre el chat; no envía ni confirma nada).
- **Reportes:** ventas, recibido por medio de pago, fiados, abonos, por cobrar, productos más vendidos, existencias y stock bajo, costo estimado, ganancia bruta y resultado estimado. Exportación a CSV (ventas, más vendidos, existencias).
- **Auditoría:** historial de solo consulta de acciones importantes.
- **Caja local instalable:** después de entrar con conexión y cargar el catálogo, puedes recuperar el carrito, guardar pedidos presenciales y cobrar en efectivo sin internet. Al recuperar conexión con **Vender** abierto, se envían los cobros pendientes.

## Cómo usar la caja

1. Entra con tu cuenta y abre el turno en **Caja** con el fondo inicial.
2. Abre **Vender**, busca un producto y agrégalo. En celular, toca **Venta** para editar cantidades y ver el total. Toca **Productos** para seguir agregando artículos. En PC, el catálogo y la venta aparecen lado a lado.
3. Elige el medio de pago y pulsa **Cobrar**. Para preparar un pedido presencial antes de cobrarlo, usa **Guardar como pedido**, indica el nombre y agrega una nota si la necesitas.
4. En **Pedidos de este equipo**, puedes marcar un pedido como listo y volver a abrirlo para cobrarlo. Los pedidos de la tienda web se gestionan desde **Pedidos** en el menú.
5. Antes de cerrar el turno, revisa en **Vender** si quedan cobros por sincronizar. En **Caja**, compara el efectivo esperado con el efectivo contado. Consulta **Reportes** para revisar ventas, gastos y utilidad estimada.

## Uso sin internet

- El modo sin internet está pensado para un equipo de caja. Usa el mismo navegador y cuenta. Los pedidos presenciales guardados quedan en ese equipo hasta cobrarlos. Borrar los datos del sitio elimina los pendientes locales.
- Si vuelve la conexión mientras estás en **Vender**, se reintenta la sincronización automáticamente. También puedes pulsar **Reintentar sincronización**. La fecha y el turno en el servidor corresponden al momento de sincronización.
- La primera entrada, los fiados, las transferencias, los pedidos de la tienda web, la edición del inventario y los reportes requieren conexión. Si caduca la sesión, vuelve a entrar en línea con la misma cuenta para retomar los pendientes.

## Límites de la tienda pública

- La entrega a domicilio: el costo se muestra al cliente, pero la venta registra solo los productos; el domicilio se cobra aparte.
- El pedido no reserva stock: la disponibilidad se revalida al convertirlo en venta.
- Un pago de pedido en línea no existe: el pago se acuerda con el negocio.
- Cambiar el estado de un pedido a mano no avisa al cliente automáticamente.

## Instalación local
1. `npm install`
2. Copia `.env.example` a `.env` y completa `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (Supabase > Project Settings > API).
3. `npm run dev`
4. Verificaciones: `npm run typecheck` · `npm test` · `npm run build`

## Configurar Supabase
1. Crea un proyecto en supabase.com.
2. En *SQL Editor* ejecuta **en orden** los archivos de `supabase/migrations/`: `0001` a `0006`.
3. *Authentication > Providers > Email*: desactiva **Allow new users to sign up** (solo cuentas por invitación).
4. *Authentication > Users > Add user*: crea el primer usuario interno (correo y contraseña). Repite por cada persona.
5. *Authentication > URL Configuration*: pon la URL de tu sitio desplegado como *Site URL*.
6. Entra a la app, ve a **Ajustes** y completa nombre, WhatsApp (con indicativo, ej. `573001234567`), dirección y domicilio.
7. Verificación opcional de reglas de negocio: ejecuta `supabase/tests/escenarios.sql` en el SQL Editor (termina en ROLLBACK, no deja datos).
8. **Nunca** uses la clave `service_role` en el frontend ni la subas a GitHub.

## Publicar en Netlify

1. Sube el cambio a una rama de GitHub y abre un pull request hacia `main`.
2. Para revisar el cambio, abre **Deploy Preview** desde el pull request. Confirma qué base de datos usa la vista previa antes de registrar una venta de prueba.
3. Fusiona el pull request para publicar el cambio en el sitio principal cuando Netlify esté conectado a `main`.

La compilación usa `npm run build` y publica la carpeta `dist`. Netlify necesita las variables `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` en los entornos que abras. El archivo `public/_redirects` permite acceder directamente a las rutas de React Router.

Rutas principales. `/tienda` para el catálogo público, `/ingresar` para el personal y `/` para la caja.

## Decisiones de diseño (documentadas)
- Dinero en pesos COP enteros; peso en gramos enteros. Precio por kg: `total = round(precio × gramos / 1000)`.
- Costo de ventas = costo registrado al momento de la venta (un solo criterio, sin mezclar).
- Ganancia bruta estimada = ventas completadas − costo; resultado estimado = ganancia bruta − gastos del período. Los abonos no se cuentan como ventas.
- Una venta fiada con abonos vigentes no se anula hasta revertir los abonos (con motivo).
- Los movimientos de caja se ligan a la caja abierta; si no hay caja abierta quedan sin turno.
- La caja sin internet calcula con el catálogo guardado. Al sincronizar, el servidor vuelve a validar precios, existencias y totales en una transacción.

Más información en [Seguridad](docs/SEGURIDAD.md), [Copias de seguridad](docs/COPIAS_DE_SEGURIDAD.md) e [Informe de pruebas](docs/INFORME_PRUEBAS.md).
