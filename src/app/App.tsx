import { useEffect, useState } from 'react';
import { FusionPage } from '../features/fusion/FusionPage';
import { LoginPage } from '../features/auth/LoginPage';
import { AUTH_EXPIRED_EVENT, getToken } from '../features/auth/session';

export default function App() {
  const [authenticated, setAuthenticated] = useState(() => Boolean(getToken()));

  useEffect(() => {
    const expire = () => setAuthenticated(false);
    window.addEventListener(AUTH_EXPIRED_EVENT, expire);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, expire);
  }, []);

  if (!authenticated) {
    return <LoginPage onAuthenticated={() => setAuthenticated(true)} />;
  }
  return <FusionPage />;
}
