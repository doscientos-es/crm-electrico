import { Check, ChevronsUpDown, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { useDebounce } from '../../hooks/use-debounce'
import { cn } from '../../lib/utils'
import { useCustomer, useCustomers } from '../../services/customers.service'

interface Props {
  value: string
  onChange: (id: string) => void
  placeholder?: string
  clearLabel?: string
  /** Estado de cliente a listar. Por defecto solo activos; `''` lista todos. */
  status?: string
}

export function CustomerCombobox({
  value,
  onChange,
  placeholder = 'Buscar cliente…',
  clearLabel = 'Sin cliente',
  status = 'active',
}: Props) {
  const [open, setOpen] = useState(false)
  // User-typed text. `null` means the field is untouched, so the displayed
  // value is derived from the resolved customer instead.
  const [typedValue, setTypedValue] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  // Resolve the selected customer name (e.g. editing mode) — derived during
  // render, no effect needed.
  const { data: resolvedCustomer } = useCustomer(value || undefined)
  const inputValue = typedValue ?? (value ? (resolvedCustomer?.name ?? '') : '')

  const debouncedQuery = useDebounce(open ? inputValue : '', 250)
  const { data } = useCustomers({
    search: debouncedQuery || undefined,
    status: status || undefined,
    pageSize: 20,
  })
  const customers = data?.data ?? []

  // Close on outside click
  useEffect(() => {
    function onPointerDown(e: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
        // Revert any unselected typing back to the derived value
        setTypedValue(null)
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [])

  function select(id: string, name: string) {
    onChange(id)
    setTypedValue(name)
    setOpen(false)
  }

  function clear(e: React.MouseEvent) {
    e.stopPropagation()
    onChange('')
    setTypedValue('')
  }

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <input
          className="focus-ring border-input bg-background text-foreground placeholder:text-muted-foreground flex h-9 w-full rounded-md border px-3 py-2 pr-8 text-sm shadow-sm disabled:cursor-not-allowed disabled:opacity-50"
          value={inputValue}
          placeholder={placeholder}
          onChange={(e) => {
            setTypedValue(e.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          autoComplete="off"
        />
        {value ? (
          <button
            type="button"
            onClick={clear}
            aria-label="Quitar cliente"
            className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2 -translate-y-1/2 transition-colors"
          >
            <X className="size-4" />
          </button>
        ) : (
          <ChevronsUpDown
            className="text-muted-foreground pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2"
            aria-hidden
          />
        )}
      </div>

      {open && (
        <ul className="border-border bg-popover absolute z-50 mt-1 w-full overflow-hidden rounded-md border shadow-md">
          <div className="max-h-60 overflow-auto p-1">
            <li>
              <button
                type="button"
                className="text-muted-foreground hover:bg-accent hover:text-accent-foreground flex w-full items-center rounded-sm px-2 py-1.5 text-left text-sm"
                onClick={() => {
                  onChange('')
                  setTypedValue('')
                  setOpen(false)
                }}
              >
                {clearLabel}
              </button>
            </li>

            {customers.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  className={cn(
                    'hover:bg-accent hover:text-accent-foreground flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm',
                    value === c.id && 'bg-accent/50',
                  )}
                  onClick={() => select(c.id, c.name)}
                >
                  <Check
                    className={cn(
                      'text-primary size-4 shrink-0',
                      value === c.id ? 'opacity-100' : 'opacity-0',
                    )}
                  />
                  <span className="flex min-w-0 flex-col">
                    <span className="text-foreground truncate font-medium">{c.name}</span>
                    {c.company && (
                      <span className="text-muted-foreground truncate text-xs">{c.company}</span>
                    )}
                  </span>
                </button>
              </li>
            ))}

            {customers.length === 0 && debouncedQuery && (
              <li className="text-muted-foreground px-2 py-4 text-center text-sm">
                Sin resultados para "{debouncedQuery}"
              </li>
            )}
          </div>
        </ul>
      )}
    </div>
  )
}
