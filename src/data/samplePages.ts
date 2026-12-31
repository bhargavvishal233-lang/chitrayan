export interface StorySpreadPage {
  pageNumber: number;
  hindiTitle: string;
  englishSubtitle?: string;
  hindiText: string;
  image: string;
  mobileImage?: string;
  vignetteImage?: string;
  alt: string;
  isDemoSample?: boolean;
}

/**
 * Publicly accessible sample pages (1–3) for Samudra Ke Us Paar (10 pages total).
 * Never contains locked pages 4–10.
 */
export const SAMUDRA_SAMPLE_PAGES: StorySpreadPage[] = [
  {
    pageNumber: 1,
    hindiTitle: 'सागर तट पर मौन',
    englishSubtitle: 'Silence by the southern shore',
    hindiText:
      'दक्षिण के विशाल सागर तट पर वानर दल ठिठक गया। सौ योजन का नीला समुद्र सामने था, और शांत हनुमान चट्टान पर बैठे क्षितिज को निहार रहे थे।',
    image: '/art/library-shoreline-hanuman.webp',
    mobileImage: '/art/library-shoreline-hanuman.webp',
    alt: 'Hanuman seated peacefully on coastal rocks gazing across blue ocean waves',
    isDemoSample: true,
  },
  {
    pageNumber: 2,
    hindiTitle: 'भूली हुई शक्ति',
    englishSubtitle: 'Forgotten strength',
    hindiText:
      'जामवंत ने पूछा, हनुमान, तुम्हें अपने बचपन की वह उड़ान याद है?',
    image: '/art/reader-jamvant-hanuman.webp',
    mobileImage: '/art/hero-jamvant-hanuman-mobile.webp',
    vignetteImage: '/art/reader-vignette-waves.webp',
    alt: 'Elder Jamvant gesturing gently while speaking to a listening Hanuman on coastal rocks',
    isDemoSample: true,
  },
  {
    pageNumber: 3,
    hindiTitle: 'सूर्य की ओर छलाँग',
    englishSubtitle: 'Leap toward the sun',
    hindiText: 'बाल हनुमान ने चमकते सूर्य को फल समझ लिया।',
    image: '/art/preview-bal-hanuman-sun.webp',
    mobileImage: '/art/reader-mobile-sun-hanuman.webp',
    alt: 'Young Hanuman flying joyfully into sunlit clouds reaching toward the radiant golden sun',
    isDemoSample: true,
  },
];
