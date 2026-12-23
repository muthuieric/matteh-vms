"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

/** Draws a QR code in the browser, so the link is not sent to another service. */
export function QrImage({
  value,
  alt,
  size,
  className,
}: {
  value: string;
  alt: string;
  size: number;
  className?: string;
}) {
  const [image, setImage] = useState<{ value: string; src: string } | null>(null);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, { width: size, margin: 2 })
      .then((src) => active && setImage({ value, src }))
      .catch((error: unknown) => console.error("QR code could not be drawn:", error));
    return () => {
      active = false;
    };
  }, [value, size]);

  if (image?.value !== value) {
    return <div role="status" aria-label="Drawing QR code" className={className} />;
  }
  // eslint-disable-next-line @next/next/no-img-element -- data URL drawn in the browser; nothing to optimise
  return <img src={image.src} alt={alt} width={size} height={size} className={className} />;
}
