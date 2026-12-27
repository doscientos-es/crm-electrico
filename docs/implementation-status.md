# Permisos individuales de clientes — fase 1

## Alcance implementado

- Rama `feat/commercial-customer-permissions`, basada en `origin/main` (`44e8ebb`).
- Ficha modal desde Ajustes → Equipo → Permisos de cada comercial.
- Switches accesibles para ver, crear y editar, carga/error/reintento, cancelar y guardado explícito.
- Quitar lectura apaga crear/editar; reactivar lectura permite elegirlos de nuevo.
- Valores iniciales compatibles con las cuentas existentes; aislamiento por cartera.
- Persistencia en `commercial_customer_permissions`, con editor y fecha estampados en servidor.
- Restricciones de PostgreSQL por operación y lectura de datos/archivos relacionados.
- Guardas de rutas, navegación/buscador y formularios; permiso de editar aplicado a notas de clientes en renovaciones.
- Actualización de sesiones cada 15 segundos/enfoque, cancelación de consultas y limpieza de estado/caché al cambiar acceso.

## Decisiones

Se conserva React 19, React Router 7, Vite 8, TanStack Query y Supabase. Se usan el
diálogo Radix y los componentes existentes; no se incorporan dependencias ni se
migra el router, UI, PWA o configuración compartida. Los módulos de facturación
y publicación no aplican a esta fase.

Los permisos individuales solo ajustan comerciales. Administradores/propietarios
mantienen sus reglas y la suspensión general tiene prioridad. Las políticas
nuevas son restrictivas para combinarse con políticas permisivas históricas,
sin conceder acceso adicional a otras carteras. Los permisos de contratos,
documentos, exportación y reasignación no se hacen configurables en esta fase.

## Validación realizada

Entorno: Windows, Node 26.15.1, pnpm 9.15.2. Dependencias del lockfile instalado
con `pnpm install --frozen-lockfile`.

| Comprobación | Resultado |
| --- | --- |
| `pnpm exec vitest run --pool=threads --maxWorkers=1` | PASA: 31 archivos, 148 tests |
| `node --test scripts/import-excel.node-check.mjs` | PASA: 1 test de importación |
| `pnpm lint` | PASA: sin errores, 21 advertencias de hooks/Fast Refresh existentes |
| `pnpm build` | PASA: TypeScript, Vite y PWA; avisos de tamaño de bundle y Browserslist antiguo |
| Cadena completa de migraciones | PASA en PostgreSQL temporal 17.12 |
| `commercial_customer_permissions_test.sql` | PASA: 35 aserciones pgTAP |
| `document_storage_rls_test.sql` | PASA: 49 aserciones pgTAP de regresión |
| Revisión visual en navegador y smoke con Auth/PostgREST reales | NO EJECUTADO |
| Despliegue/migración de producción | NO EJECUTADO |

Los tests SQL se ejecutaron con un PostgreSQL portable aislado, verificado con
el SHA256 del distribuidor, y pgTAP de su fuente oficial. El bootstrap aporta
esquemas mínimos `auth`/`storage`, roles y lectura de claims equivalentes para
ejecutar todas las migraciones del repositorio. Prueba PostgreSQL/RLS reales,
pero no sustituye un smoke del stack Supabase con Auth, Storage y PostgREST.
Cada test SQL revierte sus fixtures con `ROLLBACK`. No se usaron datos reales.

El arranque inicial de Vitest con forks simultáneos agotó el tiempo de inicio de
workers en Windows; la ejecución completa con un único worker de threads pasó.
El repositorio no expone `quality`; se ejecutaron sus controles reales, sin
introducir un contrato nuevo de CI o relajar pruebas.

## Publicación y comprobación pendiente

1. En un entorno autorizado de Supabase, aplicar primero
   `20261227120000_commercial_customer_permissions.sql` y confirmar la relación
   PostgREST `commercial_customer_permissions_profile_id_fkey`.
2. Publicar frontend y verificar con un administrador y un comercial de prueba:
   abrir ficha, quitar/restaurar cada permiso, comprobar una sesión ya abierta,
   petición directa y otra cartera.
3. Vigilar errores de carga de perfil/permisos. La consulta falla cerrada cuando
   falta la tabla/relación, por lo que desplegar frontend antes de la migración
   impediría cargar perfiles.

Para revertir la interfaz, el frontend anterior puede convivir con la migración;
las restricciones de base de datos seguirán vigentes. Antes de retirar la
migración, evaluar las configuraciones guardadas y coordinar una migración
inversa explícita: eliminar políticas/permisos sin más restauraría capacidades.
Las URLs firmadas ya emitidas mantienen su caducidad; los archivos descargados
no se revocan.
