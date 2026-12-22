import { reportCsv, valueText, type Metric } from './model'

export function downloadReport(metadata: string[][], rows: Metric[]) {
  const blob = new Blob(['\uFEFF', reportCsv(metadata, rows)], {
    type: 'text/csv;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'vetpulse-report.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function printReport(metadata: string[][], rows: Metric[]) {
  const page = window.open('', '_blank')
  if (!page) return false
  page.opener = null
  const doc = page.document
  doc.title = metadata[0]?.[1] ?? 'VetPulse report'
  doc.documentElement.lang = 'en'
  const add = (tag: string, value: string, parent: HTMLElement = doc.body) => {
    const node = doc.createElement(tag)
    node.textContent = value
    parent.append(node)
    return node
  }
  add(
    'style',
    'body{font:15px system-ui,sans-serif;margin:2rem;color:#17232a}table{border-collapse:collapse;width:100%}td,th{text-align:left;padding:.4rem;border-bottom:1px solid #aaa}tr{break-inside:avoid}@media print{button{display:none}}',
    doc.head,
  )
  add('h1', doc.title)
  for (const [key, value] of metadata.slice(1)) add('p', key + ' · ' + value)
  const button = add('button', 'Print or save as PDF')
  button.addEventListener('click', () => page.print())
  const table = add('table', '')
  const heading = add('tr', '', add('thead', '', table))
  for (const name of ['Series', 'Measure', 'Value'])
    add('th', name, heading).setAttribute('scope', 'col')
  const body = add('tbody', '', table)
  for (const row of rows) {
    const tr = add('tr', '', body)
    for (const value of [row.series, row.label, valueText(row.value)])
      add('td', value, tr)
  }
  page.focus()
  return true
}
