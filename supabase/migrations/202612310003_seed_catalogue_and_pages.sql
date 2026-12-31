-- Migration 0003: Idempotent seed for Chitrayan catalogue, public sample pages (1-3), and protected paid pages (4-10).
-- Reversible via supabase/rollbacks/202612310003_down.sql.

insert into public.books (
  slug, sku, title, hindi_title, collection, language,
  total_pages, sample_page_count, format, checkout_format_label,
  price_paise, currency, availability, synopsis, about_paragraphs,
  cover_image, cover_portrait_image, hero_image, hero_mobile_image,
  wishlist_image, shoreline_image, gallery, search_keywords, is_published
)
values
(
  'samudra-ke-us-paar',
  'CHIT-RAM-001',
  'Samudra Ke Us Paar',
  'समुद्र के उस पार',
  'Ramayana',
  'Hindi',
  10,
  3,
  'Illustrated PDF',
  'Hindi · Digital PDF',
  4900,
  'INR',
  'available',
  'Jamvant reminds Hanuman of a strength he had forgotten.',
  array[
    'Illustrated in a hand-drawn travel sketchbook style with sepia ink crosshatching and translucent watercolor washes.',
    'An original Hindi retelling spanning 10 illustrated pages, including four scenes with Jamvant. Enjoy pages 1–3 in the free preview before unlocking the complete digital edition.',
    'Once unlocked in your library, resume reading seamlessly across phone and desktop with saved page progress and bookmarks.'
  ],
  '/art/book-cover-samudra-3d.webp',
  '/art/cover-samudra-portrait.webp',
  '/art/hero-jamvant-hanuman.webp',
  '/art/hero-jamvant-hanuman-mobile.webp',
  '/art/wishlist-samudra.webp',
  '/art/library-shoreline-hanuman.webp',
  '[
    {"id":"hanuman-gaze","src":"/art/gallery-hanuman-portrait.webp","alt":"Close-up sketch of crowned Hanuman listening respectfully to Jamvant","caption":"Hanuman listens as the forgotten memory awakens."},
    {"id":"jamvant-counsel","src":"/art/gallery-jamvant-portrait.webp","alt":"Wise elder Jamvant with white beard and ochre robe gesturing calmly","caption":"Elder Jamvant reminds the vanara hero of his childhood leap."},
    {"id":"southern-shore","src":"/art/gallery-ocean-waves.webp","alt":"Turquoise and ink ocean waves breaking against rocky coastal cliffs","caption":"The restless southern sea stretching between Mahendragiri and Lanka."}
  ]'::jsonb,
  array['samudra ke us paar','समुद्र के उस पार','hanuman','हनुमान','jamvant','जामवंत','ramayana','रामायण','lanka','लंका','sita','सीता','hindi'],
  true
),
(
  'arjuns-aim',
  'CHIT-MAH-001',
  'Arjun’s Aim',
  null,
  'Mahabharata',
  'Hindi',
  8,
  0,
  'Illustrated PDF',
  'Hindi · Digital PDF',
  null,
  'INR',
  'coming_soon',
  'A forthcoming illustrated sketchbook edition from the Mahabharata.',
  array['Proposed upcoming title in the Chitrayan Mahabharata collection. Save it to your wishlist to keep track as work progresses.'],
  '/art/cover-arjun-portrait.webp',
  '/art/cover-arjun-portrait.webp',
  null,
  null,
  '/art/library-arjun-chariot.webp',
  null,
  '[
    {"id":"arjun-bow","src":"/art/cover-arjun-portrait.webp","alt":"Sketch of Arjun drawing his bow beneath mountain clouds","caption":"Arjun steadies his aim with quiet focus."},
    {"id":"arjun-chariot","src":"/art/collection-mahabharata.webp","alt":"Arjun and Krishna riding a wooden chariot across the battlefield","caption":"Krishna guides the chariot into the open plain."},
    {"id":"arjun-portrait","src":"/art/mobile-card-arjun.webp","alt":"Portrait sketch of Arjun looking upward with quiver and bow","caption":"Character study from the Mahabharata sketchbook."}
  ]'::jsonb,
  array['arjun','arjun''s aim','arjuns aim','अर्जुन','mahabharata','महाभारत','kurukshetra','krishna','bow'],
  true
),
(
  'little-krishna',
  'CHIT-KRI-001',
  'Little Krishna',
  null,
  'Krishna',
  'Hindi',
  8,
  0,
  'Illustrated PDF',
  'Hindi · Digital PDF',
  null,
  'INR',
  'coming_soon',
  'A forthcoming illustrated sketchbook edition celebrating playful childhood tales of Krishna.',
  array['Proposed upcoming title in the Chitrayan Krishna collection. Save it to your wishlist while the artwork is being prepared.'],
  '/art/cover-krishna-portrait.webp',
  '/art/cover-krishna-portrait.webp',
  null,
  null,
  '/art/wishlist-krishna-butter.webp',
  null,
  '[
    {"id":"krishna-butter","src":"/art/cover-krishna-portrait.webp","alt":"Young Krishna smiling beside an earthen butter pot and two calves","caption":"Makhan-chor mischief under the courtyard kadamba leaves."},
    {"id":"krishna-flute","src":"/art/collection-krishna.webp","alt":"Krishna playing the bamboo flute beside a calf near the river","caption":"Evening flute melodies along the Yamuna bank."},
    {"id":"krishna-study","src":"/art/library-krishna-flute.webp","alt":"Portrait of Krishna playing flute with peacock feather crown","caption":"Watercolor study of young Krishna."}
  ]'::jsonb,
  array['little krishna','krishna','कृष्ण','बाल कृष्ण','makhan','flute','vrindavan','calf'],
  true
),
(
  'the-forest-exile',
  'CHIT-RAM-002',
  'The Forest Exile',
  null,
  'Ramayana',
  'Hindi',
  8,
  0,
  'Illustrated PDF',
  'Hindi · Digital PDF',
  null,
  'INR',
  'coming_soon',
  'A forthcoming illustrated sketchbook chapter following Rama and Sita into the quiet forest.',
  array['Proposed upcoming title in the Chitrayan Ramayana collection. Wishlist this story to keep it close for future release.'],
  '/art/cover-forest-exile-portrait.webp',
  '/art/cover-forest-exile-portrait.webp',
  null,
  null,
  '/art/collection-ramayana.webp',
  null,
  '[
    {"id":"forest-walk","src":"/art/cover-forest-exile-portrait.webp","alt":"Rama with bow and Sita walking calmly among tall forest trees","caption":"Stepping into the dappled stillness of Dandakaranya."},
    {"id":"rama-archery","src":"/art/collection-ramayana.webp","alt":"Rama drawing his bow beneath sunlit forest branches","caption":"Guardian of the hermitage groves."},
    {"id":"rama-portrait","src":"/art/mobile-card-ram.webp","alt":"Profile sketch of Rama wearing saffron garments and quiver","caption":"Character study from the Ramayana sketchbook."}
  ]'::jsonb,
  array['the forest exile','forest exile','ram','rama','राम','सीता','sita','ramayana','रामायण','vanvas'],
  true
)
on conflict (slug) do update set
  sku = excluded.sku,
  title = excluded.title,
  hindi_title = excluded.hindi_title,
  collection = excluded.collection,
  language = excluded.language,
  total_pages = excluded.total_pages,
  sample_page_count = excluded.sample_page_count,
  format = excluded.format,
  checkout_format_label = excluded.checkout_format_label,
  price_paise = excluded.price_paise,
  availability = excluded.availability,
  synopsis = excluded.synopsis,
  about_paragraphs = excluded.about_paragraphs,
  cover_image = excluded.cover_image,
  cover_portrait_image = excluded.cover_portrait_image,
  hero_image = excluded.hero_image,
  hero_mobile_image = excluded.hero_mobile_image,
  wishlist_image = excluded.wishlist_image,
  shoreline_image = excluded.shoreline_image,
  gallery = excluded.gallery,
  search_keywords = excluded.search_keywords,
  is_published = excluded.is_published;

