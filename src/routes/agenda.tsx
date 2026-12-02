import { Bell, ChevronLeft, ChevronRight, FileText, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import { PageHeader } from '../components/data-table/Toolbar'
import { CustomerCombobox } from '../components/forms/CustomerCombobox'
import { Button } from '../components/ui/button'
import { Dialog } from '../components/ui/dialog'
import { Field, Input, Select, Textarea } from '../components/ui/input'
import { contractStatusLabels } from '../config/constants'
import {
  agendaGroups,
  calendarWeeks,
  eventColor,
  type AgendaEvent,
  type AgendaFilter,
} from '../features/agenda/agenda-events'
import { AgendaList, AgendaMonth } from '../features/agenda/AgendaViews'
import {
  addDays,
  calendarRange,
  dateKey,
  entryTypeLabels,
  localTime,
  moveCursor,
  type AgendaEntryType,
  type CalendarView,
} from '../features/agenda/calendar'
import { useAuth } from '../features/auth/AuthContext'
import { cn } from '../lib/utils'
import { type ContractForCalendar, useContractsForCalendar } from '../services/contracts.service'
import {
  type TaskWithCustomer,
  useCreateTask,
  useDeleteTask,
  useTasks,
  useUpdateTask,
} from '../services/tasks.service'
import type { TaskPriority, TaskStatus } from '../types/database.types'

const priorityStyles: Record<TaskPriority, string> = {
  low: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300',
  medium: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  high: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300',
  urgent: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
}

const priorityLabels: Record<TaskPriority, string> = {
  low: 'Baja',
  medium: 'Media',
  high: 'Alta',
  urgent: 'Urgente',
}

const statusLabels: Record<TaskStatus, string> = {
  pending: 'Pendiente',
  in_progress: 'En curso',
  done: 'Hecho',
  cancelled: 'Cancelado',
}

export function AgendaRoute() {
  const { profile } = useAuth()
  const canCreate = Boolean(profile?.role && profile.role !== 'viewer')
  const today = new Date()
  const [cursor, setCursor] = useState(() => new Date())
  const [view, setView] = useState<CalendarView | 'list'>(() =>
    window.matchMedia?.('(min-width: 48rem)')?.matches === false ? 'list' : 'month',
  )
  const [filter, setFilter] = useState<AgendaFilter>('all')
  const [createOpen, setCreateOpen] = useState(false)
  const [selected, setSelected] = useState<AgendaEvent | null>(null)
  const [prefillDate, setPrefillDate] = useState('')

  const period = view === 'list' ? 'month' : view
  const { start, end } = calendarRange(cursor, period)
  const taskQuery = useTasks({ from: start.toISOString(), to: end.toISOString() })
  const contractQuery = useContractsForCalendar(dateKey(start), dateKey(end))
  const noticesQuery = useTasks({ pendingNotices: true })

  const eventsByDay = useMemo(
    () => agendaGroups(taskQuery.data ?? [], contractQuery.data ?? [], filter),
    [taskQuery.data, contractQuery.data, filter],
  )

  const taskError = filter !== 'contract' && taskQuery.isError
  const contractError = filter !== 'task' && contractQuery.isError
  const loading =
    (filter !== 'contract' && taskQuery.isLoading) || (filter !== 'task' && contractQuery.isLoading)
  const weeks = calendarWeeks(cursor.getFullYear(), cursor.getMonth())
  const label =
    period === 'month'
      ? cursor.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })
      : view === 'day'
        ? cursor.toLocaleDateString('es-ES', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })
        : `${start.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} – ${addDays(end, -1).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })}`

  function openCreate(dateStr?: string) {
    if (!canCreate) return
    setPrefillDate(dateStr ?? dateKey(cursor))
    setCreateOpen(true)
  }

  return (
    <div className="h-full overflow-y-auto">
      <PageHeader
        title="Agenda"
        description="Reuniones, renovaciones, avisos y recordatorios."
        action={
          canCreate ? (
            <Button onClick={() => openCreate()}>
              <Plus className="size-4" /> Nueva entrada
            </Button>
          ) : undefined
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            aria-label="Período anterior"
            onClick={() => setCursor(moveCursor(cursor, period, -1))}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <span
            aria-live="polite"
            className="text-foreground min-w-44 text-center text-sm font-semibold capitalize"
          >
            {label}
          </span>
          <Button
            variant="outline"
            size="icon"
            aria-label="Período siguiente"
            onClick={() => setCursor(moveCursor(cursor, period, 1))}
          >
            <ChevronRight className="size-4" />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setCursor(new Date())}>
            Hoy
          </Button>
        </div>
        <div
          className="flex rounded-lg bg-sky-100 p-1 dark:bg-sky-950"
          role="group"
          aria-label="Vista de agenda"
        >
          {(
            [
              ['day', 'Día'],
              ['week', 'Semana'],
              ['month', 'Mes'],
              ['list', 'Lista'],
            ] as const
          ).map(([value, name]) => (
            <Button
              key={value}
              size="sm"
              variant={view === value ? 'default' : 'ghost'}
              aria-pressed={view === value}
              onClick={() => setView(value)}
            >
              {name}
            </Button>
          ))}
        </div>
        <Select
          aria-label="Qué mostrar en la agenda"
          value={filter}
          onChange={(event) => setFilter(event.target.value as AgendaFilter)}
        >
          <option value="all">Todo</option>
          <option value="task">Entradas</option>
          <option value="contract">Vencimientos</option>
        </Select>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <section
          aria-label="Calendario"
          className="bg-card min-w-0 overflow-x-auto rounded-lg border border-sky-200 dark:border-sky-900"
        >
          {taskError || contractError ? (
            <div className="p-4 text-sm">
              <p role="alert" className="text-destructive">
                No se pudo cargar el calendario.
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (taskError) void taskQuery.refetch()
                  if (contractError) void contractQuery.refetch()
                }}
              >
                Reintentar
              </Button>
            </div>
          ) : loading ? (
            <p className="p-4 text-sm">Cargando calendario…</p>
          ) : view === 'list' ? (
            eventsByDay.size ? (
              <div className="p-4">
                <AgendaList today={dateKey(today)} eventsByDay={eventsByDay} onOpen={setSelected} />
              </div>
            ) : (
              <p className="text-muted-foreground p-4 text-sm">No hay eventos este mes.</p>
            )
          ) : view === 'month' ? (
            <AgendaMonth
              weeks={weeks}
              today={dateKey(today)}
              eventsByDay={eventsByDay}
              onOpen={setSelected}
              onCreate={canCreate ? openCreate : undefined}
              onShowDay={(day) => {
                setCursor(new Date(`${day}T00:00:00`))
                setView('day')
              }}
            />
          ) : (
            <div className="divide-border divide-y">
              {Array.from({ length: view === 'week' ? 7 : 1 }, (_, i) => addDays(start, i)).map(
                (date) => {
                  const dayEvents = eventsByDay.get(dateKey(date)) ?? []
                  return (
                    <div
                      key={dateKey(date)}
                      className="grid gap-3 p-4 sm:grid-cols-[12rem_minmax(0,1fr)]"
                    >
                      <div>
                        <h2 className="text-sm font-semibold capitalize">
                          {date.toLocaleDateString('es-ES', {
                            weekday: 'long',
                            day: 'numeric',
                            month: 'long',
                          })}
                        </h2>
                        {canCreate && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openCreate(dateKey(date))}
                          >
                            <Plus className="size-4" /> Añadir entrada
                          </Button>
                        )}
                      </div>
                      <div className="space-y-1">
                        {dayEvents.length ? (
                          dayEvents.map((event) => (
                            <EventButton
                              key={`${event.kind}-${event.data.id}`}
                              event={event}
                              onSelect={setSelected}
                              showTime
                            />
                          ))
                        ) : (
                          <p className="text-muted-foreground text-sm">Sin entradas</p>
                        )}
                      </div>
                    </div>
                  )
                },
              )}
            </div>
          )}
        </section>
        <aside
          className="rounded-lg border border-orange-200 bg-orange-50 p-4 dark:border-orange-900 dark:bg-orange-950/30"
          aria-labelledby="pending-notices"
        >
          <h2 id="pending-notices" className="flex items-center gap-2 font-semibold">
            <Bell className="size-4 text-orange-700 dark:text-orange-300" /> Avisos y recordatorios
          </h2>
          {noticesQuery.isError ? (
            <p role="alert" className="text-destructive mt-3 text-sm">
              No se pudieron cargar los avisos y recordatorios.
            </p>
          ) : noticesQuery.isLoading ? (
            <p className="mt-3 text-sm">Cargando…</p>
          ) : !noticesQuery.data?.length ? (
            <p className="text-muted-foreground mt-3 text-sm">
              No hay avisos ni recordatorios pendientes.
            </p>
          ) : (
            <div className="mt-3 max-h-96 space-y-2 overflow-y-auto">
              {noticesQuery.data.map((task) => (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => setSelected({ kind: 'task', data: task })}
                  className="bg-card block w-full rounded-lg border border-orange-200 p-3 text-left text-sm hover:border-orange-400 dark:border-orange-900"
                >
                  <span className="block font-semibold">{task.title}</span>
                  <span className="text-muted-foreground mt-1 block text-xs">
                    {entryTypeLabels[task.entry_type]} ·{' '}
                    {new Date(task.due_at).toLocaleString('es-ES', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </span>
                </button>
              ))}
            </div>
          )}
        </aside>
      </div>

      {createOpen && (
        <CreateTaskDialog
          key={prefillDate}
          open={createOpen}
          onOpenChange={setCreateOpen}
          prefillDate={prefillDate}
        />
      )}

      {selected?.kind === 'task' && (
        <TaskDetailDialog
          task={selected.data}
          canEdit={
            canCreate &&
            (profile?.role !== 'technician' || selected.data.assigned_to === profile.id)
          }
          canDelete={profile?.role === 'owner' || profile?.role === 'admin'}
          onClose={() => setSelected(null)}
        />
      )}
      {selected?.kind === 'contract' && (
        <ContractExpiryDialog contract={selected.data} onClose={() => setSelected(null)} />
      )}
    </div>
  )
}

