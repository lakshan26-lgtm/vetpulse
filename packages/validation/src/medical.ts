import { z } from 'zod'

export const soapSections = {
  Subjective: [
    'chief_complaint',
    'owner_observations',
    'symptoms',
    'medical_history',
    'current_medications',
  ],
  Objective: [
    'physical_examination_findings',
    'laboratory_findings',
    'clinical_observations',
  ],
  Assessment: ['clinical_assessment'],
  Plan: [
    'treatment_plan',
    'recommended_investigations',
    'dietary_recommendations',
    'home_care_instructions',
    'additional_instructions',
  ],
} as const
export const vitalFields = {
  weight_kg: 'Body weight (kg)',
  temperature_c: 'Body temperature (°C)',
  heart_rate: 'Heart rate (bpm)',
  respiratory_rate: 'Respiratory rate (breaths/min)',
} as const
export const prescriptionFields = [
  'medication',
  'dosage',
  'unit',
  'route',
  'frequency',
  'duration',
  'instructions',
] as const
export const attachmentCategories = [
  'Lab report',
  'X-ray',
  'Ultrasound',
  'Clinical photo',
  'External document',
] as const
const note = z.string().max(4000)
const required = note.trim().min(1)
export const prescriptionSchema = z.object({
  medication: required,
  dosage: required,
  unit: required,
  route: required,
  frequency: required,
  duration: required,
  instructions: note,
})
export type Prescription = z.infer<typeof prescriptionSchema>
export const clinicalContent = z.object({
  soap: z.record(z.string(), note),
  diagnoses: z.record(z.string(), note),
  vitals: z.object({
    weight_kg: z.number().positive().nullable(),
    temperature_c: z.number().nullable(),
    heart_rate: z.number().int().positive().nullable(),
    respiratory_rate: z.number().int().positive().nullable(),
  }),
  prescriptions: z.array(prescriptionSchema).max(50),
  follow_up: z.iso.date().nullable(),
  reason: note,
  attachments: z
    .array(
      z.object({
        path: z.string(),
        filename: z.string().min(1).max(255),
        category: z.enum(attachmentCategories),
      }),
    )
    .max(30),
})
export const clinicalFile = z
  .instanceof(File)
  .refine(
    (f) =>
      f.size > 0 &&
      f.size <= 10485760 &&
      ['application/pdf', 'image/png', 'image/jpeg'].includes(f.type),
  )
