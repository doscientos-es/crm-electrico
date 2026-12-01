import { CalendarDays, ChevronLeft, ChevronRight, List, Plus } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CustomerCombobox } from '../components/forms/CustomerCombobox'
import { Button } from '../components/ui/button'
import { Dialog } from '../components/ui/dialog'
import { Field, Input, Select, Textarea } from '../components/ui/input'
import { contractStatusLabels } from '../config/constants'
import { agendaGroups, calendarWeeks, dateKey, displayDay, type AgendaEvent, type AgendaFilter } from '../features/agenda/agenda-events'
import { AgendaList, AgendaMonth } from '../features/agenda/AgendaViews'
import { useAuth } from '../features/auth/AuthContext'
import { cn } from '../lib/utils'
import { type ContractForCalendar, useContractsByMonth } from '../services/contracts.service'
import { type TaskWithCustomer, useCreateTask, useDeleteTask, useTasks, useUpdateTask } from '../services/tasks.service'
import type { TaskPriority, TaskStatus } from '../types/database.types'

const priorityStyles: Record<TaskPriority, string> = {
  low: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300',
  medium: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  high: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300',
  urgent: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
}

const priorityLabels: Record<TaskPriority, string> = {
  low: 'Baja', medium: 'Media', high: 'Alta', urgent: 'Urgente',
}

const statusLabels: Record<TaskStatus, string> = {
  pending: 'Pendiente', in_progress: 'En curso', done: 'Hecho', cancelled: 'Cancelado',
}

const monthFormat = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' })

