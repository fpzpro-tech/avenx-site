import { Logo } from "@/components/game/Logo";
import { NeonMap } from "@/components/game/NeonMap";

export default function CompteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="gate">
      <NeonMap seed={3} rotate={-20} player={null} title="Ville de nuit" />
      <div className="gate-inner">
        <Logo />
        {children}
      </div>
    </div>
  );
}
