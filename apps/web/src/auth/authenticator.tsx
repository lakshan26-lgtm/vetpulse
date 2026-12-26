import { useState } from 'react'
import { AuthenticationLayout } from '@vetpulse/ui/components/layouts'
import { Button } from '@vetpulse/ui/components/button'
import { Input } from '@vetpulse/ui/components/elements'
import { getSupabase } from '../supabase'
import { useAuth } from './context'

export function Authenticator() {
  const { retry, home, logout } = useAuth()
  const [factor, setFactor] = useState<{ id: string; qr?: string }>()
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  async function start() {
    setBusy(true)
    setError('')
    try {
      const { mfa } = getSupabase().auth
      const list = await mfa.listFactors()
      if (list.error) throw list.error
      const existing = list.data.totp[0]
      if (existing) {
        setFactor({ id: existing.id })
        return
      }
      const result = await mfa.enroll({
        factorType: 'totp',
        issuer: 'VetPulse',
      })
      if (result.error) throw result.error
      setFactor({ id: result.data.id, qr: result.data.totp.qr_code })
    } catch {
      setError('Could not open authenticator setup. Sign in again and retry.')
    } finally {
      setBusy(false)
    }
  }
  async function verify(code: string) {
    if (!factor || busy) return
    setBusy(true)
    setError('')
    try {
      const { mfa } = getSupabase().auth
      const result = await mfa.challengeAndVerify({ factorId: factor.id, code })
      if (result.error) throw result.error
      const assurance = await mfa.getAuthenticatorAssuranceLevel()
      if (assurance.data?.currentLevel !== 'aal2') throw Error()
      setFactor(undefined)
      setDone(true)
      await retry()
    } catch {
      setError(
        'Verification failed. Try the latest six-digit code from your authenticator.',
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <AuthenticationLayout>
      <h1 className="text-3xl">Two-step verification</h1>
      {done ? (
        <>
          <p role="status">
            Authenticator verified. Your administrator can now complete account
            setup.
          </p>
          {home !== '/403' && (
            <Button onClick={() => window.location.replace(home)}>
              Open workspace
            </Button>
          )}
        </>
      ) : factor ? (
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            const form = event.currentTarget
            const code = String(new FormData(form).get('code'))
            form.reset()
            void verify(code)
          }}
        >
          {factor.qr && (
            <>
              <p>
                Scan this private QR code using your authenticator app. Keep the
                QR code and verification codes private.
              </p>
              <img
                className="mx-auto w-52 bg-white p-2"
                src={factor.qr}
                alt="Scan to add VetPulse to your authenticator"
              />
            </>
          )}
          <Input
            name="code"
            label="Six-digit authenticator code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            required
          />
          <Button disabled={busy}>Verify code</Button>
        </form>
      ) : (
        <>
          <p>Use your authenticator app to set up or verify this account.</p>
          <Button onClick={start} disabled={busy}>
            Continue with authenticator
          </Button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <Button
        variant="outline"
        disabled={busy}
        onClick={async () => {
          if (await logout()) window.location.replace('/login')
        }}
      >
        Sign out
      </Button>
    </AuthenticationLayout>
  )
}
