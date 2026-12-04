import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { z } from 'zod'

import logoUrl from '../assets/media/logo.png'
import { Button } from '../components/ui/button'
import { Card, CardContent } from '../components/ui/card'
import { Field, Input } from '../components/ui/input'
import { appBrand } from '../config/nav'
import { supabase } from '../lib/supabase'

const schema = z.object({ email: z.string().trim().email('Email inválido') })
type Values = z.infer<typeof schema>

export function ForgotPasswordRoute() {
  const [sent, setSent] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
  })

  async function onSubmit(values: Values) {
    setServerError(null)
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(values.email, {
        redirectTo: `${window.location.origin}/set-password`,
      })
      if (error) setServerError(error.message)
      else setSent(true)
    } catch {
      setServerError(
        'No se ha podido solicitar el enlace. Comprueba tu conexión e inténtalo de nuevo.',
      )
    }
  }

  return (
    <main className="bg-muted grid min-h-dvh place-items-center p-4">
      <Card className="w-full max-w-sm">
        <CardContent className="p-8">
          <div className="mb-8">
            <img
              src={logoUrl}
              alt={`Logo de ${appBrand.name}`}
              className="mb-5 h-auto w-full rounded-md object-contain"
            />
            <h1 className="text-foreground text-xl font-semibold">Recuperar contraseña</h1>
            <p className="text-muted-foreground mt-1 text-sm">
              Introduce tu email y te enviaremos un enlace para restablecer tu contraseña.
            </p>
          </div>
          {sent ? (
            <div className="grid gap-4">
              <p className="bg-success-subtle text-success-subtle-foreground rounded-md px-3 py-2 text-sm">
                Si existe una cuenta con ese email, recibirás un enlace. Revisa también la carpeta
                de spam.
              </p>
              <Link to="/login" className="text-center text-sm underline underline-offset-4">
                Volver al login
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4" noValidate>
              <Field label="Email" error={errors.email?.message} required>
                <Input
                  {...register('email')}
                  type="email"
                  autoComplete="email"
                  placeholder="ana@empresa.com"
                  autoFocus
                />
              </Field>
              {serverError && (
                <p
                  role="alert"
                  className="bg-destructive/10 text-destructive rounded-md px-3 py-2 text-sm"
                >
                  {serverError}
                </p>
              )}
              <Button type="submit" disabled={isSubmitting} className="w-full">
                {isSubmitting ? 'Enviando…' : 'Enviar enlace'}
              </Button>
              <Link
                to="/login"
                className="text-muted-foreground text-center text-xs underline underline-offset-4"
              >
                Volver al login
              </Link>
            </form>
          )}
        </CardContent>
      </Card>
    </main>
  )
}
