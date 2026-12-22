import { Link, Outlet } from "react-router-dom";
import { SiteFooter } from "./SiteFooter";

export function Layout() {
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="site-header">
        <Link to="/" className="wordmark" aria-label="JIVE Experiences — home"><span>JIVE<span className="brand-dot">®</span></span><small>EXPERIENCES</small></Link>
        <nav aria-label="Main"><a href="/#about">About JIVE</a><a className="nav-events" href="/#events">Explore events <span aria-hidden="true">↗</span></a></nav>
      </header>
      <main id="main" tabIndex={-1}><Outlet /></main>
      <SiteFooter />
    </>
  );
}
