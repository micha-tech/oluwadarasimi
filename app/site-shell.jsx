import { Button } from 'antd';
import { nav, personSchema } from '../src/views.mjs';
import { registerPath } from '../src/launch-copy.mjs';

function Brand() {
  return (
    <a className="brand" href="/" aria-label="Olayinka Oluwadara, The Builder">
      <img src="/assets/olayinka-logo.jpg" alt="Olayinka Oluwadara · The Builder" width="960" height="196" />
    </a>
  );
}

function NavLinks({ path }) {
  return nav.map(([label, href]) => {
    const active = path === href || (href !== '/' && path.startsWith(href + '/'));
    return <a key={href} href={href} aria-current={active ? 'page' : undefined}>{label}</a>;
  });
}

export default function SiteShell({ page, children }) {
  const { path, user, nonce, siteUrl } = page;

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="site-header">
        <div className="site-container head-inner">
          <Brand />
          <nav className="desktop-nav" aria-label="Primary navigation"><NavLinks path={path} /></nav>
          <div className="header-actions">
            <Button className="builder-control primary" href={registerPath}>Register interest</Button>
          </div>
          <a className="launch-mobile-action" href={registerPath}>January audit</a>
          <details className="mobile-nav">
            <summary>Menu <span aria-hidden="true">☰</span></summary>
            <nav aria-label="Mobile navigation">
              <NavLinks path={path} />
              <a href={registerPath}>Register interest</a>
            </nav>
          </details>
        </div>
      </header>
      <main id="main">
        {path === '/' && (
          <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: personSchema(siteUrl) }} />
        )}
        {children}
      </main>
      <footer className="site-footer">
        <div className="site-container grid grid-cols-2 gap-6 sm:grid-cols-[2fr_1fr_1fr] sm:gap-8">
          <div className="col-span-full sm:col-span-1">
            <Brand />
            <p>Build People. Build Systems. Build Legacy.</p>
          </div>
          <div>
            <p className="footer-label">Explore</p>
            <nav aria-label="Footer navigation"><NavLinks path={path} /></nav>
          </div>
          <div>
            <p className="footer-label">Connect</p>
            <nav aria-label="Contact and account">
              <a href="/contact">Contact</a>
              <a href="/privacy">Privacy</a>
              <a href="/terms">Terms</a>
              <a href="/account">My account</a>
              {user?.staff && <a href="/admin">Administration</a>}
            </nav>
          </div>
        </div>
        <div className="site-container footer-bottom">
          <span>© {new Date().getFullYear()} Olayinka Oluwadara. All rights reserved.</span>
          <a href="#main">Back to top</a>
        </div>
      </footer>
    </>
  );
}
