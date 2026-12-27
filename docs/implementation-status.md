# Permisos de comerciales

Los administradores configuran los permisos en **Ajustes → Equipo → Permisos**.
Los comerciales heredan las reglas de su rol y pueden tener excepciones por
módulo. El control de lectura de clientes protege también su actividad y los
recursos relacionados. Contratos, incidencias y agenda vinculada verifican
explícitamente la cartera en PostgreSQL.

- **Clientes y contratos**. Altas y edición según el rol y las excepciones. El
  seguimiento de renovaciones y la gestión de incidencias tienen su propio permiso.
- **Documentos**. Consulta y subida se controlan en PostgreSQL y Storage.
  Los archivos ya descargados y las URLs firmadas emitidas antes de un cambio
  no se pueden revocar desde la interfaz.
- **Agenda y anuncios**. Agenda personal y compartida se gestionan por separado.
  La publicación de anuncios sigue reservada a administradores.
- **Liquidaciones**. El comercial autorizado consulta las de su propia cartera
  mediante `my_commercial_settlements()`, con filtros y paginación. Los
  administradores conservan la gestión completa.
- **Exportación e impresión**. Son acciones de la interfaz. Los permisos de
  consulta siguen determinando qué datos son accesibles desde PostgreSQL y Storage.

## Publicación y verificación

1. Aplicar primero la protección de Storage `20261222150000`, si falta.
2. Aplicar en orden `20261227120000`, `20261227120001` y `20261227120002`.
3. Confirmar que PostgREST expone la relación de permisos del perfil y la función
   de liquidaciones propias. Publicar después el frontend.
4. Comprobar con un administrador y un comercial de prueba que los cambios
   afectan a la sesión abierta y que otra cartera queda fuera de las consultas.

Validar con `pnpm lint`, `pnpm test`, `pnpm build` y las pruebas SQL de
`supabase/tests/database` en una base desechable. El PR se verificó también con
Auth, PostgREST y Storage de Supabase mediante datos sintéticos.
