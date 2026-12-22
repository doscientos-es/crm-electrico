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

const summaryContractColumns = 'id, provider, product, tariff_type, status, cups, supply_address, supply_postal_code, supply_city, supply_province, starts_at, ends_at, terminated_at, power_kw, annual_consumption_kwh, energy_price_eur, power_price_p1_eur, power_price_p2_eur, power_price_p3_eur, power_price_p4_eur, power_price_p5_eur, power_price_p6_eur'

export async function fetchCustomerSummary(customerId: string, signal: AbortSignal) {
  const { data: customer, error } = await supabase.from('customers')
    .select('name, company, legal_name, dni, tax_id, contact_name, email, phone, iban, address, postal_code, city, province, mailing_address, mailing_postal_code, mailing_city, mailing_province, products_services, commercial:profiles!customers_assigned_to_fkey(full_name)')
    .eq('id', customerId).is('deleted_at', null).abortSignal(signal).maybeSingle()
  if (error) throw error
  if (!customer) return null

  const contracts = await fetchAllRows((from, to) => supabase.from('contracts')
    .select(summaryContractColumns).eq('customer_id', customerId)
    .order('created_at', { ascending: false }).order('id').range(from, to).abortSignal(signal))
  return { customer, contracts }
}
