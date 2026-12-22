import { useQuery } from '@tanstack/react-query'
import type { Database } from '@vetpulse/api-client'
import { getSupabase } from '../supabase'
import { useAuth } from '../auth/context'
type Tables = Database['public']['Tables']
export type Pet = Tables['pets']['Row']
export type Owner = Tables['pet_owners']['Row']
export type Kind = 'pet' | 'owner'
export type Row = Owner | Pet
export const display = (
  item: Pick<Pet, 'name'> | Pick<Owner, 'first_name' | 'last_name'>,
) => ('name' in item ? item.name : item.first_name + ' ' + item.last_name)
export const bucket = () => getSupabase().storage.from('directory-photos')
export async function pages<T>(query: {
  range: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: unknown }>
}) {
  const out: T[] = []
  for (;;) {
    const { data, error } = await query.range(out.length, out.length + 499)
    if (error || !data) throw Error()
    out.push(...data)
    if (data.length < 500) return out
  }
}
export function useDirectory(tenant: string) {
  const { id } = useAuth()
  return useQuery({
    queryKey: ['directory', id, tenant],
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const db = getSupabase()
      const [owners, pets, links] = await Promise.all([
        pages(
          db
            .from('pet_owners')
            .select(
              'id,first_name,last_name,email,telephone,archived,created_at,photo',
            )
            .eq('clinic_id', tenant)
            .order('id'),
        ),
        pages(
          db
            .from('pets')
            .select(
              'id,name,species,breed,microchip,archived,created_at,photo,primary_owner_id,patient_status',
            )
            .eq('clinic_id', tenant)
            .order('id'),
        ),
        pages(
          db
            .from('pet_owner_links')
            .select('id,pet_id,owner_id')
            .eq('clinic_id', tenant)
            .order('id'),
        ),
      ])
      return { owners, pets, links }
    },
  })
}
export type Directory = NonNullable<ReturnType<typeof useDirectory>['data']>
export function useRecord(tenant: string, kind: Kind, id?: string) {
  return useQuery({
    queryKey: ['record', tenant, kind, id],
    gcTime: 0,
    retry: false,
    enabled: !!id,
    queryFn: async () => {
      const { data } = await getSupabase()
        .from(kind === 'pet' ? 'pets' : 'pet_owners')
        .select('*')
        .eq('clinic_id', tenant)
        .eq('id', id!)
        .single()
        .throwOnError()
      return data
    },
  })
}
