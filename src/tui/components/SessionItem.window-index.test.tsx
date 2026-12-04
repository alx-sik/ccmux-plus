import { afterEach, expect, it } from "bun:test";
import { testRender } from "@opentui/solid";
import { createSignal } from "solid-js";
import { createStore } from "solid-js/store";
import { SessionList } from "./SessionList";
import { createTUIStore, TickContext } from "../store";
import { mockEnrichedSession } from "./test-helpers";

let setup: Awaited<ReturnType<typeof testRender>>;
afterEach(() => setup?.renderer.destroy());

it("renders the sidebar session-specific index and updates after renumber without remount", async () => {
  const [tick] = createSignal(0);
  const store = createTUIStore({
    groupBy: "window",
    sidebar: true,
    sidebarTmuxSession: () => "linked",
    onPersistState: () => {},
  });
  const [state, setState] = createStore({
    session: mockEnrichedSession({
      summary: "Persistent task label",
      tmuxTarget: "work:8.0",
      tmuxWindowIndex: 8,
      tmuxLocations: [
        { sessionName: "work", windowIndex: 8, target: "work:8.0" },
        { sessionName: "linked", windowIndex: 3, target: "linked:3.0" },
      ],
    }),
  });
  store.actions.setSessions([state.session]);
  setup = await testRender(
    () => (
      <TickContext.Provider value={{ tick }}>
        <SessionList
          items={store.flatItems()}
          selectedIndex={store.selectedIndex()}
          previewWidth={30}
          sidebar
          sidebarTmuxSession="linked"
        />
      </TickContext.Provider>
    ),
    { width: 70, height: 4 },
  );
  await setup.renderOnce();
  expect(setup.captureCharFrame()).toContain("3.");
  expect(setup.captureCharFrame()).toContain("linked:3");
  expect(setup.captureCharFrame()).not.toContain("work:8");
  expect(setup.captureCharFrame()).toContain("Persistent task label");
  store.actions.setSelectedIndex(1);
  setState("session", "tmuxLocations", 1, {
    sessionName: "linked",
    windowIndex: 2,
    target: "linked:2.0",
  });
  store.actions.setSessions([{ ...state.session }]);
  await setup.renderOnce();
  expect(setup.captureCharFrame()).toContain("2.");
  expect(setup.captureCharFrame()).toContain("linked:2");
  expect(setup.captureCharFrame()).not.toContain("linked:3");
  expect(setup.captureCharFrame()).toContain("Persistent task label");
  expect(store.selectedSession()?.id).toBe(state.session.id);

  store.actions.setSelectedIndex(0);
  expect(store.selectedGroupHeader()?.groupKey).toBe("linked:2");
  store.actions.toggleGroupCollapse("linked:2");
  expect(store.flatItems()).toHaveLength(1);
  expect(store.selectedGroupHeader()?.groupKey).toBe("linked:2");
});
