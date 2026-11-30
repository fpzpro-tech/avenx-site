import Link from "next/link";
import { BackButton } from "@/components/app/BackButton";
import { Logo } from "@/components/game/Logo";

export function PublicNav({ back }: { back?: string } = {}) {
  return (
    <header className="l-nav">
      {back && <BackButton fallback={back} />}
      <Logo small />
      <nav aria-label="Navigation principale">
        <Link href="/#univers">Le jeu</Link>
        <Link href="/salles">Salles</Link>
        <Link href="/tarifs">Tarifs</Link>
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
