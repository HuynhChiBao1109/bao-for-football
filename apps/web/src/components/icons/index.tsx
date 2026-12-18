import type { ReactNode, SVGProps } from 'react';

/**
 * RedLock icon set. 24px grid, 1.75 stroke, round caps, currentColor.
 * Decorative by default (aria-hidden); give the parent control an aria-label.
 */
type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'> & { size?: number | string };

function Icon({ size = 24, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  );
}

/** Referee card with a keyhole: the RedLock mark as an icon. */
export function RedCardIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="6.5" y="3" width="11" height="17" rx="1.6" transform="rotate(-8 12 11.5)" fill="currentColor" stroke="none" />
      <circle cx="11.7" cy="9.8" r="1.7" fill="#000" stroke="none" />
      <path d="M10.9 10.9 10.4 15h2.6l-.5-4.1z" fill="#000" stroke="none" />
    </Icon>
  );
}

export function GiftIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="3.5" y="8" width="17" height="4" rx="1" />
      <path d="M5 12v7.5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V12M12 8v12.5" />
      <path d="M12 8c-1.5-3.5-5.5-4.2-5.5-1.6C6.5 8 9.5 8 12 8Zm0 0c1.5-3.5 5.5-4.2 5.5-1.6C17.5 8 14.5 8 12 8Z" />
    </Icon>
  );
}

/** Tactics board with four player dots. */
export function FormationIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="3.5" y="3.5" width="17" height="17" rx="2" />
      <path d="M3.5 12h17" opacity=".45" />
      <circle cx="12" cy="7.5" r="1.4" fill="currentColor" />
      <circle cx="7.5" cy="12" r="1.4" fill="currentColor" />
      <circle cx="16.5" cy="12" r="1.4" fill="currentColor" />
      <circle cx="12" cy="16.5" r="1.4" fill="currentColor" />
    </Icon>
  );
}

export function WhistleIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3 9.5h9.5l2.2-2.2H21v3.4h-4.2" />
      <path d="M12.5 9.5a5.2 5.2 0 1 1-5.2-.1" />
      <circle cx="8.2" cy="14.4" r="1.6" />
    </Icon>
  );
}

export function VersusIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m4 6 3 12 3-12" />
      <path d="M19.5 7.5c-.6-1-1.7-1.5-3-1.5-1.8 0-3 1-3 2.6 0 3.6 6.2 2 6.2 5.8 0 1.7-1.4 2.9-3.3 2.9-1.5 0-2.7-.6-3.3-1.7" />
    </Icon>
  );
}

/** Kit bag / locker shop. */
export function ShopIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 8.5h14l-1.2 11a1 1 0 0 1-1 .9H7.2a1 1 0 0 1-1-.9Z" />
      <path d="M8.5 8.5V7a3.5 3.5 0 0 1 7 0v1.5" />
    </Icon>
  );
}

/** Scouting: a four-point star. */
export function ScoutIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 3.5c.6 4.4 2.6 6.4 7 7-4.4.6-6.4 2.6-7 7-.6-4.4-2.6-6.4-7-7 4.4-.6 6.4-2.6 7-7Z" />
      <path d="M18.5 16.5c.2 1.4.8 2 2.2 2.2-1.4.2-2 .8-2.2 2.2-.2-1.4-.8-2-2.2-2.2 1.4-.2 2-.8 2.2-2.2Z" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function PowerIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 3.5v8" />
      <path d="M7 6.6a7.5 7.5 0 1 0 10 0" />
    </Icon>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M6 6l12 12M18 6 6 18" />
    </Icon>
  );
}

export function MoveIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 3v18M3 12h18" />
      <path d="m9 6 3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" />
    </Icon>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </Icon>
  );
}

export function LockIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="5" y="10.5" width="14" height="10" rx="1.8" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
      <path d="M12 14.5v2" />
    </Icon>
  );
}

export function TrophyIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M7.5 4h9v5a4.5 4.5 0 0 1-9 0Z" />
      <path d="M16.5 6h3v1.5a3 3 0 0 1-3 3M7.5 6h-3v1.5a3 3 0 0 0 3 3M12 13.5V17M8.5 20.5h7l-.8-3.5H9.3Z" />
    </Icon>
  );
}

export function CoinIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <ellipse cx="12" cy="7" rx="7" ry="3" />
      <path d="M5 7v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7M5 12v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5" />
    </Icon>
  );
}

export function BoltIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M13 3 5 13.5h6L10 21l8-10.5h-6Z" />
    </Icon>
  );
}

export function FlameIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 21c3.9 0 6.5-2.6 6.5-6.2 0-4.6-4.2-6.3-4.7-11.3C10.5 5.6 9 8.4 9.4 11c-1-.6-1.6-1.6-1.8-2.8C6.1 9.7 5.5 11.8 5.5 14.8 5.5 18.4 8.1 21 12 21Z" />
    </Icon>
  );
}

export function MoonIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z" />
    </Icon>
  );
}

export function PlayIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M8 5.5v13l10.5-6.5Z" fill="currentColor" />
    </Icon>
  );
}

export function StopIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="6.5" y="6.5" width="11" height="11" rx="1.5" fill="currentColor" />
    </Icon>
  );
}

export function ResetIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" />
      <path d="M4.5 4v4h4" />
    </Icon>
  );
}

export function ClipboardIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M9 4.5H6.5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-14a1 1 0 0 0-1-1H15" />
      <rect x="9" y="3" width="6" height="3" rx="1" />
      <path d="m8.5 11 2 2 2-2M8.5 13l4-4M14.5 15.5h1.5M8.5 17h3" />
    </Icon>
  );
}

export function ChevronRightIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m9.5 6 6 6-6 6" />
    </Icon>
  );
}

export function ChevronLeftIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m14.5 6-6 6 6 6" />
    </Icon>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 5.5v13M5.5 12h13" />
    </Icon>
  );
}

export function MinusIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5.5 12h13" />
    </Icon>
  );
}

export function UsersIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5" />
      <path d="M15.5 4.8a3.3 3.3 0 0 1 0 6.4M18 14.8c2 .6 3.2 2.3 3.5 5.2" />
    </Icon>
  );
}

export function RefreshIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M19.5 8A8 8 0 0 0 5 7.5M4.5 16A8 8 0 0 0 19 16.5" />
      <path d="M19.5 3.5V8H15M4.5 20.5V16H9" />
    </Icon>
  );
}

/** Open book: story mode (logic.md 1.8). */
export function BookIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 6.5C10.2 5 7.6 4.5 4 4.5v13c3.6 0 6.2.5 8 2 1.8-1.5 4.4-2 8-2v-13c-3.6 0-6.2.5-8 2Z" />
      <path d="M12 6.5v13" />
    </Icon>
  );
}

/** Globe: friendly tour by country (logic.md 1.7). */
export function GlobeIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5c2.3 2.4 3.4 5.2 3.4 8.5s-1.1 6.1-3.4 8.5c-2.3-2.4-3.4-5.2-3.4-8.5s1.1-6.1 3.4-8.5Z" />
    </Icon>
  );
}
