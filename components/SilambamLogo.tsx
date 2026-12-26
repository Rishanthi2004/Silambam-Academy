import React from 'react';

interface SilambamLogoProps {
  className?: string;
}

/**
 * Custom Silambam-inspired emblem featuring crossed bamboo staves inside a martial crest.
 */
export function SilambamLogo({ className = 'h-9 w-9' }: SilambamLogoProps) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="10" fill="#14532d" />
      <circle
        cx="20"
        cy="20"
        r="14"
        stroke="#bbf7d0"
        strokeWidth="1.5"
        strokeOpacity="0.45"
      />
      {/* Crossed Silambam bamboo staves */}
      <path
        d="M10.5 29.5L29.5 10.5"
        stroke="#ffffff"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M10.5 10.5L29.5 29.5"
        stroke="#86efac"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      {/* Bamboo node accents */}
      <circle cx="20" cy="20" r="2.6" fill="#14532d" stroke="#ffffff" strokeWidth="1.6" />
    </svg>
  );
}
