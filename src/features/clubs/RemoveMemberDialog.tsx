import { Modal } from "@components/ui/Modal";
import type { ClubMemberProgress } from "@shared/types/activity";

export function RemoveMemberDialog({ member, clubName, removing, error, close, confirm }: {
  member: ClubMemberProgress;
  clubName: string;
  removing: boolean;
  error: string;
  close: () => void;
  confirm: () => void;
}) {
  return <Modal title="Remover membro" onClose={() => { if (!removing) close(); }}>
    <p>Remover {member.displayName} de "{clubName}"?</p>
    <p className="fit-muted">Essa pessoa perderá acesso ao clube. As anotações já feitas permanecem no mural.</p>
    {error && <div className="form-alert" role="alert">{error}</div>}
    <div className="modal-actions">
      <button className="fit-secondary" disabled={removing} onClick={close}>Cancelar</button>
      <button className="fit-primary is-danger" disabled={removing} aria-busy={removing} onClick={confirm}>{removing ? "Removendo…" : "Remover membro"}</button>
    </div>
  </Modal>;
}
