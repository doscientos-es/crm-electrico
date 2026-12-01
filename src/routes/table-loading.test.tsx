// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CustomersRoute } from './customers'
import { DocumentsRoute } from './documents'

const mocks = vi.hoisted(() => ({ useCustomers: vi.fn(), useAllDocuments: vi.fn(), preview: vi.fn(), deleteDocument: vi.fn() }))
vi.mock('../features/auth/AuthContext', () => ({ useAuth: () => ({ profile: { id: 'user', role: 'sales' } }) }))
vi.mock('../features/customers/CustomerFormDialog', () => ({ CustomerFormDialog: () => null }))
vi.mock('../components/documents/FileViewerDialog', () => ({ FileViewerDialog: mocks.preview }))
vi.mock('../hooks/use-toast-error', () => ({ useToastError: () => vi.fn() }))
vi.mock('../services/profiles.service', () => ({ useProfiles: () => ({ data: [] }) }))
vi.mock('../services/customers.service', () => ({ useCustomers: mocks.useCustomers, fetchAllCustomersForExport: vi.fn() }))
vi.mock('../services/documents.service', () => ({
  useAllDocuments: mocks.useAllDocuments,
  useUploadDocument: () => ({ isPending: false, mutate: vi.fn() }),
  useDeleteDocument: () => ({ isPending: false, mutate: mocks.deleteDocument }),
}))

describe('carga de tablas', () => {
  afterEach(() => { vi.resetAllMocks(); vi.unstubAllGlobals() })

  it.each([
    { name: 'clientes', Page: CustomersRoute, hook: mocks.useCustomers, empty: 'Sin clientes', error: 'No se pudieron cargar los clientes.' },
    { name: 'documentos', Page: DocumentsRoute, hook: mocks.useAllDocuments, empty: 'Sin documentos', error: 'No se pudieron cargar los documentos.' },
  ])('distingue carga, vacío y error en $name', ({ name, Page, hook, empty, error }) => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    mocks.useCustomers.mockReturnValue({ data: { data: [], count: 0 }, isLoading: false, isError: false })
    hook.mockReturnValue({ data: undefined, isLoading: true, isError: false })
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    const render = () => root.render(<MemoryRouter><Page /></MemoryRouter>)
    act(render)

    expect(container.querySelector('[role="status"]')?.textContent).toBe(`Cargando ${name}…`)
    expect(container.querySelectorAll('tbody tr[aria-hidden="true"]')).toHaveLength(6)
    expect(container.textContent).not.toContain(empty)

    hook.mockReturnValue({ data: { data: [], count: 0 }, isLoading: false, isError: false })
    act(render)
    expect(container.textContent).toContain(empty)
    expect(container.querySelector('[role="status"]')).toBeNull()

    hook.mockReturnValue({ data: undefined, isLoading: false, isError: true })
    act(render)
    expect(container.textContent).toContain(error)
    expect(container.textContent).not.toContain(empty)
    act(() => root.unmount())
    container.remove()
  })

  it('mantiene la ruta interna fuera del listado y conserva las acciones del archivo', () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    const fileName = `${'FacturaSintetica'.repeat(20)}.pdf`
    const path = `sintetico/${'ClaveInterna'.repeat(45)}.pdf`
    const source = { bucket: 'documents', file_path: path, file_name: fileName, mime_type: 'application/pdf' }
    mocks.useCustomers.mockReturnValue({ data: { data: [{ id: 'customer', name: 'Cliente de prueba' }] } })
    mocks.useAllDocuments.mockReturnValue({ data: { count: 1, data: [{
      ...source, id: 'doc-1', customer_id: 'customer', type: 'invoice', created_at: '2026-01-15',
    }] } })
    mocks.preview.mockReturnValue(<button>Ver</button>)
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    try {
      act(() => root.render(<MemoryRouter><DocumentsRoute /></MemoryRouter>))
      const table = container.querySelector('table')!
      expect(Array.from(table.querySelectorAll('th'), (header) => header.textContent)).toEqual([
        'Archivo', 'Cliente', 'Tipo', 'Fecha', 'Acciones',
      ])
      expect(table.innerHTML).not.toContain(path)
      expect(table.querySelector('tbody')?.textContent).toContain(fileName)
      expect(table.querySelector('tbody')?.textContent).toContain('Ver')
      expect(mocks.preview.mock.calls[0]?.[0]).toMatchObject({ source, canDownload: false })

      const buttons = Array.from(table.querySelectorAll('button'))
      const remove = buttons.find((button) => button.getAttribute('aria-label') === `Eliminar ${fileName}`)!
      act(() => remove.click())
      expect(confirm.mock.calls[0]?.[0]).toContain(fileName)
      expect(mocks.deleteDocument).not.toHaveBeenCalled()
      act(() => remove.click())
      expect(mocks.deleteDocument).toHaveBeenCalledExactlyOnceWith(
        { id: 'doc-1', bucket: 'documents', file_path: path }, expect.any(Object),
      )
    } finally {
      act(() => root.unmount())
      container.remove()
      confirm.mockRestore()
    }
  })
})
