// Public legal / trust constants — one place to update.
// CONTACT_EMAIL is Michael's account email and is shown publicly for
// sales/support/security until he confirms a dedicated address.
export const CONTACT_EMAIL = 'forgesync.pro@outlook.com'
export const LEGAL_ENTITY = 'Michael Aylett (sole trader)'
export const ABN = '60 133 462 897'
export const PRIVACY_VERSION = '1.0'
export const TERMS_VERSION = '1.0'
export const LEGAL_UPDATED = '28 December 2026'
// Single GST statement, used once per pricing surface. Michael is recorded
// as not registered for GST; if that changes, update this line everywhere.
export const GST_WORDING = 'Prices in AUD. No GST is added while ForgeSync is not registered for GST.'
export const PUBLIC_LINKS = [
  ['Privacy', '/privacy'], ['Terms', '/terms'], ['Security', '/security'],
  ['Accessibility', '/accessibility'], ['FAQ', '/faq'], ['Contact', '/contact'],
] as const
