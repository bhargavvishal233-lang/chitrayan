import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { STORE_CONFIG } from '../config/appConfig';
import { useStore } from '../state/storeContext';
import { SiteHeader } from '../components/SiteHeader';
import { PaperSurface } from '../components/PaperSurface';
import { Accordion } from '../components/Accordion';
import { InkButton } from '../components/InkButton';
import { Footer } from '../components/Footer';
import { SaffronSwash } from '../components/SketchIcons';
import { usePageMeta } from '../utils/usePageMeta';
import './PolicySupportPages.css';

export const HelpPage: React.FC = () => {
  const { siteContent } = useStore();
  usePageMeta({
    title: 'Help — Chitrayan · चित्रायन',
    description: 'Frequently asked questions about Chitrayan previews, orders, and reading.',
  });

  const defaultFaqs: Array<{ id: string; title: string; content: React.ReactNode }> = [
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
          Once payment is verified, stories unlock permanently under your signed-in account
          in <Link to="/my-books">My Books</Link> with per-account reading progress and
          bookmarks stored securely in Cloud Firestore.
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

  const faqs =
    siteContent.faqs.length > 0
      ? siteContent.faqs.map((item) => {
          const richDefault = defaultFaqs.find((d) => d.id === item.id);
          return {
            id: item.id,
            title: item.question,
            content:
              richDefault && item.answer.trim().length === 0
                ? richDefault.content
                : <p>{item.answer}</p>,
          };
        })
      : defaultFaqs;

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
            Answers for previews, Razorpay checkout verification, and locating your unlocked eBooks.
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
  const { siteContent } = useStore();
  const orderId = searchParams.get('orderId') ?? '';
  const supportEmail = siteContent.supportEmail?.trim() || STORE_CONFIG.supportEmail;

  usePageMeta({
    title: 'Contact support — Chitrayan · चित्रायन',
    description: 'Support contact instructions for Chitrayan.',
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

          <p>
            Configured support email:{' '}
            <a href={`mailto:${supportEmail}?subject=${mailtoSubject}&body=${mailtoBody}`}>
              {supportEmail}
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

          {siteContent.aboutBody?.trim() && (
            <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid rgba(50,27,16,0.12)' }}>
              <h2 style={{ fontSize: '1.1rem', margin: '0 0 6px' }}>
                {siteContent.aboutHeading || 'About Chitrayan'}
              </h2>
              <p className="policy-card__muted" style={{ margin: 0 }}>
                {siteContent.aboutBody}
              </p>
            </div>
          )}

          <div className="policy-card__actions">
            <a
              href={`mailto:${supportEmail}?subject=${mailtoSubject}&body=${mailtoBody}`}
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
    title: `${title} — Chitrayan · चित्रायन`,
    description: `${title} document for Chitrayan.`,
  });

  return (
    <div className="policy-page">
      <SiteHeader />
      <main id="main-content" className="app-main app-main--with-mobile-nav container-sketch policy-wrap">
        <PaperSurface variant="raised" showCorners className="policy-card">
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
        heading: '1. Account-isolated storage',
        body: 'Your Chitrayan profile, orders, active entitlements, wishlist, reading progress, and bookmarks are stored under your unique Firebase UID in Cloud Firestore protected by deny-by-default Security Rules. No reading data is shared across different accounts on the same device.',
      },
      {
        heading: '2. Authentication, payments, and deletion',
        body: 'Sign-in uses Google Sign-In or email/password via Firebase Authentication. Card, UPI, and netbanking details are processed strictly by Razorpay. You can permanently delete your Chitrayan account from the Account view.',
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
        body: 'Chitrayan illustrated storybooks and sketchbook artwork are intended for personal, non-commercial reading by the purchasing account holder. Redistribution or re-uploading of protected pages or files is not permitted.',
      },
      {
        heading: '2. Account security',
        body: 'Access to paid chapters beyond the public preview requires an authenticated session holding a verified active entitlement.',
      },
    ]}
  />
);

export const RefundsPage: React.FC = () => (
  <PolicyDocumentPage
    title="Refund Policy"
    sections={[
      {
        heading: '1. Digital deliveries and entitlement revocation',
        body: 'Digital eBooks unlock automatically once payment is confirmed via signature and gateway capture verification. If a refund or chargeback dispute is processed, the corresponding order status is updated and reading access is revoked automatically.',
      },
      {
        heading: '2. Pending or failed payments',
        body: 'Pending, failed, or cancelled checkout attempts do not grant access and duplicate pending orders are prevented automatically.',
      },
    ]}
  />
);
