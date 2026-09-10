export const CUSTOMER_SESSION_KEY = 'ns_customer_session';
export const LEGACY_CUSTOMER_SESSION_KEY = 'neostore.customer.session';
export const CUSTOMER_TOKEN_KEY = 'ns_customer_token';

export function getCustomerSession(): string {
  if (typeof window === 'undefined') return '';
  return (
    localStorage.getItem(CUSTOMER_SESSION_KEY) ||
    localStorage.getItem(LEGACY_CUSTOMER_SESSION_KEY) ||
    ''
  );
}

/** Public customer token (NS-…) used by checkout / wallet APIs. */
export function getCustomerToken(): string {
  if (typeof window === 'undefined') return '';
  return localStorage.getItem(CUSTOMER_TOKEN_KEY) || '';
}

export function setCustomerSession(token: string) {
  localStorage.setItem(CUSTOMER_SESSION_KEY, token);
  localStorage.setItem(LEGACY_CUSTOMER_SESSION_KEY, token);
}

export function setCustomerIdentity(opts: { sessionToken: string; customerToken?: string }) {
  setCustomerSession(opts.sessionToken);
  if (opts.customerToken) {
    localStorage.setItem(CUSTOMER_TOKEN_KEY, opts.customerToken);
  }
}

export function clearCustomerSession() {
  localStorage.removeItem(CUSTOMER_SESSION_KEY);
  localStorage.removeItem(LEGACY_CUSTOMER_SESSION_KEY);
  localStorage.removeItem(CUSTOMER_TOKEN_KEY);
}
