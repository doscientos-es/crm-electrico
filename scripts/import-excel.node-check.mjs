import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, mkdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import writeXlsxFile from 'write-excel-file/node'

function cell(value) {
  if (value === null) return null
  if (value instanceof Date) return { type: Date, value, format: 'yyyy-mm-dd' }
  return typeof value === 'number' ? { type: Number, value } : { type: String, value }
}

test('the import CLI reads customer and contract workbooks without xlsx and writes escaped SQL', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'crm-excel-import-'))
  try {
    await mkdir(path.join(directory, 'temp'))
    const customer = ['C001', 'B00000000', "O'Connor Prueba", 'Particular', '600000000', 'prueba@example.test', 'Sin asignar', 'Nota de prueba', 'Dirección de prueba', 'ES0000000000000000000000', new Date('2026-01-15T00:00:00Z')]
    const contract = Array(25).fill(null)
    Object.assign(contract, { 0: 'K001', 3: 'Luz Prueba', 4: new Date('2026-01-15T00:00:00Z'), 6: 46037, 7: new Date('2026-02-01T00:00:00Z'), 8: '2.0TD', 9: '3.45', 10: 'Baja', 13: new Date('2027-01-15T00:00:00Z'), 14: '001234500', 15: 'B00000000', 16: 'Producto fijo', 18: '1234.5', 21: 'Dirección de prueba', 22: '00123', 23: 'Ciudad', 24: 'Provincia' })
    for (const [filename, row] of [['clientes.xlsx', customer], ['contratos.xlsx', contract]]) {
      await writeXlsxFile([
        [cell('Datos de prueba')],
        row.map((_, index) => cell(`Columna ${index}`)),
        row.map(cell),
      ], { sheet: 'Datos' }).toFile(path.join(directory, 'temp', filename))
    }
    const script = fileURLToPath(new URL('./import-excel.mjs', import.meta.url))
    execFileSync(process.execPath, [script], { cwd: directory, encoding: 'utf8' })
    const sql = await readFile(path.join(directory, 'temp/import.sql'), 'utf8')
    assert.ok(sql.startsWith('BEGIN;'))
    assert.ok(sql.endsWith('COMMIT;'))
    assert.ok(sql.includes("O''Connor Prueba"))
    assert.ok(sql.includes("'001234500'"))
    assert.ok(sql.includes("'00123'"))
    assert.ok(sql.includes("'2026-01-15'"))
    assert.ok(sql.includes("'2026-02-01'"))
    assert.ok(sql.includes('3.45'))
    assert.ok(sql.includes('1234.5'))
    assert.ok(sql.includes("'cancelled'"))
  } finally {
    if (path.dirname(path.resolve(directory)) !== path.resolve(tmpdir()) || !path.basename(directory).startsWith('crm-excel-import-')) {
      throw new Error('Refusing to remove a directory outside the generated import fixture')
    }
    await rm(directory, { recursive: true, force: true })
  }
})
