import { pipeline } from '@huggingface/transformers';
import type {
  AgentIntent,
  ContactRecord,
  ExtractedEntities,
  ReminderCategory,
  SupportedLang,
} from '../types/agent.js';

const MODEL_ID = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';

type FeatureExtractor = (
  text: string | string[],
  options?: { pooling?: 'mean' | 'none' | 'cls'; normalize?: boolean }
) => Promise<{ data: ArrayLike<number>; dims: number[] }>;

let extractorPromise: Promise<FeatureExtractor | null> | null = null;
let anchorEmbeddings: Record<Exclude<AgentIntent, 'UNKNOWN'>, number[][]> | null = null;
let onnxReady = false;
let onnxError: string | null = null;

/**
 * Multilingual intent prototype utterances used by the ONNX semantic model
 * across English, Hindi/Hinglish, Tamil/Tanglish, Telugu, Kannada, Malayalam,
 * Marathi, Bengali, Gujarati, and Punjabi.
 */
const INTENT_ANCHORS: Record<Exclude<AgentIntent, 'UNKNOWN'>, string[]> = {
  SEND_PAYMENT: [
    'Send 500 rupees to my son on Google Pay or UPI',
    'Pay electricity bill 450 rupees via UPI',
    'Transfer money to daughter GPay',
    'Priya ko 500 rupaye bhejo',
    'Bete ko paise transfer karo GPay se',
    'En paiyanuku 500 rubai anuppu',
    'पैसे भेजो यूपीआई बिल भरो',
    'பணம் அனுப்பு கரண்ட் பில் கட்டு',
    'డబ్బులు పంపించు కరెంట్ బిల్లు కట్టు',
    'ಹಣ ಕಳುಹಿಸು ಕರೆಂಟ್ ಬಿಲ್ ಕಟ್ಟು',
    'പണം അയക്കൂ ബിൽ അടയ്ക്കൂ',
    'पैसे पाठव वीज बिल भर',
    'টাকা পাঠাও ইলেকট্রিক বিল দাও',
    'પૈસા મોકલો લાઇટ બિલ ભરો',
    'ਪੈਸੇ ਭੇਜੋ ਬਿਜਲੀ ਦਾ ਬਿੱਲ ਭਰੋ',
  ],
  MAKE_CALL: [
    'Call my daughter on the phone',
    'Ring Dr. Sharma right now',
    'Dial Karthik phone number',
    'Beti ko phone lagao call karo',
    'En ponnuku call pannu phone podu',
    'Doctor ko call milao',
    'फोन लगाओ कॉल करो',
    'போன் பண்ணு கால் செய்',
    'ఫోన్ చేయి కాల్ చెయ్యి',
    'ಫೋನ್ ಮಾಡು ಕಾಲ್ ಮಾಡು',
    'ഫോൺ ചെയ്യൂ വിളിക്കൂ',
    'फोन लाव कॉल कर',
    'ফোন করো কল করো',
    'ફોન લગાવો કોલ કરો',
    'ਫੋਨ ਲਗਾਓ ਕਾਲ ਕਰੋ',
  ],
  SEND_WHATSAPP: [
    'Send WhatsApp message to Priya saying I reached safely',
    'Message my son on WhatsApp I took my medicine',
    'WhatsApp Karthik to call me back',
    'Priya ko WhatsApp message bhejo',
    'Bete ko WhatsApp pe likho main ghar pahunch gaya',
    'Priya-ku WhatsApp anuppu nalla irukken',
    'व्हाट्सएप पर मैसेज भेजो',
    'வாட்ஸ்அப் மெசேஜ் அனுப்பு',
    'వాట్సాప్ మెసేజ్ పంపించు',
    'ವಾಟ್ಸಾಪ್ ಮೆಸೇಜ್ ಕಳುಹಿಸು',
    'വാട്സ്ആപ്പ് മെസ്സേജ് അയക്കൂ',
    'व्हॉट्सअॅप मेसेज पाठव',
    'হোয়াটসঅ্যাপ মেসেজ পাঠাও',
    'વોટ્સએપ મેસેજ મોકલો',
    'ਵਟਸਐਪ ਸੁਨੇਹਾ ਭੇਜੋ',
  ],
  CREATE_REMINDER: [
    'Remind me to take BP medicine at 8 PM',
    'Set an alarm or reminder for electricity bill tomorrow',
    'Do not let me forget to take my tablets after dinner',
    'Raat 8 baje dawai lene ki yaad dilana',
    'Naalai kaalai marundhu saapida remind pannu',
    'दवाई खाने की याद दिलाना रिमाइंडर लगाओ',
    'மருந்து சாப்பிட நினைவூட்டு',
    'మందులు వేసుకోవాలని గుర్తు చేయి',
    'ಮಾತ್ರೆ ತೆಗೆದುಕೊಳ್ಳಲು ನೆನಪಿಸು',
    'മരുന്ന് കഴിക്കാൻ ഓർമ്മിപ്പിക്കൂ',
    'औषध घेण्याची आठवण करून दे',
    'ওষুধ খাওয়ার কথা মনে করিয়ে দিও',
    'દવા લેવાનું યાદ અપાવજો',
    'ਦਵਾਈ ਖਾਣ ਦੀ ਯਾਦ ਦਿਵਾਓ',
  ],
  ADD_CONTACT: [
    'Save new contact Meena phone 9840055667 relation Sister',
    'Add family contact Ramesh number 9876543210',
    'Naya number save karo contact add karo',
    'Pudhu contact save pannu phone number',
    'नया नंबर सेव करो कॉन्टैक्ट जोड़ो',
    'புதிய தொடர்பு சேமி',
    'కొత్త నంబర్ సేవ్ చేయి',
    'ಹೊಸ ನಂಬರ್ ಸೇವ್ ಮಾಡು',
  ],
  PLAY_YOUTUBE: [
    'Open YouTube and play Hanuman Chalisa',
    'Play devotional songs or cooking video on YouTube',
    'Watch Tamil old songs on YouTube',
    'YouTube pe bhajan chalao video dikhao',
    'YouTube-la devotional paatu podu',
    'यूट्यूब पर वीडियो चलाओ गाना बजाओ',
    'யூடியூபில் பாடல் போடு',
    'యూట్యూబ్‌లో వీడియో ప్లే చేయి',
    'ಯೂಟ್ಯೂಬ್‌ನಲ್ಲಿ ಹಾಡು ಹಾಕು',
    'യൂട്യൂബിൽ പാട്ട് വെക്കൂ',
    'यूट्यूबवर गाणे लाव',
    'ইউটিউবে গান চালাও',
    'યુટ્યુબ પર વિડિયો ચલાવો',
    'ਯੂਟਿਊਬ ਤੇ ਗੀਤ ਚਲਾਓ',
  ],
  GET_DAILY_SUMMARY: [
    'What are my pending reminders today',
    'Check my schedule and recent actions',
    'Read my reminders for today',
    'Aaj ke reminders aur hisaab batao',
    'Inniku enna reminders irukku sollu',
    'आज के रिमाइंडर बताओ',
    'இன்றைய நினைவூட்டல்கள் சொல்லு',
    'ఈరోజు రిమైండర్లు చెప్పు',
    'ಇಂದಿನ ನೆನಪುಗಳನ್ನು ಹೇಳು',
    'ഇന്നത്തെ ഓർമ്മപ്പെടുത്തലുകൾ പറയൂ',
  ],
  CHECK_BALANCE: [
    'Check my bank balance in Google Pay',
    'How much balance is in my bank account',
    'Mera bank balance check karo',
    'En bank balance evvalavu irukku check pannu',
    'मेरा बैंक बैलेंस चेक करो',
    'என் வங்கி இருப்பு பார்',
  ],
  SEND_EMAIL: [
    'Write and send a detailed email on Gmail',
    'Compose an email to my manager about the update',
    'Draft a formal mail in Gmail',
  ],
  GET_NEWS: [
    'Read today top news headlines from India',
    'What is the latest news today',
  ],
  ONLINE_CHAT: [
    'Explain how something works or answer a general question',
    'Help me write, plan, or brainstorm ideas',
  ],
};

