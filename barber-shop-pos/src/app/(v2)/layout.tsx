import type { ReactNode } from "react";
import AppLayout from "@/components/app-shell/app-layout";

export default function V2Layout({ children }: { children: ReactNode }) {
  return <AppLayout>{children}</AppLayout>;
}
