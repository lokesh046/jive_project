import { useState, type ImgHTMLAttributes } from "react";

/** Image that falls back to a gold-on-black placeholder if the URL is broken. */
export function SafeImage({ alt, className, ...rest }: ImgHTMLAttributes<HTMLImageElement> & { alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <div className={`img-fallback ${className ?? ""}`} role="img" aria-label={alt}>JIVE</div>;
  return <img {...rest} alt={alt} className={className} onError={() => setFailed(true)} />;
}
