import { createMemoryHistory } from "@tanstack/react-router";
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import {
  ORCHESTRATION_V2_WS_METHODS,
  ProviderInstanceId,
  RunId,
  ThreadId,
  type OrchestrationV2ThreadLaunchInput,
} from "@t3tools/contracts";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import type * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import { expect, it, vi } from "vite-plus/test";
import { cdp, page, userEvent } from "vite-plus/test/browser";

import { AppRoot } from "~/AppRoot";
// Load the lazy route before the test starts timing the flow.
import "~/components/ChatView";
import { DraftId, useComposerDraftStore } from "~/composerDraftStore";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import { getRouter } from "~/router";
import {
  CLAUDE_PROVIDER,
  CODEX_PROVIDER,
  ENVIRONMENT_ID,
  PROJECT_ID,
  answerRpc,
  dispatchedCommands,
  emitThreadEvent,
  installFakeEnvironment,
  threadWithHistory,
  type FakeDriver,
} from "../../test/fakeEnvironment";
import { act, render } from "../../test/render";

vi.mock("../../../../packages/client-runtime/src/connection/driver.ts", async (importOriginal) => {
  const [actual, { fakeDriver }, Layer] = await Promise.all([
    importOriginal<{ readonly ConnectionDriver: Context.Key<unknown, FakeDriver> }>(),
    import("../../test/fakeEnvironment"),
    import("effect/Layer"),
  ]);
  return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
});

vi.mock(import("~/rpc/requestLatencyState"), async (original) => ({
  ...(await original()),
  trackRpcRequestSent: () => {},
}));

it("switches Codex and Claude Code to plan mode and back, including the first turn of a draft", async () => {
  const providers = [CODEX_PROVIDER, CLAUDE_PROVIDER].map((provider) => ({
    ...provider,
    showInteractionModeToggle: true,
  }));
  const threads = providers.map((provider) =>
    threadWithHistory(`plan-${provider.driver}`, 1, {
      instanceId: ProviderInstanceId.make(provider.instanceId),
      model: provider.models[0]!.slug,
    }),
  );
  using _environment = installFakeEnvironment(threads, { providers, acceptCommands: true });
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  const draftId = DraftId.make("draft-plan-mode");
  useComposerDraftStore
    .getState()
    .setProjectDraftThreadId(scopeProjectRef(ENVIRONMENT_ID, PROJECT_ID), draftId, {
      threadId: ThreadId.make("thread-plan-mode"),
    });

  await page.viewport(1400, 900);
  const router = getRouter(
    createMemoryHistory({ initialEntries: [`/${ENVIRONMENT_ID}/${threads[0]!.id}`] }),
  );
  await router.load();
  await using _app = await render(<AppRoot router={router} />, {
    // AppRoot brings its own router.
    router: false,
  });

  const editor = page.getByTestId("composer-editor");
  const planMode = page.getByRole("button", { name: "Exit plan mode", exact: true });
  const command = (name: string) =>
    document.querySelector(`[data-composer-item-id="slash:${name}"]`);
  const insertText = (text: string) => cdp().send("Input.insertText", { text });
  const enterPlanMode = async () => {
    await userEvent.click(editor);
    await insertText("/plan");
    await vi.waitFor(() => expect(command("plan")).toBeVisible());
    await userEvent.keyboard("{Enter}");
    await vi.waitFor(() => expect(planMode.query()).toBeVisible());
  };

  for (const thread of threads) {
    await router.navigate({ href: `/${ENVIRONMENT_ID}/${thread.id}` });
    await expect.element(page.getByText(`Answer 0 for ${thread.id}.`)).toBeVisible();
    const threadCommands = () =>
      dispatchedCommands().filter(
        (request) => "threadId" in request && request.threadId === thread.id,
      );
    const dispatches = () =>
      threadCommands().filter((request) => request.type === "message.dispatch");
    const modeUpdates = () =>
      threadCommands()
        .filter((request) => request.type === "thread.interaction-mode.set")
        .map((request) => request.interactionMode);

    await enterPlanMode();
    expect(dispatches()).toEqual([]);

    await insertText("Inspect the current design");
    await userEvent.keyboard("{Enter}");
    await vi.waitFor(() => expect(dispatches()).toHaveLength(1));
    expect(modeUpdates()).toEqual(["plan"]);

    await act(() =>
      emitThreadEvent(thread.id, {
        type: "run.updated",
        payload: {
          ...thread.runs[0]!,
          id: RunId.make(`${thread.id}-finished`),
          ordinal: 2,
          userMessageId: dispatches()[0]!.messageId,
        },
      }),
    );

    await insertText("/default");
    await vi.waitFor(() => expect(command("default")).toBeVisible());
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(command("default")).toBeNull());
    await userEvent.keyboard("{Enter}");
    await vi.waitFor(() => expect(planMode.query()).toBeNull());
    expect(dispatches()).toHaveLength(1);

    await insertText("Apply the changes");
    await userEvent.keyboard("{Enter}");
    await vi.waitFor(() =>
      expect(dispatches().map((request) => request.text)).toEqual([
        "Inspect the current design",
        "Apply the changes",
      ]),
    );
    expect(modeUpdates()).toEqual(["plan", "default"]);
  }

  const launches: OrchestrationV2ThreadLaunchInput[] = [];
  using _launch = answerRpc(
    ORCHESTRATION_V2_WS_METHODS.launchThread,
    (input: OrchestrationV2ThreadLaunchInput) => {
      launches.push(input);
      return Effect.interrupt;
    },
  );
  await router.navigate({ href: `/draft/${draftId}` });
  await enterPlanMode();
  expect(launches).toHaveLength(0);

  await insertText("Propose an approach");
  await userEvent.keyboard("{Enter}");
  await vi.waitFor(() =>
    expect(launches).toEqual([
      expect.objectContaining({
        interactionMode: "plan",
        initialMessage: expect.objectContaining({ text: "Propose an approach" }),
      }),
    ]),
  );
});
