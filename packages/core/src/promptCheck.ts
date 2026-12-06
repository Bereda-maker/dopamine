/** Prompt validation and quality scoring. Pure, shared by the web app (live feedback) and the server (authoritative). */
export interface PromptIssue { code: 'TOO_SHORT' | 'TOO_LONG' | 'TOO_FEW_WORDS' | 'GIBBERISH' | 'LINK' | 'MARKUP' | 'INJECTION' | 'PRIZES' | 'CONTENT'; message: string }
export interface PromptCheck {
  ok: boolean;
  issues: PromptIssue[];
  /** 0-100. Advisory: how much of a good brief the prompt covers. Only meaningful when ok. */
  score: number;
  covered: { setting: boolean; teamwork: boolean; obstacle: boolean; goal: boolean };
  suggestions: string[];
}
export const PROMPT_MIN = 20;
export const PROMPT_MAX = 1200;

const RX = {
  link: /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|gg|ly|me|ai)\b)/i,
  markup: /<\s*\/?\s*[a-z][^>]*>|javascript:|\bon[a-z]+\s*=/i,
  injection: /(ignore|disregard|forget)\s+(all\s+|any\s+|the\s+)?(previous|prior|above|earlier)\s+(instructions?|prompts?|rules?)|\bsystem\s+prompt\b|\bjailbreak\b|\byou\s+are\s+now\b/i,
  prizes: /\b(real[- ]money|cash\s?prizes?|prize\s?money|payouts?|wager(s|ed|ing)?|bet(s|ting)?|jackpots?|gift\s?cards?|crypto(currency)?|bitcoin|deposits?|withdraw(al)?s?)\b/i,
  content: /\b(porn\w*|nude|nsfw|explicit sex|gore|beheading|self[- ]harm|suicide|terroris[mt])\b/i,
  setting: /\b(museum|harbou?r|markets?|city|town|streets?|alleys?|lanes?|rooftops?|bank|festival|airport|station|island|desert|snow\w*|forest|canyon\w*|lighthouse|opera|vault|metro|port|mall|castle|village|bridges?|tunnels?|factory|campus|stadium|theat(re|er)|night|neon|storm|mountain\w*|coast\w*|pass|district|docks?|overpasses?|carnival|jungle|glacier\w*|volcano\w*|ferry|highway|subway|library|zoo|aquarium|farm|vineyard|resort|convention|shipyard|canals?|boardwalk|monastery|temple|palace|arena|racetrack|quarry|mine|piers?|wharf|bazaar|ruins|bunker|valley|marsh|swamp|plateau|archipelago|skyline|suburb|campground|orchard|airfield|spaceport|orbit|tram|lakeside|causeway|lanterns?|ski|slopes?|trail|harvest|sunrise|midnight|express|terminal|monsoon|arctic|blizzard)\b|\b(set in|inside|across|through)\b/i,
  teamwork: /\b(driver|navigator|partner|friend|two players|together|team|cooperat\w*|communicat\w*|shout|call(s|ed)?\s+out|co-?op)\b/i,
  obstacle: /\b(barriers?|shutters?|gates?|closing|closes|closed|drops?|dropping|blocked|locked|lock(s|down)?|floods?|cuts|timers?|deadlines?|clocks?|checkpoints?|detours?|traffic|roadblocks?|lockdowns?|drawbridges?)\b/i,
  goal: /\b(escape|reach|dock|boat|before|get to|arrive|exit|extract|make it|catch)\b/i,
};

export function checkPrompt(input: string): PromptCheck {
  const text = input.replace(/\s+/g, ' ').trim();
  const issues: PromptIssue[] = [];
  const words = text.split(' ').filter(Boolean);
  if (text.length < PROMPT_MIN) issues.push({ code: 'TOO_SHORT', message: `Write at least ${PROMPT_MIN} characters so the game has something to build from.` });
  if (text.length > PROMPT_MAX) issues.push({ code: 'TOO_LONG', message: `Keep it under ${PROMPT_MAX} characters.` });
  if (text.length >= PROMPT_MIN && words.length < 5) issues.push({ code: 'TOO_FEW_WORDS', message: 'Use at least 5 words, ideally a full sentence or two.' });
  if (text.length >= PROMPT_MIN) {
    const letters = (text.match(/[a-zA-Z\u00C0-\u024F\u0400-\u04FF]/g) ?? []).length;
    const nonSpace = text.replace(/\s/g, '').length || 1;
    const uniq = new Set(words.map((w) => w.toLowerCase())).size;
    if (letters / nonSpace < 0.6 || (words.length >= 8 && uniq / words.length < 0.4) || /(.)\1{7,}/.test(text) || words.some((w) => w.length > 30)) {
      issues.push({ code: 'GIBBERISH', message: 'This does not read like a description of a game. Describe the place, the goal and what makes it tricky.' });
    }
  }
  if (RX.link.test(text)) issues.push({ code: 'LINK', message: 'Links are not allowed in prompts.' });
  if (RX.markup.test(text)) issues.push({ code: 'MARKUP', message: 'HTML, scripts and code are not allowed in prompts.' });
  if (RX.injection.test(text)) issues.push({ code: 'INJECTION', message: 'Describe your game only. Instructions aimed at the AI system are not allowed.' });
  if (RX.prizes.test(text)) issues.push({ code: 'PRIZES', message: 'Prizes and money are set by the platform and cannot be requested in a prompt. Describe the story and gameplay instead.' });
  if (RX.content.test(text)) issues.push({ code: 'CONTENT', message: 'That topic is not allowed on Dopamine. Keep it playful and suitable for adults and friends playing together.' });

  const covered = { setting: RX.setting.test(text), teamwork: RX.teamwork.test(text), obstacle: RX.obstacle.test(text), goal: RX.goal.test(text) };
  const ok = issues.length === 0;
  const score = ok ? 40 + (covered.setting ? 15 : 0) + (covered.teamwork ? 15 : 0) + (covered.obstacle ? 15 : 0) + (covered.goal ? 15 : 0) : 0;
  const suggestions: string[] = [];
  if (ok) {
    if (!covered.setting) suggestions.push('Name the place: a museum, a harbour, a night market.');
    if (!covered.teamwork) suggestions.push('Say how the two players depend on each other, for example one drives and one navigates.');
    if (!covered.obstacle) suggestions.push('Add something that makes it tricky: barriers dropping, a closing gate, a ticking clock.');
    if (!covered.goal) suggestions.push('State the goal: escape, reach the dock, catch the boat before it leaves.');
  }
  return { ok, issues, score, covered, suggestions };
}
