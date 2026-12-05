# 위키백과 탐험 개발 가이드

팀 프로젝트의 기준은 원래 루트 `index.html`의 위키백과 탐험이다. 잘못 병합된 PR #3은 PR #5에서 제거됐다. 이 탐험은 해당 확장 앱이나 루트 패키지 설정에 의존하지 않는다.

## 실행과 확인

Node.js 22 이상. 패키지 설치나 빌드는 필요 없다.

```sh
node scripts/serve-wiki.mjs
```

<http://127.0.0.1:8765/>은 행성계(홈화면)부터 보여 준다. 열린 행성을 누르면 `?planet=번호`로 탐험하고, 관심사를 입력해 출발한다. 외계인에 도착하면 정보창이 열린다. **위키백과 원문**은 오른쪽 보기 창(iframe, 새 탭 링크 함께), **이미지**는 위키백과 문서 이미지 격자(구글 이미지 새 탭 링크 함께)로 보여 준다. 정보창을 처음 연 외계인은 깨어나고 '만난 외계인'으로 센다(문서당 1번).

```sh
node scripts/check-wiki.mjs
for f in tests/*.mjs; do node "$f" || break; done
```

Windows PowerShell에서는 `Get-ChildItem tests\*.mjs | ForEach-Object { node $_.FullName }`.

루트가 ES 모듈을 사용하므로 `index.html` 더블클릭 대신 HTTP 서버로 실행한다. `src/package.json`은 Node 검사에서 이 폴더를 ES 모듈로 읽게 하는 선언이며, 루트 `package.json`이나 외부 패키지에 의존하지 않는다. GitHub Pages처럼 정적 HTTP 호스팅도 가능하지만 이번 작업에는 배포가 포함되지 않는다.

## 수정할 파일 찾기

| 수정 내용 | 파일 | 경계 |
| --- | --- | --- |
| 앱 시작·프레임 루프·모듈 연결 | `src/app.js` | 공통 연결부. 여러 PR에서 동시에 수정하지 않기 |
| 관심사 검색·요약·가족 고르기 | `src/content/wikipedia.js` | 검색·요약·링크 후보 필터·무작위 선택. 화면이나 좌표를 알지 않음 |
| 위키/이미지/보기 창 URL | `src/content/result-links.js` | 도착한 단어 → 외부 URL만 담당 |
| 첫 외계인·가족 외계인 놓기 | `src/journey.js` | `run`(관심사 → 첫 외계인), `extend`(가족을 새 외계인으로). 상태 액션·위키 연결만 사용. UI·카메라는 콜백으로 요청 |
| 정보창 내용 | `src/ui/story.js`, `styles/story.css` | 요약·원문·이미지·가족 3칸·실패/다시 불러오기. 열 때와 ↻마다 가족 재추첨 |
| 상태 변경·기존 저장 형식 | `src/core/state.js` | 변경 함수의 단일 소유자. 외부에서는 중첩 배열·노드까지 읽기 전용 |
| 구면 좌표·타일 계산 | `src/core/grid.js` | DOM에 의존하지 않는 수학 함수 |
| 픽셀 지구·외계인·캐릭터 그리기 | `src/world/renderer.js`, `styles/world.css` | 화면 투영과 픽셀 표현 |
| 따라다니는 작은 외계인·헬멧 색 | `src/world/followers.js` | 계급에 따른 수·색, 발자취. DOM 없음 |
| 카메라 회전·확대·추적 | `src/world/camera.js` | 읽기 전용 카메라 값과 전용 변경 함수 |
| 걷기·클릭 경로 계산 | `src/world/navigation.js` | 이동 규칙, 도착 콜백 |
| 클릭·드래그·휠 | `src/world/input.js` | 입력을 이동/카메라 명령으로 변환 |
| 루트 목록·힌트·상태 메시지 | `src/ui/panel.js`, `styles/panel.css` | 패널 표현 |
| 정보창 자리·도착 단어 라벨 | `src/ui/results.js`, `styles/results.css` | 도착 때 자동 열림, 외계인 클릭/Esc, 원문·이미지 버튼 |
| 정보창 하트·메모, 보기 창 | `src/ui/memo.js`, `src/core/interests.js`, `src/ui/viewer.js`, `src/content/images.js` | 메모 자동 저장, 원문 iframe·이미지 격자 |
| 행성계(홈화면)·행성별 저장·잠금 | `src/ui/home.js`, `src/core/planets.js`, `src/core/planet-map.js`, `styles/home.css` | 1번 행성은 예전 저장 키, 2·3번은 `키@번호` |
| 튜토리얼·무전·승진 통보·떠돌이·탐사 보고서 | `src/ui/mission.js`(연결), `tutorial.js`, `radio.js`, `wanderer.js`, `ending.js`, `styles/mission.css` | `core/events.js` 이벤트로 연결 |
| 계급·진행도·게이지·관심·메모 모아 보기 | `src/core/ranks.js`, `src/core/progress.js`, `src/ui/gauge.js`, `src/ui/collection.js` | 계급 필요 수는 `ranks.js`에서만 |
| 공통 색·글꼴·기본 컨트롤 | `styles/base.css` | 공통 스타일. 화면 전용 규칙을 넣지 않기 |
| 문서 뼈대·모듈 진입점 | `index.html` | 공통 HTML. 기능 구현 코드를 다시 넣지 않기 |

