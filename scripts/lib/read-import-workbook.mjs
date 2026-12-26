import readXlsxFile from 'read-excel-file/node'

/** Read the first worksheet, retaining cell positions and skipping the two import headers. */
export async function readImportRows(filename) {
  const sheets = await readXlsxFile(filename)
  return (sheets[0]?.data ?? []).slice(2)
}
