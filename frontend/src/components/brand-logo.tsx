import { cn } from "@/lib/utils";

// The light file has dark ink for light backgrounds; the dark file is white.
export function BrandLogo({
  className,
  size = 32,
}: {
  className?: string;
  size?: number;
}) {
  return (
    <>
      <img
        src="/images/vexton-logo-light.svg"
        alt="Vexton"
        width={size}
        height={size}
        className={cn("block dark:hidden", className)}
      />
      <img
        src="/images/vexton-logo-dark.svg"
        alt="Vexton"
        width={size}
        height={size}
        className={cn("hidden dark:block", className)}
      />
    </>
  );
}
