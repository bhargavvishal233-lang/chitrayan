export interface BookSeedRecord {
  id: string;
  slug: string;
  sku: string;
  title: string;
  hindiTitle: string | null;
  collection: 'Ramayana' | 'Mahabharata' | 'Krishna';
  language: 'Hindi';
  totalPages: number;
  plannedExtendedPages: number;
  samplePageCount: number;
  format: 'Illustrated PDF';
  checkoutFormatLabel: string;
  pricePaise: number | null;
  currency: 'INR';
  availability: 'available' | 'coming_soon';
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
  hindiTitle: string;
  englishSubtitle: string | null;
  hindiText: string;
  imagePath: string;
  mobileImagePath: string | null;
  vignetteImagePath: string | null;
  altText: string;
}

export interface ProtectedPageSeed {
  pageId: string;
  pageNumber: number;
  hindiTitle: string;
  englishSubtitle: string | null;
  hindiText: string;
  assetFileName: string;
  pdfFileName: string | null;
  vignetteImagePath: string | null;
  altText: string;
}

export const BOOKS_SEED: BookSeedRecord[] = [
  {
    id: 'samudra-ke-us-paar',
    slug: 'samudra-ke-us-paar',
    sku: 'CHIT-RAM-001',
    title: 'Samudra Ke Us Paar',
    hindiTitle: 'समुद्र के उस पार',
    collection: 'Ramayana',
    language: 'Hindi',
    totalPages: 10,
    plannedExtendedPages: 27,
    samplePageCount: 3,
    format: 'Illustrated PDF',
    checkoutFormatLabel: 'Hindi · Digital PDF',
    pricePaise: 4900,
    currency: 'INR',
    availability: 'available',
    synopsis: 'Jamvant reminds Hanuman of a strength he had forgotten.',
    aboutParagraphs: [
      'Illustrated in a hand-drawn travel sketchbook style with sepia ink crosshatching and translucent watercolor washes.',
      'An original Hindi retelling currently spanning 10 illustrated pages (expanding to a 27-page collector edition as remaining illustrations are uploaded). Enjoy pages 1–3 in the free preview before unlocking the complete digital edition.',
      'Once unlocked in your library, resume reading seamlessly across phone and desktop with saved page progress and bookmarks.',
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

export const SAMUDRA_PREVIEW_PAGES_SEED: PreviewPageSeed[] = [
  {
    pageId: 'page-01',
    pageNumber: 1,
    hindiTitle: 'सागर तट पर मौन',
    englishSubtitle: 'Silence by the southern shore',
    hindiText:
      'दक्षिण के विशाल सागर तट पर वानर दल ठिठक गया। सौ योजन का नीला समुद्र सामने था, और शांत हनुमान चट्टान पर बैठे क्षितिज को निहार रहे थे।',
    imagePath: '/art/library-shoreline-hanuman.webp',
    mobileImagePath: '/art/library-shoreline-hanuman.webp',
    vignetteImagePath: null,
    altText: 'Hanuman seated peacefully on coastal rocks gazing across blue ocean waves',
  },
  {
    pageId: 'page-02',
    pageNumber: 2,
    hindiTitle: 'भूली हुई शक्ति',
    englishSubtitle: 'Forgotten strength',
    hindiText: 'जामवंत ने पूछा, हनुमान, तुम्हें अपने बचपन की वह उड़ान याद है?',
    imagePath: '/art/reader-jamvant-hanuman.webp',
    mobileImagePath: '/art/hero-jamvant-hanuman-mobile.webp',
    vignetteImagePath: '/art/reader-vignette-waves.webp',
    altText: 'Elder Jamvant gesturing gently while speaking to a listening Hanuman on coastal rocks',
  },
  {
    pageId: 'page-03',
    pageNumber: 3,
    hindiTitle: 'सूर्य की ओर छलाँग',
    englishSubtitle: 'Leap toward the sun',
    hindiText: 'बाल हनुमान ने चमकते सूर्य को फल समझ लिया।',
    imagePath: '/art/preview-bal-hanuman-sun.webp',
    mobileImagePath: '/art/reader-mobile-sun-hanuman.webp',
    vignetteImagePath: null,
    altText: 'Young Hanuman flying joyfully into sunlit clouds reaching toward the radiant golden sun',
  },
];

export const SAMUDRA_PROTECTED_PAGES_SEED: ProtectedPageSeed[] = [
  {
    pageId: 'page-04',
    pageNumber: 4,
    hindiTitle: 'जामवंत का प्रश्न',
    englishSubtitle: 'Jamvant’s question',
    hindiText:
      '“तब तुमने सूर्य की दूरी नापी थी क्या?” जामवंत ने पूछा। हनुमान हँस पड़े। “नहीं, वह तो मुझे पका हुआ फल लगा था!” जामवंत ने सागर की ओर देखा। “तो आज लहरें क्यों गिन रहे हो, पुत्र?”',
    assetFileName: 'page-04.webp',
    pdfFileName: 'samudra-ke-us-paar.pdf',
    vignetteImagePath: null,
    altText: 'Jamvant gently asks Hanuman a question by the sea',
  },
  {
    pageId: 'page-05',
    pageNumber: 5,
    hindiTitle: 'हथेली में एक वचन',
    englishSubtitle: 'A promise in his palm',
    hindiText:
      'हनुमान ने मुट्ठी खोली। श्रीराम की मुद्रिका पर ढलते सूर्य की किरण पड़ी। “माता सीता इसे देखते ही पहचान लेंगी,” उन्होंने धीरे से कहा। पहली बार उस शाम उनकी आँखें लहरों से उठकर दूसरे तट को खोजने लगीं।',
    assetFileName: 'page-05.webp',
    pdfFileName: 'samudra-ke-us-paar.pdf',
    vignetteImagePath: null,
    altText: 'Hanuman studies Rama’s ring in his open palm',
  },
  {
    pageId: 'page-06',
    pageNumber: 6,
    hindiTitle: 'आशीर्वाद',
    englishSubtitle: 'Elder’s blessing',
    hindiText:
      '“मेरे लौटने तक आप यहीं रहेंगे न?” हनुमान ने सिर झुकाया। जामवंत ने स्नेह से उनके मस्तक पर हाथ रखा। “यहीं रहूँगा। और तुम्हारे लौटते ही सबसे पहले मैं पूछूँगा कि माता कैसी हैं।”',
    assetFileName: 'page-06.webp',
    pdfFileName: 'samudra-ke-us-paar.pdf',
    vignetteImagePath: null,
    altText: 'Jamvant places a paw on Hanuman’s bowed head',
  },
  {
    pageId: 'page-07',
    pageNumber: 7,
    hindiTitle: 'अब बारी मेरी है',
    englishSubtitle: 'Now it is my turn',
    hindiText:
      'हवा का एक झोंका आया। हनुमान उठ खड़े हुए। पीछे से अंगद ने पुकारा, “कितनी दूर है लंका?” हनुमान मुस्कराए। “लौटकर बताऊँगा!” फिर पर्वत पर उनका स्वर गूँजा, “जय श्रीराम!”',
    assetFileName: 'page-07.webp',
    pdfFileName: 'samudra-ke-us-paar.pdf',
    vignetteImagePath: null,
    altText: 'Hanuman stands tall above the golden path across the water',
  },
  {
    pageId: 'page-08',
    pageNumber: 8,
    hindiTitle: 'मेघों के ऊपर उड़ान',
    englishSubtitle: 'Flight above the clouds',
    hindiText:
      'जामवंत के वचनों से स्मृति जाग उठी। पवनपुत्र ने महेंद्रगिरि से छलाँग लगाई और लहराते लाल दुपट्टे संग नीले सागर को पार करने लगे।',
    assetFileName: 'page-08.webp',
    pdfFileName: 'samudra-ke-us-paar.pdf',
    vignetteImagePath: '/art/scene-flight.webp',
    altText: 'Hanuman leaping across surging ocean waves toward the distant golden towers of Lanka',
  },
  {
    pageId: 'page-09',
    pageNumber: 9,
    hindiTitle: 'अशोक वाटिका में आशा',
    englishSubtitle: 'Hope in Ashoka Vatika',
    hindiText:
      'लंका के उपवन में अशोक वृक्ष की छाँव तले माता सीता को देखकर हनुमान ने राम की मुद्रिका का संदेश अत्यंत विनम्रता से पहुँचाया।',
    assetFileName: 'page-09.webp',
    pdfFileName: 'samudra-ke-us-paar.pdf',
    vignetteImagePath: '/art/scene-lanka.webp',
    altText: 'Sita seated quietly beneath the flowering Ashoka tree branches',
  },
  {
    pageId: 'page-10',
    pageNumber: 10,
    hindiTitle: 'सागर के उस पार सेतु',
    englishSubtitle: 'The bridge across the sea',
    hindiText:
      'लौटते ही हनुमान ने जामवंत के हाथ थाम लिए। “माता सकुशल हैं। वे श्रीराम की राह देख रही हैं।” कुछ दिन बाद उसी तट पर नल के मार्गदर्शन में वानर सेना ने सेतु बनाना शुरू किया। अब सब साथ चलेंगे।',
    assetFileName: 'page-10.webp',
    pdfFileName: 'samudra-ke-us-paar.pdf',
    vignetteImagePath: '/art/horizon-river-palace.webp',
    altText: 'Vanara builders carrying boulders to build the sea bridge toward golden Lanka',
  },
];
