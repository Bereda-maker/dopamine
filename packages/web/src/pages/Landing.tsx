import { Link } from 'react-router-dom';
import { Cover } from '../art';
import { Icon } from '../icons';
import { get, type GameCardData, useAsync } from '../lib/api';
import { LinkButton, usePageTitle } from '../ui';
import { SiteFooter } from './Prompts';

const FEATURED_GAME_SAMPLES = [
  { title: 'Getaway Plan', mode: 'CO-OP', modeClass: 'coop', creator: 'Independent Creator', creatorInitial: 'I', hook: 'One escape. Can you make it to the boat?', image: '/images/featured-games/getaway-plan.webp', alt: 'A getaway car and motorcycle racing through a city at dusk' },
  { title: 'Precision Rush', mode: 'SOLO', modeClass: 'solo', creator: 'Creator', creatorInitial: 'C', hook: 'Test your precision.', image: '/images/featured-games/precision-rush.webp', alt: 'A colorful runner racing across a bright obstacle course' },
  { title: 'Hidden Signals', mode: 'MULTIPLAYER', modeClass: 'multiplayer', creator: 'Creator', creatorInitial: 'C', hook: 'Think together. Win together.', image: '/images/featured-games/hidden-signals.webp', alt: 'Three players approach a glowing signal in a neon city' },
] as const;

export default function Landing() {
  usePageTitle('Play together on Dopamine');
  const games = useAsync(() => get<{ total: number; games: GameCardData[]; hasMore: boolean }>('/games?sort=recommended&limit=3'), []);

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

      <section className="landing-section landing-faq" id="faq" aria-labelledby="faq-title">
        <div className="landing-section-head"><div><span className="landing-kicker">GOOD TO KNOW</span><h2 id="faq-title">A few quick answers</h2></div><Link to="/help" className="landing-text-link">More help <span aria-hidden="true">→</span></Link></div>
        <div className="faq-list">
          <details><summary>Does it cost anything to play?</summary><p>Every round is free. Results are simulated, and no prizes are awarded.</p></details>
          <details><summary>Can I play with a friend?</summary><p>Yes. Start a room, share the invite link, and work through the game together.</p></details>
          <details><summary>How do I make a game?</summary><p>Explore the prompt library, then use Prompt Studio to shape an idea into a draft. Creators can playtest and submit games for review.</p></details>
          <details><summary>Who can use Dopamine?</summary><p>Dopamine is for adults aged 18 and over.</p></details>
        </div>
      </section>

      <section className="landing-final" aria-labelledby="final-title">
        <div className="final-glow" aria-hidden="true" /><span className="landing-kicker">YOUR NEXT GAME NIGHT</span><h2 id="final-title">Bring a friend.<br /><em>See what you can figure out.</em></h2><p>Pick a game and make the next move together.</p><div className="landing-actions"><LinkButton to="/explore" variant="primary" size="lg">Explore games <span aria-hidden="true">→</span></LinkButton><LinkButton to="/auth?mode=up" size="lg">Create an account</LinkButton></div>
      </section>

      <SiteFooter />
    </div>
  );
}
