import { Link } from 'react-router-dom';
import { Cover, MapPreview } from '../art';
import { Icon } from '../icons';
import { get, type GameCardData, useAsync } from '../lib/api';
import { LinkButton, usePageTitle } from '../ui';
import { SiteFooter, type Tpl } from './Prompts';

const FEATURED_GAME_SAMPLES = [
  { title: 'Getaway Plan', mode: 'CO-OP', modeClass: 'coop', creator: 'Independent Creator', creatorInitial: 'I', hook: 'One escape. Can you make it to the boat?', image: '/images/featured-games/getaway-plan.webp', alt: 'A getaway car and motorcycle racing through a city at dusk' },
  { title: 'Precision Rush', mode: 'SOLO', modeClass: 'solo', creator: 'Creator', creatorInitial: 'C', hook: 'Test your precision.', image: '/images/featured-games/precision-rush.webp', alt: 'A colorful runner racing across a bright obstacle course' },
  { title: 'Hidden Signals', mode: 'MULTIPLAYER', modeClass: 'multiplayer', creator: 'Creator', creatorInitial: 'C', hook: 'Think together. Win together.', image: '/images/featured-games/hidden-signals.webp', alt: 'Three players approach a glowing signal in a neon city' },
] as const;

export default function Landing() {
  usePageTitle('Play together on Dopamine');
  const games = useAsync(() => get<{ total: number; games: GameCardData[]; hasMore: boolean }>('/games?sort=recommended&limit=3'), []);
  const templates = useAsync(() => get<{ templates: Tpl[] }>('/prompt-templates'), []);
  const sample = templates.data?.templates.find((t) => t.featured) ?? templates.data?.templates[0];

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

      <section className="landing-coop" id="about" aria-labelledby="coop-title">
        <div className="coop-copy">
          <span className="landing-kicker">TWO ROLES. ONE PLAN.</span>
          <h2 id="coop-title">The best move is a conversation.</h2>
          <p>In Dopamine’s cooperative getaway game, the Navigator sees the whole map and barrier schedule. The Driver sees the roads at the car’s current intersection. Share information, call directions, and work out the route before the turns run out.</p>
          <Link to="/explore" className="landing-text-link">Find a game to play <span aria-hidden="true">→</span></Link>
          <div className="coop-roles"><div><span className="role-dot navigator" /><b>Navigator</b><small>Reads the map and calls the route</small></div><div><span className="role-dot driver" /><b>Driver</b><small>Chooses the next road</small></div></div>
        </div>
        <div className="coop-visual">
          {sample ? <div className="coop-map"><MapPreview tpl={sample} playing={false} /><span className="map-label">EXAMPLE MAP LAYOUT</span></div> : <div className="coop-map-placeholder" aria-hidden="true"><span /><span /><span /><span /><i /></div>}
          <p className="tiny muted">A sample map layout. Each game round creates its own map.</p>
        </div>
      </section>

      <section className="landing-section landing-creators" id="creators" aria-labelledby="creator-title">
        <div className="creator-panel">
          <div className="creator-copy"><span className="landing-kicker">MADE TO BE MADE</span><h2 id="creator-title">Have a game idea? Build on it.</h2><p>Creators can shape a prompt into a game, playtest a draft, and submit it for review before it joins the published game shelf.</p><LinkButton to="/auth?next=%2Fcreator%2Fapply" variant="primary">Become a creator <span aria-hidden="true">→</span></LinkButton></div>
          <div className="creator-flow" aria-label="Creator publishing flow"><div><span>01</span><b>Shape the idea</b><small>Start with a prompt or game draft</small></div><i aria-hidden="true">→</i><div><span>02</span><b>Playtest</b><small>Try the experience before review</small></div><i aria-hidden="true">→</i><div><span>03</span><b>Submit</b><small>Send it for review</small></div></div>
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
