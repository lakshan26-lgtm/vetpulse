import { Logo } from '@vetpulse/ui/components/brand'
import { ThemeToggle } from '@vetpulse/ui/components/theme'
import { useState } from 'react'
import { Heart, SlidersHorizontal, X } from 'lucide-react'
import * as Dialog from '@radix-ui/react-dialog'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Button } from '@vetpulse/ui/components/button'
import { greetingSchema, type Greeting } from '@vetpulse/validation'
import pets from './pets.svg'

export function Welcome() {
  const [name, setName] = useState('')
  const [open, setOpen] = useState(false)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<Greeting>({ resolver: zodResolver(greetingSchema) })
  return (
    <div className="mx-auto flex min-h-dvh max-w-7xl flex-col px-3 sm:px-12">
      <header className="flex items-center flex-wrap justify-between gap-1 py-6 sm:py-9">
        <Logo />
        <div className="ml-auto flex items-center">
          <Dialog.Root
            open={open}
            onOpenChange={(next) => {
              reset({ name })
              setOpen(next)
            }}
          >
            <Dialog.Trigger asChild>
              <Button className="px-3 sm:px-5" variant="outline">
                <SlidersHorizontal size={16} aria-hidden />
                Personalize
              </Button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 bg-black/50" />
              <Dialog.Content className="fixed left-1/2 top-1/2 w-[min(92%,26rem)] -translate-1/2 max-h-[90dvh] overflow-auto rounded-3xl bg-background p-7 shadow-xl">
                <Dialog.Title className="text-xl font-extrabold">
                  Personalize your welcome
                </Dialog.Title>
                <Dialog.Description className="mt-2 text-muted-foreground">
                  Your name stays on this page until you refresh.
                </Dialog.Description>
                <form
                  className="mt-5 grid gap-3"
                  onSubmit={handleSubmit((data) => {
                    setName(data.name)
                    setOpen(false)
                  })}
                >
                  <label htmlFor="name" className="font-bold">
                    First name
                  </label>
                  <input
                    id="name"
                    className="rounded-xl border border-muted-foreground bg-card p-3"
                    {...register('name')}
                    aria-invalid={!!errors.name}
                    aria-describedby={errors.name ? 'error' : undefined}
                  />
                  {errors.name && (
                    <p id="error" role="alert" className="text-destructive">
                      {errors.name.message}
                    </p>
                  )}
                  <Button>Save greeting</Button>
                  {name && (
                    <Button
                      variant="outline"
                      type="button"
                      onClick={() => {
                        setName('')
                        setOpen(false)
                      }}
                    >
                      Reset greeting
                    </Button>
                  )}
                </form>
                <Dialog.Close
                  aria-label="Close"
                  className="absolute right-2 top-2 grid size-10 cursor-pointer place-items-center rounded-full"
                >
                  <X size={18} />
                </Dialog.Close>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
          <ThemeToggle />
        </div>
      </header>
      <main className="flex flex-1 flex-col items-center justify-center py-8 text-center">
        <img
          src={pets}
          alt=""
          width="440"
          height="290"
          className="mb-7 w-[min(100%,26rem)]"
        />
        <h1
          aria-live="polite"
          className="max-w-full text-[clamp(2.25rem,6vw,4.75rem)] leading-tight font-black tracking-[-0.05em] [overflow-wrap:anywhere]"
        >
          {name ? 'Welcome, ' : 'Welcome to '}
          <span className="text-primary">{name || 'VetPulse'}</span>
          <span className="text-secondary">.</span>
        </h1>
        <p className="mt-4 max-w-md text-lg leading-relaxed text-muted-foreground sm:text-xl">
          A shared workspace for veterinary teams to care for pets and the
          people who love them.
        </p>
        <a
          href="/login"
          className="mt-6 rounded-full bg-primary px-7 py-3 text-sm font-bold text-primary-foreground hover:bg-foreground"
        >
          Sign in
        </a>
      </main>
      <footer className="flex items-center justify-center gap-2 py-8 text-sm font-semibold text-muted-foreground">
        Made with{' '}
        <Heart
          aria-label="love"
          className="fill-secondary text-secondary"
          size={16}
        />{' '}
        for veterinary teams
      </footer>
    </div>
  )
}
