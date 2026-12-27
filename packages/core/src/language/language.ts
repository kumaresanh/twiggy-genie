export type Language = "english" | "hinglish" | "hindi";

const HINGLISH =
  /\b(?:hai|hain|ho|hua|kaise|kaun|tum|tu|teri|tera|aap|yaar|bhai|aaj|gaya|namaste|kya|kitn[aei]|mujhe|chahiye|haan|kar|karo|kardo|dikhao|batao|wala|wali|kuch|khana|khaun|teekha|teekhi|halka|nahi|nahin|aur|mera|meri|abhi|jaldi|sasta|ke|ka|ki|se|ise|isko|jagah|hatao|hata|hatado|haa|thik|dedo|dena|de\s+do|krdo|chalo|phir|rehne|laga|lagao|mangwana|bhejna|bhuk|bhejo|bhej|mangao|mangwa|baarish|garmi|theek|ji|doston)\b/i;

/** The language to answer in. Hindi in Latin letters gets Latin letters back. */
export function languageOf(text: string): Language {
  if (/[\u0900-\u097f]/.test(text)) return "hindi";
  return HINGLISH.test(text) ? "hinglish" : "english";
}
