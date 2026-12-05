import { cn } from "@/lib/utils";

// The light file has dark ink for light backgrounds; the dark file is white.
// The theme classes stay on the images so a caller's className cannot break
// the switch. With the label shown, the images are decorative and the name is
// read once from the text.
export function BrandLogo({
  className,
  size = 32,
  withLabel = true,
}: {
  className?: string;
  size?: number;
  withLabel?: boolean;
}) {
  const alt = withLabel ? "" : "Vexton";
  return (
    <span
      className={cn(
        "text-foreground inline-flex items-center gap-2 leading-none font-semibold",
        className,
      )}
    >
      <img
        src="/images/vexton-logo-light.svg"
        alt={alt}
        width={size}
        height={size}
        className="block dark:hidden"
      />
      <img
        src="/images/vexton-logo-dark.svg"
        alt={alt}
        width={size}
        height={size}
        className="hidden dark:block"
      />
      {withLabel && <span>Vexton</span>}
    </span>
  );
}
