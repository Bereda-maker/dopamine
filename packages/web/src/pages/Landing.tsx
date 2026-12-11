import { Link } from 'react-router-dom';
import { MapPreview } from '../art';
import { Icon } from '../icons';
import { get, type GameCardData, useAsync } from '../lib/api';
import { Async, CardSkeletons, GameCard, LinkButton, usePageTitle } from '../ui';
import { SiteFooter, type Tpl } from './Prompts';

export default function Landing() {
  usePageTitle('Play together on Dopamine');
  const games = useAsync(() => get<{ total: number; games: GameCardData[]; hasMore: boolean }>('/games?sort=recommended&limit=3'), []);
  const templates = useAsync(() => get<{ templates: Tpl[] }>('/prompt-templates'), []);
  const sample = templates.data?.templates.find((t) => t.featured) ?? templates.data?.templates[0];

  return (
    <div className="page-wide marketing-page">
      <section className="landing-hero" aria-labelledby="landing-title">
        <div className="landing-hero-copy">
          <span className="landing-eyebrow"><i aria-hidden="true" /> A better kind of game night</span>
          <h1 id="landing-title">Make a plan.<br /><em>Make it together.</em></h1>
          <p className="landing-lead">Choose a cooperative game, invite a friend, and figure it out together—one decision at a time.</p>
          <div className="landing-actions">
            <LinkButton to="/explore" variant="primary" size="lg">Explore games <span aria-hidden="true">→</span></LinkButton>
            <LinkButton to="/prompts" size="lg">Browse game prompts</LinkButton>
          </div>
          <p className="landing-reassurance">Every round is free. Results are simulated; no prizes are awarded.</p>
        </div>
        <div className="landing-hero-art">
          <img src="/images/landing-hero.webp" alt="Two friends playing a cooperative game in a glowing, imaginative night world" fetchPriority="high" />
          <span className="hero-art-caption"><i aria-hidden="true" /> CO-OP STARTS HERE</span>
          <span className="hero-art-orbit hero-art-orbit-one" aria-hidden="true" />
          <span className="hero-art-orbit hero-art-orbit-two" aria-hidden="true" />
        </div>
      </section>

      <div className="landing-ribbon" aria-label="Dopamine gameplay"><span>Pick a world</span><i aria-hidden="true">✳</i><span>Share the clues</span><i aria-hidden="true">✳</i><span>Find the way through</span><i aria-hidden="true">✳</i><span>Play it your way</span></div>

      <section className="landing-section" id="featured-games" aria-labelledby="featured-title">
        <div className="landing-section-head">
          <div><span className="landing-kicker">THE GAME SHELF</span><h2 id="featured-title">Find your next favorite</h2><p>Explore published games made for cooperative play.</p></div>
          <Link to="/explore" className="landing-text-link">See all games <span aria-hidden="true">→</span></Link>
        </div>
        <Async state={games} skeleton={<CardSkeletons n={3} />}>
          {(d) => d.games.length > 0 ? <div className="landing-game-grid">{d.games.map((g) => <GameCard key={g.id} g={g} />)}</div> : (
            <div className="landing-empty card">
              <div className="landing-empty-mark" aria-hidden="true"><span /><span /></div>
              <div><h3>The next game could start with your idea.</h3><p className="text2">Browse the prompt library for a world to build on, or explore the game shelf again later.</p></div>
              <LinkButton to="/prompts" variant="primary">Explore game prompts</LinkButton>
            </div>
          )}
        </Async>
      </section>

      <section className="landing-section landing-how" id="how-it-works" aria-labelledby="how-title">
        <div className="landing-section-head">
          <div><span className="landing-kicker">HOW IT WORKS</span><h2 id="how-title">Easy to start. Better together.</h2><p>Three small steps between “what should we play?” and your next shared win.</p></div>
        </div>
        <div className="landing-steps">
          <article className="landing-step"><span className="step-index">01</span><span className="step-icon"><Icon name="compass" size={24} /></span><h3>Pick a game</h3><p>Find a published game that sounds fun, or explore prompts made to spark new worlds.</p></article>
          <article className="landing-step"><span className="step-index">02</span><span className="step-icon"><Icon name="users" size={24} /></span><h3>Bring a friend</h3><p>Start a room and share its invite link. You and your teammate take turns and decide together.</p></article>
          <article className="landing-step"><span className="step-index">03</span><span className="step-icon"><Icon name="arrow" size={24} /></span><h3>Make your move</h3><p>Trade what you know, choose a route, and see where your teamwork takes you.</p></article>
        </div>
      </section>

      <section className="landing-coop" aria-labelledby="coop-title">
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
