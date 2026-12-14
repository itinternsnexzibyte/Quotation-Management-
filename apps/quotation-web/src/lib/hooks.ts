'use client';
import { useQuery } from '@tanstack/react-query';
import { get } from '@nexzi/ui';
import type { Catalog, CustomerOption, QuotationPermissions } from './types';

export const useCustomerOptions = (enabled = true) => useQuery({ queryKey: ['customer-options'], queryFn: () => get<CustomerOption[]>('/customers/options'), staleTime: 30_000, enabled });
export const useCatalog = (templateId: string | undefined, enabled = true) =>
  useQuery({ queryKey: ['catalog', templateId ?? ''], queryFn: () => get<Catalog>(`/quotations/catalog/options${templateId ? `?templateId=${templateId}` : ''}`), staleTime: 30_000, enabled });
export const useQuotationPermissions = () => useQuery({ queryKey: ['quotation-permissions'], queryFn: () => get<QuotationPermissions>('/quotations/meta/permissions'), staleTime: 60_000 });
export const usePublicSettings = () =>
  useQuery({ queryKey: ['settings-public'], queryFn: () => get<{ companyName: string; numberingConfirmed: boolean; priceValidityDays: number | null; productSummaryEnabled: boolean }>('/settings/public'), staleTime: 60_000 });

/** True below the tablet breakpoint: quotation creation and pricing are desktop/tablet only. */
export function isPhoneViewport() {
  return typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches;
}
