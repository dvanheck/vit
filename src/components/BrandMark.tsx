import React from 'react';

interface BrandMarkProps {
  className?: string;
}

/**
 * Shared Kachow brand lockup featuring the double-stack terminal prompt mark
 * (two stacked task rows represented as >_ prompts) paired with the monospace wordmark.
 */
export function BrandMark({ className = '' }: BrandMarkProps) {
  return (
    <div className={`flex items-center gap-2.5 select-none ${className}`}>
      <svg
        aria-hidden="true"
        viewBox="0 0 64 64"
        className="h-6 w-6 shrink-0"
      >
        <rect
          x="2"
          y="2"
          width="60"
          height="60"
          rx="14"
          fill="#0E1116"
          stroke="#2A3242"
          strokeWidth="2.5"
        />
        <rect
          x="10"
          y="13"
          width="44"
          height="16"
          rx="4.5"
          fill="#151A23"
          stroke="#262E3D"
          strokeWidth="1.2"
        />
        <path
          d="M16.5 17.5 L21.5 21 L16.5 24.5"
          fill="none"
          stroke="#E5A93C"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="24" y="23.2" width="6.5" height="2.4" rx="1.1" fill="#E5A93C" />
        <rect x="34.5" y="19.7" width="14.5" height="2.6" rx="1.3" fill="#E6EAF0" />

        <rect
          x="10"
          y="35"
          width="44"
          height="16"
          rx="4.5"
          fill="#12161E"
          stroke="#222936"
          strokeWidth="1.2"
        />
        <path
          d="M16.5 39.5 L21.5 43 L16.5 46.5"
          fill="none"
          stroke="#E5A93C"
          strokeOpacity="0.88"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect
          x="24"
          y="45.2"
          width="6.5"
          height="2.4"
          rx="1.1"
          fill="#E5A93C"
          fillOpacity="0.88"
        />
        <rect x="34.5" y="41.7" width="11" height="2.6" rx="1.3" fill="#8A94A6" />
      </svg>
      <span
        data-testid="brand-wordmark"
        className="font-mono text-[15px] font-semibold tracking-tight text-[#F4F6F9] whitespace-nowrap"
      >
        Kachow
      </span>
    </div>
  );
}
