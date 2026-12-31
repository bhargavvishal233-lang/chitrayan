import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { STORE_CONFIG } from '../config/demo';
import { SiteHeader } from '../components/SiteHeader';
import { PaperSurface } from '../components/PaperSurface';
import { Accordion } from '../components/Accordion';
import { InkButton } from '../components/InkButton';
import { Footer } from '../components/Footer';
import { SaffronSwash } from '../components/SketchIcons';
import { usePageMeta } from '../utils/usePageMeta';
import './PolicySupportPages.css';

export const HelpPage: React.FC = () => {
  usePageMeta({
    title: 'Help — Chitrayan · चित्रायन',
    description: 'Frequently asked questions about Chitrayan previews, orders, and reading.',
  });

  const faqs = [
    {
      id: 'preview',
      title: 'How do free previews work?',
      content: (
        <p>
          Every available story offers public sample pages (pages 1–3 for{' '}
          <em>Samudra Ke Us Paar</em>) without requiring sign-in.
        </p>
      ),
    },
    {
      id: 'reading',
      title: 'Where do unlocked books live?',
      content: (
        <p>
          Once unlocked, stories appear in <Link to="/my-books">My Books</Link> and
          preserve your reading page and bookmarks locally in this demo.
        </p>
      ),
    },
    {
      id: 'pending',
      title: 'What if an order stays pending?',
      content: (
        <p>
          Open <Link to="/orders">Orders</Link> and select <strong>Check status</strong>{' '}
          rather than placing a duplicate order.
        </p>
      ),
    },
    {
      id: 'support',
      title: 'How do I contact support?',
      content: (
        <p>
          Visit the <Link to="/contact">Contact page</Link> and share your order
          reference ID only—never share card, UPI PIN, or OTP details.
        </p>
      ),
    },
  ];

  return (
    <div className="policy-page">
      <SiteHeader />
      <main id="main-content" className="app-main app-main--with-mobile-nav container-sketch policy-wrap">
        <PaperSurface variant="raised" showCorners className="policy-card">
          <h1 className="policy-card__title">Help</h1>
          <div className="policy-card__swash" aria-hidden="true">
            <SaffronSwash variant="short" />
          </div>
          <p className="policy-card__lead">
            Answers for reading, previews, demo checkout, and locating your unlocked eBooks.
          </p>
          <Accordion items={faqs} defaultOpenId="preview" />
          <div className="policy-card__actions">
            <InkButton to="/orders" variant="outline">
              View Orders
            </InkButton>
            <InkButton to="/contact" variant="primary">
              Contact support
            </InkButton>
          </div>
        </PaperSurface>
      </main>
      <Footer />
    </div>
  );
};

export const ContactPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const orderId = searchParams.get('orderId') ?? '';

  usePageMeta({
    title: 'Contact support — Chitrayan · चित्रायन',
    description: 'Configurable support contact instructions for Chitrayan.',
  });

  const mailtoSubject = encodeURIComponent(
    orderId ? `Chitrayan support · Order ${orderId}` : 'Chitrayan storefront support',
  );
  const mailtoBody = encodeURIComponent(
    orderId
      ? `Order reference: ${orderId}\n(Do not include card, PIN, or OTP details.)\n\nDescribe your question:\n`
      : '(Do not include card, PIN, or OTP details.)\n\nDescribe your question:\n',
  );

  return (
    <div className="policy-page">
      <SiteHeader />
      <main id="main-content" className="app-main app-main--with-mobile-nav container-sketch policy-wrap">
        <PaperSurface variant="raised" showCorners className="policy-card">
          <h1 className="policy-card__title">Contact support</h1>
          <div className="policy-card__swash" aria-hidden="true">
            <SaffronSwash variant="short" />
          </div>

          <div className="policy-draft-note" role="note">
            <strong>Demo phase notice:</strong> Live support ticket submission is disabled
            in this frontend prototype so no fake submission confirmation is shown.
          </div>

          <p>
            Configured support email:{' '}
            <a href={`mailto:${STORE_CONFIG.supportEmail}?subject=${mailtoSubject}&body=${mailtoBody}`}>
              {STORE_CONFIG.supportEmail}
            </a>
          </p>

          {orderId && (
            <p className="policy-order-ref">
              Attached reference ID: <strong>{orderId}</strong>
            </p>
          )}

          <p className="policy-card__muted">
            When emailing support about a purchase, include only your Chitrayan order
            reference ID. Never send payment card numbers, CVV, UPI PINs, or OTPs.
          </p>

          <div className="policy-card__actions">
            <a
              href={`mailto:${STORE_CONFIG.supportEmail}?subject=${mailtoSubject}&body=${mailtoBody}`}
              className="ink-btn ink-btn--primary ink-btn--md"
            >
              Compose support email
            </a>
            <InkButton to="/orders" variant="outline">
              Back to Orders
            </InkButton>
          </div>
        </PaperSurface>
      </main>
      <Footer />
    </div>
  );
};

