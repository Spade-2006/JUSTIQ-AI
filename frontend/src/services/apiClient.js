/**
 * Centralized API Client for JUSTIQ-AI
 * Handles all HTTP communication with Next.js backend.
 * Uses HTTP-only cookie credentials (credentials: 'include').
 */

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api').replace(/\/+$/, '');

class ApiError extends Error {
  constructor(message, status = 500, code = 'INTERNAL_ERROR', details = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request(endpoint, options = {}) {
  const url = endpoint.startsWith('http') ? endpoint : `${API_BASE_URL}/${endpoint.replace(/^\/+/, '')}`;

  const headers = {
    Accept: 'application/json',
    ...(options.headers || {}),
  };

  const isFormData = options.body instanceof FormData;
  if (!isFormData && options.body && typeof options.body === 'object') {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(options.body);
  }

  const config = {
    credentials: 'include', // Ensures HTTP-only cookies are passed and received
    ...options,
    headers,
  };

  let response;
  try {
    response = await fetch(url, config);
  } catch (netErr) {
    throw new ApiError(
      'Unable to connect to the JUSTIQ backend service. Please check your network or server connection.',
      0,
      'NETWORK_ERROR',
      netErr
    );
  }

  let data = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  } else {
    try {
      const text = await response.text();
      data = { message: text };
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const rawError = data?.error;
    let errorMsg =
      (typeof rawError === 'string' ? rawError : rawError?.message) ||
      data?.message ||
      (typeof data === 'string' ? data : null);

    if (!errorMsg) {
      if (response.status === 409) {
        errorMsg = 'An account with this email address already exists. Please sign in instead.';
      } else if (response.status === 401) {
        errorMsg = 'Invalid email address or password. Please verify your credentials.';
      } else {
        errorMsg = `Request failed with status ${response.status}`;
      }
    }

    const errorCode = data?.error?.code || data?.code || 'API_ERROR';

    if (response.status === 401 && !url.includes('/auth/login') && !url.includes('/auth/register')) {
      window.dispatchEvent(new CustomEvent('justiq_unauthorized'));
    }

    throw new ApiError(errorMsg, response.status, errorCode, data);
  }

  return data;
}

export const api = {
  get: (endpoint, options) => request(endpoint, { method: 'GET', ...options }),
  post: (endpoint, body, options) => request(endpoint, { method: 'POST', body, ...options }),
  patch: (endpoint, body, options) => request(endpoint, { method: 'PATCH', body, ...options }),
  delete: (endpoint, options) => request(endpoint, { method: 'DELETE', ...options }),
  upload: (endpoint, formData, options) => request(endpoint, { method: 'POST', body: formData, ...options }),
};

// ---------------- DOMAIN SERVICES ----------------

export const authApi = {
  login: async (credentials) => {
    const res = await api.post('/auth/login', credentials);
    return res.user;
  },
  register: async (userData) => {
    const res = await api.post('/auth/register', userData);
    return res.user;
  },
  logout: async () => {
    return await api.post('/auth/logout');
  },
  me: async () => {
    const res = await api.get('/auth/me');
    return res.user;
  },
  changePassword: async (passwords) => {
    return await api.patch('/auth/change-password', passwords);
  },
};

export const dashboardApi = {
  getStats: async () => {
    const res = await api.get('/dashboard/stats');
    return res.data;
  },
};

export const judgmentsApi = {
  list: async (params = {}) => {
    const query = new URLSearchParams();
    if (params.search) query.set('search', params.search);
    if (params.court && params.court !== 'All') query.set('court', params.court);
    if (params.caseType && params.caseType !== 'All') query.set('caseType', params.caseType);
    if (params.aiAnalysisStatus && params.aiAnalysisStatus !== 'All') query.set('aiAnalysisStatus', params.aiAnalysisStatus);
    if (params.page) query.set('page', params.page);
    if (params.limit) query.set('limit', params.limit);
    if (params.sortBy) query.set('sortBy', params.sortBy);
    if (params.order) query.set('order', params.order);

    const queryString = query.toString();
    const endpoint = queryString ? `/judgments?${queryString}` : '/judgments';
    return await api.get(endpoint);
  },
  get: async (id) => {
    const res = await api.get(`/judgments/${id}`);
    return res.data;
  },
  create: async (data) => {
    const res = await api.post('/judgments', data);
    return res.data;
  },
  update: async (id, data) => {
    const res = await api.patch(`/judgments/${id}`, data);
    return res.data;
  },
  delete: async (id) => {
    const res = await api.delete(`/judgments/${id}`);
    return res.data;
  },
  upload: async (id, file) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await api.upload(`/judgments/${id}/upload`, formData);
    return res.data;
  },
  analyze: async (id) => {
    const res = await api.post(`/judgments/${id}/analyze`);
    return res.data;
  },
  getStatus: async (id) => {
    const res = await api.get(`/judgments/${id}/processing-status`);
    return res.data;
  },
  getAnalysis: async (id) => {
    const res = await api.get(`/judgments/${id}/analysis`);
    return res.data;
  },
};

export const casesApi = {
  list: async (params = {}) => {
    const query = new URLSearchParams();
    if (params.search) query.set('search', params.search);
    if (params.court && params.court !== 'All') query.set('court', params.court);
    if (params.caseType && params.caseType !== 'All') query.set('caseType', params.caseType);
    if (params.status && params.status !== 'All') query.set('status', params.status);
    if (params.page) query.set('page', params.page);
    if (params.limit) query.set('limit', params.limit);

    const queryString = query.toString();
    const endpoint = queryString ? `/cases?${queryString}` : '/cases';
    return await api.get(endpoint);
  },
  get: async (id) => {
    const res = await api.get(`/cases/${id}`);
    return res.data;
  },
  create: async (data) => {
    const res = await api.post('/cases', data);
    return res.data;
  },
  update: async (id, data) => {
    const res = await api.patch(`/cases/${id}`, data);
    return res.data;
  },
  delete: async (id) => {
    const res = await api.delete(`/cases/${id}`);
    return res.data;
  },
};

export const hearingsApi = {
  list: async (params = {}) => {
    const query = new URLSearchParams();
    if (params.caseId) query.set('caseId', params.caseId);
    if (params.status && params.status !== 'All') query.set('status', params.status);
    if (params.hearingType && params.hearingType !== 'All') query.set('hearingType', params.hearingType);
    if (params.courtroom) query.set('courtroom', params.courtroom);
    if (params.startDate) query.set('startDate', params.startDate);
    if (params.endDate) query.set('endDate', params.endDate);
    if (params.page) query.set('page', params.page);
    if (params.limit) query.set('limit', params.limit);

    const queryString = query.toString();
    const endpoint = queryString ? `/hearings?${queryString}` : '/hearings';
    return await api.get(endpoint);
  },
  get: async (id) => {
    const res = await api.get(`/hearings/${id}`);
    return res.data;
  },
  create: async (data) => {
    const res = await api.post('/hearings', data);
    return res.data;
  },
  update: async (id, data) => {
    const res = await api.patch(`/hearings/${id}`, data);
    return res.data;
  },
  delete: async (id) => {
    const res = await api.delete(`/hearings/${id}`);
    return res.data;
  },
};

export default api;
