import Image from "next/image";
import Link from "next/link";

interface TrivikLogoProps {
  className?: string;
  width?: number;
  height?: number;
  showSubtitle?: boolean;
  linkHref?: string;
  variant?: "light" | "dark";
}

export default function TrivikLogo({
  className = "",
  width = 220,
  height = 70,
  showSubtitle = true,
  linkHref = "/",
  variant = "light",
}: TrivikLogoProps) {
  const content = (
    <div className={`flex flex-col items-center group transition-transform ${className}`}>
      {/* Official TRIVIK TECHNOLOGIES Logo Image */}
      <div className="relative inline-block">
        <Image
          src="/trivik-logo.png"
          alt="TRIVIK TECHNOLOGIES Logo"
          width={width}
          height={height}
          priority
          className="object-contain drop-shadow-sm group-hover:scale-[1.02] transition-transform"
        />
      </div>

      {showSubtitle && (
        <span
          className={`text-[10px] font-bold uppercase tracking-widest mt-1 px-2.5 py-0.5 rounded-full ${
            variant === "dark"
              ? "bg-indigo-950/80 text-indigo-300 border border-indigo-800"
              : "bg-brand-50 text-brand-700 border border-brand-200"
          }`}
        >
          Attendance Portal
        </span>
      )}
    </div>
  );

  if (linkHref) {
    return <Link href={linkHref}>{content}</Link>;
  }

  return content;
}
