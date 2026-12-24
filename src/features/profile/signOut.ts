import type { QueryClient } from '@tanstack/react-query'
import { authApi } from '../../api/auth'
import { refreshSettled } from '../../api/client'
import { closeShownNotifications, turnOffPush } from '../../api/push'
import { forgetAfterEmail, forgetReturn } from '../auth/flow'
import { forgetSeen } from '../cards/seen'
import { forgetChat } from '../chat/forget'
import { useHiddenAds } from '../featured/hidden'
import { forgetAdSeen } from '../featured/model'
import { useDraft } from '../../store/bookingDraft'
import { forgetFromSalon } from '../../lib/fromSalon'
import { useLocation } from '../../store/location'
import { useSession } from '../../store/session'

/** Ends the session on this browser: stops notifications here, tells the backend, forgets everything local. */
export async function signOutHere(qc: QueryClient, opts: { everywhere?: boolean; skipBackend?: boolean } = {}) {
  // A refresh on its way would replace the token we are about to sign out: let it finish first.
  await refreshSettled()
  if (!opts.everywhere) await turnOffPush()
  const { refreshToken, signOut } = useSession.getState()
  if (!opts.skipBackend) {
    if (opts.everywhere) {
      // Must reach the backend (a lost phone): a failure is thrown and this device stays signed in to retry
      await authApi.logoutAll()
    } else if (refreshToken) {
      await authApi.logout(refreshToken).catch(() => {
        /* signed out here anyway; the token expires on its own */
      })
    }
  }
  if (opts.everywhere) await turnOffPush()
  signOut()
  // Booking messages still in the phone's tray name the salon and the time: the next person mustn't read them
  void closeShownNotifications()
  forgetReturn()
  // A walk-in's salon still waiting to open is this person's: the next one to sign in on the phone starts at Home. The
  // install referrer's "read" mark stays, so the same referrer is never read again for them
  forgetFromSalon()
  forgetAfterEmail()
  forgetChat()
  useLocation.getState().clear()
  // What she hid or saw is hers: the next one on this phone sees the ads afresh
  useHiddenAds.getState().clear()
  forgetAdSeen()
  forgetSeen()
  useDraft.getState().clear()
  qc.clear()
}
