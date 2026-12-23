import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  staffSchema,
  staffRoles,
  type StaffRow,
  type StaffFields,
} from '@vetpulse/validation'
import { Button } from '@vetpulse/ui/components/button'
import { Input, Select } from '@vetpulse/ui/components/elements'
import { Dialog, ConfirmDialog } from '@vetpulse/ui/components/overlays'
import { labels, useStaffAction } from './actions'
import { isDemo } from '../supabase'

export function Editor({
  member,
  tenant,
  disabled,
  initial = false,
  notify,
}: {
  member?: StaffRow
  tenant: string
  disabled: boolean
  initial?: boolean
  notify: (msg: string) => void
}) {
  const [open, setOpen] = useState(initial && !disabled)
  const [photo, setPhoto] = useState<string>()
  const [loading, setLoading] = useState(false)
  const [photoError, setPhotoError] = useState('')
  const save = useStaffAction()
  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors },
  } = useForm<StaffFields>({
    resolver: zodResolver(staffSchema),
    defaultValues: member ?? {
      role: 'VET',
      telephone: '',
      specialization: '',
      registration: '',
    },
  })
  const role = useWatch({ control, name: 'role' })
  const title = member
    ? 'Edit staff'
    : isDemo
      ? 'Add user'
      : 'Invite staff member'
  const submit = handleSubmit((fields) =>
    save.mutate(
      {
        tenant,
        operation: member ? 'edit' : 'invite',
        fields: { ...fields, id: member?.id, photo },
      },
      {
        onSuccess: () => {
          notify(
            member
              ? 'Staff details saved.'
              : isDemo
                ? 'Demo user added.'
                : 'Invitation sent.',
          )
          if (!member) reset()
          setOpen(false)
        },
      },
    ),
  )
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        setOpen(value)
        if (value) {
          reset(member)
          setPhoto(undefined)
          setPhotoError('')
          save.reset()
        }
      }}
      title={title}
      description={
        isDemo
          ? 'Use fictional details only. Changes stay in this tab. No invitation or login is created.'
          : member
            ? 'Changes apply only to this hospital. Sign-in email is managed by the account holder.'
            : 'An email will ask this person to join your hospital.'
      }
      trigger={<Button disabled={disabled}>{title}</Button>}
    >
      <form
        className="grid gap-4"
        onSubmit={member ? (event) => event.preventDefault() : submit}
      >
        <Input
          label="First name"
          required
          {...register('first')}
          error={errors.first?.message}
        />
        <Input
          label="Last name"
          required
          {...register('last')}
          error={errors.last?.message}
        />
        <Input
          label="Email address"
          required
          type="email"
          readOnly={!!member && !isDemo}
          {...register('email')}
          error={errors.email?.message}
        />
        <Input
          label="Telephone"
          type="tel"
          {...register('telephone')}
          error={errors.telephone?.message}
        />
        <Select label="Hospital role" {...register('role')}>
          {staffRoles.map((r) => (
            <option key={r} value={r}>
              {labels[r]}
            </option>
          ))}
        </Select>
        {role === 'VET' && (
          <Input
            label="Specialization"
            {...register('specialization')}
            error={errors.specialization?.message}
          />
        )}
        <Input
          label="Professional registration number"
          {...register('registration')}
          error={errors.registration?.message}
        />
        {!isDemo && (
          <Input
            label="Profile photo · PNG or JPEG up to 250 KiB"
            type="file"
            accept="image/png,image/jpeg"
            error={photoError}
            disabled={loading}
            onChange={(e) => {
              const file = e.target.files?.[0]
              setPhoto(undefined)
              setPhotoError('')
              if (!file) return
              if (
                !['image/png', 'image/jpeg'].includes(file.type) ||
                !file.size ||
                file.size > 256000
              )
                return setPhotoError('Choose a PNG or JPEG up to 250 KiB.')
              const reader = new FileReader()
              setLoading(true)
              reader.onload = () => setPhoto(String(reader.result))
              reader.onerror = () => setPhotoError('Cannot read photo.')
              reader.onloadend = () => setLoading(false)
              reader.readAsDataURL(file)
            }}
          />
        )}
        {!isDemo && member && (
          <label>
            <input
              type="checkbox"
              checked={photo === ''}
              disabled={loading}
              onChange={(e) => setPhoto(e.target.checked ? '' : undefined)}
            />{' '}
            Remove current photo
          </label>
        )}
        {save.error && <p role="alert">{save.error.message}</p>}
        {member ? (
          <ConfirmDialog
            title="Save staff changes?"
            description={
              isDemo
                ? 'Update this sample user in this tab?'
                : 'Role changes affect this person’s hospital access immediately.'
            }
            trigger={
              <Button
                type="button"
                disabled={disabled || loading || !!photoError || save.isPending}
              >
                Save changes
              </Button>
            }
            onConfirm={() => void submit()}
          />
        ) : (
          <Button
            disabled={disabled || loading || !!photoError || save.isPending}
          >
            {isDemo ? 'Add user' : 'Send invitation'}
          </Button>
        )}
      </form>
    </Dialog>
  )
}
