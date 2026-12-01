import { Link, useLocation } from 'react-router-dom';

export default function AppHeader() {
  const { pathname } = useLocation();
  const newTripActive = pathname === '/' || pathname.startsWith('/trips/');
  const plansActive = pathname === '/plans' || pathname.startsWith('/plans/');

  return (
    <header className="app-topbar">
      <span className="app-brand">AI 旅行规划助手</span>
      <nav className="app-tabs" aria-label="主导航">
        <Link to="/" className={`app-tab${newTripActive ? ' active' : ''}`}>
          新建行程
        </Link>
        <Link to="/plans" className={`app-tab${plansActive ? ' active' : ''}`}>
          我的方案
        </Link>
      </nav>
      <span className="app-topbar-note">方案保存在当前浏览器</span>
    </header>
  );
}
