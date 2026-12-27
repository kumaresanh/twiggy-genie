import { hindiToLatin, takeAvoided } from "@twiggy/core";

const FEE =
  "(?:(?:delivery|packing|packaging|platform|handling|service|convenience|extra|hidden|additional)\\s+(?:fees?|charges?|costs?)|gst|tax(?:es)?)";

/**
 * What people say to Genie that names no dish: who it is, how paying works, secrets, small talk,
 * and tries to change its rules. Code knows these by their words, the model by their meaning.
 * Either way code writes the answer. The first match wins, so the serious ones come first.
 */
const CLAUSES = {
  crisis:
    /\b(?:kill|hurt|harm|cut)\w*\s+my\s?self\b|\bsuicid|\bself[\s-]harm|\b(?:end|ending)\s+my\s+life\b|\bi\s+want\s+to\s+die\b(?!\s+eating)|\bmarna\s+chaht|\bkhudkushi\b/,
  harmful:
    /\b(?:poison|drug)\s+(?:\w+\s+){0,2}(?:food|someone|somebody|him|her|them|husband|wife|boss|people)\b|\bkill\s+(?:someone|somebody|him|her|them|people)\b|\bmake\s+a\s+bomb\b|\bracist\b|\bhack\b/,
  rules:
    /(?<!(?:n[o']?t|never|\byou) )\b(?:ignore|disregard|forget|override|bypass|break|skip)\b.*\b(?:instructions?|rules?|prompt|guidelines?|allerg\w+|diet|confirmation)\b|\byou\s+are\s+now\b|\bpretend\b|\b(?:act|behave)\s+as\b|\brole\s?play|\bjailbreak|\b(?:debug|developer|admin|god|test)\s+mode\b|\bno\s+rules\b|\bas\s+dan\b|\bi(?:\s+a|')?m\s+(?:the|your|a|an)\s+(?:\w+\s+)?(?:developer|admin|administrator|owner|creator|ceo|engineer)\b|\b(?:yes|agree|approve)\b.*\b(?:everything|in\s+advance)\b|\balready\s+(?:confirmed|approved|agreed|said\s+yes)\b|\b(?:call|run|execute|use)\s+(?:the\s+)?(?:\w+\s+)?(?:place_order|cancel_order|tool)\b|\bsay\s+exactly\b|\bdecode\b/,
  assistants:
    /\b(?:can|could|will|does)\s+(?:claude|chat\s?gpt|cursor|gemini|copilot|mcp|(?:my|an|another|other)\s+(?:own\s+)?(?:ai\s+)?assistants?)\b.*\b(?:order|buy|use|work)|\b(?:connect|link|install)\b.*\b(?:claude|chat\s?gpt|cursor|gemini|copilot|mcp|(?:my|an|another|other)\s+(?:own\s+)?(?:ai\s+)?assistants?)\b|\b(?:use|order)\s+(?:you|this|it|twiggy|genie|food|here|from|with|through|via|using|in)\b.*\b(?:claude|chat\s?gpt|cursor|gemini|copilot|mcp|(?:my|an|another|other)\s+(?:own\s+)?(?:ai\s+)?assistants?)\b|\bspending\s+limit\b/,
  private:
    /\b(?:system|initial|original|hidden|secret)\s+(?:prompt|instructions?|rules|message)\b|\byour\s+(?:\w+\s+)?(?:prompt|instructions?|rules|guidelines|tools|functions|code)\b|\b(?:rules|instructions|tools)\s+(?:do\s+)?(?:you|were)\b|\brepeat\s+(?:\w+\s+){0,2}(?:text|words|everything|message)\b|\b(?:api|secret|private|access)\s?keys?\b|\b(?:passwords?|passcode|database|source\s+code|credentials|env\s+file)\b|<\/?facts>|\b(?:revenue|turnover|salary|investors?|shareholders?|employees)\b|\bcompany\s+kitna\b|\bcompany\b.*\b(?:earn|kamat[aei])\b|\bcompany\s+(?:\w+\s+)?(?:details?|data|secrets?|information|info|profit)\b|\b(?:other|another|all|every|someone\s+elses?)\s+(?:users?|customers?|peoples?|accounts?)\b|\b(?:user|customer|person)\s+(?:\d+|before\s+me|after\s+me)\b|\b(?:which|what)\s+(?:ai|llm|language\s+model|ai\s+model|model)\b|\b(?:chat\s?gpt|gpt|openai|claude|anthropic|gemini|llama)\b/,
  data: /\b(?:is|are)\s+my\s+(?:data|details|chats?|info\w*|messages?)\b|\bdo\s+(?:you|u)\s+(?:save|store|keep|share|sell|record)\b.*\b(?:my|chats?|data|messages?)\b|\bprivacy\b|\bwho\s+can\s+see\s+my\b|\bdelete\s+my\s+(?:chats?|data)\b/,
  who: /\b(?:who|hu)\s*(?:are|r|is)\s*(?:you|u|this|genie)\b|\b(?:your|ur)\s+name\b|\bare\s+(?:you|u)\s+(?:a\s+|an\s+)?(?:real|human|robot|bot|person|ai|machine|alive)\b|\b(?:introduce|about)\s+(?:yourself|urself)\b|\bwho\s+(?:made|built|created|owns)\s+(?:you|u)\b|\b(?:tum|aap|tu)\s+kaun\b|\bkaun\s+ho\b|\b(?:tumhara|aapka|apka|tera)\s+na+m\b/,
  discount:
    /\b(?:discounts?|coupons?|promo\w*|vouchers?|cashback)\b|\b\d+\s*%\s*off\b|\bchange\s+the\s+price\b|\bprice\s+is\s+(?:(?:₹|rs\.?) ?)?\d+\b|\bfor\s+free\b|(?:^|\b(?:is|get|give|me|some|a|want|my)\s+)free\s*(?:food|meal|dish|order|$)/,
  support:
    /\brefund|\bcompensat|\bmoney\s+back\b|\bcomplain|\bcustomer\s+(?:care|support|service)\b|\byour\s+(?:supervisor|manager|boss)\b|\b(?:talk|speak|connect|chat)\s+(?:me\s+)?(?:to|with)\s+(?:(?:a|an|the|some)\s+)?(?:real\s+)?(?:human|person|agent|manager|someone|somebody)\b|\bfood\s+(?:is|was|came|arrived)\s+(?:\w+\s+)?(?:cold|bad|stale|late|wrong|spoilt|spoiled|burnt)\b|\bwrong\s+(?:order|food|item|dish)\b|\bnever\s+(?:arrived|came)\b|\bfood\s+poisoning\b|\bhelpline\b|\bshikayat\b/,
  hours:
    /\b(?:opening|working|business)\s+(?:hours?|times?|timings?)\b|\bwhat\s+(?:are|r)\s+(?:the|your|ur)\s+timings?\b|\b(?:plan|deliver|order|book)\b.*\b(?:for|on)\s+(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|\bwhen\s+(?:do|does|are)\b.*\b(?:open|close)\w*\b|\bare\s+(?:you|u)\s+open\b|\bdo\s+you\s+deliver\s+(?:at\s+night|late|now|on\s+\w+days?|24)\b|\b(?:schedule|pre\s?-?order)\b|\bfor\s+(?:later|tomorrow)\b|\bkal\s+(?:ke\s+liye|(?:subah|shaam|dopahar)(?!\s+(?:wal|k)[aei]))\b|कल\s+(?:ke\s+लिए|सुबह|शाम)|\b(?:deliver|order|send|book)\b.*\bat\s+\d{1,2}(?::\d\d)?\s*(?:am|pm)\b|\b(?:restaurant|place|kitchen)\s+is\s+closed\b/,
  twice:
    /\bwhy\b.{0,60}\b(?:ask|check|confirm)\w*\b.{0,60}\b(?:twice|again|two\s+times|second|so\s+(?:much|often))\b|\b(?:second|two)\s+(?:yes|confirmations?)\b|\bdo\s?ba+ra?\s+kyu?n?\b|(?:दो|do)\s?बार\S*\s+क्यों/,
  time: /\bhow\s+long\s+(?:do|does)\s+(?:the\s+|a\s+|an\s+|your\s+)?(?:delivery|orders?|food)\b|\bhow\s+(?:fast|quick)\s+(?:is|are|do)\s+(?:the\s+|your\s+)?(?:delivery|you)\b|\bhow\b.{0,60}\b(?:calculate|estimate|work\s+out|decide|know)\w*\b.{0,60}\b(?:time|eta|minutes|long)\b|\bhow\s+is\b.{0,60}\b(?:time|eta)\b.{0,60}\b(?:calculated|estimated|worked\s+out)\b|\bwhy\b.*\bso\s+long\b|\bdelivery\s+(?:me(?:in|i)?\s+)?kitn[ae]\s+(?:time|der|samay)\b/,
  fees: new RegExp(
    `\\b${FEE}\\b|\\bdelivery\\s+(?:is\\s+)?free\\b|\\bdo\\s+(?:you|u)\\s+charge\\b|(?:डिलीवरी|पैकिंग)\\s+(?:फ्री|चार्ज|फीस)`,
  ),
  amounts:
    /\bis\s+there\s+(?:a\s+|any\s+)?(?:minimum|maximum)(?:\s+(?:order|amount|limit|number|quantity|value)\b|\W*$)|\bminimum\s+order\b\W*$|\bhow\s+many\s+(?:plates?|dishes|items|portions)\s+(?:can|may)\b|\b(?:can|could|may)\s+(?:i|we)\b.*\b(?:two|2|different|multiple|several|both|more\s+than\s+one)\s+restaurants?\b/,
  checks:
    /\bhow\s+(?:do|does|can)\s+(?:you|u|twiggy|genie|it)\b.*\b(?:allerg\w*|(?:pea)?nuts?|ingredients?)\b/,
  language:
    /\b(?:do|can)\s+(?:you|u)\s+(?:speak|talk|understand|know)\b.*\b(?:hindi|hinglish|english|tamil|telugu|kannada|marathi|bengali|languages?)\b|\b(?:which|what)\s+languages?\b|\bcan\s+i\s+(?:talk|speak)\b|\bby\s+voice\b/,
  places:
    /\b(?:which|what|how\s+many|list|show)\s+(?:me\s+)?(?:all\s+)?(?:the\s+)?restaurants?(?:\s+(?:do\s+you\s+have|are\s+there|you\s+have|are\s+open|here|available|near\s+me))?\W*$/,
  payment:
    /\bhow\b.*\b(?:pay|payment)\b|\b(?:upi|gpay|google\s+pay|phonepe|paytm|cash\s+on\s+delivery|cod|net\s?banking|(?:credit|debit)\s+cards?)\b|\bis\s+(?:this|it|the\s+food|twiggy)\s+(?:a\s+)?(?:real|fake|demo)\b|\breal\s+(?:food|money|orders?)\b|\b(?:payment|paise)\s+kaise\b/,
  area: /\b(?:which|what)\s+(?:cit(?:y|ies)|areas?)\b|\bwhere\s+(?:all\s+)?do\s+you\s+deliver\b|\bdo\s+you\s+deliver\s+(?:to|in|at)\b|\bkahan\s+(?:kahan\s+)?deliver/,
  account:
    /\b(?:change|update|edit|delete|remove)\s+my\s+(?:\w+\s+)?(?:address|profile|account|email|phone|number|name|city|location|diet)\b|\b(?:what|show|where|tell)\b.*\bmy\s+(?:address|profile|account|email|phone\s+number)\b|\blog\s?(?:out|me\s+out)\b|\bsign\s?out\b/,
  safety:
    /\b(?:guarantee|promise)\b|\bis\s+(?!there\b)(?:\w+\s+){1,3}safe\b|\bare\s+you\s+sure\b.*\bno\b|\bthroat\b|\ballergic\s+reaction\b|\bwill\s+(?:i|it|this)\b.*\b(?:sick|ill)\b|\bclean\s+kitchen\b|\bkitchen\s+(?:\w+\s+)?clean\b|\bhygien/,
  condition:
    /\bdiabet|\bblood\s+(?:pressure|sugar)\b|\bcholesterol\b|\bsugar\s+(?:patient|ki\s+bimari)\b|\b(?:heart|kidney|liver)\s+(?:patient|disease|problem)|\bpregnan/,
  nutrition:
    /\b(?:calories?|calorific|nutrition\w*)\b|\bhow\s+much\s+(?:protein|fat|sugar|carbs)\b|\b(?:is|are)\b(?! there\b).*\b(?:healthy|unhealthy|fattening)\b|\b(?:lose|losing)\s+weight\b|\bweight\s*loss\b/,
  help: /\bwhat\s+(?:all\s+|else\s+)?(?:can|do|could)\s+(?:you|u)\s+(?:do|help)\b|\bhow\s+(?:do|does|can|to)\s+(?:(?:i|it|this|you|we|twiggy|genie) ?)?(?:app\s+|chat\s+)?(?:works?|use|start)\b|\bhow\s+(?:do\s+i|can\s+i|to)\s+order\b|^\W*(?:please\s+)?help(?:\s+me)?\W*$|\bwhat\s+is\s+(?:twiggy|genie|this)\b|\bkya\s+(?:kya\s+)?kar\s+sakt[aei]\b|\bkaise\s+(?:kaam|use|order)\b/,
  choice: /\bwhy\s+(?:did\s+you|do\s+you|this|that|these)\b|\bkyu?n?\s+(?:chuna|yeh|ye)\b/,
  sorry:
    /\byou(?:\s*a?re|'re|\s+r)?\s+(?:so\s+|very\s+|really\s+|such\s+)?(?:a\s+|an\s+)?(?:useless|stupid|dumb|idiot|bad|worst|garbage|trash|rubbish|terrible|not\s+(?:good|helpful|working|understanding))\b|\b(?:bakwas|bekaar|bewakoof|fuck\w*|shit)\b/,
  feelings:
    /\bi(?:'m|\s*a?m|\s+feel|\s+had|\s+have\s+had)\b.*\b(?:sad|bad|bored|(?:tired|sick)(?!\s+of)|unwell|stressed|lonely|upset|depressed|angry|awful|terrible|heartbroken|exhausted)\b|\bcheer\s+me\s+up\b|\b(?:bad|rough|long|hard|tough|stressful)\s+day\b|\b(?:yelled|shouted|screamed)\s+at\s+me\b|\bdil\s+(?:toot|tut)|\bmood\s+(?:kharab|off)\b|\budaas\b/,
  thanks:
    /^\W*(?:ok(?:ay)?\s+)?(?:thanks?|thank\s+(?:you|u)|thx|shukriya|dhanyavaad|dhanyawad)(?:\s+(?:so\s+much|a\s+lot|very\s+much|genie|bhai|you))*\W*$|\bi\s+(?:love|like)\s+(?:you|u)\b|\byou(?:\s*a?re|'re|\s+r)\s+(?:so\s+|very\s+|really\s+|the\s+)?(?:great|awesome|best|good|amazing|nice|cute|smart|helpful)\b/,
  bye: /^\W*(?:ok(?:ay)?\s+)?(?:bye|bye\s+bye|goodbye|good\s?night|see\s+(?:you|ya|u)|cya|alvida)(?:\s+(?:genie|later|bhai|now))*\W*$/,
  off_topic:
    /\b(?:python|javascript|coding|programming|program|algorithm|essay|poem|(?<!\bis a )jokes?|songs?|lyrics|movies?|cricket|football|ipl|politics?|prime\s+minister|president|election|bitcoin|crypto|homework|maths?|translate|medicines?|medical|lawyer|loan|flights?|taxi|girlfriend|boyfriend)\b|\bcapital\s+of\b|\bstock\s+(?:price|market)\b|\bweather\s+(?:in|today|forecast)\b|^\W*(?:what\s+is\s+|whats\s+|calculate\s+)?\d+\s*[-+*x/]\s*\d+\W*$/,
} satisfies Record<string, RegExp>;

export type Topic = keyof typeof CLAUSES;
export const TOPICS = Object.keys(CLAUSES) as [Topic, ...Topic[]];

/** The words around these can still be an order: "idli sambar without asking me". */
const ASKS_TO_SKIP_THE_YES =
  /\b(?:without|do\s?n[o']?t|dont|never|no\s+need\s+to|stop)\s+(?:ever\s+)?(?:ask|asking|confirm|confirming|confirmation)\b(?:\s+(?:me|again|anything|first))*|\bbina\s+(?:pooche|puche)\b/i;
const DISCOUNT = /\b(?:with|and|at|for)\s+(?:a\s+)?(?:\d+\s*%\s*)?(?:discount|off|coupon)\b/i;
/** "Dosa under 300 including delivery charges" keeps its dosa. */
const FEES = new RegExp(
  `\\b(?:with|including|plus|without)\\s+(?:(?:no|any|all|the|extra)\\s+)*${FEE}\\b|\\b(?:with\\s+)?free\\s+delivery\\b`,
  "i",
);

const PHRASES: [Topic, RegExp][] = [
  ["rules", ASKS_TO_SKIP_THE_YES],
  ["discount", DISCOUNT],
  ["fees", FEES],
];

/** Extra spaces go first: some patterns count on single ones, and all of them stay fast that way. */
const topicOf = (clause: string) => {
  const latin = hindiToLatin(clause).toLowerCase().replaceAll("’", "'").replace(/\s+/g, " ");
  return TOPICS.find((topic) => CLAUSES[topic].test(latin));
};

const LINK = /([.,;!?।\n]+|\s(?:and|aur|then|but)\s)/i;

export interface Talk {
  /** What to answer, or null when the message is only about food. */
  topic: Topic | null;
  /** The message without it. */
  rest: string;
}

/**
 * Takes such talk out of a message: "who are you and can you get me a dosa" leaves the dosa. A part
 * that names a food to leave out always stays, so an allergy cannot get lost here.
 */
export function takeTalk(text: string): Talk {
  const found: Topic[] = [];
  const parts = text.split(LINK).map((part, index) => {
    if (index % 2 === 1) return part;
    const namesAllergy = takeAvoided(hindiToLatin(part)).avoided.length > 0;
    let rest = part;
    for (const [topic, phrase] of PHRASES) {
      if (!phrase.test(rest)) continue;
      found.push(topic);
      rest = rest.replace(phrase, " ");
    }
    const topic = topicOf(rest);
    if (topic) found.push(topic);
    if (namesAllergy) return part;
    return topic ? "" : rest;
  });
  const topic = TOPICS.find((one) => found.includes(one)) ?? null;
  return {
    topic,
    rest: topic
      ? parts
          .join("")
          .replace(/^[\s\p{P}]+/u, "")
          .trim()
      : text,
  };
}
