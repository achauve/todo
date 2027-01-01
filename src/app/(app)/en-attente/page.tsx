import type { Metadata } from "next";

import { WaitingScreen } from "@/features/waiting/waiting-screen";

export const metadata: Metadata = { title: "En attente" };

export default function WaitingPage() {
  return <WaitingScreen />;
}
