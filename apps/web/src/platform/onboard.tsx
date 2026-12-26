import { useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Button } from '@vetpulse/ui/components/button'
import { Input } from '@vetpulse/ui/components/elements'
import { Dialog } from '@vetpulse/ui/components/overlays'
import {
  emailSchema,
  onboardingSchema,
  type Onboarding,
} from '@vetpulse/validation'
import { getSupabase } from '../supabase'

export function OnboardHospital() {
  const [open, setOpen] = useState(false)
  const [review, setReview] = useState<Onboarding>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const request = useRef<{ key: string; id: string } | undefined>(undefined)
  const navigate = useNavigate()
  const cache = useQueryClient()
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<Onboarding>({ resolver: zodResolver(onboardingSchema) })
  async function create() {
    if (!review || busy) return
    setBusy(true)
    setError('')
    try {
      const key = JSON.stringify(review)
      if (request.current?.key !== key)
        request.current = { key, id: crypto.randomUUID() }
      const { data, error } = await getSupabase().rpc('platform_onboard', {
        request_id: request.current.id,
        hospital_name: review.hospital,
        admin_email: review.email,
        trial_days: review.days,
      })
      if (error || !data) {
        setError(
          error?.code === '42501'
            ? 'Verify your Super Admin session with your authenticator first.'
            : error?.code === 'P0002'
              ? 'Check the administrator email. The invited user must verify their email and sign in first.'
              : 'Could not confirm creation. Check Hospitals before starting another request.',
        )
        return
      }
      void cache.invalidateQueries({ queryKey: ['platform'] })
      navigate('/platform/hospitals/' + data)
    } catch {
      setError(
        'Connection interrupted. Retry this request to check the result.',
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog
      title="Add hospital"
      description="Choose an invited administrator who has verified their email and signed in. The trial starts when you create the hospital."
      open={open}
      onOpenChange={(value) => {
        if (!busy) setOpen(value)
      }}
      trigger={<Button>Add hospital</Button>}
    >
      {review ? (
        <div className="grid gap-4">
          <p className="break-words">
            <strong>{review.hospital}</strong> will have a {review.days}-day
            trial. The first hospital administrator will be{' '}
            <strong>{review.email}</strong>.
          </p>
          {error && <p role="alert">{error}</p>}
          <Button disabled={busy} onClick={create}>
            {busy ? 'Creating…' : 'Create hospital'}
          </Button>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => {
              setReview(undefined)
              setError('')
            }}
          >
            Edit details
          </Button>
        </div>
      ) : (
        <form
          className="grid gap-4"
          onSubmit={handleSubmit((values) => setReview(values))}
        >
          <Input
            required
            label="Hospital name"
            maxLength={150}
            {...register('hospital')}
            error={errors.hospital?.message}
          />
          <Input
            required
            type="email"
            label="First administrator email"
            {...register('email')}
            error={errors.email?.message}
          />
          <Input
            required
            type="number"
            min={1}
            max={3650}
            label="Trial length in days"
            {...register('days', { valueAsNumber: true })}
            error={errors.days?.message}
          />
          <Button>Review hospital</Button>
        </form>
      )}
    </Dialog>
  )
}

export function InviteAdministrator() {
  const [open, setOpen] = useState(false)
  const [sent, setSent] = useState(false)
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<{ email: string }>({ resolver: zodResolver(emailSchema) })
  const send = handleSubmit(async ({ email }) => {
    try {
      const { data, error } = await getSupabase().functions.invoke('staff', {
        body: { operation: 'invite_administrator', fields: { email } },
      })
      if (!error && data?.code === 'ok') {
        setSent(true)
        return
      }
      const status = error?.context?.status
      setError('root', {
        message:
          status === 429
            ? 'Email limit reached. Wait before requesting another invitation.'
            : status === 403 || status === 401
              ? 'Sign in and complete two-step verification first.'
              : 'Invitation could not be confirmed. If the recipient already accepted an invitation, use Add hospital.',
      })
    } catch {
      setError('root', {
        message: 'Connection interrupted. Check delivery before retrying.',
      })
    }
  })
  return (
    <Dialog
      title="Invite administrator"
      description="Invite the first hospital administrator. They must set a password and sign in before you add the hospital. This email alone grants no hospital access."
      trigger={<Button variant="outline">Invite administrator</Button>}
      open={open}
      onOpenChange={(value) => {
        if (isSubmitting) return
        setOpen(value)
        if (!value) {
          reset()
          setSent(false)
        }
      }}
    >
      {sent ? (
        <p role="status">
          Invitation sent. Once the recipient signs in, choose Add hospital and
          enter the same email.
        </p>
      ) : (
        <form className="grid gap-4" onSubmit={send}>
          <Input
            required
            type="email"
            maxLength={254}
            label="Administrator email"
            {...register('email')}
            error={errors.email?.message}
          />
          {errors.root && <p role="alert">{errors.root.message}</p>}
          <Button disabled={isSubmitting}>
            {isSubmitting ? 'Sending?' : 'Send invitation'}
          </Button>
        </form>
      )}
    </Dialog>
  )
}
