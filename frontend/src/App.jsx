import { Routes, Route } from 'react-router-dom';
import Login from './pages/Login.jsx';
import Signup from './pages/Signup.jsx';
import ForgotPassword from './pages/ForgotPassword.jsx';
import Dashboard from './pages/Dashboard.jsx';
import ModulePage from './pages/ModulePage.jsx';
import Todos from './pages/Todos.jsx';
import Investments from './pages/Investments.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import Layout from './components/Layout.jsx';

function Protected({ children }) {
  return (
    <ProtectedRoute>
      <Layout>{children}</Layout>
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />

      <Route path="/" element={<Protected><Dashboard /></Protected>} />
      <Route path="/documents/:moduleType" element={<Protected><ModulePage /></Protected>} />
      <Route path="/todos" element={<Protected><Todos /></Protected>} />
      <Route path="/investments" element={<Protected><Investments /></Protected>} />

      <Route path="*" element={<Protected><Dashboard /></Protected>} />
    </Routes>
  );
}
