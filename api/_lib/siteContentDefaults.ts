export interface FaqItemConfig {
  id: string;
  question: string;
  answer: string;
}

export interface CollectionDisplayConfig {
  id: 'Ramayana' | 'Mahabharata' | 'Krishna';
  title: string;
  description: string;
  image: string;
}

export interface SiteContentConfig {
  featuredBookSlug: string;
  heroEyebrowOverride: string | null;
  heroSubtitleOverride: string | null;
  announcementEnabled: boolean;
  announcementText: string;
  announcementLink: string | null;
  collections: CollectionDisplayConfig[];
  recommendedBookSlugs: string[];
  featuredIllustrations: Array<{ id: string; title: string; image: string; caption: string }>;
  faqs: FaqItemConfig[];
  supportEmail: string;
  aboutHeading: string;
  aboutBody: string;
  socialLinks: {
    instagram: string;
    youtube: string;
    x: string;
  };
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_SITE_CONTENT: SiteContentConfig = {
  featuredBookSlug: 'samudra-ke-us-paar',
  heroEyebrowOverride: null,
  heroSubtitleOverride: null,
  announcementEnabled: false,
  announcementText: '',
  announcementLink: null,
  collections: [
    {
      id: 'Ramayana',
      title: 'Ramayana',
      description: 'Courage, devotion, and ancient voyages across the southern sea.',
      image: '/art/collection-ramayana.webp',
    },
    {
      id: 'Mahabharata',
      title: 'Mahabharata',
      description: 'Timeless focus, duty, and luminous sketchbook tales.',
      image: '/art/collection-mahabharata.webp',
    },
    {
      id: 'Krishna',
      title: 'Krishna',
      description: 'Playful childhood wonder along the banks of Yamuna.',
      image: '/art/collection-krishna.webp',
    },
  ],
  recommendedBookSlugs: ['samudra-ke-us-paar', 'arjuns-aim', 'little-krishna', 'the-forest-exile'],
  featuredIllustrations: [
    {
      id: 'lanka',
      title: 'Lanka',
      image: '/art/scene-lanka.webp',
      caption: 'Golden citadels of Lanka rising above the southern cliffs.',
    },
    {
      id: 'flight',
      title: 'Hanuman in flight',
      image: '/art/scene-flight.webp',
      caption: 'Hanuman soaring across clouds toward the southern horizon.',
    },
    {
      id: 'sita',
      title: 'Sita',
      image: '/art/scene-sita.webp',
      caption: 'Sita waiting serenely beneath the flowering Ashoka boughs.',
    },
    {
      id: 'bridge',
      title: 'The bridge',
      image: '/art/scene-bridge.webp',
      caption: 'Hanuman and the vanara army building the stone bridge across the sea toward golden Lanka.',
    },
  ],
  faqs: [
    {
      id: 'preview',
      question: 'How do free previews work?',
      answer:
        'Every available story offers public sample pages (pages 1–3 for Samudra Ke Us Paar) without requiring sign-in.',
    },
    {
      id: 'reading',
      question: 'Where do unlocked books live?',
      answer:
        'Once payment is verified, stories unlock permanently under your signed-in account in My Books with per-account reading progress and bookmarks stored securely in Cloud Firestore.',
    },
    {
      id: 'pending',
      question: 'What if an order stays pending?',
      answer:
        'Open Orders and select Check status rather than placing a duplicate order.',
    },
    {
      id: 'support',
      question: 'How do I contact support?',
      answer:
        'Visit the Contact page and share your order reference ID only—never share card, UPI PIN, or OTP details.',
    },
  ],
  supportEmail: 'support@chitrayan.example',
  aboutHeading: 'Hand-illustrated mythic storybooks in an ancient sketchbook tradition',
  aboutBody:
    'Chitrayan brings timeless Indian epics into intimate illustrated Hindi digital editions crafted with sepia ink crosshatching and warm watercolor washes.',
  socialLinks: {
    instagram: '',
    youtube: '',
    x: '',
  },
};
