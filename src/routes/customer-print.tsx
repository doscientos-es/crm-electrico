import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Printer } from 'lucide-react'
import { useEffect, useRef, type Ref } from 'react'
import { Link, useParams } from 'react-router-dom'
import logo from '../assets/media/logo.png'
import { Button } from '../components/ui/button'
import { useAuth } from '../features/auth/AuthContext'
import { formatDate } from '../lib/formatters'
import { fetchCustomerSummary } from '../services/customer-summary.service'
import './customer-print.css'

type Summary = NonNullable<Awaited<ReturnType<typeof fetchCustomerSummary>>>
type Field = [label: string, value: string | null | undefined]

const euros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })
const rate = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 8 })
const documentLabels = { contract: 'Contratos', invoice: 'Facturas', proposal: 'Propuestas' }

function measurement(value: number | null, unit: string) {
  return value == null ? undefined : `${rate.format(value)} ${unit}`
}

function address(street: string | null, zip: string | null, city: string | null, province: string | null) {
  return [street, [zip, city].filter(Boolean).join(' '), province].filter(Boolean).join(', ')
}

function Fields({ entries }: { entries: Field[] }) {
  const values = entries.filter((entry) => entry[1]?.trim())
  if (!values.length) return null
  return (
    <dl className="customer-print-fields">
      {values.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function Supply({ contract }: { contract: Summary['contracts'][number] }) {
  const location = address(contract.supply_address, contract.supply_postal_code, contract.supply_city, contract.supply_province)
  const term = [
    contract.starts_at && `Desde el ${formatDate(contract.starts_at)}`,
    contract.ends_at && `Hasta el ${formatDate(contract.ends_at)}`,
  ].filter(Boolean).join(' · ')
  const powerRates = [
    contract.power_price_p1_eur, contract.power_price_p2_eur, contract.power_price_p3_eur,
    contract.power_price_p4_eur, contract.power_price_p5_eur, contract.power_price_p6_eur,
  ].flatMap((value, period): Field[] => value == null ? [] : [[`P${period + 1}`, rate.format(value)]])

  return (
    <li className="customer-print-supply">
      <header className="customer-print-supply-header">
        <h3>{contract.provider || contract.product || 'Suministro energético'}</h3>
        {location && <p>{location}</p>}
      </header>
      <Fields entries={[
        ['Producto', contract.provider ? contract.product : null],
        ['Tarifa', contract.tariff_type],
        ['Vigencia', term],
        ['Potencia', measurement(contract.power_kw, 'kW')],
        ['Consumo anual', measurement(contract.annual_consumption_kwh, 'kWh')],
        ['Precio de la energía', measurement(contract.energy_price_eur, '€/kWh')],
        ['Importe del contrato', contract.amount_eur > 0 ? euros.format(contract.amount_eur) : undefined],
      ]} />
      {powerRates.length > 0 && (
        <div className="customer-print-rates">
          <h4>Precio de potencia por periodo <span>(€/kW·año)</span></h4>
          <Fields entries={powerRates} />
        </div>
      )}
    </li>
  )
}

function SummaryDocument({ data, logoRef }: { data: Summary; logoRef: Ref<HTMLImageElement> }) {
  const { customer, contracts, documentCounts } = data
  const postalAddress = address(customer.address, customer.postal_code, customer.city, customer.province)
  const mailingAddress = address(customer.mailing_address, customer.mailing_postal_code, customer.mailing_city, customer.mailing_province)
  const documents = documentCounts.filter(({ count }) => count > 0)
  const contactDetails: Field[] = [
    ['Empresa', customer.company !== customer.name ? customer.company : null],
    ['Razón social', customer.legal_name !== customer.company && customer.legal_name !== customer.name ? customer.legal_name : null],
    ['Persona de contacto', customer.contact_name !== customer.name ? customer.contact_name : null],
    ['Teléfono', customer.phone],
    ['Correo electrónico', customer.email],
    ['Dirección', postalAddress],
    ['Dirección de correspondencia', mailingAddress !== postalAddress ? mailingAddress : null],
    ['Productos y servicios', customer.products_services?.join(', ')],
  ]

  return (
    <article className="customer-print-document">
      <header className="customer-print-heading">
        <div className="customer-print-brand">
          <img ref={logoRef} src={logo} className="customer-print-logo" alt="Ahorra Fácil Luz" />
          <time>{formatDate(new Date().toISOString())}</time>
        </div>
        <h1>Resumen energético</h1>
        <p className="customer-print-recipient">{customer.name}</p>
      </header>

      {contactDetails.some(([, value]) => value?.trim()) && (
        <section className="customer-print-section">
          <h2>Datos de contacto</h2>
          <Fields entries={contactDetails} />
        </section>
      )}

      <section className="customer-print-section">
        <h2>Contratos y suministros</h2>
        {contracts.length > 0 ? (
          <ul className="customer-print-supplies">
            {contracts.map((contract) => <Supply key={contract.id} contract={contract} />)}
          </ul>
        ) : <p>Aún no hay contratos registrados.</p>}
      </section>

      {documents.length > 0 && (
        <section className="customer-print-section customer-print-documents">
          <h2>Documentación</h2>
          <Fields entries={documents.map(({ type, count }) => [documentLabels[type], String(count)])} />
        </section>
      )}
    </article>
  )
}

export function CustomerPrintRoute() {
  const { id = '' } = useParams()
  const { profile } = useAuth()
  const summaryQuery = useQuery({
    queryKey: ['customer-print', id, profile?.id],
    queryFn: ({ signal }) => fetchCustomerSummary(id, signal),
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    gcTime: 0,
    retry: false,
  })
  const summary = !summaryQuery.isFetching && !summaryQuery.isError ? summaryQuery.data : undefined
  const customerName = summary?.customer.name
  const logoRef = useRef<HTMLImageElement>(null)
  const lastPrintedId = useRef<string | null>(null)

  useEffect(() => {
    if (!customerName) return
    const previousTitle = document.title
    document.title = `Resumen energético - ${customerName}`
    let active = true
    void Promise.allSettled([logoRef.current?.decode(), document.fonts.ready]).then(() => {
      if (!active || lastPrintedId.current === id) return
      lastPrintedId.current = id
      window.print()
    })
    return () => {
      active = false
      document.title = previousTitle
    }
  }, [id, customerName])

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
          <p>No se pudo preparar el resumen del cliente.</p>
          <Button size="sm" variant="outline" onClick={() => void summaryQuery.refetch()}>Reintentar</Button>
        </div>
      )}
      {summary === null && <p className="p-4 text-sm">Cliente no encontrado o sin permisos para verlo.</p>}
      {summary && <SummaryDocument data={summary} logoRef={logoRef} />}
    </main>
  )
}
