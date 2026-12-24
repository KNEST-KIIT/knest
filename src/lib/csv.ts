/**
 * Spreadsheet-safe CSV. A cell that starts with = + - @ (or a tab or carriage return) is read by
 * spreadsheet programs as a formula, so it is prefixed with an apostrophe. Pure, so it is unit-tested.
 */
export type CsvValue = string | number | boolean | Date | null | undefined

export function csvCell(value: CsvValue): string {
  if (value === null || value === undefined) return ''
  const text = value instanceof Date ? value.toISOString() : String(value)
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export function toCsv(rows: ReadonlyArray<ReadonlyArray<CsvValue>>): string {
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n'
}

/** Streams CSV rows in bounded chunks so large admin exports do not allocate a monolithic string. */
export function toCsvStream<T>(
  header: ReadonlyArray<CsvValue>,
  rows: ReadonlyArray<T>,
  mapRow: (row: T) => ReadonlyArray<CsvValue>,
  chunkSize = 200,
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(header.map(csvCell).join(',') + '\r\n'))
      for (let i = 0; i < rows.length; i += chunkSize) {
        const lines = rows
          .slice(i, i + chunkSize)
          .map((row) => mapRow(row).map(csvCell).join(','))
          .join('\r\n')
        controller.enqueue(encoder.encode(lines + '\r\n'))
      }
      controller.close()
    },
  })
}

/** Headers for a CSV download that carries personal data: never cached, never sniffed. */
export function csvHeaders(filename: string): Record<string, string> {
  return {
    'content-type': 'text/csv; charset=utf-8',
    'content-disposition': `attachment; filename="${filename.replace(/[^A-Za-z0-9._-]/g, '_')}"`,
    'cache-control': 'private, no-store',
    'x-content-type-options': 'nosniff',
  }
}
