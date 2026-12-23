const clinic_id = 'demo'
const user = { id: 'vet', email: 'demo@example.invalid', user_metadata: {} }
const created_at = '2026-01-15T09:00:00Z'
const base = { clinic_id, created_at, archived: false, photo: false }
const pet_owners = (
  [
    ['Amara', 'Silva'],
    ['Noah', 'Fern'],
    ['Leila', 'Perera'],
  ] as const
).map(([first_name, last_name], i) => ({
  ...base,
  id: 'owner-' + i,
  first_name,
  last_name,
  email: first_name.toLowerCase() + '@example.invalid',
}))
const pets = (
  [
    ['Milo', 'Cat', 'Siamese', 0],
    ['Poppy', 'Dog', 'Beagle', 1],
    ['Luna', 'Cat', 'Domestic shorthair', 2],
    ['Teddy', 'Dog', 'Labrador', 0],
  ] as const
).map(([name, species, breed, owner], i) => ({
  ...base,
  id: 'pet-' + i,
  name,
  species,
  breed,
  primary_owner_id: 'owner-' + owner,
  patient_status: 'Active',
}))
const tables = new Map<string, Record<string, unknown>[]>(
  Object.entries({
    pets,
    pet_owners,
    pet_owner_links: pets.map((p) => ({
      id: 'link-' + p.id,
      clinic_id,
      pet_id: p.id,
      owner_id: p.primary_owner_id,
    })),
    messages: [],
    message_read_receipts: [],
    conversations: [],
    clinic_settings: [{ clinic_id, time_zone: 'Asia/Colombo' }],
    appointment_types: [
      {
        clinic_id,
        id: 'exam',
        name: 'Health checkup',
        minutes: 30,
        colour: '#11768F',
      },
    ],
    veterinarian_schedules: [],
    veterinarian_unavailability: [],
    appointments: [],
    appointment_status_history: [],
    medical_records: [],
    pet_vaccinations: [],
    vaccination_schedules: [],
    vaccine_catalog: [],
  }),
)
const reads = new Map<string, unknown>(
  Object.entries({
    my_staff_invites: [],
    calendar_vets: [{ id: user.id, name: 'Casey', available: true }],
    calendar_entries: [],
    vaccine_compliance: {
      eligible: 0,
      current: 0,
      upcoming: 0,
      overdue: 0,
      today: 0,
      within7: 0,
      within14: 0,
      within30: 0,
      species: [],
      months: [],
    },
    my_access: [
      {
        clinic_id,
        hospital: 'Willow Demo Hospital',
        account_state: 'enabled',
        display_name: 'Casey',
        staff_role: 'VET',
        entitlement: 'read_only',
        super_admin: false,
        owner_reserved: false,
        expires_at: created_at,
      },
    ],
    clinic_dashboard: {
      has_logo: false,
      patients: pets.length,
      owners: pet_owners.length,
      vets: 1,
      trial_days: 0,
      activity: [],
    },
    patient_history: [{ event: 'INSERT', occurred: created_at }],
  }),
)

export const demoFetch: typeof fetch = async (url, init) => {
  const request = new Request(url, init)
  const endpoint = new URL(request.url)
  const path = endpoint.pathname
  const deny = () =>
    Response.json({ message: 'Read-only demo' }, { status: 403 })
  if (endpoint.origin !== 'https://demo.invalid') return deny()
  if (path === '/auth/v1/token' && request.method === 'POST') {
    const input = await request.json().catch(() => null)
    if (input?.email !== user.email || input.password !== 'DemoOnly123!')
      return deny()
    return Response.json({
      user,
      access_token: 'demo-session',
      refresh_token: 'demo-refresh',
      token_type: 'bearer',
      expires_in: 3600,
    })
  }
  if (request.headers.get('authorization') !== 'Bearer demo-session')
    return deny()
  if (path === '/auth/v1/user') return Response.json(user)
  if (path === '/auth/v1/logout') return Response.json({})
  const rpc = path.slice('/rest/v1/rpc/'.length)
  if (path.startsWith('/rest/v1/rpc/') && reads.has(rpc))
    return Response.json(reads.get(rpc))
  if (request.method !== 'GET' || !path.startsWith('/rest/v1/')) return deny()
  const rows = tables.get(path.slice('/rest/v1/'.length))
  if (!rows) return deny()
  const matches = rows.filter((row) =>
    [...endpoint.searchParams].every(
      ([key, value]) =>
        !value.startsWith('eq.') || String(row[key]) === value.slice(3),
    ),
  )
  return Response.json(
    request.headers.get('accept')?.includes('vnd.pgrst.object')
      ? (matches[0] ?? null)
      : matches,
  )
}
