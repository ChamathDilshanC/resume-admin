// Run with: npm test  (Node 23.6+ strips the TypeScript types natively)
import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { sealRelayPayload } from "./relay.ts";
import { verifyDiscordSignature } from "./verify.ts";
import { COMMANDS, isAllowedUser, parseCvRequest, interactionUserId, deferredResponse } from "./interaction.ts";

test("relay format matches resume-core's discord-relay.js", () => {
  // Same vector as resume-core/scripts/lib/discord-cv.test.js.
  const sealed = sealRelayPayload(
    { requestId: "vector", role: "Software Engineer" },
    "test-relay-key-0123456789abcdefghijklmnop",
    Buffer.alloc(12, 7)
  );
  assert.equal(sealed, "v1.BwcHBwcHBwcHBwcHfnPP9TJvyQrDehv6rFVA2ociIZJFcv1usPxMyKXAzru-LJ--VXjhG6JozoFgnfikZhFwMvDpTD6phQ3iP4xKRYc");
  assert.throws(() => sealRelayPayload({}, "too-short"), /at least 32/);
});

test("Discord signatures verify, and tampering or a wrong key fails", () => {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const publicKeyHex = publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("hex");
  const timestamp = "1800000000";
  const body = JSON.stringify({ type: 1 });
  const signature = sign(null, Buffer.from(timestamp + body), privateKey).toString("hex");

  assert.equal(verifyDiscordSignature(publicKeyHex, signature, timestamp, body), true);
  assert.equal(verifyDiscordSignature(publicKeyHex, signature, timestamp, body + " "), false);
  assert.equal(verifyDiscordSignature(publicKeyHex, signature, "1800000001", body), false);
  const other = generateKeyPairSync("ed25519").publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("hex");
  assert.equal(verifyDiscordSignature(other, signature, timestamp, body), false);
  assert.equal(verifyDiscordSignature(undefined, signature, timestamp, body), false);
  assert.equal(verifyDiscordSignature(publicKeyHex, null, timestamp, body), false);
  assert.equal(verifyDiscordSignature(publicKeyHex, "zz", timestamp, body), false);
});

test("only allowlisted Discord users may generate, and an empty allowlist denies everyone", () => {
  assert.equal(isAllowedUser("42", "41, 42"), true);
  assert.equal(isAllowedUser("43", "41,42"), false);
  assert.equal(isAllowedUser("42", ""), false);
  assert.equal(isAllowedUser("42", undefined), false);
  assert.equal(isAllowedUser("", "42"), false);
  assert.equal(interactionUserId({ member: { user: { id: "7" } } }), "7");
  assert.equal(interactionUserId({ user: { id: "8" } }), "8");
});

test("/cv options are cleaned and an empty /cv asks for a general-purpose CV", () => {
  const full = parseCvRequest({ data: { name: "cv", type: 1, options: [
    { name: "role", value: "  Associate   Software Engineer " },
    { name: "company", value: "Acme" },
    { name: "job_description", value: "Line one\r\nLine two" },
    { name: "template", value: "apex-ats" },
    { name: "declaration", value: "hide" },
    { name: "use_saved", value: true },
    { name: "private", value: true },
  ] } });
  assert.deepEqual(full, { ok: true, request: {
    kind: "command", role: "Associate Software Engineer", company: "Acme",
    jobDescription: "Line one\nLine two", template: "apex-ats", declaration: "hide", useSaved: true, ephemeral: true,
  } });

  // Blank role and company: a general-purpose CV, never the saved role.
  const empty = parseCvRequest({ data: { name: "cv", type: 1 } });
  assert.deepEqual(empty, { ok: true, request: {
    kind: "command", role: "", company: "", jobDescription: "", template: "", declaration: "", useSaved: false, ephemeral: false,
  } });
  assert.deepEqual(parseCvRequest({ data: { name: "cv", type: 1, options: [{ name: "declaration", value: "maybe" }] } }),
    { ok: false, error: "Unknown declaration choice." });

  assert.deepEqual(parseCvRequest({ data: { name: "cv", type: 1, options: [{ name: "template", value: "../x" }] } }),
    { ok: false, error: "Unknown template." });
  assert.equal(parseCvRequest({ data: { name: "other", type: 1 } }).ok, false);
});

test("the message command reads the job post, including embeds", () => {
  const interaction = { data: { name: "Generate tailored CV", type: 3, target_id: "m1", resolved: { messages: { m1: {
    content: "Check this out",
    embeds: [{ title: "Associate Software Engineer - Acme", description: "Build services with Node.js and AWS." }],
  } } } } };
  const parsed = parseCvRequest(interaction);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.request.kind, "message");
    assert.match(parsed.request.jobDescription, /Associate Software Engineer - Acme\nBuild services/);
  }
  const tooShort = parseCvRequest({ data: { name: "Generate tailored CV", type: 3, target_id: "m1",
    resolved: { messages: { m1: { content: "hi" } } } } });
  assert.equal(tooShort.ok, false);
});

test("command definitions stay within Discord's limits", () => {
  for (const command of COMMANDS) {
    assert.ok(command.name.length <= 32);
    if (command.type === 1) {
      assert.match(command.name, /^[a-z0-9_-]{1,32}$/);
      assert.ok(command.description && command.description.length <= 100);
      for (const option of command.options || []) {
        assert.match(option.name, /^[a-z0-9_-]{1,32}$/);
        assert.ok(option.description.length <= 100);
        if ("max_length" in option) assert.ok(option.max_length <= 6000);
      }
    }
  }
  assert.deepEqual(deferredResponse(true), { type: 5, data: { flags: 64 } });
});
