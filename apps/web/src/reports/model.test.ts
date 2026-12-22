import { expect, it } from 'vitest'
import { reportDates, reportCsv } from './model'

it('uses local calendar boundaries and inclusive date presets', () => {
  const at = new Date('2024-03-01T02:00:00Z')
  expect(reportDates('Today', 'America/Los_Angeles', at)).toEqual([
    '2024-02-29',
    '2024-02-29',
  ])
  expect(reportDates('Last month', 'Asia/Colombo', at)).toEqual([
    '2024-02-01',
    '2024-02-29',
  ])
  expect(reportDates('Last 7 days', 'Asia/Colombo', at)).toEqual([
    '2024-02-24',
    '2024-03-01',
  ])
})
it('preserves zero and distinguishes unavailable values while escaping CSV', () => {
  const csv = reportCsv(
    [['Hospital', 'Hospital "A"']],
    [
      { series: 'Diagnosis', label: '  =1+1', value: 0 },
      { series: 'Rates', label: 'Completion', value: null },
    ],
  )
  expect(csv).toContain('"Hospital","Hospital ""A"""')
  expect(csv).toContain('"Diagnosis","\'  =1+1","0"')
  expect(csv).toContain('"Rates","Completion",""')
})
