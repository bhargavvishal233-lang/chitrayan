import React from 'react';

interface IconProps {
  className?: string;
  size?: number;
}

export const IconHome: React.FC<IconProps> = ({ className, size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
    <path
      d="M4 13.5L14 5L24 13.5V23.5H17.5V16.5H10.5V23.5H4V13.5Z"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const IconCompass: React.FC<IconProps> = ({ className, size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
    <circle cx="14" cy="14" r="9.5" stroke="currentColor" strokeWidth="1.85" />
    <path
      d="M17.8 10.2L15.6 15.6L10.2 17.8L12.4 12.4L17.8 10.2Z"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
    <circle cx="14" cy="14" r="1.1" fill="currentColor" />
  </svg>
);

export const IconHeart: React.FC<IconProps & { filled?: boolean }> = ({
  className,
  size = 22,
  filled = false,
}) => (
  <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
    <path
      d="M14 23.2C14 23.2 4.8 17.2 4.8 10.4C4.8 7.3 7.2 5 10.1 5C12 5 13.3 6 14 7.4C14.7 6 16 5 17.9 5C20.8 5 23.2 7.3 23.2 10.4C23.2 17.2 14 23.2 14 23.2Z"
      fill={filled ? '#D58728' : 'none'}
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const IconBookmark: React.FC<IconProps & { filled?: boolean }> = ({
  className,
  size = 22,
  filled = false,
}) => (
  <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
    <path
      d="M7.5 4.8H20.5V23.4L14 18.2L7.5 23.4V4.8Z"
      fill={filled ? '#D58728' : 'none'}
      stroke="currentColor"
      strokeWidth="1.95"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const IconBookshelf: React.FC<IconProps> = ({ className, size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
    <path d="M4.5 6.5H23.5M5.5 21.5H22.5M6.5 6.5V23M21.5 6.5V23" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <rect x="8.5" y="9" width="3.5" height="10" rx="0.6" stroke="currentColor" strokeWidth="1.5" />
    <rect x="12.5" y="9.8" width="3.5" height="9.2" rx="0.6" stroke="currentColor" strokeWidth="1.5" />
    <path d="M16.8 9.2L19.8 9.8L18.8 19L15.8 18.5Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
  </svg>
);

export const IconSearch: React.FC<IconProps> = ({ className, size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 26 26" fill="none" className={className} aria-hidden="true">
    <circle cx="11.2" cy="11.2" r="6.8" stroke="currentColor" strokeWidth="1.95" />
    <path d="M16.2 16.2L21.5 21.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
  </svg>
);

export const IconClose: React.FC<IconProps> = ({ className, size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M6 6L18 18M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export const IconArrowLeft: React.FC<IconProps> = ({ className, size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M19 12H5.5M11 6.5L5.2 12L11 17.5" stroke="currentColor" strokeWidth="1.95" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const IconArrowRight: React.FC<IconProps> = ({ className, size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M5 12H18.5M13 6.5L18.8 12L13 17.5" stroke="currentColor" strokeWidth="1.95" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const IconDownload: React.FC<IconProps> = ({ className, size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M12 4.5V15.5M7.5 11.2L12 15.8L16.5 11.2M5 19.5H19" stroke="currentColor" strokeWidth="1.95" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const IconLock: React.FC<IconProps> = ({ className, size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="5" y="10.5" width="14" height="10" rx="2" stroke="currentColor" strokeWidth="1.8" />
    <path d="M8.5 10.5V7.5C8.5 5.4 10 4 12 4C14 4 15.5 5.4 15.5 7.5V10.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    <circle cx="12" cy="15.2" r="1.2" fill="currentColor" />
  </svg>
);

export const IconCheckCircle: React.FC<IconProps> = ({ className, size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
    <path d="M8.2 12.2L10.9 14.9L16 9.5" stroke="currentColor" strokeWidth="1.95" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const IconFullscreen: React.FC<IconProps & { active?: boolean }> = ({
  className,
  size = 20,
  active = false,
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    {active ? (
      <path
        d="M9 4.5V9H4.5M15 4.5V9H19.5M9 19.5V15H4.5M15 19.5V15H19.5"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ) : (
      <path
        d="M4.5 9V4.5H9M19.5 9V4.5H15M4.5 15V19.5H9M19.5 15V19.5H15"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    )}
  </svg>
);

export const IconMenu: React.FC<IconProps> = ({ className, size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M4 7H20M4 12H20M4 17H20" stroke="currentColor" strokeWidth="1.95" strokeLinecap="round" />
  </svg>
);

export const IconChapters: React.FC<IconProps> = ({ className, size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="5.5" cy="7" r="1.3" fill="currentColor" />
    <circle cx="5.5" cy="12" r="1.3" fill="currentColor" />
    <circle cx="5.5" cy="17" r="1.3" fill="currentColor" />
    <path d="M9.5 7H20M9.5 12H20M9.5 17H17.5" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" />
  </svg>
);

export const IconBookSmall: React.FC<IconProps> = ({ className, size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 26 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M13 6.5C10.5 4.8 6.5 4.6 3 5.8V19.5C6.5 18.2 10.5 18.4 13 20.2M13 6.5C15.5 4.8 19.5 4.6 23 5.8V19.5C19.5 18.2 15.5 18.4 13 20.2M13 6.5V20.2"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const IconCopy: React.FC<IconProps> = ({ className, size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="9" y="9" width="11" height="11" rx="2" stroke="currentColor" strokeWidth="1.75" />
    <path d="M6 15H5C3.9 15 3 14.1 3 13V5C3 3.9 3.9 3 5 3H13C14.1 3 15 3.9 15 5V6" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
  </svg>
);

export const IconGoogle: React.FC<IconProps> = ({ className, size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.96H1.28v3.1A12 12 0 0 0 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.57.38-2.29V6.61H1.28A12 12 0 0 0 0 12c0 1.93.46 3.76 1.28 5.39l4-3.1Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1c.95-2.85 3.6-4.96 6.72-4.96Z"
    />
  </svg>
);

export const SaffronSwash: React.FC<{ className?: string; variant?: 'wide' | 'short' | 'underline' }> = ({
  className = '',
  variant = 'wide',
}) => {
  if (variant === 'underline') {
    return (
      <svg
        viewBox="0 0 120 14"
        fill="none"
        className={className}
        aria-hidden="true"
        style={{ pointerEvents: 'none' }}
      >
        <path
          d="M4 9.5C32 5.2 74 4.2 116 6.8"
          stroke="#D58728"
          strokeWidth="3.6"
          strokeLinecap="round"
        />
        <path
          d="M12 11.4C45 8.2 82 7.8 108 9.2"
          stroke="#E8A948"
          strokeWidth="1.5"
          strokeLinecap="round"
          opacity="0.7"
        />
      </svg>
    );
  }
  if (variant === 'short') {
    return (
      <svg
        viewBox="0 0 180 22"
        fill="none"
        className={className}
        aria-hidden="true"
        style={{ pointerEvents: 'none' }}
      >
        <path
          d="M8 15.5C45 6.8 92 4.6 124 8.2C136 9.5 110 13.8 104 14.6C125 11.8 152 10.6 172 13.8"
          stroke="#D58728"
          strokeWidth="4.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 360 32"
      fill="none"
      className={className}
      aria-hidden="true"
      style={{ pointerEvents: 'none' }}
    >
      <path
        d="M8 23.5C78 9.5 168 4.8 228 9.4C244 10.6 184 18.8 178 20.5C220 14.2 288 12.2 352 19.6"
        stroke="#D58728"
        strokeWidth="5.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M28 26.2C96 14.5 170 11.2 212 14.2"
        stroke="#E9AE52"
        strokeWidth="2.1"
        strokeLinecap="round"
        opacity="0.65"
      />
    </svg>
  );
};

export const BotanicalCorner: React.FC<{
  className?: string;
  flipX?: boolean;
  flipY?: boolean;
}> = ({ className = '', flipX = false, flipY = false }) => {
  const transform = `${flipX ? 'scaleX(-1)' : ''} ${flipY ? 'scaleY(-1)' : ''}`.trim();
  return (
    <svg
      viewBox="0 0 110 90"
      fill="none"
      className={className}
      aria-hidden="true"
      style={{
        pointerEvents: 'none',
        transform: transform || undefined,
      }}
    >
      <path
        d="M4 6C24 22 46 39 74 49M28 24C22 36 16 44 10 49M40 31C50 24 61 19 71 17M54 40C52 52 46 62 39 69"
        stroke="#69503C"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      <path
        d="M25 25C16 26 9 32 10 42C18 42 25 35 25 25ZM42 30C47 21 57 14 68 17C63 26 53 32 42 30ZM55 41C61 48 61 60 51 67C46 58 47 48 55 41ZM73 48C82 43 93 44 99 51C91 57 81 55 73 48Z"
        fill="#D8BC8E"
        fillOpacity="0.45"
        stroke="#69503C"
        strokeWidth="1.15"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const BrassHinge: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    width="26"
    height="38"
    viewBox="0 0 26 38"
    fill="none"
    className={className}
    aria-hidden="true"
    style={{ pointerEvents: 'none' }}
  >
    <rect x="2" y="3" width="9" height="32" rx="1.6" fill="#C49A52" stroke="#49240F" strokeWidth="1.3" />
    <rect x="15" y="3" width="9" height="32" rx="1.6" fill="#C49A52" stroke="#49240F" strokeWidth="1.3" />
    <rect x="10.2" y="1" width="5.6" height="36" rx="2.4" fill="#9E7332" stroke="#49240F" strokeWidth="1.3" />
    <circle cx="6.5" cy="9" r="1.4" fill="#49240F" />
    <circle cx="6.5" cy="29" r="1.4" fill="#49240F" />
    <circle cx="19.5" cy="9" r="1.4" fill="#49240F" />
    <circle cx="19.5" cy="29" r="1.4" fill="#49240F" />
  </svg>
);

export const LotusDivider: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div
    className={`lotus-divider ${className}`}
    aria-hidden="true"
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '12px',
      pointerEvents: 'none',
    }}
  >
    <span style={{ flex: 1, maxWidth: '120px', height: '1px', background: 'var(--color-line)' }} />
    <svg width="34" height="18" viewBox="0 0 34 18" fill="none">
      <path
        d="M17 2C14.8 6.8 14.8 10.6 17 14C19.2 10.6 19.2 6.8 17 2ZM17 14C12.2 13.5 9.2 10.4 8 6.2C11.8 6.8 14.8 9.2 17 14ZM17 14C21.8 13.5 24.8 10.4 26 6.2C22.2 6.8 19.2 9.2 17 14Z"
        fill="#E5A94C"
        fillOpacity="0.45"
        stroke="#B57220"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
    </svg>
    <span style={{ flex: 1, maxWidth: '120px', height: '1px', background: 'var(--color-line)' }} />
  </div>
);
