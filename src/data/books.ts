export type CollectionId = 'Ramayana' | 'Mahabharata' | 'Krishna';

export type BookAvailability = 'available' | 'coming_soon';

export interface GalleryItem {
  id: string;
  src: string;
  alt: string;
  caption: string;
}

export interface BookItem {
  id?: string;
  slug: string;
  sku: string;
  title: string;
  hindiTitle?: string;
  series?: string;
  editionLabel?: string;
  part?: number;
  edition?: string;
  collection: CollectionId;
  language: 'Hindi';
  totalPages: number;
  samplePageCount: number;
  chaptersCount?: number;
  format: 'Illustrated PDF';
  checkoutFormatLabel: string;
  pricePaise: number | null;
  availability: BookAvailability;
  accessMode?: 'default' | 'free' | 'paid';
  hindiDescription?: string;
  credit?: string;
  synopsis: string;
  aboutParagraphs: string[];
  coverImage: string;
  coverPortraitImage: string;
  heroImage?: string;
  heroMobileImage?: string;
  wishlistImage: string;
  shorelineImage?: string;
  gallery: GalleryItem[];
  searchKeywords: string[];
}

export interface SceneItem {
  id: string;
  title: string;
  hindiCaption: string;
  englishCaption: string;
  image: string;
  alt: string;
}

export const HERO_SCENES: SceneItem[] = [
  {
    id: 'lanka',
    title: 'Lanka',
    hindiCaption: 'सागर के उस पार सोने की लंका',
    englishCaption: 'Golden citadels of Lanka rising above the southern cliffs.',
    image: '/art/scene-lanka.webp',
    alt: 'Watercolor sketch of the golden citadel of Lanka perched on coastal cliffs by blue sea waves',
  },
  {
    id: 'flight',
    title: 'Hanuman in flight',
    hindiCaption: 'पवनपुत्र की मेघों के पार महाछलाँग',
    englishCaption: 'Hanuman soaring across clouds toward the southern horizon.',
    image: '/art/scene-flight.webp',
    alt: 'Watercolor illustration of Hanuman flying forward across soft blue and cream clouds',
  },
  {
    id: 'sita',
    title: 'Sita',
    hindiCaption: 'अशोक वाटिका की छाया में माता सीता',
    englishCaption: 'Sita waiting serenely beneath the flowering Ashoka boughs.',
    image: '/art/scene-sita.webp',
    alt: 'Quiet portrait of Sita in a saffron veil beneath Ashoka tree branches',
  },
  {
    id: 'bridge',
    title: 'The bridge',
    hindiCaption: 'रामसेतु — सागर पर पहला पत्थर',
    englishCaption: 'Hanuman and the vanara army building the stone bridge across the sea toward golden Lanka.',
    image: '/art/scene-bridge.webp',
    alt: 'Hanuman holding a boulder while vanaras build the Ram Setu stone bridge across the sea toward golden Lanka at sunset',
  },
];

