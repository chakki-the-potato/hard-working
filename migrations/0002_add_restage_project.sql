INSERT INTO content_items (
  id, kind, slug, path, parent_item_id, created_by, created_at, updated_at
)
SELECT
  '4aee626a-6e75-42ff-99d9-467c8f7bb489', 'project', 'restage', '/projects/restage', NULL,
  created_by,
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM content_items
WHERE path = '/projects/idea-capture-bot';

INSERT INTO content_versions (
  id, content_item_id, revision_number, state, title, summary, body_markdown,
  category_id, demo_url, repository_url, period, outcome,
  published_at, created_by, created_at, updated_at
)
SELECT
  '26f88796-2ca4-47c8-866b-d71dee2f551b', id, 1, 'published', 'restage',
  '흩어진 앱과 창을 클릭이나 단축키 한 번으로 제자리에 되돌리는 Mac 앱',
  '일을 시작할 때마다 같은 앱을 열고 같은 창을 같은 구석으로 끌어다 놓게 됩니다. restage는 그 배치를 한 번만 저장해 두면 언제든 그대로 되돌려 줍니다.

![겹쳐서 흩어진 창 세 개와, restage를 실행해 나란히 정리된 창 세 개](/images/projects/restage-before-after.webp)

뒤쪽이 흩어진 창이고, 앞쪽이 restage를 한 번 실행한 뒤입니다.

## 쓰는 방법

1. 창을 원하는 대로 배치합니다.
2. 메뉴바에서 **현재 창 배치로 새로 만들기**를 눌러 저장합니다.
3. 카드를 누르거나 단축키를 눌러 언제든 되돌립니다. 터미널에서는 `restage open dev`처럼 실행합니다.

## 세 가지 약속

- **창 자리를 픽셀로 저장하지 않습니다.** 왼쪽 절반 같은 이름이나 화면에서 차지하는 비율로 저장합니다. 모니터가 바뀌어도 그대로 씁니다.
- **이미 맞으면 건드리지 않습니다.** 두 번 실행해도 두 번째에는 아무것도 움직이지 않습니다.
- **적지 않은 것은 손대지 않습니다.** 따로 켜지 않는 한 목록에 없는 앱은 숨기지도 종료하지도 않습니다. 이미 열린 탭도 닫지 않습니다.

## 설치

macOS 13 이상에서 쓸 수 있습니다. [restage.chanhee.dev](https://restage.chanhee.dev)에서 내려받거나 Homebrew로 설치합니다.

```bash
brew install chakki-the-potato/tap/restage
```',
  (SELECT id FROM categories WHERE slug = 'works'),
  'https://restage.chanhee.dev',
  'https://github.com/chakki-the-potato/restage',
  '2026.08 ~',
  '2026년 12월 첫 공개. Apple 공증을 받은 무료 오픈소스 앱.',
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), created_by,
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM content_items
WHERE path = '/projects/restage';

INSERT INTO content_versions (
  id, content_item_id, revision_number, state, title, summary, body_markdown,
  category_id, demo_url, repository_url, period, outcome,
  created_by, created_at, updated_at
)
SELECT
  'b913713f-fb93-4877-8255-6ba4e95884b4', content_item_id, 2, 'draft', title, summary, body_markdown,
  category_id, demo_url, repository_url, period, outcome,
  created_by, created_at, updated_at
FROM content_versions
WHERE id = '26f88796-2ca4-47c8-866b-d71dee2f551b';

INSERT INTO project_version_details (content_version_id, status, sort_order)
SELECT id, 'active', 0
FROM content_versions
WHERE id IN (
  '26f88796-2ca4-47c8-866b-d71dee2f551b',
  'b913713f-fb93-4877-8255-6ba4e95884b4'
);
