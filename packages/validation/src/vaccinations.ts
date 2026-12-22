import { z } from 'zod'
export const complianceSchema = z.object({
  eligible: z.number(),
  current: z.number(),
  upcoming: z.number(),
  overdue: z.number(),
  today: z.number(),
  within7: z.number(),
  within14: z.number(),
  within30: z.number(),
  species: z.array(
    z.object({ name: z.string(), eligible: z.number(), current: z.number() }),
  ),
  months: z.array(z.object({ month: z.string(), total: z.number() })),
})
export const certificateSchema = z.object({
  hospital: z.string(),
  patient: z.string(),
  species: z.string(),
  breed: z.string().nullable(),
  patient_id: z.string(),
  owner: z.string(),
  history: z.array(
    z.object({
      name: z.string(),
      date: z.string(),
      batch: z.string(),
      vet: z.string(),
      external: z.boolean(),
    }),
  ),
})
