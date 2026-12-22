import { z } from 'zod'
export const staffRoles = ['CLINIC_ADMIN', 'VET', 'RECEPTIONIST'] as const
const role = z.enum(staffRoles)
export const staffSchema = z.object({
  first: z.string().trim().min(1, 'Enter first name').max(100),
  last: z.string().trim().min(1, 'Enter last name').max(100),
  email: z.email().max(254),
  telephone: z.string().trim().max(40),
  role,
  specialization: z.string().trim().max(160),
  registration: z.string().trim().max(100),
})
export type StaffFields = z.infer<typeof staffSchema>
export const directoryRows = z.array(
  z.object({
    first: z.string(),
    last: z.string(),
    email: z.string(),
    role,
    telephone: z.string().default(''),
    specialization: z.string().default(''),
    registration: z.string().default(''),
    id: z.string(),
    status: z.enum(['Active', 'Inactive', 'Pending']),
    invitation: z.enum(['Pending', 'Accepted', 'Direct']),
    joined: z.string().nullable(),
  }),
)
export type StaffRow = z.infer<typeof directoryRows>[number]
export const offers = z.array(
  z.object({ id: z.string(), tenant: z.string(), hospital: z.string(), role }),
)
