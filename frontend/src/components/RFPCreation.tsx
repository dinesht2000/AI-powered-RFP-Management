import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import type { RFP, RFPExtractedData, CreateRFPInput } from '../types/rfp';
import { formatApiError } from '../utils/errors';

interface RFPCreationState {
  step: 'input' | 'review' | 'success';
  naturalLanguageInput: string;
  generatedRFP: RFP | null;
  extractedData: RFPExtractedData | null;
  formData: CreateRFPInput | null;
  loading: boolean;
  error: string | null;
}

export function RFPCreation() {
  const navigate = useNavigate();

  const [state, setState] = useState<RFPCreationState>({
    step: 'input',
    naturalLanguageInput: '',
    generatedRFP: null,
    extractedData: null,
    formData: null,
    loading: false,
    error: null,
  });

  const handleNaturalLanguageSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!state.naturalLanguageInput.trim()) {
      setState((prev) => ({ ...prev, error: 'Please enter a description' }));
      return;
    }

    setState((prev) => ({ ...prev, loading: true, error: null }));

    try {
      const response = await api.generateRFPFromNaturalLanguage(
        state.naturalLanguageInput
      );

      const formData: CreateRFPInput = {
        title: response.data.rfp.title,
        description: response.data.rfp.description || undefined,
        rfp_number: response.data.rfp.rfp_number,
        status: response.data.rfp.status,
        due_date: response.data.rfp.due_date || undefined,
      };

      setState((prev) => ({
        ...prev,
        step: 'review',
        generatedRFP: response.data.rfp,
        extractedData: response.data.extractedData,
        formData,
        loading: false,
      }));
    } catch (error) {
      setState((prev) => ({
        ...prev,
        loading: false,
        error: formatApiError(error, 'Failed to generate RFP'),
      }));
    }
  };

  const handleFormChange = (field: keyof CreateRFPInput, value: string) => {
    if (!state.formData) return;

    setState((prev) => ({
      ...prev,
      formData: {
        ...prev.formData!,
        [field]: value,
      },
    }));
  };

  const handleSave = async () => {
    if (!state.formData) return;

    setState((prev) => ({ ...prev, loading: true, error: null }));

    try {
      // If we have a generated RFP, update it; otherwise create new
      if (state.generatedRFP) {
        await api.updateRFP(state.generatedRFP.id, state.formData);
      } else {
        await api.createRFP(state.formData);
      }

      setState((prev) => ({
        ...prev,
        step: 'success',
        loading: false,
      }));

      // Navigate to RFP list after 2 seconds
      setTimeout(() => {
        navigate('/rfps');
      }, 2000);
    } catch (error) {
      setState((prev) => ({
        ...prev,
        loading: false,
        error: formatApiError(error, 'Failed to save RFP'),
      }));
    }
  };

  const handleReset = () => {
    setState({
      step: 'input',
      naturalLanguageInput: '',
      generatedRFP: null,
      extractedData: null,
      formData: null,
      loading: false,
      error: null,
    });
  };

  if (state.step === 'success') {
    return (
      <div className="rfp-creation">
        <div className="success-message">
          <h2>✅ RFP Created Successfully!</h2>
          <p>Redirecting to RFP list...</p>
        </div>
      </div>
    );
  }

  if (state.step === 'review' && state.formData) {
    return (
      <div className="rfp-creation">
        <div className="rfp-creation-header">
          <h1>Review and Edit RFP</h1>
          <p className="subtitle">Review the AI-generated RFP and make any necessary changes</p>
        </div>

        {state.error && (
          <div className="error-message">{state.error}</div>
        )}

        <div className="rfp-review-container">
          {state.extractedData && (
            <div className="extracted-data-panel">
              <h3>Extracted Information</h3>
              {state.extractedData.budget && (
                <div className="extracted-item">
                  <strong>Budget:</strong> {state.extractedData.budget}
                </div>
              )}
              {state.extractedData.requirements && state.extractedData.requirements.length > 0 && (
                <div className="extracted-item">
                  <strong>Requirements:</strong>
                  <ul>
                    {state.extractedData.requirements.map((req, idx) => (
                      <li key={idx}>{req}</li>
                    ))}
                  </ul>
                </div>
              )}
              {state.extractedData.terms && (
                <div className="extracted-item">
                  <strong>Terms:</strong> {state.extractedData.terms}
                </div>
              )}
            </div>
          )}

          <form className="rfp-form" onSubmit={(e) => { e.preventDefault(); handleSave(); }}>
            <div className="form-group">
              <label htmlFor="title">Title *</label>
              <input
                id="title"
                type="text"
                value={state.formData.title}
                onChange={(e) => handleFormChange('title', e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="rfp_number">RFP Number *</label>
              <input
                id="rfp_number"
                type="text"
                value={state.formData.rfp_number}
                onChange={(e) => handleFormChange('rfp_number', e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="description">Description</label>
              <textarea
                id="description"
                value={state.formData.description || ''}
                onChange={(e) => handleFormChange('description', e.target.value)}
                rows={8}
              />
            </div>

            <div className="form-group">
              <label htmlFor="status">Status</label>
              <select
                id="status"
                value={state.formData.status || 'draft'}
                onChange={(e) => handleFormChange('status', e.target.value)}
              >
                <option value="draft">Draft</option>
                <option value="sent">Sent</option>
                <option value="in_review">In Review</option>
                <option value="closed">Closed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="due_date">Due Date</label>
              <input
                id="due_date"
                type="date"
                value={state.formData.due_date ? new Date(state.formData.due_date).toISOString().split('T')[0] : ''}
                onChange={(e) => handleFormChange('due_date', e.target.value)}
              />
            </div>

            <div className="form-actions">
              <button
                type="button"
                onClick={handleReset}
                className="btn btn-secondary"
                disabled={state.loading}
              >
                Start Over
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={state.loading}
              >
                {state.loading ? 'Saving...' : 'Save RFP'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="rfp-creation">
      <div className="rfp-creation-header">
        <h1>Create New RFP</h1>
        <p className="subtitle">
          Describe your procurement needs in natural language, and our AI will help structure it into an RFP
        </p>
      </div>

      {state.error && (
        <div className="error-message">{state.error}</div>
      )}

      <form className="natural-language-form" onSubmit={handleNaturalLanguageSubmit}>
        <div className="form-group">
          <label htmlFor="naturalLanguageInput">
            Describe your procurement needs
          </label>
          <textarea
            id="naturalLanguageInput"
            value={state.naturalLanguageInput}
            onChange={(e) =>
              setState((prev) => ({ ...prev, naturalLanguageInput: e.target.value }))
            }
            placeholder="e.g., I need to procure laptops and monitors for our new office. We need 50 laptops with at least 16GB RAM, SSD storage, and 50 27-inch monitors. Budget is around $75,000. We need delivery within 30 days."
            rows={10}
            required
            disabled={state.loading}
          />
          <p className="form-hint">
            Include details like quantity, specifications, budget, timeline, and any special requirements
          </p>
        </div>

        <div className="form-actions">
          <button
            type="submit"
            className="btn btn-primary"
            disabled={state.loading || !state.naturalLanguageInput.trim()}
          >
            {state.loading ? (
              <>
                <span className="spinner"></span>
                Generating RFP...
              </>
            ) : (
              'Generate RFP'
            )}
          </button>
        </div>
      </form>
    </div>
  );
}

