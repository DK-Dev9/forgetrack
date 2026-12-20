import { apiClient } from './client';
import { User } from '../types';

export interface RegisterPayload {
  full_name: string;
  email: string;
  password: string;
  company_name: string;
  phone?: string;
  currency?: string;
}

export const authApi = {
  login: async (email: string, password: string): Promise<User> => {
    const res = await apiClient.post<User>('/auth/login/', { email, password });
    return res.data;
  },

  register: async (payload: RegisterPayload): Promise<User> => {
    const res = await apiClient.post<User>('/auth/register/', payload);
    return res.data;
  },

  logout: async (): Promise<void> => {
    await apiClient.post('/auth/logout/');
  },

  getCurrentUser: async (): Promise<User> => {
    const res = await apiClient.get<User>('/auth/me/');
    return res.data;
  },
};
