// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import readXlsxFile from 'read-excel-file/node'

import { exportToXlsx } from './export'

describe('XLSX exports', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('writes a real workbook preserving text, numbers and formula-like input as text', async () => {
    let download: Blob | undefined
    const anchor = { click: vi.fn(), setAttribute: vi.fn(), style: {}, remove: vi.fn() }
    vi.stubGlobal('document', {
      createElement: () => anchor,
      body: { appendChild: vi.fn(), removeChild: vi.fn() },
    })
    vi.stubGlobal('URL', {
      createObjectURL: (blob: Blob) => { download = blob; return 'blob:test' },
      revokeObjectURL: vi.fn(),
    })
    await exportToXlsx([
      { Cliente: 'Muñoz & Cía', 'Comisión (€)': 30.25, CUPS: '001234', Fecha: '26/12/2026' },
      { Cliente: '=HYPERLINK("https://example.test")', 'Comisión (€)': 0, CUPS: '', Fecha: '' },
    ], 'liquidaciones.xlsx', 'Liquidaciones')
    expect(download).toBeDefined()
    const result = await readXlsxFile(Buffer.from(await download!.arrayBuffer()), { sheet: 'Liquidaciones' })
    expect(result).toEqual([
      ['Cliente', 'Comisión (€)', 'CUPS', 'Fecha'],
      ['Muñoz & Cía', 30.25, '001234', '26/12/2026'],
      ['=HYPERLINK("https://example.test")', 0, null, null],
    ])
    expect(anchor.click).toHaveBeenCalledOnce()
  })
})
