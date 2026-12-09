import { describe, expect, it } from "bun:test";
import { listWindowPanes, resolveFocusedPane } from "./focused-pane";

const sidebar = { paneId: "%5", paneTitle: "ccmux-sidebar" };
const agent = { paneId: "%6", paneTitle: "OC | task" };

describe("resolveFocusedPane", () => {
  it("returns a non-ccmux pane unchanged", () => {
    expect(resolveFocusedPane(agent, [agent])).toBe("%6");
  });

  it("resolves a ccmux pane to the window's one session pane", () => {
    expect(
      resolveFocusedPane(sidebar, [sidebar, agent], (id) => id === "%6"),
    ).toBe("%6");
  });

  it("returns null when the window holds several session panes", () => {
    const other = { paneId: "%7", paneTitle: "OC | other" };
    expect(
      resolveFocusedPane(sidebar, [sidebar, agent, other], () => true),
    ).toBeNull();
  });

  it("returns null when the window holds no session pane", () => {
    const shell = { paneId: "%7", paneTitle: "~" };
    expect(
      resolveFocusedPane(sidebar, [sidebar, shell], () => false),
    ).toBeNull();
  });

  it("ignores other ccmux panes in the window", () => {
    const picker = { paneId: "%8", paneTitle: "ccmux-picker" };
    expect(
      resolveFocusedPane(
        sidebar,
        [sidebar, picker, agent],
        (id) => id === "%6",
      ),
    ).toBe("%6");
  });

  it("does not resolve to the reported pane itself", () => {
    expect(resolveFocusedPane(sidebar, [sidebar])).toBeNull();
  });
});

describe("listWindowPanes", () => {
  it("parses pane ids and titles, keeping a separator inside a title", async () => {
    const original = Bun.spawn;
    Bun.spawn = (() => ({
      stdout: new Response("%5|:|ccmux-sidebar\n%6|:|OC |:| task\n").body,
      exited: Promise.resolve(0),
    })) as unknown as typeof Bun.spawn;
    try {
      expect(await listWindowPanes("%5")).toEqual([
        { paneId: "%5", paneTitle: "ccmux-sidebar" },
        { paneId: "%6", paneTitle: "OC |:| task" },
      ]);
    } finally {
      Bun.spawn = original;
    }
  });

  it("returns an empty list when tmux fails", async () => {
    const original = Bun.spawn;
    Bun.spawn = (() => ({
      stdout: new Response("").body,
      exited: Promise.resolve(1),
    })) as unknown as typeof Bun.spawn;
    try {
      expect(await listWindowPanes("%5")).toEqual([]);
    } finally {
      Bun.spawn = original;
    }
  });
});
