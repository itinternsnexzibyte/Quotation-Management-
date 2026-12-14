'use client';
import { Suspense } from 'react';
import { BarChart3, FilePlus2, FileText, History, LayoutDashboard, LayoutTemplate, Package, ScrollText, Settings2, ShieldCheck, Tags, Users, UsersRound } from 'lucide-react';
import { AppShell, BrandMark, Spinner, type NavItem } from '@nexzi/ui';
import { TopActions } from '@/components/top-actions';

// Every entry is shown only to roles holding one of its permissions; the API enforces the same rules.
const NAV: NavItem[] = [
  { label: 'Dashboard', href: '/', icon: LayoutDashboard },
  { label: 'Quotations', href: '/quotations', icon: FileText, permission: ['quotations.create', 'quotations.view_all'], section: 'Quotations' },
  { label: 'Create quotation', href: '/quotations/new', icon: FilePlus2, permission: 'quotations.create', section: 'Quotations' },
  { label: 'Quotation history', href: '/history', icon: History, permission: ['quotations.create', 'quotations.view_all'], section: 'Quotations' },
  { label: 'Customers', href: '/customers', icon: UsersRound, permission: 'customers.view', section: 'Masters' },
  { label: 'Products', href: '/products', icon: Package, permission: 'products.view', section: 'Masters' },
  { label: 'Pricing management', href: '/pricing', icon: Tags, permission: 'pricing.view', section: 'Masters' },
  { label: 'Templates', href: '/templates', icon: LayoutTemplate, permission: 'templates.manage', section: 'Masters' },
  { label: 'Reports', href: '/reports', icon: BarChart3, permission: 'reports.view', section: 'Insights' },
  { label: 'User management', href: '/admin/users', icon: Users, permission: 'users.manage', section: 'Administration' },
  { label: 'Roles & permissions', href: '/admin/roles', icon: ShieldCheck, permission: 'users.manage', section: 'Administration' },
  { label: 'Audit logs', href: '/admin/audit', icon: ScrollText, permission: 'audit.view', section: 'Administration' },
  { label: 'Settings', href: '/settings', icon: Settings2, permission: 'settings.manage', section: 'Administration' },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell
      brand={{ appName: 'Quotation Management', company: 'NexziByte', logo: <BrandMark letter="Q" />, logoImage: { src: '/brand/nexzibyte-logo-light.png', alt: 'NexziByte Solutions Pvt Ltd' } }}
      nav={NAV}
      topActions={<TopActions />}
    >
      <Suspense fallback={<Spinner />}>{children}</Suspense>
    </AppShell>
  );
}

