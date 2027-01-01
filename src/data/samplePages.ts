export interface StoryBlock {
  text: string;
  speaker?: string;
}

export interface StorySpreadPage {
  pageNumber: number;
  chapterId?: string;
  chapterTitle?: string;
  sectionLabel?: string;
  hindiTitle: string;
  englishSubtitle?: string;
  blocks?: StoryBlock[];
  hindiText: string;
  image: string;
  mobileImage?: string;
  vignetteImage?: string;
  alt: string;
}

export interface ChapterDefinition {
  chapterId: string;
  order: number;
  title: string;
  hindiTitle: string;
  startPage: number;
  endPage: number;
  thumbnailPath: string;
}

/**
 * 5 canonical internal chapters of Bhag 1 — Samudra Ke Us Paar (27 pages total).
 * Metadata only; protected text & illustrations for pages 4–27 remain exclusively on the server.
 */
export const SAMUDRA_CHAPTERS: ChapterDefinition[] = [
  {
    chapterId: 'ch-1',
    order: 1,
    title: 'Chapter 1 — शक्ति का स्मरण',
    hindiTitle: 'शक्ति का स्मरण',
    startPage: 1,
    endPage: 8,
    thumbnailPath: '/art/library-shoreline-hanuman.webp',
  },
  {
    chapterId: 'ch-2',
    order: 2,
    title: 'Chapter 2 — स्वर्ण नगरी लंका',
    hindiTitle: 'स्वर्ण नगरी लंका',
    startPage: 9,
    endPage: 12,
    thumbnailPath: '/art/scene-lanka.webp',
  },
  {
    chapterId: 'ch-3',
    order: 3,
    title: 'Chapter 3 — अशोक वाटिका',
    hindiTitle: 'अशोक वाटिका',
    startPage: 13,
    endPage: 20,
    thumbnailPath: '/art/scene-sita.webp',
  },
  {
    chapterId: 'ch-4',
    order: 4,
    title: 'Chapter 4 — रामदूत का पराक्रम',
    hindiTitle: 'रामदूत का पराक्रम',
    startPage: 21,
    endPage: 25,
    thumbnailPath: '/art/scene-flight.webp',
  },
  {
    chapterId: 'ch-5',
    order: 5,
    title: 'Chapter 5 — श्रीराम का संदेश और सेतु',
    hindiTitle: 'श्रीराम का संदेश और सेतु',
    startPage: 26,
    endPage: 27,
    thumbnailPath: '/art/horizon-landscape.webp',
  },
];

/**
 * Publicly accessible free sample pages (1–3) for Samudra Ke Us Paar (27 pages total).
 * Protected pages (4–27) never appear in client bundles and require verified backend access.
 */
