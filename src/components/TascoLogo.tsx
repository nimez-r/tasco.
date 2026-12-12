import React from 'react';

interface TascoLogoProps {
  dark?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export function TascoLogo({ dark = false, size = 'md' }: TascoLogoProps) {
  const iconSize = size === 'sm' ? 22 : size === 'lg' ? 32 : 26;
  const textClass =
    size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-xl';
  const wordColor = dark ? 'text-white' : 'text-[#0A0A0A] dark:text-[#F5F5F7]';

  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 select-none">
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        {/* Top horizontal bar */}
        <rect x="6" y="12" width="88" height="20" fill="#A3E600" />
        {/* Inner vertical stem and right-angle arm */}
        <path d="M30 40H94V60H50V90H30V40Z" fill="#A3E600" />
        {/* Signature bottom-right dot */}
        <circle cx="82" cy="78" r="12" fill="#A3E600" />
      </svg>
      <span className={`font-display font-extrabold tracking-tight leading-none ${textClass} ${wordColor}`}>
        tasco.
      </span>
    </span>
  );
}
