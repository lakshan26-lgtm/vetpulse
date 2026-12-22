import { useQuery } from '@tanstack/react-query'
import { PawPrint, UserRound } from 'lucide-react'
import { Input } from '@vetpulse/ui/components/elements'
import { directoryPhoto } from '@vetpulse/validation'
import { bucket, type Kind } from './data'
import { useState } from 'react'

function preview(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(Error())
    reader.readAsDataURL(blob)
  })
}
export function Photo({ path, kind }: { path?: string | null; kind: Kind }) {
  const { data } = useQuery({
    queryKey: ['directory-photo', path],
    enabled: !!path,
    retry: false,
    gcTime: 0,
    queryFn: async () => {
      const { data, error } = await bucket().download(path!)
      if (error) throw error
      return preview(data)
    },
  })
  const Icon = kind === 'pet' ? PawPrint : UserRound
  return data ? (
    <img
      src={data}
      alt={kind + ' profile'}
      className="size-20 rounded-2xl object-cover"
    />
  ) : (
    <span className="grid size-20 place-items-center rounded-2xl bg-muted text-primary">
      <Icon size={30} aria-hidden />
    </span>
  )
}
export type Upload = { path: string | null; file?: File }
export function PhotoInput({
  kind,
  value,
  change,
}: {
  kind: Kind
  value: Upload
  change: (value: Upload) => void
}) {
  const [version, reset] = useState(0)
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  return (
    <div className="flex flex-wrap items-center gap-3">
      {url ? (
        <img
          className="size-20 rounded-xl object-cover"
          alt={kind + ' preview'}
          src={url}
        />
      ) : (
        <Photo kind={kind} path={value.path} />
      )}
      <Input
        key={version}
        type="file"
        className="max-w-full"
        label={
          (kind === 'pet' ? 'Pet' : 'Owner') +
          ' photo · PNG or JPEG up to 2 MiB'
        }
        accept="image/jpeg,image/png"
        error={error}
        onChange={async (e) => {
          const input = e.currentTarget
          const file = input.files?.[0]
          setUrl('')
          change({ path: value.path })
          setError('')
          input.setCustomValidity('')
          if (!file) return
          input.setCustomValidity('Preparing preview…')
          try {
            directoryPhoto.parse(file)
            const bitmap = await createImageBitmap(file)
            bitmap.close()
            const src = await preview(file)
            if (input.files?.[0] === file) {
              input.setCustomValidity('')
              setUrl(src)
              change({ path: value.path, file })
            }
          } catch {
            if (input.files?.[0] !== file) return
            input.setCustomValidity('')
            input.value = ''
            setError('Select a valid PNG or JPEG up to 2 MiB.')
          }
        }}
      />
      {(value.path || url) && (
        <button
          type="button"
          className="text-sm underline"
          onClick={() => {
            setUrl('')
            reset(version + 1)
            change({ path: null })
          }}
        >
          Remove photo
        </button>
      )}
    </div>
  )
}
export async function upload(tenant: string, value: Upload) {
  if (!value.file) return value.path
  const path =
    tenant +
    '/' +
    crypto.randomUUID() +
    (value.file.type === 'image/png' ? '.png' : '.jpg')
  const { error } = await bucket().upload(path, value.file)
  if (error)
    throw Error('Photo upload failed. Check your connection and try again.')
  return path
}
