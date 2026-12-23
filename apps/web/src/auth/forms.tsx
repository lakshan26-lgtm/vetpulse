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
import { configured, getSupabase, createLinkClient, isDemo } from '../supabase'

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
  if (isDemo && forgot)
    return (
      <AuthenticationLayout>
        <h1 className="text-3xl">Demo sign-in</h1>
        <p>
          This demo does not send reset emails. Use the sample credentials on
          the sign-in page.
        </p>
        <Link className={linkClass} to="/login">
          Back to sign in
        </Link>
      </AuthenticationLayout>
    )
  return (
    <AuthenticationLayout>
      <div>
        <h1 className="text-3xl">
          {forgot ? 'Forgot password?' : 'Welcome back'}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {isDemo
            ? 'Use the sample account below. No personal information is needed.'
            : forgot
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
            defaultValue={isDemo ? 'demo@example.invalid' : undefined}
            readOnly={isDemo}
            autoComplete="email"
            type="email"
            placeholder="name@example.com"
            {...register('email')}
            error={errors.email?.message}
          />
          {!forgot && (
            <Input
              label="Password"
              defaultValue={isDemo ? 'DemoOnly123!' : undefined}
              readOnly={isDemo}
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
      {isDemo ? (
        <p className="text-sm">
          Demo password: <code>DemoOnly123!</code>
        </p>
      ) : (
        <Link className={linkClass} to={forgot ? '/login' : '/forgot-password'}>
          {forgot ? 'Back to sign in' : 'Forgot password?'}
        </Link>
      )}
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
  const valid = hasLink()
  const submit = handleSubmit(async ({ password }) => {
    const link = consumeLink()
    if (!link || !configured) return
    const client = createLinkClient()
    try {
      const { error, data } = link.session
        ? await client.auth.setSession(link.session)
        : await client.auth.verifyOtp({
            token_hash: link.token,
            type: invite ? 'invite' : 'recovery',
          })
      if (error || !data.session) throw error
      const result = await client.auth.updateUser({ password })
      if (result.error) throw result.error
      setDone(true)
    } catch {
      setError('root', {
        message:
          'The link or password could not be accepted. Request a new link.',
      })
    } finally {
      await client.auth.signOut({ scope: invite ? 'local' : 'global' })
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
          <Button disabled={isSubmitting}>
            {invite ? 'Accept invitation' : 'Save password'}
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
