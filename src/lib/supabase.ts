import { createClient } from '@supabase/supabase-js'
import type { Database, Tables } from '../types/database.types'
import type { CustomerPermissions } from './permissions'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY son obligatorios.')
}

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storageKey: 'crm-auth-session',
  },
})

/** Fetch the authenticated user's profile from the profiles table */
export type AuthProfile = Tables<'profiles'> & { customer_permissions: CustomerPermissions | null }

export async function fetchProfileById(userId: string): Promise<AuthProfile | null> {
  const { data, error } = await supabase.from('profiles')
    .select('*, customer_permissions:commercial_customer_permissions!commercial_customer_permissions_profile_id_fkey(can_view, can_create, can_edit, module_overrides)')
    .eq('id', userId).single()
  if (error) return null
  return data as AuthProfile
}
