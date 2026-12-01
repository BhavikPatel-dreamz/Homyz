"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

interface AuthHeroImageProps {
  mobile?: boolean;
  src?: string;
  alt?: string;
}

export function AuthHeroImage({
  mobile = false,
  src = "/images/auth-traveler-water.jpg",
  alt = "Homyz traveler",
}: AuthHeroImageProps) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const isLoaded = loadedSrc === src;

  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      const timer = window.setTimeout(() => {
        setLoadedSrc(src);
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [src]);

  return (
    <div
      className={
        mobile
          ? "relative my-4 aspect-[4/4.5] max-h-[460px] w-full overflow-hidden lg:hidden"
          : "relative hidden h-[520px] max-w-[619px] shrink-0 overflow-hidden lg:block lg:h-[580px] lg:w-1/2 xl:h-[714px] xl:w-[619px]"
      }
    >
      {!isLoaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 skeleton-shimmer"
        />
      )}
      <Image
        ref={imgRef}
        src={src}
        alt={alt}
        fill
        priority
        sizes={mobile ? "(max-width: 1024px) 100vw, 500px" : "(min-width: 1280px) 619px, 50vw"}
        onLoad={() => setLoadedSrc(src)}
        onError={() => setLoadedSrc(src)}
        className="object-cover"
      />
    </div>
  );
}
