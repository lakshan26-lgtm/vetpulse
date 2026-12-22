import { useState } from 'react'
import { Button } from '@vetpulse/ui/components/button'
import { getSupabase } from '../supabase'
import { certificateSchema } from '@vetpulse/validation'

export function Certificate({
  tenant,
  patient,
}: {
  tenant: string
  patient: string
}) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function print() {
    const windowToPrint = window.open('', '_blank')
    if (!windowToPrint) {
      setError('Allow pop-ups to open the printable certificate.')
      return
    }
    windowToPrint.opener = null
    setError('')
    setBusy(true)
    try {
      const db = getSupabase()
      const { data: id } = await db
        .rpc('issue_vaccination_certificate', { tenant, patient })
        .throwOnError()
      const { data: row } = await db
        .from('vaccination_certificates')
        .select('*')
        .eq('clinic_id', tenant)
        .eq('id', id)
        .single()
        .throwOnError()
      const data = certificateSchema.parse(row.content)
      const doc = windowToPrint.document
      doc.title = 'Vaccination certificate'
      const style = doc.createElement('style')
      style.textContent =
        'body{font:16px system-ui,sans-serif;max-width:850px;margin:2rem auto;padding:1rem;color:#17232a}table{border-collapse:collapse;width:100%}td,th{text-align:left;padding:.5rem;border-bottom:1px solid #aaa}@media print{button{display:none}}'
      doc.head.append(style)
      const add = (
        tag: string,
        text: string,
        parent: HTMLElement = doc.body,
      ) => {
        const el = doc.createElement(tag)
        el.textContent = text
        parent.append(el)
        return el
      }
      const logo = await db.storage
        .from('hospital-logos')
        .download(tenant + '/logo.png')
      if (logo.data) {
        const uri = URL.createObjectURL(logo.data)
        const img = doc.createElement('img')
        img.src = uri
        img.alt = data.hospital + ' logo'
        img.width = 96
        doc.body.append(img)
        img.onload = () => URL.revokeObjectURL(uri)
      }
      add('h1', data.hospital)
      add('h2', 'Vaccination certificate')
      add(
        'p',
        'Clinic record summary · Regulatory certification has not been verified.',
      )
      add(
        'p',
        'Reference ' +
          row.id +
          ' · Issued ' +
          new Date(row.issued_at).toLocaleDateString(),
      )
      add(
        'p',
        data.patient +
          ' · ' +
          data.species +
          (data.breed ? ' · ' + data.breed : '') +
          ' · ' +
          data.patient_id,
      )
      add('p', 'Primary owner · ' + data.owner)
      const table = add('table', '')
      const heading = add('tr', '', table)
      for (const label of [
        'Vaccine',
        'Administration date',
        'Batch',
        'Responsible veterinarian',
        'Source',
      ])
        add('th', label, heading)
      for (const entry of data.history) {
        const line = add('tr', '', table)
        for (const value of [
          entry.name,
          entry.date,
          entry.batch,
          entry.vet,
          entry.external ? 'External' : 'Clinic',
        ])
          add('td', value, line)
      }
      const action = add('button', 'Print or save as PDF')
      action.addEventListener('click', () => windowToPrint.print())
    } catch {
      windowToPrint.close()
      setError(
        'Unable to issue a certificate. An eligible patient and vaccination history are required.',
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <div>
      <Button disabled={busy} onClick={() => void print()}>
        Issue certificate / PDF
      </Button>
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
