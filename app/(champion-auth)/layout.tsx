import { AuthFrame } from '@/components/auth/auth-frame'

// Champion sign-in and forgot-password: the Champion design. The Super Admin
// pages sit in app/(auth) with their own look.
export default function ChampionAuthLayout({ children }: { children: React.ReactNode }) {
  return <AuthFrame look="champion">{children}</AuthFrame>
}
