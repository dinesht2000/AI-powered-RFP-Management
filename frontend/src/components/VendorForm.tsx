import { useEffect, useState } from 'react';
import type { Vendor, VendorStatus } from '../types/vendor';

type VendorFormMode = 'create' | 'edit';

interface VendorFormProps {
  mode: VendorFormMode;
  initialValues?: Vendor | null;
  onSubmit: (values: {
    name: string;
    email: string;
    company_name: string;
    phone?: string;
    address?: string;
    website?: string;
    contact_person?: string;
    status: VendorStatus;
  }) => Promise<void>;
  onCancel: () => void;
  submitting: boolean;
}

const defaultFormState = {
  name: '',
  email: '',
  company_name: '',
  phone: '',
  address: '',
  website: '',
  contact_person: '',
  status: 'active' as VendorStatus,
};

export function VendorForm({
  mode,
  initialValues = null,
  onSubmit,
  onCancel,
  submitting,
}: VendorFormProps) {
  const [values, setValues] = useState(defaultFormState);

  useEffect(() => {
    if (initialValues) {
      setValues({
        name: initialValues.name,
        email: initialValues.email,
        company_name: initialValues.company_name,
        phone: initialValues.phone || '',
        address: initialValues.address || '',
        website: initialValues.website || '',
        contact_person: initialValues.contact_person || '',
        status: initialValues.status,
      });
    } else {
      setValues(defaultFormState);
    }
  }, [initialValues]);

  const handleChange = (
    event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    const { name, value } = event.target;
    setValues((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await onSubmit(values);
  };

  return (
    <div className="vendor-form-panel">
      <div className="vendor-panel-header">
        <div>
          <h2>{mode === 'edit' ? 'Edit Vendor' : 'Add Vendor'}</h2>
          <p className="subtitle">
            Capture vendor contact details, onboarding status, and points of contact.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="vendor-form">
        <div className="form-group">
          <label htmlFor="name">Vendor Name</label>
          <input
            id="name"
            name="name"
            value={values.name}
            onChange={handleChange}
            required
            placeholder="Acme Supplies"
          />
        </div>

        <div className="form-group">
          <label htmlFor="company_name">Company Name</label>
          <input
            id="company_name"
            name="company_name"
            value={values.company_name}
            onChange={handleChange}
            required
            placeholder="Acme Corporation"
          />
        </div>

        <div className="form-group">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            name="email"
            type="email"
            value={values.email}
            onChange={handleChange}
            required
            placeholder="procurement@acme.com"
          />
        </div>

        <div className="form-group">
          <label htmlFor="phone">Phone</label>
          <input
            id="phone"
            name="phone"
            value={values.phone}
            onChange={handleChange}
            placeholder="+1 555 123 4567"
          />
        </div>

        <div className="form-group">
          <label htmlFor="contact_person">Primary Contact</label>
          <input
            id="contact_person"
            name="contact_person"
            value={values.contact_person}
            onChange={handleChange}
            placeholder="Jordan Smith"
          />
        </div>

        <div className="form-group">
          <label htmlFor="website">Website</label>
          <input
            id="website"
            name="website"
            value={values.website}
            onChange={handleChange}
            placeholder="https://acme.com"
          />
        </div>

        <div className="form-group">
          <label htmlFor="address">Address</label>
          <input
            id="address"
            name="address"
            value={values.address}
            onChange={handleChange}
            placeholder="123 Procurement Lane, Springfield"
          />
        </div>

        <div className="form-group">
          <label htmlFor="status">Status</label>
          <select
            id="status"
            name="status"
            value={values.status}
            onChange={handleChange}
          >
            <option value="active">Active</option>
            <option value="pending">Pending</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>

        <div className="form-actions">
          {mode === 'edit' && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onCancel}
              disabled={submitting}
            >
              Cancel
            </button>
          )}
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Saving...' : mode === 'edit' ? 'Update Vendor' : 'Create Vendor'}
          </button>
        </div>
      </form>
    </div>
  );
}

