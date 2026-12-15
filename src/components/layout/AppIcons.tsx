export function Ribbon() {
  return (
    <svg
      width="22"
      height="29"
      viewBox="0 0 22 29"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M3 2h16v24l-8-5-8 5V2Z"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path d="M7 7h8M7 11h8" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}
export function NavIcon({ name }: { name: "estante" | "clubes" | "perfil" }) {
  const paths = {
    estante: (
      <>
        <path d="M3 5.5c2.8-1.3 5.6-1.1 9 .6v13c-3.4-1.7-6.2-1.9-9-.6z" />
        <path d="M21 5.5c-2.8-1.3-5.6-1.1-9 .6v13c3.4-1.7 6.2-1.9 9-.6z" />
      </>
    ),
    clubes: (
      <>
        <circle cx="9" cy="8" r="3" />
        <path d="M3 19v-1a6 6 0 0 1 12 0v1zM16 5a3 3 0 0 1 0 6M17 13a5 5 0 0 1 4 5v1h-4" />
      </>
    ),
    perfil: (
      <>
        <circle cx="12" cy="8" r="3.5" />
        <path d="M4.5 20a7.5 7.5 0 0 1 15 0z" />
      </>
    ),
  };
  return (
    <svg
      aria-hidden="true"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}
