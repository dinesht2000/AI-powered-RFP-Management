import { useCanEdit } from '../session';
import { useEffect, useMemo, useState } from 'react';
import { api } from '../services/api';
import type {
  CreateVendorInput,
  UpdateVendorInput,
  Vendor,
} from '../types/vendor';
import { VendorList } from './VendorList';
import { VendorForm } from './VendorForm';
import { formatApiError } from '../utils/errors';

type AlertType = 'success' | 'error' | 'info';

interface AlertState {
  type: AlertType;
  message: string;
}

const sanitizeOptional = (value?: string) => {
  if (!value) return undefined;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : undefined;
};

export function VendorManagement() {
  const canEdit = useCanEdit();
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [vendorSearch, setVendorSearch] = useState('');
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null);
  const [formSubmitting, setFormSubmitting] = useState(false);


  const [alert, setAlert] = useState<AlertState | null>(null);

  useEffect(() => {
    loadVendors();
  }, []);


  const filteredVendors = useMemo(() => {
    if (!vendorSearch) {
      return vendors;
    }

    const keyword = vendorSearch.toLowerCase();
    return vendors.filter((vendor) => {
      const haystack = `${vendor.name} ${vendor.company_name} ${vendor.email}`.toLowerCase();
      return haystack.includes(keyword);
    });
  }, [vendors, vendorSearch]);

  const vendorStats = useMemo(() => {
    const total = vendors.length;
    const active = vendors.filter((vendor) => vendor.status === 'active').length;
    const pending = vendors.filter((vendor) => vendor.status === 'pending').length;
    const inactive = vendors.filter((vendor) => vendor.status === 'inactive').length;
    return { total, active, pending, inactive };
  }, [vendors]);

  const loadVendors = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.getAllVendors();
      setVendors(response.data || []);
    } catch (err) {
      setError(formatApiError(err, 'Unable to load vendors'));
    } finally {
      setLoading(false);
    }
  };


  const showAlert = (message: string, type: AlertType = 'info') => {
    setAlert({ message, type });
    window.setTimeout(() => setAlert(null), 4000);
  };

  const handleVendorSubmit = async (values: {
    name: string;
    email: string;
    company_name: string;
    phone?: string;
    address?: string;
    website?: string;
    contact_person?: string;
    status: Vendor['status'];
  }) => {
    setFormSubmitting(true);
    setError(null);

    const payload: CreateVendorInput | UpdateVendorInput = {
      name: values.name.trim(),
      email: values.email.trim(),
      company_name: values.company_name.trim(),
      phone: sanitizeOptional(values.phone),
      address: sanitizeOptional(values.address),
      website: sanitizeOptional(values.website),
      contact_person: sanitizeOptional(values.contact_person),
      status: values.status,
    };

    try {
      if (formMode === 'edit' && editingVendor) {
        const response = await api.updateVendor(editingVendor.id, payload);
        setVendors((prev) =>
          prev.map((vendor) => (vendor.id === editingVendor.id ? response.data : vendor))
        );
        showAlert('Vendor updated successfully', 'success');
      } else {
        const response = await api.createVendor(payload as CreateVendorInput);
        setVendors((prev) => [response.data, ...prev]);
        showAlert('Vendor created successfully', 'success');
      }
      setFormMode('create');
      setEditingVendor(null);
    } catch (err) {
      setError(formatApiError(err, 'Unable to save vendor'));
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleEditVendor = (vendor: Vendor) => {
    setFormMode('edit');
    setEditingVendor(vendor);
  };

  const handleDeleteVendor = async (vendor: Vendor) => {
    const confirmed = window.confirm(`Delete ${vendor.name}? This action cannot be undone.`);
    if (!confirmed) return;

    try {
      await api.deleteVendor(vendor.id);
      setVendors((prev) => prev.filter((item) => item.id !== vendor.id));
      showAlert('Vendor deleted', 'success');
    } catch (err) {
      setError(formatApiError(err, 'Unable to delete vendor'));
    }
  };


  return (
    <div className="vendor-management">
      <div className="vendor-management-header">
        <div>
          <h1>Vendor Management</h1>
          <p className="subtitle">
            Maintain vendor master data and manage supplier information.
          </p>
        </div>
        <div className="vendor-stats">
          <div>
            <strong>{vendorStats.total}</strong>
            <span>Total</span>
          </div>
          <div>
            <strong>{vendorStats.active}</strong>
            <span>Active</span>
          </div>
          <div>
            <strong>{vendorStats.pending}</strong>
            <span>Pending</span>
          </div>
          <div>
            <strong>{vendorStats.inactive}</strong>
            <span>Inactive</span>
          </div>
        </div>
      </div>

      {alert && (
        <div className={`alert-banner alert-${alert.type}`}>
          <span>{alert.message}</span>
        </div>
      )}

      {error && (
        <div className="error-message">
          <span>{error}</span>
          <div className="error-actions">
            <button className="btn-retry" onClick={loadVendors}>
              Retry
            </button>
          </div>
        </div>
      )}

      <div className={canEdit ? "vendor-management-grid" : undefined}>
        <div className="vendor-column">
          <VendorList
            vendors={filteredVendors}
            loading={loading}
            searchTerm={vendorSearch}
            onSearchChange={setVendorSearch}
            onEdit={handleEditVendor}
            onDelete={handleDeleteVendor}
          />
        </div>

        {canEdit && <div className="vendor-column">
          <VendorForm
            mode={formMode}
            initialValues={editingVendor}
            onSubmit={handleVendorSubmit}
            onCancel={() => {
              setFormMode('create');
              setEditingVendor(null);
            }}
            submitting={formSubmitting}
          />
        </div>}
      </div>
    </div>
  );
}

