import type { ClubMemberProgress } from "@shared/types/activity";
export function ClubCompass({
  page,
  total,
  members = [],
  count = members.length,
}: {
  page: number;
  total: number;
  members?: ClubMemberProgress[];
  count?: number;
}) {
  const position = (value: number) =>
    `${Math.max(0, Math.min(100, (value / Math.max(1, total)) * 100))}%`;
  const readers = count || 1;
  return (
    <div className="collective-compass">
      <div className="collective-rail">
        <span style={{ width: position(page) }} />
        {members.map((member, index) => (
          <i
            key={`${member.displayName}-${index}`}
            title={`${member.displayName}: pág. ${member.currentPage}`}
            style={{ left: position(member.currentPage) }}
          />
        ))}
      </div>
      <small>
        Você: pág. {page} de {total} · {readers}{" "}
        {readers === 1 ? "leitor" : "leitores"}
      </small>
      {members.length > 0 && (
        <p>
          {members
            .map(
              (member) =>
                `${member.isMe ? "Você" : member.displayName} · pág. ${member.currentPage}`,
            )
            .join("  /  ")}
        </p>
      )}
    </div>
  );
}
