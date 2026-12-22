import { describe, it, expect } from 'vitest'
import { directoryPhoto, petInput, ownerInput } from './patients'
describe('directory validation', () => {
  it('requires a contact destination for consent', () => {
    const owner = {
      first_name: ' Jo ',
      last_name: 'Test',
      telephone: '',
      secondary_phone: '',
      email: '',
      channel: 'Email',
      consent: true,
      address: '',
      emergency_contact: '',
      notes: '',
    }
    expect(ownerInput.safeParse(owner).success).toBe(false)
    expect(
      ownerInput.parse({ ...owner, email: 'jo@example.org' }).first_name,
    ).toBe('Jo')
  })
  it('requires a measurement date and excludes conflicting age fields', () => {
    const pet = {
      name: 'Pip',
      species: 'Cat',
      breed: '',
      gender: '',
      markings: '',
      birth_date: '2022-01-01',
      estimated_age: '',
      weight_kg: '4',
      measured_on: '',
      microchip: '',
      sterilized: '',
      allergies: '',
      patient_status: '',
      notes: '',
    }
    expect(petInput.safeParse(pet).success).toBe(false)
    pet.measured_on = '2026-01-01'
    expect(petInput.safeParse(pet).success).toBe(true)
    expect(
      petInput.safeParse({ ...pet, estimated_age: '1 year' }).success,
    ).toBe(false)
  })
  it('rejects oversized or unsupported photos', () => {
    expect(
      directoryPhoto.safeParse(
        new File(['x'], 'bad.svg', { type: 'image/svg+xml' }),
      ).success,
    ).toBe(false)
    expect(
      directoryPhoto.safeParse(
        new File([new Uint8Array(2097153)], 'big.png', { type: 'image/png' }),
      ).success,
    ).toBe(false)
  })
})
