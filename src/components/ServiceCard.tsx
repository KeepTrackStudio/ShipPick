import { Link } from 'react-router-dom';
import type { ServiceWithCategory } from '../lib/types';
import { formatDate, formatNumber } from '../lib/utils';
import { HeartIcon } from './icons';
import { ServiceLogo } from './ServiceLogo';
import { ProfileAvatar } from './ProfileAvatar';
import { useOwnerProfile } from '../lib/ownerProfiles';

interface ServiceCardProps {
  service: Pick<
    ServiceWithCategory,
    | 'slug'
    | 'name'
    | 'tagline'
    | 'logo_url'
    | 'likes_count'
    | 'created_at'
    | 'category'
    | 'owner_id'
  >;
}

export function ServiceCard({ service }: ServiceCardProps) {
  const owner = useOwnerProfile(service.owner_id);
  const ownerDisplayName = owner?.display_name.trim() ?? '';

  return (
    <Link to={`/s/${service.slug}`} className="service-card">
      <div className="card-top">
        <ServiceLogo name={service.name} logoUrl={service.logo_url} size={48} />
        <div className="card-title-wrap">
          <h3 className="card-name">{service.name}</h3>
          {service.category ? <span className="card-cat">{service.category.name}</span> : null}
        </div>
        {owner ? (
          <span
            className="card-owner"
            title={ownerDisplayName ? `${ownerDisplayName} 님의 프로필 사진` : '제공자 프로필 사진'}
          >
            <ProfileAvatar
              name={ownerDisplayName || service.name}
              avatarUrl={owner.avatar_url}
              size={26}
            />
          </span>
        ) : null}
      </div>
      <p className="card-tagline">{service.tagline}</p>
      <div className="card-foot">
        <span className="card-likes" aria-label={`좋아요 ${service.likes_count}개`}>
          <HeartIcon size={14} filled={service.likes_count > 0} />
          {formatNumber(service.likes_count)}
        </span>
        <time dateTime={service.created_at}>{formatDate(service.created_at)}</time>
      </div>
    </Link>
  );
}

export function CardGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="card-grid" aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="skeleton skeleton-card" />
      ))}
    </div>
  );
}
