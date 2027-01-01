import type { Metadata } from "next";

import { DoneScreen } from "@/features/done/done-screen";

export const metadata: Metadata = { title: "Terminés" };

export default function DonePage() {
  return <DoneScreen />;
}
