import { useEffect, useState } from 'react';
import { monogramColor, serviceInitial } from '../lib/utils';

interface ProfileAvatarProps {
  name: string;
  avatarUrl?: string | null;
  size?: number;
  className?: string;
}

/** Circular developer avatar: image when available, otherwise the first letter on a colored circle. */
export function ProfileAvatar({ name, avatarUrl, size = 48, className = '' }: ProfileAvatarProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [avatarUrl]);

  const label = name.trim() || '개발자';

  if (!avatarUrl || failed) {
    return (
      <span
        className={`profile-avatar profile-avatar--fallback ${className}`}
        style={{
          width: size,
          height: size,
          fontSize: Math.max(11, Math.round(size * 0.42)),
          background: monogramColor(label),
        }}
        aria-hidden="true"
      >
        {serviceInitial(label)}
      </span>
    );
  }

  return (
    <img
      src={avatarUrl}
      alt={`${label} 프로필 사진`}
      width={size}
      height={size}
      loading="lazy"
      referrerPolicy="no-referrer"
      className={`profile-avatar ${className}`}
      style={{ width: size, height: size }}
      onError={() => setFailed(true)}
    />
  );
}
