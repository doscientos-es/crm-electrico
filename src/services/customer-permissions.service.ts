import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { defaultCustomerPermissions, type CustomerPermissions } from '../lib/permissions'

export function useCommercialCustomerPermissions(profileId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['customer-permissions', profileId],
    enabled,
    queryFn: async (): Promise<CustomerPermissions> => {
      const { data, error } = await supabase.from('commercial_customer_permissions')
        .select('can_view, can_create, can_edit, module_overrides').eq('profile_id', profileId).maybeSingle()
      if (error) throw error
      return (data as CustomerPermissions | null) ?? defaultCustomerPermissions
    },
  })
}

export function useSaveCommercialCustomerPermissions(profileId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (permissions: CustomerPermissions) => {
      const { data, error } = await supabase.from('commercial_customer_permissions')
        .upsert({ profile_id: profileId, ...permissions }, { onConflict: 'profile_id' })
        .select('can_view, can_create, can_edit, module_overrides').single()
      if (error) throw error
      return data
    },
    onSuccess: (data) => {
      queryClient.setQueryData(['customer-permissions', profileId], data)
    },
  })
}