-- Seed public sample pages 1-3 for Samudra Ke Us Paar
insert into public.book_preview_pages (
  book_id, page_number, hindi_title, english_subtitle, hindi_text,
  image_path, mobile_image_path, vignette_image_path, alt_text
)
select
  b.id, p.page_number, p.hindi_title, p.english_subtitle, p.hindi_text,
  p.image_path, p.mobile_image_path, p.vignette_image_path, p.alt_text
from public.books b
join (
  values
    (1, 'सागर तट पर मौन', 'Silence by the southern shore',
      'दक्षिण के विशाल सागर तट पर वानर दल ठिठक गया। सौ योजन का नीला समुद्र सामने था, और शांत हनुमान चट्टान पर बैठे क्षितिज को निहार रहे थे।',
      '/art/library-shoreline-hanuman.webp', '/art/library-shoreline-hanuman.webp', null::text,
      'Hanuman seated peacefully on coastal rocks gazing across blue ocean waves'),
    (2, 'भूली हुई शक्ति', 'Forgotten strength',
      'जामवंत ने पूछा, हनुमान, तुम्हें अपने बचपन की वह उड़ान याद है?',
      '/art/reader-jamvant-hanuman.webp', '/art/hero-jamvant-hanuman-mobile.webp', '/art/reader-vignette-waves.webp',
      'Elder Jamvant gesturing gently while speaking to a listening Hanuman on coastal rocks'),
    (3, 'सूर्य की ओर छलाँग', 'Leap toward the sun',
      'बाल हनुमान ने चमकते सूर्य को फल समझ लिया।',
      '/art/preview-bal-hanuman-sun.webp', '/art/reader-mobile-sun-hanuman.webp', null::text,
      'Young Hanuman flying joyfully into sunlit clouds reaching toward the radiant golden sun')
) as p(page_number, hindi_title, english_subtitle, hindi_text, image_path, mobile_image_path, vignette_image_path, alt_text)
  on b.slug = 'samudra-ke-us-paar'
