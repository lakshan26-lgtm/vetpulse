import { hasLink, consumeLink } from './links'
import { recordIncident } from '../operations'
import { useState } from 'react'
import { Link } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Button } from '@vetpulse/ui/components/button'
import { Input } from '@vetpulse/ui/components/elements'
import { AuthenticationLayout } from '@vetpulse/ui/components/layouts'
import { emailSchema, loginSchema, passwordSchema } from '@vetpulse/validation'
import { configured, getSupabase, createLinkClient } from '../supabase'

const linkClass =
  'inline-block py-2 text-sm font-semibold text-primary underline underline-offset-4'
const unconfigured =
  'Sign-in is unavailable. Ask your administrator to configure Supabase.'
export function Credentials({ forgot = false }: { forgot?: boolean }) {
  const [sent, setSent] = useState(false)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(
      forgot
        ? emailSchema.extend({
            password: loginSchema.shape.password.optional(),
          })
        : loginSchema,
    ),
  })
  const submit = handleSubmit(async ({ email, password }) => {
    try {
      const auth = getSupabase().auth
      if (forgot) {
        const { error } = await auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin + '/reset-password',
        })
        if (
          error &&
          (!error.status || error.status >= 500 || error.status === 429)
        )
          throw error
        setSent(true)
      } else {
        const { error } = await auth.signInWithPassword({
          email,
          password: password ?? '',
        })
        if (error) {
          recordIncident('login_failed')
          throw error
        }
      }
    } catch {
      setError('root', {
        message: forgot
          ? 'Unable to request a link. Please try again later.'
          : 'Unable to sign in. Check your credentials or contact your administrator.',
      })
    }
  })
  return (
    <AuthenticationLayout>
      <div>
        <h1 className="text-3xl">
          {forgot ? 'Forgot password?' : 'Welcome back'}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {forgot
            ? 'Enter your work email to request a reset link.'
            : 'Sign in to your VetPulse workspace.'}
        </p>
      </div>
      {sent ? (
        <p role="status">
          If this address is eligible, a reset link will arrive by email.
        </p>
      ) : (
        <form noValidate onSubmit={submit} className="grid gap-5">
          <Input
            label="Email address"
            autoComplete="email"
            type="email"
            placeholder="name@example.com"
            {...register('email')}
            error={errors.email?.message}
          />
          {!forgot && (
            <Input
              label="Password"
              autoComplete="current-password"
              type="password"
              {...register('password')}
              error={errors.password?.message}
            />
          )}
          {(!configured || errors.root) && (
            <p role="alert" className="text-destructive">
              {configured ? errors.root?.message : unconfigured}
            </p>
          )}
          <Button disabled={!configured || isSubmitting}>
            {isSubmitting
              ? 'Please wait…'
              : forgot
                ? 'Send reset link'
                : 'Sign in'}
          </Button>
        </form>
      )}
      <Link className={linkClass} to={forgot ? '/login' : '/forgot-password'}>
        {forgot ? 'Back to sign in' : 'Forgot password?'}
      </Link>
    </AuthenticationLayout>
  )
}

export function SetPassword({ invite = false }: { invite?: boolean }) {
  const [done, setDone] = useState(false)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(passwordSchema) })
  const [valid] = useState(hasLink)
  const [pending, setPending] = useState<{
    client: ReturnType<typeof createLinkClient>
    factorId: string
  }>()
  const [code, setCode] = useState('')
  const [codeError, setCodeError] = useState('')
  const submit = handleSubmit(async ({ password }) => {
    if (!configured) return
    const client = pending?.client ?? createLinkClient()
    let waiting = false
    let saved = false
    try {
      if (!pending) {
        const link = consumeLink()
        if (!link) throw Error()
        const { error, data } = link.session
          ? await client.auth.setSession(link.session)
          : await client.auth.verifyOtp({
              token_hash: link.token,
              type: invite ? 'invite' : 'recovery',
            })
        if (error || !data.session) throw error
        if (!invite) {
          const factors = await client.auth.mfa.listFactors()
          if (factors.error) throw factors.error
          const factor = factors.data.totp[0]
          if (factor) {
            setPending({ client, factorId: factor.id })
            waiting = true
            return
          }
        }
      } else {
        setCode('')
        const verification = await client.auth.mfa.challengeAndVerify({
          factorId: pending.factorId,
          code,
        })
        if (verification.error) {
          if (verification.error.code !== 'mfa_verification_failed')
            throw verification.error
          setCodeError('Code not accepted. Enter a fresh authenticator code.')
          waiting = true
          return
        }
      }
      const result = await client.auth.updateUser({ password })
      if (result.error) throw result.error
      saved = true
      setDone(true)
    } catch {
      setError('root', {
        message:
          'The link or password could not be accepted. Request a new link.',
      })
    } finally {
      if (!waiting) {
        setPending(undefined)
        await client.auth.signOut({
          scope: saved && !invite ? 'global' : 'local',
        })
      }
    }
  })
  return (
    <AuthenticationLayout>
      <h1 className="text-3xl">
        {invite ? 'Accept invitation' : 'Reset password'}
      </h1>
      {done ? (
        <p role="status">Your password is set. Sign in to continue.</p>
      ) : errors.root || !valid || !configured ? (
        <p role="alert">
          {errors.root?.message ??
            (!configured
              ? unconfigured
              : 'This link is missing or expired. Request a new link.')}
        </p>
      ) : (
        <form onSubmit={submit} className="grid gap-5">
          <Input
            label="New password"
            type="password"
            autoComplete="new-password"
            {...register('password')}
            error={errors.password?.message}
          />
          <Input
            label="Confirm password"
            type="password"
            autoComplete="new-password"
            {...register('confirm')}
            error={errors.confirm?.message}
          />
          {pending && (
            <>
              <p>
                Enter the current code from your authenticator app to finish
                resetting your password.
              </p>
              <Input
                label="Six-digit authenticator code"
                autoComplete="one-time-code"
                inputMode="numeric"
                required
                pattern="[0-9]{6}"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value)
                  setCodeError('')
                }}
              />
              {codeError && <p role="alert">{codeError}</p>}
            </>
          )}
          <Button disabled={isSubmitting}>
            {pending
              ? 'Verify and save password'
              : invite
                ? 'Accept invitation'
                : 'Save password'}
          </Button>
        </form>
      )}
      <Link
        className={linkClass}
        to={!done && !invite ? '/forgot-password' : '/login'}
      >
        {!done && !invite ? 'Request a new link' : 'Back to sign in'}
      </Link>
    </AuthenticationLayout>
  )
}
