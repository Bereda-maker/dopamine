import { LinkButton, usePageTitle } from '../ui';

export default function About() {
  usePageTitle('About Dopamine');
  return <div className="page-wide about-page">
    <header className="about-hero">
      <span className="landing-kicker">ABOUT DOPAMINE</span>
      <h1>Games are better when you’re in them together.</h1>
      <p className="lead">Dopamine is a place for original co-op games built around teamwork, conversation, and the joy of figuring things out side by side.</p>
    </header>
    <section className="about-panel">
      <div><span className="landing-kicker">OUR IDEA</span><h2>Make connection part of the game.</h2></div>
      <p className="text2">In a Dopamine game, each player may see something different. Share clues, listen to your teammate, and make a plan together. The best moment is not just reaching the finish—it is working out how to get there as a team.</p>
    </section>
    <section className="about-values" aria-label="What Dopamine is about">
      <article className="contact-card"><span className="landing-kicker">FOR PLAYERS</span><h2>Play together</h2><p className="text2">Explore co-op games made to bring friends into the same story, puzzle, and plan.</p><LinkButton to="/explore" variant="primary">Explore games</LinkButton></article>
      <article className="contact-card"><span className="landing-kicker">FOR CREATORS</span><h2>Build new worlds</h2><p className="text2">Shape a prompt into a playable idea, try it with a friend, and share it with the community.</p><LinkButton to="/how-it-works">How it works</LinkButton></article>
    </section>
    <p className="about-note">Dopamine is for adults aged 18 and over. Every round is free and results are simulated; no prizes are awarded.</p>
  </div>;
}
