'use client';
import { Suspense } from 'react';
import { BrandMark, LoginScreen, Spinner } from '@nexzi/ui';

export default function LoginPage() {
  return (
    <Suspense fallback={<Spinner className="min-h-screen" />}>
      <LoginScreen
        appName="Quotation Management"
        company="NexziByte Solutions"
        tagline="Accurate, consistent and traceable quotations in the approved customer formats — with pricing controlled centrally and every change recorded."
        brandLogo={{ light: '/brand/nexzibyte-logo-light.png', dark: '/brand/nexzibyte-logo.png', alt: 'NexziByte Solutions Pvt Ltd' }}
        logo={<BrandMark letter="Q" />}
        features={['Customer and product masters', 'Server-side pricing that cannot be tampered with', 'Approved Castrol and Tegutec formats', 'Numbered, versioned quotation history']}
        sampleLogin={{ label: 'Admin', email: 'admin@quotation.local', password: 'DevAdmin-2026q' }}
      />
    </Suspense>
  );
}
