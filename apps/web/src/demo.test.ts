import { expect, it } from 'vitest'
import { demoFetch } from './demo'

const base = 'https://demo.invalid'
const headers = { authorization: 'Bearer demo-session' }

it('limits staff changes to the demo hospital and protects the signed-in admin', async () => {
  const staff = (operation: string, fields: object, tenant = 'demo') =>
    demoFetch(base + '/functions/v1/staff', {
      method: 'POST',
      headers,
      body: JSON.stringify({ operation, tenant, fields }),
    })
  const fields = {
    first: 'Mira',
    last: 'Test',
    email: 'mira@example.invalid',
    role: 'VET',
    telephone: '',
    specialization: '',
    registration: '',
  }
  expect((await staff('invite', fields, 'foreign')).status).toBe(403)
  expect((await staff('invite', { ...fields, role: 'SUPER_ADMIN' })).ok).toBe(
    false,
  )
  expect((await staff('deactivate', { id: 'demo-admin' })).ok).toBe(false)
  expect((await staff('edit', { ...fields, id: 'demo-admin' })).ok).toBe(false)
  expect((await staff('invite', fields)).ok).toBe(true)
  expect(
    await (
      await staff('invite', { ...fields, email: 'MIRA@example.invalid' })
    ).json(),
  ).toEqual({ code: 'duplicate' })
})

it('denies external requests, unauthorized reads, writes and recovery email', async () => {
  for (const path of [
    '/rest/v1/pets',
    '/rest/v1/rpc/save_directory',
    '/auth/v1/recover',
  ]) {
    expect(
      (await demoFetch(base + path, { headers, method: 'POST' })).status,
    ).toBe(403)
  }
  expect((await demoFetch(base + '/rest/v1/pets')).status).toBe(403)
  expect(
    (await demoFetch('https://other.invalid/rest/v1/pets', { headers })).status,
  ).toBe(403)
})

it('links each synthetic pet to a demo owner', async () => {
  const pets = await (
    await demoFetch(base + '/rest/v1/pets', { headers })
  ).json()
  const owners = await (
    await demoFetch(base + '/rest/v1/pet_owners', { headers })
  ).json()
  expect(pets).toHaveLength(4)
  expect(owners).toHaveLength(3)
  for (const pet of pets)
    expect(owners).toContainEqual(
      expect.objectContaining({ id: pet.primary_owner_id }),
    )
})
