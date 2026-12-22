import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Printer } from 'lucide-react'
import { useEffect, useRef, type Ref } from 'react'
import { Link, useParams } from 'react-router-dom'
import logo from '../assets/media/logo.png'
import { Button } from '../components/ui/button'
import { contractStatusLabels } from '../config/constants'
import { useAuth } from '../features/auth/AuthContext'
import { formatDate } from '../lib/formatters'
import { fetchCustomerSummary } from '../services/customer-summary.service'
import './customer-print.css'

type Summary = NonNullable<Awaited<ReturnType<typeof fetchCustomerSummary>>>
type Field = [label: string, value: string | null | undefined]

const rate = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 8 })

function measurement(value: number | null, unit: string) {
  return value == null ? undefined : `${rate.format(value)} ${unit}`
}

function address(street: string | null, zip: string | null, city: string | null, province: string | null) {
  const locality = [zip?.trim(), city?.trim()].filter(Boolean).join(' ')
  return [street?.trim(), locality, province?.trim()].filter(Boolean).join(', ')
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

function CustomerDetails({ customer }: { customer: Summary['customer'] }) {
  const company = customer.company?.trim()
  const legalName = customer.legal_name?.trim()
  const customerName = customer.name.trim()
  const contactName = customer.contact_name?.trim()
  const dni = customer.dni?.trim()
  const taxId = customer.tax_id?.trim()
  const identifiers: Field[] = dni && taxId && dni.toUpperCase() !== taxId.toUpperCase()
    ? [['NIF', taxId], ['Documento de identidad', dni]]
    : [['DNI / NIF', dni || taxId]]
  const postalAddress = address(customer.address, customer.postal_code, customer.city, customer.province)
  const mailingAddress = address(customer.mailing_address, customer.mailing_postal_code, customer.mailing_city, customer.mailing_province)
  const entries: Field[] = [
    ['Razón social', legalName !== customerName ? legalName : null],
    ['Empresa', company !== customerName && company !== legalName ? company : null],
    ...identifiers,
    ['Persona de contacto', contactName !== customerName ? contactName : null],
    ['Teléfono', customer.phone],
    ['Correo electrónico', customer.email],
    ['Comercial asignado', customer.commercial?.full_name],
    ['Dirección', postalAddress],
    ['Dirección de correspondencia', mailingAddress !== postalAddress ? mailingAddress : null],
    ['IBAN', customer.iban],
    ['Productos y servicios', customer.products_services?.filter((item) => item.trim()).join(', ')],
  ]
  if (!entries.some(([, value]) => value?.trim())) return null

  return (
    <section className="customer-print-section">
      <h2>Datos del titular</h2>
      <Fields entries={entries} />
    </section>
  )
}

function Supply({ contract }: { contract: Summary['contracts'][number] }) {
  const location = address(contract.supply_address, contract.supply_postal_code, contract.supply_city, contract.supply_province)
  const status = contractStatusLabels[contract.status as keyof typeof contractStatusLabels] ?? contract.status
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
        <div className="customer-print-supply-title">
          <h3>{contract.provider || contract.product || 'Suministro energético'}</h3>
          {status && <span className="customer-print-contract-status">{status}</span>}
        </div>
        {location && <p>{location}</p>}
      </header>
      <Fields entries={[
        ['CUPS', contract.cups],
        ['Producto', contract.provider && contract.provider !== contract.product ? contract.product : null],
        ['Tarifa', contract.tariff_type],
        ['Vigencia', term],
        ['Fecha de baja', contract.terminated_at ? formatDate(contract.terminated_at) : null],
        ['Precio de la energía', measurement(contract.energy_price_eur, '€/kWh')],
        ['Potencia', measurement(contract.power_kw, 'kW')],
        ['Consumo anual', measurement(contract.annual_consumption_kwh, 'kWh')],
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
  const { customer, contracts } = data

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

      <CustomerDetails customer={customer} />

      <section className="customer-print-section">
        <h2>Contratos y suministros</h2>
        {contracts.length > 0 ? (
          <ul className="customer-print-supplies">
            {contracts.map((contract) => <Supply key={contract.id} contract={contract} />)}
          </ul>
        ) : <p>Aún no hay contratos registrados.</p>}
      </section>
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
