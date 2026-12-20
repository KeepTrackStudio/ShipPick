import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-brand">
            <div className="brand brand--footer">
              <img src="/logo.svg" alt="" width={26} height={26} />
              <span className="brand-word">ShipPick</span>
            </div>
            <p>
              만드는 사람과 발견하는 사람을 연결하다.
              <br />
              1인 개발자와 작은 팀이 만든 서비스를 한곳에서 만나보세요.
            </p>
          </div>
          <nav className="footer-links" aria-label="푸터 메뉴">
            <div className="footer-col">
              <span className="footer-col-title">둘러보기</span>
              <Link to="/browse">서비스 탐색</Link>
              <Link to="/browse?sort=popular">인기 서비스</Link>
              <Link to="/submit">서비스 등록</Link>
            </div>
            <div className="footer-col">
              <span className="footer-col-title">안내</span>
              <Link to="/terms">이용약관</Link>
              <Link to="/privacy">개인정보처리방침</Link>
              <a href="mailto:oyc2902@gmail.com">oyc2902@gmail.com</a>
            </div>
          </nav>
        </div>
        <div className="footer-bottom">
          <span>© 2026 KeepTrackStudio · ShipPick</span>
          <span>Build it. Ship it. Get discovered.</span>
        </div>
      </div>
    </footer>
  );
}
