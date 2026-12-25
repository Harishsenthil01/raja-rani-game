// COPY of server/src/platform/privacy.js, for Pass & Play on the phone. Change it there, then run: npm run copy-rules
// Kept in sync by server/test/engine-copy.test.js, which fails if the two ever differ.

/**
 * What Retro Game keeps and what it doesn't, in the app (Settings → Privacy) and on the server's /privacy page.
 * It has to stay true: when something new is stored or sent, say it here.
 */
export default {
  title: ['Privacy', 'தனியுரிமை', 'निजता'],
  sub: ['What Retro Game keeps, and what it doesn’t', 'Retro Game எதைச் சேமிக்கிறது, எதைச் சேமிப்பதில்லை', 'Retro Game क्या रखता है और क्या नहीं'],

  'account.title': ['Your account', 'உங்கள் கணக்கு', 'आपका खाता'],
  'account.text': [
    'Your username, your password in a form nobody can read, when you signed up and last signed in, and your settings. An email only if you add one: we write to it when you confirm it or forget your password, and Google (Firebase) sends those emails for us. If you use Google to sign in, we also get your name, email and picture from Google, and never your Google password.',
    'உங்கள் பயனர்பெயர், யாரும் படிக்க முடியாத வடிவில் கடவுச்சொல், எப்போது கணக்கை உருவாக்கினீர்கள், கடைசியாக எப்போது உள்நுழைந்தீர்கள், உங்கள் அமைப்புகள். நீங்கள் சேர்த்தால் மட்டுமே மின்னஞ்சல்: அதை உறுதிசெய்யும்போதும் கடவுச்சொல் மறந்தாலும் அதற்கு எழுதுவோம். அந்த மின்னஞ்சல்களை Google (Firebase) எங்களுக்காக அனுப்பும். Google மூலம் உள்நுழைந்தால், Google இலிருந்து உங்கள் பெயர், மின்னஞ்சல், படம் ஆகியவை வரும். உங்கள் Google கடவுச்சொல் ஒருபோதும் வராது.',
    'आपका यूज़रनेम, आपका पासवर्ड ऐसे रूप में जिसे कोई पढ़ नहीं सकता, आपने खाता कब बनाया और पिछली बार कब साइन इन किया, और आपकी सेटिंग्स। ईमेल तभी जब आप जोड़ें: उसकी पुष्टि के समय या पासवर्ड भूलने पर उस पर लिखा जाता है। ये ईमेल हमारे लिए Google (Firebase) भेजता है। Google से साइन इन करने पर हमें Google से आपका नाम, ईमेल और तस्वीर मिलती है, आपका Google पासवर्ड कभी नहीं।',
  ],
  'games.title': ['Your games', 'உங்கள் ஆட்டங்கள்', 'आपके गेम'],
  'games.text': [
    'A room and its match are kept while you play, so that you can come back. After that only your totals stay, such as how many matches you played and won. Matches from older versions of the app are still stored, but the app no longer shows them. The people you play with see your username, your scores and whether you are online. Pictures you choose for your own wrestler cards are kept too, and the players of a match with those cards see them.',
    'நீங்கள் திரும்பி வந்து தொடர, ஆடும் நேரத்தில் அறையும் அதன் ஆட்டமும் சேமிக்கப்படும். அதன் பிறகு எத்தனை ஆட்டங்கள் ஆடினீர்கள், வென்றீர்கள் போன்ற மொத்தக் கணக்கு மட்டுமே இருக்கும். ஆப்பின் பழைய பதிப்புகளில் ஆடிய ஆட்டங்கள் இன்னும் சேமிப்பில் உள்ளன, ஆனால் ஆப் அவற்றைக் காட்டுவதில்லை. உங்களுடன் ஆடுபவர்கள் உங்கள் பயனர்பெயர், புள்ளிகள், நீங்கள் ஆன்லைனில் இருக்கிறீர்களா என்பதைப் பார்ப்பார்கள். உங்கள் சொந்த மல்யுத்தக் கார்டுகளுக்கு நீங்கள் தேர்ந்தெடுக்கும் படங்களும் சேமிக்கப்படும். அந்தக் கார்டுகளுடன் ஆடுபவர்கள் அவற்றைப் பார்ப்பார்கள்.',
    'खेलते समय कमरा और उसका मैच रखा जाता है, ताकि आप वापस आ सकें। उसके बाद सिर्फ़ आपका कुल हिसाब रहता है, जैसे आपने कितने मैच खेले और जीते। ऐप के पुराने वर्ज़न के मैच अब भी रखे हैं, पर ऐप उन्हें नहीं दिखाता। साथ खेलने वाले आपका यूज़रनेम, आपके अंक और यह देखते हैं कि आप ऑनलाइन हैं या नहीं। अपने पहलवान कार्ड के लिए चुनी गई तस्वीरें भी रखी जाती हैं, और उन कार्ड से खेलने वाले उन्हें देखते हैं।',
  ],
  'voice.title': ['Your voice', 'உங்கள் குரல்', 'आपकी आवाज़'],
  'voice.text': [
    'The microphone is only on while your mic button is on. Your voice goes to the players you are talking to and to nobody else. It is never recorded. When two phones can’t reach each other, it passes through our server, which hands it on and keeps nothing.',
    'உங்கள் மைக் பொத்தான் இயங்கும்போது மட்டுமே மைக்ரோஃபோன் இயங்கும். நீங்கள் பேசும் வீரர்களுக்கு மட்டுமே உங்கள் குரல் போகும், வேறு யாருக்கும் அல்ல. அது ஒருபோதும் பதிவு செய்யப்படாது. இரண்டு போன்கள் நேரடியாக இணைய முடியாதபோது, அது எங்கள் சர்வர் வழியாகச் செல்லும். சர்வர் எதையும் சேமிக்காது.',
    'माइक्रोफ़ोन तभी चालू रहता है जब आपका माइक बटन चालू हो। आपकी आवाज़ सिर्फ़ उन खिलाड़ियों तक जाती है जिनसे आप बात कर रहे हैं, और किसी तक नहीं। वह कभी रिकॉर्ड नहीं होती। जब दो फ़ोन सीधे नहीं जुड़ पाते, तो वह हमारे सर्वर से होकर जाती है, जो कुछ भी नहीं रखता।',
  ],
  'phone.title': ['Only on your phone', 'உங்கள் போனில் மட்டும்', 'सिर्फ़ आपके फ़ोन पर'],
  'phone.text': [
    'Games on one phone, the names of their players, and games against the computer with their results stay on this phone. They go when you remove the app. Your sign-in is kept in the phone’s secure keystore.',
    'ஒரே போனில் ஆடும் ஆட்டங்கள், அவற்றின் வீரர்களின் பெயர்கள், கணினியுடன் ஆடும் ஆட்டங்கள், அவற்றின் முடிவுகள் எல்லாம் இந்த போனிலேயே இருக்கும். ஆப்பை நீக்கினால் அவையும் நீங்கும். உங்கள் உள்நுழைவு போனின் பாதுகாப்பான பெட்டகத்தில் இருக்கும்.',
    'एक फ़ोन पर खेले गए गेम, उनके खिलाड़ियों के नाम, कंप्यूटर के साथ खेले गए गेम और उनके नतीजे इसी फ़ोन पर रहते हैं। ऐप हटाने पर वे भी हट जाते हैं। आपका साइन इन फ़ोन के सुरक्षित कीस्टोर में रहता है।',
  ],
  'problems.title': ['When something goes wrong', 'ஏதாவது தவறாகும்போது', 'जब कुछ गड़बड़ हो'],
  'problems.text': [
    'If the app has a problem, it tells us what went wrong, on which screen, and the version of the app and of the phone’s system. It doesn’t say who you are.',
    'ஆப்பில் சிக்கல் வந்தால், என்ன தவறானது, எந்தத் திரையில், ஆப் மற்றும் போன் மென்பொருளின் பதிப்பு ஆகியவற்றை அது எங்களுக்குச் சொல்லும். நீங்கள் யார் என்பதைச் சொல்லாது.',
    'ऐप में दिक्कत आने पर वह हमें बताता है कि क्या गड़बड़ हुई, किस स्क्रीन पर, और ऐप व फ़ोन के सिस्टम का वर्ज़न। वह यह नहीं बताता कि आप कौन हैं।',
  ],
  'never.title': ['What we don’t do', 'நாங்கள் செய்யாதவை', 'जो हम नहीं करते'],
  'never.text': [
    'No ads, no tracking, and nothing is sold. We don’t ask for your location, your contacts or your files. Only the companies that run our server and database and send our emails handle the data for us.',
    'விளம்பரங்கள் இல்லை, பின்தொடர்தல் இல்லை, எதுவும் விற்கப்படுவதில்லை. உங்கள் இருப்பிடம், தொடர்புகள், கோப்புகள் எதையும் கேட்பதில்லை. எங்கள் சர்வர், தரவுத்தளம், மின்னஞ்சல் ஆகியவற்றை இயக்கும் நிறுவனங்கள் மட்டுமே எங்களுக்காக இந்தத் தரவைக் கையாளும்.',
    'कोई विज्ञापन नहीं, कोई ट्रैकिंग नहीं, और कुछ भी बेचा नहीं जाता। हम आपकी लोकेशन, संपर्क या फ़ाइलें नहीं माँगते। सिर्फ़ वे कंपनियाँ हमारे लिए यह डेटा सँभालती हैं जो हमारा सर्वर, डेटाबेस और ईमेल चलाती हैं।',
  ],
  'delete.title': ['Deleting your account', 'கணக்கை நீக்குதல்', 'खाता मिटाना'],
  'delete.text': [
    'You can delete your account in Settings at any time. Your name, email, password, picture, settings, scores and own cards are gone at once and can’t be brought back. Matches with others from older versions of the app stay stored, without your name.',
    'அமைப்புகளில் எப்போது வேண்டுமானாலும் உங்கள் கணக்கை நீக்கலாம். உங்கள் பெயர், மின்னஞ்சல், கடவுச்சொல், படம், அமைப்புகள், புள்ளிகள், சொந்தக் கார்டுகள் உடனே நீங்கும். அவற்றைத் திரும்பப் பெற முடியாது. ஆப்பின் பழைய பதிப்புகளில் மற்றவர்களுடன் ஆடிய ஆட்டங்கள் உங்கள் பெயர் இல்லாமல் சேமிப்பில் இருக்கும்.',
    'आप सेटिंग्स में कभी भी अपना खाता मिटा सकते हैं। आपका नाम, ईमेल, पासवर्ड, तस्वीर, सेटिंग्स, अंक और अपने कार्ड तुरंत हट जाते हैं और वापस नहीं लाए जा सकते। ऐप के पुराने वर्ज़न में दूसरों के साथ खेले मैच आपके नाम के बिना रखे रहते हैं।',
  ],
};
