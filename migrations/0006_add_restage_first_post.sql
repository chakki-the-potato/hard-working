INSERT INTO content_items (
  id, kind, slug, path, parent_item_id, created_by, created_at, updated_at
)
SELECT
  '7c1f0a52-3f0e-4a86-9a1b-5d2c8e64b701', 'post', 'restage-windows-return', '/posts/works/restage/restage-windows-return', id,
  created_by, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM content_items
WHERE path = '/projects/restage';

INSERT INTO content_versions (
  id, content_item_id, revision_number, state, version_label, title, description, body_markdown,
  category_id, demo_url, repository_url, period,
  published_at, created_by, created_at, updated_at
)
SELECT
  'e2b7d9c4-61a3-4f58-8b0d-93a7f1c5d802', id, 1, 'published', 'v1.0',
  '모니터를 뽑았다 꽂아도 창이 제자리로 돌아오게 만들기',
  'Mac 앱 restage에 화면 구성마다 창 배치를 따로 두는 기능을 넣었습니다. 처음 방식이 왜 모자랐는지, 언제 움직이고 언제 가만히 있게 했는지 정리합니다.',
  '저는 회사, 집, 카페를 오가며 노트북을 씁니다. 장소가 바뀌면 모니터 개수도 달라지고, 그때마다 창을 다시 놓아야 했습니다. 매번 맞추기가 번거로워서 이 기능을 만들었습니다.

restage는 자주 쓰는 앱과 창 배치를 "세팅"으로 저장해 두고 다시 펼쳐 주는 Mac 앱입니다. 이번 글은 여기에 모니터가 바뀌면 창을 알아서 옮기는 기능을 넣은 기록입니다. 창을 어디로 옮길지, 언제 옮기지 말지를 정한 이야기가 대부분입니다.

## 처음에는 전체화면으로 열었습니다

모니터 두 대에 맞춰 저장한 세팅을 노트북만 들고 나가서 실행하면, 빠진 모니터에 있던 앱은 갈 곳이 없습니다.

첫 버전은 그런 앱을 건너뛰었습니다. 그러자 앱이 아예 열리지 않았습니다. 그래서 8월 25일부터는 주 화면에 전체화면으로 열게 했습니다.

앱은 열리지만 노트북 화면에 맞춘 배치는 아니었습니다. 12월에 이 방식을 없애고, 화면 구성마다 배치를 따로 두기로 했습니다.

## 화면 구성에 이름 붙이기

구성마다 배치를 두려면 지금이 어떤 구성인지 알아봐야 합니다.

처음에는 외부 모니터를 왼쪽부터 세어 `external-1`, `external-2`로 불렀습니다. macOS가 주는 순서를 그대로 쓰면 재부팅이나 연결 순서에 따라 번호가 다른 화면을 가리키기 때문입니다. 그런데 이 이름만 봐서는 어느 모니터인지 알 수 없었습니다. 가로인지 세로인지도 담기지 않았습니다.

그래서 번호 대신 종류를 적습니다.

- `L`: 노트북 화면
- `H`: 가로 모니터
- `V`: 세로 모니터

노트북에 가로 모니터와 세로 모니터를 하나씩 연결했다면 `L+H+V`입니다. 세로 모니터를 뽑으면 `L+H`가 되고, 덮개를 닫으면 `L`이 빠집니다.

구성마다 일일이 저장할 필요는 없습니다. `L+H+V`를 한 번 저장하면 `L+H`나 `L`처럼 더 작은 구성의 배치는 앱이 만들어 냅니다. 직접 저장한 배치가 있으면 그것을 먼저 씁니다.

## 위치는 비율로 적기

모니터마다 크기가 다르니 창 위치를 숫자 그대로 저장할 수는 없습니다. 왼쪽 절반처럼 딱 떨어지는 자리는 자리 이름으로 적고, 나머지는 화면에서 차지하는 비율로 적습니다.

예를 들어 2560x1440 모니터에서 1536x720이던 창은 너비 60%, 높이 50%입니다. 1920x1080 모니터로 가면 1152x540이 됩니다.

## 창을 옮겼는데 크기가 틀렸습니다

자리를 정해도 창이 그대로 따라 주지는 않았습니다.

처음에는 위치, 크기, 위치 순서로 맞췄습니다. 크기부터 바꾸면 창이 아직 있는 모니터의 크기에 막힌다고 봤기 때문입니다. 그런데 높이 1350인 창을 높이 1440인 모니터의 아래쪽 절반으로 보내자 화면 밖으로 걸쳤습니다. 높이를 675로 요청했는데 결과는 734였습니다. restage는 이 값을 앱이 허용하는 최소 높이라고 잘못 알리기까지 했습니다.

맨 앞에 크기 맞추기를 한 번 더 넣자 675가 나왔습니다. 지금은 크기, 위치, 크기, 위치 순서로 맞춥니다.

## 바로 움직이지 않기

모니터가 바뀌었다고 창을 곧바로 옮기면 사용자나 macOS와 다투게 됩니다. 그래서 시간에 따라 다르게 움직입니다.

