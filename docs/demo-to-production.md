# Matriz de permisos de clientes — fase 1

| Acción | Fuente/persistencia | Quién puede | Control servidor | Evidencia |
| --- | --- | --- | --- | --- |
| Leer configuración | `commercial_customer_permissions` | Propio perfil; admin/owner de la organización para comerciales | RLS SELECT | pgTAP: propio, anónimo y otra organización |
| Guardar configuración | Misma tabla, upsert | Admin/owner activos sobre comerciales de su organización | RLS INSERT/UPDATE, constraint de dependencia, propietario inmutable y editor estampado | pgTAP: admin, comercial, otra organización, combinación inválida |
| Ver clientes | Tablas de clientes y recursos relacionados | Reglas de cartera existentes más lectura efectiva | Políticas restrictivas, vistas invoker y Storage | pgTAP: lectura, retirada, restablecimiento, documentos e historial |
| Crear cliente | `customers` | Roles existentes; comercial con lectura/crear en su cartera | INSERT WITH CHECK | pgTAP: permitido, denegado y asignación a otra cartera |
| Editar cliente/notas | `customers` | Roles existentes; comercial con lectura/editar en su cartera | UPDATE USING/WITH CHECK | pgTAP: edición, solo lectura y reasignación |
| Refrescar sesión | Perfil y relación de permisos | Usuario autenticado | RLS y lectura del estado actual | Vitest: revocación, retirada de caché, fallo y respuesta tardía |

Estado: implementación y tests unitarios/integración PostgreSQL completados.
Pendiente el smoke con Supabase completo y el despliegue autorizado. Ver
`implementation-status.md` para comandos, entorno y limitaciones.