export const SAMUDRA_SAMPLE_PAGES: StorySpreadPage[] = [
  {
    pageNumber: 1,
    chapterId: 'ch-1',
    chapterTitle: 'Chapter 1 — शक्ति का स्मरण',
    sectionLabel: 'सागर तट',
    hindiTitle: 'सागर तट पर मौन',
    blocks: [
      {
        text: 'दक्षिण के विशाल सागर तट पर वानर दल ठिठक गया। सौ योजन का नीला समुद्र सामने था, और शांत हनुमान चट्टान पर बैठे क्षितिज को निहार रहे थे।',
      },
      {
        text: 'सम्पाति ने बताया था कि रावण माता सीता को लंका ले गया है। इतने दिनों की खोज के बाद आज पहली बार सबको पता था कि जाना कहाँ है। फिर भी किसी के पाँव नहीं उठ रहे थे।',
      },
      {
        text: 'एक-एक कर सबने बताया कि वे कितनी दूर छलाँग लगा सकते हैं। किसी ने तीस योजन कहे, किसी ने पचास। सबसे अन्त में युवराज अंगद बोले।',
      },
      {
        text: 'उस पार तो मैं पहुँच जाऊँगा। पर लौटने की बात पूछो तो पक्का नहीं कह सकता।',
        speaker: 'अंगद',
      },
      {
        text: 'लहर पीछे हटी तो रेत पर खिंची सारी लकीरें मिट गईं। जामवंत ने चारों ओर देखा। एक स्वर अभी तक सुनाई नहीं दिया था।',
      },
    ],
    hindiText:
      'दक्षिण के विशाल सागर तट पर वानर दल ठिठक गया। सौ योजन का नीला समुद्र सामने था, और शांत हनुमान चट्टान पर बैठे क्षितिज को निहार रहे थे।\n\nसम्पाति ने बताया था कि रावण माता सीता को लंका ले गया है। इतने दिनों की खोज के बाद आज पहली बार सबको पता था कि जाना कहाँ है। फिर भी किसी के पाँव नहीं उठ रहे थे।\n\nएक-एक कर सबने बताया कि वे कितनी दूर छलाँग लगा सकते हैं। किसी ने तीस योजन कहे, किसी ने पचास। सबसे अन्त में युवराज अंगद बोले।\n\nअंगद — “उस पार तो मैं पहुँच जाऊँगा। पर लौटने की बात पूछो तो पक्का नहीं कह सकता।”\n\nलहर पीछे हटी तो रेत पर खिंची सारी लकीरें मिट गईं। जामवंत ने चारों ओर देखा। एक स्वर अभी तक सुनाई नहीं दिया था।',
    image: '/art/library-shoreline-hanuman.webp',
    mobileImage: '/art/library-shoreline-hanuman.webp',
    alt: 'Hanuman seated peacefully on coastal rocks gazing across blue ocean waves',
  },
  {
    pageNumber: 2,
    chapterId: 'ch-1',
    chapterTitle: 'Chapter 1 — शक्ति का स्मरण',
    sectionLabel: 'सागर तट',
    hindiTitle: 'भूली हुई शक्ति',
    blocks: [
      {
        text: 'वृद्ध जामवंत धीरे-धीरे चट्टान तक आए। हनुमान उनके लिए सरक गए। कुछ देर दोनों वहीं बैठे रहे। नीचे दो लहरें आपस में टकराईं और नमकीन बूँदें उनके चेहरों तक आ पहुँचीं।',
      },
      {
        text: 'सब अपनी सामर्थ्य बता चुके हैं। आप मुझसे क्यों नहीं पूछते कि मैं कितनी दूर जा सकता हूँ?',
        speaker: 'हनुमान',
      },
      {
        text: 'क्योंकि तुम भी कोई छोटी-सी संख्या बता दोगे। और मुझे तुमसे कुछ और पूछना है।',
        speaker: 'जामवंत',
      },
      {
        text: 'हनुमान ने मुड़कर उनकी ओर देखा। जामवंत की आँखों के कोनों में हँसी की महीन लकीरें उभर आई थीं।',
      },
      {
        text: 'हनुमान, तुम्हें अपने बचपन की वह उड़ान याद है?',
        speaker: 'जामवंत',
      },
    ],
    hindiText:
      'वृद्ध जामवंत धीरे-धीरे चट्टान तक आए। हनुमान उनके लिए सरक गए। कुछ देर दोनों वहीं बैठे रहे। नीचे दो लहरें आपस में टकराईं और नमकीन बूँदें उनके चेहरों तक आ पहुँचीं।\n\nहनुमान — “सब अपनी सामर्थ्य बता चुके हैं। आप मुझसे क्यों नहीं पूछते कि मैं कितनी दूर जा सकता हूँ?”\n\nजामवंत — “क्योंकि तुम भी कोई छोटी-सी संख्या बता दोगे। और मुझे तुमसे कुछ और पूछना है।”\n\nहनुमान ने मुड़कर उनकी ओर देखा। जामवंत की आँखों के कोनों में हँसी की महीन लकीरें उभर आई थीं।\n\nजामवंत — “हनुमान, तुम्हें अपने बचपन की वह उड़ान याद है?”',
    image: '/art/reader-jamvant-hanuman.webp',
    mobileImage: '/art/hero-jamvant-hanuman-mobile.webp',
    vignetteImage: '/art/reader-vignette-waves.webp',
    alt: 'Elder Jamvant gesturing gently while speaking to a listening Hanuman on coastal rocks',
  },
  {
    pageNumber: 3,
    chapterId: 'ch-1',
    chapterTitle: 'Chapter 1 — शक्ति का स्मरण',
    sectionLabel: 'सागर तट',
    hindiTitle: 'सूर्य की ओर छलाँग',
    blocks: [
      {
        text: 'भोर का समय था। नन्हे हनुमान की आँख खुली तो बड़े ज़ोर की भूख लगी थी। माँ फल लेने वन में गई थीं। तभी पहाड़ी के पीछे से एक गोल, लाल फल झाँका। इतना बड़ा फल उन्होंने किसी डाल पर नहीं देखा था!',
      },
      {
        text: 'बाल हनुमान ने चमकते सूर्य को फल समझ लिया। वे उसे पकड़ने के लिए उछले। पहले पेड़ों की चोटियाँ पीछे छूटीं, फिर पहाड़ और फिर बादल। उनके पिता पवनदेव शीतल हवा बनकर साथ चले, ताकि सूर्य की तपन उन्हें झुलसा न दे।',
      },
      {
        text: 'मुझे याद है! जैसे ही मैं उसे पकड़ने को हाथ बढ़ाता, वह और ऊपर चला जाता था।',
        speaker: 'हनुमान',
      },
      {
        text: 'और तुम?',
        speaker: 'जामवंत',
      },
      {
        text: 'मैं भी और ऊपर चला जाता था!',
        speaker: 'हनुमान',
      },
    ],
    hindiText:
      'भोर का समय था। नन्हे हनुमान की आँख खुली तो बड़े ज़ोर की भूख लगी थी। माँ फल लेने वन में गई थीं। तभी पहाड़ी के पीछे से एक गोल, लाल फल झाँका। इतना बड़ा फल उन्होंने किसी डाल पर नहीं देखा था!\n\nबाल हनुमान ने चमकते सूर्य को फल समझ लिया। वे उसे पकड़ने के लिए उछले। पहले पेड़ों की चोटियाँ पीछे छूटीं, फिर पहाड़ और फिर बादल। उनके पिता पवनदेव शीतल हवा बनकर साथ चले, ताकि सूर्य की तपन उन्हें झुलसा न दे।\n\nहनुमान — “मुझे याद है! जैसे ही मैं उसे पकड़ने को हाथ बढ़ाता, वह और ऊपर चला जाता था।”\n\nजामवंत — “और तुम?”\n\nहनुमान — “मैं भी और ऊपर चला जाता था!”',
    image: '/art/preview-bal-hanuman-sun.webp',
    mobileImage: '/art/reader-mobile-sun-hanuman.webp',
    alt: 'Young Hanuman flying joyfully into sunlit clouds reaching toward the radiant golden sun',
  },
];
