import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { CheckCircle2, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Logo } from '@/components/Logo'
import { useAuth } from '@/context/AuthContext'
import { extractApiError } from '@/lib/apiClient'

const schema = z.object({
  email: z.string().email('Enter a valid email address'),
})

export function ForgotPasswordPage() {
  const { resetPassword, authEnabled } = useAuth()
  const [sent, setSent] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<{ email: string }>({ resolver: zodResolver(schema) })

  const onSubmit = async (values: { email: string }) => {
    setSubmitting(true)
    try {
      await resetPassword(values.email)
      setSent(true)
      toast.success('Password recovery email sent.')
    } catch (err) {
      toast.error(extractApiError(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center text-center gap-3">
          <Logo />
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              Reset your password
            </h1>
            <p className="mt-1 text-xs text-muted-foreground">
              We&apos;ll send a recovery link to your account email.
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-border bg-surface p-6">
          {sent ? (
            <div className="space-y-3 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-success" />
              <p className="text-sm font-medium text-foreground">Check your inbox</p>
              <p className="text-xs text-muted-foreground">
                Follow the link in the email to set a new password.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">Email address</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="you@university.edu"
                  {...register('email')}
                />
                {errors.email && (
                  <p className="text-[11px] text-error">{errors.email.message}</p>
                )}
              </div>
              <Button type="submit" className="w-full" disabled={submitting || !authEnabled}>
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Send reset link
              </Button>
            </form>
          )}
        </div>

        <p className="text-center text-xs text-muted-foreground">
          <Link to="/login" className="font-medium text-primary hover:underline">
            Back to sign in
          </Link>
        </p>
      </div>
    </div>
  )
}