const CONFIRM_WORDS = [
  'yes', 'yeah', 'yep', 'confirm', 'ok', 'okay', 'sure', 'proceed', 'do it', 'send it',
  'haan', 'ha', 'ji', 'theek hai', 'thik hai', 'karo', 'bhejo', 'हां', 'हाँ', 'जी', 'ठीक है',
  'aama', 'aamam', 'sari', 'seri', 'pannu', 'anuppu', 'ஆமா', 'சரி',
  'avunu', 'sare', 'ಹೌದು', 'ಸರಿ', 'അതെ', 'ശരി', 'हो', 'হ্যাঁ', 'હા', 'ਹਾਂ',
];

const CANCEL_WORDS = [
  'no', 'nope', 'cancel', 'stop', 'abort', 'dont', "don't", 'never mind',
  'nahi', 'na', 'mat karo', 'ruko', 'band karo', 'नहीं', 'रुको', 'रद्द',
  'venda', 'vendam', 'illa', 'niruthu', 'வேண்டாம்', 'இல்லை',
  'vaddu', 'ಬೇಡ', 'വേണ്ട', 'नको', 'না', 'ના', 'ਨਹੀਂ',
];

const INTENT_KEYWORDS: Record<Exclude<AgentIntent, 'UNKNOWN'>, string[]> = {
  SEND_PAYMENT: ['pay', 'send', 'transfer', 'upi', 'gpay', 'google pay', 'phonepe', 'rupee', 'rupees', 'rs', '₹', 'bill', 'bhejo', 'bhugtan', 'anuppu', 'kattu', 'pampu', 'kalisi', 'भेजो', 'பணம்', 'కట్టు', 'ಕಳುಹಿಸು', 'അയക്കൂ', 'पाठव', 'পাঠাও', 'મોકલો', 'ਭੇਜੋ'],
  CHECK_BALANCE: ['balance', 'bank balance', 'account balance', 'khata', 'बैलेंस', 'வங்கி இருப்பு', 'ಬ್ಯಾಲೆನ್ಸ್', 'బ్యాలెన్స్'],
  MAKE_CALL: ['call', 'dial', 'ring', 'phone', 'lagao', 'milao', 'pannu', 'podu', 'cheyi', 'कॉल', 'फोन', 'போன்', 'கால்', 'ఫోన్', 'ಫೋನ್', 'ഫോൺ', 'लाव', 'ফোন', 'કોલ', 'ਕਾਲ'],
  SEND_WHATSAPP: ['whatsapp', 'message', 'msg', 'text', 'likho', 'batao', 'bol', 'मैसेज', 'व्हाट्सएप', 'மெசேஜ்', 'வாட்ஸ்அப்', 'వాట్సాప్', 'ವಾಟ್ಸಾಪ್', 'വാട്സ്ആപ്പ്', 'व्हॉट्सअॅप', 'হোয়াটসঅ্যাপ', 'વોટ્સએપ', 'ਵਟਸਐਪ'],
  CREATE_REMINDER: ['remind', 'reminder', 'alarm', 'alert', 'medicine', 'tablet', 'pill', 'dawai', 'marundhu', 'yaad', 'ninaivu', 'याद', 'दवाई', 'நினைவூட்டு', 'மருந்து', 'గుర్తు', 'ನೆನಪಿಸು', 'ഓർമ്മിപ്പിക്കൂ', 'आठवण', 'মনে', 'યાદ', 'ਯਾਦ'],
  ADD_CONTACT: ['save contact', 'add contact', 'new contact', 'save number', 'add number', 'naya number', 'सेव करो', 'சேமி', 'సేవ్', 'ಸೇವ್'],
  PLAY_YOUTUBE: ['youtube', 'yt', 'video', 'song', 'songs', 'bhajan', 'chalisa', 'play', 'watch', 'chalao', 'bajao', 'podu', 'यूट्यूब', 'யூடியூப்', 'యూట್ಯೂಬ್', 'ಯೂಟ್ಯೂಬ್', 'യൂട್ಯൂബ്', 'यूट्यूबवर', 'ইউটিউবে', 'યુટ્યુબ', 'ਯੂਟਿਊਬ'],
  GET_DAILY_SUMMARY: ['summary', 'pending', 'reminders', 'schedule', 'today', 'history', 'hisaab', 'aaj', 'inniku', 'आज', 'இன்று', 'बताओ', 'சொல்லு', 'ఈరోజు', 'ಇಂದಿನ', 'ഇന്നത്തെ'],
  SEND_EMAIL: ['email', 'gmail', 'e-mail', 'mail', 'compose email', 'draft email', 'ईमेल', 'மின்னஞ்சல்'],
  GET_NEWS: ['news', 'headlines', 'breaking news', 'samachar', 'செய்தி', 'समाचार'],
  ONLINE_CHAT: ['explain', 'what is', 'who is', 'how does', 'why does', 'help me write', 'ideas'],
};

