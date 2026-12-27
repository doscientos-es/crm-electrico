# Renovaciones CRM MVP

## Permisos de comerciales

En **Ajustes → Equipo → Permisos**, propietarios y administradores pueden abrir
la ficha de un comercial y guardar sus permisos de **ver**, **crear** y **editar
clientes**. Sin configuración individual se conservan los tres permisos actuales.
Los comerciales siguen limitados a su cartera; las altas de comerciales se asignan
a sí mismos y no pueden reasignar clientes mediante este formulario o la API.

Desactivar «Ver clientes» también apaga crear y editar. Bloquea el panel de
clientes, fichas, resúmenes, contratos, renovaciones, incidencias, documentos,
búsquedas y datos relacionados en la agenda; los avisos personales, anuncios y
ajustes de apariencia siguen disponibles según los permisos de cada módulo.
La pestaña **Módulos** permite heredar el rol o guardar excepciones para
contratos, seguimiento de renovaciones, incidencias, documentos, agenda y anuncios.
Las liquidaciones propias requieren autorización expresa. Los administradores
conservan la gestión de las liquidaciones del equipo. Las opciones de impresión
y exportación controlan los botones de la aplicación.

Los cambios se aplican en PostgreSQL a las solicitudes posteriores al guardado.
Las sesiones abiertas refrescan perfil/permisos al enfocar la ventana y cada
15 segundos mientras está visible; un cambio cancela consultas, vacía la caché y
descarta formularios abiertos. Un archivo ya descargado o una URL firmada emitida
antes del cambio no se recupera: la URL conserva su vencimiento actual.

Antes de publicar este frontend, aplicar en orden las migraciones
`20261222150000_fix_document_storage_rls`, `20261227120000_commercial_customer_permissions`,
`20261227120001_commercial_module_permissions` y `20261227120002_enforce_commercial_portfolio`
que falten en el entorno. Confirmar que PostgREST reconoce la relación con `profiles`.
El login carga perfil y permisos conjuntamente; si esa consulta falla, muestra
«Perfil no disponible» en lugar de conservar autorizaciones anteriores.

La tabla `commercial_customer_permissions` conserva la última configuración,
fecha y administrador que la guardó. Solo se puede gestionar sobre comerciales
de la misma organización. Las reglas RLS existentes de cartera, organización y
suspensión se mantienen y se combinan con restricciones por operación.

Pruebas de base de datos en un Supabase **local y desechable**, una vez iniciado:

```bash
pnpm exec supabase test db
```

Incluye las pruebas de permisos de clientes, de módulos y de regresión de
documentos. No ejecutar los tests ni un reset sobre una base de producción.

Demo SPA para una empresa comercializadora/gestora que trabaja una cartera existente de clientes y necesita controlar renovaciones anuales.

El producto esta recortado al MVP real del cliente:

- base centralizada de clientes
- contratos y fechas de renovacion
- avisos automaticos a los 10 meses
- filtros y busqueda
- acceso por comercial
- documentos por cliente
- exportacion y backups

## Stack

- React 19 + TypeScript
- Vite SPA
- Tailwind CSS + componentes base
- Supabase preparado para auth, RLS y storage
- PWA con `vite-plugin-pwa`

## Ejecutar en local

```bash
npm install
npm run dev
```

La app funciona en modo demo local si no hay variables de Supabase. Los datos demo se guardan en `localStorage`.

## Variables Supabase

Copia `.env.example` a `.env`:

```bash
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

### Desarrollo aislado con Supabase local

El proyecto puede ejecutar Supabase por Docker sin usar datos, URL ni claves de
produccion. El archivo `.env.local` tiene prioridad sobre `.env` en Vite y esta
ignorado por Git.

```bash
pnpm install
pnpm supabase:start
pnpm db:local:env
pnpm dev
```

La primera ejecucion descarga los contenedores. Las migraciones y `seed.sql` se
aplican a la base local. Studio queda disponible en `http://127.0.0.1:57323`.

Comandos utiles:

```bash
pnpm supabase:status       # URL y estado de los servicios locales
pnpm db:local:reset        # reinicia solo la base local y reaplica migraciones/seed
pnpm supabase:stop         # detiene el stack sin eliminar sus datos locales
```

No ejecutes `supabase link`, `supabase db push` ni `supabase config push` para
trabajar en local: esos comandos pueden dirigirse a un proyecto remoto. Los
scripts `db:backup` y `db:restore` existentes siguen usando `.env`; reserva
`.env.local` y los comandos `db:local:*` para el entorno aislado.

## Comandos

```bash
npm run dev
npm run build
npm run preview
```

## Accesos demo

La demo arranca con login obligatorio. Hay exactamente 4 accesos:

