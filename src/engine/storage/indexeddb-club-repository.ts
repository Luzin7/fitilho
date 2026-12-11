import type { WorkspaceState } from "@shared/types/club";
import type { ClubRepository } from "@shared/types/repository";
import { OrelhaDomainError } from "@shared/errors/domain-errors";
export class IndexedDbClubRepository implements ClubRepository {
  private open(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open("orelha_v1", 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains("workspace"))
          request.result.createObjectStore("workspace");
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(request.error ?? new OrelhaDomainError("Banco indisponível."));
      request.onblocked = () =>
        reject(new OrelhaDomainError("Banco bloqueado."));
    });
  }
  private async transaction<T>(
    mode: IDBTransactionMode,
    operation: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      try {
        const transaction = db.transaction("workspace", mode);
        const request = operation(transaction.objectStore("workspace"));
        transaction.oncomplete = () => {
          db.close();
          resolve(request.result);
        };
        transaction.onerror = () => {
          db.close();
          reject(
            transaction.error ?? new OrelhaDomainError("Falha ao salvar."),
          );
        };
        transaction.onabort = () => {
          db.close();
          reject(
            transaction.error ?? new OrelhaDomainError("Operação cancelada."),
          );
        };
      } catch (error) {
        db.close();
        reject(error);
      }
    });
  }
  async loadWorkspace(): Promise<WorkspaceState | null> {
    return (
      ((await this.transaction("readonly", (store) => store.get("state"))) as
        WorkspaceState | undefined) ?? null
    );
  }
  async saveWorkspace(state: WorkspaceState): Promise<void> {
    await this.transaction("readwrite", (store) => store.put(state, "state"));
  }
  async clearAll(): Promise<void> {
    await this.transaction("readwrite", (store) => store.clear());
  }
}