const INDIC_ZERO_CODES = [
  0x0966, // Devanagari (Hindi / Marathi)
  0x0be6, // Tamil
  0x0c66, // Telugu
  0x0ce6, // Kannada
  0x0d66, // Malayalam
  0x09e6, // Bengali
  0x0ae6, // Gujarati
  0x0a66, // Gurmukhi (Punjabi)
];

export function normalizeIndicDigits(input: string): string {
  let out = '';
  for (const ch of input) {
    const code = ch.charCodeAt(0);
    let replaced = ch;
    for (const zero of INDIC_ZERO_CODES) {
      if (code >= zero && code <= zero + 9) {
        replaced = String(code - zero);
        break;
      }
    }
    out += replaced;
  }
  return out;
}

export function getOnnxStatus() {
  return {
    ready: onnxReady,
    model: MODEL_ID,
    error: onnxError,
  };
}

function dotSimilarity(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let sum = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    sum += a[i] * b[i];
  }
  return sum;
}

async function embedText(extractor: FeatureExtractor, text: string): Promise<number[]> {
  const result = await extractor(text, { pooling: 'mean', normalize: true });
  return Array.from(result.data);
}

export async function initOnnxModel(): Promise<FeatureExtractor | null> {
  if (extractorPromise) return extractorPromise;

  extractorPromise = (async () => {
    try {
      const extractor = (await pipeline('feature-extraction', MODEL_ID, {
        dtype: 'q8',
      })) as unknown as FeatureExtractor;

      const builtAnchors = {} as Record<Exclude<AgentIntent, 'UNKNOWN'>, number[][]>;
      for (const [intent, phrases] of Object.entries(INTENT_ANCHORS) as Array<
        [Exclude<AgentIntent, 'UNKNOWN'>, string[]]
      >) {
        builtAnchors[intent] = [];
        for (const phrase of phrases) {
          builtAnchors[intent].push(await embedText(extractor, phrase));
        }
      }

      anchorEmbeddings = builtAnchors;
      onnxReady = true;
      onnxError = null;
      console.log(`ONNX model ready: ${MODEL_ID}`);
      return extractor;
    } catch (err) {
      onnxReady = false;
      onnxError = err instanceof Error ? err.message : 'Failed to load ONNX model';
      console.warn('ONNX model load fallback (lexical mode active):', onnxError);
      return null;
    }
  })();

  return extractorPromise;
}

