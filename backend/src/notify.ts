import { listMembers } from "./serialize.ts";
import { hub } from "./ws.ts";

/**
 * Push an event to every current member of a board across ALL their
 * connections, whether or not they're currently viewing this board. Used for
 * board-list and membership events (R14 board list live updates, R16 member
 * list live updates) so off-board windows stay current too.
 */
export function notifyMembers(boardId: string, event: string, data: unknown): void {
  for (const m of listMembers(boardId)) {
    hub.sendToUser(m.userId, event, data, boardId);
  }
}
