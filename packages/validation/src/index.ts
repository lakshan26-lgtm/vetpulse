import { z } from 'zod'
export const greetingSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter a name.')
    .max(32, 'Use 32 characters or fewer.'),
})
export type Greeting = z.infer<typeof greetingSchema>

export const emailSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
})
export const onboardingSchema = emailSchema.extend({
  hospital: z.string().trim().min(1, 'Enter a hospital name.').max(150),
  days: z.number().int().min(1).max(3650),
})
export type Onboarding = z.infer<typeof onboardingSchema>
export const loginSchema = emailSchema.extend({
  password: z.string().min(1, 'Enter your password.'),
})
export const passwordSchema = z
  .object({
    password: z.string().min(6, 'Use at least 6 characters.'),
    confirm: z.string(),
  })
  .refine((data) => data.password === data.confirm, {
    path: ['confirm'],
    message: 'Passwords must match.',
  })
export * from './platform'
export const fileSchema = z
  .instanceof(File)
  .refine(
    (f) =>
      f.size > 0 &&
      f.size <= 10485760 &&
      ['image/png', 'image/jpeg', 'application/pdf'].includes(f.type),
  )
export const clinicDashboardSchema = z.object({
  vets: z.number().int().nonnegative(),
  trial_days: z.number().int().nonnegative(),
  patients: z.number().int().nonnegative().optional(),
  owners: z.number().int().nonnegative().optional(),
  recent_patients: z
    .array(z.object({ id: z.uuid(), name: z.string(), species: z.string() }))
    .optional(),
  distribution: z
    .array(
      z.object({ species: z.string(), total: z.number().int().nonnegative() }),
    )
    .optional(),
  has_logo: z.boolean(),
  activity: z
    .array(
      z.object({
        topic: z.enum([
          'clinics',
          'clinic_settings',
          'subscriptions',
          'payments',
        ]),
        action: z.enum(['INSERT', 'UPDATE', 'DELETE']),
        at: z.string().datetime({ offset: true }),
      }),
    )
    .nullable(),
})
export * from './staff'
export * from './patients'
export * from './medical'
export * from './vaccinations'
export * from './notifications'
export const inboxText = (limit: number) => z.string().trim().min(1).max(limit)
export * from './owner'
