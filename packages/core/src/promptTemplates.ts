import type { Difficulty, PlanId } from './plans.js';
import type { MapLayout } from './mapgen.js';

export interface PromptTemplate {
  id: string; title: string; category: string; tier: PlanId; difficulty: Difficulty; summary: string; prompt: string; tags: string[];
  /** Map style used when this template generates a game. */
  layout: MapLayout;
  /** Extra decoy barriers drawn on the map. */
  density: number;
  /** Optional per-turn time override in seconds (15 to 60). */
  seconds?: number;
  featured: boolean;
  /** Position in the catalogue. Higher means added later. Used for the "Recent" tab. */
  order: number;
}

const OBSTACLE = {
  shutters: 'Security shutters keep dropping on side streets.',
  barriers: 'Road barriers close on a schedule.',
  tide: 'The rising tide cuts roads one by one, and a closed road stays blocked.',
  gates: 'Gates close one after another as the clock runs down.',
  traffic: 'Traffic and roadblocks keep changing the route.',
  checkpoints: 'Checkpoints lock down one after another.',
  snow: 'Snow slides leave roads blocked on a timer.',
  bridges: 'Drawbridges and barriers close behind them.',
  crowd: 'Crowds and parade barriers block the lanes without warning.',
  lockdown: 'A lockdown seals the district gates every turn.',
} as const;
type Obs = keyof typeof OBSTACLE;

const GOAL = {
  dock: 'reach the boat at the dock', exit: 'reach the exit gate', station: 'reach the station', lighthouse: 'reach the lighthouse dock', camp: 'reach the base camp',
  terminal: 'reach the departure terminal', safe: 'reach the safe house', market: 'reach the far gate with the delivery', ferry: 'catch the last ferry', helipad: 'reach the helipad',
} as const;
type Goal = keyof typeof GOAL;

const FRAMES = [
  (p: string, v: string, o: string, g: string) => `${p}. Two friends cooperate in ${v}: the driver only sees the next intersection, while the navigator has the whole map and calls out directions. ${o} Together they must ${g} before time runs out.`,
  (p: string, v: string, o: string, g: string) => `${p}, and the clock is ticking. One friend drives ${v} and cannot see ahead, the other navigates with the full map and shouts the route. ${o} Their goal is to ${g}.`,
  (p: string, v: string, o: string, g: string) => `${p}. A driver and a navigator team up in ${v}. The navigator knows which roads will close, the driver only has the calls to trust. ${o} They have to ${g} within a few turns.`,
  (p: string, v: string, o: string, g: string) => `Set in ${p.charAt(0).toLowerCase()}${p.slice(1)}, two partners work together. The driver steers ${v} without seeing the map, the navigator reads it and calls each turn. ${o} To win they must ${g}.`,
  (p: string, v: string, o: string, g: string) => `${p}. Communication is everything: the navigator sees the full map, the driver sees one junction at a time in ${v}. ${o} Together they need to ${g} before the last turn.`,
];

