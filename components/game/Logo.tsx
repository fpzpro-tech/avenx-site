import Image from "next/image";
import Link from "next/link";

export function Logo({ small = false, href = "/" }: { small?: boolean; href?: string }) {
  return (
    <Link href={href} className={`logo${small ? " small" : ""}`} aria-label="AVENX, accueil">
      <Image src="/icons/icon-192.png" alt="" width={42} height={42} priority />
      <b>AVENX</b>
    </Link>
  );
}
