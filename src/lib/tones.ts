/**
 * Clases por tono semántico. Los colores viven en `index.css` (--brand, --success…),
 * así que cambiar un tono allí cambia toda la app. Las cadenas son literales
 * completos para que Tailwind las detecte.
 */
export type Tone = 'brand' | 'success' | 'warning' | 'info' | 'notice' | 'reminder'

/** Fondo suave + texto legible. Para badges, chips y eventos. */
export const toneSubtle: Record<Tone, string> = {
  brand: 'bg-brand-subtle text-brand-subtle-foreground',
  success: 'bg-success-subtle text-success-subtle-foreground',
  warning: 'bg-warning-subtle text-warning-subtle-foreground',
  info: 'bg-info-subtle text-info-subtle-foreground',
  notice: 'bg-notice-subtle text-notice-subtle-foreground',
  reminder: 'bg-reminder-subtle text-reminder-subtle-foreground',
}

/** Solo el color de texto, para iconos y cifras. */
export const toneText: Record<Tone, string> = {
  brand: 'text-brand',
  success: 'text-success',
  warning: 'text-warning',
  info: 'text-info',
  notice: 'text-notice',
  reminder: 'text-reminder',
}