순서에 의존하는 전역 스크립트 대신 `import`/`export`를 사용한다. `app.js`가 실제 UI·카메라·탐험의 연결을 담당한다. `journey.js`는 UI나 렌더러를 import하지 않으며, DOM 없는 Node 테스트에서도 실행된다. 이동 도착 콜백과 관심 표시 UI도 `app.js`가 연결한다. 전역 키보드 이동·링크 열기는 사용하지 않는다.

## 상태 변경 규칙

`state`는 새 상태를 가리키는 읽기 전용 스냅샷이다. 배열 원소·배열 메서드·중첩 노드·캐릭터 좌표까지 동결되므로 `state.here = ...`, `state.route.push(...)`, `state.nodes[0].d = ...`는 ES 모듈에서 오류가 난다. 변경 후에도 이전 스냅샷 값은 유지된다. 렌더링은 읽기 전용 배열을 직접 인덱싱하며, 매 픽셀 Proxy를 거치지 않는다.

| 작업 | 사용할 함수 |
| --- | --- |
| 탐험 시작·단어 추가·완료 | `beginJourney`, `addJourneyNode`, `completeJourney` (외계인을 하나도 놓지 못하면 출발 직전 자리·루트로 되돌림) |
| 지금 위치에서 가족 외계인 놓기 | `beginExtension`, `finishExtension` |
| 이동 예약·다음 이동·위치 변경 | `queueWalk`, `nextWalkStep`, `stepTo`, `jumpTo` |
| 첫 접촉·깨우기·설명 보충 | `visitCurrent`, `awakenCurrentNode`, `updateNodeDescription` |
| 캐릭터 보간·화면 갱신 | `tickAnimation`, `requestRedraw`, `consumeRedraw` |
| 카메라 목표·회전·확대 | `focusCamera`, `rotateCamera`, `zoomCamera` (`world/camera.js`) |

새 상태 변경이 필요하면 담당자가 `state.js`에 의미가 분명한 함수를 추가한다. 임의 필드를 쓰는 공통 setter는 제공하지 않는다. 공유 상태 계약을 수정하는 PR은 조율이 필요하다.

## 의존 관계 검사

`node scripts/check-wiki.mjs`는 구문·HTML 검사와 함께 `scripts/architecture-wiki.mjs`의 아래 경계를 검사한다.

- `core` → `core`
- `content` → `core`, `content`
- `journey.js` → `core`, `content`
- `world` → `core`, `world`
- `ui` → `core`, `content`, `world`, `ui`
- `app.js` → 각 모듈을 연결

순환 참조와 경계를 넘는 import, 도메인 모듈의 직접 DOM 접근은 검사 실패다. 실행 중 상태 수정 방지는 동결된 스냅샷이 담당하며, 테스트는 실제로 금지된 쓰기가 실패하는지도 확인한다.

`createJourney`는 `onStart`, `onChange`, `onFocus`, `onArrive`, `onMessage`, `onFinish`를 받는다. 각 UI 구현은 이 콜백을 `app.js`에서 연결한다. 경로 테스트는 위키 응답과 시간 진행을 주입해 실제 애니메이션 대기 없이 성공·실패·재시도·중복 출발을 검사한다.

C 트랙 연결점: `createResults({onChoose,onFirstContact})`의 `onFirstContact(node)`는 정보창을 처음 연 외계인마다 한 번 불린다(진행도용). 이야기 창 안의 `#storyReaction`(`data-slot="reaction"`)은 다른 트랙이 채울 빈 자리다. 이벤트 이름과 외계인 데이터 모양은 팀 합의 후 맞춘다.

