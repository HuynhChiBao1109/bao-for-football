/**
 * The HTTP error answer (src/common/filters/exception.filter.ts): refusal
 * fields are passed on, and the stack trace and the raw text of an
 * unexpected error stay on the server outside development and test.
 *
 * Run: node --test test/exception-filter.test.js
 */
const path = require("node:path");
const fs = require("node:fs");

const root = fs.realpathSync.native(path.resolve(__dirname, ".."));
process.env.NODE_PATH = root;
require("node:module").Module._initPaths();
require("reflect-metadata");
require(path.join(root, "node_modules/ts-node")).register({
  transpileOnly: true,
  project: path.join(root, "tsconfig.json"),
});

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { BadRequestException, HttpException, HttpStatus } = require(path.join(root, "node_modules/@nestjs/common"));

const src = (file) => require(path.join(root, "src", file));
const filter = src("common/filters/exception.filter.ts");
const { MatchCommandRejectedException } = src("modules/match/match.service.ts");

test("only development and test send error detail; anything else, or nothing set, does not", () => {
  for (const env of ["development", "test", " Development "]) assert.equal(filter.shouldExposeErrorDetail(env), true, env);
  for (const env of ["production", "staging", "", undefined, null]) assert.equal(filter.shouldExposeErrorDetail(env), false, String(env));
});

test("a refused match command keeps its reason and retry time, in every environment", () => {
  const exception = new MatchCommandRejectedException({
    reason: "rate_limited",
    message: "Chờ 5 nhịp rồi gửi lại",
    retryAfterFrames: 5,
  });
  for (const expose of [true, false]) {
    const { status, body } = filter.buildErrorBody(exception, expose);
    assert.equal(status, HttpStatus.TOO_MANY_REQUESTS);
    assert.equal(body.status_code, 429);
    assert.equal(body.message, "Chờ 5 nhịp rồi gửi lại");
    assert.equal(body.reason, "rate_limited");
    assert.equal(body.retryAfterFrames, 5);
    assert.equal(body.data, null);
    assert.equal("stack" in body, expose);
  }
  const noRetry = filter.buildErrorBody(
    new MatchCommandRejectedException({ reason: "no_bench", message: "Trận này không có ghế dự bị" }),
    false,
  ).body;
  assert.deepEqual(noRetry, { status_code: 400, message: "Trận này không có ghế dự bị", data: null, reason: "no_bench" });
});

test("ordinary HTTP errors keep their message and add nothing", () => {
  const plain = filter.buildErrorBody(new BadRequestException("Thiếu tên đội"), false).body;
  assert.deepEqual(plain, { status_code: 400, message: "Thiếu tên đội", data: null });
  const list = filter.buildErrorBody(new BadRequestException(["a", "b"]), false).body;
  assert.equal(list.message, "a, b");
  // A field of the wrong type is not passed on.
  const odd = filter.buildErrorBody(new HttpException({ message: "x", reason: 7, retryAfterFrames: "5" }, 400), false).body;
  assert.deepEqual(odd, { status_code: 400, message: "x", data: null });
});

test("an unexpected error: raw text and stack only in development", () => {
  const error = new Error("ER_NO_SUCH_TABLE: Table 'fifam_dev.x' doesn't exist");
  const hidden = filter.buildErrorBody(error, false);
  assert.equal(hidden.status, 500);
  assert.deepEqual(hidden.body, { status_code: 500, message: "internal server error", data: null });
  const shown = filter.buildErrorBody(error, true).body;
  assert.equal(shown.message, error.message);
  assert.match(shown.stack, /exception-filter\.test\.js/);
  assert.deepEqual(filter.buildErrorBody("boom", true).body, { status_code: 500, message: "internal server error", data: null });
});
