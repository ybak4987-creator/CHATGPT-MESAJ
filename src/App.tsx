import { useEffect, useMemo, useState } from 'react';
import { fetchAdminData, computeStats, deleteCustomer } from '@/lib/api';
import { Customer, LicenseStatus, LicenseWithRelations } from '@/lib/types';
import { formatDate, formatRelativeDate, getEffectiveStatus } from '@/lib/utils';
import { StatusBadge } from '@/components/StatusBadge';
import { CustomerModal } from '@/components/CustomerModal';
import { LicenseModal } from '@/components/LicenseModal';
import { LicenseDetailModal } from '@/components/LicenseDetailModal';
import { VerifyTestModal } from '@/components/VerifyTestModal';
import { LoginScreen } from '@/components/LoginScreen';
import { useAuth } from '@/lib/useAuth';
import {
  AlertTriangle, Building2, CheckCircle2, Edit3, KeyRound, LogOut,
  Monitor, Plus, Search, ShieldAlert, ShieldCheck, Trash2, Users,
} from 'lucide-react';

type Tab = 'licenses' | 'customers';

export default function App() {
  const auth = useAuth();
  const [tab, setTab] = useState<Tab>('licenses');
  const [licenses, setLicenses] = useState<LicenseWithRelations[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<LicenseStatus | 'all'>('all');
  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [showLicenseModal, setShowLicenseModal] = useState(false);
  const [editingLicense, setEditingLicense] = useState<LicenseWithRelations | null>(null);
  const [detailLicense, setDetailLicense] = useState<LicenseWithRelations | null>(null);
  const [showVerifyTest, setShowVerifyTest] = useState(false);

  const loadData = async () => {
    try {
      setLoading(true);
      const data = await fetchAdminData();
      setLicenses(data.licenses);
      setCustomers(data.customers);
      setDetailLicense(current => current ? (data.licenses.find(item => item.id === current.id) || current) : null);
      setError(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Bilinmeyen bir hata oluştu.';
      setError(/admin_only|yönetici yetkisi|yönetici olarak tanınmadı/i.test(message)
        ? 'Bu hesap yönetici olarak doğrulanamadı. Çıkış yapıp tekrar giriş yapın.'
        : 'Veriler yüklenemedi: ' + message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteCustomer = async (customer: Customer) => {
    const linkedLicenses = licenses.filter(license => license.customer_id === customer.id).length;
    if (linkedLicenses > 0) {
      setError(`"${customer.company_name || customer.name}" müşterisine bağlı ${linkedLicenses} lisans var. Önce lisansları başka müşteriye aktarın veya silin.`);
      return;
    }

    const customerLabel = customer.company_name || customer.name;
    if (!window.confirm(`"${customerLabel}" müşterisini kalıcı olarak silmek istiyor musunuz? Bu işlem geri alınamaz.`)) return;

    try {
      await deleteCustomer(customer.id);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? `Müşteri silinemedi: ${err.message}` : 'Müşteri silinemedi.');
    }
  };

  useEffect(() => {
    if (auth.session) void loadData();
  }, [auth.session]);

  const stats = useMemo(() => computeStats(licenses, customers.length), [licenses, customers.length]);

  const filteredLicenses = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('tr-TR');
    return licenses.filter(license => {
      const statusMatches = statusFilter === 'all' ||
        getEffectiveStatus(license.status, license.expires_at) === statusFilter;
      if (!statusMatches) return false;
      if (!query) return true;
      const fields = [
        license.license_key,
        license.customer?.name,
        license.customer?.company_name,
        license.customer?.email,
        license.customer?.phone,
      ];
      return fields.some(value => value?.toLocaleLowerCase('tr-TR').includes(query));
    });
  }, [licenses, search, statusFilter]);

  const openNewLicense = () => {
    setEditingLicense(null);
    setShowLicenseModal(true);
  };

  if (auth.loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="w-9 h-9 border-[3px] border-slate-200 border-t-slate-900 rounded-full animate-spin" />
      </div>
    );
  }

  if (!auth.session) return <LoginScreen auth={auth} />;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="h-[76px] flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 shrink-0 flex items-center justify-center rounded-xl bg-slate-900 text-white">
                <ShieldCheck size={23} />
              </div>
              <div className="min-w-0">
                <h1 className="text-base font-bold text-slate-900 leading-tight">MEYUBA Lisans Merkezi</h1>
                <p className="text-xs text-slate-500 mt-0.5">Müşteriler ve lisanslar tek yerde</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowVerifyTest(true)}
                className="hidden md:inline-flex items-center gap-2 px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg"
                title="Lisans doğrulamasını test et"
              >
                <ShieldAlert size={16} /> Doğrulama testi
              </button>
              <button onClick={openNewLicense} className="btn-primary whitespace-nowrap">
                <Plus size={17} /> <span className="hidden sm:inline">Yeni lisans</span>
              </button>
              <button
                onClick={() => auth.signOut()}
                className="p-2.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
                title="Çıkış yap"
                aria-label="Çıkış yap"
              >
                <LogOut size={18} />
              </button>
            </div>
          </div>
          <nav className="flex gap-2 -mb-px" aria-label="Ana menü">
            <TabButton active={tab === 'licenses'} onClick={() => setTab('licenses')} icon={<KeyRound size={16} />}>
              Lisanslar
            </TabButton>
            <TabButton active={tab === 'customers'} onClick={() => setTab('customers')} icon={<Users size={16} />}>
              Müşteriler
            </TabButton>
          </nav>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {error && (
          <div className="mb-5 px-4 py-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 flex items-start gap-2">
            <AlertTriangle size={18} className="shrink-0 mt-0.5" />
            <span>{error}</span>
            <button onClick={() => void loadData()} className="ml-auto underline whitespace-nowrap">Tekrar dene</button>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-24">
            <div className="w-9 h-9 border-[3px] border-slate-200 border-t-slate-900 rounded-full animate-spin" />
          </div>
        ) : tab === 'licenses' ? (
          <LicensesTab
            licenses={filteredLicenses}
            totalCount={licenses.length}
            stats={stats}
            search={search}
            onSearch={setSearch}
            statusFilter={statusFilter}
            onStatusFilter={setStatusFilter}
            onDetail={setDetailLicense}
            onEdit={license => { setEditingLicense(license); setShowLicenseModal(true); }}
            onNewLicense={openNewLicense}
          />
        ) : (
          <CustomersTab
            customers={customers}
            licenses={licenses}
            onAdd={() => { setEditingCustomer(null); setShowCustomerModal(true); }}
            onEdit={customer => { setEditingCustomer(customer); setShowCustomerModal(true); }}
            onDelete={handleDeleteCustomer}
          />
        )}
      </main>

      <CustomerModal
        open={showCustomerModal}
        onClose={() => setShowCustomerModal(false)}
        onSaved={loadData}
        customer={editingCustomer}
      />
      <LicenseModal
        open={showLicenseModal}
        onClose={() => setShowLicenseModal(false)}
        onSaved={loadData}
        customers={customers}
        license={editingLicense}
      />
      <LicenseDetailModal
        open={!!detailLicense}
        onClose={() => setDetailLicense(null)}
        license={detailLicense}
        onRefresh={loadData}
      />
      <VerifyTestModal open={showVerifyTest} onClose={() => setShowVerifyTest(false)} />
    </div>
  );
}

