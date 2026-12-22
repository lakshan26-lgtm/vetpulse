import { z } from 'zod'
const required = z.string().trim().min(1, 'Enter a value')
export const ownerInput = z
  .object({
    first_name: required,
    last_name: required,
    email: z.email().or(z.literal('')),
    telephone: z.string().trim(),
    secondary_phone: z.string(),
    address: z.string(),
    emergency_contact: z.string(),
    channel: z.enum(['', 'Telephone', 'SMS', 'Email']),
    consent: z.boolean(),
    notes: z.string(),
  })
  .refine(
    (v) =>
      !v.consent ||
      (v.channel && (v.channel === 'Email' ? v.email : v.telephone)),
    {
      message:
        'Choose a channel and provide the matching email or telephone for consent.',
    },
  )
export const petInput = z
  .object({
    name: required,
    species: required,
    breed: z.string(),
    gender: z.string(),
    birth_date: z.string(),
    estimated_age: z.string().trim(),
    markings: z.string(),
    weight_kg: z.string(),
    measured_on: z.string(),
    microchip: z.string(),
    sterilized: z.enum(['', 'true', 'false']),
    allergies: z.string(),
    patient_status: z.string(),
    notes: z.string(),
  })
  .refine((v) => !(v.birth_date && v.estimated_age), {
    message: 'Use either date of birth or estimated age.',
  })
  .refine(
    (v) =>
      v.weight_kg ? Number(v.weight_kg) > 0 && !!v.measured_on : !v.measured_on,
    { message: 'Provide a positive weight and measurement date together.' },
  )
export const directoryPhoto = z
  .instanceof(File)
  .refine(
    (f) =>
      f.size > 0 &&
      f.size <= 2097152 &&
      ['image/png', 'image/jpeg'].includes(f.type),
  )
