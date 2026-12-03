# Archify 문서를 덱 본문에 넣기

Archify의 `finalize explainer`로 만든 독립 HTML을 `public/archify/<덱>/<이름>.html`에 둔다.
이 HTML은 사이트와 같은 출처에서 스크립트를 실행한다. 직접 생성하고 내용을 확인한 파일을 사용한다.
다시 편집할 작성 원본은 덱의 `_archify/_<이름>.archify.md`에 보관한다. 사이트 빌드에는 Archify 설치가 필요 없다.

일반 덱 페이지처럼 MDX에 제목·설명·검색 별칭을 적고 `_deck.mjs`의 `sidebar`에 등록한다.
페이지의 frontmatter에 `tableOfContents: false`를 넣는다. 그림 속 절은 독립 HTML에 있으므로 덱 페이지 목차에서 가리킬 수 없다.
첫머리의 결론 상자와 덱이 요구하는 용어 소개 다음에 컴포넌트를 넣는다.

```mdx
import ArchifyPage from '../../../components/docs/ArchifyPage.astro';

<ArchifyPage src="/archify/<덱>/<이름>.html" title="그림이 설명하는 주제" />
```

`src`는 사이트 루트 기준 경로다. 컴포넌트가 배포 경로를 붙이고 덱 테마와 본문 높이를 맞춘다.
페이지 검색에 필요한 용어는 MDX 본문이나 별칭에 쓴다. Pagefind는 iframe 안의 문장을 덱 페이지의 본문으로 수집하지 않는다.
내용을 갱신할 때는 작성 원본을 수정하고 같은 경로의 HTML을 교체한다.
