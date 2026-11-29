import Link from "next/link";
import "../app/app.css";

export default function CompteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="ax ax-auth">
      <div className="ax-auth-inner">
        <Link href="/" className="ax-wordmark" aria-label="AVENX, accueil">
          AVENX
        </Link>
        {children}
      </div>
    </div>
  );
}