| 상황 | 동작 |
|---|---|
| 화면이 바뀌고 5초 동안 그대로임 | 새 구성의 자리로 옮깁니다 |
| 5초 안에 다시 꽂음 | 구성이 그대로라고 보고, macOS가 옮긴 창만 되돌립니다 |
| 창을 옮긴 뒤 1분 안에 다시 꽂음 | 옮기지 않고 알림으로 묻습니다 |
| 그보다 늦게, 뽑은 지 12시간 안에 꽂음 | 뽑기 직전의 자리로 돌립니다 |

마지막 줄이 제목에 쓴 "제자리"입니다. 저장한 자리보다 뽑기 직전의 자리를 먼저 씁니다. 그래서 저장한 뒤에 손으로 옮겨 둔 창도 옮겨 둔 자리로 돌아갑니다. 그 기억이 없는 창은 저장한 자리로 갑니다.

처음 보는 모니터가 있거나 세팅을 쓴 지 12시간이 넘었을 때도 먼저 묻습니다.

화면이 잠겨 있으면 움직이지 않습니다. 마우스 버튼을 누르고 있으면 놓을 때까지 기다립니다.

규칙마다 막으려는 상황이 있습니다.

- 1분 안에 돌아오면 묻는 것은 케이블이 흔들릴 때 때문입니다. 구성이 왔다 갔다 하면 창도 연달아 움직입니다.
- 12시간 안에 돌아오면 직전 자리를 쓰는 것은 잠깐 자리를 비울 때 때문입니다. 돌아왔을 때 그날 만져 둔 배치가 남아 있어야 합니다.
- 세팅을 쓴 지 12시간이 넘으면 묻는 것은 오래 안 쓰던 세팅이 확인 없이 창을 옮기지 않게 하려는 것입니다.
- 처음 보는 모니터는 회의실 TV일 수도 있습니다. 그래서 바로 옮기지 않습니다.

## 실제로 뽑아 보니

12월 20일 밤부터 21일 새벽까지 노트북과 2560x1440 모니터 한 대로 직접 해 봤습니다.

먼저 자동 배치를 켜고 모니터를 꽂았습니다. 창이 모두 저장한 자리로 돌아왔고, "되돌리기" 배너도 떴습니다. macOS도 모니터를 꽂으면 창을 스스로 되돌리기 때문에, 창 위치만 봐서는 누가 옮겼는지 알기 어렵습니다. 이 배너를 보고 restage가 움직였다는 것을 확인했습니다.

다음에는 노트북 덮개를 닫았습니다. 노트북 화면에 있던 창 두 개가 몇 초 뒤 모니터의 왼쪽 절반과 오른쪽 절반으로 갔습니다. 덮개를 열자 노트북 화면의 양쪽 절반으로 돌아왔습니다.

모니터를 뽑았을 때는 차이가 더 잘 보였습니다. macOS는 1707x901이던 Zoom 창을 같은 크기 그대로 노트북 화면에 옮겨 놓았습니다. 몇 초 뒤 restage가 이 창을 1152x683으로 줄여 가운데에 놓았습니다. 모니터에서 차지하던 비율 그대로입니다.

마지막으로 restage가 그 모니터를 처음 보는 것처럼 기록을 지우고 다시 꽂았습니다. 이번에는 창을 옮기지 않고 적용할지 물었습니다.

이때 세로 모니터까지 연결한 세 화면 구성은 해 보지 못했습니다.

## 아직 안 되는 것

- 자동으로 움직이는 것은 스위치를 켠 세팅 하나뿐입니다. 그 세팅에 저장한 창만 옮깁니다.
- 다른 데스크탑(macOS의 가상 바탕화면)에 있는 창은 옮기지 못합니다. Apple이 공개하지 않은 기능까지 써 봤지만 오류도 없이 무시됐습니다.
- 저장한 것보다 모니터가 늘어나면 쓸 배치가 없습니다. 그 구성에서 한 번 저장해야 합니다.
- 집과 회사의 모니터가 둘 다 가로 한 대면 같은 구성으로 봅니다. 한 세팅에 서로 다른 배치를 둘 수 없습니다.
- 뽑기 직전의 자리는 restage를 끄면 잊습니다.

restage의 코드는 [GitHub](https://github.com/chakki-the-potato/restage)에 있습니다.',
  (SELECT id FROM categories WHERE slug = 'works'),
  'https://restage.chanhee.dev',
  'https://github.com/chakki-the-potato/restage',
  '2026.08 ~',
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), created_by, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM content_items
WHERE path = '/posts/works/restage/restage-windows-return';

INSERT INTO content_versions (
  id, content_item_id, revision_number, state, version_label, title, description, body_markdown,
  category_id, demo_url, repository_url, period,
  created_by, created_at, updated_at
)
SELECT
  'a94c3e17-8d25-4b6f-b7e0-1f6a2c9d4803', content_item_id, 2, 'draft', version_label, title, description, body_markdown,
  category_id, demo_url, repository_url, period,
  created_by, created_at, updated_at
FROM content_versions
WHERE id = 'e2b7d9c4-61a3-4f58-8b0d-93a7f1c5d802';