on conflict (book_id, page_number) do update set
  hindi_title = excluded.hindi_title,
  english_subtitle = excluded.english_subtitle,
  hindi_text = excluded.hindi_text,
  image_path = excluded.image_path,
  mobile_image_path = excluded.mobile_image_path,
  vignette_image_path = excluded.vignette_image_path,
  alt_text = excluded.alt_text;

-- Seed protected paid story pages 4-10 for Samudra Ke Us Paar
insert into public.book_protected_pages (
  book_id, page_number, hindi_title, english_subtitle, hindi_text,
  storage_bucket, storage_path, pdf_storage_path, vignette_image_path, alt_text
)
select
  b.id, p.page_number, p.hindi_title, p.english_subtitle, p.hindi_text,
  'book-assets', p.storage_path, 'samudra-ke-us-paar/samudra-ke-us-paar.pdf', p.vignette_image_path, p.alt_text
from public.books b
join (
  values
    (4, 'जामवंत का प्रश्न', 'Jamvant’s question',
      '“तब तुमने सूर्य की दूरी नापी थी क्या?” जामवंत ने पूछा। हनुमान हँस पड़े। “नहीं, वह तो मुझे पका हुआ फल लगा था!” जामवंत ने सागर की ओर देखा। “तो आज लहरें क्यों गिन रहे हो, पुत्र?”',
      'samudra-ke-us-paar/pages/page-04.webp', null::text,
      'Jamvant gently asks Hanuman a question by the sea'),
    (5, 'हथेली में एक वचन', 'A promise in his palm',
      'हनुमान ने मुट्ठी खोली। श्रीराम की मुद्रिका पर ढलते सूर्य की किरण पड़ी। “माता सीता इसे देखते ही पहचान लेंगी,” उन्होंने धीरे से कहा। पहली बार उस शाम उनकी आँखें लहरों से उठकर दूसरे तट को खोजने लगीं।',
      'samudra-ke-us-paar/pages/page-05.webp', null::text,
      'Hanuman studies Rama’s ring in his open palm'),
    (6, 'आशीर्वाद', 'Elder’s blessing',
      '“मेरे लौटने तक आप यहीं रहेंगे न?” हनुमान ने सिर झुकाया। जामवंत ने स्नेह से उनके मस्तक पर हाथ रखा। “यहीं रहूँगा। और तुम्हारे लौटते ही सबसे पहले मैं पूछूँगा कि माता कैसी हैं।”',
      'samudra-ke-us-paar/pages/page-06.webp', null::text,
      'Jamvant places a paw on Hanuman’s bowed head'),
    (7, 'अब बारी मेरी है', 'Now it is my turn',
      'हवा का एक झोंका आया। हनुमान उठ खड़े हुए। पीछे से अंगद ने पुकारा, “कितनी दूर है लंका?” हनुमान मुस्कराए। “लौटकर बताऊँगा!” फिर पर्वत पर उनका स्वर गूँजा, “जय श्रीराम!”',
      'samudra-ke-us-paar/pages/page-07.webp', null::text,
      'Hanuman stands tall above the golden path across the water'),
    (8, 'मेघों के ऊपर उड़ान', 'Flight above the clouds',
      'जामवंत के वचनों से स्मृति जाग उठी। पवनपुत्र ने महेंद्रगिरि से छलाँग लगाई और लहराते लाल दुपट्टे संग नीले सागर को पार करने लगे।',
      'samudra-ke-us-paar/pages/page-08.webp', '/art/scene-flight.webp',
      'Hanuman leaping across surging ocean waves toward the distant golden towers of Lanka'),
    (9, 'अशोक वाटिका में आशा', 'Hope in Ashoka Vatika',
      'लंका के उपवन में अशोक वृक्ष की छाँव तले माता सीता को देखकर हनुमान ने राम की मुद्रिका का संदेश अत्यंत विनम्रता से पहुँचाया।',
      'samudra-ke-us-paar/pages/page-09.webp', '/art/scene-lanka.webp',
      'Sita seated quietly beneath the flowering Ashoka tree branches'),
    (10, 'सागर के उस पार सेतु', 'The bridge across the sea',
      'लौटते ही हनुमान ने जामवंत के हाथ थाम लिए। “माता सकुशल हैं। वे श्रीराम की राह देख रही हैं।” कुछ दिन बाद उसी तट पर नल के मार्गदर्शन में वानर सेना ने सेतु बनाना शुरू किया। अब सब साथ चलेंगे।',
      'samudra-ke-us-paar/pages/page-10.webp', '/art/horizon-river-palace.webp',
      'Vanara builders carrying boulders to build the sea bridge toward golden Lanka')
) as p(page_number, hindi_title, english_subtitle, hindi_text, storage_path, vignette_image_path, alt_text)
  on b.slug = 'samudra-ke-us-paar'
on conflict (book_id, page_number) do update set
  hindi_title = excluded.hindi_title,
  english_subtitle = excluded.english_subtitle,
  hindi_text = excluded.hindi_text,
  storage_bucket = excluded.storage_bucket,
  storage_path = excluded.storage_path,
  pdf_storage_path = excluded.pdf_storage_path,
  vignette_image_path = excluded.vignette_image_path,
  alt_text = excluded.alt_text;
