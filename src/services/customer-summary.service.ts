import { supabase } from '../lib/supabase'

async function fetchAllRows<Row>(
  readPage: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: unknown }>,
) {
  const rows: Row[] = []
  const pageSize = 100
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await readPage(from, from + pageSize - 1)
    if (error) throw error
    const page = data ?? []
    rows.push(...page)
    if (page.length < pageSize) return rows
  }
}

const summaryContractColumns = 'id, provider, product, tariff_type, supply_address, supply_postal_code, supply_city, supply_province, starts_at, ends_at, power_kw, annual_consumption_kwh, energy_price_eur, power_price_p1_eur, power_price_p2_eur, power_price_p3_eur, power_price_p4_eur, power_price_p5_eur, power_price_p6_eur, amount_eur'
const sharedDocumentTypes = ['contract', 'invoice', 'proposal'] as const

export async function fetchCustomerSummary(customerId: string, signal: AbortSignal) {
  const { data: customer, error } = await supabase.from('customers')
    .select('name, company, legal_name, contact_name, email, phone, address, postal_code, city, province, mailing_address, mailing_postal_code, mailing_city, mailing_province, products_services')
    .eq('id', customerId).is('deleted_at', null).abortSignal(signal).maybeSingle()
  if (error) throw error
  if (!customer) return null

  const [contracts, documents] = await Promise.all([
    fetchAllRows((from, to) => supabase.from('contracts')
      .select(summaryContractColumns).eq('customer_id', customerId)
      .order('created_at', { ascending: false }).order('id').range(from, to).abortSignal(signal)),
    fetchAllRows((from, to) => supabase.from('documents')
      .select('type').eq('customer_id', customerId).in('type', sharedDocumentTypes)
      .order('id').range(from, to).abortSignal(signal)),
  ])

  const documentCounts = sharedDocumentTypes.map((type) => ({
    type,
    count: documents.filter((document) => document.type === type).length,
  }))
  return { customer, contracts, documentCounts }
}
