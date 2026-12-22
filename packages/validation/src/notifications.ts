import { z } from 'zod'
export const notificationChannels = [
  'EMAIL',
  'SMS',
  'WHATSAPP',
  'PUSH',
] as const
export const variables = [
  'owner_name',
  'pet_name',
  'hospital_name',
  'vaccine_name',
  'vaccination_due_date',
  'hospital_telephone',
  'appointment_date',
  'veterinarian_name',
] as const
const limits = { EMAIL: 4000, SMS: 480, WHATSAPP: 1024, PUSH: 200 }
export const notificationTemplate = z
  .object({
    channel: z.enum(notificationChannels),
    language: z.string().regex(/^[a-z]{2,3}(-[A-Z]{2})?$/),
    subject: z.string().max(150),
    body: z.string(),
  })
  .refine((v) => {
    const remaining = (v.subject + v.body).replace(
      /\{\{([a-z_]+)\}\}/g,
      (match, key) => (variables.some((field) => field === key) ? '' : match),
    )
    return (
      !/[{}]/.test(remaining) &&
      !/\r|\n/.test(v.subject) &&
      v.body.trim().length > 0 &&
      v.body.length <= limits[v.channel] &&
      (v.channel !== 'EMAIL' || !!v.subject.trim())
    )
  }, 'Check the channel length, subject and supported template variables.')
export const notificationMonitor = z.object({
  total: z.number(),
  pending: z.number(),
  sent: z.number(),
  delivered: z.number(),
  failed: z.number(),
  channels: z.array(z.object({ name: z.string(), count: z.number() })),
  hospitals: z.array(z.object({ name: z.string(), count: z.number() })),
  errors: z.array(z.object({ name: z.string(), count: z.number() })),
  last_attempt: z.string().nullable(),
  provider_mode: z.string(),
})
