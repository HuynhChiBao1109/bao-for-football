import { Outlet, useLocation } from 'react-router-dom';
import { EventPopups } from '../components/ui/EventPopups';
import { AnimatedBackground } from '../components/redlock/RedLockUI';
import { useAuth } from '../hooks/useAuth';
import { ROUTES } from '../routes';

export function AppLayout() {
  const { isAdmin } = useAuth();
  const location = useLocation();
  const isClubScreen = !isAdmin && location.pathname === ROUTES.club;
  const isMatchScreen = location.pathname.startsWith('/match/live/');
  const hideAppChrome = isClubScreen || isMatchScreen;

  return (
    <main className={`app-shell redlock-shell${hideAppChrome ? ' app-shell--fullscreen' : ''}`}>
      <AnimatedBackground />
      <EventPopups />
      {hideAppChrome ? null : (
        <header className="redlock-topbar">
          <div className="redlock-brand" aria-label="RedLock">
            <img className="redlock-brand__mark" src="/app/redlock-mark.svg" alt="" width={36} height={36} />
            <span className="redlock-brand__text">
              <strong>RedLock</strong>
              <small>Học viện bóng đá sinh tồn</small>
            </span>
          </div>
        </header>
      )}
      <div className={`app-shell__inner${hideAppChrome ? ' app-shell__inner--fullscreen' : ''}`}>
        <Outlet />
      </div>
    </main>
  );
}
