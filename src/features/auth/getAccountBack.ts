import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { signOutHere } from '../profile/signOut'

/**
 * "Get that account back" (an email another account has): this phone's own session ends and the way back to that account
 * (`/signin/recover`, by email) opens. Shared by the email step and Change email.
 */
export function useGetThatAccountBack() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  return async () => {
    await signOutHere(qc, { everywhere: false }).catch(() => {})
    navigate('/signin/recover', { replace: true })
  }
}
