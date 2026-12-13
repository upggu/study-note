# Isoflow Implementation Plan

**Goal** 덱별 JSON으로 구조도와 학습 재생기를 함께 만든다.

**Architecture** Astro 정적 경로에서 JSON을 수집하고 SVG를 렌더링한다.
본문은 iframe으로 각 화면을 격리한다.

**Tech Stack** Node 24, Astro 7.3.8, Isoflow 1.1.1, TypeScript

**Spec** [설계](../specs/2026-12-13-iso-diagrams-design.md)

## Global Constraints

기존 SSO JSON, 단계 해시, integration 순서를 유지한다. 참조 저장소에 쓰거나 의존하지 않는다.

## Review Focus

동명 장면, 잘못된 상세 대상, 역방향 응답, 중첩 base, 반복 삽입을 각각 확인한다.

### Task 1. 장면과 엔진

- [ ] tests/에 경로와 계층 테스트를 옮기고 덱 충돌과 누락 검사를 추가한다.
- [ ] src/components/demos/iso-lesson/study-diagram/에 공통 모듈과 덱 로더를 구현한다.
- [ ] src/examples/_lessons/에 두 예제를 두고 npm test로 확인한다.

### Task 2. 화면과 도구

- [ ] src/pages/{diagram,playback}/[deck]/[scene].astro에서 공통 로더를 사용한다.
- [ ] src/components/docs/에서 DiagramPage와 LessonPage의 iframe과 링크 처리를 공유한다.
- [ ] src/pages/에 icons, isopacks, isoflow, compare를 추가하고 일반 페이지의 요청을 확인한다.

### Task 3. 작성과 확인

- [ ] docs/의 구조도, 연결선, 수업 가이드에 완전한 예제와 경로를 연결한다.
- [ ] npm run check와 npm run check:base에서 빌드와 링크 검사가 통과하는지 확인한다.
- [ ] Playwright에서 반복 삽입과 단계 선택, 정지, 응답, 확대와 모바일 조작을 검사한다.
