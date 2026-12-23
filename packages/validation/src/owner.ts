import { z } from 'zod'

const uuid = z.uuid()
const time = z.iso.datetime({ offset: true })
const version = { updatedAt: time }
const row = { id: uuid, clinicId: uuid, ...version }
const patient = { ...row, petId: uuid }
const profile = z.strictObject({ displayName: z.string(), ...version })
const preferences = z.strictObject({ push: z.boolean(), ...version })
const pet = z.strictObject({
  ...row,
  name: z.string(),
  species: z.string(),
  archived: z.boolean(),
})
const appointment = z.strictObject({
  ...patient,
  startsAt: time,
  endsAt: time,
  status: z.string(),
})
const release = z.strictObject({ ...patient, summary: z.string() })
const message = z.strictObject({
  ...row,
  kind: z.enum(['INBOUND', 'OUTBOUND']),
  body: z.string(),
})
const device = z.strictObject({ id: uuid, active: z.boolean(), ...version })
const query = z.strictObject({
  limit: z.number().int().min(1).max(100).optional(),
  sort: z.enum(['asc', 'desc']).optional(),
  since: time.optional(),
  clinicId: uuid.optional(),
  cursor: z
    .string()
    .max(90)
    .refine((v) => {
      const parts = v.split('|')
      return (
        parts.length === 2 &&
        time.safeParse(parts[0]).success &&
        uuid.safeParse(parts[1]).success
      )
    })
    .optional(),
})
const empty = z.strictObject({})
function list<P extends string, T extends z.ZodType>(path: P, item: T) {
  return {
    path,
    method: 'GET',
    input: query,
    output: z.strictObject({
      items: z.array(item),
      nextCursor: z.string().nullable(),
    }),
  } as const
}
function get<P extends string, T extends z.ZodType>(path: P, output: T) {
  return { path, method: 'GET', input: empty, output } as const
}
export const ownerRoutes = {
  bookingOptions: get(
    'hospitals/:id/booking-options',
    z.strictObject({
      types: z.array(
        z.strictObject({
          id: uuid,
          name: z.string(),
          minutes: z.number().int(),
        }),
      ),
      vets: z.array(z.strictObject({ id: uuid, name: z.string() })),
    }),
  ),
  profile: get('profile', profile),
  updateProfile: {
    method: 'PATCH',
    path: 'profile',
    input: z.strictObject({
      displayName: z.string().trim().min(1).max(100),
      ...version,
    }),
    output: profile,
  },
  hospitals: list(
    'hospitals',
    z.strictObject({ ...row, name: z.string(), timeZone: z.string() }),
  ),
  pets: list('pets', pet),
  pet: get('pets/:id', pet),
  vaccinations: list('pets/:id/vaccinations', release),
  medicalRecords: list('pets/:id/medical-records', release),
  appointments: list('appointments', appointment),
  appointment: get('appointments/:id', appointment),
  requestAppointment: {
    path: 'appointment-requests',
    method: 'POST',
    input: z.strictObject({
      petId: uuid,
      vetId: uuid,
      typeId: uuid,
      startsAt: time,
      reason: z.string().trim().min(1).max(500),
    }),
    output: z.strictObject({ ...patient, status: z.literal('PENDING') }),
  },
  notifications: list(
    'notifications',
    z.strictObject({ ...patient, dueOn: z.iso.date() }),
  ),
  conversations: list(
    'conversations',
    z.strictObject({ ...patient, status: z.string() }),
  ),
  messages: list('conversations/:id/messages', message),
  sendMessage: {
    path: 'conversations/:id/messages',
    method: 'POST',
    input: z.strictObject({ body: z.string().trim().min(1).max(4000) }),
    output: message,
  },
  preferences: get('preferences', preferences),
  updatePreferences: {
    path: 'preferences',
    method: 'PATCH',
    input: preferences,
    output: preferences,
  },
  registerDevice: {
    path: 'devices',
    method: 'POST',
    input: z.strictObject({
      id: uuid,
      platform: z.enum(['ios', 'android']),
      token: z.string().trim().min(1).max(4096),
      active: z.boolean(),
      updatedAt: time.optional(),
    }),
    output: device,
  },
  removeDevice: {
    path: 'devices/:id',
    method: 'DELETE',
    input: z.strictObject(version),
    output: z.strictObject({ id: uuid }),
  },
} as const
export const ownerId = uuid
export const ownerError = z.strictObject({
  requestId: uuid,
  error: z.strictObject({
    code: z.enum([
      'invalid_request',
      'unauthorized',
      'forbidden',
      'not_found',
      'method_not_allowed',
      'conflict',
      'rate_limited',
      'unavailable',
      'internal',
    ]),
  }),
})
export function jsonSchema(schema: z.ZodType) {
  return z.toJSONSchema(schema, { io: 'input' })
}