type Row = [id: string, title: string, category: string, tier: PlanId, difficulty: Difficulty, place: string, vehicle: string, obstacle: Obs, goal: Goal, summary: string, tags: string[], seconds?: number, featured?: boolean];
const ROWS: Row[] = [
  // ---- Free ----
  ['museum-night-heist', 'Museum Night Heist', 'Mystery', 'FREE', 'STANDARD', 'A quiet night inside a grand museum', 'a getaway car', 'shutters', 'dock', 'Slip out of a darkened museum before the gates lock.', ['heist', 'night'], undefined, true],
  ['harbor-rush', 'Harbor Rush', 'Arcade', 'FREE', 'EASY', 'A busy harbour at sunset', 'a delivery van', 'gates', 'ferry', 'A quick, friendly dash across the docks.', ['fast', 'docks'], 40, true],
  ['market-maze', 'Night Market Maze', 'Puzzle', 'FREE', 'STANDARD', 'A crowded night market full of narrow lanes', 'a delivery van', 'shutters', 'exit', 'Thread a van through lanes as stalls close.', ['market', 'puzzle']],
  ['rooftop-chase', 'Rooftop Chase', 'Adventure', 'FREE', 'STANDARD', 'A city of bridges and rooftops at dusk', 'a courier scooter', 'barriers', 'helipad', 'Cross a city of bridges to the extraction point.', ['city', 'chase']],
  ['festival-getaway', 'Festival Getaway', 'Party', 'FREE', 'EASY', 'A music festival site packed with crowds', 'a tiny car', 'crowd', 'exit', 'Escape a packed festival with your best friend.', ['party', 'friends'], 45, true],
  ['snow-pass-escape', 'Snow Pass Escape', 'Cooperation', 'FREE', 'STANDARD', 'A snowy mountain pass with a storm closing in', 'a rescue truck', 'snow', 'station', 'Race down the pass before the road closes.', ['snow', 'co-op'], undefined, true],
  ['carnival-dash', 'Carnival Dash', 'Party', 'FREE', 'EASY', 'A carnival of lights and rides after dark', 'a golf cart', 'crowd', 'exit', 'Weave a golf cart through rides and crowds.', ['carnival', 'fun'], 45],
  ['library-lockdown', 'Library Lockdown', 'Mystery', 'FREE', 'STANDARD', 'A giant old library after closing time', 'a book-cart on wheels', 'lockdown', 'exit', 'Find the way out before every door locks.', ['library', 'quiet']],
  ['ferry-terminal', 'Ferry Terminal', 'Casual', 'FREE', 'EASY', 'A ferry terminal on a foggy morning', 'an old taxi', 'gates', 'ferry', 'A calm, forgiving run to catch the ferry.', ['ferry', 'relaxed'], 45],
  ['old-town-detour', 'Old Town Detour', 'Puzzle', 'FREE', 'STANDARD', 'The twisting streets of an old town', 'a motorbike with a sidecar', 'traffic', 'station', 'Every shortcut has a catch in these old streets.', ['detour', 'puzzle']],
  ['canal-crawl', 'Canal Crawl', 'Casual', 'FREE', 'EASY', 'A sleepy canal district in the early morning', 'a cargo trike', 'bridges', 'dock', 'Cross the canals before the bridges lift.', ['canal', 'cosy'], 45],
  ['boardwalk-bolt', 'Boardwalk Bolt', 'Arcade', 'FREE', 'EASY', 'A seaside boardwalk on a summer night', 'a golf cart', 'crowd', 'exit', 'A short, bright sprint along the boardwalk.', ['seaside', 'quick'], 35],
  ['farm-to-market', 'Farm to Market', 'Simulation', 'FREE', 'EASY', 'A farm district at sunrise with produce to deliver', 'a cargo truck', 'barriers', 'market', 'Deliver the harvest before the market opens.', ['delivery', 'farm'], 45],
  ['vineyard-escape', 'Vineyard Escape', 'Adventure', 'FREE', 'STANDARD', 'A hillside vineyard during the harvest', 'a farm jeep', 'gates', 'exit', 'Wind through the vines before the gates shut.', ['vineyard', 'harvest']],
  ['airport-sprint', 'Airport Sprint', 'Competition', 'FREE', 'STANDARD', 'A busy airport on the morning of a big trip', 'an airport shuttle', 'checkpoints', 'terminal', 'Beat the boarding call through the checkpoints.', ['airport', 'race'], 25],
  ['campus-cutthrough', 'Campus Cut-through', 'Casual', 'FREE', 'EASY', 'A sprawling university campus during exam week', 'a campus buggy', 'barriers', 'exit', 'Find the quickest path across campus.', ['campus', 'easy'], 45],
  ['stadium-exit', 'Stadium Exit', 'Competition', 'FREE', 'STANDARD', 'A stadium emptying after the final whistle', 'a team minibus', 'crowd', 'exit', 'Be first out of the car park.', ['stadium', 'race'], 25],
  ['lantern-festival', 'Lantern Festival', 'Party', 'FREE', 'EASY', 'A lantern festival along the river', 'a decorated rickshaw', 'crowd', 'dock', 'Glide through lantern-lit lanes to the river.', ['lanterns', 'festival'], 45],
  ['jungle-trail', 'Jungle Trail', 'Adventure', 'FREE', 'STANDARD', 'A jungle trail with old rope bridges', 'an expedition jeep', 'bridges', 'camp', 'Reach camp before the bridges give way.', ['jungle', 'expedition']],
  ['ski-resort-descent', 'Ski Resort Descent', 'Cooperation', 'FREE', 'STANDARD', 'A ski resort at the end of a long day', 'a snowmobile', 'snow', 'station', 'Get down the slopes as the lifts close.', ['ski', 'winter']],
  ['temple-ruins', 'Temple Ruins', 'Mystery', 'FREE', 'STANDARD', 'Ancient temple ruins in the hills', 'an explorer buggy', 'lockdown', 'safe', 'Escape the ruins as the doors seal.', ['ruins', 'explorer']],
  ['harvest-moon-delivery', 'Harvest Moon Delivery', 'Simulation', 'FREE', 'EASY', 'A harvest moon night with crates to deliver', 'a cargo trike', 'barriers', 'market', 'A gentle night delivery run.', ['delivery', 'night'], 45],
  ['tram-line-twist', 'Tram Line Twist', 'Strategy', 'FREE', 'STANDARD', 'A tram network winding through a hillside town', 'a repair cart', 'gates', 'station', 'Plan around closing level crossings.', ['tram', 'planning']],
  ['pier-pressure', 'Pier Pressure', 'Arcade', 'FREE', 'STANDARD', 'A wooden pier town on a stormy evening', 'a fish truck', 'tide', 'dock', 'Beat the storm surge to the end of the pier.', ['pier', 'storm'], 25],
  ['mountain-supply-run', 'Mountain Supply Run', 'Cooperation', 'FREE', 'STANDARD', 'A high mountain valley with supplies to deliver', 'a supply truck', 'snow', 'camp', 'Get supplies to base camp before the pass closes.', ['mountain', 'supplies']],
  ['night-shift-courier', 'Night Shift Courier', 'Simulation', 'FREE', 'EASY', 'A sleeping city on the night shift', 'a courier scooter', 'traffic', 'safe', 'A quiet courier run through empty streets.', ['courier', 'night'], 45],
  ['sunrise-causeway', 'Sunrise Causeway', 'Casual', 'FREE', 'EASY', 'A lakeside causeway at sunrise', 'a vintage convertible', 'tide', 'dock', 'Cross the causeway as the water rises.', ['lake', 'sunrise'], 45],
  ['bazaar-backstreets', 'Bazaar Backstreets', 'Puzzle', 'FREE', 'STANDARD', 'A bustling bazaar and its backstreets', 'a handcart', 'shutters', 'exit', 'Read the shutters and find the way through.', ['bazaar', 'puzzle']],
  ['castle-gate-gambit', 'Castle Gate Gambit', 'Strategy', 'FREE', 'STANDARD', 'A medieval castle town with gates in every wall', 'a supply wagon', 'gates', 'exit', 'Time your route around the castle gates.', ['castle', 'gates']],
  ['lakeside-lights', 'Lakeside Lights', 'Casual', 'FREE', 'EASY', 'A lakeside village lit by evening lights', 'a little electric car', 'barriers', 'dock', 'A relaxed evening drive to the dock.', ['village', 'cosy'], 45],
  // ---- Premium ----
  ['vault-blackout', 'Vault Blackout', 'Mystery', 'PREMIUM', 'HARD', 'A citywide blackout and an old bank vault just opened', 'a getaway car', 'lockdown', 'dock', 'A four-turn escape through a city in lockdown.', ['heist', 'hard'], undefined, true],
  ['neon-alley-run', 'Neon Alley Run', 'Arcade', 'PREMIUM', 'EXPERT', 'A rainy neon district made of tight alleys', 'a courier scooter', 'gates', 'dock', 'A long expert route through a neon maze.', ['neon', 'expert'], 20, true],
  ['desert-convoy', 'Desert Convoy', 'Adventure', 'PREMIUM', 'HARD', 'A desert of canyon roads and old bridges', 'a convoy truck', 'bridges', 'camp', 'Guide a convoy across canyon roads.', ['desert', 'convoy']],
  ['opera-house-escape', 'Opera House Escape', 'Mystery', 'PREMIUM', 'HARD', 'A grand opera house on opening night', 'a stage-door van', 'lockdown', 'dock', 'Escape backstage as every exit locks.', ['theatre', 'escape']],
  ['metro-switchback', 'Metro Switchback', 'Strategy', 'PREMIUM', 'EXPERT', 'A sprawling metro district of switchback streets', 'a night courier bike', 'gates', 'terminal', 'A five-turn route through a large metro map.', ['metro', 'strategy']],
  ['lighthouse-run', 'Lighthouse Run', 'Cooperation', 'PREMIUM', 'HARD', 'A rocky coast where the tide is rising', 'a rescue truck', 'tide', 'lighthouse', 'Race the tide to the lighthouse dock.', ['coast', 'co-op'], undefined, true],
  ['spaceport-scramble', 'Spaceport Scramble', 'Arcade', 'PREMIUM', 'EXPERT', 'A busy spaceport on launch day', 'a service rover', 'checkpoints', 'terminal', 'Reach the launch gate before lift-off.', ['space', 'expert'], 20, true],
  ['glacier-crossing', 'Glacier Crossing', 'Adventure', 'PREMIUM', 'HARD', 'A glacier crossing at first light', 'a tracked snow truck', 'snow', 'camp', 'Cross the ice before the cracks spread.', ['glacier', 'ice']],
  ['volcano-evacuation', 'Volcano Evacuation', 'Cooperation', 'PREMIUM', 'EXPERT', 'A volcano island with an evacuation underway', 'an evacuation bus', 'checkpoints', 'ferry', 'Reach the last ferry as roads vanish.', ['volcano', 'rescue'], 20],
  ['shipyard-standoff', 'Shipyard Standoff', 'Strategy', 'PREMIUM', 'HARD', 'A crowded shipyard before a storm', 'a dock forklift', 'gates', 'dock', 'Out-plan the closing gates of the yard.', ['shipyard', 'planning']],
  ['skyline-heist', 'Skyline Heist', 'Mystery', 'PREMIUM', 'EXPERT', 'A glittering skyline and a penthouse job gone wrong', 'a getaway car', 'lockdown', 'helipad', 'Reach the helipad through a locked-down city.', ['heist', 'expert']],
  ['racetrack-relay', 'Racetrack Relay', 'Competition', 'PREMIUM', 'HARD', 'An old racetrack and its service roads', 'a pace car', 'barriers', 'exit', 'Use the service roads to beat the final lap.', ['racing', 'speed'], 20],
  ['archipelago-ferry', 'Archipelago Ferry', 'Simulation', 'PREMIUM', 'HARD', 'An archipelago of ferry stops', 'a supply van', 'tide', 'ferry', 'Plan a delivery loop around the tides.', ['islands', 'delivery']],
  ['bunker-breakout', 'Bunker Breakout', 'Mystery', 'PREMIUM', 'EXPERT', 'A cold war bunker complex under a hill', 'a service cart', 'lockdown', 'exit', 'Break out before the last door seals.', ['bunker', 'expert']],
  ['quarry-run', 'Quarry Run', 'Puzzle', 'PREMIUM', 'HARD', 'A stone quarry with winding haul roads', 'a dump truck', 'barriers', 'exit', 'Read the haul roads before the blasting starts.', ['quarry', 'puzzle']],
  ['monsoon-market', 'Monsoon Market', 'Puzzle', 'PREMIUM', 'HARD', 'A monsoon night in a flooded market', 'a rickshaw', 'tide', 'safe', 'Find dry roads as the water climbs.', ['monsoon', 'market']],
  ['highway-pileup', 'Highway Pile-up', 'Arcade', 'PREMIUM', 'EXPERT', 'A highway interchange in rush hour', 'a tow truck', 'traffic', 'exit', 'Thread a tow truck through closing lanes.', ['highway', 'expert'], 20],
  ['palace-masquerade', 'Palace Masquerade', 'Party', 'PREMIUM', 'HARD', 'A palace masquerade ball that must be left unseen', 'a carriage', 'gates', 'exit', 'Slip away from the ball before the doors close.', ['palace', 'party']],
  ['swamp-pilot', 'Swamp Pilot', 'Adventure', 'PREMIUM', 'HARD', 'A marsh and swamp delta at dusk', 'an airboat on trailers', 'tide', 'dock', 'Pick the passable channels at dusk.', ['swamp', 'delta']],
  ['midnight-express', 'Midnight Express', 'Strategy', 'PREMIUM', 'EXPERT', 'The midnight express route through a rail yard', 'a yard shunter', 'gates', 'terminal', 'Reach the terminal before the last train.', ['rail', 'expert']],
  ['orbit-station-dock', 'Orbit Station Dock', 'Simulation', 'PREMIUM', 'EXPERT', 'A ring-shaped orbit station and its service corridors', 'a service rover', 'lockdown', 'dock', 'Reach the docking ring as hatches close.', ['space', 'station']],
  ['aquarium-after-hours', 'Aquarium After Hours', 'Mystery', 'PREMIUM', 'HARD', 'An aquarium after hours with locked tunnels', 'a maintenance cart', 'lockdown', 'exit', 'Find the one tunnel that stays open.', ['aquarium', 'quiet']],
  ['convention-chaos', 'Convention Chaos', 'Party', 'PREMIUM', 'HARD', 'A packed convention centre on the final day', 'a catering cart', 'crowd', 'exit', 'Push through the crowds to the loading dock.', ['convention', 'party']],
  ['arctic-research-run', 'Arctic Research Run', 'Cooperation', 'PREMIUM', 'EXPERT', 'An arctic research station in a blizzard', 'a tracked snow truck', 'snow', 'safe', 'Reach the safe house before the whiteout.', ['arctic', 'expert']],
];

const LAYOUTS: MapLayout[] = ['grid', 'corridor', 'tower', 'sprawl'];
export const TEMPLATES: PromptTemplate[] = ROWS.map(([id, title, category, tier, difficulty, place, vehicle, obs, goal, summary, tags, seconds, featured], i) => ({
  id, title, category, tier, difficulty, summary, tags, seconds, featured: !!featured, order: i,
  layout: LAYOUTS[i % LAYOUTS.length]!,
  density: tier === 'PREMIUM' ? 2 + (i % 2) : i % 3,
  prompt: FRAMES[i % FRAMES.length]!(place, vehicle, OBSTACLE[obs], GOAL[goal]),
}));
export const templateById = (id: string) => TEMPLATES.find((t) => t.id === id);
export const TEMPLATE_CATEGORIES = [...new Set(TEMPLATES.map((t) => t.category))];
