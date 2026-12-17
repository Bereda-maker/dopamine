import { Link } from 'react-router-dom';
import { Cover } from '../art';
import { Icon } from '../icons';
import { get, type GameCardData, useAsync } from '../lib/api';
import { Avatar, LinkButton, usePageTitle } from '../ui';
import { SiteFooter } from './Prompts';

const FEATURED_GAME_SAMPLES = [
  { title: 'Getaway Plan', mode: 'CO-OP', modeClass: 'coop', creator: 'Independent Creator', creatorInitial: 'I', hook: 'One escape. Can you make it to the boat?', image: '/images/featured-games/getaway-plan.webp', alt: 'A getaway car and motorcycle racing through a city at dusk' },
  { title: 'Precision Rush', mode: 'SOLO', modeClass: 'solo', creator: 'Creator', creatorInitial: 'C', hook: 'Test your precision.', image: '/images/featured-games/precision-rush.webp', alt: 'A colorful runner racing across a bright obstacle course' },
  { title: 'Hidden Signals', mode: 'MULTIPLAYER', modeClass: 'multiplayer', creator: 'Creator', creatorInitial: 'C', hook: 'Think together. Win together.', image: '/images/featured-games/hidden-signals.webp', alt: 'Three players approach a glowing signal in a neon city' },
] as const;

type CreatorShowcaseResponse = {
  creator: { handle: string; displayName: string; avatarColor: string; avatarUrl: string | null; bio: string | null };
  games: GameCardData[];
};

const TRUST_PILLARS = [
  { icon: 'gamepad', title: 'Original experiences', text: 'Two-player co-op built around fresh ideas and shared decisions.' },
  { icon: 'users', title: 'Social by design', text: 'Room invites, lobby presence, and chat make it easy to play together.' },
  { icon: 'heart', title: 'Creator-powered', text: 'Discover published games and follow the creators behind them.' },
  { icon: 'shield', title: 'Clear play', text: 'Every round is free. Results are simulated. No prizes are awarded.' },
] as const;

const SECTION_TRANSITION_PATHS = {
  layered: [
    'M0 42 C180 102 310 18 520 45 C740 74 918 15 1110 42 C1240 62 1360 48 1440 31 L1440 120 L0 120 Z',
    'M0 62 C190 18 350 96 560 69 C790 39 925 96 1140 68 C1280 50 1370 61 1440 80 L1440 120 L0 120 Z',
    'M0 82 C210 48 360 112 585 88 C810 63 1030 117 1220 89 C1320 75 1395 79 1440 91 L1440 120 L0 120 Z',
  ],
  asymmetric: [
    'M0 18 C230 36 320 106 590 93 C820 82 910 18 1120 33 C1280 44 1370 74 1440 67 L1440 120 L0 120 Z',
    'M0 48 C210 57 330 15 520 40 C770 72 930 115 1150 88 C1290 71 1370 45 1440 53 L1440 120 L0 120 Z',
    'M0 83 C220 101 380 63 620 81 C850 99 1000 54 1200 72 C1320 83 1390 94 1440 84 L1440 120 L0 120 Z',
  ],
  ribbon: [
    'M0 32 C190 10 290 105 510 83 C730 61 780 10 1010 29 C1210 46 1260 115 1440 83 L1440 120 L0 120 Z',
    'M0 62 C180 99 300 37 500 47 C700 57 820 108 1010 78 C1200 48 1270 28 1440 56 L1440 120 L0 120 Z',
    'M0 93 C180 63 330 91 520 100 C740 110 820 69 1020 94 C1200 116 1320 78 1440 91 L1440 120 L0 120 Z',
  ],
  flow: [
    'M0 48 C200 105 310 31 520 43 C720 55 890 101 1090 71 C1260 46 1340 32 1440 55 L1440 120 L0 120 Z',
    'M0 70 C180 34 360 79 540 90 C760 104 920 39 1120 51 C1270 60 1370 92 1440 77 L1440 120 L0 120 Z',
    'M0 94 C190 80 340 110 550 103 C770 97 920 77 1130 94 C1260 105 1360 93 1440 99 L1440 120 L0 120 Z',
  ],
  arc: [
    'M0 67 C360 -12 1080 -12 1440 67 L1440 120 L0 120 Z',
    'M0 80 C390 14 1050 14 1440 80 L1440 120 L0 120 Z',
    'M0 94 C420 48 1020 48 1440 94 L1440 120 L0 120 Z',
  ],
} as const;

