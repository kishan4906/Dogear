import { createContext, useContext, useState } from 'react';
import { tokenStore } from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(tokenStore.get());

  const login = (t) => {
    tokenStore.set(t);
    setToken(t);
  };
  const logout = () => {
    tokenStore.clear();
    setToken(null);
  };

  return <AuthContext.Provider value={{ token, login, logout }}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);
