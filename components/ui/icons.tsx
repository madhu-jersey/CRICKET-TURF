/** Small inline icon set (stroke icons, inherit currentColor). Decorative unless a label is given. */
type P = React.SVGProps<SVGSVGElement> & { label?: string };

function Svg({ label, children, ...p }: P & { children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden={label ? undefined : true} role={label ? "img" : undefined} aria-label={label} {...p}>
      {children}
    </svg>
  );
}

export const CricketIcon = (p: P) => (
  <Svg {...p}>
    <g transform="rotate(40 12 12)">
      <rect x="9.3" y="1.5" width="5.4" height="13.5" rx="2" />
      <path d="M12 15v7" strokeWidth={2.4} />
    </g>
    <circle cx="5" cy="6" r="2.4" />
  </Svg>
);
export const PaddleIcon = (p: P) => (
  <Svg {...p}>
    <ellipse cx="10" cy="9" rx="5.8" ry="7" transform="rotate(-38 10 9)" />
    <path d="M14.2 14.6l5.3 6" strokeWidth={2.4} />
    <circle cx="19.5" cy="4.8" r="1.9" />
  </Svg>
);
export const SunriseIcon = (p: P) => (
  <Svg {...p}>
    <path d="M17 18a5 5 0 00-10 0M12 2v7M4.2 10.2l1.4 1.4M1 18h2M21 18h2M18.4 11.6l1.4-1.4M23 22H1M8 6l4-4 4 4" />
  </Svg>
);
export const SunIcon = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="4.5" />
    <path d="M12 1.5v2M12 20.5v2M4.6 4.6L6 6M18 18l1.4 1.4M1.5 12h2M20.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4" />
  </Svg>
);
export const SunsetIcon = (p: P) => (
  <Svg {...p}>
    <path d="M17 18a5 5 0 00-10 0M12 9V2M4.2 10.2l1.4 1.4M1 18h2M21 18h2M18.4 11.6l1.4-1.4M23 22H1M16 5l-4 4-4-4" />
  </Svg>
);
export const MoonIcon = (p: P) => (
  <Svg {...p}>
    <path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z" />
  </Svg>
);
export const CalendarIcon = (p: P) => (
  <Svg {...p}>
    <rect x="3" y="4.5" width="18" height="17" rx="2.5" />
    <path d="M16 2.5v4M8 2.5v4M3 10h18" />
  </Svg>
);
export const ClockIcon = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9.5" />
    <path d="M12 6.5V12l3.5 2" />
  </Svg>
);
export const UserIcon = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21a8 8 0 0116 0" />
  </Svg>
);
export const PhoneIcon = (p: P) => (
  <Svg {...p}>
    <rect x="6" y="2" width="12" height="20" rx="2.5" />
    <path d="M11 18h2" />
  </Svg>
);
export const CheckIcon = (p: P) => (
  <Svg {...p}>
    <path d="M4.5 12.5l5 5 10-11" />
  </Svg>
);
export const XIcon = (p: P) => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
);
export const ShieldIcon = (p: P) => (
  <Svg {...p}>
    <path d="M12 2.5l8 3v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10v-6z" />
    <path d="M8.5 12l2.5 2.5 4.5-5" />
  </Svg>
);
export const CourtIcon = (p: P) => (
  <Svg {...p}>
    <rect x="3" y="4" width="18" height="16" rx="1.5" />
    <path d="M12 4v16M3 12h18" />
  </Svg>
);
export const ArrowDownIcon = (p: P) => (
  <Svg {...p}>
    <path d="M12 5v14M6 13l6 6 6-6" />
  </Svg>
);
export const GiftIcon = (p: P) => (
  <Svg {...p}>
    <rect x="3" y="8" width="18" height="5" rx="1" />
    <path d="M5 13v8h14v-8M12 8v13M12 8S10.5 3 8 3.5 7.5 8 12 8zm0 0s1.5-5 4-4.5S16.5 8 12 8z" />
  </Svg>
);
export const ArrowLeftIcon = (p: P) => (
  <Svg {...p}><path d="M19 12H5M11 5l-7 7 7 7" /></Svg>
);
export const ArrowRightIcon = (p: P) => (
  <Svg {...p}><path d="M5 12h14M13 5l7 7-7 7" /></Svg>
);
export const ChevronDownIcon = (p: P) => (
  <Svg {...p}><path d="M6 9l6 6 6-6" /></Svg>
);
export const TicketIcon = (p: P) => (
  <Svg {...p}><path d="M3 8a2 2 0 012-2h14a2 2 0 012 2v2a2 2 0 000 4v2a2 2 0 01-2 2H5a2 2 0 01-2-2v-2a2 2 0 000-4zM14 6v12" /></Svg>
);
export const ChatIcon = (p: P) => (
  <Svg {...p}><path d="M21 11.5a8.5 8.5 0 01-12.6 7.4L3 20.5l1.6-5.2A8.5 8.5 0 1121 11.5z" /><path d="M8.5 11.5h.01M12.5 11.5h.01M16.5 11.5h.01" strokeWidth={2.4} /></Svg>
);
export const CallIcon = (p: P) => (
  <Svg {...p}><path d="M5 3.5h4l1.8 4.7-2.3 1.6a12 12 0 005.7 5.7l1.6-2.3 4.7 1.8v4a2 2 0 01-2.2 2A17.5 17.5 0 013 5.7a2 2 0 012-2.2z" /></Svg>
);
export const MapIcon = (p: P) => (
  <Svg {...p}><path d="M12 21.5s-7-6.2-7-11.5a7 7 0 1114 0c0 5.3-7 11.5-7 11.500z" /><circle cx="12" cy="10" r="2.5" /></Svg>
);
export const BoltIcon = (p: P) => (
  <Svg {...p}><path d="M13 2L4.5 13.500H11L10 22l9-12h-6.500z" /></Svg>
);
export const ShareIcon = (p: P) => (
  <Svg {...p}><circle cx="18" cy="5" r="2.8" /><circle cx="6" cy="12" r="2.8" /><circle cx="18" cy="19" r="2.8" /><path d="M8.5 10.600l7-4.100M8.5 13.400l7 4.1" /></Svg>
);
export const LockIcon = (p: P) => (
  <Svg {...p}><rect x="4.5" y="10.5" width="15" height="11" rx="2.5" /><path d="M8 10.500V7a4 4 0 018 0v3.5" /></Svg>
);
export const AlertIcon = (p: P) => (
  <Svg {...p}><path d="M12 3.500L2.5 20h19zM12 10v4.500M12 17.300v.01" /></Svg>
);
export const CalendarXIcon = (p: P) => (
  <Svg {...p}><rect x="3" y="4.5" width="18" height="17" rx="2.5" /><path d="M16 2.500v4M8 2.500v4M3 10h18M9.5 13.500l5 5M14.5 13.500l-5 5" /></Svg>
);
export const PlusIcon = (p: P) => (
  <Svg {...p}><path d="M12 5v14M5 12h14" /></Svg>
);
export const BulbIcon = (p: P) => (
  <Svg {...p}><path d="M9 18h6M10 21.500h4M12 2.500a6.5 6.5 0 00-4 11.600c.7.6 1 1.2 1 2V16h6v.100c0-.8.3-1.4 1-2A6.5 6.5 0 0012 2.500z" /></Svg>
);
export const ParkingIcon = (p: P) => (
  <Svg {...p}><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M9.5 17V7.500H13a3 3 0 010 6H9.5" /></Svg>
);
export const DropIcon = (p: P) => (
  <Svg {...p}><path d="M12 2.500s7 7 7 12a7 7 0 11-14 0c0-5 7-12 7-12z" /></Svg>
);
export const WashIcon = (p: P) => (
  <Svg {...p}><circle cx="7.5" cy="4.5" r="2" /><circle cx="16.5" cy="4.5" r="2" /><path d="M5 9h5v6H9v6.500H6V15H5zM16.5 9l3 7h-1.500v5.500h-3V16h-1.500z" /></Svg>
);
export const SeatIcon = (p: P) => (
  <Svg {...p}><path d="M6 12V5a2 2 0 012-2h8a2 2 0 012 2v7M4 12h16v5H4zM6 17v4M18 17v4" /></Svg>
);
export const CardIcon = (p: P) => (
  <Svg {...p}><rect x="2.5" y="5" width="19" height="14" rx="2.5" /><path d="M2.5 10h19M6.5 15h3" /></Svg>
);
