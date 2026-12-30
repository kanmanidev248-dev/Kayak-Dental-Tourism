import React from 'react';
import Link from 'next/link';

/**
 * Privacy Policy & Terms of Service.
 * The content describes what this website actually does with patient data
 * (see forms, server storage and email services). The clinic should have it
 * reviewed by its legal adviser before relying on it.
 */

const LAST_UPDATED = '1 December 2026';
const CONTACT_EMAIL = 'kayaldentalcare@gmail.com';

const wrap: React.CSSProperties = { maxWidth: 820, margin: '0 auto', padding: '140px 16px 72px', color: '#374151', lineHeight: 1.75 };
const h1: React.CSSProperties = { fontSize: 'clamp(1.8rem, 5vw, 2.4rem)', fontWeight: 800, color: '#451271', margin: '0 0 0.25rem' };
const h2: React.CSSProperties = { fontSize: '1.2rem', fontWeight: 700, color: '#1e1b4b', margin: '2rem 0 0.5rem' };
const meta: React.CSSProperties = { color: '#6b7280', fontSize: '0.9rem', margin: '0 0 1.5rem' };

const Contact = () => (
  <p>
    Kayal Dental Care, 2nd floor, DHL building, 1852/2, Trichy Rd, Olymbus, Ramasamy Nagar, Ramanathapuram, Coimbatore, Tamil Nadu 641045, India.
    Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> · Phone <a href="tel:+919361196419">+91 93611 96419</a>.
  </p>
);

export const PrivacyPolicyPage: React.FC = () => (
  <main style={wrap}>
    <h1 className="legal-title" style={h1}>Privacy Policy</h1>
    <p style={meta}>Last updated: {LAST_UPDATED}</p>

    <p>
      This policy explains what personal information Kayal Dental Care (“we”, “us”) collects through this website,
      why we collect it, and the choices you have.
    </p>

    <h2 style={h2}>1. Information we collect</h2>
    <ul>
      <li><strong>Contact details</strong> — your name, phone number and email address when you book an appointment, request an online consultation or send an enquiry.</li>
      <li><strong>Health information you choose to share</strong> — your dental concern, preferred treatment, and any photos, X-rays or reports you attach.</li>
      <li><strong>Appointment details</strong> — preferred doctor, date and time.</li>
      <li><strong>Reviews</strong> — feedback, ratings and any review video you upload.</li>
    </ul>
    <p>We do not use advertising trackers on this website.</p>

    <h2 style={h2}>2. How we use it</h2>
    <ul>
      <li>To schedule and confirm appointments and to contact you about your treatment.</li>
      <li>To prepare a treatment plan and cost estimate from the information and files you send.</li>
      <li>To send you confirmation and status emails about your booking.</li>
      <li>To publish your review or video on our website — <strong>only if you submitted it as a review and we have approved it</strong>. Your phone number and email are never published.</li>
    </ul>

    <h2 style={h2}>3. Who can see it</h2>
    <p>
      Your information is available only to authorised clinic staff through a password-protected admin area.
      We use the following service providers to run the website: our hosting providers, an email service (SMTP) to send
      booking confirmations and updates, and, where enabled, a media storage provider for uploaded files. We do not sell your personal information.
    </p>

    <h2 style={h2}>4. How long we keep it</h2>
    <p>
      We keep appointment and enquiry records for as long as needed to provide care and meet our legal and medical record-keeping
      obligations. You may ask us to delete information that we are not required to keep.
    </p>

    <h2 style={h2}>5. Your choices and rights</h2>
    <p>
      You can ask us to access, correct or delete your personal information, or withdraw consent to publishing a review, by contacting us using the details below.
    </p>

    <h2 style={h2}>6. Security</h2>
    <p>
      We protect your information with access controls, encrypted connections (HTTPS) and restricted admin access. No method of
      transmission or storage is completely secure, so please avoid sending information that is not needed for your consultation.
    </p>

    <h2 style={h2}>7. Contact</h2>
    <Contact />

    <p style={{ marginTop: '2rem' }}><Link href="/terms">Read our Terms of Service →</Link></p>
  </main>
);

export const TermsPage: React.FC = () => (
  <main style={wrap}>
    <h1 className="legal-title" style={h1}>Terms of Service</h1>
    <p style={meta}>Last updated: {LAST_UPDATED}</p>

    <p>By using this website you agree to these terms. If you do not agree, please do not use the website.</p>

    <h2 style={h2}>1. Information only — not medical advice</h2>
    <p>
      Content on this website is general information about dental treatments. It is not a diagnosis or a substitute for an examination by
      a qualified dentist. Treatment suitability, duration and cost are confirmed only after a consultation.
    </p>

    <h2 style={h2}>2. Appointments and online consultations</h2>
    <ul>
      <li>Submitting a booking or consultation form is a <strong>request</strong>. An appointment is confirmed only when our team confirms it with you.</li>
      <li>We may need to reschedule appointments; we will contact you using the details you provided.</li>
      <li>Please give us as much notice as possible if you need to cancel or change your appointment.</li>
    </ul>

    <h2 style={h2}>3. Prices and estimates</h2>
    <p>
      Any prices, savings or comparisons shown are indicative. Your final treatment cost depends on your clinical needs and is confirmed in your personalised treatment plan.
    </p>

    <h2 style={h2}>4. Dental tourism and travel</h2>
    <p>
      Information about visas, travel, airport pickup and accommodation is provided to help you plan. You remain responsible for your own
      travel documents, visa eligibility and travel arrangements.
    </p>

    <h2 style={h2}>5. Reviews and uploads</h2>
    <p>
      When you submit a review or upload files, you confirm the content is yours and accurate. We may decline to publish, or remove, any review at our discretion.
    </p>

    <h2 style={h2}>6. Acceptable use</h2>
    <p>Do not misuse the website, attempt to access the admin area without authorisation, or submit false or harmful content.</p>

    <h2 style={h2}>7. Changes</h2>
    <p>We may update these terms. The “last updated” date above shows when they last changed.</p>

    <h2 style={h2}>8. Contact</h2>
    <Contact />

    <p style={{ marginTop: '2rem' }}><Link href="/privacy-policy">Read our Privacy Policy →</Link></p>
  </main>
);
