import type { AgentIntent, ExtractedEntities, SupportedLang } from '../types/agent.js';

type BaseConfirmIntent = Exclude<
  AgentIntent,
  'UNKNOWN' | 'GET_DAILY_SUMMARY' | 'CHECK_BALANCE' | 'SEND_EMAIL' | 'ONLINE_CHAT' | 'GET_NEWS'
>;
type BaseVerifiedIntent = Exclude<
  AgentIntent,
  'UNKNOWN' | 'CHECK_BALANCE' | 'SEND_EMAIL' | 'ONLINE_CHAT' | 'GET_NEWS'
>;

interface LangTemplates {
  confirm: Record<BaseConfirmIntent, (e: ExtractedEntities) => string> & {
    CHECK_BALANCE?: (e: ExtractedEntities) => string;
    SEND_EMAIL?: (e: ExtractedEntities) => string;
  };
  verified: Record<BaseVerifiedIntent, (e: ExtractedEntities, summary: string[]) => string> & {
    CHECK_BALANCE?: (e: ExtractedEntities, summary: string[]) => string;
    SEND_EMAIL?: (e: ExtractedEntities, summary: string[]) => string;
    ONLINE_CHAT?: (e: ExtractedEntities, summary: string[]) => string;
    GET_NEWS?: (e: ExtractedEntities, summary: string[]) => string;
  };
  cancelled: string;
  emptySummary: string;
  summaryPrefix: (items: string[]) => string;
  retryConfirm: (heard: string) => string;
}

