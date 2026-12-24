import { Link } from 'react-router'
import { BUSINESS } from '../../lib/business'
import { useT } from '../../i18n'
import { LegalPage, Section } from './LegalPage'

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
          The salon chooses the pictures, words, prices and links on its cards and ads, and is responsible for them. Some
          drawings and ready lines are made by {BUSINESS.brand}. A link opens outside {BUSINESS.brand},
          and we don&apos;t control that page. If something on a card or an ad isn&apos;t right, tap &quot;Tell us&quot; or &quot;Hide or report&quot; on it. Free
          times on a salon&apos;s web page can be taken by someone else; the app checks again when you book.
        </p>
        <p>
          <strong>How salons are listed.</strong> Nearest first, from the place you choose. Salons that have paused
          bookings, or whose access to Clozest has ended, aren&apos;t in the list. When you search, salons
          further away in the city come up only by their own name. No salon can pay to move up. Its plan, its rating or
          an ad changes nothing in this order.
        </p>
        <p>
          <strong>&quot;Featured nearby&quot; is separate.</strong> These are ads, always marked &quot;Ad&quot;, from
          salons within 2 km whose Clozest plan or free trial includes them. Home shows one at a time. Salons take
          turns: first those whose ad you haven&apos;t seen, in an order drawn by lot, then the one you saw longest ago.
          On Home, the first two salons in your list wait until no other ad is near, and a salon with no free time in
          the coming days is passed over. A salon can&apos;t pay to be shown more often. An ad isn&apos;t a rating, an
          award or our recommendation.
        </p>
      </Section>

      <Section title="Your account">
        <ul>
          <li>You sign in with your own mobile number, and keep your phone and codes safe.</li>
          <li>The details you give must be true. You must be 18 or over.</li>
          <li>You can delete your account any time from Profile.</li>
        </ul>
      </Section>

      <Section title="Bookings (customers)">
        <ul>
          <li>Booking is free. You pay the salon at the salon.</li>
          <li>Give the salon your start code when you arrive.</li>
          <li>Arrive on time: if you're more than 10 minutes late, the booking may be marked a no-show.</li>
          <li>Too many late cancels or missed bookings can stop you booking for a while.</li>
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
