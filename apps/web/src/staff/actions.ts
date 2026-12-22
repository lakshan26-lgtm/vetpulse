import { getSupabase } from '../supabase'
import { useMutation, useQueryClient } from '@tanstack/react-query'
export const labels = {
  CLINIC_ADMIN: 'Hospital Admin',
  VET: 'Veterinarian',
  RECEPTIONIST: 'Receptionist',
}
const errors: Record<string, string> = {
  last_admin:
    'Assign another active Hospital Admin before changing this membership.',
  duplicate: 'This person already has a membership or pending invitation here.',
  delivery:
    'Email delivery failed. Check the pending invitation and resend it.',
  denied: 'Change denied. Check your permissions and hospital subscription.',
}
type Command = {
  operation:
    | 'invite'
    | 'edit'
    | 'activate'
    | 'deactivate'
    | 'cancel'
    | 'resend'
    | 'accept'
  tenant: string
  fields: object
}
export function useStaffAction() {
  const cache = useQueryClient()
  return useMutation({
    mutationFn: async (body: Command) => {
      const { data, error } = await getSupabase().functions.invoke('staff', {
        body,
      })
      if (error || data?.code !== 'ok') {
        const result =
          error?.context instanceof Response
            ? await error.context.json().catch(() => null)
            : null
        throw new Error(
          errors[result?.code] ??
            'Unable to complete this request. Refresh and check the current status.',
        )
      }
    },
    onSettled: async () => {
      await cache.invalidateQueries()
    },
  })
}
