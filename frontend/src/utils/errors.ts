import { ApiError } from '../services/api';

const statusMessages: Record<number, string> = {
  0: 'Network error. Please check your connection and try again.',
  400: 'Validation failed. Review the form and correct highlighted fields.',
  401: 'You are not authorized to perform this action.',
  403: 'This action is restricted for your role.',
  404: 'Record not found. It may have been deleted.',
  409: 'A conflicting record already exists. Refresh and retry.',
  422: 'Input rejected by the server. Double-check your entries.',
  500: 'Server error. Please try again later.',
  503: 'Service temporarily unavailable. Retry shortly.',
};

export function formatApiError(error: unknown, fallback = 'Unexpected error'): string {
  if (error instanceof ApiError) {
    const responseError = 
      error.response && 
      typeof error.response === 'object' && 
      'error' in error.response && 
      typeof error.response.error === 'string'
        ? error.response.error
        : null;
    
    if (error.status === 409 && responseError) return responseError;
    const baseMessage =
      statusMessages[error.status] || responseError || error.message;

    return baseMessage;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return fallback;
}

export function isNetworkError(error: unknown) {
  return error instanceof ApiError && error.status === 0;
}

