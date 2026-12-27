import { numberWord } from "./numbers.ts";

/**
 * Words of a request that name no food, restaurant or cuisine. One list serves the search, the
 * question back, cancelling and allergies, so they cannot disagree about what a sentence is about.
 */
const SMALL_TALK = new Set(
  [
    "a add an and any anything all also am are at be but by can cannot could did do does for from had has have here how i if im in is it its just me my mine no not nothing of off on one ones or our out plus so some someone something stuff than that the their them then there these thing things this those to too up us was we what whatever when where which who why will with would yes you your",
    // What is left of "I'm", "that's", "we've" and "don't"
    "d don ll m re s t ve",
    "arrive arrives bring deliver delivered delivery eat eating everything feel feeling find get give go going help know let like list look looking love made make need order ordering orders place say see send serve serves shall should show suggest suggestion suggestions recommend recommended tell think try want wanna",
    "budget cost fine forget limit matter matters money paisa paise price prices problem tension",
    "colleagues dozen family friend friends guests home husband kids more office party people person persons plate plates portion portions serving servings team tomorrow wife",
    "afternoon best big delicious different evening good great hello hey hi hot hungry mood morning new nice now cool correct done ok okay okk perfect please pls plz really right special starving sure surprise tasty thank thanks today tonight very yep yeah yea yummy",
    // Menus here do not say which course a dish is.
    "course courses dish dishes main mains starter starters swap",
    "fan he her him his she",
    "love loves loved hate hates grandma grandpa mom mummy maa mother dad papa father brother sister kid child son daughter cook cooks cooked cooking style tight chalega chalegi closest nearest similar",
    "actually they whoever else menu menus goes along plan sa si between choose compare comparison decide difference idea ideas kaise pick safe versus vs",
    "aaj accha acha achha aur bahut batao bhai bhej bhejo bhi bhook bhookh bilkul bro chahiye dijiye dude genie haan hai ho hum humein isme ise isko usme jee ji ka kar karna karni karo ke khana khane khau khaun khila khilao ki ko kuch kya lagi man mangao mangwa mangwao mein mera meri mujhe namaste se sir wala wali ya yaar yar yeh",
    "rating ratings rated stars",
    "dikha dikhao dila dilao dilwa garam hoon jaye jayega mil milega milegi sakta sakti sakte thoda thodi zara",
    // How people type in a hurry
    "available stock gimme gonna h ha haa hn n other plzz somthing sumthing thik theek tonite u ur wait",
    "aaya aaye aayi bhejna bhejdo bhejde bhuk chalo daal daaldo de dede dedo dena der dijiyega fir ghar hatado hua hui kaha kahan karde kardena kardo kitna kitne kitni krdo lagado lagao laga lagega lagegi lao log logo manga mangado mangana mangwado mangwana pe phir plat rehne rehno wahi woh",
  ].flatMap((line) => line.split(" ")),
);

export const isSmallTalk = (word: string) =>
  SMALL_TALK.has(word) || numberWord(word) !== undefined || /^x?\d+x?$/.test(word);