export const BOOKS_CATALOGUE: BookItem[] = [
  {
    slug: 'samudra-ke-us-paar',
    sku: 'CHIT-RAM-001',
    title: 'Samudra Ke Us Paar',
    hindiTitle: 'समुद्र के उस पार',
    series: 'रामायण',
    editionLabel: 'भाग 1',
    part: 1,
    edition: 'illustrated-27',
    collection: 'Ramayana',
    language: 'Hindi',
    totalPages: 27,
    samplePageCount: 3,
    chaptersCount: 5,
    format: 'Illustrated PDF',
    checkoutFormatLabel: 'Hindi · 27 Illustrated Pages · 5 Chapters',
    pricePaise: 4900,
    availability: 'available',
    hindiDescription:
      'जब जामवंत ने हनुमान को उनकी भूली हुई शक्ति का स्मरण कराया, तब आरम्भ हुई एक ऐसी यात्रा जिसने समुद्र की सीमाओं को भी छोटा कर दिया। स्वर्ण नगरी लंका से अशोक वाटिका तक, माता सीता के संदेश से रामसेतु के निर्माण तक, अनुभव कीजिए भक्ति, साहस और विश्वास की यह अद्भुत चित्रकथा।',
    credit: 'रामायण का रचनात्मक पुनर्कथन · एआई की सहायता से बने चित्र',
    synopsis: 'Jamvant reminds Hanuman of a strength he had forgotten.',
    aboutParagraphs: [
      'जब जामवंत ने हनुमान को उनकी भूली हुई शक्ति का स्मरण कराया, तब आरम्भ हुई एक ऐसी यात्रा जिसने समुद्र की सीमाओं को भी छोटा कर दिया। स्वर्ण नगरी लंका से अशोक वाटिका तक, माता सीता के संदेश से रामसेतु के निर्माण तक, अनुभव कीजिए भक्ति, साहस और विश्वास की यह अद्भुत चित्रकथा।',
      'Illustrated in a hand-drawn Indian watercolour sketchbook style across 27 story pages and 5 chapters. Enjoy pages 1–3 in the free preview before unlocking the complete digital edition for ₹49.',
      'रामायण का रचनात्मक पुनर्कथन · एआई की सहायता से बने चित्र — Once unlocked in your library, resume reading seamlessly across phone and desktop with saved page progress and bookmarks.',
    ],
    coverImage: '/art/book-cover-samudra-3d.webp',
    coverPortraitImage: '/art/cover-samudra-portrait.webp',
    heroImage: '/art/hero-jamvant-hanuman.webp',
    heroMobileImage: '/art/hero-jamvant-hanuman-mobile.webp',
    wishlistImage: '/art/wishlist-samudra.webp',
    shorelineImage: '/art/library-shoreline-hanuman.webp',
    gallery: [
      {
        id: 'hanuman-gaze',
        src: '/art/gallery-hanuman-portrait.webp',
        alt: 'Close-up sketch of crowned Hanuman listening respectfully to Jamvant',
        caption: 'Hanuman listens as the forgotten memory awakens.',
      },
      {
        id: 'jamvant-counsel',
        src: '/art/gallery-jamvant-portrait.webp',
        alt: 'Wise elder Jamvant with white beard and ochre robe gesturing calmly',
        caption: 'Elder Jamvant reminds the vanara hero of his childhood leap.',
      },
      {
        id: 'southern-shore',
        src: '/art/gallery-ocean-waves.webp',
        alt: 'Turquoise and ink ocean waves breaking against rocky coastal cliffs',
        caption: 'The restless southern sea stretching between Mahendragiri and Lanka.',
      },
    ],
    searchKeywords: [
      'samudra ke us paar',
      'समुद्र के उस पार',
      'hanuman',
      'हनुमान',
      'jamvant',
      'जामवंत',
      'ramayana',
      'रामायण',
      'lanka',
      'लंका',
      'sita',
      'सीता',
      'hindi',
    ],
  },
  {
    slug: 'arjuns-aim',
    sku: 'CHIT-MAH-001',
    title: 'Arjun’s Aim',
    collection: 'Mahabharata',
    language: 'Hindi',
    totalPages: 8,
    samplePageCount: 0,
    format: 'Illustrated PDF',
    checkoutFormatLabel: 'Hindi · Digital PDF',
    pricePaise: null,
    availability: 'coming_soon',
    synopsis: 'A forthcoming illustrated sketchbook edition from the Mahabharata.',
    aboutParagraphs: [
      'Proposed upcoming title in the Chitrayan Mahabharata collection. Save it to your wishlist to keep track as work progresses.',
    ],
    coverImage: '/art/cover-arjun-portrait.webp',
    coverPortraitImage: '/art/cover-arjun-portrait.webp',
    wishlistImage: '/art/library-arjun-chariot.webp',
    gallery: [
      {
        id: 'arjun-bow',
        src: '/art/cover-arjun-portrait.webp',
        alt: 'Sketch of Arjun drawing his bow beneath mountain clouds',
        caption: 'Arjun steadies his aim with quiet focus.',
      },
      {
        id: 'arjun-chariot',
        src: '/art/collection-mahabharata.webp',
        alt: 'Arjun and Krishna riding a wooden chariot across the battlefield',
        caption: 'Krishna guides the chariot into the open plain.',
      },
      {
        id: 'arjun-portrait',
        src: '/art/mobile-card-arjun.webp',
        alt: 'Portrait sketch of Arjun looking upward with quiver and bow',
        caption: 'Character study from the Mahabharata sketchbook.',
      },
    ],
    searchKeywords: [
      'arjun',
      "arjun's aim",
      'arjuns aim',
      'अर्जुन',
      'mahabharata',
      'महाभारत',
      'kurukshetra',
      'krishna',
      'bow',
    ],
  },
  {
    slug: 'little-krishna',
    sku: 'CHIT-KRI-001',
    title: 'Little Krishna',
    collection: 'Krishna',
    language: 'Hindi',
    totalPages: 8,
    samplePageCount: 0,
    format: 'Illustrated PDF',
    checkoutFormatLabel: 'Hindi · Digital PDF',
    pricePaise: null,
    availability: 'coming_soon',
    synopsis: 'A forthcoming illustrated sketchbook edition celebrating playful childhood tales of Krishna.',
    aboutParagraphs: [
      'Proposed upcoming title in the Chitrayan Krishna collection. Save it to your wishlist while the artwork is being prepared.',
    ],
    coverImage: '/art/cover-krishna-portrait.webp',
    coverPortraitImage: '/art/cover-krishna-portrait.webp',
    wishlistImage: '/art/wishlist-krishna-butter.webp',
    gallery: [
      {
        id: 'krishna-butter',
        src: '/art/cover-krishna-portrait.webp',
        alt: 'Young Krishna smiling beside an earthen butter pot and two calves',
        caption: 'Makhan-chor mischief under the courtyard kadamba leaves.',
      },
      {
        id: 'krishna-flute',
        src: '/art/collection-krishna.webp',
        alt: 'Krishna playing the bamboo flute beside a calf near the river',
        caption: 'Evening flute melodies along the Yamuna bank.',
      },
      {
        id: 'krishna-study',
        src: '/art/library-krishna-flute.webp',
        alt: 'Portrait of Krishna playing flute with peacock feather crown',
        caption: 'Watercolor study of young Krishna.',
      },
    ],
    searchKeywords: [
      'little krishna',
      'krishna',
      'कृष्ण',
      'बाल कृष्ण',
      'makhan',
      'flute',
      'vrindavan',
      'calf',
    ],
  },
  {
    slug: 'the-forest-exile',
    sku: 'CHIT-RAM-002',
    title: 'The Forest Exile',
    collection: 'Ramayana',
    language: 'Hindi',
    totalPages: 8,
    samplePageCount: 0,
    format: 'Illustrated PDF',
    checkoutFormatLabel: 'Hindi · Digital PDF',
    pricePaise: null,
    availability: 'coming_soon',
    synopsis: 'A forthcoming illustrated sketchbook chapter following Rama and Sita into the quiet forest.',
    aboutParagraphs: [
      'Proposed upcoming title in the Chitrayan Ramayana collection. Wishlist this story to keep it close for future release.',
    ],
    coverImage: '/art/cover-forest-exile-portrait.webp',
    coverPortraitImage: '/art/cover-forest-exile-portrait.webp',
    wishlistImage: '/art/collection-ramayana.webp',
    gallery: [
      {
        id: 'forest-walk',
        src: '/art/cover-forest-exile-portrait.webp',
        alt: 'Rama with bow and Sita walking calmly among tall forest trees',
        caption: 'Stepping into the dappled stillness of Dandakaranya.',
      },
      {
        id: 'rama-archery',
        src: '/art/collection-ramayana.webp',
        alt: 'Rama drawing his bow beneath sunlit forest branches',
        caption: 'Guardian of the hermitage groves.',
      },
      {
        id: 'rama-portrait',
        src: '/art/mobile-card-ram.webp',
        alt: 'Profile sketch of Rama wearing saffron garments and quiver',
        caption: 'Character study from the Ramayana sketchbook.',
      },
    ],
    searchKeywords: [
      'the forest exile',
      'forest exile',
      'ram',
      'rama',
      'राम',
      'सीता',
      'sita',
      'ramayana',
      'रामायण',
      'vanvas',
    ],
  },
];

export const FEATURED_BOOK = BOOKS_CATALOGUE[0];

export function getBookBySlug(slug: string | undefined): BookItem | undefined {
  if (!slug) return undefined;
  return BOOKS_CATALOGUE.find((book) => book.slug === slug);
}

/**
 * Combined Hindi/English and case-insensitive romanized search across catalogue titles,
 * Hindi titles, collection names, and curated keywords.
 */
export function filterCatalogueBooks(
  query: string,
  collection: 'All' | CollectionId,
  availableOnly = false,
  books: BookItem[] = BOOKS_CATALOGUE,
): BookItem[] {
  const normalizedQuery = query.trim().toLowerCase();
  return books.filter((book) => {
    if (availableOnly && book.availability !== 'available') {
      return false;
    }
    if (collection !== 'All' && book.collection !== collection) {
      return false;
    }
    if (!normalizedQuery) return true;

    const haystack = [
      book.title,
      book.hindiTitle ?? '',
      book.collection,
      book.synopsis,
      ...book.searchKeywords,
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(normalizedQuery);
  });
}
