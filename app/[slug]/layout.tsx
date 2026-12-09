import type { ReactNode } from "react";

import { siteFontVariables } from "@/components/site/site-fonts";

export default function ShopLayout({ children }: { children: ReactNode }) {
  return <div className={`${siteFontVariables} min-h-dvh`}>{children}</div>;
}
