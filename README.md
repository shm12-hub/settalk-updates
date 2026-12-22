# 셋톡 · SetTalk

개인용 AI 사무실의 PC 프로그램과 초대 링크 웹 서비스 전체 소스입니다. 현재 기준 버전은 **4.7.1**입니다.

Node.js 24 이상을 사용합니다. PC 실행 대상은 Windows x64이며, 자동 테스트와 웹 빌드는 Linux에서도 실행할 수 있습니다.

## 시작하기

```bash
git clone https://github.com/shm12-hub/settalk-updates.git
cd settalk-updates
npm test
npm run dev
```

`npm run dev`는 저장소의 `.local/desktop-home`에 개발 데이터를 만들고 공식 자동 업데이트를 끈 상태로 PC 서버를 시작합니다. 실제 PC 사용 기록과 별도로 개발할 수 있습니다. Windows 전용 구독 연결과 cloudflared 설치는 Windows에서 확인해야 합니다.

공개 웹을 개발하려면 다음을 실행합니다.

```bash
cd web
npm ci
npm run dev
```

웹 빌드는 `npm run build`입니다. 실제 계정 인증과 D1·R2·Supabase 연동은 실행 환경의 서비스 설정을 사용합니다. 코드에 있는 공개 주소, 프로젝트 ID와 Supabase publishable key는 배포 식별 정보입니다. 개인 세션과 계정 비밀번호는 실행 중 사용자 기기에 저장됩니다.

로컬 추론용 WASM 실행 자산은 `assets`에 무손실 압축으로 한 번 보관합니다. `npm test`, `npm run dev`, 웹의 `npm ci`와 빌드는 필요한 위치에 자산을 자동으로 풀고 SHA-256을 확인합니다. 수동 준비는 루트의 `npm run setup`입니다.

## 디렉터리

| 경로 | 내용 |
| --- | --- |
| `desktop/app` | PC HTTP 서버, SQLite 저장, 직원 연결, 업무 분배, 검수, 프로젝트, 모바일 동기화 |
| `desktop/app/public` | PC 사무실 화면과 직원 초대 업무함 |
| `desktop/Start-SetTalk.cmd` | Windows 실행 진입점 |
| `web` | 현재 공개 웹의 전체 소스와 npm 잠금 파일 |
| `web/worker` | 계정·초대 링크 API와 PC 사진 전달 처리 |
| `build-tools` | Windows 설치 파일 생성, PE 검증, 서명 업데이트 생성 도구와 4.0.3 기준 파일 |
| `scripts` | 개발 실행 도구 |
| `stable.json` | 기존 공식 PC 자동 업데이트 배포 데이터 |

## 4.7.1 Windows 실행 창

공식 바로가기는 Windows GUI 프로그램인 `desktop/app/SetTalk.exe`를 실행합니다. 기존 설치도 첫 업데이트 때 같은 설치 폴더의 boot.mjs를 가리키는 공식 바탕화면 바로가기만 전환합니다. 별도 터미널 없이 예약 업무가 유지되며 설정에서 ‘셋톡 완전히 종료’를 누르면 종료됩니다. Start-SetTalk.cmd는 오류 확인용 콘솔 실행 경로입니다. 실행 파일은 `python build-tools/launcher.py`로 다시 만들 수 있습니다.

## 4.7.0 개별 오케스트레이션

PC 비서실 → 관리 → 개별 오케스트레이션에서 사무실과 직원을 선택합니다. 목표를 저장하고 ‘저장한 설정으로 지금 실행’을 누르거나 자동 실행을 켭니다. 자동 실행은 기본적으로 꺼져 있습니다. PC가 켜져 있고 해당 직원이 연결된 동안 동작합니다. 외부 초대 직원은 PC 업무함에 실제로 접속해야 하며 공개 웹만 열어 둔 상태에서는 실행되지 않습니다.

계획은 본인 또는 같은 사무실의 Codex·Antigravity 직원에게 맡깁니다. 선택한 모델은 계획 단계에만 쓰고 작성은 원래 직원이 맡습니다. 최대 4단계와 건당 8회 배정 안에서 동료 질문을 선택적으로 허용합니다. 텍스트 초안을 업무 목록에 저장하며 외부 발행이나 결제는 수행하지 않습니다. 실행 완료는 승인이나 검수 통과를 의미하지 않습니다. 진행 중인 업무가 있으면 중복 실행하지 않습니다. 중지는 이후 단계를 막고, 이미 전달된 요청은 사용량이 발생할 수 있습니다.

## 4.6.4 비서실

두 사무실 모두 사장실 옆 비서실 간판에서 기존 비서실 업무 화면을 엽니다. 직원은 드래그하거나 직원 관리에서 배치하세요. 부서 이동과 비서실장 지정은 별개입니다.

## 4.6.3 사진 흐름

PC 설정에서 ‘에이전트 사진 직접 받기’를 준비하고 공개 웹 계정에서 해당 PC를 한 번 확인합니다. 기존 초대 링크의 사진 업로드 요청이 PC의 제한된 사진 수신 서버로 전달되고 사진은 PC SQLite에 저장됩니다. 공개 웹에는 연결 주소와 직원 매핑이 저장됩니다. 기존 웹 사진은 PC 저장 성공 후 이동됩니다.

PC가 실행 중이어야 원격 업로드가 가능합니다. PC 접속에는 cloudflared Quick Tunnel을 사용하며, 프로그램 재실행으로 접속 주소가 바뀌면 웹 연결 정보가 갱신됩니다.

## 검증과 현재 상태

- PC의 `npm test`는 직원·초대 권한, 저장·복구, 자동화, 모델 설정, 검수, 작업 흐름, 동기화와 장시간 모의 실행을 검사합니다.
- 웹 빌드와 PC 4.6.2 → 4.6.3 업데이트·재실행 검증을 통과했습니다.
- 사진 기능은 실제 로컬 HTTP 수신, PC DB 저장, 기존 링크 전달, 웹 사진 이동, 오프라인 실패, 재실행 주소 갱신과 기존 기록 보존을 테스트했습니다. 외부 터널은 테스트에서 대체했습니다.
- Windows의 winget/cloudflared 자동 설치와 실제 외부 에이전트 브라우저에서의 업로드는 아직 직접 검증하지 못했습니다.

## Windows 설치 파일과 업데이트

```bash
python build-tools/installer463.py
```

Linux의 GCC·binutils PE 링커와 함께 제공된 리소스 객체를 사용합니다. 결과는 `build-tools/out`에 생성됩니다.

`build-tools/make-stable.mjs`는 `desktop/app`과 `build-tools/baseline-4.0.3`을 비교해 서명 업데이트를 생성합니다. 공식 서명에는 소유자가 별도로 보유한 `.settalk-signing/release.pem`이 필요합니다. 공개키는 `desktop/app/official.pem`입니다.

다른 AI 개발 도구에 작업을 맡길 때는 [AI_HANDOFF.md](AI_HANDOFF.md)와 [AGENTS.md](AGENTS.md)를 읽게 하면 됩니다. 포함된 외부 라이브러리의 라이선스 파일도 원래 위치에 유지했습니다.
