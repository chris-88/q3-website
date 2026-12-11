import { describe, expect, it } from 'vitest'
import { checkFollowUp, fieldFromServer, showsFollowUp } from './follow-up'

const ID = '6f1c2a8e-3b4d-4e5f-8a9b-0c1d2e3f4a5b'
const base = { name: 'Aoife', phone: '', email: '', when: '6m', note: '' }
const errs = (v: Partial<typeof base>) => {
  const r = checkFollowUp(ID, { ...base, phone: '01 234 5678', ...v })
  return 'errors' in r ? r.errors : []
}

describe('leave your number', () => {
  it('is offered for timing and budget, and only with a calculation', () => {
    expect(showsFollowUp('timing', ID)).toBe(true)
    expect(showsFollowUp('budget', ID)).toBe(true)
    expect(showsFollowUp('area', ID)).toBe(false)
    expect(showsFollowUp('rent', ID)).toBe(false)
    expect(showsFollowUp('timing', null)).toBe(false)
  })

  it('needs a name, when, and one of phone or email', () => {
    expect(checkFollowUp(ID, { ...base, name: ' ', when: '' })).toEqual({
      errors: ['name', 'contact', 'when'],
    })
    expect(checkFollowUp(ID, { ...base, phone: '087 123 4567' })).toEqual({
      request: { id: ID, name: 'Aoife', phone: '087 123 4567', when: '6m' },
    })
    expect(
      checkFollowUp(ID, { ...base, email: ' aoife@example.com ', note: ' Kitchen first ' }),
    ).toEqual({
      request: {
        id: ID,
        name: 'Aoife',
        email: 'aoife@example.com',
        when: '6m',
        note: 'Kitchen first',
      },
    })
  })

  it('checks phone, email, name and note as the backend does', () => {
    expect(errs({ phone: '12-34' })).toEqual(['phone'])
    expect(errs({ phone: '+353 (1) 234-5678' })).toEqual([])
    expect(errs({ phone: '087 abc 4567' })).toEqual(['phone'])
    expect(errs({ phone: '1'.repeat(31) })).toEqual(['phone'])
    expect(errs({ email: 'not an email' })).toEqual(['email'])
    expect(errs({ name: 'a'.repeat(81) })).toEqual(['name'])
    expect(errs({ note: 'a'.repeat(501) })).toEqual(['note'])
    expect(errs({ when: '9m' })).toEqual(['when'])
  })

  it('puts a server field error on the matching field', () => {
    expect(fieldFromServer('contact')).toBe('contact')
    expect(fieldFromServer('phone')).toBe('phone')
    expect(fieldFromServer('id')).toBeNull()
    expect(fieldFromServer(null)).toBeNull()
  })
})
