import React from 'react';

interface StatusBadgeProps {
  label: string;
  variant?: 'green' | 'red' | 'gray' | 'amber';
}

const VARIANT_CLASSES: Record<NonNullable<StatusBadgeProps['variant']>, string> = {
  green: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  red: 'bg-red-50 text-red-700 border-red-200',
  gray: 'bg-[#F1F5F9] text-[#64748B] border-[#E2E8F0]',
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
};

export function StatusBadge({ label, variant = 'green' }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${VARIANT_CLASSES[variant]}`}
    >
      {label}
    </span>
  );
}
