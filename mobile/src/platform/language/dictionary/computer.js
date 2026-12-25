/** Playing against the computer: the same words in every game. */
export default {
  names: ['Alex,Max,Sam,Leo,Mia,Zoe,Kai,Eva,Ben', 'அலெக்ஸ்,மேக்ஸ்,சாம்,லியோ,மியா,ஜோ,காய்,ஈவா,பென்', 'एलेक्स,मैक्स,सैम,लियो,मिया,ज़ोई,काई,ईवा,बेन'],
  named: ['Computer {name}', 'கணினி {name}', 'कंप्यूटर {name}'],
  label: ['Computer', 'கணினி', 'कंप्यूटर'],

  // The two ways to play, on every game's first screen
  'mode.friends': ['Play with friends', 'நண்பர்களுடன் விளையாடு', 'दोस्तों के साथ खेलें'],
  'mode.friends.text': ['Online in a room, or all on this phone', 'அவரவர் போனில், அல்லது எல்லோரும் இந்த ஒரே போனில்', 'सब अपने फ़ोन पर, या सब मिलकर इसी फ़ोन पर'],
  'mode.solo': ['Play with computer', 'கணினியுடன் விளையாடு', 'कंप्यूटर के साथ खेलें'],
  'mode.solo.text': ['You against {min} to {max} computers, also without internet', 'நீங்களும் {min} முதல் {max} கணினிகளும். இணையம் தேவையில்லை', 'आप और {min} से {max} कंप्यूटर। इंटरनेट की ज़रूरत नहीं'],
  'mode.solo.waiting': ['Your match is waiting. Tap to carry on', 'உங்கள் ஆட்டம் காத்திருக்கிறது. தொடர, தட்டவும்', 'आपका मैच इंतज़ार कर रहा है। जारी रखने के लिए दबाएँ'],
  'friends.sub': ['Online, or all on this phone', 'ஆன்லைனில், அல்லது எல்லோரும் இந்த போனில்', 'ऑनलाइन, या सब इसी फ़ोन पर'],

  // Choosing the computers
  'setup.sub': ['You against the computers', 'இந்த போனில், நீங்களும் கணினிகளும்', 'इसी फ़ोन पर, आप और कंप्यूटर'],
  'setup.many': ['How many computers?', 'எத்தனை கணினிகள்?', 'कितने कंप्यूटर?'],
  'setup.total': ['You and {n} computer: {total} players|You and {n} computers: {total} players', 'நீங்களும் {n} கணினியும்: {total} பேர்|நீங்களும் {n} கணினிகளும்: {total} பேர்', 'आप और {n} कंप्यूटर: {total} खिलाड़ी|आप और {n} कंप्यूटर: {total} खिलाड़ी'],
  'setup.level': ['Difficulty', 'கடின நிலை', 'कठिनाई'],
  'setup.fair': ['The computers never see what is hidden from you. On a harder level they only play better.', 'உங்களுக்கு மறைக்கப்பட்ட எதையும் கணினிகள் பார்ப்பதில்லை. கடினமான நிலையில் அவை நன்றாக விளையாடும், அவ்வளவுதான்.', 'जो आपसे छिपा है, वह कंप्यूटर भी नहीं देखते। कठिन स्तर पर वे बस बेहतर खेलते हैं।'],
  'setup.rules': ['The match', 'ஆட்டம்', 'मैच'],
  'setup.start': ['Start the game', 'ஆட்டத்தைத் தொடங்கு', 'खेल शुरू करें'],
  'level.easy': ['Easy', 'எளிது', 'आसान'],
  'level.easy.text': ['Plays anything the rules allow, and takes its time.', 'விதி அனுமதிக்கும் எதையும் விளையாடும். நிதானமாக யோசிக்கும்.', 'नियम में जो भी चल सकता है, चल देता है। आराम से सोचता है।'],
  'level.medium': ['Medium', 'நடுத்தரம்', 'मध्यम'],
  'level.medium.text': ['Plays sensibly and avoids clear mistakes.', 'யோசித்து விளையாடும். பெரிய தவறுகள் செய்யாது.', 'समझदारी से खेलता है और बड़ी ग़लतियाँ नहीं करता।'],
  'level.hard': ['Hard', 'கடினம்', 'कठिन'],
  'level.hard.text': ['Remembers what was played and thinks ahead.', 'விளையாடியதை நினைவில் வைத்து, முன்கூட்டியே யோசிக்கும்.', 'जो खेला गया उसे याद रखता है और आगे की सोचता है।'],

  // A match that waits
  resume: ['Carry on', 'தொடரவும்', 'जारी रखें'],
  'resume.text': ['{level}, against {n} computer. A new match replaces it.|{level}, against {n} computers. A new match replaces it.', '{level}, {n} கணினிக்கு எதிராக. புதிய ஆட்டம் தொடங்கினால் இது நீங்கிவிடும்.|{level}, {n} கணினிகளுக்கு எதிராக. புதிய ஆட்டம் தொடங்கினால் இது நீங்கிவிடும்.', '{level}, {n} कंप्यूटर के ख़िलाफ़। नया मैच शुरू करने पर यह हट जाएगा।|{level}, {n} कंप्यूटरों के ख़िलाफ़। नया मैच शुरू करने पर यह हट जाएगा।'],

  // At the table
  against: ['With computer', 'கணினியுடன்', 'कंप्यूटर के साथ'],
  thinking: ['Thinking…', 'யோசிக்கிறது…', 'सोच रहा है…'],
  'thinking.who': ['{name} is thinking', '{name} யோசிக்கிறது', '{name} सोच रहा है'],
  paused: ['Paused', 'நிறுத்தி வைக்கப்பட்டது', 'रुका हुआ है'],
  'paused.text': ['Nothing is lost. The computers wait for you.', 'எதுவும் இழக்கப்படவில்லை. கணினிகள் உங்களுக்காகக் காத்திருக்கின்றன.', 'कुछ नहीं खोया। कंप्यूटर आपका इंतज़ार कर रहे हैं।'],
  skip: ['Skip to the result', 'முடிவுக்குச் செல்', 'सीधे नतीजे पर जाएँ'],
  'stop.title': ['Stop for now?', 'இப்போதைக்கு நிறுத்தலாமா?', 'अभी के लिए रुकें?'],
  'stop.text': ['The match is saved on this phone. Open “Play with computer” later to carry on.', 'ஆட்டம் இந்த போனில் சேமிக்கப்பட்டுள்ளது. பிறகு “கணினியுடன் விளையாடு” திறந்து தொடரலாம்.', 'मैच इसी फ़ोन पर सहेजा गया है। बाद में “कंप्यूटर के साथ खेलें” खोलकर जारी रखें।'],
  'stop.keep': ['Keep playing', 'தொடர்ந்து விளையாடு', 'खेलते रहें'],
  'stop.save': ['Save and exit', 'சேமித்து வெளியேறு', 'सहेजें और निकलें'],
  'stop.end': ['End it now', 'இப்போதே முடி', 'अभी ख़त्म करें'],
  change: ['Change computers or rules', 'கணினி அல்லது விதிகளை மாற்று', 'कंप्यूटर या नियम बदलें'],

  // What was played
  record: ['Your record', 'உங்கள் சாதனை', 'आपका रिकॉर्ड'],
  'record.won': ['{won} of {n} won', '{n}-இல் {won} வெற்றி', '{n} में से {won} जीते'],
  how: ['The computers play fair', 'கணினிகள் நேர்மையாக விளையாடும்', 'कंप्यूटर ईमानदारी से खेलते हैं'],
  'how.text': ['They know only what a player in their seat would know. You can stop any time and carry on later.', 'அந்த இடத்தில் ஒருவர் அமர்ந்திருந்தால் எவ்வளவு தெரியுமோ, அவ்வளவே அவற்றுக்கும் தெரியும். எப்போது வேண்டுமானாலும் நிறுத்தி, பிறகு தொடரலாம்.', 'उन्हें उतना ही पता होता है, जितना उनकी जगह बैठे खिलाड़ी को होता। आप कभी भी रुक सकते हैं और बाद में जारी रख सकते हैं।'],
};
