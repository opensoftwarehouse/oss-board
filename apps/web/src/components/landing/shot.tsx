import Image, { type StaticImageData } from "next/image";
import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

/** A region of a screenshot, in fractions of its width and height */
export type Crop = { x: number; y: number; w: number; h: number };

const FULL: Crop = { x: 0, y: 0, w: 1, h: 1 };

/**
 * A real screen of the app, captured in both themes; the one matching the
 * page's theme shows. `crop` frames part of the screen without a second file:
 * the box takes the region's aspect ratio and the image is scaled and offset
 * so only that region fills it.
 */
export function Shot({
  dark,
  light,
  alt,
  crop = FULL,
  sizes,
  eager,
  className,
}: {
  dark: StaticImageData;
  light: StaticImageData;
  alt: string;
  crop?: Crop;
  sizes: string;
  eager?: boolean;
  className?: string;
}) {
  const box: CSSProperties = {
    aspectRatio: `${crop.w * dark.width} / ${crop.h * dark.height}`,
  };
  const frame: CSSProperties = {
    width: `${100 / crop.w}%`,
    left: `${(-crop.x / crop.w) * 100}%`,
    top: `${(-crop.y / crop.h) * 100}%`,
  };
  const img = "absolute h-auto max-w-none select-none";
  const loading = eager ? "eager" : "lazy";
  return (
    <div className={cn("relative overflow-hidden", className)} style={box}>
      <Image
        src={dark}
        alt={alt}
        sizes={sizes}
        loading={loading}
        placeholder="blur"
        quality={90}
        className={cn(img, "hidden dark:block")}
        style={frame}
      />
      <Image
        src={light}
        alt={alt}
        sizes={sizes}
        loading={loading}
        placeholder="blur"
        quality={90}
        className={cn(img, "dark:hidden")}
        style={frame}
      />
    </div>
  );
}
