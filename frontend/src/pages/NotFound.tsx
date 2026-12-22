import { Link } from "react-router-dom";

export function NotFound() {
  return (
    <section className="section state">
      <h1 className="gold-text">404</h1>
      <p>That page isn't on the guest list.</p>
      <Link className="btn btn-gold" to="/">Back to events</Link>
    </section>
  );
}
