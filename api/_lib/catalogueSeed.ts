import {
  buildFirestoreBook27Patch,
  loadValidatedSamudra27Bundle,
  SAMUDRA_CANONICAL_CHAPTERS,
  type CanonicalChapterMeta,
  type StoryTextBlock,
} from './samudra27Edition.js';

export interface BookSeedRecord {
  id: string;
  slug: string;
  sku: string;
  title: string;
  englishTitle?: string;
  hindiTitle: string | null;
  series?: string;
  editionLabel?: string;
  part?: number;
  edition?: string;
  collection: 'Ramayana' | 'Mahabharata' | 'Krishna';
  language: 'Hindi';
  languageCode?: 'hi';
  totalPages: number;
  plannedExtendedPages: number;
  samplePageCount: number;
  chaptersCount?: number;
  format: 'Illustrated PDF';
  checkoutFormatLabel: string;
  pricePaise: number | null;
  currency: 'INR';
  availability: 'available' | 'coming_soon';
  credit?: string;
  hindiDescription?: string;
  synopsis: string;
  aboutParagraphs: string[];
  coverImage: string;
  coverPortraitImage: string;
  heroImage: string | null;
  heroMobileImage: string | null;
  wishlistImage: string;
  shorelineImage: string | null;
  gallery: Array<{ id: string; src: string; alt: string; caption: string }>;
  searchKeywords: string[];
  published: boolean;
}

export interface PreviewPageSeed {
  pageId: string;
  pageNumber: number;
  chapterId?: string;
  chapterTitle?: string;
  sectionLabel?: string;
  hindiTitle: string;
  englishSubtitle: string | null;
  blocks?: StoryTextBlock[];
  hindiText: string;
  imagePath: string;
  mobileImagePath: string | null;
  vignetteImagePath: string | null;
  altText: string;
}

export interface ProtectedPageSeed {
  pageId: string;
  pageNumber: number;
  chapterId?: string;
  chapterTitle?: string;
  sectionLabel?: string;
  hindiTitle: string;
  englishSubtitle: string | null;
  blocks?: StoryTextBlock[];
  hindiText: string;
  assetFileName: string;
  pdfFileName: string | null;
  vignetteImagePath: string | null;
  altText: string;
}

const samudraBundle = loadValidatedSamudra27Bundle();
const samudraBookBase = buildFirestoreBook27Patch(samudraBundle.manifest, new Date().toISOString());

export const BOOKS_SEED: BookSeedRecord[] = [
  {
    ...samudraBookBase,
    collection: 'Ramayana',
    language: 'Hindi',
    format: 'Illustrated PDF',
    currency: 'INR',
    availability: 'available',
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
    published: true,
  },
  {
    id: 'arjuns-aim',
    slug: 'arjuns-aim',
    sku: 'CHIT-MAH-001',
    title: 'Arjun’s Aim',
    hindiTitle: null,
    collection: 'Mahabharata',
    language: 'Hindi',
    totalPages: 8,
    plannedExtendedPages: 8,
    samplePageCount: 0,
    format: 'Illustrated PDF',
    checkoutFormatLabel: 'Hindi · Digital PDF',
    pricePaise: null,
    currency: 'INR',
    availability: 'coming_soon',
    synopsis: 'A forthcoming illustrated sketchbook edition from the Mahabharata.',
    aboutParagraphs: [
      'Proposed upcoming title in the Chitrayan Mahabharata collection. Save it to your wishlist to keep track as work progresses.',
    ],
    coverImage: '/art/cover-arjun-portrait.webp',
    coverPortraitImage: '/art/cover-arjun-portrait.webp',
    heroImage: null,
    heroMobileImage: null,
    wishlistImage: '/art/library-arjun-chariot.webp',
    shorelineImage: null,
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
    published: true,
  },
  {
    id: 'little-krishna',
    slug: 'little-krishna',
    sku: 'CHIT-KRI-001',
    title: 'Little Krishna',
    hindiTitle: null,
    collection: 'Krishna',
    language: 'Hindi',
    totalPages: 8,
    plannedExtendedPages: 8,
    samplePageCount: 0,
    format: 'Illustrated PDF',
    checkoutFormatLabel: 'Hindi · Digital PDF',
    pricePaise: null,
    currency: 'INR',
    availability: 'coming_soon',
    synopsis: 'A forthcoming illustrated sketchbook edition celebrating playful childhood tales of Krishna.',
    aboutParagraphs: [
      'Proposed upcoming title in the Chitrayan Krishna collection. Save it to your wishlist while the artwork is being prepared.',
    ],
    coverImage: '/art/cover-krishna-portrait.webp',
    coverPortraitImage: '/art/cover-krishna-portrait.webp',
    heroImage: null,
    heroMobileImage: null,
    wishlistImage: '/art/wishlist-krishna-butter.webp',
    shorelineImage: null,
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
    published: true,
  },
  {
    id: 'the-forest-exile',
    slug: 'the-forest-exile',
    sku: 'CHIT-RAM-002',
    title: 'The Forest Exile',
    hindiTitle: null,
    collection: 'Ramayana',
    language: 'Hindi',
    totalPages: 8,
    plannedExtendedPages: 8,
    samplePageCount: 0,
    format: 'Illustrated PDF',
    checkoutFormatLabel: 'Hindi · Digital PDF',
    pricePaise: null,
    currency: 'INR',
    availability: 'coming_soon',
    synopsis: 'A forthcoming illustrated sketchbook chapter following Rama and Sita into the quiet forest.',
    aboutParagraphs: [
      'Proposed upcoming title in the Chitrayan Ramayana collection. Wishlist this story to keep it close for future release.',
    ],
    coverImage: '/art/cover-forest-exile-portrait.webp',
    coverPortraitImage: '/art/cover-forest-exile-portrait.webp',
    heroImage: null,
    heroMobileImage: null,
    wishlistImage: '/art/collection-ramayana.webp',
    shorelineImage: null,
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
    published: true,
  },
];

export const SAMUDRA_CHAPTERS_SEED: CanonicalChapterMeta[] = SAMUDRA_CANONICAL_CHAPTERS;

export const SAMUDRA_PREVIEW_PAGES_SEED: PreviewPageSeed[] = samudraBundle.previewPages.map((p) => ({
  pageId: p.pageId,
  pageNumber: p.pageNumber,
  chapterId: p.chapterId,
  chapterTitle: p.chapterTitle,
  sectionLabel: p.sectionLabel,
  hindiTitle: p.hindiTitle,
  englishSubtitle: p.englishSubtitle,
  blocks: p.blocks,
  hindiText: p.hindiText,
  imagePath: p.imagePath || '/art/library-shoreline-hanuman.webp',
  mobileImagePath: p.mobileImagePath,
  vignetteImagePath: p.vignetteImagePath,
  altText: p.altText,
}));

export const SAMUDRA_PROTECTED_PAGES_SEED: ProtectedPageSeed[] = samudraBundle.protectedPages.map((p) => ({
  pageId: p.pageId,
  pageNumber: p.pageNumber,
  chapterId: p.chapterId,
  chapterTitle: p.chapterTitle,
  sectionLabel: p.sectionLabel,
  hindiTitle: p.hindiTitle,
  englishSubtitle: p.englishSubtitle,
  blocks: p.blocks,
  hindiText: p.hindiText,
  assetFileName: p.assetFileName || `${p.pageId}.webp`,
  pdfFileName: p.pdfFileName,
  vignetteImagePath: p.vignetteImagePath,
  altText: p.altText,
}));
