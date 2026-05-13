import axios from 'axios'

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000'

export function createApi(token) {
  const api = axios.create({
    baseURL: `${API_URL}/api`,
  })

  api.interceptors.request.use((config) => {
    if (token) config.headers.Authorization = `Bearer ${token}`
    return config
  })

  return api
}

