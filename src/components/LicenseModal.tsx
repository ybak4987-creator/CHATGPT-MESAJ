import { useEffect, useState } from 'react';
import { Modal } from './Modal';
import { CopyButton } from './CopyButton';
import { Customer, LicenseStatus } from '@/lib/types';
import { createCustomer, createLicense, updateLicense } from '@/lib/api';
import { generateLicenseKey } from '@/lib/utils';
import { RefreshCw, UserPlus } from 'lucide-react';

const NEW_CUSTOMER = '__new_customer__';

interface LicenseModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  customers: Customer[];
  license?: {
    id: string;
    license_key: string;
    customer_id: string | null;
    status: LicenseStatus;
    max_devices: number;
    expires_at: string | null;
    notes: string | null;
  } | null;
}

export function LicenseModal({ open, onClose, onSaved, customers, license }: LicenseModalProps) {
  const isEdit = !!license;
  const [licenseKey, setLicenseKey] = useState('');
  const [customerChoice, setCustomerChoice] = useState('');
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCompanyName, setNewCompanyName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [status, setStatus] = useState<LicenseStatus>('active');
  const [maxDevices, setMaxDevices] = useState(1);
  const [hasExpiry, setHasExpiry] = useState(false);
  const [expiryDate, setExpiryDate] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (license) {
      setLicenseKey(license.license_key);
      setCustomerChoice(license.customer_id || '');
      setStatus(license.status);
      setMaxDevices(license.max_devices);
      setHasExpiry(!!license.expires_at);
      setExpiryDate(license.expires_at ? license.expires_at.slice(0, 10) : '');
      setNotes(license.notes || '');
    } else {
      setLicenseKey(generateLicenseKey());
      setCustomerChoice(customers[0]?.id || NEW_CUSTOMER);
      setStatus('active');
      setMaxDevices(1);
      setHasExpiry(false);
      setExpiryDate('');
      setNotes('');
    }
    setNewCustomerName('');
    setNewCompanyName('');
    setNewPhone('');
    setNewEmail('');
    setError(null);
  }, [open, license, customers]);

  const isNewCustomer = !isEdit && customerChoice === NEW_CUSTOMER;

  const handleSave = async () => {
    if (isNewCustomer && !newCustomerName.trim()) {
      setError('Müşteri adı gerekli.');
      return;
    }
    if (!isNewCustomer && !customerChoice) {
      setError('Lütfen müşteri seçin.');
      return;
    }
    if (hasExpiry && !expiryDate) {
      setError('Lütfen lisans bitiş tarihini seçin.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      let selectedCustomerId = customerChoice;
      if (isNewCustomer) {
        const customer = await createCustomer({
          name: newCustomerName.trim(),
          company_name: newCompanyName.trim(),
          phone: newPhone.trim(),
          email: newEmail.trim(),
        });
        selectedCustomerId = customer.id;
        setCustomerChoice(customer.id);
      }

      const expiresAt = hasExpiry && expiryDate
        ? new Date(expiryDate + 'T23:59:59').toISOString()
        : null;

      if (isEdit && license) {
        await updateLicense(license.id, {
          customer_id: selectedCustomerId,
          status,
          max_devices: maxDevices,
          expires_at: expiresAt,
          notes,
        });
      } else {
        await createLicense({
          license_key: licenseKey,
          customer_id: selectedCustomerId,
          status,
          max_devices: maxDevices,
          expires_at: expiresAt,
          notes,
        });
      }
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'İşlem tamamlanamadı. Tekrar deneyin.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={isEdit ? 'Lisansı düzenle' : 'Yeni lisans oluştur'}>
      <div className="space-y-5">
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-2">Lisans anahtarı</label>
          <div className="flex items-center gap-2">
            <input
              value={licenseKey}
              readOnly
              className="input-base flex-1 min-w-0 font-mono text-sm bg-slate-50"
              aria-label="Lisans anahtarı"
            />
            {!isEdit && (
              <button
                type="button"
                onClick={() => setLicenseKey(generateLicenseKey())}
                className="p-2.5 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-100"
                title="Yeni anahtar üret"
                aria-label="Yeni anahtar üret"
              >
                <RefreshCw size={18} />
              </button>
            )}
          </div>
          <div className="mt-2">
            <CopyButton text={licenseKey} label="Anahtarı kopyala" />
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-2">Müşteri</label>
          <select
            value={customerChoice}
            onChange={event => setCustomerChoice(event.target.value)}
            className="input-base"
          >
            <option value="">Müşteri seçin...</option>
            {customers.map(customer => (
              <option key={customer.id} value={customer.id}>
                {customer.company_name ? customer.company_name + ' — ' + customer.name : customer.name}
              </option>
            ))}
            {!isEdit && <option value={NEW_CUSTOMER}>+ Yeni müşteri ekle</option>}
          </select>
          {isNewCustomer && (
            <div className="mt-3 p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                <UserPlus size={17} /> Yeni müşteri bilgileri
              </div>
              <input
                value={newCustomerName}
                onChange={event => setNewCustomerName(event.target.value)}
                className="input-base"
                placeholder="Müşteri adı *"
                aria-label="Müşteri adı"
              />
              <input
                value={newCompanyName}
                onChange={event => setNewCompanyName(event.target.value)}
                className="input-base"
                placeholder="İşletme adı (isteğe bağlı)"
                aria-label="İşletme adı"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  value={newPhone}
                  onChange={event => setNewPhone(event.target.value)}
                  className="input-base"
                  placeholder="Telefon (isteğe bağlı)"
                  aria-label="Telefon"
                />
                <input
                  type="email"
                  value={newEmail}
                  onChange={event => setNewEmail(event.target.value)}
                  className="input-base"
                  placeholder="E-posta (isteğe bağlı)"
                  aria-label="E-posta"
                />
              </div>
            </div>
          )}
        </div>

        <details className="rounded-xl border border-slate-200 px-4 py-3" open={isEdit}>
          <summary className="cursor-pointer text-sm font-semibold text-slate-700 select-none">
            Gelişmiş seçenekler
          </summary>
          <div className="pt-4 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Lisans durumu</label>
                <select value={status} onChange={event => setStatus(event.target.value as LicenseStatus)} className="input-base">
                  <option value="active">Aktif</option>
                  <option value="suspended">Askıya al</option>
                  <option value="expired">Süresi doldu</option>
                  <option value="cancelled">İptal edildi</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Cihaz sınırı</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={maxDevices}
                  onChange={event => setMaxDevices(Math.max(1, Math.min(100, parseInt(event.target.value, 10) || 1)))}
                  className="input-base"
                />
              </div>
            </div>
            <div>
              <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={hasExpiry}
                  onChange={event => setHasExpiry(event.target.checked)}
                  className="w-4 h-4 rounded border-slate-300"
                />
                Lisansa bitiş tarihi koy
              </label>
              {hasExpiry ? (
                <input
                  type="date"
                  value={expiryDate}
                  onChange={event => setExpiryDate(event.target.value)}
                  className="input-base mt-2"
                />
              ) : (
                <p className="text-xs text-slate-500 mt-1">Bitiş tarihi yok — süresiz lisans.</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Not (isteğe bağlı)</label>
              <textarea
                value={notes}
                onChange={event => setNotes(event.target.value)}
                className="input-base min-h-[64px] resize-y"
                placeholder="Bu lisansla ilgili kısa not..."
              />
            </div>
          </div>
        </details>

        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-3 pt-1">
          <button type="button" onClick={onClose} className="btn-secondary" disabled={saving}>Vazgeç</button>
          <button type="button" onClick={handleSave} disabled={saving} className="btn-primary">
            {saving ? 'Kaydediliyor...' : isEdit ? 'Değişiklikleri kaydet' : 'Lisansı oluştur'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
