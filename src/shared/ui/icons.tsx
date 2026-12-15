/** Line icons drawn for Mercato (24 × 24, stroke in the current colour), in place of emojis. */

export interface IconProps {
  className?: string;
  title?: string;
}

function Svg({ className = "h-[1em] w-[1em]", title, children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {children}
    </svg>
  );
}

export const IconTv = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="6" width="18" height="12" rx="2" />
    <path d="M8 3l4 3 4-3M9 21h6" />
  </Svg>
);

export const IconRelegation = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 4v13M6 11l6 6 6-6M5 21h14" />
  </Svg>
);

export const IconGlobe = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18" />
  </Svg>
);

export const IconRedCard = (p: IconProps) => (
  <Svg {...p}>
    <rect
      x="7"
      y="3"
      width="11"
      height="16"
      rx="1.5"
      transform="rotate(12 12 11)"
      fill="#d7263d"
      stroke="#d7263d"
    />
  </Svg>
);

export const IconStadium = (p: IconProps) => (
  <Svg {...p}>
    <ellipse cx="12" cy="9" rx="9" ry="3.2" />
    <path d="M3 9v6c0 1.8 4 3.2 9 3.2s9-1.4 9-3.2V9M7 4v2M17 4v2" />
  </Svg>
);

export const IconBoot = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 5h5l1 6c3 0 7 1.2 8.5 3.5.6 1 0 2.5-1.5 2.5H5z" />
    <path d="M7 20v-3M11 20v-3M15 20v-3" />
  </Svg>
);

export const IconTax = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M8.5 12h7" />
  </Svg>
);

export const IconDice = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3.5" y="3.5" width="17" height="17" rx="3.5" />
    <circle cx="8.5" cy="8.5" r="1" fill="currentColor" />
    <circle cx="15.5" cy="15.5" r="1" fill="currentColor" />
    <circle cx="12" cy="12" r="1" fill="currentColor" />
  </Svg>
);

export const IconBuild = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 21V10l8-6 8 6v11M9 21v-6h6v6" />
  </Svg>
);

export const IconTrade = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 8h13l-3-3M20 16H7l3 3" />
  </Svg>
);

export const IconLoan = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="6" width="18" height="12" rx="2" />
    <circle cx="12" cy="12" r="2.5" />
    <path d="M6.5 9.5v5M17.5 9.5v5" />
  </Svg>
);

export const IconShares = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3a9 9 0 1 0 9 9h-9z" />
    <path d="M15 3.5A9 9 0 0 1 20.5 9H15z" />
  </Svg>
);

export const IconTrophy = (p: IconProps) => (
  <Svg {...p}>
    <path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5a3 3 0 0 0 3.5 4M16 6h3.5a3 3 0 0 1-3.5 4M12 13v4M8 21h8M9.5 17h5" />
  </Svg>
);

export const IconWhistle = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="9" cy="14" r="5" />
    <path d="M12.5 10.5L20 6M9 14h.01" />
  </Svg>
);

export const IconWarning = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 4l9 16H3zM12 10v4M12 17h.01" />
  </Svg>
);

export const IconTicket = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 8a2 2 0 0 0 0 4v4h18v-4a2 2 0 0 1 0-4V4H3zM14 4v12" />
  </Svg>
);

export const IconArrow = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </Svg>
);

export const IconTag = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 12V4h8l10 10-8 8z" />
    <circle cx="7.5" cy="8.5" r="1.2" />
  </Svg>
);

export const IconBurst = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 2l2 6 6-2-3.5 5.5L22 14l-6.5.5L17 21l-5-4-5 4 1.5-6.5L2 14l5.5-2.5L4 6l6 2z" />
  </Svg>
);

export const IconDot = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="2.5" fill="currentColor" />
  </Svg>
);
