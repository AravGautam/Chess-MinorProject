import axios from 'axios';

const normalizeApiUrl = (rawUrl) => {
  if (!rawUrl) return 'http://localhost:5000/api';
  let url = rawUrl.trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(url)) {
    url = `http://${url}`;
  }
  if (!url.endsWith('/api')) {
    url = `${url}/api`;
  }
  return url;
};

export const API_URL = normalizeApiUrl(import.meta.env.VITE_API_URL);
export const SOCKET_URL = API_URL.replace(/\/api$/, '');

// Create axios instance
const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Unauthorized - clear token and redirect to login
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// Auth API calls
export const authAPI = {
  register: (userData) => api.post('/auth/register', userData),
  login: (credentials) => api.post('/auth/login', credentials),
  getMe: () => api.get('/auth/me'),
};

// User API calls
export const userAPI = {
  getAllUsers: () => api.get('/users'),
  getUserById: (id) => api.get(`/users/${id}`),
};

// Game API calls
export const gameAPI = {
  createGame: (opponentId, color = 'random') => api.post('/game/create', { opponentId, color }),
  createBotGame: (difficulty = 'adaptive', color = 'random') => api.post('/game/create-bot', { difficulty, color }),
  getGame: (gameId) => api.get(`/game/${gameId}`),
  makeMove: (gameId, move) => api.post(`/game/${gameId}/move`, { move }),
  makeBotMove: (gameId, move) => api.post(`/game/${gameId}/move-bot`, { move }),
  getMyGames: () => api.get('/game/my-games'),
  getActiveGames: () => api.get('/game/active'),
  resignGame: (gameId, socketId = null) => api.post(`/game/${gameId}/resign`, { socketId }),
  abortGame: (gameId) => api.post(`/game/${gameId}/abort`),
  analyzePosition: (gameId, fen) => api.post(`/game/${gameId}/analyze`, { fen }),
};

// Separate Axios instance for hidden /admin route so 401s don't trigger user /login redirect
const adminClient = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

adminClient.interceptors.request.use((config) => {
  const adminToken = sessionStorage.getItem('adminToken');
  if (adminToken) {
    config.headers.Authorization = `Bearer ${adminToken}`;
  }
  return config;
});

export const adminAPI = {
  verifyPin: (pin) => adminClient.post('/admin/verify-pin', { pin }),
  getOverview: () => adminClient.get('/admin/overview'),
  changePin: (currentPin, newPin) => adminClient.post('/admin/change-pin', { currentPin, newPin }),
  toggleSuspendUser: (userId, suspend) => adminClient.patch(`/admin/users/${userId}/suspend`, { suspend }),
  deleteUser: (userId) => adminClient.delete(`/admin/users/${userId}`),
  forceEndGame: (gameId) => adminClient.post(`/admin/games/${gameId}/force-end`),
};

export default api;