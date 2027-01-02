# AI can do art too.

브라우저가 실시간으로 그리는 비주얼 작품을 모은 전시 페이지.

**https://kjh-code.github.io/visuals/**

## 새 작품 올리기

1. GitHub에서 [`works`](works) 폴더를 연다.
2. **Add file → Upload files**로 HTML 파일을 끌어다 놓는다.
3. **Commit changes**를 누른다.

나머지는 자동이다. GitHub가 작품을 직접 실행해서 영상과 대표 그림을 찍고, 사이트를 다시 올린다. 가장 최근에 올린 작품이 첫 화면의 대표작이 된다.

- 무거운 WebGL 작품은 촬영에 10~20분쯤 걸린다. 진행 상황은 [Actions](../../actions) 탭에 나온다.
- **파일 이름이 주소가 된다.** `pearl.html` → `/visuals/pearl/`. 같은 이름으로 올리면 예전 작품을 덮어쓰니 `surprise.html` 같은 이름은 바꿔서 올린다.
- 화면에 나오는 제목은 HTML의 `<title>`이다.
- HTML 파일 하나로 완성된 작품이 기본이다. 큰 영상이나 음악이 있으면 `works`에 작품과 이름이 같은 폴더를 만들어 넣고(`works/ouroboros/film.mp4`), HTML에서는 `ouroboros/film.mp4`로 부른다.
- 영상 파일을 트는 작품은 자동 촬영이 안 된다(가짜 시계가 영상은 못 넘긴다). `previews`에 영상·그림·json을 직접 만들어 같이 올린다.
- 지우려면 `works`에서 그 파일을 지운다.

## 설명 달기 (안 해도 된다)

[`works/notes.json`](works/notes.json)에 파일 이름(`.html` 빼고)으로 적는다. 필요한 것만 쓰면 된다.

```json
"pearl": {
  "ko": "한국어 설명",
  "en": "English description"
}
```

| 이름 | 뜻 |
|---|---|
| `ko`, `en` | 격자에 나오는 설명. 하나만 쓰면 두 언어에 같이 나온다 |
| `title` | 화면에 나올 제목을 바꾼다 |
| `line` | 작품 속 문구를 직접 적는다 (안 적으면 화면에서 읽는다) |
| `medium` | 작품 이름 밑의 재료 표시를 직접 적는다. 예: `"Blender, WebGL"` |
| `scrub` | 대표작일 때, 스크롤로 감을 영상 구간(초). 예: `[2.6, 12]`. 구간이 짧을수록 천천히 감긴다 |
| `watch` | 대표작일 때, 화면에 멈춰서 영상이 감기는 스크롤 길이(화면 높이의 몇 배). 기본 `2.2`. 길수록 천천히 감긴다 |
| `capture` | 촬영 설정. 아래 표 |

촬영 결과가 마음에 안 들 때 `capture`에 적는다. 바꾸면 그 작품만 다시 찍는다.

| 이름 | 기본값 | 뜻 |
|---|---|---|
| `seconds` | `16` | 영상 길이 |
| `poster` | 자동 | 대표 그림으로 쓸 순간(초) |
| `loop` | 자동 | 카드에서 재생을 시작할 순간(초) |
| `clicks` | `[3, 3.9, 4.6]` | 화면을 누르는 순간들. 누르면 안 되는 작품은 `[]` |
| `sweep` | `[11.4, 14.2]` | 마우스로 휘젓는 구간. 필요 없으면 `null` |
| `query` | 없음 | 작품 주소 뒤에 붙일 값 |

## 내 컴퓨터에서 보기

```
npm install
npm run dev        # http://localhost:4173/visuals/
npm run capture    # 새 작품 촬영 (ffmpeg 와 npx playwright install chromium 필요)
npm test
```

## 구조

- `works/` 작품과 설명
- `previews/` 자동으로 찍은 영상·그림 (손대지 않는다)
- `site/` 전시 페이지의 화면
- `tools/` 촬영과 빌드. 가짜 시계(`virtual-clock.js`)로 시간을 한 칸씩 넘기며 찍어서, 그래픽카드가 없는 GitHub 서버에서도 영상이 끊기지 않는다
- `.github/workflows/pages.yml` 올릴 때마다 도는 자동화

글꼴: Libre Franklin, Pretendard (둘 다 SIL Open Font License 1.1)
