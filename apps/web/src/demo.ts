import { directoryRows, staffSchema, type StaffRow } from '@vetpulse/validation'

const clinic_id = 'demo'
const user = {
  id: 'demo-admin',
  email: 'demo@example.invalid',
  user_metadata: {},
}
const created_at = '2026-01-15T09:00:00Z'
const staffKey = 'vetpulse:demo:staff:v1'
const initialStaff = directoryRows.parse([
  {
    id: user.id,
    first: 'Casey',
    last: 'Morgan',
    email: user.email,
    role: 'CLINIC_ADMIN',
    status: 'Active',
    invitation: 'Direct',
    joined: created_at,
  },
  {
    id: 'vet',
    first: 'Asha',
    last: 'Fernando',
    email: 'asha@example.invalid',
    role: 'VET',
    status: 'Active',
    invitation: 'Direct',
    joined: created_at,
  },
  {
    id: 'desk',
    first: 'Sam',
    last: 'Taylor',
    email: 'sam@example.invalid',
    role: 'RECEPTIONIST',
    status: 'Active',
    invitation: 'Direct',
    joined: created_at,
  },
])
function loadStaff(): StaffRow[] {
  try {
    return directoryRows.parse(
      JSON.parse(sessionStorage.getItem(staffKey) ?? 'null'),
    )
  } catch {
    return initialStaff
  }
}
let staff = loadStaff()
function changeStaff(operation: unknown, fields: unknown) {
  const fail = (code = 'denied') => Response.json({ code }, { status: 400 })
  if (!fields || typeof fields !== 'object') return fail()
  const id = 'id' in fields ? fields.id : undefined
  const current = staff.find((m) => m.id === id)
  if (current?.id === user.id) return fail('last_admin')
  let next: StaffRow[]
  if (operation === 'activate' || operation === 'deactivate') {
    if (!current) return fail()
    next = staff.map((m) =>
      m === current
        ? { ...m, status: operation === 'activate' ? 'Active' : 'Inactive' }
        : m,
    )
  } else {
    const parsed = staffSchema.safeParse(fields)
    if (!parsed.success) return fail()
    const data = parsed.data
    if (
      staff.some(
        (m) =>
          m !== current && m.email.toLowerCase() === data.email.toLowerCase(),
      )
    )
      return fail('duplicate')
    if (operation === 'invite' && id === undefined) {
      next = [
        ...staff,
        {
          ...data,
          id: crypto.randomUUID(),
          joined: new Date().toISOString(),
          status: 'Active',
          invitation: 'Direct',
        },
      ]
    } else if (operation === 'edit' && current) {
      next = staff.map((m) => (m === current ? { ...m, ...data } : m))
    } else return fail()
  }
  if (typeof sessionStorage !== 'undefined') {
    try {
      sessionStorage.setItem(staffKey, JSON.stringify(next))
    } catch {
      return fail()
    }
  }
  staff = next
  return Response.json({ code: 'ok' })
}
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
        staff_role: 'CLINIC_ADMIN',
        entitlement: 'subscription',
        super_admin: false,
        owner_reserved: false,
        expires_at: '2099-01-01T00:00:00Z',
      },
    ],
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
  if (
    path === '/functions/v1/staff' ||
    path === '/rest/v1/rpc/staff_directory' ||
    path === '/rest/v1/rpc/staff_photo'
  ) {
    if (request.method !== 'POST') return deny()
    const body = await request.json().catch(() => null)
    if (body?.tenant !== clinic_id) return deny()
    if (path === '/functions/v1/staff')
      return changeStaff(body.operation, body.fields)
    return Response.json(path.endsWith('staff_photo') ? null : staff)
  }
  const vets = staff.filter((m) => m.role === 'VET' && m.status === 'Active')
  if (path === '/rest/v1/rpc/calendar_vets')
    return Response.json(
      vets.map((m) => ({
        id: m.id,
        name: m.first + ' ' + m.last,
        available: true,
      })),
    )
  if (path === '/rest/v1/rpc/clinic_dashboard')
    return Response.json({
      has_logo: false,
      patients: pets.length,
      owners: pet_owners.length,
      vets: vets.length,
      trial_days: 0,
      activity: [],
    })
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
