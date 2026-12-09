import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { MockApi } from "@/lib/api/mock";
import { setup } from "../../../tests/hooks-harness";
import { AccountPage } from "./account-page";

// the settings header draws a canvas field, which jsdom cannot
vi.mock("@/components/scene/dither-scene", () => ({ DitherScene: () => null }));

async function open(before?: (api: MockApi) => Promise<unknown>) {
  const { api, wrapper: Wrapper } = setup(0);
  await before?.(api);
  render(
    <Wrapper>
      <AccountPage />
    </Wrapper>,
  );
  return { api };
}

describe("AccountPage tokens", () => {
  it("shows a new token's secret once, then only its name", async () => {
    await open();
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Token name"), "CI");
    await user.click(screen.getByRole("button", { name: "Create token" }));

    const panel = await screen.findByTestId("new-token");
    const secret = within(panel).getByRole<HTMLInputElement>("textbox").value;
    expect(secret).toMatch(/^oss_/);

    await user.click(within(panel).getByRole("button", { name: "Done" }));
    expect(screen.queryByTestId("new-token")).toBeNull();
    expect(screen.queryByDisplayValue(secret)).toBeNull();
    expect(within(screen.getByTestId("tokens")).getByText("CI")).toBeTruthy();
  });

  it("revokes a token", async () => {
    let id = "";
    const { api } = await open(async (api) => {
      ({
        token: { id },
      } = await api.createAccessToken({
        name: "old",
        scope: "read",
        expiresAt: null,
      }));
    });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Revoke old" }));
    await waitFor(async () =>
      expect((await api.listAccessTokens()).map((t) => t.id)).not.toContain(id),
    );
  });
});
