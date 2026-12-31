import type { StorySpreadPage } from '../data/samplePages';

/**
 * Stage 1–5 Demo-only locked story pages (pages 4–10).
 * Stripped from production builds when IS_DEMO_MODE is false.
 */
export const SAMUDRA_DEMO_LOCKED_PAGES: StorySpreadPage[] = [
  {
    pageNumber: 4,
    hindiTitle: 'जामवंत का प्रश्न',
    englishSubtitle: 'Jamvant’s question',
    hindiText: '“तब तुमने सूर्य की दूरी नापी थी क्या?” जामवंत ने पूछा। हनुमान हँस पड़े। “नहीं, वह तो मुझे पका हुआ फल लगा था!” जामवंत ने सागर की ओर देखा। “तो आज लहरें क्यों गिन रहे हो, पुत्र?”',
    image: '/art/jamvant-0.webp',
    alt: 'Jamvant gently asks Hanuman a question by the sea',
  },
  {
    pageNumber: 5,
    hindiTitle: 'हथेली में एक वचन',
    englishSubtitle: 'A promise in his palm',
    hindiText: 'हनुमान ने मुट्ठी खोली। श्रीराम की मुद्रिका पर ढलते सूर्य की किरण पड़ी। “माता सीता इसे देखते ही पहचान लेंगी,” उन्होंने धीरे से कहा। पहली बार उस शाम उनकी आँखें लहरों से उठकर दूसरे तट को खोजने लगीं।',
    image: '/art/jamvant-1.webp',
    alt: 'Hanuman studies Rama’s ring in his open palm',
  },
  {
    pageNumber: 6,
    hindiTitle: 'आशीर्वाद',
    englishSubtitle: 'Elder’s blessing',
    hindiText: '“मेरे लौटने तक आप यहीं रहेंगे न?” हनुमान ने सिर झुकाया। जामवंत ने स्नेह से उनके मस्तक पर हाथ रखा। “यहीं रहूँगा। और तुम्हारे लौटते ही सबसे पहले मैं पूछूँगा कि माता कैसी हैं।”',
    image: '/art/jamvant-2.webp',
    alt: 'Jamvant places a paw on Hanuman’s bowed head',
  },
  {
    pageNumber: 7,
    hindiTitle: 'अब बारी मेरी है',
    englishSubtitle: 'Now it is my turn',
    hindiText: 'हवा का एक झोंका आया। हनुमान उठ खड़े हुए। पीछे से अंगद ने पुकारा, “कितनी दूर है लंका?” हनुमान मुस्कराए। “लौटकर बताऊँगा!” फिर पर्वत पर उनका स्वर गूँजा, “जय श्रीराम!”',
    image: '/art/jamvant-3.webp',
    alt: 'Hanuman stands tall above the golden path across the water',
  },
  {
    pageNumber: 8,
    hindiTitle: 'मेघों के ऊपर उड़ान',
    englishSubtitle: 'Flight above the clouds',
    hindiText:
      'जामवंत के वचनों से स्मृति जाग उठी। पवनपुत्र ने महेंद्रगिरि से छलाँग लगाई और लहराते लाल दुपट्टे संग नीले सागर को पार करने लगे।',
    image: '/art/checkout-hanuman-lanka.webp',
    mobileImage: '/art/checkout-hanuman-lanka.webp',
    vignetteImage: '/art/scene-flight.webp',
    alt: 'Hanuman leaping across surging ocean waves toward the distant golden towers of Lanka',
    isDemoSample: true,
  },
  {
    pageNumber: 9,
    hindiTitle: 'अशोक वाटिका में आशा',
    englishSubtitle: 'Hope in Ashoka Vatika',
    hindiText:
      'लंका के उपवन में अशोक वृक्ष की छाँव तले माता सीता को देखकर हनुमान ने राम की मुद्रिका का संदेश अत्यंत विनम्रता से पहुँचाया।',
    image: '/art/scene-sita.webp',
    mobileImage: '/art/scene-sita.webp',
    vignetteImage: '/art/scene-lanka.webp',
    alt: 'Sita seated quietly beneath the flowering Ashoka tree branches',
    isDemoSample: true,
  },
  {
    pageNumber: 10,
    hindiTitle: 'सागर के उस पार सेतु',
    englishSubtitle: 'The bridge across the sea',
    hindiText:
      'लौटते ही हनुमान ने जामवंत के हाथ थाम लिए। “माता सकुशल हैं। वे श्रीराम की राह देख रही हैं।” कुछ दिन बाद उसी तट पर नल के मार्गदर्शन में वानर सेना ने सेतु बनाना शुरू किया। अब सब साथ चलेंगे।',
    image: '/art/scene-bridge.webp',
    mobileImage: '/art/scene-bridge.webp',
    vignetteImage: '/art/horizon-river-palace.webp',
    alt: 'Vanara builders carrying boulders to build the sea bridge toward golden Lanka',
    isDemoSample: true,
  },
];
