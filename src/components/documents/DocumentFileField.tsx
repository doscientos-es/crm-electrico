import type { useDocumentFile } from '../../hooks/use-document-file'
import { DOCUMENT_SIZE_WARNING, formatDocumentSize } from '../../lib/document-upload-limits'
import { Field, Input } from '../ui/input'

export function DocumentFileField({ selection, disabled }: {
  selection: ReturnType<typeof useDocumentFile>
  disabled?: boolean
}) {
  const { file, original, optimized, isPreparing, error } = selection

  return (
    <div className="grid gap-2">
      <Field label="Archivo" error={error} hint={original ? undefined : 'Tamaño máximo: 10 MB.'}>
        <Input key={selection.inputVersion} type="file" disabled={disabled}
          aria-invalid={Boolean(error)}
          onChange={(event) => selection.select(event.target.files?.[0] ?? null)} />
      </Field>
      {original && (
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {isPreparing
            ? 'Comprobando si se puede optimizar…'
            : optimized && !selection.useOriginal
              ? `${formatDocumentSize(original.size)} → ${formatDocumentSize(optimized.size)}`
              : formatDocumentSize(original.size)}
          {!isPreparing && file && file.size > DOCUMENT_SIZE_WARNING && !error
            ? ' · Supera los 2 MB.' : ''}
        </p>
      )}
      {optimized && (
        <label className="flex items-start gap-2 text-sm text-foreground">
          <input type="checkbox" className="mt-1 accent-primary" disabled={disabled}
            checked={selection.useOriginal}
            onChange={(event) => selection.setUseOriginal(event.target.checked)} />
          Conservar el archivo original
        </label>
      )}
      {selection.showException && (
        <label className="flex items-start gap-2 text-sm text-foreground">
          <input type="checkbox" className="mt-1 accent-primary" disabled={disabled}
            checked={selection.allowLargeFile}
            onChange={(event) => selection.setException(event.target.checked)} />
          Autorizar este archivo de más de 10 MB
        </label>
      )}
    </div>
  )
}
