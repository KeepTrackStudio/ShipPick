import type { ServiceStatus } from '../lib/types';
import { STATUS_LABELS } from '../lib/utils';

export function StatusBadge({ status }: { status: ServiceStatus }) {
  return <span className={`badge badge--${status}`}>{STATUS_LABELS[status] ?? status}</span>;
}
