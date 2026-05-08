# TouchDesigner + Claude Code MCP 연결 가이드

Claude Code(또는 Claude Desktop)에서 채팅으로 TouchDesigner 노드를 직접 만들고 조작할 수 있게 해주는 브릿지입니다.

## 구조

```
Claude  ←MCP(stdio)→  td-mcp-server (Node.js)  ←WebSocket(localhost:9980)→  TouchDesigner
```

---

## 사전 준비물

- **TouchDesigner** (비상업 무료 버전 OK)
- **Node.js 18+** — https://nodejs.org/ 에서 LTS 다운로드
- **Claude Code** (CLI) 또는 Claude Desktop — MCP 지원 버전

---

## 설치 (3단계)

### 1단계: 폴더 받기 + 의존성 설치

1. 이 `td-mcp-server/` 폴더를 원하는 위치에 압축 해제
   - 추천 경로: `C:\tools\td-mcp-server\` 같은 짧은 영문 경로 (한글 경로 피하기)
2. 그 폴더에서 **터미널/PowerShell** 열기 (폴더 안에서 Shift+우클릭 → 터미널 열기)
3. 의존성 설치:
   ```
   npm install
   ```
   - 1~2분 정도 걸림. `node_modules/` 폴더가 자동 생성됨

### 2단계: Claude Code에 MCP 서버 등록

Claude Code 사용 시 (CLI):
```
claude mcp add touchdesigner -- node "C:/tools/td-mcp-server/index.js"
```
경로(`C:/tools/td-mcp-server/index.js`)는 본인이 압축 푼 위치에 맞게 변경.

또는 직접 설정 파일 편집:
- 위치: `~/.claude.json` (Windows: `C:\Users\<이름>\.claude.json`)
- 추가 내용:
  ```json
  {
    "mcpServers": {
      "touchdesigner": {
        "command": "node",
        "args": ["C:/tools/td-mcp-server/index.js"]
      }
    }
  }
  ```

Claude Desktop의 경우 `claude_desktop_config.json`에 같은 형식으로 추가.

설정 후 **Claude 재시작**.

### 3단계: TouchDesigner 측 셋업

1. TouchDesigner 실행, 프로젝트 만들거나 열기
2. 메인 네트워크에서 **Tab** 키 → `Web Server DAT` 검색해 추가
3. **Web Server DAT** 파라미터:
   - **Active**: `On`
   - **Port**: `9980`
4. **Text DAT** 추가 (Tab → `Text DAT`)
5. 그 Text DAT 더블클릭 → 옆 폴더의 `td_websocket_handler.py` 내용 **전체 복사 → 붙여넣기**
6. **Web Server DAT** 선택 → **Callbacks DAT** 파라미터 클릭 → 방금 만든 Text DAT 이름 입력 (예: `text1`)
   - 또는 그 Text DAT 노드를 마우스로 끌어와서 Callbacks DAT 필드에 드롭
7. TouchDesigner **저장** (Ctrl+S)

---

## 작동 확인

Claude 채팅창에서:
```
TouchDesigner에 연결됐어?
```

성공이면 Claude가 `td_get_info` 도구를 호출해서 FPS, 프레임, 오퍼레이터 목록을 보여줍니다.

---

## 사용 가능한 도구

| 도구 | 설명 |
|------|------|
| `td_get_info` | 프로젝트 정보 (FPS, 프레임, 루트 오퍼레이터 목록) |
| `td_set_parameter` | 파라미터 설정 (위치, 회전, 스케일 등) |
| `td_get_parameter` | 파라미터 값 읽기 |
| `td_run_script` | Python 코드 실행 (가장 강력) |
| `td_create_op` | 오퍼레이터 생성 |
| `td_connect` | 오퍼레이터 연결 |
| `td_delete_op` | 오퍼레이터 삭제 |
| `td_list_children` | 자식 오퍼레이터 목록 |

### 예시 대화

```
"현재 어떤 오퍼레이터가 있어?"
→ td_get_info / td_list_children 호출

"/project1/geo1 큐브 위치를 x=3, y=2로 옮겨줘"
→ td_set_parameter

"노이즈 텍스처 만들어서 화면에 띄워봐"
→ td_create_op (noiseTOP) → td_connect → out1
```

---

## 트러블슈팅

| 증상 | 원인 / 해결 |
|------|---|
| `Not connected to TouchDesigner` | TD가 켜져 있지 않거나 Web Server DAT가 Active 아님 |
| 명령 보냈는데 응답 없음 (timeout) | Callbacks DAT 필드가 비어있거나 잘못된 DAT 가리킴. 핸들러 코드 들어간 Text DAT 이름이 정확히 들어갔는지 확인 |
| `feedback1: Not enough sources specified` 같은 TD 에러 | TD 노드 자체 에러. 노드별로 입력 연결 확인 |
| Claude가 도구 자체를 못 봄 | MCP 등록이 안 됨. `claude mcp list`로 확인. 등록 후 Claude 재시작 필수 |
| 한글 경로/한글 텍스트 파일 깨짐 | 가능하면 영문 경로에 두기. UTF-8 BOM 없는 파일이어야 함 |

### 포트 변경

기본 9980에서 다른 포트로:
1. TD: Web Server DAT의 Port 변경 (예: 9981)
2. MCP 등록 시 환경변수 추가:
   ```
   claude mcp add touchdesigner -e TD_WS_URL=ws://localhost:9981 -- node "C:/tools/td-mcp-server/index.js"
   ```

---

## 보안 주의

`td_run_script`는 TD 안에서 **임의의 Python 코드**를 실행합니다. 신뢰하는 환경에서만 쓰세요. 외부에서 접근 못하게 WebSocket은 `localhost`로만 바인딩되어 있지만, 같은 컴퓨터의 다른 프로세스는 9980 포트에 접근 가능하니 주의.
