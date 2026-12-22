import { useState, useEffect, useRef } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { inboxText } from '@vetpulse/validation'
import { useQuery } from '@tanstack/react-query'
import { Input, Select } from '@vetpulse/ui/components/elements'
import { Button } from '@vetpulse/ui/components/button'
import { files } from './data'

function Preview({ file }: { file: Blob }) {
  const link = useRef<HTMLAnchorElement>(null)
  const image = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const value = URL.createObjectURL(file)
    if (link.current) link.current.href = value
    if (image.current) image.current.src = value
    return () => URL.revokeObjectURL(value)
  }, [file])
  return (
    <a
      ref={link}
      className="underline"
      download={
        'attachment.' +
        (file.type === 'application/pdf'
          ? 'pdf'
          : file.type === 'image/png'
            ? 'png'
            : 'jpg')
      }
    >
      {file.type.startsWith('image/') && (
        <img
          ref={image}
          alt="Attachment preview"
          className="max-h-36 rounded-lg"
        />
      )}
      Download · {Math.ceil(file.size / 1024)} KB
    </a>
  )
}
export function Attachment({ path }: { path: string }) {
  const result = useQuery({
    queryKey: ['private-file', path],
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const { data, error } = await files().download(path)
      if (error) throw error
      return data
    },
  })
  return result.data ? (
    <Preview file={result.data} />
  ) : (
    <span>{result.isError ? 'File unavailable' : 'Loading file…'}</span>
  )
}
type Form = { body: string; file?: FileList }
const snippets = [
  'Thank you for your message. We’ll follow up shortly.',
  'Please call the hospital to arrange a visit.',
  'Could you confirm a convenient time to call?',
]
export function Composer({
  channel,
  reply,
  submit,
  tenant,
}: {
  channel: string
  reply: boolean
  tenant: string
  submit: (op: string, data: Record<string, string>) => Promise<string>
}) {
  const [note, setNote] = useState(!reply)
  const [preview, toggle] = useState(false)
  const {
    register,
    control,
    setValue,
    handleSubmit,
    reset,
    setError,
    formState: { isSubmitting, errors },
  } = useForm<Form>()
  const file = useWatch({ control, name: 'file' })?.[0]
  const body = useWatch({ control, name: 'body' }) ?? ''
  const limit = note
    ? 4000
    : channel === 'SMS'
      ? 160
      : channel === 'WHATSAPP'
        ? 1024
        : 4000
  const attach = !note && channel !== 'SMS'
  return (
    <form
      className="grid min-w-0 gap-3 border-t pt-4"
      onSubmit={handleSubmit(async (values) => {
        const text = inboxText(limit).safeParse(values.body)
        if (!text.success) {
          setError('root', {
            message: 'Enter a message within the character limit.',
          })
          return
        }
        const data: Record<string, string> = {
          body: text.data,
          request: crypto.randomUUID(),
        }
        if (attach && file) {
          const ext = new Map([
            ['image/png', 'png'],
            ['image/jpeg', 'jpg'],
            ['application/pdf', 'pdf'],
          ]).get(file.type)
          if (!ext || file.size > 5242880 || !file.size) {
            setError('root', {
              message: 'Choose a PNG, JPEG or PDF up to 5 MB.',
            })
            return
          }
          data.path = tenant + '/' + crypto.randomUUID() + '.' + ext
          const { error } = await files().upload(data.path, file)
          if (error) {
            setError('root', { message: 'Private upload failed.' })
            return
          }
        }
        try {
          await submit(note ? 'note' : 'send', data)
          reset()
          toggle(false)
        } catch {
          setError('root', {
            message:
              'Check consent, preferred channel, quiet hours and conversation status.',
          })
        }
      })}
    >
      <fieldset disabled={isSubmitting} className="grid min-w-0 gap-3">
        <Select
          label="Compose"
          value={note ? 'note' : 'send'}
          onChange={(e) => {
            setNote(e.target.value === 'note')
            reset()
            toggle(false)
          }}
        >
          {reply && <option value="send">Reply via {channel}</option>}
          <option value="note">Internal note · staff only</option>
        </Select>
        {!note && (
          <Select
            label="Insert template"
            value=""
            onChange={(e) => setValue('body', e.target.value)}
          >
            <option value="">Choose a quick reply</option>
            {snippets.map((s, i) => (
              <option key={s} value={s}>
                {['Acknowledgement', 'Arrange visit', 'Callback'][i]}
              </option>
            ))}
          </Select>
        )}
        <label className="grid gap-1 text-sm">
          {note ? 'Staff note' : 'Message'} · {body.length}/{limit}
          <textarea
            className="min-h-24 w-full rounded-lg border bg-background p-3"
            required
            maxLength={limit}
            {...register('body')}
          />
        </label>
        {attach && (
          <Input
            label="Attachment · JPEG, PNG or PDF up to 5 MB"
            type="file"
            accept="image/png,image/jpeg,application/pdf"
            {...register('file')}
          />
        )}
        {preview && (
          <div className="rounded-lg bg-muted p-3 whitespace-pre-wrap">
            {body}
            {attach && file && <Preview file={file} />}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            aria-pressed={preview}
            onClick={() => toggle(!preview)}
          >
            Preview
          </Button>
          <Button type="submit">{note ? 'Save note' : 'Queue message'}</Button>
        </div>
      </fieldset>
      {errors.root && <p role="alert">{errors.root.message}</p>}
    </form>
  )
}
