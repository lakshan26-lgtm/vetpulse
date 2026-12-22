import { z } from 'zod'
const count = z.number().int().nonnegative()
const hospital = z.object({
  id: z.uuid(),
  name: z.string(),
  created_at: z.string(),
  trial_start: z.string(),
  trial_end: z.string(),
  trial: z.enum(['scheduled', 'expired', 'active']),
  access: z.enum(['trial', 'subscription', 'read_only']),
  subscription_end: z.string().nullable(),
  plan: z.string().nullable(),
})
export type Hospital = z.infer<typeof hospital>
export const directorySchema = z.object({
  total: count,
  items: hospital.array(),
})
export const detailSchema = hospital
  .extend({
    admins: z.string().array(),
    subscriptions: z
      .object({
        id: z.uuid(),
        plan: z.string(),
        term: z.string(),
        starts_at: z.string(),
        ends_at: z.string(),
        status: z.string(),
      })
      .array(),
  })
  .nullable()
export const dashboardSchema = z.object({
  as_of: z.string(),
  total: count,
  active: count,
  trials: count,
  expired: count,
  subscribed: count,
  paid: count,
  pending: count,
  unpriced: count,
  revenue: z.object({ currency: z.string(), total: z.string() }).array(),
  recent: hospital.array(),
  expiring: z
    .object({
      id: z.uuid(),
      clinic_id: z.uuid(),
      name: z.string(),
      ends_at: z.string(),
    })
    .array(),
  activity: z
    .object({
      id: z.uuid(),
      action: z.string(),
      resource: z.string(),
      hospital: z.string().nullable(),
      at: z.string(),
    })
    .array(),
})
export type DashboardData = z.infer<typeof dashboardSchema>
