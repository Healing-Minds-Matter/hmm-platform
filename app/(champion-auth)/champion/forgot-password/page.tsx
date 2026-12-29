import { ForgotPasswordForm } from '@/app/(auth)/forgot-password/forgot-password-form'

export const metadata = { title: 'Champion Forgot Password — HMM Platform' }

export default function ChampionForgotPasswordPage() {
  return <ForgotPasswordForm portal="champion" />
}
