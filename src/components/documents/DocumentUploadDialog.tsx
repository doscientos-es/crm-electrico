import { Upload } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { toast } from 'sonner'
import { useAuth } from '../../features/auth/AuthContext'
import { useToastError } from '../../hooks/use-toast-error'
import { useDocumentFile } from '../../hooks/use-document-file'
import { type UploadStep, useUploadDocument } from '../../services/documents.service'
import type { DocumentType } from '../../types/database.types'
import { Button } from '../ui/button'
import { Dialog } from '../ui/dialog'
import { Field, Select } from '../ui/input'
import { DocumentFileField } from './DocumentFileField'

const uploadStepLabel: Record<UploadStep, string> = {
  uploading: 'Subiendo archivo…',
  saving: 'Guardando registro…',
}

export function DocumentUploadDialog({
  customerId,
  customerName,
  trigger,
}: {
  customerId: string
  customerName: string
  trigger: ReactNode
}) {
  const { profile: currentUser } = useAuth()
  const uploadDocument = useUploadDocument()
  const onError = useToastError()
  const [open, setOpen] = useState(false)
  const [type, setType] = useState<DocumentType>('other')
  const selection = useDocumentFile(currentUser?.role)
  const [uploadStep, setUploadStep] = useState<UploadStep | null>(null)

  function reset() {
    selection.reset()
    setType('other')
    setUploadStep(null)
  }

  function handleUpload() {
    if (!selection.file || !selection.canSubmit || !currentUser) return
    uploadDocument.mutate(
      {
        file: selection.file,
        customerId,
        type,
        uploadedBy: currentUser.id,
        allowLargeFile: selection.allowLargeFile,
        onProgress: setUploadStep,
      },
      {
        onSuccess: () => {
          toast.success('Documento subido correctamente')
          reset()
          setOpen(false)
        },
        onError,
      },
    )
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && uploadDocument.isPending) return
        setOpen(next)
        if (!next) reset()
      }}
      title="Subir documento"
      description={`Archivo asociado a ${customerName}`}
      trigger={trigger}
    >
      <div className="grid gap-4">
        <Field label="Tipo">
          <Select value={type} onChange={(e) => setType(e.target.value as DocumentType)}>
            <option value="invoice">Factura</option>
            <option value="dni">DNI</option>
            <option value="cif">CIF</option>
            <option value="other">Otro</option>
          </Select>
        </Field>
        <DocumentFileField selection={selection} disabled={uploadDocument.isPending} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" disabled={uploadDocument.isPending}
            onClick={() => { reset(); setOpen(false) }}>
            Cancelar
          </Button>
          <Button onClick={handleUpload} disabled={!selection.canSubmit || !currentUser || uploadDocument.isPending}>
            <Upload className="h-4 w-4" />
            {uploadDocument.isPending && uploadStep
              ? uploadStepLabel[uploadStep]
              : uploadDocument.isPending
                ? 'Preparando…'
                : 'Subir archivo'}
          </Button>
        </div>
      </div>
    </Dialog>
  )
}
