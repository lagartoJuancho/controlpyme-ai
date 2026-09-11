import { describe, expect, it } from "vitest";
import { parseReviewResult } from "../../scripts/agent-orchestrator/review-merge.mjs";

const HEAD = "2e2d4dea2497bbb441fdf7879bcee7a68e77ff47";

function structuredReview(headSha = HEAD) {
  return {
    disposition: "PASS",
    head_sha: headSha,
    summary: "Independent review passed.",
    findings: [],
  } as const;
}

describe("Cursor Independent Review output envelope", () => {
  it("parses a direct structured review object", () => {
    const parsed = parseReviewResult(JSON.stringify(structuredReview()), HEAD);
    expect(parsed).toMatchObject({ disposition: "PASS", headSha: HEAD, stale: false });
  });

  it("parses an envelope whose result is a structured object", () => {
    const raw = JSON.stringify({ type: "result", subtype: "success", result: structuredReview() });
    const parsed = parseReviewResult(raw, HEAD);
    expect(parsed).toMatchObject({ disposition: "PASS", headSha: HEAD, stale: false });
  });

  it("parses an envelope whose result is a JSON string", () => {
    const raw = JSON.stringify({
      type: "result",
      subtype: "success",
      result: JSON.stringify(structuredReview()),
    });
    const parsed = parseReviewResult(raw, HEAD);
    expect(parsed).toMatchObject({ disposition: "PASS", headSha: HEAD, stale: false });
  });

  it("parses a single JSON code fence inside the result string", () => {
    const raw = JSON.stringify({
      type: "result",
      result: `Review complete.\n\n\`\`\`json\n${JSON.stringify(structuredReview())}\n\`\`\``,
    });
    const parsed = parseReviewResult(raw, HEAD);
    expect(parsed).toMatchObject({ disposition: "PASS", headSha: HEAD, stale: false });
  });

  it("fails closed for prose-only PASS tokens", () => {
    expect(() => parseReviewResult(JSON.stringify({ result: "PASS" }), HEAD)).toThrow(
      /REVIEW_PARSE_ERROR/,
    );
    expect(() =>
      parseReviewResult(
        JSON.stringify({ result: "The review passed. PASS for this change." }),
        HEAD,
      ),
    ).toThrow(/REVIEW_PARSE_ERROR/);
  });

  it("fails closed for malformed or ambiguous fenced output", () => {
    const malformed = JSON.stringify({ result: "```json\n{not-json}\n```" });
    expect(() => parseReviewResult(malformed, HEAD)).toThrow(/REVIEW_PARSE_ERROR/);

    const object = JSON.stringify(structuredReview());
    const ambiguous = JSON.stringify({
      result: `\`\`\`json\n${object}\n\`\`\`\n\n\`\`\`json\n${object}\n\`\`\``,
    });
    expect(() => parseReviewResult(ambiguous, HEAD)).toThrow(
      /ambiguous multiple review code fences/,
    );
  });

  it("never authorizes a stale head from an otherwise valid envelope", () => {
    const staleHead = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    const raw = JSON.stringify({ result: JSON.stringify(structuredReview(staleHead)) });
    const parsed = parseReviewResult(raw, HEAD);
    expect(parsed).toMatchObject({
      disposition: "CHANGES_REQUIRED",
      headSha: staleHead,
      expectedHeadSha: HEAD,
      stale: true,
    });
  });

  it("rejects envelopes without a structured result", () => {
    expect(() => parseReviewResult(JSON.stringify({ type: "result", result: null }), HEAD)).toThrow(
      /no structured review result/,
    );
    expect(() => parseReviewResult(JSON.stringify([structuredReview()]), HEAD)).toThrow(
      /Cursor output must be a JSON object/,
    );
  });
});