export function AgendaRoute() {
  const { profile } = useAuth()
  const canCreate = Boolean(profile?.role && profile.role !== 'viewer')
  const today = new Date()
  const todayKey = dateKey(today)
  const [cursor, setCursor] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1))
  const [view, setView] = useState<'month' | 'list'>(() =>
    window.matchMedia?.('(min-width: 48rem)')?.matches === false ? 'list' : 'month',
  )
  const [filter, setFilter] = useState<AgendaFilter>('all')
  const [focusedDay, setFocusedDay] = useState<string>()
  const focusedHeading = useRef<HTMLHeadingElement>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [selected, setSelected] = useState<AgendaEvent | null>(null)
  const [prefillDate, setPrefillDate] = useState('')

  const year = cursor.getFullYear()
  const month = cursor.getMonth()
  const ym = dateKey(cursor).slice(0, 7)
  const tasks = useTasks({ month: ym })
  const contracts = useContractsByMonth(ym)
  const eventsByDay = useMemo(
    () => agendaGroups(tasks.data ?? [], contracts.data ?? [], filter),
    [tasks.data, contracts.data, filter],
  )
  const visibleTasks = filter !== 'contract'
  const visibleContracts = filter !== 'task'
  const loading = (visibleTasks && tasks.isPending) || (visibleContracts && contracts.isPending)
  const taskError = visibleTasks && tasks.isError
  const contractError = visibleContracts && contracts.isError
  const activeMonth = ym === todayKey.slice(0, 7)

  useEffect(() => {
    if (focusedDay) focusedHeading.current?.focus()
  }, [focusedDay])

  function goToMonth(date: Date) {
    setFocusedDay(undefined)
    setCursor(date)
  }

  function openCreate(day?: string) {
    if (!canCreate) return
    setPrefillDate(day ?? (activeMonth ? todayKey : dateKey(cursor)))
    setCreateOpen(true)
  }

  return (
    <div className="min-w-0 pb-6">
      <h2 className="sr-only">Agenda</h2>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1" role="group" aria-label="Cambiar mes">
          <Button variant="outline" size="icon" className="size-10" aria-label="Mes anterior" onClick={() => goToMonth(new Date(year, month - 1, 1))}><ChevronLeft className="size-4" aria-hidden="true" /></Button>
          <h3 aria-live="polite" className="min-w-0 px-1 text-center text-sm font-semibold first-letter:uppercase sm:min-w-36">{monthFormat.format(cursor)}</h3>
          <Button variant="outline" size="icon" className="size-10" aria-label="Mes siguiente" onClick={() => goToMonth(new Date(year, month + 1, 1))}><ChevronRight className="size-4" aria-hidden="true" /></Button>
          <Button variant="ghost" size="sm" className="min-h-10" onClick={() => goToMonth(new Date(today.getFullYear(), today.getMonth(), 1))}>Hoy</Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-border bg-card p-0.5" role="group" aria-label="Vista de la agenda">
            {(['month', 'list'] as const).map((next) => {
              const Icon = next === 'month' ? CalendarDays : List
              return (
                <button key={next} type="button" aria-pressed={view === next} className={cn(
                  'inline-flex min-h-9 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring',
                  view === next ? 'bg-muted text-foreground' : 'text-muted-foreground',
                )} onClick={() => { setFocusedDay(undefined); setView(next) }}>
                  <Icon size={15} aria-hidden="true" /> {next === 'month' ? 'Mes' : 'Lista'}
                </button>
              )
            })}
          </div>
          <Select aria-label="Qué mostrar en la agenda" value={filter} onChange={(event) => {
            const value = event.target.value
            if (value === 'all' || value === 'task' || value === 'contract') {
              setFilter(value)
              setFocusedDay(undefined)
            }
          }}>
            <option value="all">Todo</option>
            <option value="task">Entradas</option>
            <option value="contract">Vencimientos</option>
          </Select>
          {canCreate ? (
            <Button className="min-h-10" onClick={() => openCreate()}>
              <Plus className="size-4" aria-hidden="true" /> Nueva entrada
            </Button>
          ) : null}
        </div>
      </div>

      {taskError || contractError ? (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-border p-3 text-sm">
          <p role="alert">{taskError && contractError ? 'No se pudo cargar la agenda.' : taskError ? 'No se pudieron cargar las entradas.' : 'No se pudieron cargar los vencimientos.'}</p>
          <Button size="sm" variant="outline" onClick={() => {
            if (taskError) void tasks.refetch()
            if (contractError) void contracts.refetch()
          }}>Reintentar</Button>
        </div>
      ) : null}

      {focusedDay ? (
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 ref={focusedHeading} tabIndex={-1} className="font-semibold first-letter:uppercase">{displayDay(focusedDay)}</h3>
          <Button variant="ghost" size="sm" onClick={() => setFocusedDay(undefined)}>Ver todo el mes</Button>
        </div>
      ) : null}
      {loading && !eventsByDay.size ? (
        <div aria-busy="true"><span className="sr-only">Cargando agenda</span><div aria-hidden="true" className="bg-muted h-40 animate-pulse rounded-xl motion-reduce:animate-none" /></div>
      ) : view === 'month' ? (
        <AgendaMonth weeks={calendarWeeks(year, month)} today={todayKey} eventsByDay={eventsByDay} onOpen={setSelected} onCreate={canCreate ? openCreate : undefined} onShowDay={(day) => { setFocusedDay(day); setView('list') }} />
      ) : eventsByDay.size ? (
        <AgendaList today={todayKey} eventsByDay={eventsByDay} onOpen={setSelected} focusedDay={focusedDay} />
      ) : !taskError && !contractError ? (
        <div className="rounded-xl border border-dashed border-border bg-card px-5 py-9 text-center">
          <CalendarDays className="mx-auto mb-2 size-6 text-muted-foreground" aria-hidden="true" />
          <p className="font-semibold">{filter === 'task' ? 'No hay entradas este mes' : filter === 'contract' ? 'No hay vencimientos este mes' : 'No hay eventos este mes'}</p>
          {canCreate && filter !== 'contract' ? (
            <Button className="mt-3 min-h-10" variant="outline" onClick={() => openCreate()}><Plus size={16} aria-hidden="true" />Nueva entrada</Button>
          ) : null}
        </div>
      ) : null}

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
          canEdit={canCreate && (profile?.role !== 'technician' || selected.data.assigned_to === profile.id)}
          canDelete={profile?.role === 'owner' || profile?.role === 'admin'}
          onClose={() => setSelected(null)}
        />
      )}
      {selected?.kind === 'contract' && (
        <ContractExpiryDialog
          contract={selected.data}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  )
}

/* ── Create dialog ───────────────────────────────────────────────── */

function CreateTaskDialog({
  open, onOpenChange, prefillDate,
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
  const [priority, setPriority] = useState<TaskPriority>('medium')
  const [description, setDescription] = useState('')
  const [customerId, setCustomerId] = useState('')

  function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!title.trim() || !date || !time || create.isPending) return
    create.mutate({
      title: title.trim(),
      due_at: `${date}T${time}:00`,
      priority,
      description: description.trim() || null,
      customer_id: customerId || null,
      assigned_to: profile?.id ?? null,
      status: 'pending',
    }, { onSuccess: () => onOpenChange(false) })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Nueva entrada de agenda">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Título" required>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Reunión con cliente, Renovación..." required />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Fecha" required>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </Field>
          <Field label="Hora" required>
            <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} required />
          </Field>
        </div>
        <Field label="Tipo / Prioridad">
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
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Detalles adicionales..." />
        </Field>
        {create.isError ? <p role="alert" className="text-sm text-destructive">No se pudo guardar la entrada. Revisa los datos y vuelve a intentarlo.</p> : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button type="submit" disabled={create.isPending}>Guardar</Button>
        </div>
      </form>
    </Dialog>
  )
}