export function detectLanguage(text: string, preferredLang?: SupportedLang): SupportedLang {
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta-IN';
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te-IN';
  if (/[\u0C80-\u0CFF]/.test(text)) return 'kn-IN';
  if (/[\u0D00-\u0D7F]/.test(text)) return 'ml-IN';
  if (/[\u0980-\u09FF]/.test(text)) return 'bn-IN';
  if (/[\u0A80-\u0AFF]/.test(text)) return 'gu-IN';
  if (/[\u0A00-\u0A7F]/.test(text)) return 'pa-IN';
  if (/[\u0900-\u097F]/.test(text)) {
    return preferredLang === 'mr-IN' ? 'mr-IN' : 'hi-IN';
  }

  const lower = text.toLowerCase();
  if (/\b(bhejo|lagao|yaad|dawai|rupaye|bete|beti|kal|aaj|chalao|karo|paise|haan|nahi)\b/.test(lower)) {
    return 'hi-IN';
  }
  if (/\b(anuppu|pannu|podu|marundhu|naalai|ninaivu|paiyan|ponnu|inniku|aama|venda)\b/.test(lower)) {
    return 'ta-IN';
  }
  if (/\b(pampu|cheyi|cheppu|kattu)\b/.test(lower)) return 'te-IN';
  if (/\b(maadu|kaluhisu|helu)\b/.test(lower)) return 'kn-IN';
  return preferredLang || 'en-IN';
}

export function isConfirmationPhrase(text: string): boolean {
  const clean = text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').trim();
  if (!clean) return false;
  return CONFIRM_WORDS.some((w) => clean === w || clean.split(/\s+/).includes(w));
}

export function isCancelPhrase(text: string): boolean {
  const clean = text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').trim();
  if (!clean) return false;
  return CANCEL_WORDS.some((w) => clean === w || clean.split(/\s+/).includes(w));
}

const NUMBER_WORDS: Record<string, number> = {
  fifty: 50,
  pachas: 50,
  hundred: 100,
  sau: 100,
  nooru: 100,
  'two hundred': 200,
  'do sau': 200,
  'three hundred': 300,
  'four hundred': 400,
  'five hundred': 500,
  'paanch sau': 500,
  'panch sau': 500,
  ainooru: 500,
  thousand: 1000,
  hazaar: 1000,
  hazar: 1000,
  aayiram: 1000,
  'two thousand': 2000,
  'do hazaar': 2000,
};

export function extractPhoneNumber(rawText: string): string | undefined {
  const normalized = normalizeIndicDigits(rawText).replace(/(\d)[\s-]+(?=\d)/g, '$1');
  const match = normalized.match(/(?:\+?91)?([6-9]\d{9})\b/);
  if (!match) return undefined;
  return `+91${match[1]}`;
}

export function extractEmailAddress(rawText: string): string | undefined {
  const match = rawText.match(/\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/);
  return match?.[0];
}