## 팀 작업과 PR

- 회의 분담: 이창윤은 리팩토링·위키 페이지·구글 결과, 권나연/이예령/정예원은 마지막 페이지 논의 후 한 명이 구현, 최주현은 발표.
- 이번 공통 파일 분리를 먼저 합친 뒤 각 기능 브랜치를 최신 `main`에서 시작한다. 분리 전 `index.html`을 기준으로 동시에 수정하면 이동된 코드와 충돌할 수 있다.
- 기능 PR에는 위 표의 담당 파일만 포함한다. 다른 담당자의 화면·스타일을 함께 정리하지 않는다. 공유 연결부를 수정해야 하면 먼저 파일과 변경점을 알린다.
- 마지막 페이지는 논의 결과가 확정된 뒤 자체 UI 모듈과 스타일 파일에 구현하고, 필요한 진입점만 `app.js`에 연결한다. 이번 변경은 마지막 페이지의 기능이나 디자인을 결정하지 않는다.
- 자동 검사는 이동·URL·저장 회귀를 확인한다. PR 설명에는 실제 브라우저에서 확인한 사용자 경로도 적는다. 모든 충돌을 없애는 구조는 아니며 같은 파일·같은 계약을 동시에 바꾸면 조율이 필요하다.

## 저장과 브라우저 회귀 확인

`src/core/state.js`는 기존 `webglobe3` 키와 `{c,n,r,t,h,g}` 형식을 유지하고 루트 정보(`cr`,`cs`,`j`)를 덧붙인다. 2·3번 행성은 `webglobe3@2`처럼 `@번호`를 붙인 키에 따로 저장한다(진행도 `umm.mission`, 관심·메모 `webglobe-interests-v1`도 같은 규칙, 튜토리얼 완료는 1번 기록 하나). 모듈 분리 자체가 저장 기록을 초기화하지 않는다. 저장은 같은 브라우저·같은 origin 단위이며, 포트를 바꾸면 별도 저장 공간으로 보인다.

1. 관심사 입력 → 출발 → 첫 외계인과 한 줄 설명 확인. 위키에 없는 단어면 팀 문구가 뜨고 캐릭터·루트는 그대로.
2. 도착하면 정보창이 자동으로 열림(닫은 뒤엔 외계인 클릭) → 요약·원문·이미지·가족 3개, 처음 열면 외계인이 깨어나고 만난 외계인 +1. Esc로 닫고 다시 열면 가족이 바뀜.
3. 가족 선택 → 새 외계인이 놓임 → 자동 이동이면 걸어가 도착, 꺼짐이면 클릭해서 이동해 도착 확인.
4. 원문·이미지는 보기 창에서 열림. 요청 실패 시 다시 불러오기.
5. 새로고침 → 위치·경로·방문 상태 복원 → 새 관심사 출발.
6. 드래그 회전·휠 확대, 좁은 화면의 두 버튼, 문서가 없는 입력과 네트워크 실패 후 재시도 확인.

## B 이동·조작 변경

- `world/input.js`: 왼쪽 클릭과 5px 이상 드래그 구분, 캔버스 위 휠, 포인터 취소 처리. 전역 키보드 바인딩 없음.
- `world/navigation.js`: 목적지는 밝혀진 칸·외계인(떨어진 섬 포함). 처음 만나러 가는 외계인과 길이 이어지지 않은 곳은 지금 자리에서 대원을 따라 곧장 가고(옛길을 타다가 가지 치지 않는다), 가 본 곳은 칠한 길 그대로 걷는다. 처음 밟는 빈 칸은 루트 색으로 칠한다.
- `core/state.js`: 남은 경로의 타일 수에 따라 이동 간격을 32~110ms로 조절. 좌표 보간은 경과 시간을 반영한다. 이동 저장은 250ms 지연하며 탭 숨김·페이지 종료 시 앱에서 즉시 저장한다.
- `world/camera.js`: 수동 회전 시 추적 해제, `resumeTracking`으로 재개(걷기 시작·'캐릭터로 돌아가기'). 자동 이동이 꺼져 있으면 새 외계인에 고정(`'lock'`). 스스로 줌하지 않는다.
- `core/interests.js`: `webglobe-interests-v1` 저장소 소유. 언어·제목별 하트/500자 메모 저장, 실패하면 기존 값을 유지한다. 기존 `webglobe3` 형식은 유지한다.
- `ui/memo.js`: 도착 단어의 하트와 메모. 메모는 입력하면 잠시 뒤 자동 저장되고, 정보창이 닫히거나 다른 외계인으로 바뀌거나 페이지를 떠날 때도 저장한다.
- 검색은 `ui/panel.js`에서 공백·100자 초과·중복 제출을 막고 한글 조합 중 Enter를 처리한다. 글자 수는 HTML maxlength와 동일하게 UTF-16 길이 기준이다.

