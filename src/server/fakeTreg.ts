// treg for the browser tests (e2e/): X and Instagram answers made up from
// the handle, so a run costs nothing and its numbers are known. Reached only
// in a development build with TREG_API_TOKEN=e2e (src/server/gateway.ts).
// A handle starting with "missing" doesn't exist.

const DAY_MS = 86_400_000;
const POSTS = 5;

export const FAKE_TREG_TOKEN = "e2e";

/** Followers for a handle: 1,000 plus 100 per character. */
export function fakeFollowers(handle: string): number {
  return 1000 + handle.length * 100;
}

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

function daysAgo(day: number): Date {
  return new Date(Date.now() - day * DAY_MS - 3_600_000);
}

function xAnswer(path: string, handle: string): Response {
  if (path.endsWith("profile")) {
    return json({
      data: {
        name: `Fake ${handle}`,
        profilePicture: null,
        followers: fakeFollowers(handle),
        statusesCount: POSTS,
      },
    });
  }
  return json({
    tweets: Array.from({ length: POSTS }, (_, day) => ({
      id: `${handle}-${day}`,
      text: `Post ${day} from ${handle}`,
      createdAt: daysAgo(day).toISOString(),
      viewCount: 1000,
      likeCount: 40,
      replyCount: 5,
      retweetCount: 3,
      quoteCount: 2,
    })),
    has_more: false,
  });
}

/** One reply a day to someone else's post. */
function xReplies(handle: string): Response {
  return json({
    data: {
      timeline: Array.from({ length: POSTS }, (_, day) => ({
        tweet_id: `${handle}-reply-${day}`,
        created_at: daysAgo(day).toISOString(),
        in_reply_to_status_id_str: `other-${day}`,
        conversation_id: `other-${day}`,
        author: { screen_name: handle },
      })),
      next_cursor: null,
    },
  });
}

function instagramAnswer(handle: string): Response {
  return json({
    data: {
      user: {
        full_name: `Fake ${handle}`,
        edge_followed_by: { count: fakeFollowers(handle) },
        edge_owner_to_timeline_media: {
          count: POSTS,
          page_info: { has_next_page: false },
          edges: Array.from({ length: POSTS }, (_, day) => ({
            node: {
              shortcode: `${handle}${day}`,
              taken_at_timestamp: Math.floor(daysAgo(day).getTime() / 1000),
              edge_liked_by: { count: 50 },
              edge_media_to_comment: { count: 4 },
              edge_media_to_caption: {
                edges: [{ node: { text: `Photo ${day}` } }],
              },
            },
          })),
        },
      },
    },
  });
}

export const fakeTreg: typeof fetch = async (input) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  const handle =
    url.searchParams.get("userName") ??
    url.searchParams.get("screen_name") ??
    url.searchParams.get("handle") ??
    "";
  if (handle.startsWith("missing")) return json({ message: "Not found" }, 404);
  if (url.pathname.startsWith("/call/getxapi.x.user."))
    return xAnswer(url.pathname, handle);
  if (url.pathname === "/call/tikhub.x.twitter-web-fetch-user-tweet-replies")
    return xReplies(handle);
  if (url.pathname === "/call/scrapecreators/v1/instagram/profile")
    return instagramAnswer(handle);
  return json(
    { message: "The browser tests' treg reads X and Instagram only" },
    503,
  );
};
