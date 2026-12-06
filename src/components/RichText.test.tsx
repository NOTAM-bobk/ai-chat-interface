import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { RichText } from "./RichText";

describe("RichText inline rendering", () => {
  it("renders bold and inline code without looping", () => {
    const html = renderToStaticMarkup(<RichText text={"A **short** reply with `code`."} />);
    expect(html).toContain("<strong>short</strong>");
    expect(html).toContain("<code class=\"md-inline\">code</code>");
  });

  it("renders several formatted runs in one line", () => {
    const html = renderToStaticMarkup(<RichText text={"**one** then *two* then `three` and [link](https://example.com)."} />);
    expect(html).toContain("<strong>one</strong>");
    expect(html).toContain("<em>two</em>");
    expect(html).toContain("three");
    expect(html).toContain('href="https://example.com"');
  });
});
