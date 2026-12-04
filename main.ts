// Entry program for the make.fun Boost X daily bounty
// (competition boost-x-daily-20261204-0800).
//
// It reads POSTS.json from the bot directory, checks that it holds
// {"posts": [...]} with 1 to 4 X post addresses, copies the file
// byte-for-byte into the output directory, and writes entry.txt, a
// short deterministic summary of the entry.
//
// No network, no wall clock, no files outside the repo, standard
// library only. Two runs therefore write byte-identical output.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const SLUG = "boost-x-daily-20261204-0800";
const BOT_DIR = process.env.MAKEFUN_BOT_DIR ?? "/bot";
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const POSTS_FILE = "POSTS.json";
const SUMMARY_FILE = "entry.txt";
const MIN_POSTS = 1;
const MAX_POSTS = 4;

// A post address as X shows it: https://x.com/<handle>/status/<id>,
// with twitter.com (www./mobile. prefixes, /i/web/status/<id>) also read.
// A query string or fragment after the id is read past.
const POST_ADDRESS =
  /^https:\/\/(www\.|mobile\.)?(x\.com|twitter\.com)\/[^/\s]+\/(?:i\/web\/)?status\/\d+(?:[?#].*)?$/;

interface PostsFile {
  raw: Buffer;
  posts: string[];
}

/** Pure check: turn the file's text into a validated list of post addresses. */
function parsePosts(text: string): string[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`${POSTS_FILE} is not valid JSON`);
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error(`${POSTS_FILE} must be an object like {"posts": [...]}`);
  }
  const posts = (parsed as Record<string, unknown>).posts;
  if (!Array.isArray(posts)) {
    throw new Error(`${POSTS_FILE} must hold a "posts" array`);
  }
  if (posts.length < MIN_POSTS || posts.length > MAX_POSTS) {
    throw new Error(
      `"posts" must hold ${MIN_POSTS} to ${MAX_POSTS} entries, found ${posts.length}`,
    );
  }
  for (const post of posts) {
    if (typeof post !== "string" || !POST_ADDRESS.test(post)) {
      throw new Error(`not an X post address: ${JSON.stringify(post)}`);
    }
  }
  // Each quote is a separate scored post, so a repeated address
  // would waste one of the four slots; reject it up front.
  if (new Set(posts).size !== posts.length) {
    throw new Error(`"posts" must not repeat an address`);
  }
  return posts as string[];
}

/** Read POSTS.json once; the same bytes are later copied to the output. */
function loadPostsFile(): PostsFile {
  const path = join(BOT_DIR, POSTS_FILE);
  if (!existsSync(path)) {
    throw new Error(`${POSTS_FILE} not found in ${BOT_DIR}`);
  }
  const raw = readFileSync(path);
  return { raw, posts: parsePosts(raw.toString("utf8")) };
}

/** The summary text: slug, post count, then one line per post. */
function buildSummary(posts: string[]): string {
  const lines = [
    `competition: ${SLUG}`,
    `posts: ${posts.length}`,
    ...posts.map((post, index) => `post ${index + 1}: ${post}`),
    "",
  ];
  return lines.join("\n");
}

function main(): void {
  try {
    const { raw, posts } = loadPostsFile();
    mkdirSync(OUTPUT_DIR, { recursive: true });
    // Same bytes that were read: the copy is exact by construction.
    writeFileSync(join(OUTPUT_DIR, POSTS_FILE), raw);
    writeFileSync(join(OUTPUT_DIR, SUMMARY_FILE), buildSummary(posts), "utf8");
    console.log(`wrote ${posts.length} post(s) to ${OUTPUT_DIR}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`error: ${message}`);
    process.exit(1);
  }
}

main();
