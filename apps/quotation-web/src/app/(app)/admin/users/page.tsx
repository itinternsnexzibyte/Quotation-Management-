'use client';
import { UsersAdmin } from '@nexzi/ui';

export default function UsersPage() {
  return (
    <UsersAdmin
      profileFields={[
        { key: 'engineerCode', label: 'Engineer code', hint: 'Used in quotation numbers. Required before this user can issue quotations.' },
        { key: 'designation', label: 'Designation', hint: 'Printed in the sender block of quotations.' },
        { key: 'phone', label: 'Phone', hint: 'Printed in the sender block of quotations.' },
      ]}
    />
  );
}
