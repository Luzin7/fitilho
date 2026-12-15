import type { CoverThemeId } from "@shared/types/club";
export function Cover({
  title,
  author,
  theme,
  className = "",
}: {
  title: string;
  author: string;
  theme: CoverThemeId;
  edition?: string;
  className?: string;
}) {
  return (
    <div
      className={`cover ${theme} ${className}`}
      role="img"
      aria-label={`Capa tipográfica: ${title}, de ${author}`}
    >
      <div>
        <strong>{title}</strong>
        <p>{author}</p>
      </div>
    </div>
  );
}
