import { isCcmuxPane } from "../lib/config";
import { PANE_FIELD_SEP } from "../lib/tmux-format";
import { tmuxArgv } from "../lib/tmux-exec";

/** The pane fields focus resolution needs: tmux's id, and the title that
 *  marks a ccmux surface. */
export type FocusPane = { paneId: string; paneTitle: string | null };

/**
 * The pane ccmux should treat as focused, from the pane tmux reported.
 *
 * tmux reports a WINDOW's active pane when a window is selected, and a ccmux
 * surface takes focus like any other pane — the sidebar is exactly where the
 * user types while navigating it. So switching back to a window whose last
 * focus was its sidebar reports the SIDEBAR pane. That is not a session pane,
 * so the event used to be dropped and the previously focused window's row
 * stayed highlighted while the user looked at another window.
 *
 * A ccmux pane therefore resolves to its window's one session pane. Zero (a
 * ccmux-only window) or several (a split holding more than one agent) is
 * genuinely unknown — no single row is the answer — so this returns null and
 * the caller keeps what it had rather than guessing.
 */
export function resolveFocusedPane(
  reported: FocusPane,
  windowPanes: readonly FocusPane[],
  isSessionPane: (paneId: string) => boolean = () => true,
): string | null {
  if (!isCcmuxPane(reported.paneTitle)) return reported.paneId;

  const candidates = windowPanes.filter(
    (pane) =>
      pane.paneId !== reported.paneId &&
      !isCcmuxPane(pane.paneTitle) &&
      isSessionPane(pane.paneId),
  );
  return candidates.length === 1 ? candidates[0]!.paneId : null;
}

/**
 * Panes of the window `paneId` belongs to (`list-panes -t` targets the pane's
 * window). Empty on any tmux failure, which callers read exactly like a
 * window with nothing to resolve.
 */
export async function listWindowPanes(paneId: string): Promise<FocusPane[]> {
  try {
    const proc = Bun.spawn(
      tmuxArgv(
        "list-panes",
        "-t",
        paneId,
        "-F",
        ["#{pane_id}", "#{pane_title}"].join(PANE_FIELD_SEP),
      ),
      { stdout: "pipe", stderr: "ignore" },
    );
    const output = await new Response(proc.stdout).text();
    if ((await proc.exited) !== 0) return [];

    const panes: FocusPane[] = [];
    for (const line of output.split("\n")) {
      if (!line) continue;
      const [id, ...title] = line.split(PANE_FIELD_SEP);
      if (!id) continue;
      panes.push({
        paneId: id,
        paneTitle: title.join(PANE_FIELD_SEP) || null,
      });
    }
    return panes;
  } catch {
    return [];
  }
}
