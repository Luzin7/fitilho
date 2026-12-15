export type Preferences = { clubNotes: boolean; noteReactions: boolean; memberJoined: boolean; bookPromoted: boolean };
export type EventType = keyof Preferences;
export type PushEvent = { type: EventType; clubId: string; actorId: string; page?: number; noteId?: string; reaction?: string; bookTitle?: string; bookAuthor?: string };
export type Event = PushEvent;
export type Recipient = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string; updated_at: string };
export type Details = { club_name: string; actor_name: string; book_title: string; author_id: string | null; note_page: number | null };
export const columns: Record<EventType, string> = { clubNotes: 'club_notes', noteReactions: 'note_reactions', memberJoined: 'member_joined', bookPromoted: 'book_promoted' };
