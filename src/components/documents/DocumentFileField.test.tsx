// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useDocumentFile } from '../../hooks/use-document-file'
import { DOCUMENT_SIZE_LIMIT, documentUploadBucket } from '../../lib/document-upload-limits'
import { optimizeDocument } from '../../lib/optimize-document'
import type { AppRole } from '../../types/database.types'
import { DocumentFileField } from './DocumentFileField'

vi.mock('../../lib/optimize-document', () => ({ optimizeDocument: vi.fn() }))

function documentFile(size: number) {
  return new File([new Uint8Array(size)], 'escaneo.pdf', { type: 'application/pdf' })
}

function renderSelection(role: AppRole) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)

  function Form() {
    const selection = useDocumentFile(role)
    return (
      <>
        <DocumentFileField selection={selection} />
        <button disabled={!selection.canSubmit}
          data-bucket={selection.canSubmit && selection.file
            ? documentUploadBucket(selection.file.size, selection.allowLargeFile) : ''}>
          Subir
        </button>
      </>
    )
  }

  act(() => root.render(<Form />))
  const input = container.querySelector<HTMLInputElement>('input[type=file]')!
  const submit = container.querySelector('button')!
  return {
    container, submit,
    async select(file: File) {
      Object.defineProperty(input, 'files', { configurable: true, value: [file] })
      await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })) })
    },
    dispose() {
      act(() => root.unmount())
      container.remove()
    },
  }
}

afterEach(() => {
  vi.resetAllMocks()
  vi.unstubAllGlobals()
})

describe('subida de documentos', () => {
  it('aplica el límite al tamaño final y permite conservar el original', async () => {
    const optimized = documentFile(1_500_000)
    vi.mocked(optimizeDocument).mockResolvedValue(optimized)
    const form = renderSelection('sales')
    try {
      await form.select(documentFile(12_000_000))
      expect(form.container.textContent).toContain('12 MB → 1,5 MB')
      expect(form.submit.disabled).toBe(false)
      expect(form.submit.dataset.bucket).toBe('documents')
      const keepOriginal = form.container.querySelector<HTMLInputElement>('input[type=checkbox]')!
      act(() => keepOriginal.click())
      expect(form.submit.disabled).toBe(true)
      expect(form.container.textContent).toContain('El archivo supera el límite de 10 MB.')
      expect(form.container.textContent).not.toContain('Autorizar este archivo')
    } finally {
      form.dispose()
    }
  })

  it('requiere autorización explícita por cada archivo grande', async () => {
    vi.mocked(optimizeDocument).mockImplementation(async (file) => file)
    const form = renderSelection('admin')
    try {
      await form.select(documentFile(12_000_000))
      expect(form.submit.disabled).toBe(true)
      const exception = form.container.querySelector<HTMLInputElement>('input[type=checkbox]')!
      act(() => exception.click())
      expect(form.submit.disabled).toBe(false)
      expect(form.submit.dataset.bucket).toBe('documents-large')
      await form.select(documentFile(13_000_000))
      expect(form.submit.disabled).toBe(true)
      await form.select(documentFile(DOCUMENT_SIZE_LIMIT))
      expect(form.container.textContent).toContain('Supera los 2 MB.')
      expect(form.submit.dataset.bucket).toBe('documents')
    } finally {
      form.dispose()
    }
  })
})
