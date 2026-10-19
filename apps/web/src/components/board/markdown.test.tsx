import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Markdown } from "./markdown";

describe("Markdown", () => {
  it("renders headings, lists, code and inline styles", () => {
    const { container } = render(
      <Markdown
        source={
          "# Title\n\n- one\n- **two**\n\nSome `code` and *emphasis*.\n\n```\nlet a = 1\n```"
        }
      />,
    );
    expect(container.querySelectorAll("li")).toHaveLength(2);
    expect(container.querySelector("strong")?.textContent).toBe("two");
    expect(container.querySelector("em")?.textContent).toBe("emphasis");
    expect(container.querySelectorAll("code")).toHaveLength(2);
    expect(container.textContent).toContain("Title");
  });

  it("never injects HTML and only links http(s)", () => {
    const { container } = render(
      <Markdown
        source={
          "<img src=x onerror=alert(1)> [bad](javascript:alert(1)) [ok](https://example.com)"
        }
      />,
    );
    expect(container.querySelector("img")).toBeNull();
    const links = container.querySelectorAll("a");
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute("href")).toBe("https://example.com");
  });
});
