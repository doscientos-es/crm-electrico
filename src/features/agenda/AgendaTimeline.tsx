import { Plus } from 'lucide-react'
import { useEffect, useRef } from 'react'

import { cn } from '../../lib/utils'
import { displayDay, eventColor, type AgendaEvent } from './agenda-events'
import { addDays, dateKey, entryTypeLabels, localTime } from './calendar'

const hours = Array.from({ length: 24 }, (_, hour) => hour)

export function AgendaTimeline({
  start,
  days,
  today,
  eventsByDay,
  onOpen,
  onCreate,
}: {
  start: Date
  days: 1 | 7
  today: string
  eventsByDay: ReadonlyMap<string, AgendaEvent[]>
  onOpen: (event: AgendaEvent) => void
  onCreate?: (day: string) => void
}) {
  const scrollArea = useRef<HTMLDivElement>(null)
  const firstVisibleRow = useRef<HTMLTableRowElement>(null)
  const dates = Array.from({ length: days }, (_, index) => addDays(start, index))
  const firstHour = Math.min(
    8,
    ...dates.flatMap((date) =>
      (eventsByDay.get(dateKey(date)) ?? []).flatMap((event) =>
        event.kind === 'task' ? [new Date(event.data.due_at).getHours()] : [],
      ),
    ),
  )
  const startDay = dateKey(start)

  useEffect(() => {
    const area = scrollArea.current
    const row = firstVisibleRow.current
    if (area && row) {
      area.scrollTop = Math.max(0, row.offsetTop - (area.querySelector('thead')?.offsetHeight ?? 0))
    }
  }, [startDay, days, firstHour])

  function eventButton(event: AgendaEvent) {
    const label =
      event.kind === 'task'
        ? `${localTime(new Date(event.data.due_at))} · ${entryTypeLabels[event.data.entry_type ?? 'agenda']} · ${event.data.title}`
        : `Vencimiento · ${event.data.customer?.name ?? 'Contrato'}`
    return (
      <button
        key={`${event.kind}:${event.data.id}`}
        type="button"
        onClick={() => onOpen(event)}
        className={cn(
          'focus-visible:ring-ring block min-h-9 w-full rounded-md px-2 py-1 text-left text-xs font-medium wrap-break-word focus-visible:ring-2',
          eventColor(event),
        )}
      >
        {label}
      </button>
    )
  }

  return (
    <div
      ref={scrollArea}
      role="region"
      aria-label={days === 7 ? 'Horario semanal' : 'Horario diario'}
      tabIndex={0}
      className="relative max-h-[42rem] overflow-auto focus-visible:ring-2 focus-visible:ring-emerald-600"
    >
      <table
        className={cn('w-full table-fixed border-collapse text-sm', days === 7 && 'min-w-[56rem]')}
      >
        <thead className="bg-card sticky top-0 z-10">
          <tr>
            <th scope="col" className="text-muted-foreground w-16 px-2 py-3 text-left text-xs">
              Hora
            </th>
            {dates.map((date) => {
              const day = dateKey(date)
              return (
                <th
                  key={day}
                  id={`agenda-day-${day}`}
                  scope="col"
                  className="border-border border-l p-2 text-left"
                >
                  <div
                    className={cn(
                      'flex items-center justify-between gap-1 rounded-lg px-2 py-1',
                      day === today && 'bg-emerald-700 text-white',
                    )}
                  >
                    <time
                      dateTime={day}
                      aria-current={day === today ? 'date' : undefined}
                      className="text-xs capitalize"
                    >
                      {date.toLocaleDateString('es-ES', {
                        weekday: 'short',
                        day: 'numeric',
                        month: days === 1 ? 'long' : undefined,
                      })}
                    </time>
                    {onCreate && (
                      <button
                        type="button"
                        aria-label={`Nueva entrada el ${displayDay(day)}`}
                        onClick={() => onCreate(day)}
                        className="focus-visible:ring-ring inline-flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-emerald-200/40 focus-visible:ring-2"
                      >
                        <Plus size={15} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </th>
              )
            })}
          </tr>
          <tr>
            <th
              scope="row"
              id="agenda-no-time"
              className="text-muted-foreground border-border border-t px-2 py-2 text-left text-xs"
            >
              Sin hora
            </th>
            {dates.map((date) => {
              const day = dateKey(date)
              return (
                <td
                  key={day}
                  headers={`agenda-day-${day} agenda-no-time`}
                  className="border-border border-t border-l p-1 align-top"
                >
                  <div className="space-y-1">
                    {(eventsByDay.get(day) ?? [])
                      .filter((event) => event.kind === 'contract')
                      .map(eventButton)}
                  </div>
                </td>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {hours.map((hour) => (
            <tr key={hour} ref={hour === firstHour ? firstVisibleRow : undefined}>
              <th
                id={`agenda-hour-${hour}`}
                scope="row"
                className="text-muted-foreground border-border border-t px-2 py-2 text-left align-top text-xs font-normal"
              >
                {String(hour).padStart(2, '0')}:00
              </th>
              {dates.map((date) => {
                const day = dateKey(date)
                const entries = (eventsByDay.get(day) ?? []).filter(
                  (event) =>
                    event.kind === 'task' && new Date(event.data.due_at).getHours() === hour,
                )
                return (
                  <td
                    key={day}
                    headers={`agenda-day-${day} agenda-hour-${hour}`}
                    className="border-border border-t border-l p-1 align-top"
                  >
                    <div className="min-h-12 space-y-1">{entries.map(eventButton)}</div>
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
