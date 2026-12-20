import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { AuthProvider } from './context/AuthContext';
import { CategoriesProvider } from './context/CategoriesContext';
import { ToastProvider } from './context/ToastContext';
import { maybeRecordSiteVisit } from './lib/visitor';
import { HomePage } from './pages/HomePage';
import { BrowsePage } from './pages/BrowsePage';
import { ServiceDetailPage } from './pages/ServiceDetailPage';
import { SubmitPage } from './pages/SubmitPage';
import { DashboardPage } from './pages/DashboardPage';
import { EditServicePage } from './pages/EditServicePage';
import { ProfilePage } from './pages/ProfilePage';
import { ProfileEditPage } from './pages/ProfileEditPage';
import { AuthCallbackPage } from './pages/AuthCallbackPage';
import { AdminPage } from './pages/admin/AdminPage';
import { TermsPage } from './pages/TermsPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { NotFoundPage } from './pages/NotFoundPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  useEffect(() => {
    maybeRecordSiteVisit();
  }, []);

  return (
    <BrowserRouter>
      <AuthProvider>
        <CategoriesProvider>
          <ToastProvider>
            <ScrollToTop />
            <div className="app">
              <a className="skip-link" href="#main">
                본문으로 건너뛰기
              </a>
              <Header />
              <main id="main" className="site-main">
                <Routes>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/browse" element={<BrowsePage />} />
                  <Route path="/s/:slug" element={<ServiceDetailPage />} />
                  <Route path="/submit" element={<SubmitPage />} />
                  <Route path="/me" element={<DashboardPage />} />
                  <Route path="/me/profile" element={<ProfileEditPage />} />
                  <Route path="/me/services/:id/edit" element={<EditServicePage />} />
                  <Route path="/u/:id" element={<ProfilePage />} />
                  <Route path="/auth/callback" element={<AuthCallbackPage />} />
                  <Route path="/admin" element={<AdminPage />} />
                  <Route path="/terms" element={<TermsPage />} />
                  <Route path="/privacy" element={<PrivacyPage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </main>
              <Footer />
            </div>
          </ToastProvider>
        </CategoriesProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
