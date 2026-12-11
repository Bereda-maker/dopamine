import { Link } from 'react-router-dom';
import { LinkButton, usePageTitle } from '../ui';

export default function Contact() {
  usePageTitle('Contact');
  const email = import.meta.env.VITE_SUPPORT_EMAIL as string | undefined;
  return <div className="page-wide contact-page">
    <header className="contact-hero">
      <span className="landing-kicker">WE’RE HERE TO HELP</span>
      <h1>Contact Dopamine</h1>
      <p className="lead">Questions, feedback, or a hand with your account? Choose the route that best fits what you need.</p>
    </header>
    <div className="contact-grid">
      <section className="contact-card">
        <span className="contact-icon" aria-hidden="true">✉</span>
        <span className="landing-kicker">GENERAL SUPPORT</span>
        <h2>Talk to our team</h2>
        {email ? <>
          <p className="text2">For general questions, feedback, or account help, send us a note and we’ll point you in the right direction.</p>
          <a className="btn primary" href={`mailto:${email}?subject=${encodeURIComponent('Hello, Dopamine')}`}>Email {email}</a>
        </> : <>
          <p className="text2">Email support is not configured for this deployment. For account questions, visit Help and support for the available support and reporting options.</p>
          <LinkButton to="/help#support" variant="primary">Open Help and support</LinkButton>
        </>}
      </section>
      <section className="contact-card">
        <span className="contact-icon" aria-hidden="true">◇</span>
        <span className="landing-kicker">SAFETY & ACCOUNT ISSUES</span>
        <h2>Get the right help</h2>
        <p className="text2">Report a player, message, or game from its page. For safety guidance, account restrictions, and policies, visit our Help page.</p>
        <LinkButton to="/help#safety">Safety and support options</LinkButton>
      </section>
      <section className="contact-card">
        <span className="contact-icon" aria-hidden="true">✦</span>
        <span className="landing-kicker">MAKE SOMETHING TOGETHER</span>
        <h2>Interested in creating?</h2>
        <p className="text2">Learn how prompts become playable co-op games, explore creator guides, or start with an idea of your own.</p>
        <div className="row"><LinkButton to="/how-it-works">How it works</LinkButton><Link to="/prompts" className="contact-text-link">Browse prompts →</Link></div>
      </section>
    </div>
    <p className="contact-note">Dopamine is for adults aged 18 and over. If someone is in immediate danger, contact local emergency services.</p>
  </div>;
}
