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
