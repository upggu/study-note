# Isoflow 1.1.1 연결선 비교

[비교 화면](http://localhost:4321/compare/)의 A는 같은 JSON을 React `Isoflow`에 `initialData={{ ...model, fitToView: true }}`, `editorMode="NON_INTERACTIVE"`로 전달해 Chrome에서 캡처했다. 주변 빈 격자는 잘라냈다. B는 변경 전 구조도에서 해당 층만 꺼낸 캡처다. A와 B는 `public/compare/`에 고정되어 이후 JSON 변경을 반영하지 않는다. C는 현재 `DiagramRenderer`가 생성하는 SVG다. 화면별로 배율이 다르므로 꺾임과 상대 위치를 비교한다.

## 설치본에서 확인한 동작

근거는 `node_modules/isoflow/dist/`의 `index.js`, `standaloneExports.js`, `schemas/connector.d.ts`, `types/isoflowProps.d.ts`와 브라우저 SVG다. 번들에서 아래 식별자와 상수를 검색하면 확인할 수 있다.

| 항목 | Isoflow 기본 동작 | 공통 구조도 |
| --- | --- | --- |
| 경로 | `syncConnector`가 앵커를 좌표로 해석하고 모든 앵커의 경계에 한 타일씩 더한 격자에서 연속한 앵커 쌍마다 `AStarFinder`를 실행한다. `Heuristic.manhattan`과 `DiagonalMovement.Always`를 쓴다. 다른 노드나 라벨은 격자를 차단하지 않는다. | 재생기와 같은 [buildLayout](../src/components/demos/iso-lesson/study-diagram/isoflow.ts)을 사용한다. 원래 구조도는 두 끝점 사이 직선과 자체 우회만 사용해 중간 앵커를 생략했다. |
| 투영 | 타일 중심을 연결한다. 한 축만 이동하면 화면에서 약 ±30.06°, 두 축이 같은 양으로 움직이면 수직, 반대면 수평이다. 앵커 쌍의 결과를 이어 붙여 경계 타일이 반복될 수 있다. | `rectangle.from - tile`로 복원 후 노드와 같은 투영을 적용한다. 중복점과 직선 위 중간점만 정리한다. 행 보정과 제한적인 직선 우회는 [layoutFloor](../src/components/demos/iso-lesson/study-diagram/detail-layout.ts)가 담당한다. |
| 선 | 투영 전 타일 한 변은 100이다. SVG `polyline` 두 개를 함께 투영한다. 흰색 하단선은 굵기 1.4배, 불투명도 0.7이다. 상단선은 지정 색을 `darken(1).saturate(1)` 처리한다. 기본색은 처리 전 `#a5b8f3`이다. 양 끝과 꺾임은 round이고 별도 곡선 보간은 없다. | 투영된 SVG에서 JSON 굵기와 원색을 그대로 사용한다. 흰색 하단선과 둥근 끝을 적용한다. 기본 화면의 투영에 따른 굵기 변화는 없다. |
| 패턴 | 기본 굵기 10, 기본 실선이다. 파선은 굵기의 2배씩 칠하고 비운다. 점선은 길이 0, 간격 1.8배에 둥근 끝을 쓴다. | 같은 비율을 쓴다. 재생기에서는 `pathLength=1`을 고려해 간격을 정규화하고 강조 궤적은 독립적으로 유지한다. |
| 방향 | 평상시 시작 원은 없다. 선택 시 앵커 핸들이 보인다. 타일이 둘 이상이면 끝에서 두 번째 타일에 흰 테두리의 검은 삼각형을 놓고 마지막 이동 방향으로 돌린다. 스키마에 화살표 전환 필드는 없다. | 시작 원을 없애고 아이콘 앞에서 선을 줄여 도착 방향을 선 색으로 표시한다. 공간이 짧거나 기존 `dashedLinks`만 적용되면 삼각형을 생략한다. 재생기는 사건별 정방향과 역방향을 유지한다. |
| 설명과 순서 | 연결선은 배열 역순으로 그리고 텍스트 상자, 연결선 설명, 노드 순으로 쌓는다. 설명은 `floor(tiles.length / 2)` 타일에 흰 라벨로 표시한다. | 선과 설명 뒤에 노드와 배지를 놓는다. 경로 길이 중점 근처에 설명을 분리해 놓고 필요하면 저자가 옮긴다. |

`standaloneExports`는 스키마와 리듀서를 제공한다. 개별 연결선 React 렌더러는 공개하지 않는다. 전체 화면은 편집 없이 `NON_INTERACTIVE` 또는 `EXPLORABLE_READONLY`로 사용할 수 있다. 이 프로젝트는 정적 SVG, 계층 탐색과 패킷 재생을 유지하기 위해 경로 계산만 재사용한다.

## 화면별 관찰

- 상품 조회의 `client`는 대각선이다. `storage`는 타일 (1, 1)에서 꺾인다. A와 C에서 이 꺾임이 보이고 B는 수평이다. Chrome에서 A의 `client`는 굵기 7과 9.8의 선 두 개로 나타났다.
- [도서관 로그인](http://localhost:4321/compare/#library-login)은 현재 구조도와 재생기를 함께 보여 준다. `verify`가 (5, 5)를 거쳐 회원 시스템으로 가며 응답은 같은 선을 거꾸로 따라온다.
- Kubernetes의 `http`, `bind`, `persist`, `forward`는 수평이고 `reconcile`은 수직이다. 경로 자체는 같다. A의 클러스터에서 이름표가 서버에 가려지고 관리 요청에서는 설명과 화살표가 가깝다. C는 기존 이름표와 배지를 유지한다. 굵기를 생략한 요청은 10이므로 비교 화면의 4 단위 미리보기와 비교할 수 있다.

## 경로 오류를 고칠 때

한 뷰에서 연결선 ID가 겹치면 Isoflow가 앞선 연결선의 경로를 다시 찾을 수 있다. 엔진은 경로 계산 전에 중복을 거부한다.
[모델 스키마](../schemas/isoflow-study.schema.json)의 `anchors`를 따라 양 끝에 서로 다른 배치 항목을 쓴다.
중간 앵커에는 `item`, `tile`, `anchor` 중 하나만 둔다. 소수 좌표는 정수 타일로 옮기고 같은 뷰의 앵커를 참조할 때는 순환을 끊는다.
