import { expect, it } from 'vitest'
import { clinicalContent, clinicalFile } from './medical'
const content = {
  soap: { chief_complaint: 'Synthetic consult' },
  diagnoses: { confirmed: 'Synthetic finding' },
  vitals: {
    weight_kg: 2,
    temperature_c: null,
    heart_rate: null,
    respiratory_rate: null,
  },
  prescriptions: [],
  follow_up: null,
  reason: '',
  attachments: [],
}
it('accepts a clinical snapshot with optional vitals left blank', () => {
  expect(clinicalContent.safeParse(content).success).toBe(true)
})
it('validates numeric vitals and structured prescriptions', () => {
  expect(
    clinicalContent.safeParse({
      ...content,
      vitals: { ...content.vitals, heart_rate: 1.5 },
    }).success,
  ).toBe(false)
  expect(
    clinicalContent.safeParse({
      ...content,
      prescriptions: [{ medication: 'Fixture' }],
    }).success,
  ).toBe(false)
})
it('rejects unsupported and empty attachments', () => {
  expect(
    clinicalFile.safeParse(
      new File(['x'], 'report.svg', { type: 'image/svg+xml' }),
    ).success,
  ).toBe(false)
  expect(
    clinicalFile.safeParse(
      new File([], 'report.pdf', { type: 'application/pdf' }),
    ).success,
  ).toBe(false)
})
