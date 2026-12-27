import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '../../components/ui/button'
import { Dialog } from '../../components/ui/dialog'
import type { CustomerPermissions } from '../../lib/permissions'
import { useCommercialCustomerPermissions, useSaveCommercialCustomerPermissions } from '../../services/customer-permissions.service'
import type { ProfileRow } from '../../services/profiles.service'

const fields = [
  { key: 'can_view', label: 'Ver clientes', description: 'Consultar su cartera y sus datos relacionados.' },
  { key: 'can_create', label: 'Crear clientes', description: 'Dar de alta clientes en su propia cartera.' },
  { key: 'can_edit', label: 'Editar clientes', description: 'Modificar los datos y las notas de sus clientes.' },
] as const

function PermissionsForm({ profileId, initial, onClose }: {
  profileId: string; initial: CustomerPermissions; onClose: () => void
}) {
  const [values, setValues] = useState(initial)
  const save = useSaveCommercialCustomerPermissions(profileId)
  const dirty = fields.some(({ key }) => values[key] !== initial[key])

  function change(key: keyof CustomerPermissions, checked: boolean) {
    setValues((previous) => key === 'can_view' && !checked
      ? { can_view: false, can_create: false, can_edit: false }
      : { ...previous, [key]: checked })
  }

  return (
    <form className="space-y-5" onSubmit={(event) => {
      event.preventDefault()
      if (!dirty || save.isPending) return
      save.mutate(values, { onSuccess: () => { toast.success('Permisos guardados'); onClose() } })
    }}>
      <fieldset disabled={save.isPending} className="divide-y rounded-lg border px-4">
        <legend className="sr-only">Permisos de clientes</legend>
        {fields.map(({ key, label, description }) => (
          <label key={key} className="flex items-center justify-between gap-5 py-4">
            <span className="grid gap-1">
              <span className="text-sm font-medium">{label}</span>
              <span className="text-xs text-muted-foreground">{description}</span>
            </span>
            <input type="checkbox" role="switch" aria-label={label}
              checked={values[key]} disabled={key !== 'can_view' && !values.can_view}
              onChange={(event) => change(key, event.target.checked)}
              className="relative h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-muted-foreground/30 transition-colors checked:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 before:absolute before:left-0.5 before:top-0.5 before:size-5 before:rounded-full before:bg-background before:shadow-sm before:transition-transform checked:before:translate-x-5"
            />
          </label>
        ))}
      </fieldset>
      <p className="text-xs text-muted-foreground">Al desactivar «Ver clientes», también se desactivan crear y editar. El comercial mantiene únicamente su cartera asignada.</p>
      {save.isError && <p role="alert" className="text-sm text-destructive">No se pudieron guardar los permisos. Revisa tu acceso e inténtalo de nuevo.</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" disabled={save.isPending} onClick={onClose}>Cancelar</Button>
        <Button type="submit" disabled={!dirty || save.isPending}>{save.isPending ? 'Guardando…' : 'Guardar cambios'}</Button>
      </div>
    </form>
  )
}

export function CommercialPermissionsDialog({ profile }: { profile: ProfileRow }) {
  const [open, setOpen] = useState(false)
  const permissions = useCommercialCustomerPermissions(profile.id, open)
  return (
    <Dialog open={open} onOpenChange={setOpen} title={profile.full_name}
      description={`Comercial · ${profile.email} · Permisos de clientes`}
      trigger={<Button size="sm" variant="outline" aria-label={`Permisos de ${profile.full_name}`}>Permisos</Button>}>
      {(permissions.isPending || permissions.isFetching) && <p role="status">Cargando permisos…</p>}
      {permissions.isError && <div className="space-y-3"><p role="alert">No se pudieron cargar los permisos.</p><Button variant="outline" onClick={() => void permissions.refetch()}>Reintentar</Button></div>}
      {permissions.isSuccess && !permissions.isFetching && <PermissionsForm key={`${profile.id}:${open}`} profileId={profile.id} initial={permissions.data} onClose={() => setOpen(false)} />}
    </Dialog>
  )
}
