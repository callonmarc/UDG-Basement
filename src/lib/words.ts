/** Letters people swap in to get around a filter. */
const LOOKALIKES: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", а: "a", е: "e", о: "o", с: "c", і: "i", к: "k", р: "p", у: "y", х: "x" };

const letters = (text: string) => text.replace(/[01345аеосікрух]/g, (letter) => LOOKALIKES[letter] ?? letter);

function plain(text: string): string {
  const low = text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f\u00ad\u200b-\u200f\u2060\ufeff]/g, "")
    .toLowerCase();
  return letters(low)
    .replace(/[’‘`]/g, "'")
    .replace(/(?<=[a-z])[!|](?=[a-z])/g, "i")
    .replace(/(?<=[a-z])@(?=[a-z])/g, "a")
    .replace(/(?<=[a-z])\$(?=[a-z])/g, "s");
}

/** Matches the word stretched out, or with dots and spaces between the letters. */
const spaced = (word: string) => [...word].map((letter) => `${letter}+`).join("[^a-z0-9]{0,2}");

// Regular cussing is fine here, and so is how people in the scene talk to each other. These aren't.
const LONG = ["nigger", "faggot", "wetback", "raghead", "towelhead", "sandnigger", "porchmonkey"];
const SHORT = ["fags?", "kikes?", "spics?", "chinks?", "gooks?", "trann(?:y|ies)", "beaners?"];
const SLUR = new RegExp(`(?<![a-z0-9])(?:${LONG.map(spaced).join("|")}|(?:${SHORT.join("|")})(?![a-z0-9]))`);
const SLUR_NAME = new RegExp(LONG.join("|"));

const YOU = "(?:you|u|ya|yall|y'all)";
const YOURS = "(?:your|ur|yo) (?:\\w+ )?(?:family|fam|mom|moms|mama|momma|mother|dad|father|sister|brother|kids?|son|daughter|wife|girl|girlfriend|boyfriend|friends?|dog|head|face|ass)";
const WILL = "(?:i'?ll|i will|i'?ma|imma|i'?m a|i'?m (?:gonna|gunna|going to|gon|finna|bout to|about to)|i'?d|i (?:wanna|want to|should)|we'?ll|we (?:gonna|gon|finna|going to)|somebody (?:should|needs? to)|someone (?:should|needs? to))";
const HURT = "(?:kill|murder|stab|rape|behead|strangle)";
// "I'll shoot you the stems" and "shoot your video" get said here all day, so these only count when nothing's being sent.
const ALONE = "(?=\\s*(?:$|[.,!?;\\n]|(?:up|dead|tomorrow|tonight|today|if|when|bitch|and)\\b|in the\\b|on sight\\b))";
// "imma kill you on this beat" is just rap.
const MUSIC = "(?![^.?!\\n]{0,24}\\b(?:on|over|with|in) (?:(?:this|the|that|a|my|any|every) )?(?:\\w+ )?(?:beat|track|mic|verse|song|instrumental|hook|remix|feature|battle|cypher|booth|bars|flow)s?\\b)";
const THREAT = new RegExp(
  [
    `\\b${WILL} (?:\\w+ )?${HURT} ${YOU}\\b${MUSIC}`,
    `\\b${WILL} (?:\\w+ )?(?:shoot|jump) ${YOU}${ALONE}`,
    `\\b${WILL} (?:\\w+ )?(?:shoot|jump|${HURT}) ${YOURS}\\b`,
    `\\b(?:go |just |should |please )*(?:kill|hang|shoot) (?:yourself|urself|yoself|ya self|ur self|your self)\\b`,
    `\\bkys\\b`,
    `\\b(?:i )?hope (?:you|u|ya) (?:die|get (?:raped|shot|killed|murdered))\\b`,
    `\\byou(?:'re| are) (?:a )?dead (?:when|if) i\\b`,
  ].join("|"),
);
const KIDS = /\b(?:child|kiddie|kiddy|preteen|underage|toddler) ?(?:porn|nudes?|sex)\b/;

/** What to tell somebody whose words can't go up, or "" when they're fine. */
export function refuseWords(...texts: string[]): string {
  for (const text of texts) {
    if (!text) continue;
    const said = plain(text);
    if (SLUR.test(said)) return "That has a slur in it. Take it out and try again.";
    if (THREAT.test(said)) return "That reads like a threat. Say it another way.";
    if (KIDS.test(said)) return "That can't go on here.";
  }
  return "";
}

/** Usernames have no spaces, so this looks inside them too. */
export function refuseName(username: string): string {
  const said = plain(username);
  return SLUR_NAME.test(said.replace(/[^a-z]/g, "")) || refuseWords(username.replace(/_/g, " ")) ? "Pick a different username." : "";
}