const TEMPLATES: Record<SupportedLang, LangTemplates> = {
  'en-IN': {
    confirm: {
      SEND_PAYMENT: (e) => `I will open Google Pay to send ${e.amountInr} rupees to ${e.contactName}. Say Yes to confirm, or Cancel.`,
      MAKE_CALL: (e) => `Should I call ${e.contactName} on ${e.contactPhone}? Say Yes to confirm, or Cancel.`,
      SEND_WHATSAPP: (e) => `Should I open WhatsApp to send "${e.messageText}" to ${e.contactName}? Say Yes to confirm, or Cancel.`,
      CREATE_REMINDER: (e) => `Should I save your reminder: ${e.reminderTitle} for ${e.reminderDueText}? Say Yes to confirm, or Cancel.`,
      ADD_CONTACT: (e) => `Should I save ${e.newContactName} (${e.newContactPhone}) as ${e.newContactRelation || 'Family'}? Say Yes to confirm, or Cancel.`,
      PLAY_YOUTUBE: (e) => `Should I open YouTube for ${e.youtubeQuery}? Say Yes to confirm, or Cancel.`,
      CHECK_BALANCE: () => 'Should I open Google Pay so you can check your bank balance? Say Yes to confirm, or Cancel.',
      SEND_EMAIL: (e) =>
        `Should I open Gmail to send your email "${e.emailSubject || 'Draft Message'}" to ${e.emailTo}? Say Yes to confirm, or Cancel.`,
    },
    verified: {
      SEND_PAYMENT: (e) => `Confirmed and verified. Opening Google Pay to send ${e.amountInr} rupees to ${e.contactName}. Please enter your UPI PIN.`,
      MAKE_CALL: (e) => `Confirmed and verified. Opening phone dialer to call ${e.contactName}.`,
      SEND_WHATSAPP: (e) => `Confirmed and verified. Opening WhatsApp for ${e.contactName}.`,
      SEND_EMAIL: (e) => `Confirmed and verified. Opening Gmail compose to send your email to ${e.emailTo}.`,
      CREATE_REMINDER: (e) => `Confirmed and verified. Reminder saved for ${e.reminderDueText}.`,
      ADD_CONTACT: (e) => `Confirmed and verified. Saved ${e.newContactName} to your contacts.`,
      PLAY_YOUTUBE: (e) => `Opening YouTube for ${e.youtubeQuery}.`,
      CHECK_BALANCE: () => 'Opening Google Pay. Tap Check Bank Balance and enter your UPI PIN.',
      ONLINE_CHAT: (e) => e.chatAnswer || 'Here is your answer.',
      GET_NEWS: (_e, s) => (s.length > 0 ? `Top headlines right now: ${s.slice(0, 3).join('. ')}` : 'Fetched latest headlines.'),
      GET_DAILY_SUMMARY: (_e, s) => (s.length > 0 ? `Here is your summary: ${s.join('. ')}` : 'You have no pending reminders right now.'),
    },
    cancelled: 'Okay, cancelled. Nothing was sent or changed.',
    emptySummary: 'You have no pending reminders right now.',
    summaryPrefix: (s) => `Here is your summary: ${s.join('. ')}`,
    retryConfirm: (heard) => `I heard "${heard}". Please say Yes to confirm, or say Cancel.`,
  },
  'hi-IN': {
    confirm: {
      SEND_PAYMENT: (e) => `क्या मैं ${e.contactName} को ${e.amountInr} रुपये भेजने के लिए Google Pay खोलूँ? हाँ बोलें या कैंसिल करें।`,
      MAKE_CALL: (e) => `क्या मैं ${e.contactName} को कॉल करूँ? हाँ बोलें या कैंसिल करें।`,
      SEND_WHATSAPP: (e) => `क्या मैं ${e.contactName} को व्हाट्सएप पर "${e.messageText}" भेजने के लिए खोलूँ? हाँ बोलें या कैंसिल करें।`,
      CREATE_REMINDER: (e) => `क्या मैं "${e.reminderTitle}" का रिमाइंडर ${e.reminderDueText} के लिए सेव करूँ? हाँ बोलें या कैंसिल करें।`,
      ADD_CONTACT: (e) => `क्या मैं ${e.newContactName} (${e.newContactPhone}) सेव करूँ? हाँ बोलें या कैंसिल करें।`,
      PLAY_YOUTUBE: (e) => `क्या मैं "${e.youtubeQuery}" देखने के लिए यूट्यूब खोलूँ? हाँ बोलें या कैंसिल करें।`,
      CHECK_BALANCE: () => 'क्या मैं बैंक बैलेंस देखने के लिए Google Pay खोलूँ? हाँ बोलें या कैंसिल करें।',
    },
    verified: {
      SEND_PAYMENT: (e) => `सत्यापित हो गया। ${e.contactName} को ${e.amountInr} रुपये भेजने के लिए Google Pay खुल रहा है, कृपया पिन डालें।`,
      MAKE_CALL: (e) => `सत्यापित हो गया। ${e.contactName} को कॉल किया जा रहा है।`,
      SEND_WHATSAPP: (e) => `सत्यापित हो गया। ${e.contactName} के लिए व्हाट्सएप खुल रहा है।`,
      CREATE_REMINDER: (e) => `सत्यापित हो गया। ${e.reminderDueText} के लिए रिमाइंडर सेव हो गया।`,
      ADD_CONTACT: (e) => `सत्यापित हो गया। ${e.newContactName} सेव हो गया।`,
      PLAY_YOUTUBE: (e) => `${e.youtubeQuery} के लिए यूट्यूब खुल रहा है।`,
      CHECK_BALANCE: () => 'Google Pay खुल रहा है, वहाँ अपना बैंक बैलेंस देखें।',
      GET_DAILY_SUMMARY: (_e, s) => (s.length > 0 ? `आज का सारांश: ${s.join('. ')}` : 'अभी कोई बाकी रिमाइंडर नहीं है।'),
    },
    cancelled: 'ठीक है, रद्द कर दिया गया। कोई बदलाव नहीं हुआ।',
    emptySummary: 'अभी कोई बाकी रिमाइंडर नहीं है।',
    summaryPrefix: (s) => `आज का सारांश: ${s.join('. ')}`,
    retryConfirm: (heard) => `मैंने "${heard}" सुना। कृपया हाँ या कैंसिल बोलें।`,
  },
  'ta-IN': {
    confirm: {
      SEND_PAYMENT: (e) => `${e.contactName}-க்கு ${e.amountInr} ரூபாய் அனுப்ப Google Pay திறக்கலாமா? ஆமா அல்லது கேன்சல் சொல்லுங்கள்.`,
      MAKE_CALL: (e) => `${e.contactName}-க்கு போன் பண்ணலாமா? ஆமா அல்லது கேன்சல் சொல்லுங்கள்.`,
      SEND_WHATSAPP: (e) => `${e.contactName}-க்கு "${e.messageText}" என்று வாட்ஸ்அப் திறக்கலாமா? ஆமா அல்லது கேன்சல் சொல்லுங்கள்.`,
      CREATE_REMINDER: (e) => `${e.reminderDueText} மணிக்கு "${e.reminderTitle}" நினைவூட்டல் சேமிக்கலாமா? ஆமா அல்லது கேன்சல் சொல்லுங்கள்.`,
      ADD_CONTACT: (e) => `${e.newContactName} (${e.newContactPhone}) சேமிக்கலாமா? ஆமா அல்லது கேன்சல் சொல்லுங்கள்.`,
      PLAY_YOUTUBE: (e) => `${e.youtubeQuery} பார்க்க யூடியூப் திறக்கலாமா? ஆமா அல்லது கேன்சல் சொல்லுங்கள்.`,
      CHECK_BALANCE: () => 'வங்கி இருப்பு பார்க்க Google Pay திறக்கலாமா? ஆமா அல்லது கேன்சல் சொல்லுங்கள்.',
    },
    verified: {
      SEND_PAYMENT: (e) => `உறுதி செய்யப்பட்டது. ${e.contactName}-க்கு ${e.amountInr} ரூபாய் அனுப்ப Google Pay திறக்கிறது.`,
      MAKE_CALL: (e) => `உறுதி செய்யப்பட்டது. ${e.contactName}-க்கு அழைப்பு செல்கிறது.`,
      SEND_WHATSAPP: (e) => `உறுதி செய்யப்பட்டது. ${e.contactName}-க்கு வாட்ஸ்அப் திறக்கிறது.`,
      CREATE_REMINDER: () => `உறுதி செய்யப்பட்டது. உங்கள் நினைவூட்டல் சேமிக்கப்பட்டது.`,
      ADD_CONTACT: (e) => `உறுதி செய்யப்பட்டது. ${e.newContactName} சேமிக்கப்பட்டது.`,
      PLAY_YOUTUBE: (e) => `${e.youtubeQuery} யூடியூபில் திறக்கிறது.`,
      CHECK_BALANCE: () => 'Google Pay திறக்கிறது. உங்கள் வங்கி இருப்பை பார்க்கவும்.',
      GET_DAILY_SUMMARY: (_e, s) => (s.length > 0 ? `இன்றைய சுருக்கம்: ${s.join('. ')}` : 'தற்போது நினைவூட்டல்கள் இல்லை.'),
    },
    cancelled: 'சரி, ரத்து செய்யப்பட்டது. எதுவும் மாற்றப்படவில்லை.',
    emptySummary: 'தற்போது நினைவூட்டல்கள் இல்லை.',
    summaryPrefix: (s) => `இன்றைய சுருக்கம்: ${s.join('. ')}`,
    retryConfirm: (heard) => `"${heard}" என்று கேட்டேன். ஆமா அல்லது கேன்சல் சொல்லுங்கள்.`,
  },
  'te-IN': {
    confirm: {
      SEND_PAYMENT: (e) => `${e.contactName} కు ${e.amountInr} రూపాయలు పంపడానికి Google Pay తెరవాలా? అవును లేదా క్యాన్సిల్ అని చెప్పండి.`,
      MAKE_CALL: (e) => `${e.contactName} కు కాల్ చేయాలా? అవును లేదా క్యాన్సిల్ చెప్పండి.`,
      SEND_WHATSAPP: (e) => `${e.contactName} కు "${e.messageText}" అని వాట్సాప్ తెరవాలా? అవును లేదా క్యాన్సిల్ చెప్పండి.`,
      CREATE_REMINDER: (e) => `"${e.reminderTitle}" రిమైండర్ ${e.reminderDueText} కోసం సేవ్ చేయాలా? అవును లేదా క్యాన్సిల్ చెప్పండి.`,
      ADD_CONTACT: (e) => `${e.newContactName} (${e.newContactPhone}) సేవ్ చేయాలా? అవును లేదా క్యాన్సిల్ చెప్పండి.`,
      PLAY_YOUTUBE: (e) => `${e.youtubeQuery} కోసం యూట్యూబ్ తెరవాలా? అవును లేదా క్యాన్సిల్ చెప్పండి.`,
    },
    verified: {
      SEND_PAYMENT: (e) => `నిర్ధారించబడింది. ${e.contactName} కు ${e.amountInr} రూపాయలు పంపడానికి Google Pay తెరుచుకుంటోంది.`,
      MAKE_CALL: (e) => `నిర్ధారించబడింది. ${e.contactName} కు కాల్ చేస్తోంది.`,
      SEND_WHATSAPP: (e) => `నిర్ధారించబడింది. ${e.contactName} కోసం వాట్సాప్ తెరుచుకుంటోంది.`,
      CREATE_REMINDER: () => `నిర్ధారించబడింది. మీ రిమైండర్ సేవ్ చేయబడింది.`,
      ADD_CONTACT: (e) => `నిర్ధారించబడింది. ${e.newContactName} సేవ్ చేయబడింది.`,
      PLAY_YOUTUBE: (e) => `${e.youtubeQuery} కోసం యూట్యూబ్ తెరుచుకుంటోంది.`,
      GET_DAILY_SUMMARY: (_e, s) => (s.length > 0 ? `ఈరోజు సారాంశం: ${s.join('. ')}` : 'పెండింగ్ రిమైండర్లు లేవు.'),
    },
    cancelled: 'సరే, రద్దు చేయబడింది. ఏమీ మారలేదు.',
    emptySummary: 'పెండింగ్ రిమైండర్లు లేవు.',
    summaryPrefix: (s) => `ఈరోజు సారాంశం: ${s.join('. ')}`,
    retryConfirm: (heard) => `"${heard}" విన్నాను. దయచేసి అవును లేదా క్యాన్సిల్ చెప్పండి.`,
  },
  'kn-IN': {
    confirm: {
      SEND_PAYMENT: (e) => `${e.contactName} ಅವರಿಗೆ ${e.amountInr} ರೂಪಾಯಿ ಕಳುಹಿಸಲು Google Pay ತೆರೆಯಲಾ? ಹೌದು ಅಥವಾ ಕ್ಯಾನ್ಸಲ್ ಹೇಳಿ.`,
      MAKE_CALL: (e) => `${e.contactName} ಅವರಿಗೆ ಕರೆ ಮಾಡಲಾ? ಹೌದು ಅಥವಾ ಕ್ಯಾನ್ಸಲ್ ಹೇಳಿ.`,
      SEND_WHATSAPP: (e) => `${e.contactName} ಅವರಿಗೆ "${e.messageText}" ಎಂದು ವಾಟ್ಸಾಪ್ ತೆರೆಯಲಾ? ಹೌದು ಅಥವಾ ಕ್ಯಾನ್ಸಲ್ ಹೇಳಿ.`,
      CREATE_REMINDER: (e) => `"${e.reminderTitle}" ರಿಮೈಂಡರ್ ಅನ್ನು ${e.reminderDueText} ಗೆ ಉಳಿಸಲಾ? ಹೌದು ಅಥವಾ ಕ್ಯಾನ್ಸಲ್ ಹೇಳಿ.`,
      ADD_CONTACT: (e) => `${e.newContactName} (${e.newContactPhone}) ಉಳಿಸಲಾ? ಹೌದು ಅಥವಾ ಕ್ಯಾನ್ಸಲ್ ಹೇಳಿ.`,
      PLAY_YOUTUBE: (e) => `${e.youtubeQuery} ಗಾಗಿ ಯೂಟ್ಯೂಬ್ ತೆರೆಯಲಾ? ಹೌದು ಅಥವಾ ಕ್ಯಾನ್ಸಲ್ ಹೇಳಿ.`,
    },
    verified: {
      SEND_PAYMENT: (e) => `ದೃಢೀಕರಿಸಲಾಗಿದೆ. ${e.contactName} ಅವರಿಗೆ ${e.amountInr} ರೂಪಾಯಿ ಕಳುಹಿಸಲು Google Pay ತೆರೆಯುತ್ತಿದೆ.`,
      MAKE_CALL: (e) => `ದೃಢೀಕರಿಸಲಾಗಿದೆ. ${e.contactName} ಅವರಿಗೆ ಕರೆ ಮಾಡಲಾಗುತ್ತಿದೆ.`,
      SEND_WHATSAPP: (e) => `ದೃಢೀಕರಿಸಲಾಗಿದೆ. ${e.contactName} ಅವರಿಗೆ ವಾಟ್ಸಾಪ್ ತೆರೆಯುತ್ತಿದೆ.`,
      CREATE_REMINDER: () => `ದೃಢೀಕರಿಸಲಾಗಿದೆ. ನಿಮ್ಮ ರಿಮೈಂಡರ್ ಉಳಿಸಲಾಗಿದೆ.`,
      ADD_CONTACT: (e) => `ದೃಢೀಕರಿಸಲಾಗಿದೆ. ${e.newContactName} ಉಳಿಸಲಾಗಿದೆ.`,
      PLAY_YOUTUBE: (e) => `${e.youtubeQuery} ಗಾಗಿ ಯೂಟ್ಯೂಬ್ ತೆರೆಯುತ್ತಿದೆ.`,
      GET_DAILY_SUMMARY: (_e, s) => (s.length > 0 ? `ಇಂದಿನ ಸಾರಾಂಶ: ${s.join('. ')}` : 'ಯಾವುದೇ ರಿಮೈಂಡರ್‌ಗಳಿಲ್ಲ.'),
    },
    cancelled: 'ಸರಿ, ರದ್ದುಮಾಡಲಾಗಿದೆ. ಏನೂ ಬದಲಾಗಿಲ್ಲ.',
    emptySummary: 'ಯಾವುದೇ ರಿಮೈಂಡರ್‌ಗಳಿಲ್ಲ.',
    summaryPrefix: (s) => `ಇಂದಿನ ಸಾರಾಂಶ: ${s.join('. ')}`,
    retryConfirm: (heard) => `"${heard}" ಕೇಳಿಸಿತು. ದಯವಿಟ್ಟು ಹೌದು ಅಥವಾ ಕ್ಯಾನ್ಸಲ್ ಹೇಳಿ.`,
  },
  'ml-IN': {
    confirm: {
      SEND_PAYMENT: (e) => `${e.contactName}-ന് ${e.amountInr} രൂപ അയക്കാൻ Google Pay തുറക്കട്ടെ? അതെ അല്ലെങ്കിൽ ക്യാൻസൽ എന്ന് പറയൂ.`,
      MAKE_CALL: (e) => `${e.contactName}-നെ വിളിക്കട്ടെ? അതെ അല്ലെങ്കിൽ ക്യാൻസൽ പറയൂ.`,
      SEND_WHATSAPP: (e) => `${e.contactName}-ന് "${e.messageText}" എന്ന് വാട്സ്ആപ്പ് തുറക്കട്ടെ? അതെ അല്ലെങ്കിൽ ക്യാൻസൽ പറയൂ.`,
      CREATE_REMINDER: (e) => `"${e.reminderTitle}" ഓർമ്മപ്പെടുത്തൽ ${e.reminderDueText}-ന് സേവ് ചെയ്യട്ടെ? അതെ അല്ലെങ്കിൽ ക്യാൻസൽ പറയൂ.`,
      ADD_CONTACT: (e) => `${e.newContactName} (${e.newContactPhone}) സേവ് ചെയ്യട്ടെ? അതെ അല്ലെങ്കിൽ ക്യാൻസൽ പറയൂ.`,
      PLAY_YOUTUBE: (e) => `${e.youtubeQuery} കാണാൻ യൂട്യൂബ് തുറക്കട്ടെ? അതെ അല്ലെങ്കിൽ ക്യാൻസൽ പറയൂ.`,
    },
    verified: {
      SEND_PAYMENT: (e) => `സ്ഥിരീകരിച്ചു. ${e.contactName}-ന് ${e.amountInr} രൂപ അയക്കാൻ Google Pay തുറക്കുന്നു.`,
      MAKE_CALL: (e) => `സ്ഥിരീകരിച്ചു. ${e.contactName}-നെ വിളിക്കുന്നു.`,
      SEND_WHATSAPP: (e) => `സ്ഥിരീകരിച്ചു. ${e.contactName}-ന് വാട്സ്ആപ്പ് തുറക്കുന്നു.`,
      CREATE_REMINDER: () => `സ്ഥിരീകരിച്ചു. ഓർമ്മപ്പെടുത്തൽ സേവ് ചെയ്തു.`,
      ADD_CONTACT: (e) => `സ്ഥിരീകരിച്ചു. ${e.newContactName} സേവ് ചെയ്തു.`,
      PLAY_YOUTUBE: (e) => `${e.youtubeQuery} യൂട്യൂബിൽ തുറക്കുന്നു.`,
      GET_DAILY_SUMMARY: (_e, s) => (s.length > 0 ? `ഇന്നത്തെ സംഗ്രഹം: ${s.join('. ')}` : 'ഓർമ്മപ്പെടുത്തലുകൾ ഒന്നുമില്ല.'),
    },
    cancelled: 'ശരി, റദ്ദാക്കി. ഒന്നും മാറ്റിയിട്ടില്ല.',
    emptySummary: 'ഓർമ്മപ്പെടുത്തലുകൾ ഒന്നുമില്ല.',
    summaryPrefix: (s) => `ഇന്നത്തെ സംഗ്രഹം: ${s.join('. ')}`,
    retryConfirm: (heard) => `"${heard}" എന്ന് കേട്ടു. ദയവായി അതെ അല്ലെങ്കിൽ ക്യാൻസൽ പറയൂ.`,
  },
  'mr-IN': {
    confirm: {
      SEND_PAYMENT: (e) => `${e.contactName} यांना ${e.amountInr} रुपये पाठवण्यासाठी Google Pay उघडू का? हो बोला किंवा रद्द करा.`,
      MAKE_CALL: (e) => `${e.contactName} यांना फोन करू का? हो बोला किंवा रद्द करा.`,
      SEND_WHATSAPP: (e) => `${e.contactName} यांना व्हॉट्सअॅपवर "${e.messageText}" पाठवण्यासाठी उघडू का? हो बोला किंवा रद्द करा.`,
      CREATE_REMINDER: (e) => `"${e.reminderTitle}" ची आठवण ${e.reminderDueText} साठी सेव्ह करू का? हो बोला किंवा रद्द करा.`,
      ADD_CONTACT: (e) => `${e.newContactName} (${e.newContactPhone}) सेव्ह करू का? हो बोला किंवा रद्द करा.`,
      PLAY_YOUTUBE: (e) => `${e.youtubeQuery} पाहण्यासाठी यूट्यूब उघडू का? हो बोला किंवा रद्द करा.`,
    },
    verified: {
      SEND_PAYMENT: (e) => `खात्री झाली. ${e.contactName} यांना ${e.amountInr} रुपये पाठवण्यासाठी Google Pay उघडत आहे.`,
      MAKE_CALL: (e) => `खात्री झाली. ${e.contactName} यांना कॉल करत आहे.`,
      SEND_WHATSAPP: (e) => `खात्री झाली. ${e.contactName} साठी व्हॉट्सअॅप उघडत आहे.`,
      CREATE_REMINDER: () => `खात्री झाली. तुमचे रिमाइंडर सेव्ह केले आहे.`,
      ADD_CONTACT: (e) => `खात्री झाली. ${e.newContactName} सेव्ह केले.`,
      PLAY_YOUTUBE: (e) => `${e.youtubeQuery} साठी यूट्यूब उघडत आहे.`,
      GET_DAILY_SUMMARY: (_e, s) => (s.length > 0 ? `आजचा सारांश: ${s.join('. ')}` : 'कोणतेही बाकी रिमाइंडर नाही.'),
    },
    cancelled: 'ठीक आहे, रद्द केले. काहीही बदलले नाही.',
    emptySummary: 'कोणतेही बाकी रिमाइंडर नाही.',
    summaryPrefix: (s) => `आजचा सारांश: ${s.join('. ')}`,
    retryConfirm: (heard) => `"${heard}" ऐकले. कृपया हो किंवा रद्द बोला.`,
  },
  'bn-IN': {
    confirm: {
      SEND_PAYMENT: (e) => `${e.contactName}-কে ${e.amountInr} টাকা পাঠাতে Google Pay খুলব? হ্যাঁ বলুন বা ক্যানসেল করুন।`,
      MAKE_CALL: (e) => `${e.contactName}-কে কল করব? হ্যাঁ বলুন বা ক্যানসেল করুন।`,
      SEND_WHATSAPP: (e) => `${e.contactName}-কে হোয়াটসঅ্যাপে "${e.messageText}" পাঠাতে খুলব? হ্যাঁ বলুন বা ক্যানসেল করুন।`,
      CREATE_REMINDER: (e) => `${e.reminderDueText}-এর জন্য "${e.reminderTitle}" রিমাইন্ডার সেভ করব? হ্যাঁ বলুন বা ক্যানসেল করুন।`,
      ADD_CONTACT: (e) => `${e.newContactName} (${e.newContactPhone}) সেভ করব? হ্যাঁ বলুন বা ক্যানসেল করুন।`,
      PLAY_YOUTUBE: (e) => `${e.youtubeQuery} দেখতে ইউটিউব খুলব? হ্যাঁ বলুন বা ক্যানসেল করুন।`,
    },
    verified: {
      SEND_PAYMENT: (e) => `নিশ্চিত হয়েছে। ${e.contactName}-কে ${e.amountInr} টাকা পাঠাতে Google Pay খুলছে।`,
      MAKE_CALL: (e) => `নিশ্চিত হয়েছে। ${e.contactName}-কে কল করা হচ্ছে।`,
      SEND_WHATSAPP: (e) => `নিশ্চিত হয়েছে। ${e.contactName}-এর জন্য হোয়াটসঅ্যাপ খুলছে।`,
      CREATE_REMINDER: () => `নিশ্চিত হয়েছে। আপনার রিমাইন্ডার সেভ হয়েছে।`,
      ADD_CONTACT: (e) => `নিশ্চিত হয়েছে। ${e.newContactName} সেভ হয়েছে।`,
      PLAY_YOUTUBE: (e) => `${e.youtubeQuery}-এর জন্য ইউটিউব খুলছে।`,
      GET_DAILY_SUMMARY: (_e, s) => (s.length > 0 ? `আজকের সারাংশ: ${s.join('. ')}` : 'কোনো বাকি রিমাইন্ডার নেই।'),
    },
    cancelled: 'ঠিক আছে, বাতিল করা হয়েছে।',
    emptySummary: 'কোনো বাকি রিমাইন্ডার নেই।',
    summaryPrefix: (s) => `আজকের সারাংশ: ${s.join('. ')}`,
    retryConfirm: (heard) => `"${heard}" শুনেছি। অনুগ্রহ করে হ্যাঁ বা ক্যানসেল বলুন।`,
  },
  'gu-IN': {
    confirm: {
      SEND_PAYMENT: (e) => `શું હું ${e.contactName} ને ${e.amountInr} રૂપિયા મોકલવા Google Pay ખોલું? હા બોલો અથવા કેન્સલ કરો.`,
      MAKE_CALL: (e) => `શું હું ${e.contactName} ને કોલ કરું? હા બોલો અથવા કેન્સલ કરો.`,
      SEND_WHATSAPP: (e) => `શું હું ${e.contactName} ને વોટ્સએપ પર "${e.messageText}" મોકલવા ખોલું? હા બોલો અથવા કેન્સલ કરો.`,
      CREATE_REMINDER: (e) => `શું હું ${e.reminderDueText} માટે "${e.reminderTitle}" રિમાઇન્ડર સેવ કરું? હા બોલો અથવા કેન્સલ કરો.`,
      ADD_CONTACT: (e) => `શું હું ${e.newContactName} (${e.newContactPhone}) સેવ કરું? હા બોલો અથવા કેન્સલ કરો.`,
      PLAY_YOUTUBE: (e) => `શું હું ${e.youtubeQuery} જોવા માટે યુટ્યુબ ખોલું? હા બોલો અથવા કેન્સલ કરો.`,
    },
    verified: {
      SEND_PAYMENT: (e) => `પુષ્ટિ થઈ ગઈ. ${e.contactName} ને ${e.amountInr} રૂપિયા મોકલવા Google Pay ખૂલી રહ્યું છે.`,
      MAKE_CALL: (e) => `પુષ્ટિ થઈ ગઈ. ${e.contactName} ને કોલ થઈ રહ્યો છે.`,
      SEND_WHATSAPP: (e) => `પુષ્ટિ થઈ ગઈ. ${e.contactName} માટે વોટ્સએપ ખૂલી રહ્યું છે.`,
      CREATE_REMINDER: () => `પુષ્ટિ થઈ ગઈ. તમારું રિમાઇન્ડર સેવ થઈ ગયું છે.`,
      ADD_CONTACT: (e) => `પુષ્ટિ થઈ ગઈ. ${e.newContactName} સેવ થઈ ગયું.`,
      PLAY_YOUTUBE: (e) => `${e.youtubeQuery} માટે યુટ્યુબ ખૂલી રહ્યું છે.`,
      GET_DAILY_SUMMARY: (_e, s) => (s.length > 0 ? `આજનો સારાંશ: ${s.join('. ')}` : 'કોઈ બાકી રિમાઇન્ડર નથી.'),
    },
    cancelled: 'ઠીક છે, રદ કરવામાં આવ્યું છે.',
    emptySummary: 'કોઈ બાકી રિમાઇન્ડર નથી.',
    summaryPrefix: (s) => `આજનો સારાંશ: ${s.join('. ')}`,
    retryConfirm: (heard) => `મેં "${heard}" સાંભળ્યું. કૃપા કરીને હા અથવા કેન્સલ બોલો.`,
  },
  'pa-IN': {
    confirm: {
      SEND_PAYMENT: (e) => `ਕੀ ਮੈਂ ${e.contactName} ਨੂੰ ${e.amountInr} ਰੁਪਏ ਭੇਜਣ ਲਈ Google Pay ਖੋਲ੍ਹਾਂ? ਹਾਂ ਬੋਲੋ ਜਾਂ ਕੈਂਸਲ ਕਰੋ।`,
      MAKE_CALL: (e) => `ਕੀ ਮੈਂ ${e.contactName} ਨੂੰ ਕਾਲ ਕਰਾਂ? ਹਾਂ ਬੋਲੋ ਜਾਂ ਕੈਂਸਲ ਕਰੋ।`,
      SEND_WHATSAPP: (e) => `ਕੀ ਮੈਂ ${e.contactName} ਨੂੰ ਵਟਸਐਪ ਤੇ "${e.messageText}" ਭੇਜਣ ਲਈ ਖੋਲ੍ਹਾਂ? ਹਾਂ ਬੋਲੋ ਜਾਂ ਕੈਂਸਲ ਕਰੋ।`,
      CREATE_REMINDER: (e) => `ਕੀ ਮੈਂ ${e.reminderDueText} ਲਈ "${e.reminderTitle}" ਰੀਮਾਈਂਡਰ ਸੇਵ ਕਰਾਂ? ਹਾਂ ਬੋਲੋ ਜਾਂ ਕੈਂਸਲ ਕਰੋ।`,
      ADD_CONTACT: (e) => `ਕੀ ਮੈਂ ${e.newContactName} (${e.newContactPhone}) ਸੇਵ ਕਰਾਂ? ਹਾਂ ਬੋਲੋ ਜਾਂ ਕੈਂਸਲ ਕਰੋ।`,
      PLAY_YOUTUBE: (e) => `ਕੀ ਮੈਂ ${e.youtubeQuery} ਦੇਖਣ ਲਈ ਯੂਟਿਊਬ ਖੋਲ੍ਹਾਂ? ਹਾਂ ਬੋਲੋ ਜਾਂ ਕੈਂਸਲ ਕਰੋ।`,
    },
    verified: {
      SEND_PAYMENT: (e) => `ਪੁਸ਼ਟੀ ਹੋ ਗਈ। ${e.contactName} ਨੂੰ ${e.amountInr} ਰੁਪਏ ਭੇਜਣ ਲਈ Google Pay ਖੁੱਲ੍ਹ ਰਿਹਾ ਹੈ।`,
      MAKE_CALL: (e) => `ਪੁਸ਼ਟੀ ਹੋ ਗਈ। ${e.contactName} ਨੂੰ ਕਾਲ ਕੀਤੀ ਜਾ ਰਹੀ ਹੈ।`,
      SEND_WHATSAPP: (e) => `ਪੁਸ਼ਟੀ ਹੋ ਗਈ। ${e.contactName} ਲਈ ਵਟਸਐਪ ਖੁੱਲ੍ਹ ਰਿਹਾ ਹੈ।`,
      CREATE_REMINDER: () => `ਪੁਸ਼ਟੀ ਹੋ ਗਈ। ਤੁਹਾਡਾ ਰੀਮਾਈਂਡਰ ਸੇਵ ਹੋ ਗਿਆ ਹੈ।`,
      ADD_CONTACT: (e) => `ਪੁਸ਼ਟੀ ਹੋ ਗਈ। ${e.newContactName} ਸੇਵ ਹੋ ਗਿਆ।`,
      PLAY_YOUTUBE: (e) => `${e.youtubeQuery} ਲਈ ਯੂਟਿਊਬ ਖੁੱਲ੍ਹ ਰਿਹਾ ਹੈ।`,
      GET_DAILY_SUMMARY: (_e, s) => (s.length > 0 ? `ਅੱਜ ਦਾ ਸਾਰ: ${s.join('. ')}` : 'ਕੋਈ ਬਾਕੀ ਰੀਮਾਈਂਡਰ ਨਹੀਂ ਹੈ।'),
    },
    cancelled: 'ਠੀਕ ਹੈ, ਰੱਦ ਕਰ ਦਿੱਤਾ ਗਿਆ ਹੈ।',
    emptySummary: 'ਕੋਈ ਬਾਕੀ ਰੀਮਾਈਂਡਰ ਨਹੀਂ ਹੈ।',
    summaryPrefix: (s) => `ਅੱਜ ਦਾ ਸਾਰ: ${s.join('. ')}`,
    retryConfirm: (heard) => `ਮੈਂ "${heard}" ਸੁਣਿਆ। ਕਿਰਪਾ ਕਰਕੇ ਹਾਂ ਜਾਂ ਕੈਂਸਲ ਬੋਲੋ।`,
  },
};

