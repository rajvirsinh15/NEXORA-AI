import Image from "next/image";
import Link from "next/link";

type NexoraLogoProps = {
  href?: string;
  showTagline?: boolean;
  compact?: boolean;
  className?: string;
};

export default function NexoraLogo({
  href = "/",
  showTagline = false,
  compact = false,
  className = "",
}: NexoraLogoProps) {
  return (
    <Link
      href={href}
      aria-label="Nexora AI"
      className={`inline-flex items-center ${className}`}
    >
      <div
        className={`relative shrink-0 ${
          compact ? "h-10 w-[150px]" : "h-12 w-[190px]"
        }`}
      >
        <Image
          src="/images/logo/logo.png"
          alt="Nexora AI"
          fill
          priority
          sizes={compact ? "150px" : "190px"}
          className="object-contain object-left"
        />
      </div>

      {showTagline && (
        <span className="sr-only">
          Data, Insight, Intelligence
        </span>
      )}
    </Link>
  );
}