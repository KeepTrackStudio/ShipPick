import { useEffect, useState } from 'react';
import { monogramColor, serviceInitial } from '../lib/utils';

interface ServiceLogoProps {
  name: string;
  logoUrl?: string | null;
  size?: number;
  className?: string;
}

/** Logo image when available, otherwise a colored monogram tile. */
export function ServiceLogo({ name, logoUrl, size = 48, className = '' }: ServiceLogoProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [logoUrl]);

  if (!logoUrl || failed) {
    return (
      <span
        className={`monogram ${className}`}
        style={{
          width: size,
          height: size,
          fontSize: Math.max(12, Math.round(size * 0.42)),
          borderRadius: Math.max(8, Math.round(size * 0.24)),
          background: monogramColor(name),
        }}
        aria-hidden="true"
      >
        {serviceInitial(name)}
      </span>
    );
  }

  return (
    <img
      src={logoUrl}
      alt={`${name} 로고`}
      width={size}
      height={size}
      loading="lazy"
      className={`service-logo ${className}`}
      style={{ width: size, height: size, borderRadius: Math.max(8, Math.round(size * 0.24)) }}
      onError={() => setFailed(true)}
    />
  );
}
