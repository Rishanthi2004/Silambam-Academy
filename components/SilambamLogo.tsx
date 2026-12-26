import React from 'react';
import Image from 'next/image';

interface SilambamLogoProps {
  className?: string;
}

export function SilambamLogo({ className = 'h-9 w-9' }: SilambamLogoProps) {
  return (
    <Image
      src="/logo.jpg"
      alt="Phoenix Silambam Academy Logo"
      width={128}
      height={128}
      priority
      className={`${className} rounded-xl object-cover border border-[#E2E8F0]`}
    />
  );
}
