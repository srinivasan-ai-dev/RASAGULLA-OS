import type { SupportedLang } from '../types/agent';

export interface LanguagePack {
  code: SupportedLang;
  label: string;
  nativeName: string;
  tapToSpeak: string;
  listening: string;
  thinking: string;
  confirmBtn: string;
  cancelBtn: string;
  handsFreeLabel: string;
  inputPlaceholder: string;
  tabs: {
    voice: string;
    contacts: string;
    reminders: string;
    history: string;
  };
  sampleCommands: string[];
}

export const LANGUAGES: LanguagePack[] = [
  {
    code: 'en-IN',
    label: 'EN',
    nativeName: 'English (India)',
    tapToSpeak: 'Tap to Speak',
    listening: 'Listening... speak naturally',
    thinking: 'Thinking...',
    confirmBtn: 'Yes, Confirm',
    cancelBtn: 'Cancel',
    handsFreeLabel: 'Hands-Free',
    inputPlaceholder: 'Or type a command (e.g., Call Karthik, Write email, Send 500)...',
    tabs: { voice: 'Voice', contacts: 'Calls', reminders: 'Tasks', history: 'History' },
    sampleCommands: [
      'Call Dr. Sharma',
      'Send 500 to my son',
      'WhatsApp Priya saying reaching in 10 mins',
      'Remind me meeting 5 PM',
      'Play Lo-fi study beats on YouTube',
      'Check my bank balance',
    ],
  },
  {
    code: 'hi-IN',
    label: 'हिं',
    nativeName: 'हिन्दी (Hindi)',
    tapToSpeak: 'अपनी भाषा में बोलने के लिए दबाएँ',
    listening: 'सुन रहा हूँ... आराम से बोलें',
    thinking: 'समझ रहा हूँ...',
    confirmBtn: 'हाँ, पक्का करें',
    cancelBtn: 'रद्द करें',
    handsFreeLabel: 'हैंड्स-फ़्री ऑटो-लिसन',
    inputPlaceholder: 'या लिखकर बोलें (जैसे: मेरे बेटे को 500 भेजो)...',
    tabs: { voice: 'आवाज़', contacts: 'संपर्क', reminders: 'रिमाइंडर', history: 'इतिहास' },
    sampleCommands: [
      'मेरे बेटे को 500 रुपये भेजो',
      'Priya को व्हाट्सएप करो कि मैंने दवाई ले ली',
      'रात 8 बजे BP की दवाई याद दिलाना',
      'यूट्यूब पर हनुमान चालीसा चलाओ',
    ],
  },
  {
    code: 'ta-IN',
    label: 'தமி',
    nativeName: 'தமிழ் (Tamil)',
    tapToSpeak: 'பேச அழுத்தவும்',
    listening: 'கேட்கிறேன்... இயல்பாகப் பேசுங்கள்',
    thinking: 'புரிந்துகொள்கிறேன்...',
    confirmBtn: 'ஆமா, உறுதி செய்',
    cancelBtn: 'ரத்து செய்',
    handsFreeLabel: 'கைகள் இல்லாமல் தானாக கேள்',
    inputPlaceholder: 'அல்லது தட்டச்சு செய்யவும்...',
    tabs: { voice: 'குரல்', contacts: 'தொடர்பு', reminders: 'நினைவூட்டல்', history: 'வரலாறு' },
    sampleCommands: [
      'என் பையனுக்கு 500 ரூபாய் அனுப்பு',
      'என் பையனுக்கு போன் பண்ணு',
      'Priya-க்கு வாட்ஸ்அப் அனுப்பு நலமாக இருக்கிறேன்',
      'யூடியூபில் தேவார பாடல் போடு',
    ],
  },
  {
    code: 'te-IN',
    label: 'తెలు',
    nativeName: 'తెలుగు (Telugu)',
    tapToSpeak: 'మాట్లాడటానికి నొక్కండి',
    listening: 'వింటున్నాను... సహజంగా మాట్లాడండి',
    thinking: 'అర్థం చేసుకుంటున్నాను...',
    confirmBtn: 'అవును, నిర్ధారించు',
    cancelBtn: 'రద్దు చేయి',
    handsFreeLabel: 'హ్యాండ్స్-ఫ్రీ ఆటో వినడం',
    inputPlaceholder: 'లేదా టైప్ చేయండి...',
    tabs: { voice: 'వాయిస్', contacts: 'కాంటాక్ట్స్', reminders: 'రిమైండర్లు', history: 'చరిత్ర' },
    sampleCommands: [
      'Send 500 to my son',
      'నా కొడుకుకి 500 రూపాయలు పంపించు',
      'Remind me BP medicine 8 PM',
    ],
  },
  {
    code: 'kn-IN',
    label: 'ಕನ್ನ',
    nativeName: 'ಕನ್ನಡ (Kannada)',
    tapToSpeak: 'ಮಾತನಾಡಲು ಒತ್ತಿರಿ',
    listening: 'ಕೇಳುತ್ತಿದ್ದೇನೆ... ಮಾತನಾಡಿ',
    thinking: 'ಅರ್ಥಮಾಡಿಕೊಳ್ಳುತ್ತಿದ್ದೇನೆ...',
    confirmBtn: 'ಹೌದು, ದೃಢೀಕರಿಸಿ',
    cancelBtn: 'ರದ್ದುಮಾಡಿ',
    handsFreeLabel: 'ಹ್ಯಾಂಡ್ಸ್-ಫ್ರೀ ಆಟೋ ಕೇಳುವಿಕೆ',
    inputPlaceholder: 'ಅಥವಾ ಇಲ್ಲಿ ಟೈಪ್ ಮಾಡಿ...',
    tabs: { voice: 'ಧ್ವನಿ', contacts: 'ಸಂಪರ್ಕಗಳು', reminders: 'ರಿಮೈಂಡರ್', history: 'ಇತಿಹಾಸ' },
    sampleCommands: ['Send 500 to my son', 'BESCOM Electricity ಗೆ 450 ಕಳುಹಿಸು', 'Call Dr. Sharma'],
  },
  {
    code: 'ml-IN',
    label: 'മല',
    nativeName: 'മലയാളം (Malayalam)',
    tapToSpeak: 'സംസാരിക്കാൻ തൊടുക',
    listening: 'കേൾക്കുന്നു... സംസാരിക്കൂ',
    thinking: 'മനസ്സിലാക്കുന്നു...',
    confirmBtn: 'അതെ, സ്ഥിരീകരിക്കൂ',
    cancelBtn: 'റദ്ദാക്കൂ',
    handsFreeLabel: 'ഹാൻഡ്‌സ്-ഫ്രീ ഓട്ടോ-ലിസൺ',
    inputPlaceholder: 'അല്ലെങ്കിൽ ടൈപ്പ് ചെയ്യൂ...',
    tabs: { voice: 'ശബ്ദം', contacts: 'കോൺടാക്റ്റ്', reminders: 'ഓർമ്മ', history: 'ചരിത്രം' },
    sampleCommands: ['Send 500 to my son', 'Call Dr. Sharma', 'Remind me BP medicine 8 PM'],
  },
  {
    code: 'mr-IN',
    label: 'मरा',
    nativeName: 'मराठी (Marathi)',
    tapToSpeak: 'बोलण्यासाठी दाबा',
    listening: 'ऐकत आहे... बोला',
    thinking: 'समजून घेत आहे...',
    confirmBtn: 'हो, नक्की करा',
    cancelBtn: 'रद्द करा',
    handsFreeLabel: 'हँड्स-फ्री ऑटो ऐकणे',
    inputPlaceholder: 'किंवा टाइप करा...',
    tabs: { voice: 'आवाज', contacts: 'संपर्क', reminders: 'आठवण', history: 'इतिहास' },
    sampleCommands: ['Send 500 to my son', 'Priya ला 500 रुपये पाठव', 'Remind me BP medicine 8 PM'],
  },
  {
    code: 'bn-IN',
    label: 'বাং',
    nativeName: 'বাংলা (Bengali)',
    tapToSpeak: 'কথা বলতে ট্যাপ করুন',
    listening: 'শুনছি... স্বাভাবিকভাবে বলুন',
    thinking: 'বুঝতে চেষ্টা করছি...',
    confirmBtn: 'হ্যাঁ, নিশ্চিত করুন',
    cancelBtn: 'বাতিল করুন',
    handsFreeLabel: 'হ্যান্ডস-ফ্রি অটো-লিসেন',
    inputPlaceholder: 'অথবা টাইপ করুন...',
    tabs: { voice: 'ভয়েস', contacts: 'যোগাযোগ', reminders: 'রিমাইন্ডার', history: 'ইতিহাস' },
    sampleCommands: ['Send 500 to my son', 'Call Dr. Sharma', 'Remind me BP medicine 8 PM'],
  },
  {
    code: 'gu-IN',
    label: 'ગુજ',
    nativeName: 'ગુજરાતી (Gujarati)',
    tapToSpeak: 'બોલવા માટે દબાવો',
    listening: 'સાંભળું છું... બોલો',
    thinking: 'સમજી રહ્યો છું...',
    confirmBtn: 'હા, પુષ્ટિ કરો',
    cancelBtn: 'રદ કરો',
    handsFreeLabel: 'હેન્ડ્સ-ફ્રી ઓટો-લિસન',
    inputPlaceholder: 'અથવા લખો...',
    tabs: { voice: 'અવાજ', contacts: 'સંપર્ક', reminders: 'રિમાઇન્ડર', history: 'ઇતિहास' },
    sampleCommands: ['Send 500 to my son', 'Call Dr. Sharma', 'Remind me BP medicine 8 PM'],
  },
  {
    code: 'pa-IN',
    label: 'ਪੰਜਾ',
    nativeName: 'ਪੰਜਾਬੀ (Punjabi)',
    tapToSpeak: 'ਬੋਲਣ ਲਈ ਦਬਾਓ',
    listening: 'ਸੁਣ ਰਿਹਾ ਹਾਂ... ਬੋਲੋ',
    thinking: 'ਸਮਝ ਰਿਹਾ ਹਾਂ...',
    confirmBtn: 'ਹਾਂ, ਪੁਸ਼ਟੀ ਕਰੋ',
    cancelBtn: 'ਰੱਦ ਕਰੋ',
    handsFreeLabel: 'ਹੈਂਡਸ-ਫ੍ਰੀ ਆਟੋ-ਲਿਸਨ',
    inputPlaceholder: 'ਜਾਂ ਟਾਈਪ ਕਰੋ...',
    tabs: { voice: 'ਆਵਾਜ਼', contacts: 'ਸੰਪਰਕ', reminders: 'ਰੀਮਾਈਂਡਰ', history: 'ਇਤਿਹਾਸ' },
    sampleCommands: ['Send 500 to my son', 'Call Dr. Sharma', 'Remind me BP medicine 8 PM'],
  },
];

export function getLangPack(code: SupportedLang): LanguagePack {
  return LANGUAGES.find((l) => l.code === code) || LANGUAGES[0];
}
