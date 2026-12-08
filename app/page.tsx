import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function Home() {
  return (
    <main className="flex min-h-dvh flex-1 flex-col items-center justify-center gap-6 px-6">
      <h1 className="text-center font-sans text-3xl font-semibold tracking-tight text-foreground">
        MakaSs
      </h1>
      <Link
        href="/altinmakas"
        className={cn(buttonVariants({ size: "lg" }), "h-12 px-6")}
      >
        H.Altınmakas
      </Link>
    </main>
  );
}
