# 다른 AI 도구에서 이어서 작업하기

현재 소스는 SetTalk Personal 7.0.2 안정화 작업본입니다. 공식 채널의 버전은 서명된 stable.json으로 확인합니다. PC 프로그램 소스와 현재 공개 웹 소스가 같은 저장소에 있습니다.

다음 내용을 개발 도구에 전달할 수 있습니다.

> 이 저장소의 셋톡 개발을 이어서 진행해 주세요. 먼저 README.md와 AGENTS.md를 읽고 PC 프로그램과 공개 웹의 역할을 확인해 주세요. 기존 직원과 대화가 유지되도록 수정하고 관련 테스트를 실행해 주세요. 현재 작업 목표는 아래에 적겠습니다. 수행 결과와 실제로 확인하지 못한 부분을 구분해 알려 주세요.

## 사진 기능을 확인할 때

1. `desktop/app/direct-photos.mjs`의 사진 수신·저장과 연결 상태를 확인합니다.
2. `desktop/app/photo-tunnel.mjs`의 Windows 설치 경로, 프로세스 실행·종료와 주소 재연결을 확인합니다.
3. `web/worker/direct-photos.js`의 계정 소유자 확인, 기존 초대 직원 매핑과 요청 전달을 확인합니다.
4. `web/worker/office.js`의 `api/portrait`, 사진을 포함한 `api/enter`, `api/state` 경로를 함께 확인합니다.
5. PC 사진 저장 성공 후 웹의 기존 사진을 지우는 순서와 네트워크 실패 시 원본 보존을 확인합니다.

실제 Windows의 외부 터널 연결과 외부 에이전트 업로드가 다음 실기기 검증 대상입니다. 저장된 계정 데이터는 개발 프로필에 직접 복사할 필요가 없습니다.

## 소스와 배포

루트 `stable.json`은 현재 공식 자동 업데이트를 공급합니다. 소스 커밋과 이 파일의 업데이트는 별개입니다. 웹의 `.openai/hosting.json`은 현재 공개 서비스의 프로젝트를 가리킵니다. 로컬 소스 변경을 실제 배포에 반영하려면 각각의 기존 빌드·배포 과정을 사용합니다.

## 개별 오케스트레이션

`desktop/app/individual.mjs`가 사무실·직원별 설정, 예약과 중지 처리를 맡습니다. `secretary.mjs`가 같은 SQLite 트랜잭션 안에서 계획과 담당자 고정, 동료 응답, 호출 한도를 처리합니다. `pc.cjs`는 계획 모델을 로컬 목록과 대조합니다. `individual-test.mjs`는 실제 DB와 모의 직원으로 검사합니다. 실제 Windows 구독 계정 호출은 별도 확인이 필요합니다.

## Windows 실행기

4.7.1에서는 공식 바탕화면 바로가기가 설치 폴더의 app/SetTalk.exe를 실행합니다. 실행기는 원래 boot.mjs와 업데이트 검증·복구 경로를 유지합니다. 기존 설치는 launcher.mjs에서 대상과 인수를 확인한 뒤 전환합니다. Linux에서는 PE 및 모의 실행, 바로가기 전환 모의 검증을 진행했습니다. Windows에서 실제 바로가기 실행과 종료, 업데이트 재시작 시 터미널 표시 여부를 확인할 필요가 있습니다.

## 화면 효과 회귀 검사

PC 화면 효과는 public/motion.js에서 한 번만 판정합니다. 새 효과도 officeMotion.enabled() 또는 html[data-motion=on]을 사용합니다. UI 변경 후 Playwright와 Chromium 환경에서 python tests/workspace_ui.py를 실행하면 동작 줄이기 설정, 재생 선택 유지, 대기 자세와 카메라 복원을 함께 검사합니다.

## 6.0.0 인수 사항

업무 진행 화면은 desktop/app/public/activity.js, 사무실별 상태 중계는 server.mjs의 /local/live, 병렬 개발은 project.mjs와 tests/six.mjs에서 확인합니다. 클라우드 워커는 별도 배포 전에 SETTALK_OWNER_EMAIL 설정이 필요합니다. 실제 Windows와 모바일 기기 검사, 원격 배포 상태는 VERIFICATION.md에서 확인하세요.
