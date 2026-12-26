import { lazy, Suspense } from 'react'
import { Link, Navigate, Route, Routes } from 'react-router'
import { CodeStep } from '../features/auth/CodeStep'
import { EmailStep } from '../features/auth/EmailStep'
import { ChatScreen } from '../features/chat/ChatScreen'
import { Answers, Help } from '../features/help/Help'
import { AgreeStep } from '../features/auth/AgreeStep'
import { NameStep } from '../features/auth/NameStep'
import { PhoneStep } from '../features/auth/PhoneStep'
import { RecoverStep } from '../features/auth/RecoverStep'
import { BookingDetail } from '../features/bookings/BookingDetail'
import { MoveBooking } from '../features/bookings/MoveBooking'
import { MyBookings } from '../features/bookings/MyBookings'
import { Home } from '../features/home/Home'
import { Inbox } from '../features/notifications/Inbox'
import { About } from '../features/legal/About'
import { Contact } from '../features/legal/Contact'
import { Privacy } from '../features/legal/Privacy'
import { Terms } from '../features/legal/Terms'
import { ChoosePlace } from '../features/places/ChoosePlace'
import { EditPlace } from '../features/places/EditPlace'
import { ChangeEmail } from '../features/profile/ChangeEmail'
import { ChangePhone } from '../features/profile/ChangePhone'
import { DeleteAccount } from '../features/profile/DeleteAccount'
import { Profile } from '../features/profile/Profile'
import { SavedSalons } from '../features/saved/SavedSalons'
import { StoppedSalons } from '../features/saved/StoppedSalons'
import { BookTime } from '../features/salon/BookTime'
import { ConfirmBooking } from '../features/salon/ConfirmBooking'
import { SalonPage } from '../features/salon/SalonPage'
import { BookingWay, SalonWay } from '../features/way/WayPage'
import { EmptyState, Page } from '../components/ui'
import { useT } from '../i18n'
import { LanguageFirst, LanguageFirstGate } from '../i18n/LanguageFirst'
import { returningToSalon } from '../features/auth/flow'
import { EmailVerifiedOnly, FinishingProfile, SignedIn, SignedOutOnly } from './guards'
import { Bare, Shell } from './Shell'

/* The salon cards' test page, only in development and test builds (cards/TestPage.tsx) */
const CardsTest = import.meta.env.DEV || import.meta.env.MODE === 'e2e' ? lazy(() => import('../cards/TestPage')) : null

export function App() {
  const t = useT()
  return (
    <Routes>
      {CardsTest && <Route path="/cards-test" element={<Suspense><CardsTest /></Suspense>} />}
      <Route element={<Bare />}>
        <Route element={<SignedOutOnly />}>
          {/* The first screen on a phone where no language was chosen yet: the language, then sign-in in it */}
          <Route
            path="/signin"
            element={
              <LanguageFirstGate>
                <PhoneStep />
              </LanguageFirstGate>
            }
          />
          <Route path="/signin/code" element={<CodeStep />} />
          <Route
            path="/signin/recover"
            element={
              <LanguageFirstGate>
                <RecoverStep />
              </LanguageFirstGate>
            }
          />
        </Route>
        <Route element={<FinishingProfile />}>
          <Route path="/welcome/agree" element={<AgreeStep />} />
          <Route path="/welcome/name" element={<NameStep />} />
        </Route>
        {/* Public pages: open to everyone, signed in or not (Razorpay's website check, and anyone opening a link) */}
        {/* Choose the language: first on a new phone, and from "Change" on the sign-in screen */}
        <Route path="/language" element={<LanguageScreen />} />
        <Route path="/about" element={<About />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/privacy" element={<Privacy />} />
        {/* The email used to be a sign-up step: an old link or tab goes to its new place */}
        <Route path="/welcome/email" element={<Navigate to="/verify-email" replace />} />
      </Route>

      <Route element={<SignedIn />}>
        <Route element={<Shell />}>
          <Route index element={<Home />} />
          <Route path="/bookings" element={<MyBookings />} />
          <Route path="/profile" element={<Profile />} />
        </Route>
        <Route element={<Bare />}>
          <Route path="/verify-email" element={<EmailStep />} />
          {/* Deleting the account never asks for an email first: nobody should have to give one to leave */}
          <Route path="/profile/delete" element={<DeleteAccount />} />
          <Route path="/salons/:id" element={<SalonPage />} />
          <Route path="/salons/:id/way" element={<SalonWay />} />
          {/* Changing the number never waits for an email: it can come before one is verified (the second code then
              goes to the number they have now) */}
          <Route path="/profile/phone" element={<ChangePhone />} />
          {/* One chat holds every request since the start: the old list and its pages (still the address in support's
              notifications) open it, at the new answer */}
          <Route path="/help/requests" element={<Navigate to="/help/chat" replace />} />
          <Route path="/help/requests/:id" element={<Navigate to="/help/chat" replace />} />
          <Route element={<EmailVerifiedOnly />}>
            <Route path="/salons/:id/book" element={<BookTime />} />
            <Route path="/salons/:id/confirm" element={<ConfirmBooking />} />
          </Route>
          {/* Saving a place needs no email: browsing salons near an address works from the first day (booking still does) */}
          <Route path="/places/new" element={<EditPlace />} />
          <Route path="/places/:id" element={<EditPlace />} />
          {/* Help is for everyone signed in, the chat too: no email is needed to write */}
          <Route path="/help" element={<Help />} />
          <Route path="/help/answers" element={<Answers />} />
          <Route path="/help/chat" element={<ChatScreen />} />
          <Route path="/bookings/:id" element={<BookingDetail />} />
          <Route path="/bookings/:id/way" element={<BookingWay />} />
          <Route path="/bookings/:id/move" element={<MoveBooking />} />
          <Route path="/notifications" element={<Inbox />} />
          <Route path="/profile/email" element={<ChangeEmail />} />
          <Route path="/places" element={<ChoosePlace />} />
          <Route path="/saved" element={<SavedSalons />} />
          <Route path="/stopped-salons" element={<StoppedSalons />} />
        </Route>
      </Route>

      <Route element={<Bare />}>
        <Route
          path="*"
          element={
            <Page back="/">
              <EmptyState
                title={t('app.notFoundTitle')}
                action={
                  <Link to="/" className="inline-flex min-h-12 items-center text-link underline">
                    {t('app.notFoundLink')}
                  </Link>
                }
              />
            </Page>
          }
        />
      </Route>
    </Routes>
  )
}

/** The language screen; opened from a salon's link, it says the salon comes next (the link didn't go wrong). */
function LanguageScreen() {
  const t = useT()
  return (
    <LanguageFirst
      note={returningToSalon() ? <p className="text-center text-sm text-muted">{t('language.salonNext')}</p> : undefined}
    />
  )
}
