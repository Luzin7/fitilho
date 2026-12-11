import type { CoverThemeId } from "@shared/types/club";
export function Cover({
  title,
  author,
  theme,
}: {
  title: string;
  author: string;
  theme: CoverThemeId;
  edition?: string;
}) {
  return (
    <div
      className={`cover ${theme}`}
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
