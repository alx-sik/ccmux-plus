import type { Session } from "../../../types/session";

type ViewportState = Pick<
  Session,
  | "logPath"
  | "lastActivityAt"
  | "status"
  | "statusChangedAt"
  | "attentionGeneration"
>;

const viewportStates = new WeakMap<Readonly<Session>, ViewportState>();

export function hasCodexViewportState(session: Readonly<Session>): boolean {
  const state = viewportStates.get(session);
  return (
    state !== undefined &&
    state.logPath === session.logPath &&
    state.lastActivityAt === session.lastActivityAt &&
    state.status === session.status &&
    state.statusChangedAt === session.statusChangedAt &&
    state.attentionGeneration === session.attentionGeneration
  );
}

export function rememberCodexViewportState(session: Readonly<Session>): void {
  const {
    logPath,
    lastActivityAt,
    status,
    statusChangedAt,
    attentionGeneration,
  } = session;
  viewportStates.set(session, {
    logPath,
    lastActivityAt,
    status,
    statusChangedAt,
    attentionGeneration,
  });
}

export function clearCodexViewportState(session: Readonly<Session>): void {
  viewportStates.delete(session);
}
