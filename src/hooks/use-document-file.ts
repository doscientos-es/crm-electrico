import { useEffect, useRef, useState } from 'react'
import {
  canUploadLargeDocument,
  DOCUMENT_SIZE_LIMIT,
  LARGE_DOCUMENT_SIZE_LIMIT,
} from '../lib/document-upload-limits'
import { optimizeDocument } from '../lib/optimize-document'
import type { AppRole } from '../types/database.types'

export function useDocumentFile(role?: AppRole) {
  const request = useRef<AbortController | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [original, setOriginal] = useState<File | null>(null)
  const [optimized, setOptimized] = useState<File | null>(null)
  const [isPreparing, setIsPreparing] = useState(false)
  const [useOriginal, setUseOriginal] = useState(false)
  const [exception, setException] = useState(false)

  useEffect(() => () => request.current?.abort(), [])

  function select(file: File | null) {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setOriginal(file)
    setOptimized(null)
    setUseOriginal(false)
    setException(false)
    setIsPreparing(Boolean(file))
    if (!file) return

    void optimizeDocument(file, controller.signal).then((result) => {
      if (controller.signal.aborted) return
      setOptimized(result === file ? null : result)
      setIsPreparing(false)
    })
  }

  function reset() {
    select(null)
    if (inputRef.current) inputRef.current.value = ''
  }

  const file = (useOriginal ? original : optimized ?? original)
  const showException = Boolean(file && !isPreparing && file.size > DOCUMENT_SIZE_LIMIT
    && file.size <= LARGE_DOCUMENT_SIZE_LIMIT && canUploadLargeDocument(role))
  const allowLargeFile = showException && exception
  const error = !file || isPreparing ? undefined
    : file.size === 0 ? 'El archivo está vacío.'
    : file.size > LARGE_DOCUMENT_SIZE_LIMIT ? 'El archivo supera el límite máximo de 50 MB.'
    : file.size > DOCUMENT_SIZE_LIMIT && !allowLargeFile
      ? 'El archivo supera el límite de 10 MB.'
      : undefined

  return {
    file, original, optimized, useOriginal, isPreparing, showException,
    allowLargeFile, error, inputRef, select, reset,
    canSubmit: Boolean(file && !isPreparing && !error),
    setUseOriginal(useOriginal: boolean) {
      setUseOriginal(useOriginal)
      setException(false)
    },
    setException,
  }
}
