import React from 'react';

export function PageSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-8 w-48 rounded-xl bg-[#F1F5F9]" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[1, 2, 3, 4].map((item) => (
          <div
            key={item}
            className="h-24 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]"
          />
        ))}
      </div>
      <div className="h-64 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]" />
    </div>
  );
}
