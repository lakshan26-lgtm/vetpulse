import { useQuery } from '@tanstack/react-query'
import type { Database } from '@vetpulse/api-client'
import { useAuth } from '../auth/context'
import { getSupabase } from '../supabase'
import { pages } from '../patients/data'
import { complianceSchema } from '@vetpulse/validation'
type Tables = Database['public']['Tables']
export type Vaccine = Tables['vaccine_catalog']['Row']
export type Administration = Tables['pet_vaccinations']['Row']
export type Version = Tables['vaccination_record_versions']['Row']
export const base = '/clinic/vaccinations'
export const link = 'font-semibold text-primary underline'
export const documents = () =>
  getSupabase().storage.from('vaccination-documents')
export const numberLabel = (n: number, d: number) =>
  d
    ? new Intl.NumberFormat(undefined, {
        style: 'percent',
        maximumFractionDigits: 1,
      }).format(n / d)
    : '—'
export function useVaccines(tenant: string, clinical = false) {
  const { id, clinic } = useAuth()
  return useQuery({
    queryKey: ['vaccines', id, clinic?.staff_role, tenant, clinical],
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const db = getSupabase()
      const [catalog, schedules, records, versions] = await Promise.all([
        pages(
          db
            .from('vaccine_catalog')
            .select('*')
            .eq('clinic_id', tenant)
            .order('name')
            .order('id'),
        ),
        pages(
          db.rpc('vaccine_due_feed', { tenant }).order('due_on').order('id'),
        ),
        clinical
          ? pages(
              db
                .from('pet_vaccinations')
                .select('*')
                .eq('clinic_id', tenant)
                .order('created_at', { ascending: false })
                .order('id'),
            )
          : [],
        clinical
          ? pages(
              db
                .from('vaccination_record_versions')
                .select('*')
                .eq('clinic_id', tenant)
                .order('revision', { ascending: false })
                .order('id'),
            )
          : [],
      ])
      return { catalog, schedules, records, versions }
    },
  })
}
export type Vaccines = NonNullable<ReturnType<typeof useVaccines>['data']>
export function useCompliance(tenant: string) {
  const { id, clinic } = useAuth()
  return useQuery({
    queryKey: ['vaccine-compliance', tenant, id, clinic?.staff_role],
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const { data } = await getSupabase()
        .rpc('vaccine_compliance', { tenant })
        .throwOnError()
      return complianceSchema.parse(data)
    },
  })
}
