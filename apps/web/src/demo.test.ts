import { expect, it } from 'vitest'
import { demoFetch } from './demo'

const base = 'https://demo.invalid'
const headers = { authorization: 'Bearer demo-session' }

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