- `Carlos Rivas` · `admin`
- `Marta Soler` · `sales`
- `Diego Paredes` · `sales`
- `Nuria Campos` · `sales`

Regla de permisos:

- `admin` ve toda la cartera
- cada `sales` solo ve sus clientes

## Datos demo

La demo trae una cartera creible para poder probar el negocio sin inventar registros a mano:

- 1 empresa
- 1 admin
- 3 comerciales
- 12 clientes
- mezcla de estados: `active`, `renewal_due`, `renewed`, `inactive`, `lost`
- contratos y renovaciones anuales repartidos entre comerciales
- documentos por cliente:
  - contrato
  - DNI o CIF
- backups automaticos en cada cambio

Ejemplos utiles en la demo:

- `Lucia Moreno`, `Comunidad Garbi`, `Casa Rural La Safor` y `Frutas Navarro` ya estan en ventana de renovacion
- `Residencial Turia 24` esta en baja
- `Clinica Nova Salut` esta perdida
- `Talleres Ferrer` y `Supermercado Alzira` aparecen como renovados

## Demo paso a paso

### 1. Probar login y permisos

1. Abre `/login`.
2. Entra como `Carlos Rivas`.
3. Ve a `/customers`.
4. Comprueba que ves toda la cartera.
5. Cierra sesion.
6. Entra como `Marta Soler`.
7. Vuelve a `/customers`.
8. Comprueba que solo ves sus clientes asignados.
9. Repite con `Diego Paredes` y `Nuria Campos`.

Resultado esperado:

- el admin ve todos los clientes
- cada comercial ve solo su cartera

### 2. Probar la cola de renovaciones

1. Entra como `Carlos Rivas`.
2. Abre `/renewals`.
3. Revisa los clientes pendientes.
4. Filtra por `Urgentes` o `Para contactar`.
5. Abre la ficha de `Lucia Moreno`.

Resultado esperado:

- la lista muestra clientes cuya renovacion ya esta en ventana de aviso
- en la ficha ves fecha de contrato, fecha de renovacion y fecha de aviso automatico

### 3. Probar filtros y busqueda de clientes

1. Ve a `/customers`.
2. Busca `Frutas`.
3. Filtra por `Renovacion pendiente`.
4. Filtra por un comercial concreto.

Resultado esperado:

- la tabla responde por nombre, DNI, empresa, telefono o email
- puedes aislar rapidamente activos, pendientes, renovados o perdidos

### 4. Probar alta manual de cliente

1. Desde `/customers`, pulsa `Nuevo cliente`.
2. Crea un cliente con:
   - nombre
   - empresa o particular
   - estado
   - fecha de contrato
   - fecha de renovacion
   - comercial
   - productos/servicios
3. Guarda.

Resultado esperado:

- el cliente aparece en la tabla
- queda asignado al comercial elegido
- el cambio genera backup automatico

### 5. Probar documentos

1. Abre `/documents`.
2. Selecciona un cliente.
3. Registra un `Contrato` o `DNI`.
4. Vuelve a la ficha del cliente.

Resultado esperado:

- el documento aparece en el listado general
- tambien aparece dentro de la ficha del cliente

### 6. Probar exportacion y backups

1. Entra en `/settings`.
2. Pulsa `Exportar CSV`.
3. Pulsa `Backup JSON`.
4. Revisa la tabla de backups recientes.

Resultado esperado:

- se descargan los ficheros de exportacion
- la tabla muestra snapshots automaticos con fecha y numero de clientes

### 7. Probar restauracion de demo

1. Crea o modifica algun cliente.
2. Ve a `/settings`.
3. Pulsa `Restaurar demo`.

Resultado esperado:

- la cartera vuelve al estado inicial
- el login sigue activo como punto de entrada

## Supabase

Migraciones disponibles:

```bash
supabase db push
```

Archivos:

- `supabase/migrations/0001_initial_schema.sql`: esquema base original
- `supabase/migrations/0002_rls_storage.sql`: RLS y buckets privados
- `supabase/migrations/0003_customer_renewal_mvp.sql`: columnas y vista del MVP de renovaciones

Buckets privados previstos:

- `contracts`
- `customer-documents`

## Estado actual

La app compila y la demo ya refleja el flujo real de negocio: cartera cerrada, seguimiento de renovaciones y control por comercial. El siguiente paso natural, si se quiere salir de demo, es conectar estas mismas vistas a Supabase Auth + tablas reales + notificaciones backend.

## Límites de subida de documentos

Antes de publicar una versión con la excepción para archivos de más de 10 MB, aplica la migración `20261221215300_document_upload_limits.sql` al Supabase del CRM. La migración configura el límite del bucket habitual y crea un bucket privado para las excepciones de propietarios y administradores.
