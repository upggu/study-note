# AI용 학습 자료 작성 가이드

구조 탐색과 내부 보기는 [계층형 다이어그램 작성 가이드](diagram-authoring.md)를 참고한다. 한 뷰짜리 배치 파일은 같은 이름의 구조 화면에서도 자동으로 열린다. 학습 JSON에 선택적으로 `minimap`을 설정할 수 있다.

새 자료의 산출물은 `src/content/docs/<덱>/_lessons/<이름>.isoflow.json`과 `src/content/docs/<덱>/_lessons/<이름>.lesson.json`이다. 같은 이름의 두 파일을 두면 빌드 시 `/playback/<덱>/<이름>/`이 생성된다. 전체 예시는 [상품 조회 배치](../src/examples/_lessons/product-query.isoflow.json)와 [상품 조회 학습 시나리오](../src/examples/_lessons/product-query.lesson.json)를 함께 읽는다.

[수업 스키마](../schemas/lesson.schema.json)를 `*.lesson.json`에 연결한다. 미니맵 정의를 공유하므로
[구조도 스키마](../schemas/diagram.schema.json)도 같은 폴더에 둔다.
독립 화면은 JSON만 있으면 열린다. 본문과 덱 사이드바는 [본문 삽입 규칙](diagram-authoring.md#본문에서-시작하기)을 따른다.

## 1. 배치에서 참조할 ID 확인하기

Isoflow 모델의 `views`에서 사용할 뷰를 골라 `id`를 기록한다. 그 뷰의 `items[].id`가 학습 사건의 `target` 후보이고, `connectors[].id`가 `link` 후보이다. 연결선의 첫 앵커와 마지막 앵커에서 각각 `ref.item`을 확인하면 기본 전달 방향을 알 수 있다. 아이콘, 좌표, 연결선 경로는 Isoflow 모델에서 관리한다. [연결선 작성법](diagram-authoring.md#같은-층의-연결선)에 따라 중간 앵커와 선 스타일을 지정할 수 있다. 재생 시 점선 간격과 무관하게 패킷은 전체 경로를 따라 움직인다.

## 2. 학습자가 볼 사건 순서 작성하기

`title`은 자료 제목, `view`는 선택한 뷰 ID이다. `steps`의 각 항목에는 고유한 `id`, 화면에 표시할 `title`, 순서대로 재생할 하나 이상의 `events`를 둔다. 특정 단계에서 시작하려면 `initialStep`에 해당 단계 ID를 쓴다. 기본값은 첫 단계이다.

| 보여줄 내용 | 작성할 사건 |
| --- | --- |
| 새 노드 등장 | `reveal`에 `target`을 지정한다. 해당 노드는 첫 등장 전까지 숨겨지고 이후 단계에서도 보인다. |
| 이미 보이는 노드 강조 | `focus`에 `target`을 지정한다. `reveal` 대상으로 선언하지 않은 노드는 처음부터 보인다. |
| 두 노드 간 데이터 전달 | `transfer`에 `link`와 전달 값 `label`을 적는다. `arrival`에는 도착 후 무엇이 달라졌는지 쓴다. 양 끝 노드는 이 시점에 보여야 한다. |

도서관 로그인처럼 전체 구조를 처음부터 보여줄 수업은 학습 JSON 최상위에 `"showAllNodes": true`를 둔다. 이때 모든 노드와 연결선이 계속 보이고, `reveal`은 해당 사건의 대상에만 내려앉는 효과를 준다.

다음은 상품 조회 배치와 함께 쓸 수 있는 완전한 학습 JSON 예시다. 조회와 결과 반환은 학습자가 한 번 선택하면 이어서 재생되는 한 단계로 묶었다.

```json
{
  "title": "상품 DB 왕복",
  "view": "product-query",
  "steps": [
    {
      "id": "lookup",
      "title": "상품 조회와 결과 반환",
      "events": [
        { "type": "focus", "target": "server" },
        { "type": "reveal", "target": "db" },
        { "type": "transfer", "link": "storage", "label": "상품 조회 요청" },
        { "type": "transfer", "link": "storage", "direction": "reverse", "label": "결과 행", "arrival": "웹 서버가 상품 목록을 받았습니다." }
      ]
    }
  ]
}
```

`direction`의 기본값은 `forward`이다. 응답이 같은 선을 되짚으면 `reverse`를 사용한다. 낙하, 강조 링, 경로 강조와 수신 효과는 공통 재생기가 적용한다. 사건 ID는 자동 생성되므로 보통 단계 ID만 작성하면 된다.

단계 ID와 사건 ID는 한 수업에서 겹치지 않아야 한다. 첫 사건은 단계 ID로 재생하며 별도 ID를 쓰지 않는 편이 좋다.
둘째 사건부터 생략한 ID는 `lookup-2`처럼 단계 ID와 순서로 만든다. 이 이름도 다른 단계와 사건에 쓰지 않는다.
`focus`와 `reveal`은 `target`을, `transfer`는 `link`와 `label`을 요구한다. 전달 방향은 전달 사건에서만 지정한다.

## 3. 결과 확인하기

Node.js 24 이상에서 의존성이 준비되면 `npm run check`를 실행한다. 빌드가 `unknown target` 또는 `unknown connector`로 실패하면 선택한 뷰의 ID를 대조한다. `hidden connector endpoint`가 나오면 양 끝 노드의 첫 `reveal`이 전달보다 앞서는지 확인한다.

`npm run dev`로 실행해 `/playback/<덱>/<이름>/`을 연다. 중간 단계를 바로 선택해도 필요한 노드가 보이는지, 왕복 방향과 도착 설명이 맞는지, 다시 보기에서 같은 순서로 재생되는지 확인한다.

## 참여자 관점 표시

학습 JSON의 `perspectives`에 노드 ID와 첫 장면의 상태를 지정하면 ‘지금 각자가 아는 것’ 패널이 생긴다. 예를 들어 `"perspectives": {"browser": "아직 서비스를 방문하기 전이다."}`로 시작하고, 쿠키가 도착하는 사건에 `"knowledge": {"browser": "서비스 세션 쿠키를 받았다."}`를 추가한다. 전달 중에는 이전 상태를 유지하며 도착하면서 갱신된다. 중간 단계를 직접 선택해도 앞선 상태가 반영된다.

사건의 `questions`에는 이번에 보여줄 참여자 ID와 그 참여자의 질문을 적는다. 예를 들어 `"questions": {"browser": "다음 요청을 어디로 보내야 하지?"}`는 브라우저의 질문과 상태만 표시한다. 답은 전달 중에는 직전 상태를, 도착 후에는 해당 사건의 `knowledge`를 사용한다. 이후 사건에서 다시 등장한 참여자는 누적된 상태에서 이어진다. 질문을 생략한 사건은 등록한 모든 참여자의 상태를 표시한다.

도서관 로그인처럼 한 번호의 설명을 고정하려면 단계에 `summary`를 쓴다. 단계 설명과 전달 순서는 번호를 선택할 때 함께 표시되고, 참여자별 질문과 상태는 다이어그램 아래 정보 상자에 표시된다. 로그인 전 역할처럼 동시에 읽을 설정은 단계에 `"presentation": "static"`을 지정하고 참여자마다 `focus` 또는 `reveal` 사건을 작성한다. `reveal` 대상은 단계에 진입할 때 함께 내려앉는다. 이때 대상들을 함께 강조하고 모든 설정을 반영한 상태를 보여준다.

사건의 `speech`는 전달자의 말풍선이다. 등장과 강조 사건에서는 대상 노드에 표시한다.
단계의 `addressExamples`는 `[{"label":"서비스","url":"https://app.example/"}]`처럼 설명에 표시할 주소 목록이다.
[도서관 로그인](../src/examples/_lessons/library-login.lesson.json)에서 정적 단계와 말풍선, 참여자 질문을 확인한다.

## 기존 배치 재사용

[도서 검색](diagram-authoring.md#파일-구성) 예제 옆에 아래 내용을 `library.lesson.json`으로 저장한다.
첫 층만 재생하며 구조 탐색은 모든 층을 유지한다. 두 화면을 넣는 방법은 [본문에서 시작하기](diagram-authoring.md#본문에서-시작하기)를 따른다.

```json
{
  "title": "검색 요청과 응답",
  "view": "overview",
  "steps": [{
    "id": "search",
    "title": "도서 검색",
    "events": [
      { "type": "transfer", "link": "lookup", "label": "검색어" },
      { "type": "transfer", "link": "lookup", "direction": "reverse", "label": "도서 목록" }
    ]
  }]
}
```

특정 단계는 `/playback/<덱>/library/#library-playback-search`처럼 연다.
두 번째 이후 사건 ID를 지정하면 그 사건이 속한 단계부터 시작한다. 동작 줄이기를 켜면 단계의 최종 상태를 표시한다.
