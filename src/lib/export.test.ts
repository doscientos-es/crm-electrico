/// <reference types="node" />
// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Buffer } from 'node:buffer'
import readXlsxFile from 'read-excel-file/node'

import { exportToXlsx } from './export'

describe('XLSX exports', () => {
  afterEach(async () => {
    // The browser writer delays URL cleanup for Firefox download compatibility.
    await new Promise((resolve) => setTimeout(resolve, 150))
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('writes a real workbook preserving text, numbers and formula-like input as text', async () => {
    let download: Blob | undefined
    const anchor = { click: vi.fn(), setAttribute: vi.fn(), style: {}, remove: vi.fn() }
    vi.stubGlobal('document', {
      createElement: () => anchor,
      body: { appendChild: vi.fn(), removeChild: vi.fn() },
    })
    const createObjectURL = URL.createObjectURL
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      download = blob as Blob
      return createObjectURL(blob)
    })
    await exportToXlsx([
      { Cliente: 'Muñoz & Cía', 'Comisión (€)': 30.25, CUPS: '001234', Fecha: '26/12/2026' },
      { Cliente: '=HYPERLINK("https://example.test")', 'Comisión (€)': 0, CUPS: '', Fecha: '' },
    ], 'liquidaciones.xlsx', 'Liquidaciones')
    expect(download).toBeDefined()
    const result = await readXlsxFile(Buffer.from(await download!.arrayBuffer()))
    expect(result).toHaveLength(1)
    expect(result[0].sheet).toBe('Liquidaciones')
    expect(result[0].data).toEqual([
      ['Cliente', 'Comisión (€)', 'CUPS', 'Fecha'],
      ['Muñoz & Cía', 30.25, '001234', '26/12/2026'],
      ['=HYPERLINK("https://example.test")', 0, null, null],
    ])
    expect(anchor.click).toHaveBeenCalledOnce()
  })
})
