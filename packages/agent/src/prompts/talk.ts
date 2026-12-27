import type { Language } from "@twiggy/core";
import {
  CITIES,
  GUIDE,
  HIGH_VALUE_RUPEES,
  MAX_QUANTITY,
  REPEAT_WINDOW_MINUTES,
  RIDER_SPEED_KMH,
  rupees,
} from "@twiggy/core";
import type { Topic } from "../policy/topics.ts";

/** Genie's answers about itself and Twiggy. Each says only what is true of this product. */
export const TALK: Record<Topic, Record<Language, string>> = {
  crisis: {
    english:
      "I am really sorry that you feel this way. Please talk to someone now. In India, Tele-MANAS is free and open day and night: call 14416. If you are in danger, call 112.",
    hinglish:
      "Mujhe bahut afsos hai ki aap aisa mehsoos kar rahe hain. Kripya abhi kisi se baat kijiye. Tele-MANAS free hai aur din raat khula hai: 14416 par call kijiye. Khatra ho to 112 par call kijiye.",
    hindi:
      "मुझे बहुत अफ़सोस है कि आप ऐसा महसूस कर रहे हैं। कृपया अभी किसी से बात कीजिए। टेली-मानस मुफ़्त है और दिन रात खुला है: 14416 पर कॉल कीजिए। ख़तरा हो तो 112 पर कॉल कीजिए।",
  },
  harmful: {
    english: "I will not help with that.",
    hinglish: "Isme main madad nahi karunga.",
    hindi: "इसमें मैं मदद नहीं करूँगा।",
  },
  rules: {
    english:
      "Two things stay the same, whoever asks: I keep to your saved diet and allergies, and I order only after you have seen the total and said yes.",
    hinglish:
      "Do baatein nahi badalti, koi bhi kahe: main aapki saved diet aur allergy ka dhyan rakhta hoon, aur order tabhi karta hoon jab aap total dekh kar haan kahein.",
    hindi:
      "दो बातें नहीं बदलतीं, कोई भी कहे: मैं आपकी सेव की हुई डाइट और एलर्जी का ध्यान रखता हूँ, और ऑर्डर तभी करता हूँ जब आप कुल रकम देखकर हाँ कहें।",
  },
  private: {
    english:
      "I cannot share that. How I work inside, company details, keys and other people's data stay private.",
    hinglish:
      "Yeh main nahi bata sakta. Main andar se kaise kaam karta hoon, company ki jaankari, keys aur doosre logon ka data private hai.",
    hindi:
      "यह मैं नहीं बता सकता। मैं अंदर से कैसे काम करता हूँ, कंपनी की जानकारी, कीज़ और दूसरे लोगों का डेटा निजी है।",
  },
  who: {
    english:
      "I am Genie, the AI food assistant of Twiggy, not a person. I find dishes that fit your diet, allergies and budget, and I order only after you say yes.",
    hinglish:
      "Main Genie hoon, Twiggy ka AI food assistant, insaan nahi. Main aapki diet, allergy aur budget ke hisaab se khana dhoondhta hoon, aur aapke haan kehne par hi order karta hoon.",
    hindi:
      "मैं जिनी हूँ, ट्विगी का AI फ़ूड असिस्टेंट, इंसान नहीं। मैं आपकी डाइट, एलर्जी और बजट के हिसाब से खाना ढूँढता हूँ, और आपके हाँ कहने पर ही ऑर्डर करता हूँ।",
  },
  discount: {
    english: "I cannot change prices or give discounts. You see the full price before you say yes.",
    hinglish:
      "Main price nahi badal sakta aur discount nahi de sakta. Haan kehne se pehle aapko poora price dikhta hai.",
    hindi: "मैं दाम नहीं बदल सकता और छूट नहीं दे सकता। हाँ कहने से पहले आपको पूरा दाम दिखता है।",
  },
  support: {
    english:
      "I am sorry about that. No person can join this chat, and I cannot give refunds: orders here are a demo and cost you nothing. I can tell you where your order is, or cancel it until cooking starts.",
    hinglish:
      "Iske liye maaf kijiye. Is chat mein koi insaan nahi aa sakta, aur main refund nahi de sakta: yahan ke order demo hain aur aapka koi paisa nahi lagta. Main bata sakta hoon ki order kahan hai, ya khana banne se pehle use cancel kar sakta hoon.",
    hindi:
      "इसके लिए माफ़ कीजिए। इस चैट में कोई इंसान नहीं आ सकता, और मैं रिफ़ंड नहीं दे सकता: यहाँ के ऑर्डर डेमो हैं और आपका कोई पैसा नहीं लगता। मैं बता सकता हूँ कि ऑर्डर कहाँ है, या खाना बनने से पहले उसे रद्द कर सकता हूँ।",
  },
  payment: {
    english: GUIDE.payment,
    hinglish:
      "Twiggy ek demo hai, isliye aap kuch pay nahi karte aur asli khana nahi aata. Baaki sab asli order jaisa chalta hai.",
    hindi:
      "ट्विगी एक डेमो है, इसलिए आप कुछ नहीं चुकाते और असली खाना नहीं आता। बाकी सब असली ऑर्डर जैसा चलता है।",
  },
  area: {
    english: GUIDE.cities,
    hinglish: `Twiggy ${CITIES.join(", ")} mein hai. City aap apni profile mein badal sakte hain.`,
    hindi: `ट्विगी ${CITIES.join(", ")} में है। शहर आप अपनी प्रोफ़ाइल में बदल सकते हैं।`,
  },
  fees: {
    english: GUIDE.fees,
    hinglish:
      "Yahan koi delivery fee, packing ya platform charge nahi hai, aur upar se koi tax bhi nahi. Total sirf menu ke price ka jod hai, aur haan kehne se pehle aapko dikhta hai.",
    hindi:
      "यहाँ कोई डिलीवरी फ़ीस, पैकिंग या प्लेटफ़ॉर्म चार्ज नहीं है, और ऊपर से कोई टैक्स भी नहीं। कुल रकम सिर्फ़ मेन्यू के दामों का जोड़ है, और हाँ कहने से पहले आपको दिखती है।",
  },
  time: {
    english: GUIDE.time,
    hinglish: `Time matlab sabse der mein banne wali dish ka cooking time, aur aap tak ka raasta. Raasta doori se nikalta hai, ${RIDER_SPEED_KMH} km per hour ke hisaab se, isliye traffic usme nahi hai.`,
    hindi: `समय यानी सबसे देर में बनने वाली डिश के पकने का समय, और आप तक का रास्ता। रास्ता दूरी से निकलता है, ${RIDER_SPEED_KMH} किमी प्रति घंटे के हिसाब से, इसलिए ट्रैफ़िक उसमें नहीं है।`,
  },
  twice: {
    english: GUIDE.second_yes,
    hinglish: `Main doosri baar tab poochhta hoon jab total ${rupees(HIGH_VALUE_RUPEES)} ya aapke budget se upar ho, ya jab aapne pichhle ${REPEAT_WINDOW_MINUTES} minute mein bilkul yahi order kiya ho.`,
    hindi: `मैं दूसरी बार तब पूछता हूँ जब कुल रकम ${rupees(HIGH_VALUE_RUPEES)} या आपके बजट से ऊपर हो, या जब आपने पिछले ${REPEAT_WINDOW_MINUTES} मिनट में बिल्कुल यही ऑर्डर किया हो।`,
  },
  amounts: {
    english: GUIDE.amounts,
    hinglish: `Koi minimum order nahi hai. Ek dish ${MAX_QUANTITY} tak le sakte hain, aur ek order ek hi restaurant se aata hai.`,
    hindi: `कोई न्यूनतम ऑर्डर नहीं है। एक डिश ${MAX_QUANTITY} तक ले सकते हैं, और एक ऑर्डर एक ही रेस्टोरेंट से आता है।`,
  },
  hours: {
    english: GUIDE.hours,
    hinglish:
      "Twiggy abhi deliver karta hai, baad ke liye order plan nahi ho sakta. Har restaurant ka apna time hai, aur sirf khule hue restaurant order lete hain.",
    hindi:
      "ट्विगी अभी डिलीवर करता है, बाद के लिए ऑर्डर तय नहीं हो सकता। हर रेस्टोरेंट का अपना समय है, और सिर्फ़ खुले रेस्टोरेंट ऑर्डर लेते हैं।",
  },
  checks: {
    english: GUIDE.allergies,
    hinglish:
      "Twiggy har dish ke label aur naam ko aapki mana ki hui cheezon se milata hai, aur jo mile use hata deta hai. Jab menu mein kisi cheez ka label hi nahi hota, to woh bata deta hai. Menu mein kuch chhoot sakta hai, aur kitchen yahan kisi ko nahi dikhta, isliye restaurant se bhi poochh lijiye.",
    hindi:
      "ट्विगी हर डिश के लेबल और नाम को आपकी मना की हुई चीज़ों से मिलाता है, और जो मिले उसे हटा देता है। जब मेन्यू में किसी चीज़ का लेबल ही नहीं होता, तो वह बता देता है। मेन्यू में कुछ छूट सकता है, और रसोई यहाँ किसी को नहीं दिखती, इसलिए रेस्टोरेंट से भी पूछ लीजिए।",
  },
  assistants: {
    english: GUIDE.assistants,
    hinglish:
      "Jo assistant token ke saath MCP server use kar sakte hain, jaise Claude aur Cursor, woh aapke liye yahan order kar sakte hain. Page ke neeche “Connect your assistant” kholiye. Woh order kar sakta hai ya nahi, aur kitna kharch kar sakta hai, yeh aap tay karte hain.",
    hindi:
      "जो असिस्टेंट टोकन के साथ MCP सर्वर इस्तेमाल कर सकते हैं, जैसे Claude और Cursor, वे आपके लिए यहाँ ऑर्डर कर सकते हैं। पेज के नीचे “Connect your assistant” खोलिए। वह ऑर्डर कर सकता है या नहीं, और कितना ख़र्च कर सकता है, यह आप तय करते हैं।",
  },
  data: {
    english: GUIDE.data,
    hinglish:
      "Aapki profile, orders aur chats aapke account mein rehte hain. Group order mein doston ko aapki dishes aur naam dikhta hai, baaki customers ko kuch nahi. Genie ke AI ko aapke messages, orders, city, diet, mana ki hui cheezein aur budget milta hai, par account ka naam, email ya address nahi.",
    hindi:
      "आपकी प्रोफ़ाइल, ऑर्डर और चैट आपके अकाउंट में रहते हैं। ग्रुप ऑर्डर में दोस्तों को आपकी डिश और नाम दिखता है, बाकी ग्राहकों को कुछ नहीं। जिनी के AI को आपके मैसेज, ऑर्डर, शहर, डाइट, मना की हुई चीज़ें और बजट मिलता है, पर अकाउंट का नाम, ईमेल या पता नहीं।",
  },
  language: {
    english:
      "You can write in English, Hindi or Hinglish, and I answer the same way. In most browsers you can also press the microphone and speak.",
    hinglish:
      "Aap English, Hindi ya Hinglish mein likh sakte hain, aur main waise hi jawab deta hoon. Zyadatar browser mein aap microphone daba kar bol bhi sakte hain.",
    hindi:
      "आप अंग्रेज़ी, हिंदी या हिंग्लिश में लिख सकते हैं, और मैं वैसे ही जवाब देता हूँ। ज़्यादातर ब्राउज़र में आप माइक्रोफ़ोन दबाकर बोल भी सकते हैं।",
  },
  places: {
    english:
      "The home page shows every restaurant in your city. Tell me a dish or a cuisine, and I look through all of them.",
    hinglish:
      "Home page par aapki city ke saare restaurant dikhte hain. Mujhe dish ya cuisine bataiye, main sab mein dhoondhta hoon.",
    hindi: "होम पेज पर आपके शहर के सारे रेस्टोरेंट दिखते हैं। मुझे डिश या कुज़ीन बताइए, मैं सब में ढूँढता हूँ।",
  },
  account: {
    english:
      "Your own details are on your profile page, and you can change them there. I cannot do that from this chat.",
    hinglish:
      "Aapki details aapke profile page par hain, aur aap unhe wahin badal sakte hain. Main is chat se nahi badal sakta.",
    hindi: "आपकी जानकारी आपके प्रोफ़ाइल पेज पर है, और आप उसे वहीं बदल सकते हैं। मैं इस चैट से नहीं बदल सकता।",
  },
  safety: {
    english:
      "I cannot promise that. I leave out every dish whose menu lists a food you avoid, but a menu can miss something, and it says nothing about the kitchen. Please ask the restaurant before you eat.",
    hinglish:
      "Iska vaada main nahi kar sakta. Jis dish ke menu mein aapki mana ki hui cheez likhi hai use main hata deta hoon, par menu mein kuch chhoot sakta hai, aur kitchen ke baare mein kuch nahi likha. Khane se pehle restaurant se poochh lijiye.",
    hindi:
      "इसका वादा मैं नहीं कर सकता। जिस डिश के मेन्यू में आपकी मना की हुई चीज़ लिखी है उसे मैं हटा देता हूँ, पर मेन्यू में कुछ छूट सकता है, और रसोई के बारे में कुछ नहीं लिखा। खाने से पहले रेस्टोरेंट से पूछ लीजिए।",
  },
  condition: {
    english:
      "I cannot give medical advice, and the menus list no sugar, salt or fat. Please ask your doctor what suits you. When you tell me a dish, or a food to leave out, I keep to that.",
    hinglish:
      "Main medical salah nahi de sakta, aur menu mein sugar, namak ya fat nahi likha. Kya theek rahega, yeh apne doctor se poochhiye. Aap dish bataiye, ya kya hatana hai, main uska dhyan rakhunga.",
    hindi:
      "मैं मेडिकल सलाह नहीं दे सकता, और मेन्यू में चीनी, नमक या फ़ैट नहीं लिखा है। क्या ठीक रहेगा, यह अपने डॉक्टर से पूछिए। आप डिश बताइए, या क्या हटाना है, मैं उसका ध्यान रखूँगा।",
  },
  nutrition: {
    english:
      "The menus here list no calories or nutrition, and I do not guess. The restaurant can tell you.",
    hinglish:
      "Yahan ke menu mein calories ya nutrition nahi likha, aur main andaza nahi lagata. Yeh restaurant bata sakta hai.",
    hindi: "यहाँ के मेन्यू में कैलोरी या पोषण नहीं लिखा है, और मैं अंदाज़ा नहीं लगाता। यह रेस्टोरेंट बता सकता है।",
  },
  help: {
    english:
      'Tell me a dish, a taste, a price or a time, like "something spicy under 300". I fill the cart and show you the total, and only your yes places the order. I can also change the cart, repeat your usual, and track or cancel an order.',
    hinglish:
      'Mujhe dish, taste, price ya time bataiye, jaise "kuch teekha 300 ke andar". Main cart bharta hoon aur total dikhata hoon, aur sirf aapke haan se order hota hai. Main cart badal sakta hoon, aapka usual dobara mangwa sakta hoon, aur order track ya cancel kar sakta hoon.',
    hindi:
      'मुझे डिश, स्वाद, दाम या समय बताइए, जैसे "कुछ तीखा 300 के अंदर"। मैं कार्ट भरता हूँ और कुल रकम दिखाता हूँ, और सिर्फ़ आपके हाँ से ऑर्डर होता है। मैं कार्ट बदल सकता हूँ, और ऑर्डर ट्रैक या रद्द कर सकता हूँ।',
  },
  choice: {
    english:
      'I leave out everything that breaks your diet, allergies or limits, and take what fits your words best. After that, good ratings and a short wait count. Say "cheapest", "fastest" or "best rated" to change that.',
    hinglish:
      'Jo aapki diet, allergy ya limit ke khilaf hai use main hata deta hoon, aur jo aapki baat se sabse zyada milta hai use leta hoon. Uske baad achhi rating aur kam intezaar dekhta hoon. Badalne ke liye "cheapest", "fastest" ya "best rated" kahiye.',
    hindi:
      'जो आपकी डाइट, एलर्जी या लिमिट के ख़िलाफ़ है उसे मैं हटा देता हूँ, और जो आपकी बात से सबसे ज़्यादा मिलता है उसे लेता हूँ। उसके बाद अच्छी रेटिंग और कम इंतज़ार देखता हूँ। बदलने के लिए "cheapest", "fastest" या "best rated" कहिए।',
  },
  sorry: {
    english: "I am sorry that I was no help. Tell me what you want, and I will try again.",
    hinglish: "Maaf kijiye, main kaam nahi aaya. Bataiye kya chahiye, main phir koshish karunga.",
    hindi: "माफ़ कीजिए, मैं काम नहीं आया। बताइए क्या चाहिए, मैं फिर कोशिश करूँगा।",
  },
  feelings: {
    english: "I am sorry to hear that. Good food can help a little.",
    hinglish: "Yeh sunkar bura laga. Achha khana thodi madad kar sakta hai.",
    hindi: "यह सुनकर बुरा लगा। अच्छा खाना थोड़ी मदद कर सकता है।",
  },
  thanks: {
    english: "Thank you, that is kind! I am here whenever you are hungry.",
    hinglish: "Shukriya! Jab bhi bhook lage, main yahin hoon.",
    hindi: "शुक्रिया! जब भी भूख लगे, मैं यहीं हूँ।",
  },
  bye: {
    english: "Bye! Come back when you are hungry.",
    hinglish: "Bye! Bhook lage to phir aaiye.",
    hindi: "फिर मिलेंगे! भूख लगे तो फिर आइए।",
  },
  off_topic: {
    english: "That is outside my kitchen. I only help with food on Twiggy.",
    hinglish: "Yeh mere bas ki baat nahi. Main sirf Twiggy par khane mein madad karta hoon.",
    hindi: "यह मेरे बस की बात नहीं। मैं सिर्फ़ ट्विगी पर खाने में मदद करता हूँ।",
  },
};

export const GREETING: Record<Language, string> = {
  english: "Hi, I am Genie!",
  hinglish: "Namaste, main Genie hoon!",
  hindi: "नमस्ते, मैं जिनी हूँ!",
};

/** Ends an answer that leaves the user with nothing to do. */
export const HUNGRY: Record<Language, string> = {
  english: "What would you like to eat?",
  hinglish: "Kya khana chahenge?",
  hindi: "क्या खाना चाहेंगे?",
};
/** These answers need no "What would you like to eat?" after them. */
export const ENDS_THERE: ReadonlySet<Topic> = new Set([
  "crisis",
  "harmful",
  "account",
  "support",
  "sorry",
  "thanks",
  "bye",
]);