interface PolicyDocumentProps {
  title: string;
  sections: Array<{ heading: string; body: string }>;
}

const PolicyDocumentPage: React.FC<PolicyDocumentProps> = ({ title, sections }) => {
  usePageMeta({
    title: `${title} (Draft) — Chitrayan · चित्रायन`,
    description: `Draft ${title.toLowerCase()} document for Chitrayan review.`,
  });

  return (
    <div className="policy-page">
      <SiteHeader />
      <main id="main-content" className="app-main app-main--with-mobile-nav container-sketch policy-wrap">
        <PaperSurface variant="raised" showCorners className="policy-card">
          <span className="policy-draft-badge">Draft policy for review only</span>
          <h1 className="policy-card__title">{title}</h1>
          <div className="policy-card__swash" aria-hidden="true">
            <SaffronSwash variant="short" />
          </div>

          <div className="policy-sections">
            {sections.map((sec) => (
              <section key={sec.heading}>
                <h2>{sec.heading}</h2>
                <p>{sec.body}</p>
              </section>
            ))}
          </div>

          <div className="policy-card__actions">
            <InkButton to="/explore" variant="outline">
              Explore books
            </InkButton>
            <InkButton to="/contact" variant="ghost">
              Contact support
            </InkButton>
          </div>
        </PaperSurface>
      </main>
      <Footer />
    </div>
  );
};

export const PrivacyPage: React.FC = () => (
  <PolicyDocumentPage
    title="Privacy Policy"
    sections={[
      {
        heading: '1. Local demo storage',
        body: 'In this frontend review build, your demo wishlist, reading progress, page bookmarks, and simulated orders are stored only in your browser localStorage. No analytics trackers or external identity services are active.',
      },
      {
        heading: '2. Production review placeholder',
        body: 'Before public launch (Stage 6), this draft policy will be updated with final merchant contact details, authenticated account retention rules, and Razorpay payment metadata disclosures.',
      },
    ]}
  />
);

export const TermsPage: React.FC = () => (
  <PolicyDocumentPage
    title="Terms of Use"
    sections={[
      {
        heading: '1. Personal reading license',
        body: 'Chitrayan illustrated storybooks and sketchbook artwork are intended for personal, non-commercial reading. Redistribution or re-uploading of protected chapters is not permitted.',
      },
      {
        heading: '2. Draft status',
        body: 'These terms are provided as a structured draft for legal and merchant review prior to Stage 6 production launch.',
      },
    ]}
  />
);

export const RefundsPage: React.FC = () => (
  <PolicyDocumentPage
    title="Refund Policy"
    sections={[
      {
        heading: '1. Digital deliveries',
        body: 'Because digital storybooks unlock immediately upon payment confirmation, completed orders are generally non-refundable except in cases of verified duplicate charges or unresolved technical delivery failures.',
      },
      {
        heading: '2. Pending or failed payments',
        body: 'Pending or failed payment attempts do not grant access and will not be billed twice. Draft terms are pending final merchant approval.',
      },
    ]}
  />
);
