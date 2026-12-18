import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

export function FlaconIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" aria-hidden="true" {...props}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9 3h6v3H9V3Zm1 3h4v2.5c2.5.8 4 3 4 5.8V19a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-4.7c0-2.8 1.5-5 4-5.8V6Z"
      />
    </svg>
  );
}

export function CatalogGridIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true" {...props}>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </svg>
  );
}

export function BookGuideIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true" {...props}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 6.25v13m0-13C10.83 5.48 9.25 5 7.5 5S4.17 5.48 3 6.25v13C4.17 18.48 5.75 18 7.5 18s3.33.48 4.5 1.25m0-13C13.17 5.48 14.75 5 16.5 5c1.75 0 3.33.48 4.5 1.25v13C19.83 18.48 18.25 18 16.5 18c-1.75 0-3.33.48-4.5 1.25"
      />
    </svg>
  );
}

export function CompareScaleIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true" {...props}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 8h15m0 0-3.5-3.5M19 8l-3.5 3.5" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M20 16H5m0 0 3.5-3.5M5 16l3.5 3.5" />
    </svg>
  );
}

export function UserIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true" {...props}>
      <circle cx="12" cy="8" r="4" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 20a7.5 7.5 0 0 1 15 0" />
    </svg>
  );
}

export function ShieldAdminIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true" {...props}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 3 4.5 6.2v5.6c0 4.6 3.2 8.7 7.5 9.8 4.3-1.1 7.5-5.2 7.5-9.8V6.2L12 3Z"
      />
      <path strokeLinecap="round" strokeLinejoin="round" d="m9.2 12.2 2 2 3.8-4" />
    </svg>
  );
}

export function HeartIcon({
  filled = false,
  ...props
}: IconProps & { readonly filled?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.75"
      aria-hidden="true"
      {...props}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 20.5s-7.5-4.7-9.3-9C1.5 8.6 3.2 5.2 6.4 4.5c2-.4 4 .5 5.6 2.3 1.6-1.8 3.6-2.7 5.6-2.3 3.2.7 4.9 4.1 3.7 7-1.8 4.3-9.3 9-9.3 9Z"
      />
    </svg>
  );
}

export function ThumbUpIcon({
  filled = false,
  ...props
}: IconProps & { readonly filled?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.75"
      aria-hidden="true"
      {...props}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M7 10.5v9.5H4.2A1.2 1.2 0 0 1 3 18.8v-7.1a1.2 1.2 0 0 1 1.2-1.2H7Zm0 0 3.7-6.4a1.6 1.6 0 0 1 2.9.8V9h5a2 2 0 0 1 1.96 2.4l-1.3 6.5A2 2 0 0 1 17.3 19.5H7"
      />
    </svg>
  );
}

export function ThumbDownIcon({
  filled = false,
  ...props
}: IconProps & { readonly filled?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.75"
      aria-hidden="true"
      {...props}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M7 13.5V4H4.2A1.2 1.2 0 0 0 3 5.2v7.1a1.2 1.2 0 0 0 1.2 1.2H7Zm0 0 3.7 6.4a1.6 1.6 0 0 0 2.9-.8V15h5a2 2 0 0 0 1.96-2.4l-1.3-6.5A2 2 0 0 0 17.3 4.5H7"
      />
    </svg>
  );
}

export function DoubleThumbUpIcon({
  filled = false,
  ...props
}: IconProps & { readonly filled?: boolean }) {
  return (
    <svg
      viewBox="0 0 26 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.7"
      aria-hidden="true"
      {...props}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M5.5 11v8.5H3.3a1 1 0 0 1-1-1v-6.5a1 1 0 0 1 1-1h2.2Zm0 0L8.7 5.5a1.4 1.4 0 0 1 2.5.7V9.8h4.2a1.7 1.7 0 0 1 1.65 2.05l-1 5.15a1.7 1.7 0 0 1-1.66 1.35H5.5"
      />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15.2 6.5 17 3.4a1.3 1.3 0 0 1 2.35.65v3.2h3.15a1.6 1.6 0 0 1 1.56 1.92l-.9 4.53a1.6 1.6 0 0 1-1.56 1.28H18.4"
      />
    </svg>
  );
}

