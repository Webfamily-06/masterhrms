'use client'

import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { ThemeToggle } from '@/src/components/theme-toggle'
import { PasswordStrengthVault } from '@/components/password-strength'
import { toast } from 'sonner'

export default function PasswordStrengthPage() {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <header className="h-16 border-b border-border px-4 sm:px-8 flex items-center justify-between bg-card/60 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="size-3.5" />
            <span>Back to Sign in</span>
          </Link>
          <span className="text-border">|</span>
          <span className="text-sm font-bold tracking-tight">Master HRMS Security Vault</span>
        </div>
        <ThemeToggle />
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-[1080px]">
          <PasswordStrengthVault
            email="security@masterhrms.com"
            heading="Password Strength Vault"
            savedHeading="Vault secured"
            subheading="Test or generate a breach-resistant password for your Master HRMS account."
            submitLabel="Lock & Save Password"
            savedLabel="Password secured"
            defaultRevealed
            onSaved={() => toast.success('Password strength verified and secured!')}
          />
        </div>
      </main>
    </div>
  )
}
