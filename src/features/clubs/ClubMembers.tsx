import type { ClubMemberProgress } from "@shared/types/activity";

export function ClubMembers({ members, manageable, onRemove }: {
  members: ClubMemberProgress[];
  manageable: boolean;
  onRemove: (member: ClubMemberProgress) => void;
}) {
  if (!members.length) return null;
  return <details className="club-members-panel" open={members.length <= 5}>
    <summary>Participantes ({members.length})</summary>
    <ul className="club-member-list">
      {members.map((member, index) => <li className="club-member-row" key={member.userId || index}>
        <div className="club-member-info">
          <strong>{member.displayName}{member.isMe ? " (você)" : ""}</strong>
          {member.role === "owner" && <small>Organizador</small>}
          <small>pág. {member.currentPage}</small>
        </div>
        {manageable && !member.isMe && member.role !== "owner" && Boolean(member.userId) &&
          <button className="fit-secondary is-danger club-member-remove" aria-label={`Remover ${member.displayName} do clube`} onClick={() => onRemove(member)}>Remover</button>}
      </li>)}
    </ul>
  </details>;
}
