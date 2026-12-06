export type Block = { h?: string; p?: string; ul?: string[]; ol?: string[]; ex?: string };
export interface Guide { slug: string; title: string; summary: string; minutes: number; blocks: Block[] }

/** Guides describe how Dopamine actually behaves today. Update them with the product. */
export const GUIDES: Guide[] = [
  { slug: 'write-a-great-prompt', title: 'Write a prompt that makes a great game', minutes: 4, summary: 'The four ingredients every good brief has, with before and after examples.',
    blocks: [
      { p: 'A prompt is a short brief for a two-player game. The writer turns it into a story, and the engine builds a map that can always be won. The more clearly you describe the feel, the better the result.' },
      { h: 'The four ingredients', ol: ['A place: a museum at night, a harbour at sunset, a snowy pass.', 'Two players who depend on each other: one drives and sees one junction at a time, the other has the map and calls the route.', 'Something that makes it tricky: barriers that drop, gates that close, a rising tide, a clock.', 'A clear goal: reach the dock, escape through the exit, catch the last ferry.'] },
      { h: 'Before and after', ex: 'Before: "A fun car game for friends."' }, { ex: 'After: "A crowded night market full of narrow lanes. One friend drives and the other navigates and calls out which shutters close, so together they escape through the exit before the gate drops."' },
      { p: 'The second version names the place, the teamwork, the obstacle and the goal, so it scores 100 on the quality meter.' },
      { h: 'Tips', ul: ['Two or three sentences is plenty. The limit is 1,200 characters.', 'Describe feelings and places, not rules. Rules and timing come from the difficulty you pick.', 'Start from a template and change the setting. It is the fastest way to a good brief.'] },
    ] },
  { slug: 'the-quality-meter', title: 'How the quality meter works', minutes: 3, summary: 'What the score checks, what blocks a prompt, and why a low score is not a failure.',
    blocks: [
      { p: 'As you type, Dopamine checks your prompt instantly in your browser. The server runs the same checks again when you generate, so what you see is what counts.' },
      { h: 'The score', p: 'A valid prompt starts at 40. You add 15 for each of four things: a place, two players depending on each other, something tricky, and a clear goal. A score below 100 is advice, not a block. The checklist says in words which parts are missing.' },
      { h: 'What blocks a prompt', ul: ['Fewer than 20 characters, more than 1,200, or fewer than 5 words.', 'Text that does not read like a description, such as keyboard mashing or one repeated word.', 'Links, HTML or code.', 'Instructions aimed at the AI, such as "ignore previous instructions".', 'Requests for money, prizes, betting or payouts. Prizes are set by the platform and are switched off.', 'Content that is not suitable for friends playing together.'] },
      { p: 'These checks are automatic and not perfect. A harmless prompt may occasionally be blocked, and every game is still reviewed by a person before players can see it.' },
    ] },
  { slug: 'choosing-a-difficulty', title: 'Choosing a difficulty', minutes: 3, summary: 'Turns, time and map size for each level, and which plan unlocks them.',
    blocks: [
      { p: 'Difficulty sets the number of turns, the time per turn and the size of the map. You choose it when you generate.' },
      { ul: ['Easy: 3 turns, 45 seconds each, a small map. Free.', 'Standard: 3 turns, 30 seconds each. Free.', 'Hard: 4 turns, 25 seconds each, a bigger map with more barriers. Premium.', 'Expert: 5 turns, 20 seconds each, a large map. Premium.'] },
      { h: 'Map styles', p: 'Templates also pick a map style: a city grid, a long corridor, a tall tower or a wide sprawl. The style changes the shape of the map and how the route winds.' },
      { h: 'A good rule', p: 'Start one level easier than you think. A round that friends finish and want to replay beats one that nobody can win. You can raise the difficulty in a new version later.' },
    ] },
  { slug: 'playtest-with-a-friend', title: 'Playtest with a friend', minutes: 3, summary: 'How test rooms work and what to look for in the first round.',
    blocks: [
      { p: 'Before you can submit, you must finish at least one test round. A test room is private. Only people you invite can join, and test rounds never count in public stats or the creator fund.' },
      { ol: ['Open your game in the builder and press "Save and start a test room".', 'Invite a friend by username from the lobby, or send them the invitation link.', 'Play the round. One of you is the driver and the other is the navigator.', 'Afterwards, ask what was confusing and whether they wanted to play again.'] },
      { h: 'What to look for', ul: ['Did the navigator find the route without guessing?', 'Did the time feel tense but fair?', 'Did the barrier labels (T2 means the road closes on turn 2) make sense?'] },
      { p: 'If you change the game after testing, it returns to draft and needs a fresh test round. That keeps the version players see the version you tested.' },
    ] },
  { slug: 'getting-through-review', title: 'Getting through review', minutes: 3, summary: 'The path from draft to published, and what reviewers look at.',
    blocks: [
      { p: 'Every game is reviewed by a person before players can see it.' },
      { p: 'The path is: Draft, Testing, Submitted, Under review, Approved, Published. A game can also be Rejected, Suspended or Archived. You see the reviewer\'s message in My games.' },
      { h: 'What reviewers check', ul: ['The title, tagline and description are clear and suitable.', 'The rules and objective match what the game does.', 'The map plays well and has no problems.', 'There is nothing about prizes, money or anything that breaks the community guidelines.'] },
      { h: 'Changing a live game', p: 'A published version never changes. To update it, create a new version. It goes through review again while players keep playing the live one, and replaces it when published.' },
    ] },
  { slug: 'what-prompts-can-change', title: 'What prompts can and cannot change', minutes: 3, summary: 'The format, the rules and the prize controls that stay under platform control.',
    blocks: [
      { h: 'Your prompt shapes', ul: ['The place and story.', 'The mood and tone.', 'The names and descriptions of the two roles.', 'Indirectly, the category and tags.'] },
      { h: 'The platform controls', ul: ['The turns, timing and map size, set by the difficulty.', 'The map itself, built by the engine so it is always winnable with one correct route.', 'Prizes, money and payouts. These are not part of any game and are switched off.', 'The game format. Today every game is a two-player cooperative getaway. More formats are planned.'] },
      { h: 'Plans', p: 'Free and Premium change how many games you can generate and keep, which difficulties and templates you can use, and how large your games can be. They never change how games are ranked, which games are reviewed first, or how the creator fund is shared. Players always play for free.' },
      { h: 'Earning', p: 'Creators earn through a monthly creator fund that rewards verified adults who return to your game on a later day. It is simulated for now, and every step of a statement is visible to you.' },
    ] },
];
export const guideBySlug = (s: string) => GUIDES.find((g) => g.slug === s);