type SectionTransitionStyle = keyof typeof SECTION_TRANSITION_PATHS;

function SectionTransition({ variant }: { variant: SectionTransitionStyle }) {
  const [back, middle, front] = SECTION_TRANSITION_PATHS[variant];
  return (
    <div className={`section-transition section-transition-${variant}`} aria-hidden="true">
      <svg viewBox="0 0 1440 120" preserveAspectRatio="none" focusable="false">
        <path className="transition-ribbon transition-ribbon-back" d={back} />
        <path className="transition-ribbon transition-ribbon-middle" d={middle} />
        <path className="transition-ribbon transition-ribbon-front" d={front} />
      </svg>
    </div>
  );
}

export default function Landing() {
  usePageTitle('Play together on Dopamine');
  const games = useAsync(() => get<{ total: number; games: GameCardData[]; hasMore: boolean }>('/games?sort=recommended&limit=3'), []);
  const creatorHandle = games.data?.games[0]?.creator.handle ?? '';
  const creatorProfile = useAsync<CreatorShowcaseResponse | null>(
    () => creatorHandle ? get<CreatorShowcaseResponse>(`/creators/${creatorHandle}`) : Promise.resolve(null),
    [creatorHandle],
  );
  const creator = creatorProfile.data?.creator ?? null;
  const creatorGame = creatorProfile.data?.games[0] ?? null;

  return (
    <div className="page-wide marketing-page">
      <section className="landing-hero" aria-labelledby="landing-title">
        <div className="landing-hero-copy">
          <span className="landing-eyebrow"><Icon name="wand" size={15} /> THE NEXT GENERATION OF SOCIAL GAMING</span>
          <h1 id="landing-title">Games are better<br />when you’re in<br /><em>them together.</em></h1>
          <p className="landing-lead">Discover original co-op games, challenge your friends, and see what you can solve together.</p>
          <div className="landing-actions">
            <LinkButton to="/explore" variant="primary" size="lg">Explore games <span aria-hidden="true">→</span></LinkButton>
            <LinkButton to="/auth?next=%2Fcreator%2Fapply" size="lg">Become a creator</LinkButton>
          </div>
          <div className="landing-proof"><span className="landing-avatars" aria-hidden="true"><span>J</span><span>M</span><span>A</span><span>K</span></span><span>Made for players.<br /><b>Built with creators.</b></span></div>
        </div>
        <div className="landing-hero-art" aria-label="Friends teaming up in a glowing fantasy game world">
          <img src="/images/landing-hero-showcase-clean.webp" alt="Two friends playing together in a luminous violet game world" fetchPriority="high" />
          <div className="hero-scene-label"><span className="hero-scene-dot" />LIVE CO-OP ENERGY</div>
          {games.data?.games[0] && <Link to={`/g/${games.data.games[0].slug}`} className="hero-game-card" aria-label={`View ${games.data.games[0].title}`}>
            <Cover slug={games.data.games[0].slug} hue={games.data.games[0].accentHue} title={games.data.games[0].title} className="hero-game-cover" />
            <span className="hero-game-copy"><small>FEATURED GAME</small><b>{games.data.games[0].title}</b><span>{games.data.games[0].minPlayers}–{games.data.games[0].maxPlayers} players <i aria-hidden="true">·</i> {games.data.games[0].minutes} min <i aria-hidden="true">→</i></span></span>
          </Link>}
        </div>
      </section>

      <div className="landing-ribbon" aria-label="Dopamine gameplay"><span>Pick a world</span><i aria-hidden="true">✳</i><span>Share the clues</span><i aria-hidden="true">✳</i><span>Find the way through</span><i aria-hidden="true">✳</i><span>Play it your way</span></div>
      <SectionTransition variant="layered" />

      <section className="landing-section featured-games-section" id="featured-games" aria-labelledby="featured-title">
        <div className="featured-games-layout">
          <div className="featured-games-intro">
            <span className="landing-kicker">FEATURED GAMES</span>
            <h2 id="featured-title">Your next obsession is one game away.</h2>
            <p>Explore original experiences made by independent creators.</p>
            <LinkButton to="/explore" variant="primary">Browse all games <span aria-hidden="true">→</span></LinkButton>
          </div>
          <div className="featured-games-cards" aria-label="Illustrative featured game concepts">
            {FEATURED_GAME_SAMPLES.map((game) => (
              <Link key={game.title} to="/explore" className="featured-game-card" aria-label={`Browse ${game.title} sample concept by ${game.creator}`}>
                <div className="featured-game-art">
                  <img src={game.image} alt={game.alt} loading="lazy" />
                  <span className={`featured-game-mode mode-${game.modeClass}`}>{game.mode}</span>
                  <div className="featured-game-content">
                    <h3>{game.title}</h3>
                    <p>{game.hook}</p>
                    <div className="featured-game-meta">
                      <span className="featured-game-creator"><span className="featured-game-creator-avatar" aria-hidden="true">{game.creatorInitial}</span>By {game.creator}</span>
                      <span className="featured-game-action" aria-hidden="true">→</span>
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
        <p className="featured-games-note">Illustrative previews: Getaway Plan is a client concept; the other sample titles and creator labels are placeholders pending verified listings.</p>
      </section>
      <SectionTransition variant="asymmetric" />

      <section className="landing-section landing-how" id="how-it-works" aria-labelledby="how-title">
        <div className="landing-how-layout">
          <div className="landing-how-intro">
            <span className="landing-kicker">HOW IT WORKS</span>
            <h2 id="how-title">Three steps. Endless possibilities.</h2>
            <p>Jump in and experience a whole new way to play, create and connect.</p>
          </div>
          <div className="landing-steps" aria-label="How it works in three steps">
            <article className="landing-step">
              <span className="step-icon" aria-hidden="true"><Icon name="compass" size={34} /></span>
              <h3><span className="step-number">01.</span> Discover</h3>
              <p>Find original games created by independent developers.</p>
            </article>
            <span className="step-connector" aria-hidden="true"><Icon name="chevron" size={28} /></span>
            <article className="landing-step">
              <span className="step-icon" aria-hidden="true"><Icon name="gamepad" size={34} /></span>
              <h3><span className="step-number">02.</span> Play</h3>
              <p>Jump into a game solo or invite your friends.</p>
            </article>
            <span className="step-connector" aria-hidden="true"><Icon name="chevron" size={28} /></span>
            <article className="landing-step">
              <span className="step-icon" aria-hidden="true"><Icon name="shareNodes" size={34} /></span>
              <h3><span className="step-number">03.</span> Share</h3>
              <p>Share memorable moments and bring friends into your next session.</p>
            </article>
          </div>
        </div>
      </section>
      <SectionTransition variant="ribbon" />

      <section className="landing-section landing-social" id="play-together" aria-labelledby="social-title">
        <div className="landing-social-layout">
          <figure className="social-room-preview" aria-describedby="social-room-note">
            <div className="social-lobby-frame" aria-hidden="true">
              <aside className="social-friends-panel">
                <div className="social-friends-heading">FRIENDS</div>
                <div className="social-friend-row">
                  <span className="social-avatar social-avatar-a">AL</span>
                  <span className="social-friend-meta"><b>Alex</b><small><i className="social-presence-dot" /> In lobby</small></span>
                </div>
                <div className="social-friend-row">
                  <span className="social-avatar social-avatar-b">MJ</span>
                  <span className="social-friend-meta"><b>Maya</b><small><i className="social-presence-dot" /> Online</small></span>
                </div>
                <div className="social-friend-row">
                  <span className="social-avatar social-avatar-c">JD</span>
                  <span className="social-friend-meta"><b>Jordan</b><small><i className="social-presence-dot social-presence-away" /> Away</small></span>
                </div>
                <div className="social-quote">“Let’s play together!”</div>
              </aside>
              <div className="social-room-art">
                {/* Concept artwork: StockCake CC0, https://stockcake.com/i/gaming-friends-united_792276_682399 */}
                <img src="/images/social-gaming-friends.jpg" alt="" />
                <span className="social-preview-label">CONCEPT PREVIEW</span>
                <span className="social-online-pill"><i className="social-presence-dot" /> Online · 2 players</span>
                <div className="social-game-overlay">
                  <span className="social-room-label">ROOM LOBBY</span>
                  <h3>Ready when you are.</h3>
                  <span className="social-start-game"><Icon name="play" size={15} /> Start Game</span>
                </div>
              </div>
            </div>
            <figcaption id="social-room-note">Concept preview only · sample names and UI, not a live room</figcaption>
          </figure>

          <div className="landing-social-copy">
            <span className="landing-kicker social-kicker">PLAY TOGETHER</span>
            <h2 id="social-title">Your friends are the best part of the game.</h2>
            <p>Start a room, invite a friend with a link or username, and meet in the lobby to see who’s ready. The best sessions begin with a shared plan—and a little friendly chat.</p>
            <ul className="landing-social-features" aria-label="Social features">
              <li><Icon name="check" size={18} /> Share a room invite link</li>
              <li><Icon name="check" size={18} /> Invite friends by username</li>
              <li><Icon name="check" size={18} /> See who’s connected and ready in the lobby</li>
              <li><Icon name="check" size={18} /> Chat together in the lobby</li>
              <li><Icon name="check" size={18} /> Follow your favorite creators</li>
            </ul>
            <div className="landing-social-actions"><LinkButton to="/explore" variant="primary" size="lg">Explore games <span aria-hidden="true">→</span></LinkButton></div>
          </div>
        </div>
      </section>
      <SectionTransition variant="flow" />

      <section className="landing-section landing-trust-band" id="creator-ecosystem" aria-labelledby="trust-creators-title">
        <div className="trust-band-grid">
          <div className="trust-band-column trust-creator-column">
            <span className="trust-overline">CREATOR STUDIO &amp; SHOWCASE</span>
            <span className="landing-kicker trust-kicker">CREATOR COMMUNITY</span>
            <h2 id="trust-creators-title">Made for players.<br />Built by creators.</h2>
            <p className="trust-column-lead">Discover original games from independent creators, then follow the people behind them. Build a two-player co-op game with the tools available today.</p>

            <div className="trust-profile-card">
              {creatorProfile.loading ? <div className="trust-profile-loading" role="status" aria-label="Loading public creator profile" /> : creator ? (
                <>
                  <span className="trust-profile-caption">FROM THE PUBLISHED CATALOG</span>
                  <div className="trust-creator-identity">
                    <Avatar name={creator.displayName} color={creator.avatarColor} image={creator.avatarUrl} size={50} />
                    <div className="trust-creator-name"><strong>{creator.displayName}</strong><span>@{creator.handle}</span></div>
                  </div>
                  {creator.bio && <p className="trust-creator-bio">{creator.bio}</p>}
                  {creatorGame && <Link to={`/g/${creatorGame.slug}`} className="trust-published-game">
                    <span className="trust-game-cover"><Cover slug={creatorGame.slug} hue={creatorGame.accentHue} title={creatorGame.title} className="trust-game-cover-art" /></span>
                    <span className="trust-published-game-copy"><strong>{creatorGame.title}</strong><small>Published game</small></span>
                    <span className="trust-published-game-arrow" aria-hidden="true">→</span>
                  </Link>}
                  <Link to={`/c/${creator.handle}`} className="trust-profile-follow">View profile &amp; follow <span aria-hidden="true">→</span></Link>
                </>
              ) : (
                <div className="trust-creator-concept">
                  <span className="trust-concept-label">PROFILE PREVIEW · CONCEPT</span>
                  <span className="trust-concept-avatar" aria-hidden="true"><Icon name="user" size={25} /></span>
                  <strong>Creator profile</strong>
                  <p>Public creator names, bios, published games, and follow actions appear here when available.</p>
                </div>
              )}
            </div>

            <div className="trust-studio-panel">
              <span className="trust-studio-eyebrow">CREATOR STUDIO · CURRENT FLOW</span>
              <div className="trust-studio-steps">
                <div className="trust-studio-step"><span className="trust-studio-icon"><Icon name="wand" size={17} /></span><span><strong>Build</strong><small>Shape a two-player game’s story, roles, rules, and map.</small></span></div>
                <div className="trust-studio-step"><span className="trust-studio-icon"><Icon name="check" size={17} /></span><span><strong>Publish</strong><small>Playtest, submit for review, then publish if approved.</small></span></div>
                <div className="trust-studio-step"><span className="trust-studio-icon"><Icon name="users" size={17} /></span><span><strong>Grow</strong><small>Track player activity, returning visits, and invites.</small></span></div>
              </div>
              <p className="trust-simulation-note">Creator-fund statements are simulations; no money moves.</p>
            </div>

            <div className="trust-creator-actions">
              <Link to="/explore" className="trust-explore-link" aria-label="Explore published games and creator profiles">Explore creators <span aria-hidden="true">→</span></Link>
              <LinkButton to="/auth?next=%2Fcreator%2Fapply" variant="primary">Become a creator <span aria-hidden="true">→</span></LinkButton>
            </div>
          </div>

          <div className="trust-band-column trust-pillars-column">
            <span className="trust-overline">WHY DOPAMINE</span>
            <span className="landing-kicker trust-kicker">FOUR PILLARS</span>
            <h2>A new way to play.</h2>
            <p className="trust-column-lead">Original games, shared sessions, and clear expectations—without the hype.</p>
            <div className="trust-pillar-list">
              {TRUST_PILLARS.map((pillar) => <article className="trust-pillar-card" key={pillar.title}>
                <span className="trust-pillar-icon" aria-hidden="true"><Icon name={pillar.icon} size={21} /></span>
                <span><h3>{pillar.title}</h3><p>{pillar.text}</p></span>
              </article>)}
            </div>
          </div>

          <div className="trust-band-column trust-rewards-column">
            <span className="trust-overline">REWARDS &amp; TRANSPARENCY</span>
            <span className="landing-kicker trust-kicker">PRIZE STATUS</span>
            <h2>Play with clarity.</h2>
            <div className="trust-rewards-card">
              <span className="trust-trophy-icon" aria-hidden="true"><Icon name="trophy" size={39} /></span>
              <h3>Know what’s at stake.</h3>
              <p>Every round is free. Results are simulated. No real prizes are awarded.</p>
              <span className="trust-status-chip">FREE TO PLAY · SIMULATED RESULTS</span>
              <Link to="/help#eligibility" className="trust-learn-more">Learn more <span aria-hidden="true">→</span></Link>
              <div className="trust-responsible-links"><span>18+ · adults only</span><Link to="/help#safety">Responsible play</Link></div>
            </div>
          </div>
        </div>
      </section>
      <SectionTransition variant="arc" />

      <section className="landing-section landing-faq" id="faq" aria-labelledby="faq-title">
        <div className="faq-layout">
          <div className="faq-intro">
            <span className="landing-kicker faq-kicker">GOOD TO KNOW</span>
            <h2 id="faq-title">Curious? <em>We’ve got you.</em></h2>
            <p>Quick, straight-up answers about playing, inviting friends, and making games.</p>
            <div className="faq-promise"><span aria-hidden="true">✦</span><span>Clear expectations. No guesswork.</span></div>
            <Link to="/help" className="faq-help-link">
              <span className="faq-help-icon" aria-hidden="true">?</span>
              <span className="faq-help-copy"><strong>Still curious?</strong><small>Visit the Help Center</small></span>
              <span className="faq-help-arrow" aria-hidden="true">↗</span>
            </Link>
          </div>
          <div className="faq-board">
            <div className="faq-board-head"><span>THE SHORT VERSION</span><span>04 QUESTIONS</span></div>
            <div className="faq-list">
              <details className="faq-item" open>
                <summary><span className="faq-number" aria-hidden="true">01</span><span className="faq-summary-copy"><span className="faq-category">PLAY</span><span className="faq-question">Does it cost anything to play?</span></span><span className="faq-toggle" aria-hidden="true" /></summary>
                <div className="faq-answer"><p>Every round is free. Results are simulated, and no real prizes or cash-outs are available. <Link to="/help#eligibility">Read the eligibility details <span aria-hidden="true">→</span></Link></p></div>
              </details>
              <details className="faq-item">
                <summary><span className="faq-number" aria-hidden="true">02</span><span className="faq-summary-copy"><span className="faq-category">WITH FRIENDS</span><span className="faq-question">Can I play with a friend?</span></span><span className="faq-toggle" aria-hidden="true" /></summary>
                <div className="faq-answer"><p>Yes. Start a room, share the invite link, and work through the game together. <Link to="/explore">Find a game to play <span aria-hidden="true">→</span></Link></p></div>
              </details>
              <details className="faq-item">
                <summary><span className="faq-number" aria-hidden="true">03</span><span className="faq-summary-copy"><span className="faq-category">CREATOR TOOLS</span><span className="faq-question">How do I make a game?</span></span><span className="faq-toggle" aria-hidden="true" /></summary>
                <div className="faq-answer"><p>Explore the prompt library, then use Prompt Studio to shape an idea into a draft. Playtest it, submit it for review, and publish if approved.</p></div>
              </details>
              <details className="faq-item">
                <summary><span className="faq-number" aria-hidden="true">04</span><span className="faq-summary-copy"><span className="faq-category">AGE &amp; ACCESS</span><span className="faq-question">Who can use Dopamine?</span></span><span className="faq-toggle" aria-hidden="true" /></summary>
                <div className="faq-answer"><p>Dopamine is for adults aged 18 and over. See the Help Center for eligibility details and restrictions. <Link to="/help#eligibility">Check eligibility <span aria-hidden="true">→</span></Link></p></div>
              </details>
            </div>
          </div>
        </div>
      </section>
      <SectionTransition variant="layered" />

      <section className="landing-final" aria-labelledby="final-title">
        <img className="final-world-image" src="/images/final-cta-world.webp" alt="" aria-hidden="true" />
        <div className="final-glow" aria-hidden="true" />
        <span className="final-eyebrow"><span aria-hidden="true">✦</span> YOUR NEXT GAME STARTS HERE <span aria-hidden="true">✦</span></span>
        <h2 id="final-title">Ready to play<br />something <em>different?</em></h2>
        <p>Discover new games. Bring your friends. Make unforgettable moments.</p>
        <div className="landing-actions final-actions">
          <LinkButton to="/explore" variant="primary" size="lg">Explore games <span aria-hidden="true">→</span></LinkButton>
          <LinkButton to="/auth?mode=up" size="lg">Create an account</LinkButton>
        </div>
        <div className="final-highlights" aria-label="Dopamine highlights">
          <span><i aria-hidden="true">✦</i> Free to play</span>
          <span><i aria-hidden="true">✦</i> Better together</span>
          <span><i aria-hidden="true">✦</i> Creator-made games</span>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
