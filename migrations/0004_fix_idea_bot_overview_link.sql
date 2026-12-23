UPDATE content_versions
SET body_markdown = REPLACE(
  body_markdown,
  '(/Hard_Working/posts/works/idea-bot-system-overview/)',
  '(/posts/works/idea-capture-bot/idea-bot-system-overview)'
)
WHERE instr(
  body_markdown,
  '(/Hard_Working/posts/works/idea-bot-system-overview/)'
) > 0;
