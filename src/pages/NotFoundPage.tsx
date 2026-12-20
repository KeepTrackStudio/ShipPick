import { Link, useLocation } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';
import { usePageTitle } from '../lib/hooks';

export function NotFoundPage() {
  usePageTitle('페이지를 찾을 수 없어요 — ShipPick');
  const location = useLocation();

  return (
    <div className="container page not-found-page">
      <EmptyState
        title="404 — 페이지를 찾을 수 없어요"
        description={`“${location.pathname}” 주소에 해당하는 페이지가 없어요. 주소를 다시 확인하거나 아래에서 둘러보기를 시작해 보세요.`}
        action={
          <>
            <Link to="/" className="btn btn-primary">
              홈으로
            </Link>
            <Link to="/browse" className="btn btn-outline">
              서비스 탐색
            </Link>
          </>
        }
      />
    </div>
  );
}