export function extractAmountInr(rawText: string): number | undefined {
  const normalized = normalizeIndicDigits(rawText);
  const compactPhones = normalized.replace(/(\d)[\s-]+(?=\d)/g, '$1');
  // Strip 10-digit phone numbers and clock times like 8:30 PM / 8 pm before parsing amounts
  const withoutPhonesAndTimes = compactPhones
    .replace(/(?:\+?91)?[6-9]\d{9}\b/g, ' ')
    .replace(/\b\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.|baje|mani)\b/gi, ' ');

  const currencyMatch = withoutPhonesAndTimes.match(
    /(?:₹|rs\.?|inr)\s*(\d+(?:\.\d{1,2})?)|(\d+(?:\.\d{1,2})?)\s*(?:rupees?|rs\.?|inr|rupaye|rupai|rubai|रुपये|ரூபாய்)/i
  );
  if (currencyMatch) {
    const val = Number(currencyMatch[1] || currencyMatch[2]);
    if (Number.isFinite(val) && val > 0 && val <= 100000) return val;
  }

  const lower = withoutPhonesAndTimes.toLowerCase();
  for (const [phrase, value] of Object.entries(NUMBER_WORDS)) {
    if (lower.includes(phrase)) return value;
  }

  const standaloneNum = withoutPhonesAndTimes.match(/\b(\d{2,5})\b/);
  if (standaloneNum) {
    const val = Number(standaloneNum[1]);
    if (Number.isFinite(val) && val >= 1 && val <= 100000) return val;
  }

  return undefined;
}

export function extractReminderTime(rawText: string): string | undefined {
  const normalized = normalizeIndicDigits(rawText);
  const patterns = [
    /\b((?:today|tomorrow|tonight|kal|aaj|naalai|inniku)\s+(?:at\s+)?\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.|baje|mani)?)/i,
    /\b(\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.|baje|mani))\b/i,
    /\b(tomorrow\s+(?:morning|afternoon|evening|night)|today\s+(?:morning|evening|night)|kal\s+(?:subah|shaam|raat)|naalai\s+(?:kaalai|maalai))\b/i,
    /\b(tomorrow|tonight|today|morning|evening|night|kal|naalai)\b/i,
  ];
  for (const pat of patterns) {
    const m = normalized.match(pat);
    if (m?.[1]) return m[1].trim();
  }
  return undefined;
}

function inferReminderCategory(text: string): ReminderCategory {
  const lower = text.toLowerCase();
  if (/(medicine|tablet|pill|bp|sugar|insulin|doctor|dawai|marundhu|goli|दवाई|மருந்து)/i.test(lower)) {
    return 'MEDICINE';
  }
  if (/(bill|electricity|water|gas|rent|emi|recharge|bijli|current|बिल्ल|बिल|பில்)/i.test(lower)) {
    return 'BILL';
  }
  if (/(call|daughter|son|priya|karthik|family|amma|appa|beti|beta)/i.test(lower)) {
    return 'FAMILY';
  }
  return 'GENERAL';
}

