import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import EventEditorPage from './pages/EventEditorPage.jsx';
import EventGalleryPage from './pages/EventGalleryPage.jsx';
import BoothPage from './pages/BoothPage.jsx';
import SharePhotoPage from './pages/SharePhotoPage.jsx';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/events/:eventId/edit"
            element={
              <ProtectedRoute>
                <EventEditorPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/events/:eventId/gallery"
            element={
              <ProtectedRoute>
                <EventGalleryPage />
              </ProtectedRoute>
            }
          />

          {/* Public Guest Routes */}
          <Route path="/booth/:slug" element={<BoothPage />} />
          <Route path="/share/:photoId" element={<SharePhotoPage />} />

          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