검사:

위 「실행과 확인」의 전체 테스트 명령을 쓴다.

`wiki-controls`는 저장 실패/언어 구분, 수동 카메라 추적, 30/60Hz 카메라 보간, 경로 길이에 따른 이동 속도를 검사한다. DOM 어댑터로 실제 입력·검색·메모 이벤트 핸들러도 실행한다. 실제 브라우저의 화면 배치·조작감 검사를 대신하지 않는다.

## 가족 관련도 데이터

한국어 위키백과 2026-11-01 덤프의 본문 문서를 문서 ID로 연결한다. 넘겨주기는 본문 ID로 통합하고, 동음이의·없는 문서와 기존 가족 후보 규칙이 제외하는 숫자·날짜·목록 링크는 플레이 후보에서 제외한다. 데이터는 `data/family/ko`에 들어가며, 배포할 때 게임의 다른 정적 파일과 함께 제공한다. 페이지 ID별로 해당 파일 하나만 읽는다.

- 자료 위치: `https://dumps.wikimedia.org/kowiki/20261101/`. `pages-articles.xml.bz2`, `page_props.sql.gz`, `pagelinks.sql.gz`, `linktarget.sql.gz`, `md5sums.txt`를 작업 폴더에 `kowiki-latest-` 접두어로 둔다. 스크립트가 고정된 스냅샷의 해시를 대조한다.
- Python 3에서 `scripts/prepare-family-dump.py catalog <작업 폴더>` 다음 `scripts/prepare-family-dump.py links <작업 폴더>`를 실행하면 본문 목록과 연결 목록이 생성된다.
- 로컬 모델 `Xenova/multilingual-e5-small`의 q8 파일과 `@huggingface/transformers` 3.8.1이 필요하다. 제목과 문서 도입부를 최대 64토큰까지 사용한다. `node scripts/build-family-scores.mjs build <작업 폴더> data/family <transformers.node.mjs 경로> <모델 캐시 경로>`로 계산한다. 같은 목록에서 중단된 임베딩은 저장된 파일에서 이어 간다. `verify <작업 폴더> data/family`로 모든 플레이 링크의 누락·중복, 점수 범위와 정적 파일 크기를 검사한다.
- 도입부를 다시 뽑을 때는 `prepare-family-dump.py leads <기존 작업 폴더> <새 작업 폴더>`를 사용한다. 새 폴더에서도 같은 `links.ndjson`을 사용하고, 위 `build` 명령의 마지막에 기존 작업 폴더를 넘기면 제목과 도입부 내용이 같은 문서의 기존 임베딩을 재사용한다. `python tests/family-intro.py`로 정보 상자·목록·표가 도입부에 섞이는 회귀를 검사한다.
- 관련도는 E5 의미 유사도, 원문 안의 공동 등장, 정의·분류·도구 등 관계를 가리키는 표현을 합산한 탐험 기준이다. 출발·도착 문서의 정제된 도입부가 상대 제목을 직접 언급하는 경우도 맥락과 관계에 반영한다. 배치 목표는 4~12칸이고, 카드에는 실제 이동 칸 수에 해당하는 km가 표시된다. 목적지나 기존 외계인과 충돌할 때는 가장 가까운 이동 가능 거리를 택한다.
- 현재 관련도 데이터에 없는 문서나 영어 문서는 기존 실시간 가족 검색으로 이어진다. 게임은 임베딩 모델이나 AI API에 접속하지 않는다. 위키 검색과 원문·요약 조회는 기존 위키 API를 쓴다.
- 첫 탐험에서 새로 밝힌 가족 경로의 타일 8칸마다 계급에 탐사 1점을 더한다. 만난 외계인 수는 별도로 표시하며 기존 행성 저장에서 점수가 없으면 예전 계급이 유지된다.