export function extractReminderTitle(rawText: string): string | undefined {
  let cleaned = normalizeIndicDigits(rawText)
    .replace(/^(?:please\s+)?(?:set\s+(?:a\s+)?reminder(?:\s+for|\s+to)?|remind\s+me(?:\s+to)?|yaad\s+dilana|remind\s+pannu)\s*/i, '')
    .replace(/\b(?:at|by|on|for)\s+\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.|baje|mani)\b/gi, '')
    .replace(/\b\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.|baje|mani)\b/gi, '')
    .replace(/\b(?:today|tomorrow|tonight|kal|naalai)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length < 3) return undefined;
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export function extractYouTubeQuery(rawText: string): string | undefined {
  const cleaned = rawText
    .replace(/\b(open|launch|start|go to|on|in|pe|par|la|mein)\b/gi, ' ')
    .replace(/\b(youtube|yt|play|watch|search|chalao|bajao|podu|dikhao|video|videos)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length >= 2 ? cleaned : undefined;
}

export function extractWhatsAppMessage(rawText: string, matchedContactName?: string): string | undefined {
  const quoted = rawText.match(/["“]([^"”]+)["”]/);
  if (quoted?.[1]) return quoted[1].trim();

  const connectorMatch = rawText.match(/\b(?:saying|that|msg|message|text|likho|ki|sollu)\s+(.+)$/i);
  if (connectorMatch?.[1]) {
    let msg = connectorMatch[1].trim();
    if (matchedContactName) {
      msg = msg.replace(new RegExp(`^to\\s+${matchedContactName}\\s*`, 'i'), '').trim();
    }
    if (msg.length >= 2) return msg;
  }

  if (matchedContactName) {
    const escaped = matchedContactName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const afterContact = rawText.match(new RegExp(`${escaped}\\s+(?:ko\\s+|ku\\s+|to\\s+)?(?:on\\s+whatsapp\\s+)?(?:pe\\s+|par\\s+)?(.+)$`, 'i'));
    if (afterContact?.[1]) {
      const candidate = afterContact[1]
        .replace(/^(?:on\s+)?whatsapp\s*/i, '')
        .replace(/^(?:message|msg|bhejo|send|anuppu|likho)\s+/i, '')
        .trim();
      if (candidate.length >= 2) return candidate;
    }
  }

  const afterWhatsapp = rawText.match(/\bwhatsapp\s+(?:pe|par|la|mein)?\s*(?:message\s+|msg\s+|likho\s+|bhejo\s+)?(.+)$/i);
  if (afterWhatsapp?.[1]) {
    const candidate = afterWhatsapp[1].replace(/^(?:to|ko|ku)\s+\S+\s*/i, '').trim();
    if (candidate.length >= 2) return candidate;
  }

  return undefined;
}

export async function matchContact(
  rawText: string,
  contacts: ContactRecord[]
): Promise<{ contact?: ContactRecord; ambiguous: boolean }> {
  if (contacts.length === 0) return { ambiguous: false };
  const lower = rawText.toLowerCase();

  // 1. Direct name or relation token match
  const directMatches = contacts.filter((c) => {
    const nameLower = c.name.toLowerCase();
    const relLower = c.relation.toLowerCase();
    return (
      lower.includes(nameLower) ||
      nameLower.split(/\s+/).some((part) => part.length > 2 && lower.includes(part)) ||
      relLower.split(/\s+/).some((part) => part.length > 2 && new RegExp(`\\b${part}\\b`, 'i').test(lower))
    );
  });

  if (directMatches.length === 1) {
    return { contact: directMatches[0], ambiguous: false };
  }
  if (directMatches.length > 1) {
    return { ambiguous: true };
  }

  // 2. Fuzzy phonetic & prefix match for Indian names & slight STT misspellings (e.g., "Surenthere" -> "Surendar")
  const STOP_TOKENS = new Set(['call', 'send', 'pay', 'whatsapp', 'message', 'remind', 'please', 'phone', 'number', 'rupees', 'money', 'someone', 'anyone', 'gpay', 'youtube']);
  const tokens = lower
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !STOP_TOKENS.has(t));

  const phoneticKey = (w: string): string =>
    w
      .toLowerCase()
      .replace(/(th|dh)/g, 'd')
      .replace(/bh/g, 'b')
      .replace(/ph/g, 'f')
      .replace(/gh/g, 'g')
      .replace(/kh/g, 'k')
      .replace(/sh/g, 's')
      .replace(/ee/g, 'i')
      .replace(/oo/g, 'u')
      .replace(/aa/g, 'a')
      .replace(/([a-z])\1+/g, '$1')
      .replace(/e$/, '');

  const levenshteinSim = (a: string, b: string): number => {
    const m = a.length;
    const n = b.length;
    const dp = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        dp[i][j] =
          a[i - 1] === b[j - 1]
            ? dp[i - 1][j - 1]
            : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
      }
    }
    return 1 - dp[m][n] / Math.max(m, n, 1);
  };

  let bestFuzzy: { contact: ContactRecord; sim: number } | null = null;
  for (const contact of contacts) {
    const nameParts = contact.name
      .toLowerCase()
      .split(/[\s.]+/)
      .filter((p) => p.length >= 3);
    for (const part of nameParts) {
      const pKey = phoneticKey(part);
      for (const tok of tokens) {
        const tKey = phoneticKey(tok);
        const rawSim = levenshteinSim(tok, part);
        const phonSim = levenshteinSim(tKey, pKey);
        const prefixSim =
          Math.min(tKey.length, pKey.length) >= 4 &&
          (tKey.startsWith(pKey.slice(0, 4)) || pKey.startsWith(tKey.slice(0, 4)))
            ? 0.8
            : 0;
        const sim = Math.max(rawSim, phonSim, prefixSim);
        if (sim >= 0.68 && (!bestFuzzy || sim > bestFuzzy.sim)) {
          bestFuzzy = { contact, sim };
        }
      }
    }
  }
  if (bestFuzzy) {
    return { contact: bestFuzzy.contact, ambiguous: false };
  }

  // 3. Multilingual semantic matching via ONNX Transformer embeddings + relation cues
  const extractor = await initOnnxModel();
  const queryVec = extractor ? await embedText(extractor, rawText) : null;
  const scored: Array<{ contact: ContactRecord; score: number }> = [];

  for (const contact of contacts) {
    let score = 0;
    if (extractor && queryVec) {
      const profileText = `${contact.name} (${contact.relation})`;
      const profileVec = await embedText(extractor, profileText);
      score = dotSimilarity(queryVec, profileVec);
    }

    const rel = contact.relation.toLowerCase();
    const isSonCue = /\b(son|beta|bete|paiyan|magan|koduku)\b/i.test(lower) || /(बेटा|बेटे|பைய|மகன்|மகனு|కొడుకు)/.test(lower);
    const isDaughterCue = /\b(daughter|beti|ponnu|magal|kuthuru)\b/i.test(lower) || /(बेटी|மகள்|மகள|பொண்ணு|కూతురు)/.test(lower);
    const isDoctorCue = /\b(doctor|dr|daktar|maruthuvar|clinic|hospital)\b/i.test(lower) || /(डॉक्टर|டாக்டர்|மருத்துவர்)/.test(lower);
    const isElectricityCue = /\b(electricity|electric|power|current|bijli|eb|bescom|light)\b/i.test(lower) || /(बिजली|கரண்ட்|மின்சாரம்)/.test(lower);

    if (rel.includes('son') && isSonCue) score += 0.45;
    if (rel.includes('daughter') && isDaughterCue) score += 0.45;
    if (rel.includes('doctor') && isDoctorCue) score += 0.45;
    if (rel.includes('electricity') && isElectricityCue) score += 0.45;

    scored.push({ contact, score });
  }

  scored.sort((a, b) => b.score - a.score);
  const top = scored[0];
  const second = scored[1];

  if (top && top.score >= 0.42) {
    if (second && top.score - second.score < 0.04 && second.score >= 0.42) {
      return { ambiguous: true };
    }
    return { contact: top.contact, ambiguous: false };
  }

  return { ambiguous: false };
}

