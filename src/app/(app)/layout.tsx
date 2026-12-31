import { SignInGate } from "@/features/auth/sign-in-gate";

/** Everything but the sign-in page: closed on a locked device. */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return <SignInGate>{children}</SignInGate>;
}
