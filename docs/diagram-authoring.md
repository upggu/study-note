# AI용 계층형 다이어그램 작성 가이드

새 주제는 `src/content/docs/<덱>/_lessons/` 아래에 JSON으로 작성한다. 빌드하면 `/diagram/<덱>/<이름>/`이 자동 생성된다. 단계별 설명과 재생은 [학습 자료 작성 가이드](lesson-authoring.md)를 따른다.

## JSON만으로 시작하기

1. 먼저 독자가 확인할 관계를 한 문장으로 적고, 아래 [도서 검색 파일](#파일-구성)을 복사한다. 독립 화면에는 MDX가 필요 없다.
2. [모델 스키마](../schemas/isoflow-study.schema.json)로 각 배치를, [구조도 스키마](../schemas/diagram.schema.json)로 계층과 표시 설정을 확인한다. 편집기의 파일 패턴에 각각 `*.isoflow.json`, `*.diagram.json`을 연결한다.
3. 항목을 바꾸면 모델의 `items`, 뷰의 배치, 앵커, 배지, 같은 뷰의 수업을 함께 확인한다. `npm run check`는 새 덱도 자동 수집한다. [완성 화면](http://localhost:4321/diagram/examples/library/)과 비교한다.

빌드에서 Ajv가 같은 JSON Schema로 필수값과 자료형을 검사한다. Isoflow 파서는 편집기 모델과 참조를 확인한다.
ID 중복, 타일 충돌, 계층 순환과 파일 사이 참조는 엔진에서 추가로 확인한다. 편집기에서 내보낸 모델의 부가 필드는 유지할 수 있다.

## 본문에서 시작하기

간단한 관계, 순서도와 문서 안에서 읽을 흐름은 [D2](d2-authoring.md)를 쓴다.
독자가 계층을 열어 보거나 아이콘 위치를 따라가야 하면 구조도, 사건 전후의 상태와 전달 방향을 비교해야 하면 재생기를 쓴다.
대상 덱의 `_baseline.md`를 읽고 새 MDX를 [기존 규칙](content-authoring.md)에 따라 `_deck.mjs`에 등록한다.
검색할 핵심 질문과 설명은 본문에 남긴다. JSON에는 별도 사이드바 등록이 필요 없다.

```mdx
import DiagramPage from '../../../components/docs/DiagramPage.astro';
import LessonPage from '../../../components/docs/LessonPage.astro';

<DiagramPage deck="examples" scene="library-login" title="도서관 로그인 구성도" />

<LessonPage deck="examples" scene="library-login" title="도서관 로그인" />
```

같은 장면을 여러 번 넣어도 각 iframe의 단계와 배율은 독립적이다.
`<LessonPage>`와 `<DiagramPage>`는 단계를 바꾸거나 층을 펼치고 접을 때, 화면 폭이 바뀔 때 iframe 높이를 내용에 맞춘다.
본문과 독립 화면 모두 페이지 스크롤로 그림과 설명을 끝까지 읽을 수 있다. 확대하면 그림을 끌어 이동할 수 있다.
각 링크는 새 탭에서 `/diagram/examples/library-login/`와 `/playback/examples/library-login/`를 연다.
직접 렌더링하면 중첩 스크롤을 줄일 수 있지만 단계 해시와 스타일을 공유하므로 MDX에서는 iframe을 쓴다.
덱별 장면은 [scenes.ts](../src/components/demos/iso-lesson/study-diagram/scenes.ts)가 수집한다.
검증 자료는 [examples](../src/examples/_lessons/)에 두며 `examples`는 이 용도로 예약한 경로다.

## 파일 구성

한 층만 보여 줄 때는 뷰가 하나인 `<이름>.isoflow.json`만 두면 된다. [상품 조회](../src/examples/_lessons/product-query.isoflow.json)와 [도서관 로그인](../src/examples/_lessons/library-login.isoflow.json)이 이 방식이다.

여러 층을 연결하거나 표시 옵션을 지정할 때는 아래 구조를 쓴다. 같은 이름의 단일 파일이 있어도 구조 화면은 `.diagram.json`을 우선한다.

```text
src/content/docs/<덱>/_lessons/
  library.diagram.json
  library/
    overview.isoflow.json
    storage.isoflow.json
```

처음에는 아래 overview 파일만 `_lessons/library.isoflow.json`으로 저장해도 된다.
표시 옵션만 추가할 때는 그 파일을 유지하고 `library.diagram.json`에서 `details`를 생략한다.
계층이 필요해지면 아래처럼 루트 배치를 폴더로 옮기거나 기존 단일 파일을 첫 층으로 사용한다.
두 위치에 모두 있으면 구조도는 폴더 안의 파일을, 재생기는 단일 파일을 우선한다.
단일 파일이 없으면 `library.lesson.json`의 `view`에 해당하는 한 층을 재생한다.
구조도의 펼침 상태나 `viewOptions`는 재생기에 전달되지 않는다.

### library.diagram.json

```json
{
  "title": "도서 검색",
  "description": "검색 서버가 도서 목록을 조회한다.",
  "view": "overview",
  "details": [
    { "parentView": "overview", "target": "search", "view": "storage" }
  ],
  "notes": {
    "storage": { "text": "도서 목록에서 제목과 저자를 읽는다.", "href": "/", "label": "학습 노트" }
  },
  "viewOptions": {
    "overview": { "iconSize": 106 },
    "storage": { "labels": { "catalog": "제목과 저자" } }
  },
  "minimap": { "mode": "auto", "position": "bottom-right" }
}
```

### library/overview.isoflow.json

```json
{
  "title": "도서 검색",
  "icons": [
    { "id": "server", "name": "server", "url": "/isopacks/server.svg", "isIsometric": true },
    { "id": "laptop", "name": "laptop", "url": "/isopacks/laptop.svg", "isIsometric": true }
  ],
  "colors": [{ "id": "request", "value": "#285FF1" }],
  "items": [
    { "id": "reader", "name": "독자", "icon": "laptop" },
    { "id": "search", "name": "검색 서버", "icon": "server" }
  ],
  "views": [{
    "id": "overview", "name": "도서 검색",
    "items": [
      { "id": "reader", "tile": { "x": -2, "y": 2 } },
      { "id": "search", "tile": { "x": 2, "y": -2 } }
    ],
    "connectors": [{
      "id": "lookup", "description": "검색 요청", "color": "request",
      "anchors": [
        { "id": "start", "ref": { "item": "reader" } },
        { "id": "end", "ref": { "item": "search" } }
      ]
    }]
  }]
}
```

### library/storage.isoflow.json

```json
{
  "title": "검색 서버 내부",
  "icons": [{ "id": "server", "name": "server", "url": "/isopacks/server.svg", "isIsometric": true }],
  "colors": [],
  "items": [{ "id": "catalog", "name": "도서 목록", "icon": "server" }],
  "views": [{
    "id": "storage", "name": "검색 서버 내부",
    "items": [{ "id": "catalog", "tile": { "x": 0, "y": 0 } }],
    "connectors": []
  }]
}
```

`notes`는 현재 펼친 가장 깊은 층 아래에 표시된다. 설명만 필요하면 `text`만 둔다.
관련 본문 링크와 아이콘 URL은 `/starlight/`처럼 사이트 루트 기준으로 적는다.
외부 URL과 data URL은 그대로 유지된다. 장면을 복사할 때는 폴더와 설정 파일을 함께 복사한다.

## 계층과 좌표

- 각 파일의 유일한 `views[0].id`와 파일명 앞부분을 일치시킨다. `view`는 시작 뷰다. `details`는 생략할 수 있다.
- 세 번째 층을 추가하려면 `storage`의 `catalog`를 대상으로 새 관계를 넣고 해당 뷰 파일을 만든다. 한 대상에 하나의 하위 뷰만 연결한다. 같은 뷰 재사용, 순환, 도달할 수 없는 부모는 오류다.
- 뷰별 아이콘과 항목, 연결선을 해당 파일 안에서 모두 정의한다. 같은 항목 ID를 다른 뷰에서도 쓸 수 있다. 연결선의 처음과 끝은 서로 다른 항목을 참조한다.
- 타일의 `x + y`가 같으면 같은 행이다. `x - y`가 클수록 오른쪽, `x + y`가 작을수록 아래쪽이다. 한 타일에는 한 노드만 둔다. 자동 배치는 상품 조회 재생기와 같은 약 30°의 격자와 투영 비율을 사용한다. 아이콘이나 이름표가 겹치거나 최소 행 간격을 지정하면 필요한 행만 더 띄운다. 부모 좌표는 층 사이 점선에만 사용한다.
- 기본 아이콘과 Kubernetes, AWS, Azure, GCP 확장 팩의 SVG는 `/isopacks/<팩 아이콘 ID>.svg`로 참조한다. 아이콘 모음과 각 장면이 참조한 경로를 빌드한다. 기존 데이터 URL도 지원한다.

## 아이콘 고르기

[아이콘 모음](http://localhost:4321/icons/)에서 이름이나 ID를 검색하고 사용할 아이콘을 선택한다. 팩을 바꾸어도 선택은 유지된다. **선택한 JSON 보기**에서 복사한 배열을 모델의 `icons` 값에 넣고, 각 항목의 `icon`에 해당 ID를 쓴다. 기존 장면에 추가할 때는 배열 속 객체만 중복 없이 합친다. 예를 들어 EC2를 쓰려면 아래 두 필드를 모델에 넣는다.

```json
{
  "icons": [
    { "id": "aws-ec2", "name": "EC2 · 가상 서버", "collection": "AWS", "url": "/isopacks/aws-ec2.svg", "isIsometric": false }
  ],
  "items": [
    { "id": "web", "name": "웹 서버", "icon": "aws-ec2" }
  ]
}
```

- 구조도와 재생기 모두 `isIsometric: true`인 입체 아이콘은 원본 방향을 유지한다. `false` 또는 생략 시 타일 중심에서 바닥 격자와 같은 기울기로 투영한다. 입체 SVG를 직접 추가할 때는 `true`를 명시한다.
- `viewOptions.<뷰 ID>.badges`로 올리는 역할 배지는 항상 정면을 향한다. 독립 노드와 배지에 같은 평면 SVG를 쓸 수 있다.
- AI 작성 시 [추천 목록 JSON](http://localhost:4321/icons.json)에서 필요한 객체만 가져온다. SVG 경로는 이 사이트 기준이므로 다른 사이트로 옮길 때는 해당 SVG도 함께 제공한다.
- [src/icons.json](../src/icons.json)에 설치된 팩의 아이콘 ID와 표시 이름을 추가하면 다음 빌드부터 목록에 나온다. 팩 이름과 투영 여부는 `@isoflow/isopacks`에서 가져온다. 추천 목록에 없는 팩 아이콘도 기존처럼 장면에서 직접 참조할 수 있다.

편집은 [Isoflow 기본 편집기](http://localhost:4321/isoflow/)에서 할 수 있다. 원본 편집기의 기본 팩은 Isoflow, AWS, Kubernetes다.
모든 추천 팩은 아이콘 모음에서 선택할 수 있다. HTTP에서 자동 복사가 차단되면 선택된 텍스트를 직접 복사한다.

새 팩은 [icon-packs.ts](../src/components/demos/iso-lesson/study-diagram/icon-packs.ts)의 imports와 `packs`에 추가한다.
아이콘 ID가 기존 팩과 겹치지 않는지 확인한다. 직접 추가하는 SVG는 `src/icons/technology/<id>.svg`와
`technology`의 입체 여부, `src/icons.json`의 표시 이름을 함께 추가한다.
출처와 라이선스 고지를 갱신하고 `tests/icons.test.mjs`에서 팩 이름과 투영을 확인한다.

### Technology 팩

[기술 아이콘 모음](http://localhost:4321/icons/#technology)에서 필요한 아이콘을 선택해 `icons` 배열에 포함한 뒤 아래 ID를 `items[].icon`에 쓴다. 예를 들어 서버 위에 Keycloak 배지를 얹을 때는 `server`와 `keycloak`을 모두 포함하고 해당 뷰에 `"badges": { "auth-server": "keycloak" }`을 지정한다. 이 예시에서 `auth-server`는 서버 항목의 ID다.

| ID | 독립 노드 표시 | SVG 출처 |
| --- | --- | --- |
| `keycloak` | 바닥 투영 | [CNCF Artwork](https://github.com/cncf/artwork/tree/main/projects/keycloak/icon/color) · [로고 사용 지침](https://github.com/cncf/artwork/blob/main/LICENSE.md) |
| `postgresql` | 바닥 투영 | [Devicon v2.18.0](https://github.com/devicons/devicon/blob/v2.18.0/icons/postgresql/postgresql-original.svg) |
| `redis` | 원본에 이미 쌓인 블록의 원근감이 있어 입체로 표시 | [Devicon v2.18.0](https://github.com/devicons/devicon/blob/v2.18.0/icons/redis/redis-original.svg) |
| `nginx` | 바닥 투영 | [vscode-icons](https://github.com/vscode-icons/vscode-icons/blob/master/icons/file_type_nginx.svg) |

[원본 SVG](../src/icons/technology/)를 저장소에 포함해 외부 요청 없이 제공한다. [Devicon](../public/licenses/devicon.txt)과 [vscode-icons](../public/licenses/vscode-icons.txt)의 라이선스 고지를 함께 배포한다. 제품 로고는 학습 예시에서 해당 제품을 식별하는 용도로 사용한다.

## 같은 층의 연결선

구조도와 재생기는 모두 Isoflow 1.1.1의 `syncConnector`로 경로를 계산한다. 별도 라우팅 설정은 필요 없다. 아래는 상품 조회의 `storage`처럼 서버와 DB 사이에 경유 타일을 두는 예다.

```json
{
  "id": "storage",
  "description": "상품 DB 통신",
  "color": "query-path",
  "width": 7,
  "style": "SOLID",
  "anchors": [
    { "id": "from-server", "ref": { "item": "server" } },
    { "id": "bend", "ref": { "tile": { "x": 1, "y": 1 } } },
    { "id": "to-db", "ref": { "item": "db" } }
  ]
}
```

- `color`는 모델의 `colors[].id`를 참조한다. `width` 기본값은 10이고 `style`은 `SOLID`(기본), `DASHED`, `DOTTED` 중 하나다. 모바일에서 관리 요청이 너무 굵게 보이면 해당 연결선에 `"width": 4`를 지정해 본다.
- 첫 앵커와 마지막 앵커는 이 프로젝트에서 서로 다른 `ref.item`을 사용한다. 중간에는 정수 좌표 `ref.tile`, 항목을 따르는 `ref.item`, 같은 뷰의 다른 앵커를 참조하는 `ref.anchor`를 쓸 수 있다. 앵커 ID는 뷰 안에서 고유하게 정하고 순환 참조를 피한다. 노드를 옮겨도 고정 타일은 움직이지 않는다.
- 구조도에서는 노드와 모든 경로 타일에 같은 변환을 적용한다. 행 간격을 늘린 부분은 인접 행 사이에서 높이를 보간하므로 해당 구간의 기울기가 달라질 수 있다. 수동 투영도 경로와 설명 여백이 부족하면 전체가 함께 이동한다.
- 설명은 잘린 경로의 길이 중점을 기준으로 배치한다. 이름표, 아이콘, 내부 보기 버튼, 앞서 놓은 설명을 피할 공간을 찾고 뷰 경계를 늘린다. 매우 긴 설명은 전체 보기에서 작아지므로 짧게 줄이고 필요하면 `routeOffsets`로 조정한다.
- Isoflow는 다른 아이콘을 자동으로 피하지 않는다. 구조도는 경유점 없는 직선이 중간 아이콘과 충돌할 때만 단순 우회를 시도한다. 경유점이 있거나 복잡하게 교차하는 선은 아이콘 뒤에 가려질 수 있다. 이때 경유 타일을 추가하거나 옮기고 재생 화면에서도 확인한다. 재생기는 원본 경로를 따라 이동한다.
- [세 화면 비교](http://localhost:4321/compare/)에서 기본 화면과 변경 전 구조도는 캡처이고 C만 현재 JSON으로 그린다. 비교용 체크박스는 저장되지 않는다. [구현 조사 기록](isoflow-connectors.md)에 차이를 정리했다.

## 표시 옵션

### 층별 바닥

`.diagram.json`의 `floor.style`을 생략하면 `auto`가 적용된다. `viewOptions.<뷰 ID>.floor.style`로 한 층만 다르게 설정할 수 있다. 아래 예시는 첫 층에 기본 격자를 사용하고 `storage` 층의 바닥을 숨긴다.

```json
{
  "floor": { "style": "auto" },
  "viewOptions": {
    "storage": { "floor": { "style": "hidden" } }
  }
}
```

| 값 | 표시 방식 |
| --- | --- |
| `auto` | 첫 층은 `grid`, 두 번째 층부터는 `platform` |
| `grid` | 상품 조회 재생기와 같은 가장자리가 옅어지는 격자 |
| `platform` | 격자가 보이는 반투명 하늘색 바닥과 파란 테두리. 부모 노드의 선택 표시에서 바닥 윗변까지 옅은 색과 점선을 연결한다. |
| `hidden` | 격자와 바닥을 숨긴다. 노드, 연결선, 계층 점선은 유지한다. |

바닥 모양은 노드 좌표와 무관하게 바꿀 수 있다. `platform`에서는 윗변의 양 끝이 계층 점선의 도착점이다. `grid`와 `hidden`에서는 아래의 `projection` 옵션으로 도착점을 조정할 수 있다.

### 노드와 연결선

`viewOptions`의 키는 뷰 ID다. 각 뷰에서 다음 필드를 선택적으로 지정할 수 있다.

| 필드 | 의미 |
| --- | --- |
| `iconSize`, `iconSizes` | 양수 크기. 노드 ID별 값이 뷰 기본값보다 우선하며 둘 다 없으면 밀도로 계산한다. |
| `badges` | 노드 ID를 같은 파일의 아이콘 ID에 연결해 역할 배지를 겹친다. |
| `labels`, `labelColors`, `labelPositions` | 노드별 보조 설명, 이름 색상, 위치(기본 `above`, `below`, `right`). 위쪽 이름표는 뷰 항목의 `labelHeight`를 반영하며 아이콘과 겹치지 않게 최소 간격을 둔다. 상세 뷰가 있으면 보조 설명 자리에 내부 보기 버튼을 둔다. |
| `buttonPositions` | 내부 보기 버튼은 기본으로 아래에 둔다. 연결선과 겹칠 때 노드 ID에 `left`를 지정해 왼쪽으로 옮긴다. |
| `routeLabels`, `dashedLinks` | 연결선 ID별 보조 설명과 기존 점선 ID 배열. 새 연결선은 Isoflow의 `style`을 지정한다. `style`이 없을 때만 `dashedLinks`가 화살표 없는 파선을 적용한다. |
| `routeOffsets` | 연결선 ID별 `x`, `y`로 설명을, `labelX`, `labelY`로 보조 설명을 중점 기준 기본 위치에서 이동한다. |
| `minWidth`, `rowGap`, `textFont` | 최소 폭, 최소 행 간격(SVG 단위), 설명 글꼴. |
| `projection` | 수동 구도용 옵션. `x`, `y`는 투영 원점, `tileX`는 가로 간격이다. `tileY`를 생략하면 재생기 기울기에 맞춘다. 기존 `planeX`, `planeY`, `radius`는 상위 층에서 내려오는 점선 끝점의 중심과 가로 반경으로 사용한다. 자동 행 배치를 생략하므로 경계를 직접 확인한다. [Kubernetes 첫 층](../src/examples/_lessons/k8s-web.diagram.json)을 참고한다. |

`minimap.mode`는 기본 `auto`에서 두 층 이상을 펼치거나 그림이 잘리면 표시한다. `always`는 그림이 보이는 동안 항상 표시하고 `hidden`은 숨긴다. `position`은 `bottom-right`(기본), `bottom-left`, `top-right`, `top-left` 중 하나다. 노드와 겹치면 같은 쪽에서 위치를 조정하고 모바일에서 높이가 충분하면 그림 아래에 둔다. 같은 옵션을 학습 JSON 최상위에도 쓸 수 있다.

## 확인하기

1. Node.js 24 이상에서 `npm run check`로 테스트와 정적 빌드를 실행한다.
2. `npm run dev` 후 `/diagram/<덱>/library/`에서 내부 보기, 접기, 확대, 드래그, 전체 보기를 확인한다. 일반 휠은 스크롤하고 Ctrl 또는 Command와 휠을 함께 쓰면 확대한다. 전체 보기에서 한 손가락으로 문서를 스크롤한다. 두 손가락으로 확대하면 한 손가락으로 그림을 끌 수 있다.
3. 미니맵을 클릭하거나 표시 영역을 드래그한다. 키보드는 방향키와 Home, End를 지원한다. 좁은 화면에서 라벨과 버튼도 확인한다.

4. 배포 경로 처리도 바꿨다면 `npm run check:base`로 두 하위 경로를 검사한다. [브라우저 검사](verification.md#isoflow-화면)에서 상품 조회와 도서관 로그인을 확인한다.

## 자주 막히는 지점

오류의 덱과 장면으로 파일을 찾고 뷰 ID, 필드 경로, 문제의 값을 순서대로 대조한다.
예를 들어 `books/library.diagram.json`의 `viewOptions.overview.badges`에서 없는 노드를 가리키면
`library/overview.isoflow.json`의 `views[0].items`에서 키를, `icons`에서 값을 다시 찾는다.

- 모델의 뷰·아이콘·색상·항목 ID는 각 목록에서 고유해야 한다. 배치·연결선·앵커 ID는 뷰마다 검사한다. 서로 다른 연결선의 앵커도 한 뷰 안에서는 이름을 달리한다.
- 타일은 음수를 포함한 정수 좌표다. `projection`을 쓰면 유한한 `x`, `y`, 양수 `tileX`를 모두 적는다. `tileY`, `radius`, `minWidth`도 양수이고 `rowGap`은 0 이상이다.
- 재생기는 `labelHeight`를 생략하면 아이콘 상단에서 30만큼 위에 이름을 놓는다. 직접 지정하면 그 값을 쓴다. 긴 이름은 줄이고 설명은 본문에 둔다.

- `Expected a single view`가 뜨면 해당 층 파일에 뷰가 하나인지, 파일명과 ID가 일치하는지 확인한다.
- `Unknown detail target`은 부모 뷰의 `items`에 없는 ID다. `Repeated or cyclic view`는 각 층에 이르는 경로를 하나씩만 두면 해결된다.
- `Missing SVG`는 팩의 ID를, `Unknown badge`는 해당 배치의 icons 배열을 확인한다. 아이콘 URL에는 배포 폴더를 붙이지 않는다.
- 단계가 나타나지 않으면 같은 덱의 장면 이름, 수업 파일 확장자와 view ID를 확인한다. 긴 연결선 설명은 짧게 고치고 경유 타일과 이름표의 위치를 함께 확인한다.
