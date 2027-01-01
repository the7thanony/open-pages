/**
 * MCP Tool — create_post
 *
 * Exposed to desktop AI clients (e.g. Claude Desktop) via the Model Context Protocol.
 * Receives a title + Markdown body, converts to sanitized HTML,
 * resolves (or auto-creates) the "admin-open-pages" service account,
 * and inserts a published post into the database.
 */
import { z } from 'zod';
import { marked } from 'marked';
import { sanitize } from '../../shared/utils.js';
import { query } from '../../config/db.js';
import Post from '../../api/models/post.js';

/** Service-account constants */
const ADMIN_DISPLAY_NAME = 'admin-open-pages';
const ADMIN_EMAIL = 'admin@openpages.local';

/**
 * Resolve the admin-open-pages user ID, creating the user if it doesn't exist.
 * @returns {Promise<number>} The user ID of the service account.
 */
async function resolveAdminUserId() {
  // Attempt to find the existing service account
  const existing = await query(
    'SELECT id FROM users WHERE display_name = $1',
    [ADMIN_DISPLAY_NAME],
  );

  if (existing.rows.length > 0) {
    return existing.rows[0].id;
  }

  // Auto-provision: create the service account (no password — cannot log in via web)
  const created = await query(
    `INSERT INTO users (email, display_name)
     VALUES ($1, $2)
     ON CONFLICT (email) DO UPDATE SET display_name = EXCLUDED.display_name
     RETURNING id`,
    [ADMIN_EMAIL, ADMIN_DISPLAY_NAME],
  );

  return created.rows[0].id;
}

/**
 * Register the create_post tool on the given MCP server instance.
 * @param {import('@modelcontextprotocol/sdk/server/mcp.js').McpServer} server
 */
export function registerCreatePostTool(server) {
  // Configure marked for GitHub-Flavoured Markdown
  marked.use({ gfm: true, breaks: true });

  server.tool(
    'create_post',
    'Create and publish a new blog post on Open Pages. Accepts a title and Markdown content. The Markdown is converted to sanitized HTML and the post is published immediately.',
    {
      title: z
        .string()
        .min(1, 'Title must not be empty')
        .max(300, 'Title must be 300 characters or fewer')
        .describe('The headline / title of the blog post.'),
      content: z
        .string()
        .min(1, 'Content must not be empty')
        .describe(
          'The full body of the blog post written in Markdown. Will be converted to HTML automatically.',
        ),
    },
    async ({ title, content }) => {
      try {
        // 1. Markdown → HTML → Sanitize
        const rawHtml = await marked.parse(content);
        const safeHtml = sanitize(rawHtml);

        // 2. Resolve (or create) the admin service account
        const adminId = await resolveAdminUserId();

        // 3. Insert the post — status is always 'published'
        const post = await Post.create({
          userId: adminId,
          title: title.trim(),
          content: safeHtml,
          status: 'published',
        });

        // 4. Return success to the AI client
        return {
          content: [
            {
              type: 'text',
              text: [
                `✅ Post published successfully!`,
                `   ID:         ${post.id}`,
                `   Title:      ${post.title}`,
                `   Status:     ${post.status}`,
                `   Created at: ${post.created_at}`,
              ].join('\n'),
            },
          ],
        };
      } catch (err) {
        // Surface a safe error message back to the AI — never leak stack traces
        console.error('[create_post] Error:', err);

        return {
          content: [
            {
              type: 'text',
              text: `❌ Failed to publish post: ${err.message ?? 'Unknown database error'}`,
            },
          ],
          isError: true,
        };
      }
    },
  );
}
