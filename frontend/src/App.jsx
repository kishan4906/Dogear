import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './AuthContext';
import Auth from './pages/Auth';
import Library from './pages/Library';
import Reader from './pages/Reader';

function Protected({ children }) {
  const { token } = useAuth();
  return token ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Auth mode="login" />} />
      <Route path="/signup" element={<Auth mode="signup" />} />
      <Route path="/" element={<Protected><Library /></Protected>} />
      <Route path="/read/:id" element={<Protected><Reader /></Protected>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
