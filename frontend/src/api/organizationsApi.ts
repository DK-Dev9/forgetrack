import { apiClient } from './client';

export interface OrganizationDetails {
  id: string;
  name: string;
  slug: string;
  email: string;
  phone: string;
  website: string;
  address: string;
  tax_id: string;
  currency: string;
  invoice_footer: string;
  is_active: boolean;
  users_count: number;
  created_at: string;
  updated_at: string;
}

export const organizationsApi = {
  getCurrent: async (): Promise<OrganizationDetails> => {
    const res = await apiClient.get<OrganizationDetails>('/organizations/current/');
    return res.data;
  },
  getAll: async (): Promise<OrganizationDetails[]> => {
    const res = await apiClient.get('/organizations/');
    return res.data.results || res.data;
  },
  getById: async (id: string): Promise<OrganizationDetails> => {
    const res = await apiClient.get<OrganizationDetails>(`/organizations/${id}/`);
    return res.data;
  },
  create: async (data: Partial<OrganizationDetails>): Promise<OrganizationDetails> => {
    const res = await apiClient.post<OrganizationDetails>('/organizations/', data);
    return res.data;
  },
  update: async (id: string, data: Partial<OrganizationDetails>): Promise<OrganizationDetails> => {
    const res = await apiClient.patch<OrganizationDetails>(`/organizations/${id}/`, data);
    return res.data;
  },
  delete: async (id: string): Promise<void> => {
    await apiClient.delete(`/organizations/${id}/`);
  },
  switchActive: async (id: string): Promise<OrganizationDetails> => {
    const res = await apiClient.post<OrganizationDetails>(`/organizations/${id}/switch/`);
    return res.data;
  },
};
