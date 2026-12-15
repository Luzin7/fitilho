export function AuthStory() {
  const benefits = [
    { label: "Estante em qualquer aparelho", path: "M4 5h7v14H4zM13 5h7v14h-7z" },
    { label: "Clubes sem spoilers", path: "M5 11h14v10H5zM8 11V8a4 4 0 0 1 7-3" },
    { label: "Avisos na sua página", path: "M18 8a6 6 0 0 0-12 0c0 7-2 7-2 9h16c0-2-2-2-2-9ZM10 20h4" },
  ];
  return <>
    <p className="auth-lead">Com Google, seus livros e clubes acompanham você no celular e no computador.</p>
    <ul className="auth-benefits">{benefits.map(({ label, path }) => <li key={label}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><path d={path} /></svg>
      <span>{label}</span>
    </li>)}</ul>
  </>;
}
