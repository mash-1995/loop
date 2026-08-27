import axios from 'axios';

const client = axios.create({
  // CRA only exposes env vars prefixed with REACT_APP_. The "proxy" field in
  // package.json forwards /api/* to the backend in dev, so this fallback works
  // out of the box without an .env file too.
  baseURL: process.env.REACT_APP_API_URL || '/api',
});

client.interceptors.request.use((config) => {
  const token = localStorage.getItem('loop_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

client.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response && err.response.status === 401) {
      localStorage.removeItem('loop_token');
      localStorage.removeItem('loop_user');
      if (window.location.pathname !== '/login') window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export default client;