function countKeywordHits(lower: string, keywords: string[]): number {
  let hits = 0;
  for (const kw of keywords) {
    if (/^[a-z0-9\s]+$/.test(kw)) {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`\\b${escaped}\\b`, 'i').test(lower)) hits++;
    } else if (lower.includes(kw)) {
      hits++;
    }
  }
  return hits;
}

export async function parseUtteranceOffline(
  rawText: string,
  contacts: ContactRecord[],
  preferredLang?: SupportedLang
): Promise<{
  intent: AgentIntent;
  detectedLang: SupportedLang;
  confidence: number;
  aiEngine: string;
  entities: ExtractedEntities;
  ambiguousContact: boolean;
}> {
  const detectedLang = detectLanguage(rawText, preferredLang);
  const lower = normalizeIndicDigits(rawText).toLowerCase();
  const extractor = await initOnnxModel();

  const scores = new Map<Exclude<AgentIntent, 'UNKNOWN'>, number>();
  const intents = Object.keys(INTENT_ANCHORS) as Array<Exclude<AgentIntent, 'UNKNOWN'>>;

  if (extractor && anchorEmbeddings) {
    const queryVec = await embedText(extractor, rawText);
    for (const intent of intents) {
      let bestSim = 0;
      for (const anchorVec of anchorEmbeddings[intent]) {
        const sim = dotSimilarity(queryVec, anchorVec);
        if (sim > bestSim) bestSim = sim;
      }
      // Small structural lexical nudge for disambiguation
      const kwHits = countKeywordHits(lower, INTENT_KEYWORDS[intent]);
      const combined = bestSim + Math.min(kwHits * 0.08, 0.24);
      scores.set(intent, combined);
    }
  } else {
    for (const intent of intents) {
      const kwHits = countKeywordHits(lower, INTENT_KEYWORDS[intent]);
      scores.set(intent, kwHits * 0.36);
    }
  }

  // Structural cues so e.g. "YouTube ...", "WhatsApp ...", or "Send 500 ..." never misroutes
  if (/\bbalance\b|बैलेंस|வங்கி இருப்பு/i.test(lower)) {
    scores.set('CHECK_BALANCE', (scores.get('CHECK_BALANCE') ?? 0) + 0.45);
  }
  if (/\b(?:remind|reminder|alarm|alert)\b|याद|नினைவூட்டு/i.test(lower)) {
    scores.set('CREATE_REMINDER', (scores.get('CREATE_REMINDER') ?? 0) + 0.48);
  }
  if (/\byoutube\b|\byt\b|यूट्यूब|யூடியூப்/i.test(lower)) {
    scores.set('PLAY_YOUTUBE', (scores.get('PLAY_YOUTUBE') ?? 0) + 0.35);
  }
  if (/\bwhatsapp\b|\bwa\b|व्हाट्सएप|வாட்ஸ்அப்/i.test(lower)) {
    scores.set('SEND_WHATSAPP', (scores.get('SEND_WHATSAPP') ?? 0) + 0.35);
  }
  if (extractAmountInr(rawText) && !/\b(?:whatsapp|remind|reminder)\b/i.test(lower)) {
    scores.set('SEND_PAYMENT', (scores.get('SEND_PAYMENT') ?? 0) + 0.25);
  }
  if (/\b(?:save|add)\s+(?:a\s+)?(?:new\s+)?contact\b|\bsave\s+number\b/i.test(lower) && extractPhoneNumber(rawText)) {
    scores.set('ADD_CONTACT', (scores.get('ADD_CONTACT') ?? 0) + 0.4);
  }
  if (/\b(?:e-?mail|gmail)\b|\b(?:write|send|draft|compose)\s+(?:a\s+|an\s+)?mail\b/i.test(lower)) {
    scores.set('SEND_EMAIL', (scores.get('SEND_EMAIL') ?? 0) + 0.48);
  }
  if (/\b(?:news|headlines|samachar)\b/i.test(lower)) {
    scores.set('GET_NEWS', (scores.get('GET_NEWS') ?? 0) + 0.42);
  }

  let bestIntent: AgentIntent = 'UNKNOWN';
  let bestScore = 0;
  for (const [intent, score] of scores.entries()) {
    if (score > bestScore) {
      bestScore = score;
      bestIntent = intent;
    }
  }

  if (bestScore < 0.32) {
    bestIntent = 'UNKNOWN';
  }

  const { contact, ambiguous } = await matchContact(rawText, contacts);
  const entities: ExtractedEntities = {};

  if (contact) {
    entities.contactId = contact.id;
    entities.contactName = contact.name;
    entities.contactPhone = contact.phone;
    entities.contactUpiId = contact.upiId;
    entities.contactRelation = contact.relation;
  }

  if (bestIntent === 'SEND_PAYMENT') {
    entities.amountInr = extractAmountInr(rawText);
    if (!contact) {
      const directPhone = extractPhoneNumber(rawText);
      if (directPhone) {
        const byPhone = contacts.find(
          (c) => c.phone.replace(/[^\d]/g, '').slice(-10) === directPhone.replace(/[^\d]/g, '').slice(-10)
        );
        if (byPhone) {
          entities.contactId = byPhone.id;
          entities.contactName = byPhone.name;
          entities.contactPhone = byPhone.phone;
          entities.contactUpiId = byPhone.upiId;
          entities.contactRelation = byPhone.relation;
        } else {
          const digits10 = directPhone.replace(/[^\d]/g, '').slice(-10);
          entities.contactPhone = directPhone;
          entities.contactName = directPhone;
          entities.contactUpiId = `${digits10}@upi`;
          entities.contactRelation = 'Phone Number';
        }
      }
    }
  } else if ((bestIntent === 'MAKE_CALL' || bestIntent === 'SEND_WHATSAPP') && !contact) {
    const directPhone = extractPhoneNumber(rawText);
    if (directPhone) {
      const byPhone = contacts.find(
        (c) => c.phone.replace(/[^\d]/g, '').slice(-10) === directPhone.replace(/[^\d]/g, '').slice(-10)
      );
      if (byPhone) {
        entities.contactId = byPhone.id;
        entities.contactName = byPhone.name;
        entities.contactPhone = byPhone.phone;
        entities.contactUpiId = byPhone.upiId;
        entities.contactRelation = byPhone.relation;
      } else {
        entities.contactPhone = directPhone;
        entities.contactName = directPhone;
        entities.contactRelation = 'Phone Number';
      }
    }
    if (bestIntent === 'SEND_WHATSAPP') {
      entities.messageText = extractWhatsAppMessage(rawText, entities.contactName);
    }
  } else if (bestIntent === 'SEND_WHATSAPP') {
    entities.messageText = extractWhatsAppMessage(rawText, contact?.name);
  } else if (bestIntent === 'CREATE_REMINDER') {
    entities.reminderDueText = extractReminderTime(rawText) || 'Today';
    entities.reminderTitle = extractReminderTitle(rawText);
    entities.reminderCategory = inferReminderCategory(rawText);
  } else if (bestIntent === 'PLAY_YOUTUBE') {
    entities.youtubeQuery = extractYouTubeQuery(rawText);
  } else if (bestIntent === 'ADD_CONTACT') {
    const phone = extractPhoneNumber(rawText);
    entities.newContactPhone = phone;
    const compact = normalizeIndicDigits(rawText).replace(/(\d)[\s-]+(?=\d)/g, '$1');
    const nameMatch = compact.match(/(?:contact|number)\s+([A-Za-z][A-Za-z\s]{1,24}?)(?=\s+(?:\+?91)?[6-9]\d{9}|\s+(?:relation|as)\b|\s*$)/i);
    if (nameMatch?.[1]) {
      entities.newContactName = nameMatch[1].trim();
    }
    const relMatch = compact.match(/\b(?:relation|as)\s+([A-Za-z\s]{2,20})(?=\s+(?:\+?91)?[6-9]\d{9}|\s*$)/i);
    entities.newContactRelation = relMatch?.[1]?.trim() || 'Family';
  }

  return {
    intent: bestIntent,
    detectedLang,
    confidence: Number(Math.min(bestScore, 0.99).toFixed(2)),
    aiEngine: extractor ? `ONNX (${MODEL_ID})` : 'Local Multilingual NLU (Fallback)',
    entities,
    ambiguousContact: ambiguous,
  };
}
