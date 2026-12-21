import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { AlertCircle, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Logo } from '@/components/Logo'
import { useAuth } from '@/context/AuthContext'
import { extractApiError } from '@/lib/apiClient'

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
})

type LoginValues = z.infer<typeof loginSchema>

export function LoginPage() {
  const navigate = useNavigate()
  const { signIn, authEnabled } = useAuth()
  const [submitting, setSubmitting] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) })

  const onSubmit = async (values: LoginValues) => {
    setSubmitting(true)
    try {
      await signIn(values.email, values.password)
      toast.success('Welcome back to ApplyFlow.')
      navigate('/')
    } catch (err) {
      const msg = extractApiError(err)
      if (/email not confirmed/i.test(msg)) {
        toast.error(
          'Email is not confirmed yet. Confirm it via Supabase Auth or disable "Confirm email" in Supabase Auth → Providers → Email.',
        )
      } else {
        toast.error(msg)
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center text-center gap-3">
          <Logo showTagline />
          <div className="mt-2">
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              Sign in to ApplyFlow
            </h1>
            <p className="mt-1 text-xs text-muted-foreground">
              Connect Gmail and manage your job outreach campaigns.
            </p>
          </div>
        </div>

        {!authEnabled && (
          <div className="flex items-start gap-2.5 rounded-lg border border-warning/35 bg-warning-soft p-3 text-xs text-amber-800 dark:text-amber-200">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-warning" />
            <p>
              Supabase credentials are not set yet. Configure{' '}
              <code className="font-mono">VITE_SUPABASE_URL</code>,{' '}
              <code className="font-mono">VITE_SUPABASE_ANON_KEY</code>, and{' '}
              <code className="font-mono">VITE_API_BASE_URL</code> in <code className="font-mono">.env</code>{' '}
              to enable live login.
            </p>
          </div>
        )}

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-4 rounded-lg border border-border bg-surface p-6"
        >
          <div className="space-y-1.5">
            <Label htmlFor="email">Email address</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@university.edu"
              {...register('email')}
            />
            {errors.email && <p className="text-[11px] text-error">{errors.email.message}</p>}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="password">Password</Label>
              <Link
                to="/forgot-password"
                className="text-[11px] font-medium text-primary hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              {...register('password')}
            />
            {errors.password && (
              <p className="text-[11px] text-error">{errors.password.message}</p>
            )}
          </div>

          <Button type="submit" className="w-full" disabled={submitting || !authEnabled}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Sign in
          </Button>
        </form>

        <p className="text-center text-xs text-muted-foreground">
          Don&apos;t have an account?{' '}
          <Link to="/register" className="font-medium text-primary hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  )
}
