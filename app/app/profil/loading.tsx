import { ScreenSkeleton } from "@/components/app/ScreenSkeleton";

// Sans ce fichier, aller d'un écran de cette rubrique à un autre (ex. Training → Calendrier)
// laissait l'ancien écran figé jusqu'à la fin du chargement : le squelette s'affiche désormais tout de suite.
export default ScreenSkeleton;
