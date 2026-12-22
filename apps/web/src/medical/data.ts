import { useQuery } from '@tanstack/react-query'
import type { Database } from '@vetpulse/api-client'
import { getSupabase } from '../supabase'
import { useAuth } from '../auth/context'
import { pages } from '../patients/data'
export type MedicalRecord =
  Database['public']['Tables']['medical_records']['Row']
export const base = '/clinic/medical-records'
export const link = 'font-semibold text-primary underline'
export const bucket = () => getSupabase().storage.from('clinical-files')
export const title = (key: string) =>
  key[0]?.toUpperCase() + key.slice(1).replaceAll('_', ' ')
export function useRecords(tenant: string, patient?: string) {
  const { id } = useAuth()
  return useQuery({
    queryKey: ['medical-records', id, tenant, patient],
    gcTime: 0,
    retry: false,
    queryFn: () => {
      const q = getSupabase()
        .from('medical_records')
        .select('*')
        .eq('clinic_id', tenant)
        .order('created_at', { ascending: false })
        .order('id')
      return pages(patient ? q.eq('pet_id', patient) : q)
    },
  })
}
export function useVersions(tenant: string, record: string) {
  const { id } = useAuth()
  return useQuery({
    queryKey: ['medical-versions', id, tenant, record],
    gcTime: 0,
    retry: false,
    queryFn: () =>
      pages(
        getSupabase()
          .from('medical_record_versions')
          .select('*')
          .eq('clinic_id', tenant)
          .eq('record_id', record)
          .order('revision', { ascending: false }),
      ),
  })
}
export function useSnapshot(tenant: string, version?: string) {
  const { id } = useAuth()
  return useQuery({
    queryKey: ['medical-snapshot', id, tenant, version],
    enabled: !!version,
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const db = getSupabase()
      const [diagnoses, prescriptions, vitals, attachments] = await Promise.all(
        [
          db
            .from('medical_record_diagnoses')
            .select('*')
            .eq('clinic_id', tenant)
            .eq('version_id', version!)
            .throwOnError(),
          db
            .from('medical_record_prescriptions')
            .select('*')
            .eq('clinic_id', tenant)
            .eq('version_id', version!)
            .order('id')
            .throwOnError(),
          db
            .from('patient_vitals')
            .select('*')
            .eq('clinic_id', tenant)
            .eq('version_id', version!)
            .maybeSingle()
            .throwOnError(),
          db
            .from('medical_record_attachments')
            .select('*')
            .eq('clinic_id', tenant)
            .eq('version_id', version!)
            .throwOnError(),
        ],
      )
      return {
        diagnoses: diagnoses.data,
        prescriptions: prescriptions.data,
        vitals: vitals.data,
        attachments: attachments.data,
      }
    },
  })
}
export type Snapshot = NonNullable<ReturnType<typeof useSnapshot>['data']>
export async function downloadFile(path: string, filename: string) {
  const { data, error } = await bucket().download(path)
  if (error) throw error
  const url = URL.createObjectURL(data)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
