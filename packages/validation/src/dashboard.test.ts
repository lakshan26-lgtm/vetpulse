import { expect, it } from 'vitest'
import { clinicDashboardSchema } from './index'

const summary = { has_logo: false, vets: 0, trial_days: 0, activity: null }
it('keeps genuine zero counts and restricted activity distinct from missing data', () => {
  expect(clinicDashboardSchema.parse(summary)).toEqual(summary)
  expect(clinicDashboardSchema.safeParse({}).success).toBe(false)
})
it('rejects invalid counts and unknown audit topics', () => {
  expect(
    clinicDashboardSchema.safeParse({ ...summary, vets: -1 }).success,
  ).toBe(false)
  expect(
    clinicDashboardSchema.safeParse({
      ...summary,
      activity: [
        { topic: 'profiles', action: 'UPDATE', at: '2026-01-01T00:00:00Z' },
      ],
    }).success,
  ).toBe(false)
})
