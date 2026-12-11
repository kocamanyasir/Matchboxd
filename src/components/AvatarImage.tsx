"use client";

import React, { useEffect, useState } from "react";
import { upgradeLetterboxdAvatarUrl } from "@/lib/username-utils";

const DEFAULT_AVATAR = "/empty-avatar.webp";

interface AvatarImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackSrc?: string;
}

/**
 * Letterboxd profil fotoğrafını yüksek çözünürlüğe (-0-1000-0-1000-crop) yükseltir;
 * yüklenemezse önce orijinal URL'ye, ardından varsayılan avatara düşer.
 */
export const AvatarImage: React.FC<AvatarImageProps> = ({
  src,
  alt,
  className = "w-full h-full object-cover",
  fallbackSrc = DEFAULT_AVATAR,
}) => {
  const rawSrc = src?.trim() || "";
  const hdSrc = upgradeLetterboxdAvatarUrl(rawSrc);
  const [imgSrc, setImgSrc] = useState<string>(hdSrc || fallbackSrc);

  useEffect(() => {
    setImgSrc(hdSrc || fallbackSrc);
  }, [hdSrc, fallbackSrc]);

  const handleError = () => {
    if (imgSrc === hdSrc && rawSrc && rawSrc !== hdSrc) {
      setImgSrc(rawSrc);
    } else if (imgSrc !== fallbackSrc) {
      setImgSrc(fallbackSrc);
    }
  };

  return (
    <img
      src={imgSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      className={className}
      onError={handleError}
    />
  );
};