export function QuizCompassIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true" {...props}>
      <circle cx="12" cy="12" r="9" />
      <path strokeLinecap="round" strokeLinejoin="round" d="m15.5 8.5-2.2 4.8-4.8 2.2 2.2-4.8 4.8-2.2Z" />
    </svg>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" {...props}>
      <circle cx="11" cy="11" r="7.5" />
      <path strokeLinecap="round" d="m20.5 20.5-4.1-4.1" />
    </svg>
  );
}

export function SlidersIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true" {...props}>
      <path strokeLinecap="round" d="M4 6h16M4 12h16M4 18h16" />
      <circle cx="9" cy="6" r="2" fill="currentColor" />
      <circle cx="15" cy="12" r="2" fill="currentColor" />
      <circle cx="11" cy="18" r="2" fill="currentColor" />
    </svg>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true" {...props}>
      <path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" {...props}>
      <path strokeLinecap="round" d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true" {...props}>
      <path strokeLinecap="round" strokeLinejoin="round" d="m5 13 4 4L19 7" />
    </svg>
  );
}

export function ExternalLinkIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" {...props}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M14 5h5v5M10 14 19 5M19 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h4" />
    </svg>
  );
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" {...props}>
      <path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
    </svg>
  );
}

export function NoteLeafIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true" {...props}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M5 19c1.5-7 7-12 14-14-1 7-6 12.5-14 14Zm0 0 7-7"
      />
    </svg>
  );
}

export function SeasonIcon({ kind, className }: { kind: 'primavera' | 'verao' | 'outono' | 'inverno' | 'dia' | 'noite'; className?: string }) {
  switch (kind) {
    case 'primavera':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true" className={className}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 19c2-7 8-12 14-14-1 7-6 13-14 14Zm0 0 6-6" />
        </svg>
      );
    case 'verao':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true" className={className}>
          <circle cx="12" cy="12" r="4" />
          <path strokeLinecap="round" d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" />
        </svg>
      );
    case 'outono':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true" className={className}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 3c4 3 6 7 4 11-1.5 3-6.5 3-8 0-2-4 0-8 4-11Zm0 0v17" />
        </svg>
      );
    case 'inverno':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true" className={className}>
          <path strokeLinecap="round" d="M12 3v18M4.5 7.5l15 9M19.5 7.5l-15 9" />
        </svg>
      );
    case 'dia':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true" className={className}>
          <path strokeLinecap="round" d="M4 17h16M7 17a5 5 0 0 1 10 0M12 6v2M6.5 9.5 8 11M17.5 9.5 16 11" />
        </svg>
      );
    case 'noite':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true" className={className}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z" />
        </svg>
      );
  }
}

export function ShoppingBagIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true" {...props}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M6.5 8.5h11l-1 11.5a1.5 1.5 0 0 1-1.5 1.4H9A1.5 1.5 0 0 1 7.5 20l-1-11.5Z"
      />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9 8.5V6.8a3 3 0 0 1 6 0v1.7"
      />
    </svg>
  );
}

export function CameraIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true" {...props}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4.5 8.5A2.5 2.5 0 0 1 7 6h1.6l1.2-1.8A1.5 1.5 0 0 1 11.05 3.5h1.9a1.5 1.5 0 0 1 1.25.7L15.4 6H17a2.5 2.5 0 0 1 2.5 2.5v8.5A2.5 2.5 0 0 1 17 19.5H7A2.5 2.5 0 0 1 4.5 17V8.5Z"
      />
      <circle cx="12" cy="12.5" r="3.25" />
    </svg>
  );
}
