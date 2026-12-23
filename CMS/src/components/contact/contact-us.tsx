'use client';

import contactMapImg from '@/public/images/product/enterprise-auth-portal.png';
import RevealAnimation from '@/src/components/animation/reveal-animation';
import { TextReveal } from '@/src/components/animation/text-reveal';
import ContactForm from '@/src/components/contact/contact-form';
import { LocationIcon } from '@/src/components/shared/icon';
import { BadgePrimary } from '@/src/components/shared/ui/badge';
import { useCmsPage } from '@/src/hooks/use-cms-page';
import Image from 'next/image';
import { useEffect, useState } from 'react';

const ContactUs = () => {
  const { content } = useCmsPage('contact');
  const [companyInfo, setCompanyInfo] = useState({
    address: 'Webfamily Tech Solutions · Tamil Nadu, India',
    supportEmail: 'support@masterhrms.com',
    salesEmail: 'sales@masterhrms.com',
    phone: '+91 98765 43210',
  });

  useEffect(() => {
    let mounted = true;
    fetch('/api/billing/public-plans')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!mounted || !d?.companyDetails) return;
        const c = d.companyDetails;
        setCompanyInfo((prev) => ({
          address:
            c.companyAddress && !String(c.companyAddress).includes('Geoage')
              ? c.companyAddress
              : prev.address,
          supportEmail: c.supportEmail || prev.supportEmail,
          salesEmail: prev.salesEmail,
          phone: c.contactNumber || prev.phone,
        }));
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const hero = content?.hero || {};
  const title = hero.title || 'Talk to our HR & Payroll specialists';
  const subtitle =
    hero.subtitle && !String(hero.subtitle).toLowerCase().includes('ai-driven workflows')
      ? hero.subtitle
      : 'Questions about India statutory payroll, biometric rollout, enterprise add-ons, or enterprise pricing? Our implementation team responds within 4 business hours.';

  return (
    <section className="pt-[175px] pb-10">
      <div className="main-container">
        <div className="space-y-9 lg:space-y-16 xl:space-y-18">
          <div className="space-y-4 text-center">
            <RevealAnimation delay={0.05}>
              <BadgePrimary>Contact MasterHRMS</BadgePrimary>
            </RevealAnimation>
            <TextReveal immediate>
              <h1>{title}</h1>
            </TextReveal>
            <TextReveal immediate>
              <p className="text-tagline-1 text-secondary/60 mx-auto max-w-[560px]">{subtitle}</p>
            </TextReveal>
          </div>

          <RevealAnimation
            delay={0.1}
            asChild={false}
            className="group relative w-full rounded-2xl border border-slate-200 bg-slate-50 p-5 md:p-8"
          >
            <div className="relative z-20 space-y-10 rounded-xl border border-slate-200 bg-white p-5 md:space-y-14 md:p-8">
              <div className="flex flex-col items-stretch justify-center gap-x-12 gap-y-10 lg:flex-row">
                <ContactForm mode="contact" />

                <div className="flex w-full flex-col justify-between gap-6">
                  <RevealAnimation
                    asChild={false}
                    delay={0.2}
                    className="h-[340px] w-full overflow-hidden rounded-[14px] border border-slate-200 bg-slate-50"
                  >
                    <figure className="relative size-full overflow-hidden rounded-lg">
                      <Image
                        src={contactMapImg}
                        alt="MasterHRMS Enterprise Workspace Portal"
                        className="size-full object-cover object-top"
                        fill
                        sizes="(max-width: 1024px) 100vw, 45vw"
                      />

                      <div className="bg-secondary/50 absolute top-1/2 left-1/2 flex max-w-[90%] -translate-x-1/2 -translate-y-1/2 items-center justify-center gap-x-2.5 rounded-lg px-4 py-3 backdrop-blur-md">
                        <LocationIcon className="size-5 shrink-0 fill-white/90" />
                        <span className="text-tagline-2 font-inter-tight font-normal text-white">
                          {companyInfo.address}
                        </span>
                      </div>
                    </figure>
                  </RevealAnimation>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="border-stroke-1 rounded-xl border bg-white p-4">
                      <p className="text-tagline-3 text-secondary/60 uppercase">Sales &amp; Demos</p>
                      <p className="text-tagline-1 text-secondary mt-1 font-medium">
                        {companyInfo.salesEmail}
                      </p>
                      <p className="text-tagline-3 text-secondary/60 mt-1">
                        Response SLA: &lt; 4 business hours
                      </p>
                    </div>
                    <div className="border-stroke-1 rounded-xl border bg-white p-4">
                      <p className="text-tagline-3 text-secondary/60 uppercase">Support &amp; Security</p>
                      <p className="text-tagline-1 text-secondary mt-1 font-medium">
                        {companyInfo.supportEmail}
                      </p>
                      <p className="text-tagline-3 text-secondary/60 mt-1">{companyInfo.phone}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </RevealAnimation>
        </div>
      </div>
    </section>
  );
};

export default ContactUs;
