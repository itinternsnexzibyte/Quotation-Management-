/**
 * Permission catalogue. Roles are permission sets stored in the database, so the client's final
 * matrix (Phase 1, open question 3/6) is applied by editing role permissions in the admin UI — not
 * by code changes. Every permission is enforced by the API on every request.
 */
export const PERMISSIONS = {
  'users.manage': 'Manage users and roles',
  'audit.view': 'View the audit log',
  'settings.manage': 'Manage company, sender, numbering and quotation defaults',
  'customers.view': 'View customers and contact persons',
  'customers.manage': 'Create and edit customers and contact persons',
  'products.view': 'View the product catalogue (without the price master)',
  'products.manage': 'Create, edit, activate and deactivate products',
  'pricing.view': 'View the full price master, price history and pricing rules',
  'pricing.manage': 'Change approved prices, discounts, GST and freight rules',
  'templates.manage': 'Manage quotation templates and template versions',
  'quotations.create': 'Create, save and issue quotations using approved pricing',
  'quotations.view_all': 'View every quotation (otherwise only own quotations)',
  'quotations.edit_terms': 'Change delivery, payment and validity terms on a quotation',
  'quotations.override_price': 'Change list price, unit price or discount on a quotation (within the rule limit)',
  'quotations.cancel': 'Cancel an issued quotation (reason required)',
  'reports.view': 'View and export quotation reports',
} as const;

export type Permission = keyof typeof PERMISSIONS;

export const ROLE_DEFAULTS: Record<string, { name: string; description: string; permissions: Permission[]; enabledByDefault: boolean }> = {
  ADMIN: {
    name: 'Administrator',
    description: 'Authorised user: manages users, customers, products, pricing and templates; may change prices and discounts within rule limits; views all quotations and the audit log.',
    permissions: Object.keys(PERMISSIONS) as Permission[],
    enabledByDefault: true,
  },
  QUOTATION_USER: {
    name: 'Quotation User',
    // Starting matrix from the specification (section 6). Customer create/edit and terms editing
    // are pending the client's decision; adjust in Roles & permissions once confirmed.
    description: 'Creates quotations from approved customers, products and prices; views own quotation history; downloads and prints PDFs. Cannot change prices or discounts.',
    permissions: ['customers.view', 'products.view', 'quotations.create', 'quotations.edit_terms'],
    enabledByDefault: true,
  },
  VIEWER: {
    name: 'Viewer / Management',
    description: 'Optional read-only role. Disabled until the client confirms it is required.',
    permissions: ['customers.view', 'products.view', 'quotations.view_all'],
    enabledByDefault: false,
  },
};
