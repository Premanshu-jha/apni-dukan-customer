import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { BUSINESS } from '../../lib/business'
import { useT } from '../../i18n'
import { LegalPage, Section } from './LegalPage'

/** Opens beside the app: what was ticked on the agree screen is still there when they come back. */
function GoogleLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <a href={to} target="_blank" rel="noreferrer" className="text-link underline">
      {children}
    </a>
  )
}

/** The terms of service for customers (salons have their own, on the partner app). */
export function Terms() {
  const t = useT()
  return (
    <LegalPage path="/terms" title={t('legal.termsTitle')} updated={BUSINESS.policiesUpdated} englishOnly>
      <p className="text-sm text-muted">
        These terms are an agreement between you and {BUSINESS.operator} (CIN {BUSINESS.cin}, registered
        office: {BUSINESS.registeredOffice}), which runs {BUSINESS.brand} ({BUSINESS.website}). By using{' '}
        {BUSINESS.brand} to find and book salons you accept them. Salon owners have their own terms (see "Own a salon?"
        on the About page).
      </p>

      <Section title="The service">
        <p>
          {BUSINESS.brand} lets customers find salons near them and book a time, and lets salons manage their bookings.
          The salon, not {BUSINESS.brand}, provides the haircut or other service and is responsible for it, its price
          and its quality.
        </p>
        <p>
          The salon chooses the pictures, words and prices on its page and its cards, and is responsible for them.
          What it says about itself, such as &quot;Women staff&quot; or &quot;Parking&quot;, comes from the salon;
          where it says nothing, it hasn&apos;t told us. Some drawings and ready lines are made by Clozest. If
          something isn&apos;t right, tap &quot;Tell us&quot; on a card, &quot;Something wrong with this photo?&quot;
          on a photo, or write to us in the chat. Free times on a salon&apos;s web page can be taken by someone else;
          the app checks again when you book.
        </p>
        <p>
          <strong>How salons are listed.</strong> Only distance decides the order: nearest first, from the place you
          choose. The list has the salons of your city, and any within 2 km across its border. If your city has none
          yet, or we don&apos;t know your city, it shows the nearest ones. A search or a filter shows fewer salons, in
          the same order. Salons that have paused bookings, have no number customers can call, or whose access to
          Clozest has ended, aren&apos;t in the list. No salon can pay to move up. Its plan, its rating and its price
          group change nothing in this order.
        </p>
        <p>
          <strong>Price groups.</strong> &quot;Pocket-friendly&quot;, &quot;Mid-range&quot; and
          &quot;Higher-priced&quot; come from the salon&apos;s own list prices for common services, compared with
          price ranges we set for each service. The salon gets the middle group. Offers and prices marked
          &quot;from&quot; don&apos;t count. A group says something about usual prices, never about quality, and
          nobody can pay to change it. A salon with too few common services has no group; you find it under All.
        </p>
        <p>
          <strong>Maps.</strong> The app uses Google Maps. When you use the map,{' '}
          <GoogleLink to="https://maps.google.com/help/terms_maps/">Google&apos;s terms for Maps</GoogleLink> and{' '}
          <GoogleLink to="https://policies.google.com/privacy">Google&apos;s privacy policy</GoogleLink> apply too, as
          they stand at the time. Distances and minutes are estimates. Stop your vehicle before you look at the map.
        </p>
      </Section>

      <Section title="Your account">
        <ul>
          <li>You sign in with your own mobile number, and keep your phone and codes safe.</li>
          <li>The details you give must be true. You must be 18 or over.</li>
          <li>
            You can delete your account from the app under You. If a booking starts within the hour or is going on, you
            can do it after that. If online booking is paused for you, the pause stays on your number until it ends, also
            with a new account. If you own a salon on Clozest, close it or hand it over first.
          </li>
        </ul>
      </Section>

      <Section title="Bookings (customers)">
        <ul>
          <li>Booking is free. You pay the salon at the salon.</li>
          <li>Give the salon your start code when you arrive.</li>
          <li>Arrive on time: if you're more than 10 minutes late, the booking may be marked a no-show.</li>
          <li>
            Cancelling is free until 1 hour before the start, and in the first 10 minutes after you book. After that
            it counts as a late cancel. Too many late cancels or missed bookings can stop you booking for a while.
          </li>
          <li>
            If you can&apos;t find the salon, tap &quot;I can&apos;t find the salon&quot; on your booking: from 30
            minutes before your time until 10 minutes after it. If the salon hasn&apos;t answered after 3 minutes, a
            cancel doesn&apos;t count as late, and if you don&apos;t make it, the visit doesn&apos;t count as missed.
            Send it at least 3 minutes before those 10 minutes end. This works once in 90 days, and only while the
            salon hasn&apos;t answered. After those 3 minutes you can also move the booking once to a later time; if
            you cancel after that, it counts as late, unless your one time in 90 days still covers it. Once you have
            sent it, the free 10 minutes after booking are over: a cancel less than 1 hour before the start counts as
            late until the salon has had its 3 minutes.
          </li>
          <li>A salon may cancel or move a booking; you get a message in the app when it does.</li>
          <li>
            If something goes wrong with a service or you want your money back, ask the salon first. If that doesn't
            settle it, write to us and we will help you reach the salon.
          </li>
        </ul>
      </Section>

      <Section title="Fair use">
        <p>
          Don't misuse {BUSINESS.brand}: no fake bookings, false details, harassment of salons, or attempts to break or
          overload the service. We can suspend accounts that do.
        </p>
      </Section>

      <Section title="Liability">
        <p>
          {BUSINESS.brand} is provided as it is. As far as the law allows, {BUSINESS.operator} is not liable for a
          salon's service, or for losses from the service being unavailable for a while.
        </p>
      </Section>

      <Section title="Law and disputes">
        <p>
          These terms follow the laws of India. Disputes go to the courts of Hyderabad, Telangana. Write to us first (
          <Link to="/contact" className="text-link underline">
            Contact
          </Link>
          ); most things can be sorted out quickly.
        </p>
      </Section>

      <Section title="Changes">
        <p>When these terms change, the date at the top changes, and important changes are told in the app.</p>
      </Section>
    </LegalPage>
  )
}
