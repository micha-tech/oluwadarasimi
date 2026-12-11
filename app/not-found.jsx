import SiteShell from './site-shell.jsx';

export default function NotFound() {
  return (
    <SiteShell page={{ path: '/404' }}>
      <section className="page-intro">
        <div className="site-container">
          <p className="eyebrow">The Builder</p>
          <h1>Page unavailable</h1>
        </div>
      </section>
      <section className="site-container section">
        <p>This page could not be found.</p>
        <a className="button outline" href="/">Return to the homepage</a>
      </section>
    </SiteShell>
  );
}
