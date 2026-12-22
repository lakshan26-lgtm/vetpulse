import { expect, it } from 'vitest'
import { certificateSchema, complianceSchema } from './vaccinations'
it('accepts an empty compliance cohort without inventing eligible patients', () => {
  expect(
    complianceSchema.parse({
      eligible: 0,
      current: 0,
      upcoming: 0,
      overdue: 0,
      today: 0,
      within7: 0,
      within14: 0,
      within30: 0,
      species: [],
      months: [],
    }).eligible,
  ).toBe(0)
})
it('requires batch and responsible vet on certificate entries', () => {
  const fields = {
    hospital: 'Hospital',
    patient: 'Patient',
    species: 'Cat',
    breed: null,
    patient_id: 'fixture',
    owner: 'Owner',
  }
  expect(
    certificateSchema.safeParse({
      ...fields,
      history: [{ name: 'Fixture', date: '2026-01-01', external: false }],
    }).success,
  ).toBe(false)
})
