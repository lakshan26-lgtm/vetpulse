import { expect, it } from 'vitest'
import { greetingSchema } from './index'
it('trims display names', () => {
  expect(greetingSchema.parse({ name: '  Zoë  ' })).toEqual({ name: 'Zoë' })
})
it.each(['   ', 'x'.repeat(33)])('rejects invalid names (%s)', (name) => {
  expect(greetingSchema.safeParse({ name }).success).toBe(false)
})
