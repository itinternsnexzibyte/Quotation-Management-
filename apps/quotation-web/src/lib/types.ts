export type QStatus = 'DRAFT' | 'ISSUED' | 'SUPERSEDED' | 'CANCELLED';
export type Uom = 'LITRE' | 'KG';

export interface Ref {
  id: string;
  name: string;
}

export interface QuotationListItem {
  id: string;
  quotationNumber: string | null;
  status: QStatus;
  expired: boolean;
  subject: string;
  quotationDate: string;
  validUntil: string | null;
  grandTotal: string;
  revisionNo: number;
  isRevision: boolean;
  lineCount: number;
  customer: { id: string; customerCode: string; companyName: string };
  template: { id: string; code: string; name: string };
  createdBy: { id: string; name: string };
  createdAt: string;
  updatedAt: string;
  issuedAt: string | null;
}

export interface QuotationItem {
  id: string;
  lineNo: number;
  productId: string;
  productCode: string;
  productName: string;
  description: string;
  packageSize: string;
  uom: Uom;
  moq: string;
  quantity: string;
  listPrice: string;
  unitPrice: string;
  discountPercent: string;
  discountAmount: string;
  landingPrice: string;
  taxableAmount: string;
  gstRate: string;
  gstAmount: string;
  freightAmount: string;
  lineTotal: string;
  priceOverridden: boolean;
}

export interface QuotationDetail {
  id: string;
  quotationNumber: string | null;
  status: QStatus;
  expired: boolean;
  customerId: string;
  contactId: string | null;
  templateId: string;
  templateVersionId: string | null;
  subject: string;
  reference: string | null;
  customerInquiry: string | null;
  quotationDate: string;
  deliveryTerms: string | null;
  paymentTerms: string | null;
  priceValidityDays: number | null;
  validUntil: string | null;
  additionalNotes: string | null;
  subtotal: string;
  discountTotal: string;
  taxableTotal: string;
  gstTotal: string;
  freightTotal: string;
  roundOff: string;
  grandTotal: string;
  freightNote: string | null;
  revisionNo: number;
  revisionOfId: string | null;
  rootId: string | null;
  issuedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  pdfGeneratedAt: string | null;
  pdfSha256: string | null;
  hasPdf: boolean;
  createdAt: string;
  updatedAt: string;
  items: QuotationItem[];
  customer: { id: string; customerCode: string; companyName: string; status: string };
  contact: { id: string; name: string; designation: string | null; phone: string | null; email: string | null } | null;
  template: { id: string; code: string; name: string };
  templateVersion: { id: string; version: number; clientApproved: boolean } | null;
  sender: { id: string; name: string; email: string };
  createdBy: { id: string; name: string };
  issuedBy: { id: string; name: string } | null;
  cancelledBy: { id: string; name: string } | null;
  revisionOf: { id: string; quotationNumber: string | null; status: QStatus } | null;
  revisedBy: { id: string; quotationNumber: string | null; status: QStatus } | null;
  pdfError?: string | null;
}

export interface Contact {
  id: string;
  name: string;
  designation: string | null;
  phone: string | null;
  email: string | null;
  isPrimary: boolean;
  active?: boolean;
}

export interface CustomerOption {
  id: string;
  customerCode: string;
  companyName: string;
  addressLine1: string;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  gstin: string | null;
  defaultPaymentTerms: string | null;
  defaultDeliveryTerms: string | null;
  contacts: Contact[];
}

export interface Customer extends Omit<CustomerOption, 'contacts'> {
  country: string;
  phone: string | null;
  email: string | null;
  notes: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string;
  primaryContact?: string | null;
  contactCount?: number;
  quotationCount?: number;
  contacts?: Contact[];
  stats?: { byStatus: Record<string, number>; openValue: string; lastIssuedAt: string | null };
  createdByName?: string | null;
  updatedByName?: string | null;
}

export interface PriceVersion {
  id: string;
  version: number;
  listPrice: string;
  unitPrice: string;
  discountPercent: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  retiredAt: string | null;
  note: string | null;
  createdAt: string;
  state: 'CURRENT' | 'SCHEDULED' | 'EXPIRED' | 'RETIRED';
  createdByName?: string;
}

export interface Product {
  id: string;
  productCode: string;
  name: string;
  description: string;
  packageSize: string;
  uom: Uom;
  moq: string;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string;
  currentPrice?: PriceVersion | null;
  issuedQuotationLines?: number;
}