/* ── Detail/Edit dialog ──────────────────────────────────────────── */

function TaskDetailDialog({
  task, canEdit, canDelete, onClose,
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
  const [date, setDate] = useState(task.due_at.slice(0, 10))
  const [time, setTime] = useState(task.due_at.slice(11, 16))
  const [priority, setPriority] = useState<TaskPriority>(task.priority)
  const [status, setStatus] = useState<TaskStatus>(task.status)
  const [description, setDescription] = useState(task.description ?? '')
  const [customerId, setCustomerId] = useState(task.customer_id ?? '')

  function handleSave(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!canEdit || !title.trim() || !date || !time || update.isPending) return
    update.mutate({
      id: task.id,
      title: title.trim(),
      due_at: `${date}T${time}:00`,
      priority, status,
      description: description.trim() || null,
      customer_id: customerId || null,
    }, { onSuccess: onClose })
  }

  function handleDelete() {
    if (!canDelete || remove.isPending || !confirm('¿Eliminar esta entrada?')) return
    remove.mutate(task.id, { onSuccess: onClose })
  }

  return (
    <Dialog open onOpenChange={() => onClose()} title={editing ? 'Editar entrada' : task.title}>
      {editing ? (
        <form onSubmit={handleSave} className="space-y-4">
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
                <option key={p} value={p}>{priorityLabels[p]}</option>
              ))}
            </Select>
          </Field>
          <Field label="Estado">
            <Select value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
              {(Object.keys(statusLabels) as TaskStatus[]).map((s) => (
                <option key={s} value={s}>{statusLabels[s]}</option>
              ))}
            </Select>
          </Field>
          <Field label="Cliente">
            <CustomerCombobox value={customerId} onChange={setCustomerId} />
          </Field>
          <Field label="Notas">
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          {update.isError ? <p role="alert" className="text-sm text-destructive">No se pudo actualizar la entrada. Inténtalo de nuevo.</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setEditing(false)}>Cancelar</Button>
            <Button type="submit" disabled={update.isPending}>Guardar</Button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Fecha</p>
              <p className="mt-0.5">{new Date(task.due_at).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' })}</p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Prioridad</p>
              <span className={cn('mt-0.5 inline-block rounded px-1.5 py-0.5 text-xs font-medium', priorityStyles[task.priority])}>
                {priorityLabels[task.priority]}
              </span>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Estado</p>
              <p className="mt-0.5">{statusLabels[task.status]}</p>
            </div>
            {task.customer && (
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Cliente</p>
                <p className="mt-0.5">{task.customer.name}</p>
              </div>
            )}
          </div>
          {task.description && (
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Notas</p>
              <p className="mt-0.5 text-sm text-foreground">{task.description}</p>
            </div>
          )}
          {remove.isError ? <p role="alert" className="text-sm text-destructive">No se pudo eliminar la entrada. Inténtalo de nuevo.</p> : null}
          {canEdit || canDelete ? (
            <div className="flex justify-end gap-2">
              {canDelete ? <Button type="button" variant="ghost" className="text-destructive" onClick={handleDelete} disabled={remove.isPending}>Eliminar</Button> : null}
              {canEdit ? <Button type="button" onClick={() => setEditing(true)}>Editar</Button> : null}
            </div>
          ) : null}
        </div>
      )}
    </Dialog>
  )
}

/* ── Contract expiry dialog ──────────────────────────────────────── */

function ContractExpiryDialog({
  contract, onClose,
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
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Cliente</p>
              <p className="mt-0.5 font-medium">
                {contract.customer.name}
                {contract.customer.company ? ` — ${contract.customer.company}` : ''}
              </p>
            </div>
          )}
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Fecha caducidad</p>
            <p className="mt-0.5">{new Date(contract.ends_at).toLocaleDateString('es-ES', { dateStyle: 'medium' })}</p>
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Estado</p>
            <p className="mt-0.5">{contractStatusLabels[contract.status]}</p>
          </div>
          {contract.provider && (
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Comercializadora</p>
              <p className="mt-0.5">{contract.provider}</p>
            </div>
          )}
          {contract.sales_channel && (
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Canal de venta</p>
              <p className="mt-0.5">{contract.sales_channel}</p>
            </div>
          )}
          {contract.product && (
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Producto</p>
              <p className="mt-0.5">{contract.product}</p>
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cerrar</Button>
          {contract.customer ? <Link className="inline-flex min-h-10 items-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring" to={`/customers/${contract.customer.id}`}>Abrir ficha del cliente</Link> : null}
        </div>
      </div>
    </Dialog>
  )
}
