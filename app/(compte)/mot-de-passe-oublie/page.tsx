import type { Metadata } from "next";
import { AuthForm } from "@/components/app/AuthForm";

export const metadata: Metadata = { title: "Mot de passe oublié · AVENX", robots: { index: false } };

export default function Page() {
  return <AuthForm mode="forgot" />;
}
