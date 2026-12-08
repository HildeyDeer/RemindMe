import type { ReactNode, SVGProps } from "react";

type IconProps = Omit<SVGProps<SVGSVGElement>, "children"> & {
  size?: number;
};

interface BaseProps extends IconProps {
  children: ReactNode;
}

function Icon({ size = 18, children, ...props }: BaseProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

export function WaterIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 2.8c3.2 3.6 5.8 6.9 5.8 10.2a5.8 5.8 0 0 1-11.6 0C6.2 9.7 8.8 6.4 12 2.8Z" />
      <path d="M9.4 13.3a2.6 2.6 0 0 0 2.6 2.6" />
    </Icon>
  );
}

export function StretchIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="4.6" r="2" />
      <path d="M12 7.2v5.2" />
      <path d="m6.1 7.1 5.9 2.5 5.9-2.5" />
      <path d="m9 20.5 3-8.1 3 8.1" />
    </Icon>
  );
}

export function EyeIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M2.8 12s3.4-5.8 9.2-5.8 9.2 5.8 9.2 5.8-3.4 5.8-9.2 5.8S2.8 12 2.8 12Z" />
      <circle cx="12" cy="12" r="2.5" />
    </Icon>
  );
}

export function PauseIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M9 5v14M15 5v14" />
    </Icon>
  );
}

export function PlayIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m8 5 11 7-11 7V5Z" />
    </Icon>
  );
}

export function ResetIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4.5 12a7.5 7.5 0 1 0 2.3-5.4" />
      <path d="M4.5 4.5v5h5" />
    </Icon>
  );
}

export function ClockIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </Icon>
  );
}

export function SettingsIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 7h8M16 7h4M4 17h4M12 17h8" />
      <circle cx="14" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
    </Icon>
  );
}

export function MinimizeIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 12h14" />
    </Icon>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m6 6 12 12M18 6 6 18" />
    </Icon>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m5 12.5 4.2 4.2L19 7" />
    </Icon>
  );
}

export function VolumeIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 10v4h3.2L12 18V6L7.2 10H4Z" />
      <path d="M15.5 9.2a4 4 0 0 1 0 5.6M18 6.8a7.2 7.2 0 0 1 0 10.4" />
    </Icon>
  );
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m6 9.5 6 6 6-6" />
    </Icon>
  );
}

export function StatsIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 20V10" />
      <path d="M10 20V4" />
      <path d="M16 20v-7" />
      <path d="M22 20H2" />
    </Icon>
  );
}

export function InfoIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 10.5V16" />
      <path d="M12 7.7h.01" />
    </Icon>
  );
}

export function DownloadIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 4v10" />
      <path d="m8 10 4 4 4-4" />
      <path d="M5 18.5h14" />
    </Icon>
  );
}

export function BottleIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M9 3h6v3l1.2 2.2a4 4 0 0 1 .5 1.9V19a2 2 0 0 1-2 2H9.3a2 2 0 0 1-2-2V10.1a4 4 0 0 1 .5-1.9L9 6V3Z" />
      <path d="M8 12h8M7.3 16h9.4" />
    </Icon>
  );
}
