import React from 'react';

interface StatusBadgeProps {
  label: string;
  variant?: 'green' | 'red' | 'gray' | 'amber';
}

const VARIANT_CLASSES: Record<NonNullable<StatusBadgeProps['variant']>, string> = {
  green: 'bg-[#dcfce7] text-[#14532d] border-[#bbf7d0]',
  red: 'bg-red-50 text-red-700 border-red-200',
  gray: 'bg-[#f1f5f3] text-[#52665b] border-[#e2e8e4]',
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
