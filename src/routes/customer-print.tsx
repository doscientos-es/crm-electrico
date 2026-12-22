import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Printer } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button } from '../components/ui/button'
import {
  contractStatusLabels, customerStatusLabels, customerTypeLabels,
  incidentPriorityLabels, incidentStatusLabels,
} from '../config/constants'
import { entryTypeLabels } from '../features/agenda/calendar'
import { useAuth } from '../features/auth/AuthContext'
import { renewalFollowupLabels } from '../features/renewals/renewal-followup'
import { formatDate, formatDateTime } from '../lib/formatters'
import { canViewCompanyCommission } from '../lib/permissions'
import { getActivityLabel, getContactChannel, getContactNotes } from '../services/activity.service'
import { fetchCustomerSummary } from '../services/customer-summary.service'
import './customer-print.css'

type Summary = NonNullable<Awaited<ReturnType<typeof fetchCustomerSummary>>>
type Field = [label: string, value: string | number | null | undefined]

const euros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })
const rate = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 8 })
const taskStatusLabels = {
  pending: 'Pendiente', in_progress: 'En progreso', done: 'Completada', cancelled: 'Cancelada',
}
const documentTypeLabels: Record<string, string> = {
  dni: 'DNI', cif: 'CIF', contract: 'Contrato', invoice: 'Factura',
  proposal: 'Propuesta', technical_photo: 'Foto técnica', other: 'Otro',
}

function date(value: string | null | undefined) {
  return value ? formatDate(value) : undefined
}

function dateTime(value: string | null | undefined) {
  return value ? formatDateTime(value) : undefined
}

function amount(value: number | null | undefined) {
  return value == null ? undefined : euros.format(value)
}

function measurement(value: number | null | undefined, unit: string) {
  return value == null ? undefined : `${rate.format(value)} ${unit}`
}

function address(street: string | null, zip: string | null, city: string | null, province: string | null) {
  return [street, [zip, city].filter(Boolean).join(' '), province].filter(Boolean).join(', ')
}

