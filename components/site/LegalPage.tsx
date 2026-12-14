import { CookieSettingsLink } from "@/components/site/CookieConsent";
import { Logo } from "@/components/game/Logo";
import { PublicNav } from "@/components/site/PublicNav";

export type LegalSection = { title: string; body: React.ReactNode };

/** Mise en page commune des pages publiques « confidentialité » et « suppression de compte » (liens des fiches store). */
export function LegalPage({ kicker, title, intro, sections }: { kicker: string; title: string; intro: React.ReactNode; sections: LegalSection[] }) {
  return (
    <div className="g-world landing">
      <PublicNav back="/" />
      <main className="tf">
        <header className="tf-head">
          <p className="g-kicker pink">{kicker}</p>
          <h1 className="g-title">{title}</h1>
          <p className="g-muted">{intro}</p>
        </header>
        <section className="tf-faq">
          {sections.map((s) => (
            <div key={s.title} className="g-panel pad">
              <h3>{s.title}</h3>
              <div className="g-muted legal-body">{s.body}</div>
            </div>
          ))}
        </section>
      </main>
      <footer className="l-footer">
        <Logo small />
        <span className="g-mono g-muted">© {new Date().getFullYear()} AVENX</span>
        <a className="g-mono g-muted" href="mailto:contact@avenx.app">
          contact@avenx.app
        </a>
        <a className="g-mono g-muted" href="/confidentialite">
          Confidentialité
        </a>
        <CookieSettingsLink />
      </footer>
    </div>
  );
}
