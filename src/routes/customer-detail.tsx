import { AlertTriangle, Bell, Clock, FileText, Loader2, Mail, MessageSquare, Pencil, Phone, Printer, RefreshCw, Trash2, Upload, UserPlus } from 'lucide-react'
import { type ReactNode, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { PageHeader } from '../components/data-table/Toolbar'
import { DocumentUploadDialog } from '../components/documents/DocumentUploadDialog'
import { FileViewerDialog } from '../components/documents/FileViewerDialog'
import { StatusBadge } from '../components/feedback/StatusBadge'
import { Button } from '../components/ui/button'
import { DataTable, EmptyState, Td, Tr, TruncatePath } from '../components/ui/table'
import { contractStatusLabels, customerStatusLabels } from '../config/constants'
import { useAuth } from '../features/auth/AuthContext'
import { ContractFormDialog } from '../features/contracts/ContractFormDialog'
import { CustomerFormDialog } from '../features/customers/CustomerFormDialog'
import { usePagination } from '../hooks/use-pagination'
import { getDaysToContractEnd } from '../lib/customer-workflow'
import { formatDate, formatDateTime, relativeTime } from '../lib/formatters'
import { canAccessModule, canDownloadPdf, canViewCompanyCommission } from '../lib/permissions'
import { isImageDocument, isPdfDocument } from '../lib/storage'
import { type ActivityLogWithActor, getActivityLabel, getContactChannel, getContactNotes, useCustomerActivity } from '../services/activity.service'
import { useContracts, useDeleteContract } from '../services/contracts.service'
import { useCustomer, useDeleteCustomer } from '../services/customers.service'
import { useDeleteDocument, useDocuments } from '../services/documents.service'
import { useProfiles } from '../services/profiles.service'

function getActivityIcon(action: string, log: ActivityLogWithActor) {
  switch (action) {
    case 'customer_created': return <UserPlus className="size-4" />
    case 'customer_updated': return <Pencil className="size-4" />
    case 'contract_created': return <FileText className="size-4" />
    case 'contract_updated': return <RefreshCw className="size-4" />
    case 'contract_deleted': return <Trash2 className="size-4" />
    case 'incident_created': return <AlertTriangle className="size-4" />
    case 'incident_updated': return <AlertTriangle className="size-4" />
    case 'incident_deleted': return <Trash2 className="size-4" />
    case 'renewal_alert_sent': return <Bell className="size-4" />
    case 'renewal_contact': {
      const ch = getContactChannel(log)
      return ch === 'email' ? <Mail className="size-4" /> : <Phone className="size-4" />
    }
    default: return <Clock className="size-4" />
  }
}

function getActivityIconBg(action: string): string {
  if (action.includes('deleted')) return 'bg-destructive/10 text-destructive'
  if (action.includes('incident')) return 'bg-warning-subtle text-warning-subtle-foreground'
  if (action.includes('contract')) return 'bg-info-subtle text-info-subtle-foreground'
  if (action === 'renewal_contact') return 'bg-brand-subtle text-brand-subtle-foreground'
  if (action === 'customer_created') return 'bg-success-subtle text-success-subtle-foreground'
  return 'bg-muted text-muted-foreground'
}

export function CustomerDetailRoute() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { profile: currentUser } = useAuth()
  const showCompanyCommission = canViewCompanyCommission(currentUser?.role ?? 'viewer')
  const canReadContracts = canAccessModule(currentUser, 'contracts.read')
  const canWriteContracts = canAccessModule(currentUser, 'contracts.write')
  const canReadDocuments = canAccessModule(currentUser, 'documents.read')
  const canDeleteCustomer = currentUser?.role === 'owner' || currentUser?.role === 'admin'
  const [confirmDeleteCustomer, setConfirmDeleteCustomer] = useState(false)

  const { data: customer, isLoading } = useCustomer(id)
  const { data: documents = [], isLoading: documentsLoading, isError: documentsError } = useDocuments(id)
  const { data: contracts = [], isLoading: contractsLoading, isError: contractsError } = useContracts({ customerId: id, includeCompanyCommission: showCompanyCommission })
  const { data: activityLogs = [], isLoading: activityLoading } = useCustomerActivity(id ?? '')
  const { data: profiles = [] } = useProfiles()
  const deleteContract = useDeleteContract()
  const deleteDocument = useDeleteDocument()
  const deleteCustomer = useDeleteCustomer()
  const contractsPagination = usePagination(contracts, 25)
  const documentsPagination = usePagination(documents, 25)

  const owner = useMemo(
    () => profiles.find((p) => p.id === customer?.assigned_to),
    [profiles, customer?.assigned_to],
  )
  const activeContracts = contracts.filter((c) => c.status === 'active').length

  // Derive renewal stats from the latest active contract
  const latestActiveContract = contracts
    .filter((c) => c.status === 'active' && c.ends_at)
    .sort((a, b) => (b.ends_at ?? '').localeCompare(a.ends_at ?? ''))[0]

  const daysToContractEnd = latestActiveContract ? getDaysToContractEnd(latestActiveContract) : undefined
  const contractTableHeaders = [
    'CUPS',
    'Comercializadora',
    'Canal de venta',
    'Producto',
    'Tarifa',
    'Importe',
    ...(showCompanyCommission ? ['Comisión empresa'] : []),
    'Comisión comercial',
    'Vigencia',
    'Estado',
    '',
  ]

  function handleDeleteCustomer() {
    if (!customer) return

    deleteCustomer.mutate(customer.id, {
      onSuccess: ({ storageErrorCount }) => {
        if (storageErrorCount > 0) {
          toast.warning('Cliente eliminado. Algunos archivos no se pudieron borrar del almacenamiento.')
        } else {
          toast.success('Cliente eliminado')
        }
        navigate('/customers', { replace: true })
      },
      onError: (error) => {
        toast.error(error instanceof Error ? error.message : 'No se pudo eliminar el cliente.')
      },
    })
  }

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Cargando...</p>
  }

  if (!customer) {
    return (
      <div className="flex flex-col gap-4 pt-2">
        <p className="text-sm text-muted-foreground">Cliente no encontrado o sin permisos para verlo.</p>
        <Button asChild size="sm" variant="outline" className="w-fit">
          <Link to="/customers">Volver a clientes</Link>
        </Button>
      </div>
    )
  }

  return (
    <div className="h-full overflow-y-auto">
      <PageHeader
        title={customer.name}
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{customer.company ?? 'Particular'}</span>
            <span className="text-muted-foreground/40">·</span>
            <span>{owner?.full_name ?? 'Sin comercial'}</span>
            {customer.phone && (
              <>
                <span className="text-muted-foreground/40">·</span>
                <a href={`tel:${customer.phone}`} className="hover:text-foreground hover:underline transition-colors">{customer.phone}</a>
              </>
            )}
            {customer.email && (
              <>
                <span className="text-muted-foreground/40">·</span>
                <a href={`mailto:${customer.email}`} className="hover:text-foreground hover:underline transition-colors">{customer.email}</a>
              </>
            )}
          </span>
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            {canAccessModule(currentUser, 'customers.print') && <Button asChild size="sm" variant="outline">
              <Link to={`/customers/${customer.id}/print`}><Printer /> Imprimir resumen</Link>
            </Button>}
            {canAccessModule(currentUser, 'documents.upload') && <DocumentUploadDialog
              customerId={customer.id}
              customerName={customer.name}
              trigger={
                <Button size="sm" variant="outline">
                  <Upload className="h-4 w-4" />Subir documento
                </Button>
              }
            />}
            <CustomerFormDialog customer={customer} />
          </div>
        }
      />

      {/* KPI strip — flat, no individual card boxes */}
      <div className="mb-8 flex flex-wrap gap-x-8 gap-y-4 border-b border-border pb-6">
        <Stat label="Estado">
          <StatusBadge value={customerStatusLabels[customer.status as keyof typeof customerStatusLabels] ?? customer.status} />
        </Stat>
        <Stat label="Contrato firmado">{formatDate(latestActiveContract?.starts_at ?? undefined)}</Stat>
        <Stat label="Vencimiento contrato">{formatDate(latestActiveContract?.ends_at ?? undefined)}</Stat>
        {typeof daysToContractEnd === 'number' && (
          <Stat label="Días para renovar">{daysToContractEnd} días</Stat>
        )}
        <Stat label="Contratos activos">{activeContracts} / {contracts.length}</Stat>
      </div>

      {/* Detail sections — two columns, divide-y rows, no card wrappers */}
      <section className="grid gap-8 xl:grid-cols-2">
        <div>
          <h3 className="mb-3 text-sm font-semibold text-foreground">Ficha del cliente</h3>
          <dl className="overflow-hidden rounded-lg border border-border bg-card divide-y divide-border">
            <DetailRow label="DNI" value={customer.dni ?? '—'} />
            <DetailRow label="Empresa" value={customer.company ?? '—'} />
            <DetailRow label="Email" value={customer.email ?? '—'} />
            <DetailRow label="Teléfono" value={customer.phone ?? '—'} />
            <DetailRow label="IBAN" value={customer.iban ?? '—'} />
            <DetailRow
              label="Dirección de correspondencia"
              value={formatAddress(customer.mailing_address, customer.mailing_postal_code, customer.mailing_city, customer.mailing_province)}
            />
            <DetailRow label="Productos y servicios" value={customer.products_services.join(', ') || '—'} />
            <DetailRow label="Comercial" value={owner?.full_name ?? '—'} />
            <DetailRow label="Notas" value={customer.notes ?? '—'} />
          </dl>
        </div>

        <div>
          <h3 className="mb-3 text-sm font-semibold text-foreground">Resumen comercial</h3>
          <dl className="overflow-hidden rounded-lg border border-border bg-card divide-y divide-border">
            <DetailRow label="Contratos" value={String(contracts.length)} />
            <DetailRow label="Contratos activos" value={String(activeContracts)} />
            <DetailRow label="Documentos" value={String(documents.length)} />
          </dl>
        </div>
      </section>

      {/* Contracts — section heading + table */}
      {canReadContracts && <section className="mt-8">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-foreground">Contratos energéticos</h3>
          <ContractFormDialog customerId={customer.id} />
        </div>
        {contractsError ? (
          <p className="text-sm text-destructive">No se pudieron cargar los contratos.</p>
        ) : !contractsLoading && contracts.length === 0 ? (
          <EmptyState
            title="Sin contratos"
            description="Este cliente aún no tiene contratos energéticos registrados."
          />
        ) : (
          <DataTable
            headers={contractTableHeaders}
            isLoading={contractsLoading}
            loadingLabel="Cargando contratos…"
            pagination={{ page: contractsPagination.page, pageSize: contractsPagination.pageSize, total: contractsPagination.total, totalPages: contractsPagination.totalPages, onPageChange: contractsPagination.setPage }}
          >
            {contractsPagination.items.map((contract) => (
              <Tr key={contract.id} hover>
                <Td variant="primary">{contract.cups ?? '—'}</Td>
                <Td variant="muted">{contract.provider ?? '—'}</Td>
                <Td variant="muted">{contract.sales_channel ?? '—'}</Td>
                <Td variant="muted">{contract.product ?? '—'}</Td>
                <Td variant="muted">{contract.tariff_type ?? '—'}</Td>
                <Td variant="muted">{contract.amount_eur.toLocaleString('es-ES')} EUR</Td>
                {showCompanyCommission && (
                  <Td variant="muted">{contract.commission_company_eur.toLocaleString('es-ES')} EUR</Td>
                )}
                <Td variant="muted">{contract.commission_commercial_eur.toLocaleString('es-ES')} EUR</Td>
                <Td variant="muted">{formatDate(contract.starts_at ?? undefined)} – {formatDate(contract.ends_at ?? undefined)}</Td>
                <Td>
                  <StatusBadge value={contractStatusLabels[contract.status as keyof typeof contractStatusLabels] ?? contract.status} />
                </Td>
                <Td>
                  <div className="flex items-center justify-end gap-1">
                    <ContractFormDialog customerId={customer.id} contract={contract} />
                    {canWriteContracts && (contract.status !== 'incident' || canAccessModule(currentUser, 'incidents.resolve')) && <Button
                      size="icon"
                      variant="ghost"
                      aria-label="Eliminar contrato"
                      onClick={() => {
                        if (window.confirm('¿Eliminar este contrato?')) deleteContract.mutate(contract.id)
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>}
                  </div>
                </Td>
              </Tr>
            ))}
          </DataTable>
        )}
      </section>}

      {/* Documents — section heading + table, no card wrapper */}
      {canReadDocuments && <section className="mt-8">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-foreground">Documentos del cliente</h3>
          {canAccessModule(currentUser, 'documents.upload') && <DocumentUploadDialog
            customerId={customer.id}
            customerName={customer.name}
            trigger={
              <Button size="sm" variant="outline">
                <Upload className="h-4 w-4" />Subir documento
              </Button>
            }
          />}
        </div>
        {documentsError ? <p className="text-sm text-destructive">No se pudieron cargar los documentos.</p> : <DataTable
          headers={['Archivo', 'Tipo', 'Fecha', 'Ruta', { label: 'Acciones', align: 'right' }]}
          isLoading={documentsLoading}
          loadingLabel="Cargando documentos…"
          pagination={{ page: documentsPagination.page, pageSize: documentsPagination.pageSize, total: documentsPagination.total, totalPages: documentsPagination.totalPages, onPageChange: documentsPagination.setPage }}
        >
          {documentsPagination.items.map((document) => (
            <Tr key={document.id} hover>
              <Td variant="primary">{document.file_name}</Td>
              <Td variant="muted">{document.type}</Td>
              <Td variant="muted">{formatDate(document.created_at)}</Td>
              <Td className="max-w-48"><TruncatePath path={document.file_path} /></Td>
              <Td>
                <div className="flex items-center justify-end gap-1">
                  {isPdfDocument(document.file_name, document.mime_type ?? undefined) ||
                    isImageDocument(document.file_name, document.mime_type ?? undefined) ? (
                    <FileViewerDialog
                      source={{ bucket: document.bucket, file_path: document.file_path, file_name: document.file_name, mime_type: document.mime_type ?? undefined }}
                      title={document.file_name}
                      description={`Archivo asociado a ${customer.name}`}
                      canDownload={canDownloadPdf(currentUser?.role ?? 'viewer')}
                    />
                  ) : (
                    <span className="text-xs text-muted-foreground">Sin vista previa</span>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                    disabled={deleteDocument.isPending}
                    onClick={() => deleteDocument.mutate(
                      { id: document.id, bucket: document.bucket, file_path: document.file_path },
                      { onSuccess: () => toast.success('Documento eliminado') }
                    )}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </Td>
            </Tr>
          ))}
        </DataTable>}
      </section>}

      {/* Activity history ─ all events */}
      <section className="mt-8">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Historial de actividad</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Todos los cambios del cliente: contratos, incidencias, contactos y más.
            </p>
          </div>
          {activityLogs.length > 0 && (
            <span className="text-xs tabular-nums text-muted-foreground">
              {activityLogs.length} {activityLogs.length === 1 ? 'evento' : 'eventos'}
            </span>
          )}
        </div>

        {activityLoading ? (
          <div className="rounded-lg border border-border bg-card px-4 py-6 text-center text-sm text-muted-foreground">
            Cargando historial…
          </div>
        ) : activityLogs.length === 0 ? (
          <div className="flex flex-col items-center rounded-lg border border-dashed border-border bg-card px-4 py-8 text-center">
            <MessageSquare className="size-5 text-muted-foreground" />
            <p className="mt-3 text-sm font-medium text-foreground">Sin actividad registrada</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Las acciones sobre este cliente aparecerán aquí automáticamente.
            </p>
          </div>
        ) : (
          <ol className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card max-h-130 overflow-y-auto">
            {activityLogs.map((log) => {
              const m = (log.metadata && typeof log.metadata === 'object' && !Array.isArray(log.metadata))
                ? log.metadata as Record<string, unknown>
                : {}
              const notes = getContactNotes(log)
              return (
                <li key={log.id} className="grid gap-3 px-4 py-3 sm:grid-cols-[auto_1fr_auto]">
                  <div className={`flex size-8 shrink-0 items-center justify-center rounded-full ${getActivityIconBg(log.action)}`}>
                    {getActivityIcon(log.action, log)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <p className="text-sm font-medium text-foreground">
                        {getActivityLabel(log.action, m)}
                      </p>
                      {log.actor?.full_name && (
                        <span className="text-xs text-muted-foreground">
                          por {log.actor.full_name}
                        </span>
                      )}
                    </div>
                    {notes && (
                      <p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground leading-5">
                        {notes}
                      </p>
                    )}
                  </div>
                  <time
                    className="shrink-0 text-xs text-muted-foreground sm:text-right"
                    dateTime={log.created_at}
                    title={formatDateTime(log.created_at)}
                  >
                    {relativeTime(log.created_at)}
                  </time>
                </li>
              )
            })}
          </ol>
        )}
      </section>

      {canDeleteCustomer && (
        <section className="mt-10 border-t border-border pt-6">
          {!confirmDeleteCustomer ? (
            <Button
              type="button"
              variant="destructive"
              onClick={() => setConfirmDeleteCustomer(true)}
              disabled={deleteCustomer.isPending}
            >
              <Trash2 className="h-4 w-4" />
              Eliminar cliente
            </Button>
          ) : (
            <div className="flex flex-col gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-destructive">
                Esta acción borrará el cliente y todos sus datos asociados. No se puede deshacer.
              </p>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  type="button"
                  variant="destructive"
                  onClick={handleDeleteCustomer}
                  disabled={deleteCustomer.isPending}
                >
                  {deleteCustomer.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                  Sí, eliminar
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setConfirmDeleteCustomer(false)}
                  disabled={deleteCustomer.isPending}
                >
                  Cancelar
                </Button>
              </div>
            </div>
          )}
        </section>
      )}

    </div>
  )
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-24">
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="mt-1 text-sm font-semibold text-foreground">{children}</div>
    </div>
  )
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 px-4 py-2.5">
      <dt className="shrink-0 text-xs text-muted-foreground">{label}</dt>
      <dd className="text-right text-sm text-foreground">{value}</dd>
    </div>
  )
}

function formatAddress(
  address: string | null,
  postalCode: string | null,
  city: string | null,
  province: string | null,
): string {
  const locality = [postalCode, city].filter(Boolean).join(' ')
  const parts = [address, locality, province].map((p) => p?.trim()).filter(Boolean)
  return parts.length > 0 ? parts.join(', ') : '—'
}
