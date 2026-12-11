import type { ReactNode } from "react";
function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}
export function BrandMark() {
  return (
    <svg
      width="24"
      height="28"
      viewBox="0 0 28 32"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M2 2H18L26 10V30H2V2Z"
        fill="#FCF9F3"
        stroke="#171412"
        strokeWidth="1.75"
      />
      <path d="M18 2V10H26" fill="#7E192E" stroke="#171412" strokeWidth="1.5" />
      <rect x="6" y="14.5" width="11" height="2" fill="#171412" />
      <rect x="6" y="19.5" width="15" height="4.5" fill="#11100F" />
    </svg>
  );
}
export function WallIcon() {
  return (
    <Icon>
      <rect x="3" y="2.5" width="14" height="15" />
      <path d="M6 7H14" />
      <rect
        x="6"
        y="10.5"
        width="8"
        height="3"
        fill="currentColor"
        stroke="none"
      />
    </Icon>
  );
}
export function ReceiptIcon() {
  return (
    <Icon>
      <path d="M4 2.5H13L16 5.5V17.5H4V2.5ZM13 2.5V5.5H16M7 9.5H13M7 13H11" />
    </Icon>
  );
}
export function BookmarkIcon() {
  return (
    <Icon>
      <path d="M5 2.5H15V17.5L10 13.8L5 17.5V2.5Z" />
    </Icon>
  );
}
export function ClubIcon() {
  return (
    <Icon>
      <rect x="3.5" y="3" width="5" height="14" />
      <rect x="8.5" y="4.5" width="4.5" height="12.5" />
      <path d="M13 5L16.8 4.2L18 16.5L14.2 17.3Z" />
    </Icon>
  );
}
export function SealIcon() {
  return (
    <Icon>
      <rect x="4" y="9" width="12" height="8" />
      <path d="M7 9V6.5C7 2.5 13 2.5 13 6.5V9" />
    </Icon>
  );
}
export function ExternalIcon() {
  return (
    <Icon>
      <path d="M11 3H17V9M17 3L8 12M15 11V17H3V5H9" />
    </Icon>
  );
}