export function getConfirmationText(lang: SupportedLang, intent: AgentIntent, entities: ExtractedEntities): string {
  const dict = TEMPLATES[lang] ?? TEMPLATES['en-IN'];
  if (intent === 'CHECK_BALANCE') {
    return dict.confirm.CHECK_BALANCE?.(entities) || TEMPLATES['en-IN'].confirm.CHECK_BALANCE!(entities);
  }
  if (intent === 'SEND_EMAIL') {
    return dict.confirm.SEND_EMAIL?.(entities) || TEMPLATES['en-IN'].confirm.SEND_EMAIL!(entities);
  }
  if (
    intent === 'SEND_PAYMENT' ||
    intent === 'MAKE_CALL' ||
    intent === 'SEND_WHATSAPP' ||
    intent === 'CREATE_REMINDER' ||
    intent === 'ADD_CONTACT' ||
    intent === 'PLAY_YOUTUBE'
  ) {
    return dict.confirm[intent](entities);
  }
  return TEMPLATES['en-IN'].confirm.MAKE_CALL(entities);
}

export function getVerifiedText(
  lang: SupportedLang,
  intent: AgentIntent,
  entities: ExtractedEntities,
  summaryLines: string[] = []
): string {
  const dict = TEMPLATES[lang] ?? TEMPLATES['en-IN'];
  if (intent === 'CHECK_BALANCE' || intent === 'SEND_EMAIL' || intent === 'ONLINE_CHAT' || intent === 'GET_NEWS') {
    const fn = dict.verified[intent] || TEMPLATES['en-IN'].verified[intent];
    return fn ? fn(entities, summaryLines) : 'Done.';
  }
  if (intent !== 'UNKNOWN') {
    return dict.verified[intent](entities, summaryLines);
  }
  return 'Done.';
}

export function getCancelledText(lang: SupportedLang): string {
  return (TEMPLATES[lang] ?? TEMPLATES['en-IN']).cancelled;
}

export function getRetryConfirmText(lang: SupportedLang, heard: string): string {
  return (TEMPLATES[lang] ?? TEMPLATES['en-IN']).retryConfirm(heard);
}
