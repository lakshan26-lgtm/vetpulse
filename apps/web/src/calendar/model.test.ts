import { expect, it } from 'vitest'
import { local, range, move, workflow, type Visit } from './model'
import { dailyTotals } from './summary'
it('formats the hospital clock across daylight saving changes', () => {
  expect(local('2026-03-08T06:59:00Z', 'America/New_York')).toBe(
    '2026-03-08T01:59',
  )
  expect(local('2026-03-08T07:00:00Z', 'America/New_York')).toBe(
    '2026-03-08T03:00',
  )
  expect(local('2026-03-08T18:30:00Z', 'Asia/Colombo')).toBe('2026-03-09T00:00')
})
it('uses Monday weeks and navigates leap months without skipping dates', () => {
  expect(range('2028-02-24', 'Month')).toHaveLength(29)
  expect(range('2027-01-01', 'Week')[0]).toBe('2026-12-28')
  expect(move('2028-01-31', 1, true)).toBe('2028-02-01')
})
it('keeps terminal visits closed', () => {
  for (const state of ['COMPLETED', 'NO_SHOW', 'CANCELLED'])
    expect(workflow[state]).toEqual([])
})
it('counts hospital days without using browser-local midnight', () => {
  const rows = ['CANCELLED', 'CHECKED_IN', 'COMPLETED', 'CONFIRMED'].map(
    (status, i) =>
      ({
        status,
        starts_at: i === 3 ? '2026-07-03T19:00Z' : '2026-07-03T02:30Z',
      }) as Visit,
  )
  expect(dailyTotals(rows, '2026-07-03', 'Asia/Colombo')).toEqual({
    Today: 3,
    Cancelled: 1,
    Completed: 1,
    'Checked in': 1,
  })
})
