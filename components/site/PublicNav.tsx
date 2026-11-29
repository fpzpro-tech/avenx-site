import Link from "next/link";
import { Logo } from "@/components/game/Logo";

export function PublicNav() {
  return (
    <header className="l-nav">
      <Logo small />
      <nav aria-label="Navigation principale">
        <Link href="/#univers">Le jeu</Link>
        <Link href="/salles">Salles</Link>
        <Link href="/#couronne">Couronnes</Link>
      </nav>
      <Link href="/connexion" className="l-login">
        Continuer
      </Link>
      <Link href="/inscription" className="g-btn l-nav-cta">
        Jouer
      </Link>
    </header>
  );
}