function Fields({ entries }: { entries: Field[] }) {
  return (
    <dl className="customer-print-fields">
      {entries.filter(([, value]) => value != null && value !== '').map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function Section({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <section className="customer-print-section">
      <h2>{title}{count !== undefined && ` (${count})`}</h2>
      {count === 0 ? <p className="customer-print-muted">Sin registros.</p> : children}
    </section>
  )
}

function SummaryDocument({ data, showCompanyCommission }: { data: Summary; showCompanyCommission: boolean }) {
  const { customer, commercialName, contracts, documents, incidents, tasks, activity } = data

  return (
    <article className="customer-print-document">
      <header className="customer-print-heading">
        <h1>{customer.name}</h1>
        <p>Resumen del cliente · {formatDate(new Date().toISOString())}</p>
      </header>

      <Section title="Datos del cliente">
        <Fields entries={[
          ['Estado', customerStatusLabels[customer.status] ?? customer.status],
          ['Tipo', customerTypeLabels[customer.type as keyof typeof customerTypeLabels] ?? customer.type],
          ['Empresa', customer.company],
          ['Razón social', customer.legal_name],
          ['NIF / CIF', customer.tax_id],
          ['DNI', customer.dni],
          ['Persona de contacto', customer.contact_name],
          ['Email', customer.email],
          ['Teléfono', customer.phone],
          ['IBAN', customer.iban],
          ['Dirección', address(customer.address, customer.postal_code, customer.city, customer.province)],
          ['Dirección de correspondencia', address(customer.mailing_address, customer.mailing_postal_code, customer.mailing_city, customer.mailing_province)],
          ['Productos y servicios', customer.products_services?.join(', ')],
          ['Comercial asignado', commercialName],
          ['Alta en el CRM', date(customer.created_at)],
          ['Último contacto', dateTime(customer.last_contact_at)],
          ['Contrato firmado', date(customer.contract_signed_at)],
          ['Renovación', date(customer.renewal_date)],
        ]} />
        {customer.notes && <p className="customer-print-note"><strong>Notas</strong>{'\n'}{customer.notes}</p>}
      </Section>

      <Section title="Contratos energéticos" count={contracts.length}>
        {contracts.map((contract, index) => {
          const powerRates = [
            contract.power_price_p1_eur, contract.power_price_p2_eur, contract.power_price_p3_eur,
            contract.power_price_p4_eur, contract.power_price_p5_eur, contract.power_price_p6_eur,
          ].flatMap((value, period) => value == null ? [] : [`P${period + 1} ${rate.format(value)} €`])
          const commission: Field[] = showCompanyCommission ? [['Comisión empresa', amount(contract.commission_company_eur)]] : []
          return (
            <div className="customer-print-record" key={contract.id}>
              <h3>{[contract.provider, contract.cups].filter(Boolean).join(' · ') || `Contrato ${index + 1}`}</h3>
              <Fields entries={[
                ['Estado', contractStatusLabels[contract.status as keyof typeof contractStatusLabels] ?? contract.status],
                ['Producto', contract.product],
                ['Tarifa', contract.tariff_type],
                ['Canal de venta', contract.sales_channel],
                ['Dirección de suministro', address(contract.supply_address, contract.supply_postal_code, contract.supply_city, contract.supply_province)],
                ['Firma', date(contract.signed_at)],
                ['Inicio', date(contract.starts_at)],
                ['Vencimiento', date(contract.ends_at)],
                ['Baja', date(contract.terminated_at)],
                ['Seguimiento de renovación', contract.renewal_followup_status && renewalFollowupLabels[contract.renewal_followup_status]],
                ['Vencimiento de renovación', date(contract.renewal_ends_at)],
                ['Potencia', measurement(contract.power_kw, 'kW')],
                ['Consumo anual', measurement(contract.annual_consumption_kwh, 'kWh')],
                ['Precio de energía', measurement(contract.energy_price_eur, '€/kWh')],
                ['Precios de potencia', powerRates.join(' · ')],
                ['Importe', amount(contract.amount_eur)],
                ['Comisión comercial', amount(contract.commission_commercial_eur)],
                ...commission,
              ]} />
              {contract.incident_reason && <p className="customer-print-note"><strong>Incidencia</strong>{'\n'}{contract.incident_reason}</p>}
              {contract.notes && <p className="customer-print-note"><strong>Notas</strong>{'\n'}{contract.notes}</p>}
            </div>
          )
        })}
      </Section>

      <Section title="Incidencias" count={incidents.length}>
        {incidents.map((incident) => (
          <div className="customer-print-record" key={incident.id}>
            <h3>{incident.title}</h3>
            <p className="customer-print-muted">{[
              incidentStatusLabels[incident.status as keyof typeof incidentStatusLabels] ?? incident.status,
              incidentPriorityLabels[incident.priority as keyof typeof incidentPriorityLabels] ?? incident.priority,
              dateTime(incident.created_at),
              incident.resolved_at && `Resuelta el ${dateTime(incident.resolved_at)}`,
            ].filter(Boolean).join(' · ')}</p>
            {incident.description && <p className="customer-print-note">{incident.description}</p>}
          </div>
        ))}
      </Section>

      <Section title="Agenda y seguimiento" count={tasks.length}>
        {tasks.map((task) => (
          <div className="customer-print-record" key={task.id}>
            <h3>{task.title}</h3>
            <p className="customer-print-muted">{[
              entryTypeLabels[task.entry_type], taskStatusLabels[task.status], dateTime(task.due_at),
            ].filter(Boolean).join(' · ')}</p>
            {task.description && <p className="customer-print-note">{task.description}</p>}
          </div>
        ))}
      </Section>

      <Section title="Documentos registrados" count={documents.length}>
        <ul className="customer-print-files">
          {documents.map((document) => (
            <li key={document.id}>
              <strong>{document.file_name}</strong>
              <span>{[documentTypeLabels[document.type] ?? document.type, date(document.created_at)].filter(Boolean).join(' · ')}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Historial de actividad" count={activity.length}>
        {activity.map((log) => {
          const metadata = log.metadata && typeof log.metadata === 'object' && !Array.isArray(log.metadata) ? log.metadata : {}
          const channel = getContactChannel(log)
          const notes = getContactNotes(log)
          return (
            <div className="customer-print-record" key={log.id}>
              <h3>{getActivityLabel(log.action, metadata)}</h3>
              <p className="customer-print-muted">{[
                dateTime(log.created_at), log.actor?.full_name,
                channel && (channel === 'phone' ? 'Teléfono' : 'Email'),
              ].filter(Boolean).join(' · ')}</p>
              {notes && <p className="customer-print-note">{notes}</p>}
            </div>
          )
        })}
      </Section>
    </article>
  )
}

export function CustomerPrintRoute() {
  const { id = '' } = useParams()
  const { profile } = useAuth()
  const userId = profile?.id ?? ''
  const showCompanyCommission = canViewCompanyCommission(profile?.role ?? 'viewer')
  const summaryQuery = useQuery({
    queryKey: ['customer-print', id, userId, showCompanyCommission],
    queryFn: ({ signal }) => fetchCustomerSummary(id, userId, showCompanyCommission, signal),
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    gcTime: 0,
    retry: false,
  })
  const summary = !summaryQuery.isFetching && !summaryQuery.isError ? summaryQuery.data : undefined
  const printTitle = summary?.customer.name
  const lastPrintedId = useRef<string | null>(null)

  useEffect(() => {
    if (!printTitle) return
    const previousTitle = document.title
    document.title = `Resumen - ${printTitle}`
    const timer = window.setTimeout(() => {
      if (lastPrintedId.current === id) return
      lastPrintedId.current = id
      window.print()
    }, 0)
    return () => {
      window.clearTimeout(timer)
      document.title = previousTitle
    }
  }, [id, printTitle])

  return (
    <main className="customer-print">
      <div className="customer-print-toolbar flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Button asChild size="sm" variant="outline">
          <Link to={`/customers/${id}`}><ArrowLeft /> Volver a la ficha</Link>
        </Button>
        {summary && <Button size="sm" onClick={() => window.print()}><Printer /> Imprimir o guardar como PDF</Button>}
      </div>
      {summaryQuery.isFetching && <p role="status" className="p-4 text-sm">Preparando el resumen…</p>}
      {summaryQuery.isError && (
        <div role="alert" className="space-y-3 p-4 text-sm">
          <p>No se pudo preparar el resumen completo del cliente.</p>
          <Button size="sm" variant="outline" onClick={() => void summaryQuery.refetch()}>Reintentar</Button>
        </div>
      )}
      {summary === null && <p className="p-4 text-sm">Cliente no encontrado o sin permisos para verlo.</p>}
      {summary && <SummaryDocument data={summary} showCompanyCommission={showCompanyCommission} />}
    </main>
  )
}