function EventButton({
  event,
  onSelect,
  showTime = false,
}: {
  event: AgendaEvent
  onSelect: (event: AgendaEvent) => void
  showTime?: boolean
}) {
  const isTask = event.kind === 'task'
  return (
    <button
      type="button"
      onClick={() => onSelect(event)}
      className={cn(
        'block w-full truncate rounded px-2 py-1 text-left text-xs font-medium',
        eventColor(event),
      )}
    >
      {isTask ? (
        <>
          {showTime && `${localTime(new Date(event.data.due_at))} · `}
          {entryTypeLabels[event.data.entry_type ?? 'agenda']} · {event.data.title}
        </>
      ) : (
        <>
          <FileText className="mr-1 inline size-3" />
          Caducidad · {event.data.customer?.name ?? 'Contrato'}
        </>
      )}
    </button>
  )
}

/* ── Create dialog ───────────────────────────────────────────────── */

function CreateTaskDialog({
  open,
  onOpenChange,
  prefillDate,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  prefillDate: string
}) {
  const { profile } = useAuth()
  const create = useCreateTask()

  const [title, setTitle] = useState('')
  const [date, setDate] = useState(prefillDate)
  const [time, setTime] = useState('09:00')
  const [entryType, setEntryType] = useState<AgendaEntryType>('agenda')
  const [priority, setPriority] = useState<TaskPriority>('medium')
  const [description, setDescription] = useState('')
  const [customerId, setCustomerId] = useState('')

  async function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!title.trim() || !date || !time || create.isPending) return
    try {
      await create.mutateAsync({
        title: title.trim(),
        due_at: new Date(`${date}T${time}:00`).toISOString(),
        entry_type: entryType,
        priority,
        description: description.trim() || null,
        customer_id: customerId || null,
        assigned_to: profile?.id ?? null,
        status: 'pending',
      })
      onOpenChange(false)
    } catch {
      /* The form displays the mutation error. */
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Nueva entrada de agenda">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Tipo de entrada">
          <Select
            value={entryType}
            onChange={(e) => setEntryType(e.target.value as AgendaEntryType)}
          >
            {(Object.keys(entryTypeLabels) as AgendaEntryType[]).map((type) => (
              <option key={type} value={type}>
                {entryTypeLabels[type]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Título" required>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Reunión con cliente, Renovación..."
            required
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Fecha" required>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </Field>
          <Field label="Hora" required>
            <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} required />
          </Field>
        </div>
        <Field label="Prioridad">
          <Select value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)}>
            <option value="low">Baja — Contacto rutinario</option>
            <option value="medium">Media — Reunión / Seguimiento</option>
            <option value="high">Alta — Renovación</option>
            <option value="urgent">Urgente — Acción inmediata</option>
          </Select>
        </Field>
        <Field label="Cliente (opcional)">
          <CustomerCombobox value={customerId} onChange={setCustomerId} />
        </Field>
        <Field label="Notas">
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Detalles adicionales..."
          />
        </Field>
        {create.isError && (
          <p role="alert" className="text-destructive text-sm">
            No se pudo guardar la entrada. Inténtalo de nuevo.
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" disabled={create.isPending}>
            Guardar
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

/* ── Detail/Edit dialog ──────────────────────────────────────────── */

function TaskDetailDialog({
  task,
  canEdit,
  canDelete,
  onClose,
}: {
  task: TaskWithCustomer
  canEdit: boolean
  canDelete: boolean
  onClose: () => void
}) {
  const update = useUpdateTask()
  const remove = useDeleteTask()

  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(task.title)
  const [date, setDate] = useState(dateKey(new Date(task.due_at)))
  const [time, setTime] = useState(localTime(new Date(task.due_at)))
  const [entryType, setEntryType] = useState<AgendaEntryType>(task.entry_type ?? 'agenda')
  const [priority, setPriority] = useState<TaskPriority>(task.priority)
  const [status, setStatus] = useState<TaskStatus>(task.status)
  const [description, setDescription] = useState(task.description ?? '')
  const [customerId, setCustomerId] = useState(task.customer_id ?? '')

  async function handleSave(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!canEdit || !title.trim() || !date || !time || update.isPending) return
    try {
      await update.mutateAsync({
        id: task.id,
        title: title.trim(),
        due_at: new Date(`${date}T${time}:00`).toISOString(),
        entry_type: entryType,
        priority,
        status,
        description: description.trim() || null,
        customer_id: customerId || null,
      })
      onClose()
    } catch {
      /* The form displays the mutation error. */
    }
  }

  async function handleDelete() {
    if (!canDelete || remove.isPending || !confirm('¿Eliminar esta entrada?')) return
    try {
      await remove.mutateAsync(task.id)
      onClose()
    } catch {
      /* The dialog displays the mutation error. */
    }
  }

  return (
    <Dialog open onOpenChange={() => onClose()} title={editing ? 'Editar entrada' : task.title}>
      {editing ? (
        <form onSubmit={handleSave} className="space-y-4">
          <Field label="Tipo de entrada">
            <Select
              value={entryType}
              onChange={(e) => setEntryType(e.target.value as AgendaEntryType)}
            >
              {(Object.keys(entryTypeLabels) as AgendaEntryType[]).map((type) => (
                <option key={type} value={type}>
                  {entryTypeLabels[type]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Título" required>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Fecha" required>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
            </Field>
            <Field label="Hora" required>
              <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} required />
            </Field>
          </div>
          <Field label="Prioridad">
            <Select value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)}>
              {(Object.keys(priorityLabels) as TaskPriority[]).map((p) => (
                <option key={p} value={p}>
                  {priorityLabels[p]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Estado">
            <Select value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
              {(Object.keys(statusLabels) as TaskStatus[]).map((s) => (
                <option key={s} value={s}>
                  {statusLabels[s]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Cliente">
            <CustomerCombobox value={customerId} onChange={setCustomerId} />
          </Field>
          <Field label="Notas">
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          {update.isError && (
            <p role="alert" className="text-destructive text-sm">
              No se pudo guardar la entrada. Inténtalo de nuevo.
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={update.isPending}>
              Guardar
            </Button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
                Tipo
              </p>
              <p className="mt-0.5">{entryTypeLabels[task.entry_type ?? 'agenda']}</p>
            </div>
            <div>
              <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
                Fecha
              </p>
              <p className="mt-0.5">
                {new Date(task.due_at).toLocaleString('es-ES', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
                Prioridad
              </p>
              <span
                className={cn(
                  'mt-0.5 inline-block rounded px-1.5 py-0.5 text-xs font-medium',
                  priorityStyles[task.priority],
                )}
              >
                {priorityLabels[task.priority]}
              </span>
            </div>
            <div>
              <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
                Estado
              </p>
              <p className="mt-0.5">{statusLabels[task.status]}</p>
            </div>
            {task.customer && (
              <div>
                <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
                  Cliente
                </p>
                <p className="mt-0.5">{task.customer.name}</p>
              </div>
            )}
          </div>
          {task.description && (
            <div>
              <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
                Notas
              </p>
              <p className="text-foreground mt-0.5 text-sm">{task.description}</p>
            </div>
          )}
          {remove.isError ? (
            <p role="alert" className="text-destructive text-sm">
              No se pudo eliminar la entrada. Inténtalo de nuevo.
            </p>
          ) : null}
          {canEdit || canDelete ? (
            <div className="flex justify-end gap-2">
              {canDelete ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-destructive"
                  onClick={handleDelete}
                  disabled={remove.isPending}
                >
                  Eliminar
                </Button>
              ) : null}
              {canEdit ? (
                <Button type="button" onClick={() => setEditing(true)}>
                  Editar
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      )}
    </Dialog>
  )
}

/* ── Contract expiry dialog ──────────────────────────────────────── */

function ContractExpiryDialog({
  contract,
  onClose,
}: {
  contract: ContractForCalendar
  onClose: () => void
}) {
  return (
    <Dialog open onOpenChange={() => onClose()} title="Vencimiento de contrato">
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 text-sm">
          {contract.customer && (
            <div className="col-span-2">
              <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
                Cliente
              </p>
              <p className="mt-0.5 font-medium">
                {contract.customer.name}
                {contract.customer.company ? ` — ${contract.customer.company}` : ''}
              </p>
            </div>
          )}
          <div>
            <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
              Fecha caducidad
            </p>
            <p className="mt-0.5">
              {new Date(`${contract.ends_at.slice(0, 10)}T00:00:00`).toLocaleDateString('es-ES', {
                dateStyle: 'medium',
              })}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
              Estado
            </p>
            <p className="mt-0.5">{contractStatusLabels[contract.status]}</p>
          </div>
          {contract.provider && (
            <div>
              <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
                Comercializadora
              </p>
              <p className="mt-0.5">{contract.provider}</p>
            </div>
          )}
          {contract.sales_channel && (
            <div>
              <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
                Canal de venta
              </p>
              <p className="mt-0.5">{contract.sales_channel}</p>
            </div>
          )}
          {contract.product && (
            <div>
              <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
                Producto
              </p>
              <p className="mt-0.5">{contract.product}</p>
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cerrar
          </Button>
          {contract.customer ? (
            <Link
              className="bg-primary text-primary-foreground focus-visible:ring-ring inline-flex min-h-10 items-center rounded-md px-3 text-sm font-medium hover:opacity-90 focus-visible:ring-2"
              to={`/customers/${contract.customer.id}`}
            >
              Abrir ficha del cliente
            </Link>
          ) : null}
        </div>
      </div>
    </Dialog>
  )
}
