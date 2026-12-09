import { act, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { setup } from "../../../tests/hooks-harness";
import { CursorSettings } from "./cursor-settings";

describe("CursorSettings", () => {
  it("saves the picked skin on the account and shows it in the preview", async () => {
    const { api, wrapper: Wrapper } = setup(0);
    render(
      <Wrapper>
        <CursorSettings />
      </Wrapper>,
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Teal" })).toBeTruthy(),
    );
    act(() => screen.getByRole("button", { name: "Teal" }).click());
    act(() => screen.getByRole("button", { name: /Ring/ }).click());
    await waitFor(async () =>
      expect((await api.getMe()).cursor).toEqual({
        color: "teal",
        shape: "ring",
        size: "m",
      }),
    );
    const preview = screen.getByTestId("cursor-preview");
    expect(preview.querySelector("circle")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Teal" }).getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("keeps the connection choice on this device", () => {
    const { wrapper: Wrapper } = setup(0);
    render(
      <Wrapper>
        <CursorSettings />
      </Wrapper>,
    );
    act(() => screen.getByRole("button", { name: "Direct on LAN" }).click());
    expect(
      JSON.parse(localStorage.getItem("oss.cursors") ?? "{}").transport,
    ).toBe("lan");
  });
});
