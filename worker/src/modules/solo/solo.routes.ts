import type { Hono } from 'hono';
import type { Env } from '@shared/http/env';
import { handleGetSolo, handlePostSolo, handlePatchSoloByIdProgress, handlePatchSoloById, handlePostSoloByIdNotes, handleDeleteSoloByIdNotesByNoteid, handleDeleteSoloById } from './solo.handlers';

export function registerSolo(app: Hono<Env>) {
  app.get('/api/solo', handleGetSolo);
  app.post('/api/solo', handlePostSolo);
  app.patch('/api/solo/:id/progress', handlePatchSoloByIdProgress);
  app.patch('/api/solo/:id', handlePatchSoloById);
  app.post('/api/solo/:id/notes', handlePostSoloByIdNotes);
  app.delete('/api/solo/:id/notes/:noteId', handleDeleteSoloByIdNotesByNoteid);
  app.delete('/api/solo/:id', handleDeleteSoloById);
}