function TabButton({ active, onClick, icon, children }: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={[
        'inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 transition-colors',
        active ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800',
      ].join(' ')}
    >
      {icon}
      {children}
    </button>
  );
}

function LicensesTab({
  licenses, totalCount, stats, search, onSearch, statusFilter, onStatusFilter,
  onDetail, onEdit, onNewLicense,
}: {
  licenses: LicenseWithRelations[];
  totalCount: number;
  stats: ReturnType<typeof computeStats>;
  search: string;
  onSearch: (value: string) => void;
  statusFilter: LicenseStatus | 'all';
  onStatusFilter: (value: LicenseStatus | 'all') => void;
  onDetail: (license: LicenseWithRelations) => void;
  onEdit: (license: LicenseWithRelations) => void;
  onNewLicense: () => void;
}) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-3">
        <SummaryCard label="Aktif lisans" value={stats.activeLicenses} icon={<CheckCircle2 size={18} />} />
        <SummaryCard label="Süresi dolan" value={stats.expiredLicenses} icon={<AlertTriangle size={18} />} />
        <SummaryCard label="Toplam müşteri" value={stats.totalCustomers} icon={<Users size={18} />} />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1">
          <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={event => onSearch(event.target.value)}
            placeholder="Müşteri, işletme, telefon veya lisans anahtarı ara..."
            className="input-base pl-10"
            aria-label="Müşteri veya lisans ara"
          />
        </div>
        <select
          value={statusFilter}
          onChange={event => onStatusFilter(event.target.value as LicenseStatus | 'all')}
          className="input-base sm:w-48"
          aria-label="Lisans durumuna göre filtrele"
        >
          <option value="all">Tüm durumlar</option>
          <option value="active">Aktif</option>
          <option value="suspended">Askıya alınan</option>
          <option value="expired">Süresi dolan</option>
          <option value="cancelled">İptal edilen</option>
        </select>
        <button onClick={onNewLicense} className="btn-primary sm:hidden">
          <Plus size={17} /> Yeni lisans oluştur
        </button>
      </div>

      <div className="flex items-center justify-between text-sm text-slate-500">
        <span>{licenses.length} lisans gösteriliyor</span>
        {totalCount !== licenses.length && <span>Toplam {totalCount} lisans</span>}
      </div>

      {licenses.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 px-5 py-14 text-center">
          <KeyRound size={34} className="mx-auto text-slate-300 mb-3" />
          <h2 className="text-base font-semibold text-slate-800">
            {totalCount === 0 ? 'Henüz lisans eklenmemiş' : 'Eşleşen lisans bulunamadı'}
          </h2>
          <p className="text-sm text-slate-500 mt-1 mb-5">
            {totalCount === 0 ? 'İlk müşterin için lisans oluşturarak başlayabilirsin.' : 'Arama kelimesini veya durum filtresini değiştir.'}
          </p>
          {totalCount === 0 && (
            <button onClick={onNewLicense} className="btn-primary mx-auto">
              <Plus size={17} /> İlk lisansı oluştur
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="divide-y divide-slate-100">
            {licenses.map(license => {
              const activeDevices = license.devices?.filter(device => device.is_active).length || 0;
              return (
                <div
                  key={license.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onDetail(license)}
                  onKeyDown={event => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onDetail(license);
                    }
                  }}
                  className="flex flex-col sm:flex-row sm:items-center gap-3 px-4 sm:px-5 py-4 hover:bg-slate-50 cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-slate-900 truncate">
                        {license.customer?.company_name || license.customer?.name || 'Müşteri bilgisi yok'}
                      </p>
                      <StatusBadge status={license.status} expiresAt={license.expires_at} />
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      {license.customer?.name && license.customer?.company_name ? license.customer.name + ' · ' : ''}
                      <span className="font-mono">{license.license_key}</span>
                    </p>
                    <p className="text-[11px] text-slate-400 mt-1">{formatRelativeDate(license.last_verified_at)} doğrulandı</p>
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-5 sm:gap-7">
                    <div className="text-sm">
                      <p className="text-slate-700 font-medium">{license.expires_at ? formatDate(license.expires_at) : 'Süresiz'}</p>
                      <p className="text-xs text-slate-400">Bitiş tarihi</p>
                    </div>
                    <div className="text-sm min-w-[64px]">
                      <p className="text-slate-700 font-medium">{activeDevices}/{license.max_devices}</p>
                      <p className="text-xs text-slate-400">Cihaz</p>
                    </div>
                    <button
                      type="button"
                      onClick={event => { event.stopPropagation(); onEdit(license); }}
                      className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200"
                      title="Lisansı düzenle"
                      aria-label="Lisansı düzenle"
                    >
                      <Edit3 size={17} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      <p className="text-xs text-slate-400">Bir lisansa tıklayarak anahtarı, cihazları ve ayrıntıları görüntüleyebilirsin.</p>
    </div>
  );
}

function SummaryCard({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl px-3 sm:px-4 py-3 flex items-center gap-2 sm:gap-3 min-w-0">
      <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">{icon}</div>
      <div className="min-w-0">
        <p className="text-xl sm:text-2xl font-bold text-slate-900 leading-tight">{value}</p>
        <p className="text-[11px] sm:text-xs text-slate-500 truncate">{label}</p>
      </div>
    </div>
  );
}

function CustomersTab({
  customers, licenses, onAdd, onEdit, onDelete,
}: {
  customers: Customer[];
  licenses: LicenseWithRelations[];
  onAdd: () => void;
  onEdit: (customer: Customer) => void;
  onDelete: (customer: Customer) => void;
}) {
  const licenseCount = (customerId: string) => licenses.filter(item => item.customer_id === customerId).length;
  const deviceCount = (customerId: string) => licenses
    .filter(item => item.customer_id === customerId)
    .reduce((sum, item) => sum + (item.devices?.filter(device => device.is_active).length || 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Müşteriler</h2>
          <p className="text-sm text-slate-500 mt-0.5">{customers.length} kayıtlı müşteri</p>
        </div>
        <button onClick={onAdd} className="btn-primary">
          <Plus size={17} /> Yeni müşteri
        </button>
      </div>
      {customers.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 px-5 py-14 text-center">
          <Users size={34} className="mx-auto text-slate-300 mb-3" />
          <p className="font-semibold text-slate-800">Henüz müşteri yok</p>
          <p className="text-sm text-slate-500 mt-1">Yeni lisans oluştururken de müşteri ekleyebilirsin.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {customers.map(customer => (
            <div key={customer.id} className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                    <Building2 size={18} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-semibold text-slate-900 truncate">{customer.company_name || customer.name}</h3>
                    {customer.company_name && <p className="text-xs text-slate-500 truncate">{customer.name}</p>}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onEdit(customer)}
                    className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
                    aria-label="Müşteriyi düzenle"
                    title="Müşteriyi düzenle"
                  >
                    <Edit3 size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(customer)}
                    disabled={licenseCount(customer.id) > 0}
                    className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-slate-500"
                    aria-label="Müşteriyi sil"
                    title={licenseCount(customer.id) > 0 ? "Lisansı bulunan müşteri silinemez" : "Müşteriyi sil"}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
              {customer.phone && <p className="text-sm text-slate-600 mt-3">{customer.phone}</p>}
              {customer.email && <p className="text-xs text-slate-500 mt-1 truncate">{customer.email}</p>}
              {licenseCount(customer.id) > 0 && (
                <p className="text-[11px] text-amber-700 mt-2">Lisansı bulunan müşteri silinemez.</p>
              )}
              <div className="border-t border-slate-100 mt-4 pt-3 flex gap-5 text-xs text-slate-500">
                <span><KeyRound size={13} className="inline mr-1" />{licenseCount(customer.id)} lisans</span>
                <span><Monitor size={13} className="inline mr-1" />{deviceCount(customer.id)} cihaz</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