export interface CatalogProduct {
  id: string;
  productCode: string;
  name: string;
  description: string;
  packageSize: string;
  uom: Uom;
  moq: string;
  price: { listPrice: string; unitPrice: string; discountPercent: string } | null;
  rule: { name: string; gstRate: string; discountAllowed: boolean; maxDiscountPercent: string | null } | null;
  quotable: boolean;
}

export interface Catalog {
  templates: { id: string; code: string; name: string; published: { id: string; version: number; clientApproved: boolean } | null }[];
  products: CatalogProduct[];
}

export interface CalcLine {
  lineNo: number;
  productId: string;
  productCode: string;
  productName: string;
  description: string;
  packageSize: string;
  uom: Uom;
  moq: string;
  quantity: string;
  priceOverridden: boolean;
  approved: { listPrice: string; unitPrice: string; discountPercent: string };
  ruleName: string;
  listPrice: string;
  unitPrice: string;
  discountPercent: string;
  discountPerUnit: string;
  landingPrice: string;
  quantityBasis: string;
  grossAmount: string;
  discountAmount: string;
  taxableAmount: string;
  gstRate: string;
  gstAmount: string;
  freightAmount: string;
  freightGstAmount: string;
  lineTotal: string;
}

export interface Totals {
  subtotal: string;
  discountTotal: string;
  taxableTotal: string;
  gstTotal: string;
  freightTotal: string;
  roundOff: string;
  grandTotal: string;
}

export interface PreviewResult {
  calculation: { lines: CalcLine[]; totals: Totals; freightNotes: string[]; rulesApproved: boolean };
  terms: { deliveryTerms: string | null; paymentTerms: string | null; priceValidityDays: number | null };
  templateApproved: boolean;
  html?: string;
}

export interface QuotationPermissions {
  canOverridePrice: boolean;
  canEditTerms: boolean;
  canCancel: boolean;
  canViewAll: boolean;
}

export interface PricingRule {
  id: string;
  name: string;
  scope: 'GLOBAL' | 'TEMPLATE' | 'PRODUCT';
  productId: string | null;
  templateId: string | null;
  basePrice: 'UNIT_PRICE' | 'LIST_PRICE';
  priceBasis: 'PER_PACK' | 'PER_UOM';
  discountMode: 'NONE' | 'PERCENT';
  maxDiscountPercent: string | null;
  gstMode: 'EXCLUSIVE' | 'INCLUSIVE' | 'NOT_APPLICABLE';
  gstRate: string;
  freightMode: 'NOT_APPLICABLE' | 'INCLUDED' | 'EXTRA_AT_ACTUALS' | 'FIXED_PER_QUOTATION' | 'PER_UNIT' | 'PERCENT_OF_TAXABLE';
  freightValue: string | null;
  freightGstApplicable: boolean;
  unitScale: number;
  roundingRule: 'HALF_UP' | 'HALF_EVEN' | 'UP' | 'DOWN';
  roundGrandTotal: boolean;
  effectiveFrom: string;
  effectiveTo: string | null;
  active: boolean;
  clientApproved: boolean;
  notes: string | null;
  product: { id: string; productCode: string; name: string } | null;
  template: { id: string; name: string } | null;
}

export interface TemplateVersionInfo {
  id: string;
  version: number;
  status: 'DRAFT' | 'PUBLISHED' | 'RETIRED';
  clientApproved: boolean;
  approvedAt: string | null;
  createdAt: string;
  publishedAt: string | null;
  notes: string | null;
  hasLogo: boolean;
}

export interface Template {
  id: string;
  code: string;
  name: string;
  description: string | null;
  active: boolean;
  quotationCount: number;
  published: TemplateVersionInfo | null;
  versions: TemplateVersionInfo[];
}

export interface TemplateVersionDetail extends TemplateVersionInfo {
  layoutHtml: string;
  styles: string;
  fixedContent: Record<string, string>;
  logo: string | null;
}

export interface Settings {
  company: { name: string; addressLines: string[]; gstin: string; phone: string; email: string; website: string };
  numbering: { pattern: string; sequencePadding: number; resetPolicy: 'DAILY' | 'MONTHLY' | 'YEARLY' | 'NEVER'; companyCode: string; revisionMode: 'SUFFIX' | 'NEW_NUMBER'; revisionSuffix: string; confirmed: boolean };
  quotationDefaults: { priceValidityDays: number | null; expiringWithinDays: number; customerCodePrefix: string; customerCodePadding: number };
  reports: { productSummaryEnabled: boolean };
}
