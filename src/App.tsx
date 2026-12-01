import { Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';

function App() {
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = () => {
    localStorage.removeItem('pickoshifts_current_user');
    localStorage.removeItem('pickoshifts_user_type');
    navigate('/');
  };

  return (
    <>
      {location.pathname !== '/' && (
        <header className="app-header">
          <a href="/" className="logo-container" onClick={(e) => { e.preventDefault(); navigate('/'); }}>
            <img src="/logo.png" alt="PickoShifts Logo" className="logo-image" />
            <h1 className="gradient-text">PickoShifts</h1>
            <span className="app-version">{__APP_VERSION__}</span>
          </a>
          {location.pathname === '/dashboard' && (
            <button className="glass-button compact" onClick={handleLogout} title="Switch user / log out">
              <LogOut size={16} />
              <span className="hide-on-small">Switch user</span>
            </button>
          )}
        </header>
      )}

      <main className="main-content">
        <Routes>
          <Route path="/" element={<Login />} />
          <Route path="/dashboard" element={<Dashboard />} />
        </Routes>
      </main>
    </>
  );
}

export default App;
