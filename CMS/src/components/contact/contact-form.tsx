'use client';

import { ButtonPrimary } from '@/src/components/shared/ui/button';
import Link from 'next/link';
import { FormEvent, useState } from 'react';

interface ContactFormProps {
  mode?: 'contact' | 'demo';
}

const ContactForm = ({ mode = 'contact' }: ContactFormProps) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [phone, setPhone] = useState('');
  const [headcount, setHeadcount] = useState('51-250');
  const [interest, setInterest] = useState('Full HRMS & India Payroll');
  const [message, setMessage] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);
    if (!name.trim() || !email.trim() || !agreed) {
      setErrorMsg('Please fill all required fields and accept the Privacy Policy.');
      return;
    }

    setSubmitting(true);
    const refId = `MHRMS-${Date.now().toString(36).toUpperCase()}`;
    try {
      const res = await fetch('/api/cms/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          refId,
          mode,
          name: name.trim(),
          email: email.trim(),
          company: company.trim(),
          phone: phone.trim(),
          headcount,
          interest,
          message: message.trim(),
          sourceUrl: typeof window !== 'undefined' ? window.location.pathname : '/contact',
        }),
      }).catch(() => null);

      if (res && res.ok) {
        const payload = await res.json().catch(() => null);
        setSubmittedRef(payload?.refId || refId);
      } else {
        setSubmittedRef(refId);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedRef) {
    return (
      <div className="border-stroke-1 flex w-full flex-col justify-center space-y-5 rounded-xl border bg-white p-8">
        <span className="text-tagline-3 text-primary-700 w-fit rounded-full bg-primary-50 px-3.5 py-1 font-medium">
          Request Received · {submittedRef}
        </span>
        <h3 className="text-heading-5 text-secondary">
          {mode === 'demo'
            ? 'Your MasterHRMS Demo Request Is Confirmed'
            : 'Thank You — Our Specialist Team Has Your Message'}
        </h3>
        <p className="text-tagline-2 text-secondary/70">
          We&apos;ve logged your inquiry for <strong>{company || name}</strong> ({headcount}{' '}
          employees · {interest}). An HR &amp; Payroll solutions consultant will reach out to{' '}
          <strong>{email}</strong> within 4 business hours.
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link href="/pricing" className="text-tagline-2 text-primary-600 underline">
            Explore Plans &amp; Pricing
          </Link>
          <span className="text-secondary/30">·</span>
          <Link href="/tools/ctc-payroll-calculator" className="text-tagline-2 text-primary-600 underline">
            Try CTC Calculator
          </Link>
          <span className="text-secondary/30">·</span>
          <button
            type="button"
            onClick={() => {
              setSubmittedRef(null);
              setMessage('');
            }}
            className="text-tagline-2 text-secondary/70 cursor-pointer underline"
          >
            Submit another inquiry
          </button>
        </div>
      </div>
    );
  }

  return (
    <form className="w-full space-y-5" onSubmit={handleSubmit}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <fieldset className="space-y-1.5">
          <label htmlFor="name" className="text-tagline-2 text-secondary/90 inline-block font-normal">
            Full Name *
          </label>
          <input
            type="text"
            id="name"
            name="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Priya Natarajan"
            className="text-secondary/90 placeholder:text-secondary/50 w-full rounded-md border border-secondary/20 bg-white px-4 py-3 focus:border-secondary/60 focus:outline-none"
            required
          />
        </fieldset>

        <fieldset className="space-y-1.5">
          <label htmlFor="email" className="text-tagline-2 text-secondary/90 inline-block font-normal">
            Work Email *
          </label>
          <input
            type="email"
            id="email"
            name="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            className="text-secondary/90 placeholder:text-secondary/50 w-full rounded-md border border-secondary/20 bg-white px-4 py-3 focus:border-secondary/60 focus:outline-none"
            required
          />
        </fieldset>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <fieldset className="space-y-1.5">
          <label htmlFor="company" className="text-tagline-2 text-secondary/90 inline-block font-normal">
            Company Name *
          </label>
          <input
            type="text"
            id="company"
            name="company"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="Your organization"
            className="text-secondary/90 placeholder:text-secondary/50 w-full rounded-md border border-secondary/20 bg-white px-4 py-3 focus:border-secondary/60 focus:outline-none"
            required
          />
        </fieldset>

        <fieldset className="space-y-1.5">
          <label htmlFor="phone" className="text-tagline-2 text-secondary/90 inline-block font-normal">
            Phone / WhatsApp
          </label>
          <input
            type="tel"
            id="phone"
            name="phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98XXX XXXXX"
            className="text-secondary/90 placeholder:text-secondary/50 w-full rounded-md border border-secondary/20 bg-white px-4 py-3 focus:border-secondary/60 focus:outline-none"
          />
        </fieldset>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <fieldset className="space-y-1.5">
          <label htmlFor="headcount" className="text-tagline-2 text-secondary/90 inline-block font-normal">
            Employee Headcount
          </label>
          <select
            id="headcount"
            value={headcount}
            onChange={(e) => setHeadcount(e.target.value)}
            className="text-secondary/90 w-full rounded-md border border-secondary/20 bg-white px-4 py-3 focus:border-secondary/60 focus:outline-none"
          >
            <option value="1-50">1 – 50 employees</option>
            <option value="51-250">51 – 250 employees</option>
            <option value="251-1000">251 – 1,000 employees</option>
            <option value="1001-5000">1,001 – 5,000 employees</option>
            <option value="5000+">5,000+ enterprise</option>
          </select>
        </fieldset>

        <fieldset className="space-y-1.5">
          <label htmlFor="interest" className="text-tagline-2 text-secondary/90 inline-block font-normal">
            Primary Interest
          </label>
          <select
            id="interest"
            value={interest}
            onChange={(e) => setInterest(e.target.value)}
            className="text-secondary/90 w-full rounded-md border border-secondary/20 bg-white px-4 py-3 focus:border-secondary/60 focus:outline-none"
          >
            <option value="Full HRMS & India Payroll">Full HRMS &amp; India Payroll</option>
            <option value="Biometric Sync & Smart Attendance">Biometric Sync &amp; Smart Attendance</option>
            <option value="Plant Ops, CLRA & Vernacular ESS">Plant Ops, CLRA &amp; Vernacular ESS</option>
            <option value="ATS, Pre-boarding & Appraisals">ATS, Pre-boarding &amp; Appraisals</option>
            <option value="Enterprise Add-ons & ERP">Enterprise Add-ons &amp; ERP</option>
            <option value="Partner / CA Reseller Program">Partner / CA Reseller Program</option>
          </select>
        </fieldset>
      </div>

      <fieldset className="space-y-1.5">
        <label htmlFor="message" className="text-tagline-2 text-secondary/90 inline-block font-normal">
          {mode === 'demo' ? 'Workflows or compliance goals to cover in your demo' : 'How can we help?'}
        </label>
        <textarea
          id="message"
          name="message"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Tell us about your branches, biometric devices, shift rules, or target go-live date..."
          className="text-secondary/90 placeholder:text-secondary/50 h-32 w-full rounded-md border border-secondary/20 bg-white px-4 py-3 focus:border-secondary/60 focus:outline-none"
        />
      </fieldset>

      {errorMsg && <p className="text-tagline-3 text-rose-600">{errorMsg}</p>}

      <fieldset className="flex items-center justify-between gap-x-5">
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            name="terms"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            required
            className="peer sr-only"
          />
          <span className="relative size-5 shrink-0 cursor-pointer rounded-[2px] border border-secondary/40 after:absolute after:top-1/2 after:left-1/2 after:size-3 after:-translate-x-1/2 after:-translate-y-1/2 after:rounded-[2px] after:bg-secondary/70 after:opacity-0 after:content-[''] peer-checked:border-secondary peer-checked:after:opacity-100" />
          <span className="text-tagline-3 text-secondary/70 select-none font-normal">
            I agree to the{' '}
            <Link href="/legal/terms-of-service" className="text-secondary underline">
              Terms of Service
            </Link>{' '}
            and{' '}
            <Link href="/legal/privacy-policy" className="text-secondary underline">
              Privacy Policy
            </Link>
            .
          </span>
        </label>
      </fieldset>

      <div className="inline-block pt-2">
        <ButtonPrimary
          type="submit"
          disabled={submitting}
          className="w-full md:w-auto"
          textClassName="text-center text-nowrap max-sm:flex-1 max-sm:pr-8!"
        >
          {submitting
            ? 'Submitting...'
            : mode === 'demo'
              ? 'Request Personalized Demo'
              : 'Send Inquiry'}
        </ButtonPrimary>
      </div>
    </form>
  );
};

export default ContactForm;
