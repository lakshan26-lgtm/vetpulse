import process from 'node:process'
import { URL } from 'node:url'
import { createServer } from 'vite'

// Standalone loopback server. This entry point is never imported by the app.
const port = 5188
const host = '127.0.0.1'
const origin = 'http://' + host + ':' + port
process.env.VITE_SUPABASE_URL = origin
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_local_demo'
const clinic_id = 'demo'
const user = { id: 'vet', email: 'demo@example.invalid', user_metadata: {} }
const created_at = '2026-01-15T09:00:00Z'
const base = { clinic_id, created_at, archived: false, photo: false }
const pet_owners = [
  ['Amara', 'Silva'],
  ['Noah', 'Fern'],
  ['Leila', 'Perera'],
].map(([first_name, last_name], i) => ({
  ...base,
  id: 'owner-' + i,
  first_name,
  last_name,
  email: first_name.toLowerCase() + '@example.invalid',
}))
const pets = [
  ['Milo', 'Cat', 'Siamese', 0],
  ['Poppy', 'Dog', 'Beagle', 1],
  ['Luna', 'Cat', 'Domestic shorthair', 2],
  ['Teddy', 'Dog', 'Labrador', 0],
].map(([name, species, breed, owner], i) => ({
  ...base,
  id: 'pet-' + i,
  name,
  species,
  breed,
  primary_owner_id: pet_owners[owner].id,
  patient_status: 'Active',
}))
const tables = new Map(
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
const reads = new Map(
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
const server = await createServer({
  server: { host, port, strictPort: true, cors: false, open: false },
  plugins: [
    {
      name: 'vetpulse-local-demo',
      transformIndexHtml(html) {
        return html.replace(
          '<body>',
          '<body><aside style="background:#124456;color:white;padding:8px;text-align:center">VetPulse demo · Synthetic data only · Sign in with demo@example.invalid and DemoOnly123!</aside>',
        )
      },
      configureServer(vite) {
        vite.middlewares.use(async (req, res, next) => {
          if (req.headers.host !== new URL(origin).host) {
            res.writeHead(403).end()
            return
          }
          const url = new URL(req.url, origin)
          const path = url.pathname
          if (!/^\/(auth|rest|functions|storage|realtime)\/v1\//.test(path))
            return next()
          const send = (value, status = 200) => {
            res.writeHead(status, {
              'Content-Type': 'application/json',
              'Cache-Control': 'no-store',
            })
            res.end(JSON.stringify(value))
          }
          const deny = () => send({ message: 'Read-only local demo' }, 403)
          if (path === '/auth/v1/token' && req.method === 'POST') {
            let body = ''
            for await (const chunk of req) {
              body += chunk
              if (body.length > 4096) return deny()
            }
            let input
            try {
              input = JSON.parse(body)
            } catch {
              return deny()
            }
            if (
              input?.email !== user.email ||
              input.password !== 'DemoOnly123!'
            )
              return deny()
            return send({
              user,
              access_token: 'demo-session',
              refresh_token: 'demo-refresh',
              token_type: 'bearer',
              expires_in: 3600,
            })
          }
          if (req.headers.authorization !== 'Bearer demo-session') return deny()
          if (path === '/auth/v1/user') return send(user)
          if (path === '/auth/v1/logout') return send({})
          const rpc = path.slice('/rest/v1/rpc/'.length)
          if (path.startsWith('/rest/v1/rpc/') && reads.has(rpc))
            return send(reads.get(rpc))
          if (req.method !== 'GET' || !path.startsWith('/rest/v1/'))
            return deny()
          const rows = tables.get(path.slice('/rest/v1/'.length))
          if (!rows) return deny()
          const matches = rows.filter((row) =>
            [...url.searchParams].every(
              ([key, value]) =>
                !value.startsWith('eq.') || String(row[key]) === value.slice(3),
            ),
          )
          return send(
            req.headers.accept?.includes('vnd.pgrst.object')
              ? (matches[0] ?? null)
              : matches,
          )
        })
      },
    },
  ],
})
await server.listen()
server.printUrls()
