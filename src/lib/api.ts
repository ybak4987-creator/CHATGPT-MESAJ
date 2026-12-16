import { Customer, License, LicenseStatus, LicenseWithRelations } from './types';
import { supabase } from './supabase';
import { isExpired } from './utils';

type AdminResponse = {
  error?: string;
  message?: string;
  [key: string]: unknown;
};

async function adminAction<T extends AdminResponse = AdminResponse>(
  action: string,
  payload: Record<string, unknown> = {},
): Promise<T> {
  const { data, error } = await supabase.functions.invoke<AdminResponse>(
    'admin-license-management',
    { body: { action, ...payload } },
  );
  if (error) {
    let message = error.message || 'Supabase bağlantı hatası.';
    const context = (error as unknown as { context?: Response }).context;
    if (context) {
      try {
        const body = await context.clone().json() as { message?: string; error?: string; code?: string };
        message = body.message || body.error || message;
        if (body.code === 'admin_only' || body.error === 'admin_only') {
          message = 'Bu hesap için yönetici yetkisi tanımlı değil. Çıkış yapıp yeniden giriş yapın.';
        } else if (body.code === 'invalid_jwt' || /invalid jwt/i.test(message)) {
          message = 'Oturum süresi dolmuş. Çıkış yapıp yeniden giriş yapın.';
        }
      } catch { /* Bazı ağ hatalarında yanıt gövdesi JSON değildir. */ }
    }
    if (/non-2xx|forbidden/i.test(message) && !context) {
      message = 'Yetki doğrulanamadı. Çıkış yapıp tekrar giriş yapın; sorun sürerse yönetici rolü ve oturum kontrol edilmeli.';
    }
    throw new Error(message);
  }
  if (data?.error) throw new Error(data.message || data.error);
  return (data || {}) as T;
}

type ListResponse = { licenses?: LicenseWithRelations[]; customers?: Customer[] };
type DataResponse<T> = { data: T };

export async function fetchAdminData(): Promise<{ licenses: LicenseWithRelations[]; customers: Customer[] }> {
  const result = await adminAction<ListResponse>('list');
  return { licenses: result.licenses || [], customers: result.customers || [] };
}

export async function fetchLicenses(): Promise<LicenseWithRelations[]> {
  return (await fetchAdminData()).licenses;
}
export async function fetchCustomers(): Promise<Customer[]> {
  return (await fetchAdminData()).customers;
}
export async function createCustomer(params: { name: string; company_name?: string; email?: string; phone?: string; notes?: string }): Promise<Customer> {
  const result = await adminAction<DataResponse<Customer>>('create_customer', params);
  return result.data;
}
export async function updateCustomer(id: string, params: { name?: string; company_name?: string; email?: string; phone?: string; notes?: string }): Promise<Customer> {
  const result = await adminAction<DataResponse<Customer>>('update_customer', { id, ...params });
  return result.data;
}
export async function createLicense(params: { license_key: string; customer_id: string; status: LicenseStatus; max_devices: number; expires_at: string | null; notes?: string }): Promise<License> {
  const result = await adminAction<DataResponse<License>>('create_license', params);
  return result.data;
}
export async function updateLicense(id: string, params: { customer_id?: string; status?: LicenseStatus; max_devices?: number; expires_at?: string | null; notes?: string }): Promise<void> {
  await adminAction('update_license', { id, ...params });
}
export async function rotateLicenseKey(id: string, licenseKey?: string): Promise<{ license_key: string; id: string }> {
  const result = await adminAction<DataResponse<{ license_key: string; id: string }>>(
    'rotate_license_key',
    { id, ...(licenseKey ? { license_key: licenseKey } : {}) },
  );
  return result.data;
}
export async function deleteLicense(id: string): Promise<void> {
  await adminAction('delete_license', { id });
}
export async function deleteDevice(id: string): Promise<void> {
  await adminAction('delete_device', { id });
}
export async function toggleDeviceActive(id: string, isActive: boolean): Promise<void> {
  await adminAction('toggle_device', { id, is_active: isActive });
}

export interface DashboardStats {
  totalLicenses: number; activeLicenses: number; expiredLicenses: number; suspendedLicenses: number;
  cancelledLicenses: number; totalCustomers: number; totalDevices: number; expiringSoon: number;
}
export function computeStats(licenses: LicenseWithRelations[], customerCount: number): DashboardStats {
  let active = 0, expired = 0, suspended = 0, cancelled = 0, expiringSoon = 0; let totalDevices = 0;
  const now = new Date(); const soonThreshold = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  for (const lic of licenses) {
    totalDevices += lic.devices?.filter(d => d.is_active).length || 0;
    if (lic.status === 'active' && isExpired(lic.expires_at)) expired++;
    else if (lic.status === 'active') { active++; if (lic.expires_at && new Date(lic.expires_at) <= soonThreshold) expiringSoon++; }
    else if (lic.status === 'suspended') suspended++;
    else if (lic.status === 'expired') expired++;
    else if (lic.status === 'cancelled') cancelled++;
  }
  return { totalLicenses: licenses.length, activeLicenses: active, expiredLicenses: expired, suspendedLicenses: suspended, cancelledLicenses: cancelled, totalCustomers: customerCount, totalDevices, expiringSoon };
}
