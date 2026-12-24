// File-size guardrail configuration.
// Counts are non-blank, non-comment lines. Existing oversized hand-written files
// are allowlisted with the issue that owns their refactor. Files already over
// the 300-line hard cap are frozen at their current count, so any growth still
// fails. Files under the cap are listed for ownership tracking only. Do not add
// new entries or raise a ceiling: shrink or split the file instead.
export default {
  hardCap: 300,
  warnThreshold: 200,
  allowlist: {},
};
