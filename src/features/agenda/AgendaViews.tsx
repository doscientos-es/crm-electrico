import { ChevronRight, Clock3, FileText, Plus } from 'lucide-react'

import { cn } from '../../lib/utils'
import { dateKey, displayDay, type AgendaEvent } from './agenda-events'
import { entryTypeLabels, localTime } from './calendar'

const weekdays = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
type ViewProps = {
  today: string
  eventsByDay: ReadonlyMap<string, AgendaEvent[]>
  onOpen: (event: AgendaEvent) => void
}

function eventTitle(event: AgendaEvent) {
  return event.kind === 'task' ? event.data.title : (event.data.customer?.name ?? 'Contrato')
}

export function eventColor(event: AgendaEvent) {
  if (event.kind === 'contract')
    return 'bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-300'
  switch (event.data.entry_type) {
    case 'notice':
      return 'bg-orange-100 text-orange-900 dark:bg-orange-900/50 dark:text-orange-200'
    case 'reminder':
      return 'bg-fuchsia-100 text-fuchsia-900 dark:bg-fuchsia-900/50 dark:text-fuchsia-200'
    default:
      return 'bg-sky-100 text-sky-900 dark:bg-sky-900/50 dark:text-sky-200'
  }
}

export function AgendaList({
  eventsByDay,
  today,
  onOpen,
  focusedDay,
}: ViewProps & { focusedDay?: string }) {
  const days = [...eventsByDay].filter(([day]) => !focusedDay || day === focusedDay)
  return (
    <div className="space-y-5">
      {days.map(([day, events]) => (
        <section key={day} aria-label={displayDay(day)}>
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <time className="block first-letter:uppercase" dateTime={day}>
              {displayDay(day)}
            </time>
            {day === today ? (
              <span className="bg-primary/10 text-primary rounded-full px-2 py-0.5 text-xs normal-case">
                Hoy
              </span>
            ) : null}
          </h3>
          <ul className="divide-border border-border bg-card divide-y overflow-hidden rounded-xl border">
            {events.map((event) => {
              const contract = event.kind === 'contract'
              const completed =
                event.kind === 'task' &&
                (event.data.status === 'done' || event.data.status === 'cancelled')
              return (
                <li key={`${event.kind}:${event.data.id}`}>
                  <button
                    type="button"
                    className="group hover:bg-muted/70 focus-visible:bg-muted focus-visible:ring-ring flex min-h-14 w-full min-w-0 items-center gap-3 p-3 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset"
                    onClick={() => onOpen(event)}
                  >
                    <span
                      className={cn(
                        'flex size-9 shrink-0 items-center justify-center rounded-lg',
                        contract
                          ? 'bg-violet-500/10 text-violet-700 dark:text-violet-300'
                          : 'bg-muted text-muted-foreground',
                      )}
                    >
                      {contract ? (
                        <FileText size={17} aria-hidden="true" />
                      ) : (
                        <Clock3 size={17} aria-hidden="true" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="text-muted-foreground block text-xs">
                        {contract
                          ? 'Vencimiento de contrato'
                          : `${entryTypeLabels[event.data.entry_type ?? 'agenda']} · ${localTime(new Date(event.data.due_at))}`}
                      </span>
                      <span
                        className={cn(
                          'block font-medium wrap-break-word',
                          completed && 'text-muted-foreground',
                        )}
                      >
                        {eventTitle(event)}
                      </span>
                      {event.kind === 'task' && event.data.customer ? (
                        <span className="text-muted-foreground block text-xs wrap-break-word">
                          {event.data.customer.name}
                        </span>
                      ) : null}
                    </span>
                    <ChevronRight
                      className="text-muted-foreground size-4 shrink-0 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}

export function AgendaMonth({
  weeks,
  eventsByDay,
  today,
  onOpen,
  onCreate,
  onShowDay,
}: ViewProps & {
  weeks: (Date | null)[][]
  onCreate?: (day: string) => void
  onShowDay: (day: string) => void
}) {
  return (
    <div
      className="border-border bg-card focus-visible:ring-ring overflow-x-auto rounded-xl border focus-visible:ring-2"
      role="region"
      aria-label="Calendario mensual"
      tabIndex={0}
    >
      <table className="w-full min-w-[42rem] table-fixed border-collapse text-sm">
        <thead className="bg-muted/45 text-muted-foreground text-left text-xs font-medium">
          <tr>
            {weekdays.map((day) => (
              <th className="px-3 py-2.5 font-medium" scope="col" key={day}>
                {day}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, row) => (
            <tr key={row}>
              {week.map((date, column) => {
                if (!date)
                  return (
                    <td
                      key={column}
                      className="border-border bg-muted/30 border-t border-r last:border-r-0"
                    />
                  )
                const day = dateKey(date)
                const events = eventsByDay.get(day) ?? []
                return (
                  <td
                    key={day}
                    className={cn(
                      'border-border h-28 min-w-0 border-t border-r px-2 py-1.5 align-top last:border-r-0',
                      day === today && 'bg-primary/5',
                    )}
                  >
                    <div className="mb-1 flex items-center justify-between gap-1">
                      <time
                        dateTime={day}
                        aria-current={day === today ? 'date' : undefined}
                        className={cn(
                          'flex size-7 items-center justify-center rounded-full text-xs font-semibold',
                          day === today
                            ? 'bg-primary text-primary-foreground'
                            : 'text-muted-foreground',
                        )}
                      >
                        {date.getDate()}
                      </time>
                      {onCreate ? (
                        <button
                          type="button"
                          className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring inline-flex size-8 items-center justify-center rounded-md focus-visible:ring-2"
                          aria-label={`Nueva entrada el ${displayDay(day)}`}
                          onClick={() => onCreate(day)}
                        >
                          <Plus size={15} aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                    <div className="space-y-1">
                      {events.slice(0, 3).map((event) => (
                        <button
                          type="button"
                          key={`${event.kind}:${event.data.id}`}
                          onClick={() => onOpen(event)}
                          title={
                            event.kind === 'contract'
                              ? `Vencimiento: ${eventTitle(event)}`
                              : `${entryTypeLabels[event.data.entry_type ?? 'agenda']}: ${eventTitle(event)}`
                          }
                          aria-label={
                            event.kind === 'task'
                              ? `${entryTypeLabels[event.data.entry_type ?? 'agenda']}: ${eventTitle(event)}`
                              : `Vencimiento: ${eventTitle(event)}`
                          }
                          className={cn(
                            'focus-visible:ring-ring flex min-h-7 w-full min-w-0 items-center gap-1 rounded px-1.5 text-left text-xs hover:brightness-95 focus-visible:ring-2 focus-visible:ring-inset',
                            eventColor(event),
                          )}
                        >
                          {event.kind === 'contract' ? (
                            <FileText size={11} className="shrink-0" aria-hidden="true" />
                          ) : (
                            <Clock3 size={11} className="shrink-0" aria-hidden="true" />
                          )}
                          <span className="truncate">{eventTitle(event)}</span>
                        </button>
                      ))}
                      {events.length > 3 ? (
                        <button
                          type="button"
                          className="text-primary focus-visible:ring-ring min-h-7 rounded px-1.5 text-xs font-medium hover:underline focus-visible:ring-2"
                          aria-label={`Ver todas las entradas del ${displayDay(day)}`}
                          onClick={() => onShowDay(day)}
                        >
                          +{events.length - 3} más
                        </button>
                      ) : null}
                    </div>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
