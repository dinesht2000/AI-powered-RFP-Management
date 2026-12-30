import { useCanEdit } from '../session';
import { Link } from 'react-router-dom';
import type { Vendor } from '../types/vendor';

interface VendorListProps {
  vendors: Vendor[];
  loading?: boolean;
  searchTerm: string;
  onSearchChange: (value: string) => void;
  onEdit: (vendor: Vendor) => void;
  onDelete: (vendor: Vendor) => void;
}

const statusChipClass: Record<Vendor['status'], string> = {
  active: 'status-chip status-chip-active',
  inactive: 'status-chip status-chip-inactive',
  pending: 'status-chip status-chip-pending',
};

export function VendorList({
  vendors,
  loading = false,
  searchTerm,
  onSearchChange,
  onEdit,
  onDelete,
}: VendorListProps) {
  const canEdit = useCanEdit();
  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    onSearchChange(event.target.value);
  };

  return (
    <div className="vendor-panel">
      <div className="vendor-panel-header">
        <div>
          <h2>Vendors</h2>
          <p className="subtitle">
            Search, review, and maintain your vendor master data.
          </p>
        </div>
        <div className="vendor-search">
          <input
            type="text"
            placeholder="Search vendors by name, company, or email..."
            value={searchTerm}
            onChange={handleSearchChange}
          />
        </div>
      </div>

      {loading ? (
        <div className="loading-state">
          <span className="spinner" />
          <p>Loading vendors...</p>
        </div>
      ) : vendors.length === 0 ? (
        <div className="empty-state">
          <p>No vendors found.</p>
          {canEdit && <p className="text-muted">Use the form to add your first vendor.</p>}
        </div>
      ) : (
        <div className="vendor-table-wrapper">
          <table className="vendor-table">
            <thead>
              <tr>
                <th>Vendor</th>
                <th>Contact</th>
                <th>Status</th>
                <th>Updated</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {vendors.map((vendor) => (
                <tr key={vendor.id}>
                  <td>
                    <div className="vendor-table-primary">
                      <strong>{vendor.name}</strong>
                      <span>{vendor.company_name}</span>
                    </div>
                  </td>
                  <td>
                    <div className="vendor-table-contact">
                      <span>{vendor.email}</span>
                      {vendor.phone && <span>{vendor.phone}</span>}
                    </div>
                  </td>
                  <td>
                    <span className={statusChipClass[vendor.status]}>
                      {vendor.status}
                    </span>
                  </td>
                  <td>
                    {new Date(vendor.updated_at).toLocaleDateString('en-US', {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                    })}
                  </td>
                  <td>
                    <div className="vendor-row-actions">
                      <Link className="btn btn-secondary" to={`/vendors/${vendor.id}`}>
                        View
                      </Link>
                      {canEdit && <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => onEdit(vendor)}
                      >
                        Edit
                      </button>}
                      {canEdit && <button
                        type="button"
                        className="btn btn-danger"
                        onClick={() => onDelete(vendor)}
                      >
                        Delete
                      </button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

