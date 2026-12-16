
import {
  useId,
  type ReactNode,
  type SVGProps
} from 'react';

const paths: Record<string, ReactNode> = {
  grid: <>
    <rect x="3" y="3" width="7" height="7" rx="1"/>
    <rect x="14" y="3" width="7" height="7" rx="1"/>
    <rect x="3" y="14" width="7" height="7" rx="1"/>
    <rect x="14" y="14" width="7" height="7" rx="1"/>
  </>,

  home: <>
    <path d="m3 10 9-7 9 7"/>
    <path d="M5 9v12h14V9M9 21v-7h6v7"/>
  </>,

  users: <>
    <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
    <circle cx="10" cy="7" r="4"/>
    <path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>
  </>,

  user: <>
    <circle cx="12" cy="8" r="4"/>
    <path d="M5 21a7 7 0 0 1 14 0"/>
  </>,

  calendar: <>
    <rect x="3" y="5" width="18" height="16" rx="2"/>
    <path d="M16 3v4M8 3v4M3 11h18"/>
  </>,

  trophy: <>
    <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/>
    <path d="M7 6H4v2a4 4 0 0 0 4 4M17 6h3v2a4 4 0 0 1-4 4"/>
  </>,

  wallet: <>
    <rect x="3" y="5" width="18" height="15" rx="2"/>
    <path d="M3 9h18M16 14h.01"/>
  </>,

  board: <>
    <rect x="3" y="3" width="18" height="18" rx="2"/>
    <circle cx="12" cy="12" r="2"/>
    <path d="M12 3v18M3 12h18"/>
  </>,

  play: <path d="m8 5 12 7-12 7z"/>,

  video: <>
    <rect x="3" y="5" width="14" height="14" rx="2"/>
    <path d="m17 10 4-3v10l-4-3z"/>
  </>,

  message: <>
    <path d="M21 11.5a8.5 8.5 0 0 1-12.7 7.4L3 20l1.1-4.1A8.5 8.5 0 1 1 21 11.5Z"/>
  </>,

  megaphone: <>
    <path d="m3 11 18-5v12L3 13z"/>
    <path d="M11 15v5M6 14l2 5"/>
  </>,

  package: <>
    <path d="m12 3 9 5-9 5-9-5zM3 8v9l9 5 9-5V8M12 13v9"/>
  </>,

  chart: <>
    <path d="M3 3v18h18"/>
    <path d="m7 14 4-4 3 3 6-7"/>
  </>,

  settings: <>
    <circle cx="12" cy="12" r="3"/>
    <path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.7Z"/>
  </>,

  logout: <>
    <path d="M10 17l5-5-5-5M15 12H3"/>
    <path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/>
  </>,

  search: <>
    <circle cx="11" cy="11" r="7"/>
    <path d="m20 20-4-4"/>
  </>,

  plus: <path d="M12 5v14M5 12h14"/>,

  close: <path d="m18 6-12 12M6 6l12 12"/>,

  edit: <path d="m16 4 4 4L8 20H4v-4z"/>,

  trash: <>
    <path d="M3 6h18M8 6V4h8v2M19 6l-1 15H6L5 6"/>
    <path d="M10 11v6M14 11v6"/>
  </>,

  download: <>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
    <path d="M7 10l5 5 5-5M12 15V3"/>
  </>,

  upload: <>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
    <path d="m7 9 5-5 5 5M12 4v12"/>
  </>,

  shield: <>
    <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/>
    <path d="m9 12 2 2 4-4"/>
  </>,

  menu: <path d="M4 6h16M4 12h16M4 18h16"/>,

  clock: <>
    <circle cx="12" cy="12" r="9"/>
    <path d="M12 7v5l3 2"/>
  </>,

  bell: <>
    <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/>
    <path d="M10 21h4"/>
  </>,

  check: <path d="m5 12 4 4L19 6"/>,

  alert: <>
    <path d="m12 3 10 18H2L12 3Z"/>
    <path d="M12 9v4M12 17h.01"/>
  </>,

  star: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>,

  filter: <>
    <path d="M4 7h16M7 12h10M10 17h4"/>
    <circle cx="8" cy="7" r="1.5"/>
    <circle cx="15" cy="12" r="1.5"/>
  </>,

  refresh: <>
    <path d="M20 7v5h-5M4 17v-5h5"/>
    <path d="M5.5 9a7 7 0 0 1 12-2L20 12M4 12l2.5 5a7 7 0 0 0 12-2"/>
  </>,

  eye: <>
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/>
    <circle cx="12" cy="12" r="3"/>
  </>,

  eyeOff: <>
    <path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8"/>
    <path d="M9.9 5.2A10 10 0 0 1 12 5c6.5 0 10 7 10 7a15 15 0 0 1-3 3.8M6.2 6.2C3.5 8 2 12 2 12s3.5 7 10 7c1.4 0 2.6-.3 3.7-.8"/>
  </>,

  football: <>
    <circle cx="12" cy="12" r="9"/>
    <path d="m12 7 4 3-1.5 5h-5L8 10l4-3ZM8 10l-4-2M16 10l4-2M9.5 15 7 19M14.5 15l2.5 4"/>
  </>,

  activity: <>
    <path d="M3 12h4l3-8 4 16 3-8h4"/>
  </>,

  award: <>
    <circle cx="12" cy="8" r="6"/>
    <path d="m8.2 13-1.2 8 5-3 5 3-1.2-8"/>
  </>,

  send: <>
    <path d="m22 2-7 20-4-9-9-4 20-7Z"/>
    <path d="M22 2 11 13"/>
  </>,

  file: <>
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
    <path d="M14 2v6h6M8 13h8M8 17h8"/>
  </>,

  pin: <>
    <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/>
    <circle cx="12" cy="10" r="2.5"/>
  </>,

  target: <>
    <circle cx="12" cy="12" r="9"/>
    <circle cx="12" cy="12" r="5"/>
    <circle cx="12" cy="12" r="1"/>
  </>,

  clipboard: <>
    <rect x="5" y="4" width="14" height="17" rx="2"/>
    <path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3"/>
  </>,

  dumbbell: <>
    <path d="M6 9v6M3 10v4M18 9v6M21 10v4M6 12h12"/>
  </>,

  arrowRight: <path d="M5 12h14m-6-6 6 6-6 6"/>,

  arrowLeft: <path d="M19 12H5m6 6-6-6 6-6"/>,

  chevronDown: <path d="m6 9 6 6 6-6"/>,

  external: <>
    <path d="M14 3h7v7M10 14 21 3"/>
    <path d="M19 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h6"/>
  </>,

  lock: <>
    <rect x="4" y="10" width="16" height="11" rx="2"/>
    <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>
  </>,

  sparkles: <>
    <path d="m12 3 1.5 6.5L20 12l-6.5 1.5L12 20l-1.5-6.5L4 12l6.5-2.5L12 3Z"/>
    <path d="m19 14 1 3 3 1-3 1-1 3-1-3-3-1 3-1 1-3Z"/>
  </>,

  heart: <path d="M20.8 8.8c0 4.5-8.8 10-8.8 10S3.2 13.3 3.2 8.8a4.8 4.8 0 0 1 8.8-2.6 4.8 4.8 0 0 1 8.8 2.6Z"/>,

  messageCircle: <>
    <circle cx="12" cy="12" r="9"/>
    <path d="M8 12h.01M12 12h.01M16 12h.01"/>
  </>
};

type IconProps = Omit<SVGProps<SVGSVGElement>, 'name'> & {
  name: string;
  size?: number;
  color?: string;
  strokeWidth?: number;
  title?: string;
};

export default function Icon({
  name,
  size = 18,
  color = 'currentColor',
  strokeWidth = 1.7,
  title,
  className = '',
  ...props
}: IconProps) {
  const titleId = useId();
  const content = paths[name];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`xvr-icon ${className}`}
      aria-hidden={title ? undefined : true}
      aria-labelledby={title ? titleId : undefined}
      role={title ? 'img' : undefined}
      focusable="false"
      {...props}
    >
      {title && <title id={titleId}>{title}</title>}
      {content ?? paths.grid}
    </svg>
  );
}
