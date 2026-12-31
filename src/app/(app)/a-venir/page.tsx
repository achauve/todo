import type { Metadata } from "next";

import { UpcomingScreen } from "@/features/upcoming/upcoming-screen";

export const metadata: Metadata = { title: "À venir" };

export default function UpcomingPage() {
  return <UpcomingScreen />;
}
