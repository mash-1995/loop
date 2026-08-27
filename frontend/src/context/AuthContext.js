import React, { createContext, useContext, useEffect, useState } from 'react';
import client from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem('loop_user');
    return raw ? JSON.parse(raw) : null;
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('loop_token');
    if (!token) {
      setLoading(false);
      return;
    }
    client
      .get('/auth/me')
      .then((res) => {
        setUser(res.data.user);
        localStorage.setItem('loop_user', JSON.stringify(res.data.user));
      })
      .catch(() => {
        localStorage.removeItem('loop_token');
        localStorage.removeItem('loop_user');
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  async function login(email, password) {
    const res = await client.post('/auth/login', { email, password });
    localStorage.setItem('loop_token', res.data.token);
    localStorage.setItem('loop_user', JSON.stringify(res.data.user));
    setUser(res.data.user);
  }

  async function signup(payload) {
    const res = await client.post('/auth/signup', payload);
    localStorage.setItem('loop_token', res.data.token);
    localStorage.setItem('loop_user', JSON.stringify(res.data.user));
    setUser(res.data.user);
  }

  function logout() {
    localStorage.removeItem('loop_token');
    localStorage.removeItem('loop_user');
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, signup, logout }}>{children}</AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
